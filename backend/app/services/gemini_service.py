import json
import logging
from typing import Any, Dict
from google import genai
from google.genai import types
from pydantic import BaseModel
from app.config import settings

logger = logging.getLogger(__name__)


class ReplyAnalysis(BaseModel):
    intent: str  # INTERESTED, QUESTION, NOT_INTERESTED, AUTO_REPLY
    confidence: float
    suggested_reply: str


def _get_client() -> genai.Client:
    if not settings.gemini_api_key:
        raise ValueError("gemini_api_key is not set in settings / .env.")
    return genai.Client(api_key=settings.gemini_api_key)


def generate_initial_pitch(
    prospect_name: str,
    company_or_role: str,
    notes: str,
    project_summary: str,
    value_proposition: str,
    demo_link: str,
) -> Dict[str, str]:
    """Generates a concise, personalized cold outreach subject and body."""
    client = _get_client()

    demo_instruction = (
        f"Naturally include this demo link once: {demo_link.strip()}"
        if demo_link and demo_link.strip()
        else "Do not mention a demo link or write 'Available upon request'."
    )

    prompt = f"""
    Write a short, conversational, high-converting cold outreach email.
    Rules:
- Keep the body under 110 words.
- Ground personalization strictly in Prospect Name, Company/Role, and Prospect Notes; do not invent facts about their product, stack, or workflow.
- If Prospect Notes are empty or 'None', anchor on their role/company or the problem the project solves without making assumptions.
- No buzzwords, no exclamation spam, no "I hope this email finds you well", no robotic sales fluff.
- Sound like a sharp solo software builder reaching out peer-to-peer.
- Use plain text with short paragraphs separated by blank lines (no Markdown formatting).
- Include a clear, low-friction call to action and follow this demo rule: {demo_instruction}
- Do not invent placeholder names or sign-offs like '[Your Name]'; end cleanly after the call to action.

    Prospect Name: {prospect_name.strip() or "there"}
    Company/Role: {company_or_role.strip() or "N/A"}
    Prospect Notes: {notes.strip() or "None"}

    Project Summary: {project_summary}
    Value Proposition: {value_proposition}

    Return strictly valid JSON with keys "subject" and "body".
    """

    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.7,
        ),
    )

    try:
        data = json.loads(response.text)
        return {
            "subject": (data.get("subject") or "Quick question about your workflow").strip(),
            "body": (data.get("body") or "").strip(),
        }
    except Exception as exc:
        logger.error("Failed to parse pitch JSON from Gemini: %s", exc)
        raise


def generate_followup_email(
    prospect_name: str,
    original_subject: str,
    original_body: str,
    value_proposition: str,
    demo_link: str,
) -> str:
    """Generates a brief follow-up email for the same thread."""
    client = _get_client()

    demo_line = (
        f"Optional demo link to reference only if natural: {demo_link.strip()}"
        if demo_link and demo_link.strip()
        else "Demo Link: None (do not mention a demo link)."
    )

    prompt = f"""
    Write a polite, 2-to-3 sentence follow-up email continuing the same thread.
    Rules:
- Keep the response under 55 words.
- Reference the core benefit briefly without repeating the full initial pitch.
- Low pressure, friendly peer-to-peer tone.
- Avoid clichés like "bumping this to the top of your inbox", "just circling back", or "per my last email".
- {demo_line}
- Do not invent placeholder names or sign-offs like '[Your Name]'.
- Output ONLY the plain-text email body (no subject line, no surrounding quotes).

    Prospect Name: {prospect_name.strip() or "there"}
    Original Subject: {original_subject}
    Original Pitch: {original_body}
    Core Value Prop: {value_proposition}
    """

    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(temperature=0.6),
    )
    return response.text.strip().strip('"')


def classify_and_draft_reply(
    reply_text: str,
    original_pitch: str,
    project_summary: str,
    value_proposition: str,
    demo_link: str,
) -> Dict[str, Any]:
    """Classifies incoming email intent and drafts a suggested human response."""
    client = _get_client()

    prompt = f"""
    Analyze this email reply to a software outreach pitch.
    Classify `intent` as EXACTLY ONE of:
- INTERESTED (wants a demo, call, pricing, trial, or expresses positive curiosity)
- QUESTION (asks how it works, timeline, compatibility, or specific details)
- NOT_INTERESTED (declines, asks to unsubscribe/stop, or says no)
- AUTO_REPLY (out of office, vacation responder, bounce, automated receipt)

    Tie-breaker priority when mixed: NOT_INTERESTED > QUESTION > INTERESTED > AUTO_REPLY.
    Also draft a concise, helpful `suggested_reply` (under 90 words, plain text, no placeholder names) ONLY if `intent` is INTERESTED or QUESTION. If `intent` is NOT_INTERESTED or AUTO_REPLY, set `suggested_reply` to "".

    Project Context: {project_summary}
    Value Prop: {value_proposition}
    Demo Link: {demo_link.strip() or "None"}
    Original Pitch Sent: {original_pitch}

    Incoming Reply:
    \"\"\"{reply_text}\"\"\"
    """

    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=ReplyAnalysis,
            temperature=0.2,
        ),
    )

    data = json.loads(response.text)
    if data.get("intent") not in {"INTERESTED", "QUESTION", "NOT_INTERESTED", "AUTO_REPLY"}:
        data["intent"] = "QUESTION"
    if data.get("intent") in {"NOT_INTERESTED", "AUTO_REPLY"}:
        data["suggested_reply"] = ""
    else:
        data["suggested_reply"] = (data.get("suggested_reply") or "").strip()
    return data