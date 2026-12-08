import logging
import httpx
from app.config import settings

logger = logging.getLogger(__name__)


async def send_telegram_alert(message: str) -> bool:
    """Sends a Markdown-formatted alert to Telegram."""
    if not settings.telegram_bot_token or not settings.telegram_chat_id:
        logger.warning("Telegram credentials missing in settings. Skipping alert.")
        return False

    url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage"
    payload = {
        "chat_id": settings.telegram_chat_id,
        "text": message,
        "parse_mode": "Markdown",
        "disable_web_page_preview": True,
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            return True
    except Exception as exc:
        logger.error("Failed to send Telegram alert: %s", exc)
        return False


async def notify_high_intent_reply(
    campaign_name: str,
    prospect_name: str,
    prospect_email: str,
    intent: str,
    reply_snippet: str,
    suggested_reply: str,
) -> bool:
    """Formats and sends an alert ONLY for INTERESTED or QUESTION replies."""
    if intent not in {"INTERESTED", "QUESTION"}:
        return False

    badge = "🔥 INTERESTED" if intent == "INTERESTED" else "❓ QUESTION"
    text = (
        f"*{badge} — {campaign_name}*\n"
        f"*From:* {prospect_name} (`{prospect_email}`)\n\n"
        f"*Their Reply:*\n_{reply_snippet[:400]}_\n\n"
        f"*Suggested Draft:*\n{suggested_reply[:500]}\n\n"
        f"👉 Open your PWA dashboard to review and send."
    )
    return await send_telegram_alert(text)