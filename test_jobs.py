import urllib.request, json, datetime
req = urllib.request.Request('http://localhost:8000/api/jobs')
jobs = json.loads(urllib.request.urlopen(req).read().decode('utf-8'))
j = jobs[0]
if j['status'] == 'completed':
    start = datetime.datetime.fromisoformat(j['started_at'])
    end = datetime.datetime.fromisoformat(j['completed_at'])
    print(f"Time taken: {(end-start).total_seconds()} seconds for {j['total_rows']} rows")
else:
    print(f"Status: {j['status']}, Errors: {j.get('errors')}")
