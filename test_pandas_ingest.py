import io, json
import pandas as pd
import duckdb
import sys
sys.path.append(r'c:\web.projects\lo-lense\backend')
from app.template_mining import LogTemplateMiner

with open(r'c:\web.projects\lo-lense\AuthService_20240101-095950.log', 'rb') as f:
    content = f.read()

df = pd.read_csv(io.BytesIO(content))
df.columns = [str(c).strip().lower().replace('\ufeff', '') for c in df.columns]

col_map = {}
for ts_name in ["timestamp", "time", "date", "datetime", "ts"]:
    if ts_name in df.columns: col_map[ts_name] = "timestamp"; break
for lvl_name in ["loglevel", "log_level", "level", "severity"]:
    if lvl_name in df.columns: col_map[lvl_name] = "log_level"; break
for tid_name in ["threadid", "thread_id", "thread", "tid"]:
    if tid_name in df.columns: col_map[tid_name] = "thread_id"; break
for mod_name in ["module", "component", "source", "logger", "class"]:
    if mod_name in df.columns: col_map[mod_name] = "module"; break
for msg_name in ["message", "msg", "text", "body"]:
    if msg_name in df.columns: col_map[msg_name] = "raw_message"; break

df = df.rename(columns=col_map)

for col in ["timestamp", "log_level", "thread_id", "module", "raw_message"]:
    if col not in df.columns:
        df[col] = None

if df['timestamp'].notnull().any():
    # Remove Z from string to allow format='mixed' to easily parse ISO
    df['timestamp'] = df['timestamp'].astype(str).str.replace('Z', '')
    df['timestamp'] = pd.to_datetime(df['timestamp'], format='mixed', errors='coerce')
    
print(df[['timestamp', 'log_level', 'thread_id', 'module', 'raw_message']].head())
