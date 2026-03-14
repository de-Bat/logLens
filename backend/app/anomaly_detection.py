"""
LogLens — Anomaly detection engine (subset: Z-score volume spike,
new template, rare template).
"""
import uuid
import json
import numpy as np
from datetime import datetime
from app.database import get_db


def run_anomaly_detection(job_id: str, progress_callback=None):
    """
    Run anomaly detection strategies on the ingested data.
    Subset v1: volume spike, new template, rare template.
    """
    db = get_db()
    anomalies_found = 0

    try:
        # ── Strategy 1: Volume Spike (Z-score) ────────────────
        if progress_callback:
            progress_callback("Anomaly detection: volume spike analysis")

        anomalies_found += _detect_volume_spikes(db)

        # ── Strategy 2: New Template Detection ─────────────────
        if progress_callback:
            progress_callback("Anomaly detection: new template detection")

        anomalies_found += _detect_new_templates(db)

        # ── Strategy 3: Rare Template Detection ────────────────
        if progress_callback:
            progress_callback("Anomaly detection: rare template detection")

        anomalies_found += _detect_rare_templates(db)

        # Update job with anomaly count
        db.execute("""
            UPDATE ingestion_jobs
            SET total_anomalies = ?
            WHERE job_id = ?
        """, [anomalies_found, job_id])

    except Exception as e:
        _log_error(db, f"Anomaly detection failed: {str(e)}", "anomaly_scan")

    return anomalies_found


def _detect_volume_spikes(db) -> int:
    """Detect log volume spikes using Z-score on per-minute counts."""
    count = 0

    # Get Z-score threshold from settings
    threshold_row = db.execute(
        "SELECT value FROM settings WHERE key = 'anomaly_zscore_threshold'"
    ).fetchone()
    z_threshold = float(threshold_row[0]) if threshold_row else 3.0

    # Bucket log entries by minute
    rows = db.execute("""
        SELECT time_bucket(INTERVAL '1 minute', timestamp) AS bucket,
               COUNT(*) AS cnt
        FROM log_entries
        WHERE timestamp IS NOT NULL
        GROUP BY bucket
        ORDER BY bucket
    """).fetchall()

    if len(rows) < 3:
        return 0

    counts = np.array([r[1] for r in rows], dtype=float)
    mean_count = np.mean(counts)
    std_count = np.std(counts)

    if std_count == 0:
        return 0

    z_scores = (counts - mean_count) / std_count

    for i, z in enumerate(z_scores):
        if abs(z) > z_threshold:
            bucket_ts = rows[i][0]
            bucket_count = int(counts[i])
            direction = "spike" if z > 0 else "drop"

            # Find affected log entry IDs in this bucket
            affected = db.execute("""
                SELECT entry_id FROM log_entries
                WHERE timestamp >= ? AND timestamp < ? + INTERVAL '1 minute'
                LIMIT 100
            """, [bucket_ts, bucket_ts]).fetchall()

            affected_ids = [r[0] for r in affected]

            anomaly_id = str(uuid.uuid4())
            db.execute("""
                INSERT INTO anomalies (anomaly_id, anomaly_type, severity,
                    detected_at, affected_log_ids, summary, evidence)
                VALUES (?, 'VOLUME_SPIKE', ?, current_timestamp, ?, ?, ?)
            """, [
                anomaly_id,
                "HIGH" if abs(z) > z_threshold * 1.5 else "MEDIUM",
                json.dumps(affected_ids),
                f"Volume {direction} at {bucket_ts}: {bucket_count} entries/min "
                f"(z-score: {z:.2f}, threshold: {z_threshold})",
                json.dumps({"z_score": round(float(z), 4), "count": bucket_count,
                            "mean": round(float(mean_count), 2),
                            "std": round(float(std_count), 2),
                            "threshold": z_threshold, "direction": direction})
            ])

            # Mark affected entries as anomalous
            if affected_ids:
                db.execute(f"""
                    UPDATE log_entries SET is_anomalous = true
                    WHERE entry_id IN ({','.join('?' for _ in affected_ids)})
                """, affected_ids)

            count += 1

    return count


def _detect_new_templates(db) -> int:
    """Detect templates that appeared for the first time (novelty)."""
    count = 0

    # Templates where first_seen == last_seen and only 1 match
    rows = db.execute("""
        SELECT template_id, template_text, first_seen_ts, example_line
        FROM templates
        WHERE match_count = 1
    """).fetchall()

    for row in rows:
        template_id, template_text, first_seen, example = row

        # Find affected log entries
        affected = db.execute("""
            SELECT entry_id FROM log_entries
            WHERE template_id = ?
            LIMIT 50
        """, [template_id]).fetchall()
        affected_ids = [r[0] for r in affected]

        anomaly_id = str(uuid.uuid4())
        db.execute("""
            INSERT INTO anomalies (anomaly_id, anomaly_type, severity,
                detected_at, affected_log_ids, affected_template, summary, evidence)
            VALUES (?, 'NEW_TEMPLATE', 'LOW', current_timestamp, ?, ?, ?, ?)
        """, [
            anomaly_id,
            json.dumps(affected_ids),
            template_id,
            f"New template detected (single occurrence): {template_text[:200]}",
            json.dumps({"template_text": template_text, "example": example})
        ])
        count += 1

    return count


def _detect_rare_templates(db) -> int:
    """Detect templates with frequency below configured percentile."""
    count = 0

    # Get percentile from settings
    pct_row = db.execute(
        "SELECT value FROM settings WHERE key = 'anomaly_rare_percentile'"
    ).fetchone()
    percentile = int(pct_row[0]) if pct_row else 5

    # Get all template match counts
    rows = db.execute("""
        SELECT template_id, template_text, match_count, example_line
        FROM templates
        WHERE match_count > 1
        ORDER BY match_count
    """).fetchall()

    if len(rows) < 5:
        return 0

    counts = np.array([r[2] for r in rows], dtype=float)
    threshold = np.percentile(counts, percentile)

    for row in rows:
        template_id, template_text, match_count, example = row
        if match_count <= threshold:
            affected = db.execute("""
                SELECT entry_id FROM log_entries
                WHERE template_id = ?
                LIMIT 50
            """, [template_id]).fetchall()
            affected_ids = [r[0] for r in affected]

            anomaly_id = str(uuid.uuid4())
            db.execute("""
                INSERT INTO anomalies (anomaly_id, anomaly_type, severity,
                    detected_at, affected_log_ids, affected_template, summary, evidence)
                VALUES (?, 'RARE_TEMPLATE', 'LOW', current_timestamp, ?, ?, ?, ?)
            """, [
                anomaly_id,
                json.dumps(affected_ids),
                template_id,
                f"Rare template ({match_count} occurrences, "
                f"below {percentile}th percentile): {template_text[:200]}",
                json.dumps({"template_text": template_text,
                            "match_count": match_count,
                            "percentile_threshold": percentile,
                            "count_threshold": float(threshold)})
            ])
            count += 1

    return count


def _log_error(db, message: str, phase: str):
    """Log an error to the error journal."""
    import traceback
    error_id = str(uuid.uuid4())
    db.execute("""
        INSERT INTO error_journal (error_id, source, severity, error_type,
            message, stack_trace, phase, created_at)
        VALUES (?, 'backend', 'ERROR', 'AnomalyDetectionError', ?, ?, ?, current_timestamp)
    """, [error_id, message, traceback.format_exc(), phase])
