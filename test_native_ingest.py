import time
import uuid
import sys
import io
import csv
import json
from datetime import datetime
sys.path.append(r'c:\web.projects\lo-lense\backend')
from app.template_mining import LogTemplateMiner

with open(r'c:\web.projects\lo-lense\AuthService_20240101-095950.log', 'rb') as f:
    text = f.read().decode('utf-8')

start = time.time()
reader = csv.reader(io.StringIO(text))
rows = list(reader)
print(f'CSV Parse: {time.time() - start:.2f}s, rows: {len(rows)}')
