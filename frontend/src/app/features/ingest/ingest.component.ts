import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'll-ingest',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatProgressBarModule, MatTableModule, MatChipsModule, MatFormFieldModule, MatInputModule, MatSnackBarModule, MatTooltipModule],
  template: `
    <div class="page-container">
      <div class="page-header" style="display:flex;align-items:flex-start;justify-content:space-between">
        <div>
          <h1>Ingest Log Files</h1>
          <p>Upload CSV log files for analysis and template mining</p>
        </div>
        <button mat-flat-button class="reset-db-btn" (click)="confirmResetDb()" matTooltip="Delete all data and start fresh">
          <mat-icon>delete_forever</mat-icon> Reset Database
        </button>
      </div>

      <!-- Upload Zone -->
      <div class="upload-zone"
           (click)="fileInput.click()"
           (dragover)="onDragOver($event)"
           (dragleave)="dragover = false"
           (drop)="onDrop($event)"
           [class.dragover]="dragover">
        <input #fileInput type="file" multiple accept=".log,.csv,.txt"
               (change)="onFileSelected($event)" style="display:none">
        <mat-icon class="upload-icon">cloud_upload</mat-icon>
        <h3 style="color:var(--ll-text-primary);margin-bottom:8px">
          Drop log files here or click to browse
        </h3>
        <p style="color:var(--ll-text-secondary);font-size:13px">
          Supports .log, .csv, .txt — Max 1,000 files, 10 MB each
        </p>
      </div>

      <!-- Selected Files -->
      <div *ngIf="selectedFiles.length" class="selected-files" style="margin-top:20px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
          <h3 style="font-size:14px;font-weight:600;color:var(--ll-text-primary)">
            {{ selectedFiles.length }} file(s) selected
            <span style="color:var(--ll-text-secondary);font-weight:400">
              ({{ formatTotalSize() }})
            </span>
          </h3>
          <div style="display:flex;gap:8px">
            <button mat-stroked-button (click)="clearFiles()">
              <mat-icon>clear</mat-icon> Clear
            </button>
            <button mat-flat-button color="primary" (click)="startIngestion()" [disabled]="isIngesting">
              <mat-icon>play_arrow</mat-icon> Start Ingestion
            </button>
          </div>
        </div>

        <!-- Description Input -->
        <mat-form-field appearance="outline" class="description-field">
          <mat-label>Job Description (optional)</mat-label>
          <input matInput [(ngModel)]="jobDescription" placeholder="e.g. AuthService logs from Jan 2024"
                 maxlength="200">
          <mat-hint align="end">{{ jobDescription.length }}/200</mat-hint>
        </mat-form-field>

        <div class="file-list">
          <div *ngFor="let f of selectedFiles; let i = index" class="file-item">
            <mat-icon style="color:var(--ll-text-tertiary)">description</mat-icon>
            <span class="file-name">{{ f.name }}</span>
            <span class="file-size">{{ formatSize(f.size) }}</span>
            <button mat-icon-button (click)="removeFile(i)" style="width:28px;height:28px">
              <mat-icon style="font-size:16px">close</mat-icon>
            </button>
          </div>
        </div>
      </div>

      <!-- Progress -->
      <div *ngIf="isIngesting" class="progress-section" style="margin-top:24px">
        <div class="chart-card">
          <h3>Ingestion Progress</h3>
          <mat-progress-bar [mode]="progressMode" [value]="progress" color="primary"
                            style="margin-bottom:16px;border-radius:4px"></mat-progress-bar>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:13px;color:var(--ll-text-secondary)">
              {{ currentPhase }} — {{ progress | number:'1.0-0' }}%
            </span>
            <span *ngIf="currentFile" style="font-size:12px;color:var(--ll-text-tertiary)" class="mono">
              {{ currentFile }}
            </span>
          </div>
        </div>
      </div>

      <!-- Job History -->
      <div *ngIf="jobs.length" style="margin-top:32px">
        <h3 style="font-size:14px;font-weight:600;color:var(--ll-text-primary);margin-bottom:16px">
          Job History
        </h3>
        <div class="chart-card" style="padding:0;overflow:hidden">
          <table mat-table [dataSource]="jobs" style="width:100%">
            <ng-container matColumnDef="status">
              <th mat-header-cell *matHeaderCellDef>Status</th>
              <td mat-cell *matCellDef="let j">
                <div style="display:flex;align-items:center;gap:8px">
                  <mat-chip [class]="'status-' + j.status">{{ j.status }}</mat-chip>
                  <button *ngIf="j.status === 'pending' || j.status === 'running'" mat-icon-button color="warn" (click)="stopJob(j.job_id)" title="Stop Job" style="width:24px;height:24px;line-height:24px">
                    <mat-icon style="font-size:18px">cancel</mat-icon>
                  </button>
                </div>
              </td>
            </ng-container>
            <ng-container matColumnDef="description">
              <th mat-header-cell *matHeaderCellDef>Description</th>
              <td mat-cell *matCellDef="let j">
                <span class="job-description" [matTooltip]="j.description" matTooltipPosition="above">
                  {{ j.description || '—' }}
                </span>
              </td>
            </ng-container>
            <ng-container matColumnDef="files">
              <th mat-header-cell *matHeaderCellDef>Files</th>
              <td mat-cell *matCellDef="let j">{{ j.processed_files }}/{{ j.total_files }}</td>
            </ng-container>
            <ng-container matColumnDef="rows">
              <th mat-header-cell *matHeaderCellDef>Rows</th>
              <td mat-cell *matCellDef="let j">{{ j.total_rows | number }}</td>
            </ng-container>
            <ng-container matColumnDef="templates">
              <th mat-header-cell *matHeaderCellDef>Templates</th>
              <td mat-cell *matCellDef="let j">{{ j.total_templates }}</td>
            </ng-container>
            <ng-container matColumnDef="anomalies">
              <th mat-header-cell *matHeaderCellDef>Anomalies</th>
              <td mat-cell *matCellDef="let j">{{ j.total_anomalies }}</td>
            </ng-container>
            <ng-container matColumnDef="started">
              <th mat-header-cell *matHeaderCellDef>Started</th>
              <td mat-cell *matCellDef="let j" class="mono" style="font-size:11px">
                {{ j.started_at | date:'short' }}
              </td>
            </ng-container>

            <tr mat-header-row *matHeaderRowDef="jobColumns"></tr>
            <tr mat-row *matRowDef="let row; columns: jobColumns;"></tr>
          </table>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .description-field {
      width: 100%;
      margin-bottom: 12px;
    }
    .job-description {
      font-size: 12px;
      color: var(--ll-text-secondary);
      max-width: 200px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      display: inline-block;
    }
    .reset-db-btn {
      background: var(--ll-error, #ef4444) !important;
      color: white !important;
      font-weight: 500;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .reset-db-btn:hover {
      filter: brightness(1.1);
    }
    .file-list {
      max-height: 300px;
      overflow-y: auto;
      border: 1px solid var(--ll-border);
      border-radius: var(--ll-radius-md);
      background: var(--ll-bg-elevated);
    }
    .file-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--ll-border-subtle);
      transition: var(--ll-transition);
    }
    .file-item:hover { background: var(--ll-bg-tertiary); }
    .file-item:last-child { border-bottom: none; }
    .file-name {
      flex: 1;
      font-size: 13px;
      font-weight: 500;
      color: var(--ll-text-primary);
    }
    .file-size {
      font-size: 12px;
      color: var(--ll-text-tertiary);
      font-family: 'JetBrains Mono', monospace;
    }
    .status-completed { background: rgba(16,185,129,0.12) !important; color: var(--ll-success) !important; }
    .status-running { background: rgba(99,102,241,0.12) !important; color: var(--ll-primary) !important; }
    .status-failed { background: rgba(239,68,68,0.12) !important; color: var(--ll-error) !important; }
    .status-partial { background: rgba(245,158,11,0.12) !important; color: var(--ll-warn) !important; }
    .status-stopped { background: rgba(107,114,128,0.12) !important; color: var(--ll-text-secondary) !important; }
  `]
})
export class IngestComponent {
  private api = inject(ApiService);
  private snackBar = inject(MatSnackBar);

