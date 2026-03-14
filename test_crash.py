import asyncio
import sys
import io
import json
sys.path.append('c:\\web.projects\\lo-lense\\backend')
from app.database import get_db
from app.ingestion import ingest_files

async def run():
    db = get_db()
    filepath = r'C:\web.projects\log-generator\logs_30\AuthService_20240101-120000.log'
    with open(filepath, 'rb') as f:
        content = f.read()
    print(f"File loaded, size: {len(content)}")
    
    job_id = "test-crash-job"
    
    async def cb(msg):
        pass
    
    try:
        res = await ingest_files([(filepath, content)], job_id, cb)
        print("Success:", res)
    except Exception as e:
        import traceback
        traceback.print_exc()

asyncio.run(run())
