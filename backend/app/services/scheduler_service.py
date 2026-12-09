import asyncio
import logging
import random
from datetime import datetime, timedelta, timezone
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.config import settings
from app.database import db_execute, get_db
from app.services import gemini_service, gmail_service, telegram_service

logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler(timezone=settings.timezone)


def _parse_db_timestamp(value: str | datetime | None) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        dt = value
    else:
        dt = datetime.fromisoformat(str(value))
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _sent_today_count(conn) -> int:
    today_prefix = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    row = db_execute(
        conn,
        """
        SELECT COUNT(*) AS cnt
        FROM messages
        WHERE direction = 'outbound' AND CAST(created_at AS TEXT) LIKE ?
        """,
        (f"{today_prefix}%",),
    ).fetchone()
    return int(row["cnt"]) if row else 0


async def job_send_paced_outreach():
    """Sends 1 queued initial pitch per run, respecting daily_pitch_limit and send delay."""
    try:
        with get_db() as conn:
            if _sent_today_count(conn) >= settings.daily_pitch_limit:
                logger.info("Daily pitch limit reached (%s).", settings.daily_pitch_limit)
                return

            prospect = db_execute(
                conn,
                """
                SELECT
                    p.id,
                    p.campaign_id,
                    p.full_name,
                    p.email,
                    p.company_or_brand,
                    p.notes,
                    c.name AS campaign_name,
                    c.project_summary,
                    c.value_proposition,
                    c.demo_link
                FROM prospects p
                JOIN campaigns c ON p.campaign_id = c.id
                WHERE p.status = 'queued' AND c.is_active = 1
                ORDER BY p.created_at ASC, p.id ASC
                LIMIT 1
                """,
            ).fetchone()

        if not prospect:
            return

        delay_seconds = random.uniform(
            settings.min_send_delay_seconds, settings.max_send_delay_seconds
        )
        await asyncio.sleep(delay_seconds)

        pitch = await asyncio.to_thread(
            gemini_service.generate_initial_pitch,
            prospect["full_name"] or "",
            prospect["company_or_brand"] or "",
            prospect["notes"] or "",
            prospect["project_summary"],
            prospect["value_proposition"],
            prospect["demo_link"] or "",
        )

        sent_meta = await asyncio.to_thread(
            gmail_service.send_email,
            prospect["email"],
            pitch["subject"],
            pitch["body"],
        )

        now_iso = datetime.now(timezone.utc).isoformat()
        with get_db() as conn:
            db_execute(
                conn,
                """
                UPDATE prospects
                SET status = 'sent',
                    gmail_thread_id = ?,
                    gmail_message_id = ?,
                    sent_at = ?
                WHERE id = ?
                """,
                (
                    sent_meta["thread_id"],
                    sent_meta["gmail_message_id"],
                    now_iso,
                    prospect["id"],
                ),
            )
            db_execute(
                conn,
                """
                INSERT INTO messages (
                    prospect_id, direction, stage, subject, body, is_read, created_at
                )
                VALUES (?, 'outbound', 'initial_pitch', ?, ?, 1, ?)
                """,
                (
                    prospect["id"],
                    pitch["subject"],
                    pitch["body"],
                    now_iso,
                ),
            )

        logger.info(
            "Initial pitch sent to %s (thread_id=%s)",
            prospect["email"],
            sent_meta["thread_id"],
        )
    except Exception as exc:
        logger.error("Error in job_send_paced_outreach: %s", exc)


async def job_send_followups():
    """Sends 1 follow-up in the same thread after follow_up_days if no reply arrives."""
    try:
        with get_db() as conn:
            if _sent_today_count(conn) >= settings.daily_pitch_limit:
                return

            candidates = db_execute(
                conn,
                """
                SELECT
                    p.id,
                    p.full_name,
                    p.email,
                    p.gmail_thread_id,
                    p.gmail_message_id,
                    p.sent_at,
                    p.follow_up_count,
                    c.value_proposition,
                    c.demo_link,
                    c.follow_up_days
                FROM prospects p
                JOIN campaigns c ON p.campaign_id = c.id
                WHERE p.status = 'sent'
                  AND p.follow_up_count = 0
                  AND p.gmail_thread_id IS NOT NULL
                  AND p.sent_at IS NOT NULL
                  AND c.is_active = 1
                """,
            ).fetchall()

        now = datetime.now(timezone.utc)

        for p in candidates:
            with get_db() as conn:
                if _sent_today_count(conn) >= settings.daily_pitch_limit:
                    break

                sent_dt = _parse_db_timestamp(p["sent_at"])
                wait_days = (
                    p["follow_up_days"]
                    if p["follow_up_days"] is not None
                    else settings.follow_up_days
                )
                if not sent_dt or (now - sent_dt) < timedelta(days=wait_days):
                    continue

                orig_msg = db_execute(
                    conn,
                    """
                    SELECT subject, body
                    FROM messages
                    WHERE prospect_id = ? AND direction = 'outbound' AND stage = 'initial_pitch'
                    ORDER BY id ASC
                    LIMIT 1
                    """,
                    (p["id"],),
                ).fetchone()

            if not orig_msg:
                continue

            followup_body = await asyncio.to_thread(
                gemini_service.generate_followup_email,
                p["full_name"] or "",
                orig_msg["subject"] or "",
                orig_msg["body"] or "",
                p["value_proposition"],
                p["demo_link"] or "",
            )

            sent_meta = await asyncio.to_thread(
                gmail_service.send_email,
                p["email"],
                orig_msg["subject"] or "Follow up",
                followup_body,
                p["gmail_thread_id"],
                p["gmail_message_id"],
            )

            now_iso = now.isoformat()
            with get_db() as conn:
                db_execute(
                    conn,
                    """
                    UPDATE prospects
                    SET status = 'followed_up',
                        follow_up_sent_at = ?,
                        follow_up_count = follow_up_count + 1
                    WHERE id = ?
                    """,
                    (now_iso, p["id"]),
                )
                db_execute(
                    conn,
                    """
                    INSERT INTO messages (
                        prospect_id, direction, stage, subject, body, is_read, created_at
                    )
                    VALUES (?, 'outbound', 'follow_up', ?, ?, 1, ?)
                    """,
                    (
                        p["id"],
                        f"Re: {orig_msg['subject']}" if orig_msg["subject"] else "Re: Follow up",
                        followup_body,
                        now_iso,
                    ),
                )

            logger.info("Sent follow-up to %s on thread %s", p["email"], p["gmail_thread_id"])
            await asyncio.sleep(
                random.uniform(settings.min_send_delay_seconds, settings.max_send_delay_seconds)
            )

    except Exception as exc:
        logger.error("Error in job_send_followups: %s", exc)