  selectedFiles: File[] = [];
  dragover = false;
  isIngesting = false;
  progress = 0;
  progressMode: 'determinate' | 'indeterminate' = 'indeterminate';
  currentPhase = '';
  currentFile = '';
  jobDescription = '';
  jobs: any[] = [];
  jobColumns = ['status', 'description', 'files', 'rows', 'templates', 'anomalies', 'started'];

  constructor() { this.loadJobs(); }

  onDragOver(e: DragEvent) { e.preventDefault(); this.dragover = true; }

  onDrop(e: DragEvent) {
    e.preventDefault();
    this.dragover = false;
    if (e.dataTransfer?.files) this.addFiles(Array.from(e.dataTransfer.files));
  }

  onFileSelected(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files) this.addFiles(Array.from(input.files));
  }

  addFiles(files: File[]) {
    const valid = files.filter(f => f.size <= 10 * 1024 * 1024);
    this.selectedFiles = [...this.selectedFiles, ...valid].slice(0, 1000);
  }

  removeFile(i: number) { this.selectedFiles.splice(i, 1); }
  clearFiles() { this.selectedFiles = []; this.jobDescription = ''; }

  startIngestion() {
    if (!this.selectedFiles.length) return;
    this.isIngesting = true;
    this.progress = 0;
    this.currentPhase = 'Uploading files...';
    this.progressMode = 'indeterminate';

    this.api.ingestFiles(this.selectedFiles, this.jobDescription).subscribe({
      next: (res: any) => {
        this.currentPhase = 'Processing...';
        this.pollProgress(res.job_id);
      },
      error: (err: any) => {
        this.isIngesting = false;
        this.currentPhase = 'Upload failed: ' + (err.error?.message || err.message);
      }
    });
  }

  private pollProgress(jobId: string) {
    const poll = setInterval(() => {
      this.api.getJobProgress(jobId).subscribe({
        next: (p: any) => {
          this.progressMode = 'determinate';
          this.progress = p.progress_pct || 0;
          this.currentPhase = p.phase || 'Processing';
          this.currentFile = p.file || '';

          if (p.phase === 'completed' || p.phase === 'error' || p.phase === 'stopped') {
            clearInterval(poll);
            this.isIngesting = false;
            this.selectedFiles = [];
            this.jobDescription = '';
            this.loadJobs();
          }
        }
      });
    }, 1000);
  }

  private loadJobs() {
    this.api.getJobs().subscribe({
      next: (jobs: any[]) => this.jobs = jobs,
      error: () => {}
    });
  }

  stopJob(jobId: string) {
    if (confirm("Are you sure you want to stop this ingestion job?")) {
      this.api.stopJob(jobId).subscribe({
        next: () => { this.loadJobs(); },
        error: () => {}
      });
    }
  }

  confirmResetDb() {
    if (confirm("⚠️ Are you sure you want to delete ALL data?\n\nThis will permanently erase:\n• All ingested logs\n• All templates\n• All anomalies\n• All job history\n\nThis action cannot be undone.")) {
      this.api.resetDatabase().subscribe({
        next: () => {
          this.snackBar.open('Database successfully reset', 'OK', { duration: 3000 });
          this.jobs = [];
          this.loadJobs();
        },
        error: () => this.snackBar.open('Failed to reset database', 'OK', { duration: 3000 })
      });
    }
  }

  formatSize(bytes: number): string {
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return bytes + ' B';
  }

  formatTotalSize(): string {
    return this.formatSize(this.selectedFiles.reduce((s, f) => s + f.size, 0));
  }
}
