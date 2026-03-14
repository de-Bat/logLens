import time
import pandas as pd
import duckdb
import uuid
import sys
sys.path.append(r'c:\web.projects\lo-lense\backend')
from app.template_mining import LogTemplateMiner
from app.database import get_db

print("Starting pandas test with state...")
start = time.time()
df = pd.read_csv(r'c:\web.projects\lo-lense\AuthService_20240101-095950.log')
print(f'Pandas load: {time.time() - start:.2f}s, rows: {len(df)}')

df.columns = [str(c).strip().lower().replace('\ufeff', '') for c in df.columns]

miner = LogTemplateMiner()
miner.load_state()
start_drain = time.time()

# Process messages
results = df['message'].apply(lambda msg: miner.process_message(str(msg)) if pd.notnull(msg) else (None, None))

df['template_id'] = [r[0] for r in results]
df['params'] = [r[1] for r in results]
print(f'Drain3 apply: {time.time() - start_drain:.2f}s')

start_db = time.time()
miner.flush_templates()
print(f'DB Flush templates: {time.time() - start_db:.2f}s')

print(f'Total: {time.time() - start:.2f}s')
