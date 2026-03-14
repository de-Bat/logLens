import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

const API = 'http://localhost:8000/api';

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}

  // ── Dashboard ──
  getDashboardStats(): Observable<any> { return this.http.get(`${API}/dashboard/stats`); }
  getTimeseries(interval = '1 hour'): Observable<any> { return this.http.get(`${API}/dashboard/timeseries`, { params: { interval } }); }
  getLevelDistribution(): Observable<any> { return this.http.get(`${API}/dashboard/level-distribution`); }
  getTopTemplates(limit = 10): Observable<any> { return this.http.get(`${API}/dashboard/top-templates`, { params: { limit } }); }
  getFileStats(): Observable<any> { return this.http.get(`${API}/dashboard/files`); }
  getDailyVolume(): Observable<any> { return this.http.get(`${API}/dashboard/daily-volume`); }

  // ── Ingest ──
  ingestFiles(files: File[], description: string = ''): Observable<any> {
    const fd = new FormData();
    files.forEach(f => fd.append('files', f));
    fd.append('description', description);
    return this.http.post(`${API}/ingest`, fd);
  }
  getJobs(): Observable<any> { return this.http.get(`${API}/jobs`); }
  getJob(id: string): Observable<any> { return this.http.get(`${API}/jobs/${id}`); }
  getJobProgress(id: string): Observable<any> { return this.http.get(`${API}/jobs/${id}/progress`); }
  stopJob(id: string): Observable<any> { return this.http.post(`${API}/jobs/${id}/stop`, {}); }

  // ── Logs ──
  queryLogs(query: any): Observable<any> { return this.http.post(`${API}/logs/query`, query); }

  // ── Templates ──
  getTemplates(sort = 'match_count', dir = 'DESC', limit = 100): Observable<any> {
    return this.http.get(`${API}/templates`, { params: { sort_by: sort, sort_dir: dir, limit } });
  }

  // ── Anomalies ──
  getAnomalies(type?: string, severity?: string): Observable<any> {
    const params: any = {};
    if (type) params.anomaly_type = type;
    if (severity) params.severity = severity;
    return this.http.get(`${API}/anomalies`, { params });
  }
  getAnomalyCount(): Observable<any> { return this.http.get(`${API}/anomalies/count`); }

  // ── Errors ──
  getErrors(source?: string, severity?: string): Observable<any> {
    const params: any = {};
    if (source) params.source = source;
    if (severity) params.severity = severity;
    return this.http.get(`${API}/errors`, { params });
  }
  getErrorCount(since?: string): Observable<any> {
    const params: any = {};
    if (since) params.since = since;
    return this.http.get(`${API}/errors/count`, { params });
  }
  reportError(error: any): Observable<any> { return this.http.post(`${API}/errors`, error); }

  // ── Settings ──
  getSettings(): Observable<any> { return this.http.get(`${API}/settings`); }
  updateSettings(update: any): Observable<any> { return this.http.put(`${API}/settings`, update); }
  resetDatabase(): Observable<any> { return this.http.delete(`${API}/settings/reset`); }

  // ── Health ──
  healthCheck(): Observable<any> { return this.http.get(`${API}/health`); }
}