async def job_poll_replies():
    """Polls tracked threads every poll_interval_minutes, classifies replies, and alerts Telegram."""
    try:
        with get_db() as conn:
            tracked = db_execute(
                conn,
                """
                SELECT
                    p.id,
                    p.full_name,
                    p.email,
                    p.status,
                    p.gmail_thread_id,
                    c.name AS campaign_name,
                    c.project_summary,
                    c.value_proposition,
                    c.demo_link
                FROM prospects p
                JOIN campaigns c ON p.campaign_id = c.id
                WHERE p.gmail_thread_id IS NOT NULL
                  AND p.status IN ('sent', 'followed_up', 'replied')
                """,
            ).fetchall()

        for p in tracked:
            with get_db() as conn:
                existing_replies = db_execute(
                    conn,
                    """
                    SELECT body
                    FROM messages
                    WHERE prospect_id = ? AND direction = 'inbound'
                    """,
                    (p["id"],),
                ).fetchall()

                orig_msg = db_execute(
                    conn,
                    """
                    SELECT body
                    FROM messages
                    WHERE prospect_id = ? AND direction = 'outbound'
                    ORDER BY id ASC
                    LIMIT 1
                    """,
                    (p["id"],),
                ).fetchone()

            known_bodies = {(r["body"] or "").strip() for r in existing_replies}
            orig_pitch = orig_msg["body"] if orig_msg else ""

            thread_messages = await asyncio.to_thread(
                gmail_service.fetch_new_thread_replies,
                p["gmail_thread_id"],
                [],
            )

            for reply in thread_messages:
                reply_body = (reply.get("body") or "").strip()
                if not reply_body or reply_body in known_bodies:
                    continue

                analysis = await asyncio.to_thread(
                    gemini_service.classify_and_draft_reply,
                    reply_body,
                    orig_pitch,
                    p["project_summary"],
                    p["value_proposition"],
                    p["demo_link"] or "",
                )

                intent = analysis["intent"]
                suggested = analysis.get("suggested_reply", "")
                now_iso = datetime.now(timezone.utc).isoformat()

                with get_db() as conn:
                    db_execute(
                        conn,
                        """
                        INSERT INTO messages (
                            prospect_id, direction, stage, subject, body,
                            intent_label, suggested_reply, is_read, created_at
                        )
                        VALUES (?, 'inbound', 'reply', ?, ?, ?, ?, 0, ?)
                        """,
                        (
                            p["id"],
                            reply.get("subject", ""),
                            reply_body,
                            intent,
                            suggested,
                            now_iso,
                        ),
                    )
                    next_status = "replied" if intent != "AUTO_REPLY" else p["status"]
                    db_execute(
                        conn,
                        """
                        UPDATE prospects
                        SET status = ?,
                            last_reply_at = ?,
                            intent_label = ?
                        WHERE id = ?
                        """,
                        (next_status, now_iso, intent, p["id"]),
                    )

                known_bodies.add(reply_body)

                if intent in {"INTERESTED", "QUESTION"}:
                    await telegram_service.notify_high_intent_reply(
                        campaign_name=p["campaign_name"],
                        prospect_name=p["full_name"] or p["email"],
                        prospect_email=p["email"],
                        intent=intent,
                        reply_snippet=reply_body,
                        suggested_reply=suggested,
                    )

    except Exception as exc:
        logger.error("Error in job_poll_replies: %s", exc)
        await telegram_service.send_telegram_alert(
            f"⚠️ *Reply Poller Error:*\n`{str(exc)[:300]}`"
        )


def start_scheduler():
    """Registers and starts background APScheduler jobs."""
    if scheduler.running:
        return
    scheduler.add_job(
        job_send_paced_outreach,
        "interval",
        seconds=settings.max_send_delay_seconds,
        id="paced_outreach",
        replace_existing=True,
    )
    scheduler.add_job(
        job_send_followups,
        "interval",
        minutes=15,
        id="auto_followups",
        replace_existing=True,
    )
    scheduler.add_job(
        job_poll_replies,
        "interval",
        minutes=settings.poll_interval_minutes,
        id="poll_replies",
        replace_existing=True,
    )
    scheduler.start()
    logger.info("APScheduler started.")


def stop_scheduler():
    if scheduler.running:
        scheduler.shutdown(wait=False)