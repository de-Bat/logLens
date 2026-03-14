"""
LogLens — Log query and viewer API routes.
"""
from fastapi import APIRouter, HTTPException
from app.models import QueryRequest, QueryResponse, LogEntryResponse
from app.query_engine import execute_query, get_log_entry

router = APIRouter(prefix="/api/logs", tags=["logs"])


@router.post("/query", response_model=QueryResponse)
async def query_logs(req: QueryRequest):
    """Execute a structured query against log entries."""
    try:
        return execute_query(req)
    except Exception as e:
        raise HTTPException(500, f"Query execution failed: {str(e)}")


@router.get("/{entry_id}", response_model=LogEntryResponse)
async def get_single_log(entry_id: int):
    """Get a single log entry by ID."""
    entry = get_log_entry(entry_id)
    if not entry:
        raise HTTPException(404, "Log entry not found")
    return entry
