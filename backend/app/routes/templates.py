"""
LogLens — Template API routes.
"""
import json
from fastapi import APIRouter, HTTPException
from app.database import get_db
from app.models import TemplateResponse

router = APIRouter(prefix="/api/templates", tags=["templates"])


@router.get("", response_model=list[TemplateResponse])
async def list_templates(
    sort_by: str = "match_count",
    sort_dir: str = "DESC",
    limit: int = 100,
    offset: int = 0
):
    """List all templates sorted by frequency."""
    db = get_db()
    valid_sorts = {"match_count", "first_seen_ts", "last_seen_ts", "template_text"}
    sort_field = sort_by if sort_by in valid_sorts else "match_count"
    direction = "ASC" if sort_dir.upper() == "ASC" else "DESC"

    rows = db.execute(f"""
        SELECT template_id, template_text, param_names, match_count,
               first_seen_ts, last_seen_ts, example_line
        FROM templates
        ORDER BY {sort_field} {direction}
        LIMIT ? OFFSET ?
    """, [limit, offset]).fetchall()

    return [TemplateResponse(
        template_id=r[0], template_text=r[1],
        param_names=json.loads(r[2]) if isinstance(r[2], str) else r[2],
        match_count=r[3] or 0,
        first_seen_ts=r[4], last_seen_ts=r[5], example_line=r[6]
    ) for r in rows]


@router.get("/count")
async def template_count():
    """Get total template count."""
    db = get_db()
    count = db.execute("SELECT COUNT(*) FROM templates").fetchone()[0]
    return {"count": count}


@router.get("/{template_id}", response_model=TemplateResponse)
async def get_template(template_id: str):
    """Get a specific template by ID."""
    db = get_db()
    r = db.execute("""
        SELECT template_id, template_text, param_names, match_count,
               first_seen_ts, last_seen_ts, example_line
        FROM templates WHERE template_id = ?
    """, [template_id]).fetchone()

    if not r:
        raise HTTPException(404, "Template not found")

    return TemplateResponse(
        template_id=r[0], template_text=r[1],
        param_names=json.loads(r[2]) if isinstance(r[2], str) else r[2],
        match_count=r[3] or 0,
        first_seen_ts=r[4], last_seen_ts=r[5], example_line=r[6]
    )
