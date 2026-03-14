import duckdb
conn = duckdb.connect('c:\\web.projects\\lo-lense\\backend\\data\\loglens.duckdb')
print("FAILED JOBS:")
print(conn.execute("SELECT job_id, total_files, errors FROM ingestion_jobs WHERE status = 'failed'").fetchall())
