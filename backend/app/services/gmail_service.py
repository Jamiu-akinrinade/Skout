import base64
import json
import logging
import os
import tempfile
from email.message import EmailMessage
from typing import Any, Dict, List, Optional

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

from app.config import settings

logger = logging.getLogger(__name__)

SCOPES = [
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/gmail.readonly",
]


def _ensure_parent_dir(file_path: str) -> None:
    parent = os.path.dirname(os.path.abspath(file_path))
    if parent:
        os.makedirs(parent, exist_ok=True)


def _load_credentials_from_env() -> tuple[Optional[Credentials], bool]:
    """
    Loads Credentials from GOOGLE_TOKEN_JSON if present.
    Returns (creds, loaded_from_env).
    """
    raw_token = (os.getenv("GOOGLE_TOKEN_JSON") or "").strip()
    if not raw_token:
        return None, False

    try:
        token_data = json.loads(raw_token)
        creds = Credentials.from_authorized_user_info(token_data, SCOPES)
        return creds, True
    except Exception as exc:
        logger.error("Failed to parse GOOGLE_TOKEN_JSON: %s", exc)
        raise RuntimeError("Invalid GOOGLE_TOKEN_JSON environment variable.") from exc


def _get_client_secrets_path() -> str:
    """Returns a local client secrets file path, writing GOOGLE_CREDENTIALS_JSON to a temp file if set."""
    if os.path.exists(settings.gmail_credentials_file):
        return settings.gmail_credentials_file

    raw_creds = (os.getenv("GOOGLE_CREDENTIALS_JSON") or "").strip()
    if raw_creds:
        creds_data = json.loads(raw_creds)
        tmp = tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8")
        json.dump(creds_data, tmp)
        tmp.close()
        return tmp.name

    raise FileNotFoundError(
        f"Missing Gmail credentials file at: {settings.gmail_credentials_file} and GOOGLE_CREDENTIALS_JSON is not set."
    )


def get_gmail_service():
    """Authenticates and returns the Gmail API service client."""
    creds, from_env = _load_credentials_from_env()

    if creds is None and os.path.exists(settings.gmail_token_file):
        creds = Credentials.from_authorized_user_file(settings.gmail_token_file, SCOPES)

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        elif from_env:
            raise RuntimeError(
                "GOOGLE_TOKEN_JSON is invalid or missing a refresh_token. Generate a fresh token locally and update GOOGLE_TOKEN_JSON."
            )
        else:
            secrets_path = _get_client_secrets_path()
            flow = InstalledAppFlow.from_client_secrets_file(secrets_path, SCOPES)
            creds = flow.run_local_server(port=0)

        if not from_env:
            _ensure_parent_dir(settings.gmail_token_file)
            with open(settings.gmail_token_file, "w", encoding="utf-8") as token_file:
                token_file.write(creds.to_json())

    return build("gmail", "v1", credentials=creds)


def get_sender_email(service=None) -> str:
    """Returns configured sender_email or fetches it from the Gmail profile."""
    if settings.sender_email:
        return settings.sender_email
    svc = service or get_gmail_service()
    profile = svc.users().getProfile(userId="me").execute()
    return profile["emailAddress"]


def send_email(
    to_email: str,
    subject: str,
    body: str,
    thread_id: Optional[str] = None,
    in_reply_to_msg_id: Optional[str] = None,
) -> Dict[str, str]:
    """
    Sends an email via Gmail API.
    If thread_id is provided, sends inside that existing thread.
    """
    service = get_gmail_service()
    sender_addr = get_sender_email(service)

    msg = EmailMessage()
    msg["To"] = to_email
    msg["From"] = sender_addr
    msg["Subject"] = (
        subject if not thread_id or subject.lower().startswith("re:") else f"Re: {subject}"
    )

    if in_reply_to_msg_id:
        msg["In-Reply-To"] = in_reply_to_msg_id
        msg["References"] = in_reply_to_msg_id

    msg.set_content(body)

    raw_bytes = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")
    payload: Dict[str, Any] = {"raw": raw_bytes}
    if thread_id:
        payload["threadId"] = thread_id

    sent = service.users().messages().send(userId="me", body=payload).execute()
    sent_id = sent["id"]
    sent_thread_id = sent["threadId"]

    meta = (
        service.users()
        .messages()
        .get(
            userId="me",
            id=sent_id,
            format="metadata",
            metadataHeaders=["Message-ID"],
        )
        .execute()
    )
    headers = meta.get("payload", {}).get("headers", [])
    rfc_id = next(
        (h["value"] for h in headers if h["name"].lower() == "message-id"),
        "",
    )

    return {
        "gmail_message_id": sent_id,
        "thread_id": sent_thread_id,
        "rfc_message_id": rfc_id,
    }


def _extract_plain_text(payload: Dict[str, Any]) -> str:
    """Recursively extracts plain text body from a Gmail message payload."""
    if payload.get("mimeType") == "text/plain" and payload.get("body", {}).get("data"):
        return base64.urlsafe_b64decode(payload["body"]["data"]).decode(
            "utf-8", errors="ignore"
        )

    for part in payload.get("parts", []):
        text = _extract_plain_text(part)
        if text:
            return text
    return ""


def fetch_new_thread_replies(
    thread_id: str, known_message_ids: List[str]
) -> List[Dict[str, str]]:
    """
    Inspects a Gmail thread and returns inbound messages not in known_message_ids.
    """
    service = get_gmail_service()
    my_email = get_sender_email(service).lower()

    thread = (
        service.users().threads().get(userId="me", id=thread_id, format="full").execute()
    )
    messages = thread.get("messages", [])
    new_replies: List[Dict[str, str]] = []

    for m in messages:
        msg_id = m["id"]
        if msg_id in known_message_ids:
            continue

        headers = m.get("payload", {}).get("headers", [])
        sender = next((h["value"] for h in headers if h["name"].lower() == "from"), "")
        subject = next((h["value"] for h in headers if h["name"].lower() == "subject"), "")
        rfc_id = next(
            (h["value"] for h in headers if h["name"].lower() == "message-id"), ""
        )

        if my_email and my_email in sender.lower():
            continue

        body_text = _extract_plain_text(m.get("payload", {})).strip() or m.get(
            "snippet", ""
        )
        new_replies.append(
            {
                "gmail_message_id": msg_id,
                "thread_id": thread_id,
                "rfc_message_id": rfc_id,
                "sender": sender,
                "subject": subject,
                "body": body_text,
            }
        )

    return new_replies