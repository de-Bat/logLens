"""
LogLens — Anomaly API routes.
"""
import json
from fastapi import APIRouter, HTTPException
from app.database import get_db
from app.models import AnomalyResponse

router = APIRouter(prefix="/api/anomalies", tags=["anomalies"])


@router.get("", response_model=list[AnomalyResponse])
async def list_anomalies(
    anomaly_type: str = None,
    severity: str = None,
    limit: int = 100,
    offset: int = 0
):
    """List detected anomalies with optional filters."""
    db = get_db()
    where_clauses = []
    params = []

    if anomaly_type:
        where_clauses.append("anomaly_type = ?")
        params.append(anomaly_type)

    if severity:
        where_clauses.append("severity = ?")
        params.append(severity.upper())

    where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

    rows = db.execute(f"""
        SELECT anomaly_id, anomaly_type, severity, detected_at,
               affected_log_ids, affected_template, summary, evidence
        FROM anomalies
        WHERE {where_sql}
        ORDER BY detected_at DESC
        LIMIT ? OFFSET ?
    """, params + [limit, offset]).fetchall()

    results = []
    for r in rows:
        affected_ids = r[4]
        if isinstance(affected_ids, str):
            try:
                affected_ids = json.loads(affected_ids)
            except (json.JSONDecodeError, TypeError):
                pass
        evidence = r[7]
        if isinstance(evidence, str):
            try:
                evidence = json.loads(evidence)
            except (json.JSONDecodeError, TypeError):
                pass

        results.append(AnomalyResponse(
            anomaly_id=r[0], anomaly_type=r[1], severity=r[2],
            detected_at=r[3], affected_log_ids=affected_ids,
            affected_template=r[5], summary=r[6], evidence=evidence
        ))

    return results


@router.get("/count")
async def anomaly_count():
    """Get anomaly counts by severity."""
    db = get_db()
    rows = db.execute("""
        SELECT severity, COUNT(*) as cnt
        FROM anomalies GROUP BY severity
    """).fetchall()
    by_severity = {r[0]: r[1] for r in rows}
    total = sum(by_severity.values())
    return {"total": total, "by_severity": by_severity}


@router.get("/{anomaly_id}", response_model=AnomalyResponse)
async def get_anomaly(anomaly_id: str):
    """Get a specific anomaly by ID."""
    db = get_db()
    r = db.execute("""
        SELECT anomaly_id, anomaly_type, severity, detected_at,
               affected_log_ids, affected_template, summary, evidence
        FROM anomalies WHERE anomaly_id = ?
    """, [anomaly_id]).fetchone()

    if not r:
        raise HTTPException(404, "Anomaly not found")

    return AnomalyResponse(
        anomaly_id=r[0], anomaly_type=r[1], severity=r[2],
        detected_at=r[3], affected_log_ids=r[4],
        affected_template=r[5], summary=r[6], evidence=r[7]
    )
