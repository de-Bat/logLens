"""
LogLens — CSV ingestion pipeline with streaming parse, header detection,
template mining, and WebSocket progress reporting.
"""
import csv
import io
import json
import re
import uuid
import time
from datetime import datetime
from pathlib import Path
from typing import Callable, Optional

from app.database import get_db, DATA_DIR
from app.template_mining import LogTemplateMiner


UPLOAD_DIR = DATA_DIR / "uploads"
FILENAME_PATTERN = re.compile(
    r"^(?P<process>.+?)_(?P<machine>.+?)_(?P<date>\d{8})_(?P<index>\d+)\.log$"
)

BATCH_SIZE = 500  # Drain3 batch flush interval
INSERT_BATCH_SIZE = 5000  # DB insert batch size


def parse_filename(filename: str) -> dict:
    """Extract metadata from log filename convention."""
    m = FILENAME_PATTERN.match(filename)
    if m:
        date_str = m.group("date")
        try:
            file_date = datetime.strptime(date_str, "%Y%m%d").date()
        except ValueError:
            file_date = None
        return {
            "process_name": m.group("process"),
            "machine_name": m.group("machine"),
            "file_date": file_date,
            "file_index": int(m.group("index")),
        }
    return {
        "process_name": None,
        "machine_name": None,
        "file_date": None,
        "file_index": None,
    }


def is_header_line(line: list[str]) -> bool:
    """Heuristic: a header line has all-alphabetical fields (with underscores)."""
    if not line:
        return False
    # Strip non-alphanumeric characters like BOMs before matching
    return all(re.match(r"^[a-zA-Z_]+$", re.sub(r"^[^a-zA-Z_]+", "", field.strip())) for field in line if field.strip())


def parse_timestamp(ts_str: str) -> Optional[datetime]:
    """Try to parse common timestamp formats."""
    if not ts_str:
        return None
    formats = [
        "%Y-%m-%dT%H:%M:%S.%f",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d %H:%M:%S.%f",
        "%Y-%m-%d %H:%M:%S",
        "%m/%d/%Y %H:%M:%S",
        "%d/%m/%Y %H:%M:%S",
    ]
    ts_str = ts_str.strip().rstrip("Z")
    for fmt in formats:
        try:
            return datetime.strptime(ts_str, fmt)
        except ValueError:
            continue
    return None


async def ingest_files(
    file_contents: list[tuple[str, bytes]],
    job_id: str,
    progress_callback: Optional[Callable] = None
):
    """
    Main ingestion pipeline. Processes a list of (filename, bytes) pairs.
    """
    db = get_db()
    miner = LogTemplateMiner()
    miner.load_state()

    total_files = len(file_contents)
    total_rows = 0
    start_time = time.time()
    errors = []

    # Update job status
    db.execute("""
        UPDATE ingestion_jobs
        SET status = 'running', total_files = ?, current_phase = 'ingestion'
        WHERE job_id = ?
    """, [total_files, job_id])

    for file_idx, (filename, content) in enumerate(file_contents):
        try:
            # Check if job was cancelled
            job_status = db.execute("SELECT status FROM ingestion_jobs WHERE job_id = ?", [job_id]).fetchone()
            if job_status and job_status[0] == 'stopped':
                errors.append("Job cancelled by user.")
                break

            if progress_callback:
                await progress_callback({
                    "phase": "ingestion",
                    "file": filename,
                    "file_num": file_idx + 1,
                    "total_files": total_files,
                    "progress_pct": round((file_idx / total_files) * 100, 1)
                })

            file_rows = await _ingest_single_file(
                db, miner, filename, content, job_id, file_idx, total_files,
                progress_callback
            )
            total_rows += file_rows

            # Update progress
            db.execute("""
                UPDATE ingestion_jobs
                SET processed_files = ?, progress_pct = ?,
                    total_rows = ?, total_templates = (SELECT COUNT(*) FROM templates)
                WHERE job_id = ?
            """, [file_idx + 1, round(((file_idx + 1) / total_files) * 100, 1),
                  total_rows, job_id])

        except Exception as e:
            error_msg = f"Error processing {filename}: {str(e)}"
            errors.append(error_msg)
            _log_error(db, error_msg, "ingestion", filename)

    # Save Drain3 state
    miner.save_state()

    # Build indexes
    if progress_callback:
        await progress_callback({
            "phase": "indexing",
            "progress_pct": 95.0,
            "message": "Building indexes..."
        })
    _build_indexes(db)

    elapsed = time.time() - start_time

    # Update job as completed
    db.execute("""
        UPDATE ingestion_jobs
        SET status = ?, completed_at = current_timestamp,
            progress_pct = 100.0, current_phase = 'completed',
            total_rows = ?,
            total_templates = (SELECT COUNT(*) FROM templates),
            errors = ?
        WHERE job_id = ?
    """, [
        "partial" if errors else "completed",
        total_rows,
        json.dumps(errors),
        job_id
    ])

    return {
        "job_id": job_id,
        "total_files": total_files,
        "total_rows": total_rows,
        "elapsed_seconds": round(elapsed, 2),
        "errors": errors
    }

