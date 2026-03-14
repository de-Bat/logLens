"""
LogLens — Query engine: translates structured QueryRequest → parameterized SQL.
"""
import json
from app.database import get_db
from app.models import QueryRequest, QueryResponse, LogEntryResponse


def execute_query(req: QueryRequest) -> QueryResponse:
    """Execute a structured query against log_entries."""
    db = get_db()

    where_clauses = []
    params = []

    # Free-text search
    if req.search:
        where_clauses.append("raw_message ILIKE ?")
        params.append(f"%{req.search}%")

    # Log level filter
    if req.log_level:
        where_clauses.append("log_level = ?")
        params.append(req.log_level.upper())

    # File ID filter
    if req.file_id:
        where_clauses.append("file_id = ?")
        params.append(req.file_id)

    if req.file_ids:
        placeholders = ",".join("?" for _ in req.file_ids)
        where_clauses.append(f"file_id IN ({placeholders})")
        params.extend(req.file_ids)

    # Template filter
    if req.template_id:
        where_clauses.append("template_id = ?")
        params.append(req.template_id)

    # Time range
    if req.time_start:
        where_clauses.append("timestamp >= ?")
        params.append(req.time_start)

    if req.time_end:
        where_clauses.append("timestamp <= ?")
        params.append(req.time_end)

    # Parameter filter
    if req.param_filter:
        for key, value in req.param_filter.items():
            where_clauses.append(f"json_extract_string(params, '$.{key}') = ?")
            params.append(value)

    # Anomalous only
    if req.anomalous_only:
        where_clauses.append("is_anomalous = true")

    where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

    # Validate sort field
    valid_sort_fields = {"timestamp", "entry_id", "log_level", "file_id",
                         "module", "line_number", "template_id"}
    sort_field = req.sort_field if req.sort_field in valid_sort_fields else "timestamp"
    sort_dir = "ASC" if req.sort_dir.upper() == "ASC" else "DESC"

    # Count total
    count_sql = f"SELECT COUNT(*) FROM log_entries WHERE {where_sql}"
    total_count = db.execute(count_sql, params).fetchone()[0]

    # Fetch page
    offset = req.page * req.page_size
    query_sql = f"""
        SELECT entry_id, file_id, line_number, timestamp, log_level,
               thread_id, module, raw_message, template_id, params, is_anomalous
        FROM log_entries
        WHERE {where_sql}
        ORDER BY {sort_field} {sort_dir}
        LIMIT ? OFFSET ?
    """
    rows = db.execute(query_sql, params + [req.page_size, offset]).fetchall()

    entries = []
    for row in rows:
        params_val = row[9]
        if isinstance(params_val, str):
            try:
                params_val = json.loads(params_val)
            except (json.JSONDecodeError, TypeError):
                pass

        entries.append(LogEntryResponse(
            entry_id=row[0],
            file_id=row[1],
            line_number=row[2],
            timestamp=row[3],
            log_level=row[4],
            thread_id=row[5],
            module=row[6],
            raw_message=row[7],
            template_id=row[8],
            params=params_val,
            is_anomalous=bool(row[10])
        ))

    return QueryResponse(
        entries=entries,
        total_count=total_count,
        page=req.page,
        page_size=req.page_size,
        has_more=(offset + req.page_size) < total_count
    )


def get_log_entry(entry_id: int) -> LogEntryResponse | None:
    """Fetch a single log entry by ID."""
    db = get_db()
    row = db.execute("""
        SELECT entry_id, file_id, line_number, timestamp, log_level,
               thread_id, module, raw_message, template_id, params, is_anomalous
        FROM log_entries WHERE entry_id = ?
    """, [entry_id]).fetchone()

    if not row:
        return None

    return LogEntryResponse(
        entry_id=row[0], file_id=row[1], line_number=row[2],
        timestamp=row[3], log_level=row[4], thread_id=row[5],
        module=row[6], raw_message=row[7], template_id=row[8],
        params=row[9], is_anomalous=bool(row[10])
    )
