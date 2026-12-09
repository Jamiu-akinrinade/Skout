import asyncio
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException
from app.database import db_execute, get_db
from app.models import ManualReplyRequest
from app.services import gmail_service

router = APIRouter(prefix="/api/replies", tags=["replies"])


@router.get("")
def list_inbound_messages():
    """Returns all inbound replies enriched with prospect and campaign metadata."""
    with get_db() as conn:
        rows = db_execute(
            conn,
            """
            SELECT
                m.*,
                p.full_name,
                p.email AS prospect_email,
                p.company_or_brand,
                p.campaign_id,
                p.status AS prospect_status,
                c.name AS campaign_name
            FROM messages m
            JOIN prospects p ON m.prospect_id = p.id
            JOIN campaigns c ON p.campaign_id = c.id
            WHERE m.direction = 'inbound'
            ORDER BY m.id DESC
            """,
        ).fetchall()
        return [dict(row) for row in rows]


@router.get("/{prospect_id}/thread")
def get_prospect_thread(prospect_id: int):
    """Fetches full chronological message history for a single prospect and marks inbound messages read."""
    with get_db() as conn:
        prospect = db_execute(
            conn,
            """
            SELECT p.*, c.name AS campaign_name
            FROM prospects p
            JOIN campaigns c ON p.campaign_id = c.id
            WHERE p.id = ?
            """,
            (prospect_id,),
        ).fetchone()
        if not prospect:
            raise HTTPException(status_code=404, detail="Prospect not found")

        db_execute(
            conn,
            "UPDATE messages SET is_read = 1 WHERE prospect_id = ? AND direction = 'inbound'",
            (prospect_id,),
        )
        messages = db_execute(
            conn,
            "SELECT * FROM messages WHERE prospect_id = ? ORDER BY id ASC",
            (prospect_id,),
        ).fetchall()

        return {
            "prospect": dict(prospect),
            "messages": [dict(m) for m in messages],
        }


@router.post("/{prospect_id}/send")
async def send_manual_reply(prospect_id: int, payload: ManualReplyRequest):
    """Sends a manual reply inside the existing Gmail thread and records it in the database."""
    reply_text = payload.reply_body.strip()
    if not reply_text:
        raise HTTPException(status_code=400, detail="Reply body cannot be empty")

    with get_db() as conn:
        prospect = db_execute(
            conn,
            "SELECT id, email, gmail_thread_id, gmail_message_id FROM prospects WHERE id = ?",
            (prospect_id,),
        ).fetchone()
        if not prospect:
            raise HTTPException(status_code=404, detail="Prospect not found")

        first_msg = db_execute(
            conn,
            "SELECT subject FROM messages WHERE prospect_id = ? AND subject IS NOT NULL ORDER BY id ASC LIMIT 1",
            (prospect_id,),
        ).fetchone()

    subject = first_msg["subject"] if first_msg and first_msg["subject"] else "Follow up"

    try:
        sent_meta = await asyncio.to_thread(
            gmail_service.send_email,
            prospect["email"],
            subject,
            reply_text,
            prospect["gmail_thread_id"],
            prospect["gmail_message_id"],
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gmail send failed: {exc}") from exc

    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db() as conn:
        inserted = db_execute(
            conn,
            """
            INSERT INTO messages (prospect_id, direction, stage, subject, body, is_read, created_at)
            VALUES (?, 'outbound', 'manual_reply', ?, ?, 1, ?)
            RETURNING id
            """,
            (
                prospect_id,
                subject if subject.lower().startswith("re:") else f"Re: {subject}",
                reply_text,
                now_iso,
            ),
        ).fetchone()
        new_message_id = inserted["id"]

        db_execute(
            conn,
            "UPDATE messages SET is_read = 1 WHERE prospect_id = ? AND direction = 'inbound'",
            (prospect_id,),
        )
        db_execute(
            conn,
            """
            UPDATE prospects
            SET status = 'engaged',
                gmail_thread_id = COALESCE(gmail_thread_id, ?),
                gmail_message_id = ?
            WHERE id = ?
            """,
            (sent_meta["thread_id"], sent_meta["gmail_message_id"], prospect_id),
        )

    return {
        "message_id": new_message_id,
        "gmail_message_id": sent_meta["gmail_message_id"],
        "thread_id": sent_meta["thread_id"],
        "status": "sent",
    }