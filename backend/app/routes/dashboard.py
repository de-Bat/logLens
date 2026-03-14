"""
LogLens — Dashboard stats API routes.
"""
import json
from fastapi import APIRouter
from app.database import get_db
from app.models import DashboardStats, TimeSeriesPoint, DistributionItem

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats():
    """Get dashboard KPI statistics."""
    db = get_db()

    total_entries = db.execute("SELECT COUNT(*) FROM log_entries").fetchone()[0]
    total_files = db.execute("SELECT COUNT(*) FROM log_files").fetchone()[0]
    unique_templates = db.execute("SELECT COUNT(*) FROM templates").fetchone()[0]

    # Total params extracted
    total_params = 0
    try:
        result = db.execute("""
            SELECT COUNT(*) FROM log_entries WHERE params IS NOT NULL AND params != 'null'
        """).fetchone()
        total_params = result[0] if result else 0
    except Exception:
        pass

    # Ingestion duration
    ingestion_duration = 0.0
    try:
        result = db.execute("""
            SELECT EXTRACT(EPOCH FROM (completed_at - started_at))
            FROM ingestion_jobs
            WHERE status IN ('completed', 'partial')
            ORDER BY started_at DESC LIMIT 1
        """).fetchone()
        if result and result[0]:
            ingestion_duration = float(result[0])
    except Exception:
        pass

    # Anomaly counts
    anomaly_rows = db.execute("""
        SELECT severity, COUNT(*) FROM anomalies GROUP BY severity
    """).fetchall()
    anomaly_by_severity = {r[0]: r[1] for r in anomaly_rows}
    anomaly_count = sum(anomaly_by_severity.values())

    # Error rate
    error_rate = 0.0
    if total_entries > 0:
        error_count = db.execute("""
            SELECT COUNT(*) FROM log_entries
            WHERE log_level IN ('ERROR', 'FATAL', 'CRITICAL')
        """).fetchone()[0]
        error_rate = round((error_count / total_entries) * 100, 2)

    return DashboardStats(
        total_entries=total_entries,
        total_files=total_files,
        unique_templates=unique_templates,
        total_params=total_params,
        ingestion_duration_s=ingestion_duration,
        anomaly_count=anomaly_count,
        anomaly_by_severity=anomaly_by_severity,
        error_rate=error_rate
    )


@router.get("/timeseries", response_model=list[TimeSeriesPoint])
async def get_timeseries(interval: str = "1 hour"):
    """Get log volume over time."""
    db = get_db()

    valid_intervals = {"1 minute", "5 minutes", "15 minutes", "1 hour", "1 day"}
    if interval not in valid_intervals:
        interval = "1 hour"

    rows = db.execute(f"""
        SELECT time_bucket(INTERVAL '{interval}', timestamp) AS bucket,
               COUNT(*) AS cnt
        FROM log_entries
        WHERE timestamp IS NOT NULL
        GROUP BY bucket
        ORDER BY bucket
    """).fetchall()

    return [TimeSeriesPoint(timestamp=r[0], count=r[1]) for r in rows]


@router.get("/level-distribution", response_model=list[DistributionItem])
async def get_level_distribution():
    """Get log level distribution."""
    db = get_db()
    rows = db.execute("""
        SELECT COALESCE(log_level, 'UNKNOWN') AS level, COUNT(*) AS cnt
        FROM log_entries
        GROUP BY level
        ORDER BY cnt DESC
    """).fetchall()

    return [DistributionItem(label=r[0], count=r[1]) for r in rows]


@router.get("/top-templates", response_model=list[DistributionItem])
async def get_top_templates(limit: int = 10):
    """Get top templates by frequency."""
    db = get_db()
    rows = db.execute("""
        SELECT template_text, match_count
        FROM templates
        ORDER BY match_count DESC
        LIMIT ?
    """, [limit]).fetchall()

    return [DistributionItem(label=r[0][:100], count=r[1]) for r in rows]


@router.get("/files")
async def get_file_stats():
    """Get file-level statistics."""
    db = get_db()
    rows = db.execute("""
        SELECT file_id, filename, process_name, machine_name, file_date,
               row_count, error_count, file_size, status, ingestion_ts
        FROM log_files
        ORDER BY ingestion_ts DESC
    """).fetchall()

    return [{
        "file_id": r[0], "filename": r[1], "process_name": r[2],
        "machine_name": r[3], "file_date": str(r[4]) if r[4] else None,
        "row_count": r[5], "error_count": r[6], "file_size": r[7],
        "status": r[8], "ingestion_ts": str(r[9]) if r[9] else None
    } for r in rows]


@router.get("/daily-volume")
async def get_daily_volume():
    """Get daily log volume for heatmap."""
    db = get_db()
    rows = db.execute("""
        SELECT CAST(timestamp AS DATE) AS day, COUNT(*) AS cnt
        FROM log_entries
        WHERE timestamp IS NOT NULL
        GROUP BY day
        ORDER BY day
    """).fetchall()

    return [{"date": str(r[0]), "count": r[1]} for r in rows]
