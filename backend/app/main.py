"""
LogLens — FastAPI application entry point.
"""
import json
import uuid
import traceback
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.database import get_db, close_db
from app.routes import ingest, logs, templates, anomalies, dashboard, errors, settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown."""
    # Startup: ensure DB is initialized
    get_db()
    print("✅ LogLens backend started — DuckDB initialized")
    yield
    # Shutdown: close DB
    close_db()
    print("🛑 LogLens backend shutting down")


app = FastAPI(
    title="LogLens API",
    description="Semi-Structured Log Analyzer & Anomaly Detector",
    version="1.0.0",
    lifespan=lifespan
)

# CORS — allow Angular dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:4200", "http://localhost:4201", "http://127.0.0.1:4200"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(ingest.router)
app.include_router(logs.router)
app.include_router(templates.router)
app.include_router(anomalies.router)
app.include_router(dashboard.router)
app.include_router(errors.router)
app.include_router(settings.router)


# ── Global Exception Handler ──────────────────────────

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Catch all unhandled exceptions and log them."""
    error_id = str(uuid.uuid4())
    try:
        db = get_db()
        db.execute("""
            INSERT INTO error_journal (error_id, source, severity, error_type,
                message, stack_trace, route, created_at)
            VALUES (?, 'backend', 'ERROR', ?, ?, ?, ?, current_timestamp)
        """, [
            error_id,
            type(exc).__name__,
            str(exc),
            traceback.format_exc(),
            str(request.url.path)
        ])
    except Exception:
        pass

    return JSONResponse(
        status_code=500,
        content={
            "error_id": error_id,
            "error": type(exc).__name__,
            "message": str(exc),
            "path": str(request.url.path)
        }
    )


# ── WebSocket for Progress Streaming ──────────────────

active_ws_connections: list[WebSocket] = []


@app.websocket("/ws/progress")
async def progress_websocket(websocket: WebSocket):
    """WebSocket endpoint for real-time progress updates."""
    await websocket.accept()
    active_ws_connections.append(websocket)
    try:
        while True:
            # Keep connection alive — client can send pings
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        active_ws_connections.remove(websocket)
    except Exception:
        if websocket in active_ws_connections:
            active_ws_connections.remove(websocket)


async def broadcast_progress(data: dict):
    """Broadcast progress update to all connected WebSocket clients."""
    message = json.dumps({"type": "progress", "data": data})
    disconnected = []
    for ws in active_ws_connections:
        try:
            await ws.send_text(message)
        except Exception:
            disconnected.append(ws)
    for ws in disconnected:
        active_ws_connections.remove(ws)


# ── Health Check ──────────────────────────────────────

@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    try:
        db = get_db()
        db.execute("SELECT 1").fetchone()
        return {"status": "healthy", "database": "connected"}
    except Exception as e:
        return JSONResponse(
            status_code=503,
            content={"status": "unhealthy", "error": str(e)}
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
