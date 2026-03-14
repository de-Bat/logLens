"""
LogLens — Pydantic v2 models for API request/response types.
"""
from pydantic import BaseModel, Field
from datetime import datetime, date
from enum import Enum
from typing import Optional, Any


# ── Enums ──────────────────────────────────────────────

class LogLevel(str, Enum):
    TRACE = "TRACE"
    DEBUG = "DEBUG"
    INFO = "INFO"
    WARN = "WARN"
    WARNING = "WARNING"
    ERROR = "ERROR"
    FATAL = "FATAL"
    CRITICAL = "CRITICAL"


class AnomalyType(str, Enum):
    VOLUME_SPIKE = "VOLUME_SPIKE"
    ERROR_RATE = "ERROR_RATE"
    NEW_TEMPLATE = "NEW_TEMPLATE"
    RARE_TEMPLATE = "RARE_TEMPLATE"
    TS_OUTLIER = "TS_OUTLIER"
    STAT_OUTLIER = "STAT_OUTLIER"
    RULE = "RULE"


class Severity(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class JobStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    PARTIAL = "partial"


# ── Response Models ────────────────────────────────────

class LogFileResponse(BaseModel):
    file_id: int
    filename: str
    process_name: Optional[str] = None
    machine_name: Optional[str] = None
    file_date: Optional[date] = None
    file_index: Optional[int] = None
    row_count: int = 0
    error_count: int = 0
    file_size: int = 0
    ingestion_ts: Optional[datetime] = None
    status: str = "pending"


class LogEntryResponse(BaseModel):
    entry_id: int
    file_id: int
    line_number: Optional[int] = None
    timestamp: Optional[datetime] = None
    log_level: Optional[str] = None
    thread_id: Optional[str] = None
    module: Optional[str] = None
    raw_message: Optional[str] = None
    template_id: Optional[str] = None
    params: Optional[Any] = None
    is_anomalous: bool = False


class TemplateResponse(BaseModel):
    template_id: str
    template_text: str
    param_names: Optional[Any] = None
    match_count: int = 0
    first_seen_ts: Optional[datetime] = None
    last_seen_ts: Optional[datetime] = None
    example_line: Optional[str] = None


class AnomalyResponse(BaseModel):
    anomaly_id: str
    anomaly_type: str
    severity: str = "MEDIUM"
    detected_at: Optional[datetime] = None
    affected_log_ids: Optional[Any] = None
    affected_template: Optional[str] = None
    summary: Optional[str] = None
    evidence: Optional[Any] = None


class JobResponse(BaseModel):
    job_id: str
    description: str = ""
    status: str = "pending"
    total_files: int = 0
    processed_files: int = 0
    current_phase: Optional[str] = None
    progress_pct: float = 0.0
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    total_rows: int = 0
    total_templates: int = 0
    total_anomalies: int = 0
    errors: Optional[Any] = None


class ErrorRecord(BaseModel):
    error_id: Optional[str] = None
    source: str = "backend"
    severity: str = "ERROR"
    error_type: Optional[str] = None
    message: str
    stack_trace: Optional[str] = None
    context: Optional[Any] = None
    file_id: Optional[int] = None
    phase: Optional[str] = None
    route: Optional[str] = None
    created_at: Optional[datetime] = None


class ErrorRecordCreate(BaseModel):
    source: str = "frontend"
    severity: str = "ERROR"
    error_type: Optional[str] = None
    message: str
    stack_trace: Optional[str] = None
    context: Optional[Any] = None
    route: Optional[str] = None


# ── Query Models ───────────────────────────────────────

class QueryRequest(BaseModel):
    search: Optional[str] = None
    log_level: Optional[str] = None
    file_id: Optional[int] = None
    file_ids: Optional[list[int]] = None
    template_id: Optional[str] = None
    time_start: Optional[datetime] = None
    time_end: Optional[datetime] = None
    param_filter: Optional[dict[str, str]] = None
    anomalous_only: bool = False
    sort_field: str = "timestamp"
    sort_dir: str = "DESC"
    page: int = 0
    page_size: int = 500


class QueryResponse(BaseModel):
    entries: list[LogEntryResponse]
    total_count: int
    page: int
    page_size: int
    has_more: bool


# ── Dashboard Models ───────────────────────────────────

class DashboardStats(BaseModel):
    total_entries: int = 0
    total_files: int = 0
    unique_templates: int = 0
    total_params: int = 0
    ingestion_duration_s: float = 0.0
    mining_duration_s: float = 0.0
    anomaly_count: int = 0
    anomaly_by_severity: dict[str, int] = {}
    error_rate: float = 0.0


class TimeSeriesPoint(BaseModel):
    timestamp: datetime
    count: int


class DistributionItem(BaseModel):
    label: str
    count: int


class SettingsResponse(BaseModel):
    drain3_sim_th: float = 0.4
    drain3_depth: int = 4
    anomaly_zscore_threshold: float = 3.0
    anomaly_rare_percentile: int = 5


class SettingsUpdate(BaseModel):
    drain3_sim_th: Optional[float] = None
    drain3_depth: Optional[int] = None
    anomaly_zscore_threshold: Optional[float] = None
    anomaly_rare_percentile: Optional[int] = None