async def _ingest_single_file(
    db, miner, filename, content, job_id, file_idx, total_files,
    progress_callback
) -> int:
    """Process a single CSV log file using stream parsing for ragged rows."""
    # Parse filename metadata
    meta = parse_filename(filename)

    # Insert file record
    file_id_row = db.execute("""
        INSERT INTO log_files (filename, process_name, machine_name,
                               file_date, file_index, file_size, status)
        VALUES (?, ?, ?, ?, ?, ?, 'processing')
        RETURNING file_id
    """, [filename, meta["process_name"], meta["machine_name"],
          meta["file_date"], meta["file_index"], len(content)]).fetchone()

    file_id = file_id_row[0]

    # Stream CSV
    text = content.decode("utf-8", errors="replace")
    reader = csv.reader(io.StringIO(text))

    current_headers = None
    rows_batch = []
    row_count = 0
    error_count = 0

    for line_num, row in enumerate(reader, start=1):
        if not row:
            continue

        # Detect header line
        if is_header_line(row):
            current_headers = [h.strip().lower() for h in row]
            continue

        if current_headers is None:
            # No header yet — try to treat first row as header
            if line_num == 1:
                current_headers = [h.strip().lower() for h in row]
                continue
            else:
                # Use generic headers
                current_headers = [f"field_{i}" for i in range(len(row))]

        # Map row to fields
        try:
            record = _map_row_to_record(row, current_headers, file_id, line_num)

            # Template mining — feed raw message
            if record.get("raw_message"):
                template_id, params = miner.process_message(record["raw_message"])
                record["template_id"] = template_id
                # Avoid json.dumps if params is None or empty
                record["params"] = json.dumps(params) if params else None

            rows_batch.append(record)
            row_count += 1

            # Batch insert
            if len(rows_batch) >= INSERT_BATCH_SIZE:
                _batch_insert(db, rows_batch)
                miner.flush_templates()
                rows_batch = []

        except Exception as e:
            error_count += 1
            import traceback
            error_msg = f"Row mapping failed: {str(e)}"
            _log_error(db, error_msg, "ingestion_row", filename)

    # Insert remaining
    if rows_batch:
        _batch_insert(db, rows_batch)
        miner.flush_templates()

    # Update file record
    db.execute("""
        UPDATE log_files
        SET row_count = ?, error_count = ?, status = 'completed'
        WHERE file_id = ?
    """, [row_count, error_count, file_id])

    return row_count


