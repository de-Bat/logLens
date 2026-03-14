"""
LogLens — DuckDB connection manager & schema initialization.
"""
import duckdb
import os
from pathlib import Path

DATA_DIR = Path(os.getenv("LOGLENS_DATA_DIR", "data"))
DB_PATH = DATA_DIR / "loglens.duckdb"

_connection: duckdb.DuckDBPyConnection | None = None


def get_db() -> duckdb.DuckDBPyConnection:
    """Return the singleton DuckDB connection."""
    global _connection
    if _connection is None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        _connection = duckdb.connect(str(DB_PATH))
        _init_schema(_connection)
    return _connection


def close_db():
    global _connection
    if _connection is not None:
        _connection.close()
        _connection = None


def _init_schema(conn: duckdb.DuckDBPyConnection):
    """Create all tables if they don't exist."""
    conn.execute("""
        CREATE SEQUENCE IF NOT EXISTS seq_file_id START 1;
    """)

    conn.execute("""
        CREATE SEQUENCE IF NOT EXISTS seq_entry_id START 1;
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS log_files (
            file_id        INTEGER PRIMARY KEY DEFAULT nextval('seq_file_id'),
            filename       VARCHAR NOT NULL,
            process_name   VARCHAR,
            machine_name   VARCHAR,
            file_date      DATE,
            file_index     INTEGER,
            row_count      INTEGER DEFAULT 0,
            error_count    INTEGER DEFAULT 0,
            file_size      BIGINT DEFAULT 0,
            ingestion_ts   TIMESTAMP DEFAULT current_timestamp,
            status         VARCHAR DEFAULT 'pending'
        );
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS log_entries (
            entry_id       BIGINT PRIMARY KEY DEFAULT nextval('seq_entry_id'),
            file_id        INTEGER REFERENCES log_files(file_id),
            line_number    INTEGER,
            timestamp      TIMESTAMP,
            log_level      VARCHAR,
            thread_id      VARCHAR,
            module         VARCHAR,
            raw_message    VARCHAR,
            template_id    VARCHAR,
            params         JSON,
            is_anomalous   BOOLEAN DEFAULT false
        );
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS templates (
            template_id    VARCHAR PRIMARY KEY,
            template_text  VARCHAR NOT NULL,
            param_names    JSON,
            match_count    INTEGER DEFAULT 0,
            first_seen_ts  TIMESTAMP DEFAULT current_timestamp,
            last_seen_ts   TIMESTAMP DEFAULT current_timestamp,
            example_line   VARCHAR
        );
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS anomalies (
            anomaly_id     VARCHAR PRIMARY KEY,
            anomaly_type   VARCHAR NOT NULL,
            severity       VARCHAR DEFAULT 'MEDIUM',
            detected_at    TIMESTAMP DEFAULT current_timestamp,
            affected_log_ids JSON,
            affected_template VARCHAR,
            summary        VARCHAR,
            evidence       JSON
        );
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS ingestion_jobs (
            job_id         VARCHAR PRIMARY KEY,
            description    VARCHAR DEFAULT '',
            status         VARCHAR DEFAULT 'pending',
            total_files    INTEGER DEFAULT 0,
            processed_files INTEGER DEFAULT 0,
            current_phase  VARCHAR,
            progress_pct   DOUBLE DEFAULT 0.0,
            started_at     TIMESTAMP DEFAULT current_timestamp,
            completed_at   TIMESTAMP,
            total_rows     BIGINT DEFAULT 0,
            total_templates INTEGER DEFAULT 0,
            total_anomalies INTEGER DEFAULT 0,
            errors         JSON DEFAULT '[]'
        );
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS error_journal (
            error_id       VARCHAR PRIMARY KEY,
            source         VARCHAR DEFAULT 'backend',
            severity       VARCHAR DEFAULT 'ERROR',
            error_type     VARCHAR,
            message        VARCHAR NOT NULL,
            stack_trace    VARCHAR,
            context        JSON,
            file_id        INTEGER,
            phase          VARCHAR,
            route          VARCHAR,
            created_at     TIMESTAMP DEFAULT current_timestamp
        );
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS settings (
            key            VARCHAR PRIMARY KEY,
            value          VARCHAR NOT NULL
        );
    """)

    # Insert defaults if empty
    conn.execute("""
        INSERT OR IGNORE INTO settings VALUES ('drain3_sim_th', '0.4');
    """)
    conn.execute("""
        INSERT OR IGNORE INTO settings VALUES ('drain3_depth', '4');
    """)
    conn.execute("""
        INSERT OR IGNORE INTO settings VALUES ('anomaly_zscore_threshold', '3.0');
    """)
    conn.execute("""
        INSERT OR IGNORE INTO settings VALUES ('anomaly_rare_percentile', '5');
    """)

    # Migrations: add columns to existing tables
    try:
        conn.execute("ALTER TABLE ingestion_jobs ADD COLUMN description VARCHAR DEFAULT '';")
    except Exception:
        pass  # Column already exists
