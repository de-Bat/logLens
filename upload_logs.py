import requests
import json
import time

url = 'http://localhost:8000/api/ingest'
files = {'files': open('c:\\web.projects\\lo-lense\\sample.log', 'rb')}

print("Uploading sample.log...")
response = requests.post(url, files=files)
if response.status_code == 200:
    job_id = response.json()['job_id']
    print(f"Upload successful. Job ID: {job_id}")
    
    # Wait for processing to complete
    while True:
        status_resp = requests.get(f"http://localhost:8000/api/jobs/{job_id}").json()
        if status_resp['status'] in ['completed', 'failed']:
            print(f"Job finished with status: {status_resp['status']}")
            break
        print(f"Phase: {status_resp['current_phase']} ({status_resp['progress_pct']}%)")
        time.sleep(1)
else:
    print("Upload failed:", response.text)
