import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { NgxEchartsDirective } from 'ngx-echarts';
import { ApiService } from '../../core/api.service';
import { ThemeService } from '../../core/theme.service';

@Component({
  selector: 'll-dashboard',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatIconModule, MatProgressSpinnerModule, NgxEchartsDirective],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h1>Dashboard</h1>
        <p>Overview of your log analysis workspace</p>
      </div>

      <!-- KPI Cards -->
      <div class="card-grid card-grid-4" style="margin-bottom:24px">
        <div class="kpi-card" *ngFor="let kpi of kpiCards">
          <div style="display:flex;justify-content:space-between;align-items:flex-start">
            <div>
              <div class="kpi-label">{{ kpi.label }}</div>
              <div class="kpi-value">{{ kpi.value }}</div>
            </div>
            <div class="kpi-icon" [style.background]="kpi.iconBg">
              <mat-icon [style.color]="kpi.iconColor">{{ kpi.icon }}</mat-icon>
            </div>
          </div>
        </div>
      </div>

      <!-- Charts Row -->
      <div class="card-grid card-grid-2" style="margin-bottom:24px">
        <div class="chart-card">
          <h3>Log Volume Over Time</h3>
          <div *ngIf="timeseriesOptions" echarts [options]="timeseriesOptions"
               style="height:280px;width:100%"></div>
          <div *ngIf="!timeseriesOptions" class="empty-state" style="min-height:280px">
            <mat-icon class="empty-icon">timeline</mat-icon>
            <h3>No data yet</h3>
            <p>Ingest log files to see volume trends</p>
          </div>
        </div>
        <div class="chart-card">
          <h3>Log Level Distribution</h3>
          <div *ngIf="levelOptions" echarts [options]="levelOptions"
               style="height:280px;width:100%"></div>
          <div *ngIf="!levelOptions" class="empty-state" style="min-height:280px">
            <mat-icon class="empty-icon">donut_large</mat-icon>
            <h3>No data yet</h3>
            <p>Ingest log files to see level distribution</p>
          </div>
        </div>
      </div>

      <div class="card-grid card-grid-2">
        <div class="chart-card">
          <h3>Top Templates by Frequency</h3>
          <div *ngIf="templateOptions" echarts [options]="templateOptions"
               style="height:300px;width:100%"></div>
          <div *ngIf="!templateOptions" class="empty-state" style="min-height:300px">
            <mat-icon class="empty-icon">pattern</mat-icon>
            <h3>No templates yet</h3>
            <p>Templates are extracted during ingestion</p>
          </div>
        </div>
        <div class="chart-card">
          <h3>Anomaly Summary</h3>
          <div class="anomaly-summary" *ngIf="anomalySummary">
            <div *ngFor="let a of anomalySummary" class="anomaly-row">
              <span class="badge" [class]="'badge-' + a.severity.toLowerCase()">{{ a.severity }}</span>
              <span class="anomaly-count">{{ a.count }}</span>
            </div>
          </div>
          <div *ngIf="!anomalySummary" class="empty-state" style="min-height:300px">
            <mat-icon class="empty-icon">security</mat-icon>
            <h3>No anomalies detected</h3>
            <p>Anomaly detection runs after ingestion</p>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .anomaly-summary {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px 0;
    }
    .anomaly-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      background: var(--ll-bg-tertiary);
      border-radius: var(--ll-radius-sm);
      transition: var(--ll-transition);
    }
    .anomaly-row:hover {
      background: var(--ll-border);
    }
    .anomaly-count {
      font-size: 24px;
      font-weight: 700;
      color: var(--ll-text-primary);
    }
  `]
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  private theme = inject(ThemeService);

  kpiCards: any[] = [];
  timeseriesOptions: any = null;
  levelOptions: any = null;
  templateOptions: any = null;
  anomalySummary: any = null;

  ngOnInit() {
    this.loadStats();
    this.loadTimeseries();
    this.loadLevelDist();
    this.loadTopTemplates();
    this.loadAnomalies();
  }

  private loadStats() {
    this.api.getDashboardStats().subscribe({
      next: (s: any) => {
        this.kpiCards = [
          { label: 'Total Log Entries', value: this.formatNumber(s.total_entries), icon: 'description', iconBg: 'rgba(99,102,241,0.1)', iconColor: '#6366f1' },
          { label: 'Files Ingested', value: this.formatNumber(s.total_files), icon: 'folder', iconBg: 'rgba(6,182,212,0.1)', iconColor: '#06b6d4' },
          { label: 'Unique Templates', value: this.formatNumber(s.unique_templates), icon: 'pattern', iconBg: 'rgba(16,185,129,0.1)', iconColor: '#10b981' },
          { label: 'Anomalies', value: this.formatNumber(s.anomaly_count), icon: 'warning', iconBg: 'rgba(245,158,11,0.1)', iconColor: '#f59e0b' },
          { label: 'Error Rate', value: s.error_rate + '%', icon: 'error', iconBg: 'rgba(239,68,68,0.1)', iconColor: '#ef4444' },
          { label: 'Parameters', value: this.formatNumber(s.total_params), icon: 'tune', iconBg: 'rgba(167,139,250,0.1)', iconColor: '#a78bfa' },
          { label: 'Ingestion Time', value: s.ingestion_duration_s.toFixed(1) + 's', icon: 'timer', iconBg: 'rgba(59,130,246,0.1)', iconColor: '#3b82f6' },
          { label: 'Mining Time', value: s.mining_duration_s.toFixed(1) + 's', icon: 'engineering', iconBg: 'rgba(249,115,22,0.1)', iconColor: '#f97316' },
        ];
      },
      error: () => {
        this.kpiCards = [
          { label: 'Total Log Entries', value: '0', icon: 'description', iconBg: 'rgba(99,102,241,0.1)', iconColor: '#6366f1' },
          { label: 'Files Ingested', value: '0', icon: 'folder', iconBg: 'rgba(6,182,212,0.1)', iconColor: '#06b6d4' },
          { label: 'Unique Templates', value: '0', icon: 'pattern', iconBg: 'rgba(16,185,129,0.1)', iconColor: '#10b981' },
          { label: 'Anomalies', value: '0', icon: 'warning', iconBg: 'rgba(245,158,11,0.1)', iconColor: '#f59e0b' },
        ];
      }
    });
  }

  private loadTimeseries() {
    this.api.getTimeseries().subscribe({
      next: (data: any[]) => {
        if (!data.length) return;
        const isDark = this.theme.isDark();
        this.timeseriesOptions = {
          tooltip: { trigger: 'axis' },
          xAxis: {
            type: 'time',
            axisLine: { lineStyle: { color: isDark ? '#475569' : '#cbd5e1' } },
            axisLabel: { color: isDark ? '#94a3b8' : '#64748b', fontSize: 11 }
          },
          yAxis: {
            type: 'value',
            axisLine: { show: false },
            splitLine: { lineStyle: { color: isDark ? '#1e293b' : '#f1f5f9' } },
            axisLabel: { color: isDark ? '#94a3b8' : '#64748b', fontSize: 11 }
          },
          series: [{
            type: 'line',
            data: data.map(d => [d.timestamp, d.count]),
            smooth: true,
            areaStyle: {
              color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
                colorStops: [
                  { offset: 0, color: 'rgba(99,102,241,0.3)' },
                  { offset: 1, color: 'rgba(99,102,241,0.02)' }
                ]
              }
            },
            lineStyle: { color: '#6366f1', width: 2 },
            itemStyle: { color: '#6366f1' },
            symbol: 'none'
          }],
          grid: { left: 50, right: 20, top: 20, bottom: 30 }
        };
      }
    });
  }

  private loadLevelDist() {
    this.api.getLevelDistribution().subscribe({
      next: (data: any[]) => {
        if (!data.length) return;
        const colors: Record<string, string> = {
          TRACE: '#94a3b8', DEBUG: '#a78bfa', INFO: '#3b82f6',
          WARN: '#f59e0b', WARNING: '#f59e0b', ERROR: '#ef4444',
          FATAL: '#dc2626', CRITICAL: '#dc2626', UNKNOWN: '#64748b'
        };
        this.levelOptions = {
          tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
          series: [{
            type: 'pie',
            radius: ['45%', '70%'],
            data: data.map(d => ({
              name: d.label, value: d.count,
              itemStyle: { color: colors[d.label] || '#64748b' }
            })),
            label: { color: this.theme.isDark() ? '#94a3b8' : '#475569', fontSize: 12 },
            emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0,0,0,0.2)' } }
          }]
        };
      }
    });
  }

  private loadTopTemplates() {
    this.api.getTopTemplates(8).subscribe({
      next: (data: any[]) => {
        if (!data.length) return;
        const isDark = this.theme.isDark();
        this.templateOptions = {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
          xAxis: {
            type: 'value',
            axisLabel: { color: isDark ? '#94a3b8' : '#64748b', fontSize: 11 },
            splitLine: { lineStyle: { color: isDark ? '#1e293b' : '#f1f5f9' } }
          },
          yAxis: {
            type: 'category',
            data: data.map(d => d.label.length > 50 ? d.label.slice(0, 50) + '...' : d.label),
            axisLabel: { color: isDark ? '#94a3b8' : '#64748b', fontSize: 10 },
            axisLine: { lineStyle: { color: isDark ? '#475569' : '#cbd5e1' } }
          },
          series: [{
            type: 'bar',
            data: data.map(d => d.count),
            itemStyle: {
              color: { type: 'linear', x: 0, y: 0, x2: 1, y2: 0,
                colorStops: [
                  { offset: 0, color: '#6366f1' },
                  { offset: 1, color: '#06b6d4' }
                ]
              },
              borderRadius: [0, 4, 4, 0]
            },
            barWidth: '60%'
          }],
          grid: { left: 180, right: 30, top: 10, bottom: 20 }
        };
      }
    });
  }

  private loadAnomalies() {
    this.api.getAnomalyCount().subscribe({
      next: (res: any) => {
        if (!res.by_severity || !Object.keys(res.by_severity).length) return;
        this.anomalySummary = Object.entries(res.by_severity).map(([severity, count]) => ({
          severity, count
        })).sort((a: any, b: any) => {
          const order = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
          return order.indexOf(a.severity) - order.indexOf(b.severity);
        });
      }
    });
  }

  private formatNumber(n: number): string {
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
    return String(n);
  }
}
