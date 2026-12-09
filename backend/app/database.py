import os
import sqlite3
from contextlib import contextmanager
from typing import Any, Sequence
from urllib.parse import urlparse

import psycopg2
from psycopg2.extras import RealDictCursor

from app.config import settings


def _get_database_url() -> str:
    return (os.getenv("DATABASE_URL") or getattr(settings, "database_url", "") or "").strip()


def _normalize_postgres_url(url: str) -> str:
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    parsed = urlparse(url)
    query_parts = [q for q in parsed.query.split("&") if q]
    if not any(q.lower().startswith("sslmode=") for q in query_parts):
        query_parts.append("sslmode=require")
    return parsed._replace(query="&".join(query_parts)).geturl()


def is_postgres() -> bool:
    return bool(_get_database_url())


def adapt_sql(sql: str) -> str:
    """Converts '?' SQLite placeholders to '%s' for PostgreSQL."""
    return sql.replace("?", "%s") if is_postgres() else sql


def db_execute(conn: Any, sql: str, params: Sequence[Any] = ()):
    """Executes SQL with dialect-safe placeholders on either Postgres or SQLite."""
    cur = conn.cursor()
    cur.execute(adapt_sql(sql), params)
    return cur


def ensure_db_dir() -> None:
    if is_postgres():
        return
    db_dir = os.path.dirname(os.path.abspath(settings.database_path))
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)


@contextmanager
def get_db():
    if is_postgres():
        dsn = _normalize_postgres_url(_get_database_url())
        conn = psycopg2.connect(dsn, cursor_factory=RealDictCursor)
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    else:
        ensure_db_dir()
        conn = sqlite3.connect(settings.database_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def init_db() -> None:
    with get_db() as conn:
        cursor = conn.cursor()

        if is_postgres():
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS campaigns (
                id SERIAL PRIMARY KEY,
                name TEXT NOT NULL,
                project_summary TEXT NOT NULL,
                value_proposition TEXT NOT NULL,
                demo_link TEXT,
                follow_up_days INTEGER NOT NULL DEFAULT 2,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS prospects (
                id SERIAL PRIMARY KEY,
                campaign_id INTEGER NOT NULL,
                full_name TEXT,
                email TEXT NOT NULL,
                company_or_brand TEXT,
                notes TEXT,
                status TEXT NOT NULL DEFAULT 'queued',
                gmail_thread_id TEXT,
                gmail_message_id TEXT,
                sent_at TIMESTAMP,
                follow_up_sent_at TIMESTAMP,
                follow_up_count INTEGER NOT NULL DEFAULT 0,
                last_reply_at TIMESTAMP,
                intent_label TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id SERIAL PRIMARY KEY,
                prospect_id INTEGER NOT NULL,
                direction TEXT NOT NULL,
                stage TEXT NOT NULL,
                subject TEXT,
                body TEXT NOT NULL,
                intent_label TEXT,
                suggested_reply TEXT,
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (prospect_id) REFERENCES prospects (id) ON DELETE CASCADE
            )
            """)
        else:
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS campaigns (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                project_summary TEXT NOT NULL,
                value_proposition TEXT NOT NULL,
                demo_link TEXT,
                follow_up_days INTEGER NOT NULL DEFAULT 2,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS prospects (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                campaign_id INTEGER NOT NULL,
                full_name TEXT,
                email TEXT NOT NULL,
                company_or_brand TEXT,
                notes TEXT,
                status TEXT NOT NULL DEFAULT 'queued',
                gmail_thread_id TEXT,
                gmail_message_id TEXT,
                sent_at TIMESTAMP,
                follow_up_sent_at TIMESTAMP,
                follow_up_count INTEGER NOT NULL DEFAULT 0,
                last_reply_at TIMESTAMP,
                intent_label TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE
            )
            """)

            cursor.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                prospect_id INTEGER NOT NULL,
                direction TEXT NOT NULL,
                stage TEXT NOT NULL,
                subject TEXT,
                body TEXT NOT NULL,
                intent_label TEXT,
                suggested_reply TEXT,
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (prospect_id) REFERENCES prospects (id) ON DELETE CASCADE
            )
            """)