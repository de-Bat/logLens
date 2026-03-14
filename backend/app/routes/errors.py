"""
LogLens — Error journal API routes.
"""
import uuid
import json
from fastapi import APIRouter
from app.database import get_db
from app.models import ErrorRecord, ErrorRecordCreate

router = APIRouter(prefix="/api/errors", tags=["errors"])


@router.get("", response_model=list[ErrorRecord])
async def list_errors(
    source: str = None,
    severity: str = None,
    limit: int = 100,
    offset: int = 0
):
    """List errors from the error journal."""
    db = get_db()
    where_clauses = []
    params = []

    if source:
        where_clauses.append("source = ?")
        params.append(source)

    if severity:
        where_clauses.append("severity = ?")
        params.append(severity.upper())

    where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

    rows = db.execute(f"""
        SELECT error_id, source, severity, error_type, message,
               stack_trace, context, file_id, phase, route, created_at
        FROM error_journal
        WHERE {where_sql}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
    """, params + [limit, offset]).fetchall()

    return [ErrorRecord(
        error_id=r[0], source=r[1], severity=r[2], error_type=r[3],
        message=r[4], stack_trace=r[5], context=r[6], file_id=r[7],
        phase=r[8], route=r[9], created_at=r[10]
    ) for r in rows]


@router.get("/count")
async def error_count(since: str = None):
    """Get error count, optionally since a timestamp."""
    db = get_db()
    if since:
        count = db.execute("""
            SELECT COUNT(*) FROM error_journal WHERE created_at >= ?
        """, [since]).fetchone()[0]
    else:
        count = db.execute("SELECT COUNT(*) FROM error_journal").fetchone()[0]
    return {"count": count}


@router.post("")
async def report_error(error: ErrorRecordCreate):
    """Report a frontend error to the error journal."""
    db = get_db()
    error_id = str(uuid.uuid4())
    db.execute("""
        INSERT INTO error_journal (error_id, source, severity, error_type,
            message, stack_trace, context, route, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, current_timestamp)
    """, [
        error_id, error.source, error.severity, error.error_type,
        error.message, error.stack_trace,
        json.dumps(error.context) if error.context else None,
        error.route
    ])
    return {"error_id": error_id, "status": "recorded"}
