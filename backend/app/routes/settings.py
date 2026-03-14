"""
LogLens — Settings API routes.
"""
from fastapi import APIRouter
from app.database import get_db
from app.models import SettingsResponse, SettingsUpdate

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("", response_model=SettingsResponse)
async def get_settings():
    """Get current application settings."""
    db = get_db()
    rows = db.execute("SELECT key, value FROM settings").fetchall()
    settings_map = {r[0]: r[1] for r in rows}

    return SettingsResponse(
        drain3_sim_th=float(settings_map.get("drain3_sim_th", "0.4")),
        drain3_depth=int(settings_map.get("drain3_depth", "4")),
        anomaly_zscore_threshold=float(settings_map.get("anomaly_zscore_threshold", "3.0")),
        anomaly_rare_percentile=int(settings_map.get("anomaly_rare_percentile", "5")),
    )


@router.put("")
async def update_settings(update: SettingsUpdate):
    """Update application settings."""
    db = get_db()

    if update.drain3_sim_th is not None:
        db.execute("UPDATE settings SET value = ? WHERE key = 'drain3_sim_th'",
                   [str(update.drain3_sim_th)])

    if update.drain3_depth is not None:
        db.execute("UPDATE settings SET value = ? WHERE key = 'drain3_depth'",
                   [str(update.drain3_depth)])

    if update.anomaly_zscore_threshold is not None:
        db.execute("UPDATE settings SET value = ? WHERE key = 'anomaly_zscore_threshold'",
                   [str(update.anomaly_zscore_threshold)])

    if update.anomaly_rare_percentile is not None:
        db.execute("UPDATE settings SET value = ? WHERE key = 'anomaly_rare_percentile'",
                   [str(update.anomaly_rare_percentile)])

    return {"status": "updated"}


@router.delete("/reset")
async def reset_database():
    """Wipes all data except settings, and restarts sequences."""
    db = get_db()
    
    # Delete all data
    db.execute("DELETE FROM log_entries;")
    db.execute("DELETE FROM anomalies;")
    db.execute("DELETE FROM log_files;")
    db.execute("DELETE FROM templates;")
    db.execute("DELETE FROM ingestion_jobs;")
    db.execute("DELETE FROM error_journal;")
    
    # Reset Sequences
    db.execute("DROP SEQUENCE IF EXISTS seq_file_id;")
    db.execute("CREATE SEQUENCE seq_file_id START 1;")
    db.execute("DROP SEQUENCE IF EXISTS seq_entry_id;")
    db.execute("CREATE SEQUENCE seq_entry_id START 1;")
    
    # Reset Drain3 state by truncating the state file
    import os
    from app.database import DATA_DIR
    state_file = DATA_DIR / "drain3_state.bin"
    if state_file.exists():
        os.remove(state_file)
        
    return {"status": "reset_successful"}
