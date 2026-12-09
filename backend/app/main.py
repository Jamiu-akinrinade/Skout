from contextlib import asynccontextmanager
from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import db_execute, get_db, init_db
from app.routers import campaigns, prospects, replies
from app.services.scheduler_service import start_scheduler, stop_scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    start_scheduler()
    try:
        yield
    finally:
        stop_scheduler()


app = FastAPI(title=settings.app_name, lifespan=lifespan)

configured_origins = [
    origin.strip()
    for origin in (settings.cors_origins or "").split(",")
    if origin.strip()
]
allow_origins = configured_origins if configured_origins else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=bool(configured_origins),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(campaigns.router)
app.include_router(prospects.router)
app.include_router(replies.router)


@app.get("/health")
def health_check():
    return {"status": "ok", "app": settings.app_name}


@app.get("/api/stats")
def dashboard_stats():
    """Returns summary metrics for the Skout PWA dashboard."""
    today_prefix = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with get_db() as conn:
        campaigns_count = db_execute(
            conn, "SELECT COUNT(*) AS cnt FROM campaigns"
        ).fetchone()["cnt"]
        queued_count = db_execute(
            conn, "SELECT COUNT(*) AS cnt FROM prospects WHERE status = 'queued'"
        ).fetchone()["cnt"]
        sent_count = db_execute(
            conn,
            "SELECT COUNT(*) AS cnt FROM prospects WHERE status IN ('sent', 'followed_up')",
        ).fetchone()["cnt"]
        replied_count = db_execute(
            conn,
            "SELECT COUNT(*) AS cnt FROM prospects WHERE status IN ('replied', 'engaged')",
        ).fetchone()["cnt"]
        unread_replies = db_execute(
            conn,
            "SELECT COUNT(*) AS cnt FROM messages WHERE direction = 'inbound' AND is_read = 0",
        ).fetchone()["cnt"]
        sent_today = db_execute(
            conn,
            """
            SELECT COUNT(*) AS cnt
            FROM messages
            WHERE direction = 'outbound' AND CAST(created_at AS TEXT) LIKE ?
            """,
            (f"{today_prefix}%",),
        ).fetchone()["cnt"]

    return {
        "campaigns": campaigns_count,
        "queued": queued_count,
        "awaiting_reply": sent_count,
        "replied": replied_count,
        "unread_replies": unread_replies,
        "sent_today": sent_today,
        "daily_pitch_limit": settings.daily_pitch_limit,
    }