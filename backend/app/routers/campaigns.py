from fastapi import APIRouter, HTTPException
from app.database import db_execute, get_db
from app.models import CampaignCreate, CampaignUpdate

router = APIRouter(prefix="/api/campaigns", tags=["campaigns"])

ALLOWED_CAMPAIGN_UPDATE_FIELDS = {
    "name",
    "project_summary",
    "value_proposition",
    "demo_link",
    "follow_up_days",
    "is_active",
}


@router.get("")
def list_campaigns():
    """Return all campaigns ordered by most recently created."""
    with get_db() as conn:
        rows = db_execute(conn, "SELECT * FROM campaigns ORDER BY id DESC").fetchall()
        return [dict(row) for row in rows]


@router.get("/{campaign_id}")
def get_campaign(campaign_id: int):
    """Fetch a single campaign by ID or return 404."""
    with get_db() as conn:
        row = db_execute(
            conn, "SELECT * FROM campaigns WHERE id = ?", (campaign_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Campaign not found")
        return dict(row)


@router.post("", status_code=201)
def create_campaign(payload: CampaignCreate):
    """Create a new outreach campaign (active by default)."""
    with get_db() as conn:
        inserted = db_execute(
            conn,
            """
            INSERT INTO campaigns (name, project_summary, value_proposition, demo_link, follow_up_days, is_active)
            VALUES (?, ?, ?, ?, ?, 1)
            RETURNING id
            """,
            (
                payload.name.strip(),
                payload.project_summary.strip(),
                payload.value_proposition.strip(),
                payload.demo_link.strip() if payload.demo_link else None,
                payload.follow_up_days,
            ),
        ).fetchone()
        new_id = inserted["id"]
        row = db_execute(
            conn, "SELECT * FROM campaigns WHERE id = ?", (new_id,)
        ).fetchone()
        return dict(row)


@router.patch("/{campaign_id}")
def update_campaign(campaign_id: int, payload: CampaignUpdate):
    """Dynamically update only the fields provided in the request body."""
    raw_updates = payload.model_dump(exclude_unset=True)
    if not raw_updates:
        raise HTTPException(status_code=400, detail="No fields provided for update")

    invalid_fields = set(raw_updates.keys()) - ALLOWED_CAMPAIGN_UPDATE_FIELDS
    if invalid_fields:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported campaign fields: {', '.join(sorted(invalid_fields))}",
        )

    updates = dict(raw_updates)
    for key in ("name", "project_summary", "value_proposition"):
        if key in updates and isinstance(updates[key], str):
            updates[key] = updates[key].strip()
    if "demo_link" in updates and isinstance(updates["demo_link"], str):
        updates["demo_link"] = updates["demo_link"].strip() or None

    set_clause = ", ".join(f"{field} = ?" for field in updates.keys())
    values = list(updates.values()) + [campaign_id]

    with get_db() as conn:
        existing = db_execute(
            conn, "SELECT id FROM campaigns WHERE id = ?", (campaign_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Campaign not found")

        db_execute(conn, f"UPDATE campaigns SET {set_clause} WHERE id = ?", values)
        row = db_execute(
            conn, "SELECT * FROM campaigns WHERE id = ?", (campaign_id,)
        ).fetchone()
        return dict(row)