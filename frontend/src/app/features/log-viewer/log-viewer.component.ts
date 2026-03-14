import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { HighlightPipe } from '../../shared/highlight.pipe';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'll-log-viewer',
  standalone: true,
  imports: [
    CommonModule, FormsModule, MatInputModule, MatFormFieldModule, MatSelectModule,
    MatIconModule, MatButtonModule, MatPaginatorModule, MatProgressSpinnerModule,
    MatChipsModule, ScrollingModule, HighlightPipe
  ],
  template: `
    <div class="page-container" style="display:flex;flex-direction:column;height:calc(100vh - var(--ll-topbar-height))">
      <div class="page-header" style="flex-shrink:0">
        <h1>Log Viewer</h1>
        <p>Search, filter, and analyze log entries</p>
      </div>

      <!-- Search & Filters -->
      <div class="filter-bar" style="flex-shrink:0">
        <mat-form-field appearance="outline" style="flex:1">
          <mat-label>Search messages</mat-label>
          <input matInput [(ngModel)]="searchTerm" (keyup.enter)="runQuery()"
                 placeholder="Type to search raw log messages...">
          <mat-icon matPrefix>search</mat-icon>
        </mat-form-field>

        <mat-form-field appearance="outline" style="width:140px">
          <mat-label>Log Level</mat-label>
          <mat-select [(ngModel)]="levelFilter" (selectionChange)="runQuery()">
            <mat-option value="">All</mat-option>
            <mat-option *ngFor="let l of logLevels" [value]="l">{{ l }}</mat-option>
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" style="width:160px">
          <mat-label>Sort</mat-label>
          <mat-select [(ngModel)]="sortField" (selectionChange)="runQuery()">
            <mat-option value="timestamp">Timestamp</mat-option>
            <mat-option value="log_level">Log Level</mat-option>
            <mat-option value="module">Module</mat-option>
          </mat-select>
        </mat-form-field>

        <button mat-icon-button (click)="toggleSort()" matTooltip="Toggle sort order">
          <mat-icon>{{ sortDir === 'DESC' ? 'arrow_downward' : 'arrow_upward' }}</mat-icon>
        </button>

        <button mat-stroked-button (click)="toggleAnomalousOnly()">
          <mat-icon>{{ anomalousOnly ? 'warning' : 'warning_amber' }}</mat-icon>
          {{ anomalousOnly ? 'All' : 'Anomalous' }}
        </button>
      </div>

      <!-- Stats Row -->
      <div class="stats-row" style="flex-shrink:0">
        <span class="stat-item">{{ totalCount | number }} entries</span>
        <span class="stat-divider">•</span>
        <span class="stat-item">Page {{ page + 1 }} of {{ totalPages }}</span>
      </div>

      <!-- Virtual Scroll Log Table -->
      <div class="log-table-container" style="flex:1;overflow:hidden">
        <div *ngIf="loading" style="display:flex;justify-content:center;padding:48px">
          <mat-spinner diameter="40"></mat-spinner>
        </div>

        <div *ngIf="!loading && entries.length === 0" class="empty-state">
          <mat-icon class="empty-icon">search_off</mat-icon>
          <h3>No log entries found</h3>
          <p>Try adjusting your search or filters, or ingest log files first</p>
        </div>

        <cdk-virtual-scroll-viewport *ngIf="!loading && entries.length > 0"
                                     [itemSize]="36" class="log-viewport">
          <div class="log-header-row">
            <span class="col-ts">Timestamp</span>
            <span class="col-level">Level</span>
            <span class="col-module">Module</span>
            <span class="col-thread">Thread</span>
            <span class="col-message">Message</span>
          </div>
          <div *cdkVirtualFor="let entry of entries; trackBy: trackEntry"
               class="log-row" [class.anomalous-row]="entry.is_anomalous"
               (click)="selectEntry(entry)" [class.selected]="selectedEntry?.entry_id === entry.entry_id">
            <span class="col-ts mono">{{ entry.timestamp | date:'HH:mm:ss.SSS' }}</span>
            <span class="col-level">
              <span class="level-badge" [class]="'level-' + (entry.log_level || 'info').toLowerCase()">
                {{ entry.log_level || '—' }}
              </span>
            </span>
            <span class="col-module mono">{{ entry.module || '—' }}</span>
            <span class="col-thread mono">{{ entry.thread_id || '—' }}</span>
            <span class="col-message mono" [innerHTML]="entry.raw_message | highlight:searchTerm"></span>
          </div>
        </cdk-virtual-scroll-viewport>
      </div>

      <!-- Paginator -->
      <mat-paginator *ngIf="totalCount > 0" [length]="totalCount" [pageSize]="pageSize"
                     [pageIndex]="page" [pageSizeOptions]="[100, 250, 500]"
                     (page)="onPage($event)" style="flex-shrink:0">
      </mat-paginator>

      <!-- Detail Panel -->
      <div *ngIf="selectedEntry" class="detail-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
          <h3 style="font-size:14px;font-weight:600">Entry #{{ selectedEntry.entry_id }}</h3>
          <button mat-icon-button (click)="selectedEntry = null"><mat-icon>close</mat-icon></button>
        </div>
        <div class="detail-grid">
          <div class="detail-item"><label>Timestamp</label><span class="mono">{{ selectedEntry.timestamp }}</span></div>
          <div class="detail-item"><label>Level</label><span class="level-badge" [class]="'level-' + (selectedEntry.log_level || '').toLowerCase()">{{ selectedEntry.log_level }}</span></div>
          <div class="detail-item"><label>Module</label><span class="mono">{{ selectedEntry.module }}</span></div>
          <div class="detail-item"><label>Thread</label><span class="mono">{{ selectedEntry.thread_id }}</span></div>
          <div class="detail-item"><label>Template</label><span class="mono" style="font-size:11px">{{ selectedEntry.template_id || '—' }}</span></div>
          <div class="detail-item"><label>Anomalous</label><span>{{ selectedEntry.is_anomalous ? '⚠️ Yes' : 'No' }}</span></div>
        </div>
        <div style="margin-top:12px">
          <label style="font-size:11px;color:var(--ll-text-secondary);font-weight:600">Raw Message</label>
          <pre class="mono" style="margin-top:4px;padding:12px;background:var(--ll-bg-tertiary);border-radius:var(--ll-radius-sm);font-size:12px;white-space:pre-wrap;word-break:break-all">{{ selectedEntry.raw_message }}</pre>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .filter-bar {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-bottom: 12px;
    }
    .filter-bar mat-form-field { font-size: 13px; }

    .stats-row {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 12px;
      font-size: 12px;
      color: var(--ll-text-secondary);
    }
    .stat-divider { opacity: 0.3; }

    .log-viewport {
      height: 100%;
      border: 1px solid var(--ll-border);
      border-radius: var(--ll-radius-md);
      overflow: auto;
      background: var(--ll-bg-elevated);
    }

    .log-header-row, .log-row {
      display: flex;
      align-items: center;
      padding: 0 12px;
      gap: 8px;
    }
    .log-header-row {
      height: 36px;
      background: var(--ll-bg-tertiary);
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--ll-text-secondary);
      position: sticky;
      top: 0;
      z-index: 1;
    }
    .log-row {
      height: 36px;
      border-bottom: 1px solid var(--ll-border-subtle);
      font-size: 12.5px;
      cursor: pointer;
      transition: background var(--ll-transition);
    }
    .log-row:hover { background: var(--ll-bg-tertiary); }
    .log-row.selected { background: rgba(99,102,241,0.06); border-left: 3px solid var(--ll-primary); }

    .col-ts { width: 100px; flex-shrink: 0; }
    .col-level { width: 70px; flex-shrink: 0; }
    .col-module { width: 120px; flex-shrink: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .col-thread { width: 60px; flex-shrink: 0; }
    .col-message { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .detail-panel {
      position: fixed;
      bottom: 0;
      right: 0;
      width: 480px;
      max-height: 400px;
      background: var(--ll-bg-elevated);
      border: 1px solid var(--ll-border);
      border-radius: var(--ll-radius-lg) var(--ll-radius-lg) 0 0;
      box-shadow: var(--ll-shadow-lg);
      padding: 20px;
      overflow-y: auto;
      z-index: 200;
      animation: fadeInUp 200ms ease-out;
    }
    .detail-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .detail-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .detail-item label {
      font-size: 11px;
      color: var(--ll-text-tertiary);
      text-transform: uppercase;
      font-weight: 600;
      letter-spacing: 0.04em;
    }
  `]
})
export class LogViewerComponent implements OnInit {
  private api = inject(ApiService);

