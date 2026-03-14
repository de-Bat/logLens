import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatChipsModule } from '@angular/material/chips';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'll-anomalies',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatSelectModule, MatFormFieldModule, MatExpansionModule, MatChipsModule],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h1>Anomalies</h1>
        <p>Detected anomalous patterns in your log data</p>
      </div>

      <!-- Filters -->
      <div style="display:flex;gap:12px;margin-bottom:20px">
        <mat-form-field appearance="outline" style="width:200px">
          <mat-label>Type</mat-label>
          <mat-select [(ngModel)]="typeFilter" (selectionChange)="load()">
            <mat-option value="">All Types</mat-option>
            <mat-option *ngFor="let t of anomalyTypes" [value]="t">{{ t }}</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" style="width:160px">
          <mat-label>Severity</mat-label>
          <mat-select [(ngModel)]="severityFilter" (selectionChange)="load()">
            <mat-option value="">All</mat-option>
            <mat-option value="CRITICAL">Critical</mat-option>
            <mat-option value="HIGH">High</mat-option>
            <mat-option value="MEDIUM">Medium</mat-option>
            <mat-option value="LOW">Low</mat-option>
          </mat-select>
        </mat-form-field>
      </div>

      <div *ngIf="anomalies.length === 0" class="empty-state">
        <mat-icon class="empty-icon">verified_user</mat-icon>
        <h3>No anomalies detected</h3>
        <p>Anomaly detection runs automatically after log ingestion</p>
      </div>

      <!-- Anomaly List -->
      <mat-accordion *ngIf="anomalies.length > 0" multi>
        <mat-expansion-panel *ngFor="let a of anomalies" class="anomaly-panel">
          <mat-expansion-panel-header>
            <mat-panel-title>
              <span class="badge" [class]="'badge-' + a.severity.toLowerCase()">{{ a.severity }}</span>
              <span class="anomaly-type-chip">{{ a.anomaly_type }}</span>
            </mat-panel-title>
            <mat-panel-description>
              {{ a.summary | slice:0:80 }}{{ a.summary?.length > 80 ? '...' : '' }}
            </mat-panel-description>
          </mat-expansion-panel-header>

          <div class="anomaly-detail">
            <div class="detail-row">
              <label>Summary</label>
              <span>{{ a.summary }}</span>
            </div>
            <div class="detail-row">
              <label>Detected At</label>
              <span class="mono">{{ a.detected_at | date:'medium' }}</span>
            </div>
            <div *ngIf="a.affected_template" class="detail-row">
              <label>Template ID</label>
              <span class="mono" style="font-size:11px">{{ a.affected_template }}</span>
            </div>
            <div *ngIf="a.affected_log_ids?.length" class="detail-row">
              <label>Affected Entries</label>
              <span>{{ a.affected_log_ids.length }} log entries</span>
            </div>
            <div *ngIf="a.evidence" class="detail-row">
              <label>Evidence</label>
              <pre class="mono" style="font-size:11px;padding:10px;background:var(--ll-bg-tertiary);border-radius:var(--ll-radius-sm);white-space:pre-wrap">{{ a.evidence | json }}</pre>
            </div>
          </div>
        </mat-expansion-panel>
      </mat-accordion>
    </div>
  `,
  styles: [`
    .anomaly-panel {
      margin-bottom: 8px !important;
      border-radius: var(--ll-radius-md) !important;
      border: 1px solid var(--ll-border) !important;
      box-shadow: none !important;
    }
    mat-panel-title {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .anomaly-type-chip {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 4px;
      background: var(--ll-bg-tertiary);
      color: var(--ll-text-secondary);
      font-family: 'JetBrains Mono', monospace;
    }
    .anomaly-detail {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 8px 0;
    }
    .detail-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .detail-row label {
      font-size: 11px;
      font-weight: 600;
      color: var(--ll-text-tertiary);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
  `]
})
export class AnomaliesComponent implements OnInit {
  private api = inject(ApiService);

  anomalies: any[] = [];
  typeFilter = '';
  severityFilter = '';
  anomalyTypes = ['VOLUME_SPIKE', 'ERROR_RATE', 'NEW_TEMPLATE', 'RARE_TEMPLATE', 'TS_OUTLIER', 'STAT_OUTLIER', 'RULE'];

  ngOnInit() { this.load(); }

  load() {
    this.api.getAnomalies(this.typeFilter || undefined, this.severityFilter || undefined).subscribe({
      next: (data: any[]) => this.anomalies = data,
      error: () => {}
    });
  }
}