def _map_row_to_record(row: list[str], headers: list[str],
                       file_id: int, line_num: int) -> dict:
    """Map a CSV row to a log entry record."""
    record = {
        "file_id": file_id,
        "line_number": line_num,
        "timestamp": None,
        "log_level": None,
        "thread_id": None,
        "module": None,
        "raw_message": None,
        "template_id": None,
        "params": None,
    }

    field_map = {}
    for i, header in enumerate(headers):
        if i < len(row):
            field_map[header] = row[i].strip()

    # Map known fields via headers
    for ts_name in ["timestamp", "time", "date", "datetime", "ts"]:
        if ts_name in field_map:
            record["timestamp"] = parse_timestamp(field_map[ts_name])
            break

    for lvl_name in ["loglevel", "log_level", "level", "severity"]:
        if lvl_name in field_map:
            record["log_level"] = field_map[lvl_name].strip(" []").upper()
            break

    for tid_name in ["threadid", "thread_id", "thread", "tid"]:
        if tid_name in field_map:
            record["thread_id"] = field_map[tid_name].strip(" []")
            break

    for mod_name in ["module", "component", "source", "logger", "class"]:
        if mod_name in field_map:
            record["module"] = field_map[mod_name]
            break

    for msg_name in ["message", "msg", "text", "body"]:
        if msg_name in field_map:
            record["raw_message"] = field_map[msg_name]
            break

    # If generic headers were used (meaning no real header row), try positional fallback
    if "field_0" in field_map and len(row) >= 4:
        if not record["timestamp"]:
            record["timestamp"] = parse_timestamp(row[0].strip(" []"))
        if not record["log_level"]:
            lvl = row[1].strip(" []").upper()
            if lvl in ["TRACE", "DEBUG", "INFO", "WARN", "WARNING", "ERROR", "FATAL", "CRITICAL"]:
                record["log_level"] = lvl
        if not record["thread_id"]:
            record["thread_id"] = row[2].strip(" []")
        if not record["raw_message"]:
            msg_parts = row[-1].strip().split(" - ", 1)
            if len(msg_parts) == 2 and not record["module"]:
                record["module"] = msg_parts[0].strip()
                record["raw_message"] = msg_parts[1].strip()
            else:
                record["raw_message"] = row[-1].strip()
    elif not record["raw_message"] and row:
        # Absolute fallback to last column
        record["raw_message"] = row[-1].strip()

    return record


def _batch_insert(db, rows: list[dict]):
    """Bulk insert log entries."""
    if not rows:
        return
        
    insert_data = [
        (
            row["file_id"], row["line_number"], row["timestamp"],
            row["log_level"], row["thread_id"], row["module"],
            row["raw_message"], row["template_id"], row.get("params")
        )
        for row in rows
    ]
    
    db.executemany("""
        INSERT INTO log_entries (file_id, line_number, timestamp, log_level,
            thread_id, module, raw_message, template_id, params)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, insert_data)


def _build_indexes(db):
    """Create indexes after bulk insertion."""
    try:
        db.execute("CREATE INDEX IF NOT EXISTS idx_entries_ts ON log_entries(timestamp)")
        db.execute("CREATE INDEX IF NOT EXISTS idx_entries_level ON log_entries(log_level)")
        db.execute("CREATE INDEX IF NOT EXISTS idx_entries_file ON log_entries(file_id)")
        db.execute("CREATE INDEX IF NOT EXISTS idx_entries_template ON log_entries(template_id)")
        db.execute("CREATE INDEX IF NOT EXISTS idx_anomalies_type ON anomalies(anomaly_type)")
        db.execute("CREATE INDEX IF NOT EXISTS idx_anomalies_severity ON anomalies(severity)")
    except Exception:
        pass  # Indexes already exist


def _log_error(db, message: str, phase: str, filename: str = None):
    """Log an ingestion error."""
    import traceback
    error_id = str(uuid.uuid4())
    try:
        db.execute("""
            INSERT INTO error_journal (error_id, source, severity, error_type,
                message, stack_trace, phase, created_at)
            VALUES (?, 'backend', 'ERROR', 'IngestionError', ?, ?, ?, current_timestamp)
        """, [error_id, message, traceback.format_exc(), phase])
    except Exception:
        pass