  entries: any[] = [];
  totalCount = 0;
  page = 0;
  pageSize = 500;
  totalPages = 0;
  loading = false;
  selectedEntry: any = null;

  searchTerm = '';
  levelFilter = '';
  sortField = 'timestamp';
  sortDir = 'DESC';
  anomalousOnly = false;

  logLevels = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'];

  ngOnInit() { this.runQuery(); }

  runQuery() {
    this.loading = true;
    this.api.queryLogs({
      search: this.searchTerm || undefined,
      log_level: this.levelFilter || undefined,
      anomalous_only: this.anomalousOnly,
      sort_field: this.sortField,
      sort_dir: this.sortDir,
      page: this.page,
      page_size: this.pageSize
    }).subscribe({
      next: (res: any) => {
        this.entries = res.entries;
        this.totalCount = res.total_count;
        this.totalPages = Math.ceil(res.total_count / this.pageSize);
        this.loading = false;
      },
      error: () => {
        this.entries = [];
        this.loading = false;
      }
    });
  }

  onPage(e: PageEvent) {
    this.page = e.pageIndex;
    this.pageSize = e.pageSize;
    this.runQuery();
  }

  toggleSort() {
    this.sortDir = this.sortDir === 'DESC' ? 'ASC' : 'DESC';
    this.runQuery();
  }

  toggleAnomalousOnly() {
    this.anomalousOnly = !this.anomalousOnly;
    this.page = 0;
    this.runQuery();
  }

  selectEntry(entry: any) {
    this.selectedEntry = this.selectedEntry?.entry_id === entry.entry_id ? null : entry;
  }

  trackEntry(_: number, entry: any) { return entry.entry_id; }
}
