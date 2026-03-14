import asyncio
import uuid
import sys
import os

# Add backend to path
sys.path.insert(0, os.path.abspath('c:\\web.projects\\lo-lense\\backend'))

from app.ingestion import ingest_files
from app.database import get_db

async def test():
    db = get_db()
    with open('c:\\web.projects\\lo-lense\\AuthService_20240101-095950.log', 'rb') as f:
        content = f.read()
    job_id = str(uuid.uuid4())
    
    db.execute("""
        INSERT INTO ingestion_jobs (job_id, status, total_files, current_phase)
        VALUES (?, 'pending', ?, 'upload')
    """, [job_id, 1])

    print("starting ingestion...")
    res = await ingest_files([('AuthService_20240101-095950.log', content)], job_id)
    print("Result:", res)

if __name__ == '__main__':
    asyncio.run(test())
