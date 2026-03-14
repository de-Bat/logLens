"""
LogLens — Ingestion API routes.
"""
import uuid
import json
from fastapi import APIRouter, UploadFile, File, Form, BackgroundTasks, HTTPException
from app.database import get_db
from app.ingestion import ingest_files
from app.anomaly_detection import run_anomaly_detection
from app.models import JobResponse

router = APIRouter(prefix="/api", tags=["ingestion"])

# In-memory progress state (streamed via WebSocket)
progress_state: dict[str, dict] = {}


async def _progress_callback(job_id: str):
    """Returns a callback that updates progress_state."""
    async def callback(data):
        progress_state[job_id] = data
        # WebSocket broadcast is handled in main.py
    return callback


@router.post("/ingest", response_model=JobResponse)
async def start_ingestion(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    description: str = Form("")
):
    """Upload and ingest log files."""
    # Validate file count
    if len(files) > 1000:
        raise HTTPException(400, "Maximum 1000 files per upload")

    # Validate file sizes
    file_contents = []
    for f in files:
        content = await f.read()
        if len(content) > 10 * 1024 * 1024:  # 10 MB
            raise HTTPException(400, f"File {f.filename} exceeds 10 MB limit")
        file_contents.append((f.filename or "unknown.log", content))

    # Create job
    job_id = str(uuid.uuid4())
    db = get_db()
    db.execute("""
        INSERT INTO ingestion_jobs (job_id, description, status, total_files, current_phase)
        VALUES (?, ?, 'pending', ?, 'upload')
    """, [job_id, description, len(file_contents)])

    # Start background ingestion
    async def run_pipeline():
        try:
            callback = await _progress_callback(job_id)
            result = await ingest_files(file_contents, job_id, callback)

            # Instantly mark completion for the UI progress bar
            progress_state[job_id] = {
                "phase": "completed",
                "progress_pct": 100.0,
                "message": "Ingestion complete"
            }
            
            # Run anomaly detection silently in the background
            import asyncio
            asyncio.create_task(asyncio.to_thread(run_anomaly_detection, job_id, None))

        except Exception as e:
            progress_state[job_id] = {
                "phase": "error",
                "progress_pct": 0,
                "message": str(e)
            }
            db.execute("""
                UPDATE ingestion_jobs SET status = 'failed',
                    errors = ? WHERE job_id = ?
            """, [json.dumps([str(e)]), job_id])

    background_tasks.add_task(run_pipeline)

    return JobResponse(
        job_id=job_id,
        description=description,
        status="pending",
        total_files=len(file_contents)
    )


@router.get("/jobs", response_model=list[JobResponse])
async def list_jobs():
    """List all ingestion jobs."""
    db = get_db()
    rows = db.execute("""
        SELECT job_id, description, status, total_files, processed_files, current_phase,
               progress_pct, started_at, completed_at, total_rows,
               total_templates, total_anomalies, errors
        FROM ingestion_jobs ORDER BY started_at DESC
    """).fetchall()

    return [JobResponse(
        job_id=r[0], description=r[1] or '', status=r[2], total_files=r[3], processed_files=r[4],
        current_phase=r[5], progress_pct=r[6] or 0, started_at=r[7],
        completed_at=r[8], total_rows=r[9] or 0, total_templates=r[10] or 0,
        total_anomalies=r[11] or 0, errors=r[12]
    ) for r in rows]


@router.get("/jobs/{job_id}", response_model=JobResponse)
async def get_job(job_id: str):
    """Get a specific job's status."""
    db = get_db()
    r = db.execute("""
        SELECT job_id, description, status, total_files, processed_files, current_phase,
               progress_pct, started_at, completed_at, total_rows,
               total_templates, total_anomalies, errors
        FROM ingestion_jobs WHERE job_id = ?
    """, [job_id]).fetchone()

    if not r:
        raise HTTPException(404, "Job not found")

    return JobResponse(
        job_id=r[0], description=r[1] or '', status=r[2], total_files=r[3], processed_files=r[4],
        current_phase=r[5], progress_pct=r[6] or 0, started_at=r[7],
        completed_at=r[8], total_rows=r[9] or 0, total_templates=r[10] or 0,
        total_anomalies=r[11] or 0, errors=r[12]
    )


@router.get("/jobs/{job_id}/progress")
async def get_job_progress(job_id: str):
    """Get real-time progress for a job (polling fallback)."""
    return progress_state.get(job_id, {"phase": "unknown", "progress_pct": 0})


@router.post("/jobs/{job_id}/stop")
async def stop_job(job_id: str):
    """Stop a pending or running job."""
    db = get_db()
    db.execute("""
        UPDATE ingestion_jobs 
        SET status = 'stopped' 
        WHERE job_id = ? AND status IN ('pending', 'running')
    """, [job_id])
    
    if job_id in progress_state:
        progress_state[job_id] = {
            "phase": "stopped",
            "progress_pct": progress_state[job_id].get("progress_pct", 0),
            "message": "Job cancelled by user"
        }
        
    return {"status": "stopped"}
