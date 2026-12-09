import csv
import io
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from pydantic import EmailStr, TypeAdapter, ValidationError
from app.database import db_execute, get_db
from app.models import ProspectCreate

router = APIRouter(prefix="/api/prospects", tags=["prospects"])
_email_adapter = TypeAdapter(EmailStr)


@router.get("")
def list_prospects(campaign_id: Optional[int] = Query(default=None)):
    with get_db() as conn:
        if campaign_id is not None:
            rows = db_execute(
                conn,
                "SELECT * FROM prospects WHERE campaign_id = ? ORDER BY id DESC",
                (campaign_id,),
            ).fetchall()
        else:
            rows = db_execute(conn, "SELECT * FROM prospects ORDER BY id DESC").fetchall()
        return [dict(row) for row in rows]


@router.post("", status_code=201)
def add_prospect(payload: ProspectCreate):
    clean_email = str(payload.email).strip().lower()
    with get_db() as conn:
        campaign = db_execute(
            conn, "SELECT id FROM campaigns WHERE id = ?", (payload.campaign_id,)
        ).fetchone()
        if not campaign:
            raise HTTPException(status_code=404, detail="Campaign not found")

        duplicate = db_execute(
            conn,
            "SELECT id FROM prospects WHERE campaign_id = ? AND email = ?",
            (payload.campaign_id, clean_email),
        ).fetchone()
        if duplicate:
            raise HTTPException(
                status_code=409, detail="Prospect email already exists in this campaign"
            )

        inserted = db_execute(
            conn,
            """
            INSERT INTO prospects (campaign_id, full_name, email, company_or_brand, notes)
            VALUES (?, ?, ?, ?, ?)
            RETURNING id
            """,
            (
                payload.campaign_id,
                payload.full_name.strip() if payload.full_name else None,
                clean_email,
                payload.company_or_brand.strip() if payload.company_or_brand else None,
                payload.notes.strip() if payload.notes else None,
            ),
        ).fetchone()
        new_id = inserted["id"]
        row = db_execute(
            conn, "SELECT * FROM prospects WHERE id = ?", (new_id,)
        ).fetchone()
        return dict(row)


@router.post("/upload-csv", status_code=201)
async def upload_prospects_csv(
    campaign_id: int = Form(...),
    file: UploadFile = File(...),
):
    """
    Bulk-imports prospects from a CSV file.
    Expected columns (case-insensitive): email (required), full_name, company_or_brand, notes.
    """
    raw_bytes = await file.read()
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(
            status_code=400, detail="CSV file must be UTF-8 encoded"
        ) from exc

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise HTTPException(
            status_code=400, detail="CSV file is empty or missing headers"
        )

    header_map = {h.strip().lower(): h for h in reader.fieldnames if h}
    if "email" not in header_map:
        raise HTTPException(
            status_code=400, detail="CSV must contain an 'email' column"
        )

    added = 0
    skipped = 0
    errors: list[str] = []

    with get_db() as conn:
        campaign = db_execute(
            conn, "SELECT id FROM campaigns WHERE id = ?", (campaign_id,)
        ).fetchone()
        if not campaign:
            raise HTTPException(status_code=404, detail="Campaign not found")

        for line_num, row in enumerate(reader, start=2):
            raw_email = (row.get(header_map["email"]) or "").strip().lower()
            if not raw_email:
                skipped += 1
                continue

            try:
                _email_adapter.validate_python(raw_email)
            except ValidationError:
                errors.append(f"Row {line_num}: invalid email '{raw_email}'")
                continue

            exists = db_execute(
                conn,
                "SELECT id FROM prospects WHERE campaign_id = ? AND email = ?",
                (campaign_id, raw_email),
            ).fetchone()
            if exists:
                skipped += 1
                continue

            full_name = (row.get(header_map.get("full_name", "")) or "").strip() or None
            company = (
                row.get(header_map.get("company_or_brand", "")) or ""
            ).strip() or None
            notes = (row.get(header_map.get("notes", "")) or "").strip() or None

            db_execute(
                conn,
                """
                INSERT INTO prospects (campaign_id, full_name, email, company_or_brand, notes)
                VALUES (?, ?, ?, ?, ?)
                """,
                (campaign_id, full_name, raw_email, company, notes),
            )
            added += 1

    return {"added": added, "skipped": skipped, "errors": errors}