import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatTableModule } from '@angular/material/table';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatSnackBarModule, MatSnackBar } from '@angular/material/snack-bar';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'll-errors',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatSelectModule, MatFormFieldModule, MatTableModule, MatExpansionModule, MatSnackBarModule],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h1>Error Console</h1>
        <p>All captured backend and frontend errors</p>
      </div>

      <!-- Filters -->
      <div style="display:flex;gap:12px;margin-bottom:20px;align-items:center">
        <mat-form-field appearance="outline" style="width:160px">
          <mat-label>Source</mat-label>
          <mat-select [(ngModel)]="sourceFilter" (selectionChange)="load()">
            <mat-option value="">All</mat-option>
            <mat-option value="backend">Backend</mat-option>
            <mat-option value="frontend">Frontend</mat-option>
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" style="width:160px">
          <mat-label>Severity</mat-label>
          <mat-select [(ngModel)]="severityFilter" (selectionChange)="load()">
            <mat-option value="">All</mat-option>
            <mat-option value="ERROR">Error</mat-option>
            <mat-option value="WARN">Warning</mat-option>
            <mat-option value="INFO">Info</mat-option>
            <mat-option value="FATAL">Fatal</mat-option>
          </mat-select>
        </mat-form-field>
        <div style="flex:1"></div>
        <button mat-stroked-button (click)="exportJSON()">
          <mat-icon>download</mat-icon> Export JSON
        </button>
      </div>

      <div *ngIf="errors.length === 0" class="empty-state">
        <mat-icon class="empty-icon">check_circle</mat-icon>
        <h3>No errors recorded</h3>
        <p>All errors are automatically captured and displayed here</p>
      </div>

      <!-- Error Timeline -->
      <mat-accordion *ngIf="errors.length > 0" multi>
        <mat-expansion-panel *ngFor="let err of errors" class="error-panel"
                             [class]="'error-severity-' + (err.severity || 'error').toLowerCase()">
          <mat-expansion-panel-header>
            <mat-panel-title style="display:flex;align-items:center;gap:8px">
              <mat-icon *ngIf="err.severity === 'ERROR' || err.severity === 'FATAL'"
                        style="color:var(--ll-error);font-size:18px">error</mat-icon>
              <mat-icon *ngIf="err.severity === 'WARN'"
                        style="color:var(--ll-warn);font-size:18px">warning</mat-icon>
              <mat-icon *ngIf="err.severity === 'INFO'"
                        style="color:var(--ll-level-info);font-size:18px">info</mat-icon>
              <span class="error-source-badge">{{ err.source }}</span>
              <span style="font-weight:600;font-size:13px">{{ err.error_type || 'Error' }}</span>
            </mat-panel-title>
            <mat-panel-description style="font-size:12px">
              <span class="mono" style="margin-right:12px">{{ err.created_at | date:'HH:mm:ss' }}</span>
              {{ err.message | slice:0:60 }}
            </mat-panel-description>
          </mat-expansion-panel-header>

          <div class="error-detail">
            <div style="display:flex; justify-content:flex-end">
              <button mat-stroked-button color="primary" (click)="copyError(err)">
                <mat-icon>content_copy</mat-icon> Copy Summary
              </button>
            </div>
            <div class="err-field">
              <label>WHAT</label>
              <span>{{ err.error_type || 'Unknown' }}: {{ err.message }}</span>
            </div>
            <div class="err-field">
              <label>WHERE</label>
              <span>
                {{ err.source }} 
                <span *ngIf="err.phase">→ {{ err.phase }}</span>
                <span *ngIf="err.route">→ {{ err.route }}</span>
              </span>
            </div>
            <div class="err-field">
              <label>WHEN</label>
              <span class="mono">{{ err.created_at | date:'medium' }}</span>
            </div>
            <div *ngIf="err.stack_trace" class="err-field">
              <label>Stack Trace</label>
              <pre class="mono stack-trace">{{ err.stack_trace }}</pre>
            </div>
          </div>
        </mat-expansion-panel>
      </mat-accordion>
    </div>
  `,
  styles: [`
    .error-panel {
      margin-bottom: 4px !important;
      border-radius: var(--ll-radius-sm) !important;
      box-shadow: none !important;
      border: 1px solid var(--ll-border) !important;
    }
    .error-severity-error, .error-severity-fatal {
      border-left: 3px solid var(--ll-error) !important;
    }
    .error-severity-warn, .error-severity-warning {
      border-left: 3px solid var(--ll-warn) !important;
    }
    .error-severity-info {
      border-left: 3px solid var(--ll-level-info) !important;
    }
    .error-source-badge {
      font-size: 10px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      text-transform: uppercase;
      background: var(--ll-bg-tertiary);
      color: var(--ll-text-secondary);
    }
    .error-detail {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 8px 0;
    }
    .err-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .err-field label {
      font-size: 11px;
      font-weight: 700;
      color: var(--ll-text-tertiary);
      letter-spacing: 0.06em;
    }
    .stack-trace {
      padding: 12px;
      background: var(--ll-bg-tertiary);
      border-radius: var(--ll-radius-sm);
      font-size: 11px;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 300px;
      overflow-y: auto;
    }
  `]
})
export class ErrorsComponent implements OnInit {
  private api = inject(ApiService);
  private snackBar = inject(MatSnackBar);

  errors: any[] = [];
  sourceFilter = '';
  severityFilter = '';

  ngOnInit() { this.load(); }

  load() {
    this.api.getErrors(this.sourceFilter || undefined, this.severityFilter || undefined).subscribe({
      next: (data: any[]) => this.errors = data,
      error: () => {}
    });
  }

  exportJSON() {
    const blob = new Blob([JSON.stringify(this.errors, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'loglens-errors.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  copyError(err: any) {
    const text = `Type: ${err.error_type || 'Unknown'}
Source: ${err.source} ${err.phase ? '→ ' + err.phase : ''} ${err.route ? '→ ' + err.route : ''}
Severity: ${err.severity}
Time: ${err.created_at}
Message: ${err.message}

Stack Trace:
${err.stack_trace || 'None'}`;

    navigator.clipboard.writeText(text).then(() => {
      this.snackBar.open('Error summary copied to clipboard', 'Close', { duration: 3000 });
    }).catch(e => {
      console.error('Could not copy text: ', e);
      this.snackBar.open('Failed to copy', 'Close', { duration: 3000 });
    });
  }
}
