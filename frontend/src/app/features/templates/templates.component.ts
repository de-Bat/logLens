import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'll-templates',
  standalone: true,
  imports: [CommonModule, MatIconModule, MatButtonModule, MatTableModule, MatSortModule, MatTooltipModule],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h1>Templates</h1>
        <p>Recurring log message patterns mined via Drain3</p>
      </div>

      <div *ngIf="templates.length === 0" class="empty-state">
        <mat-icon class="empty-icon">pattern</mat-icon>
        <h3>No templates yet</h3>
        <p>Templates are automatically extracted during log ingestion</p>
      </div>

      <div *ngIf="templates.length > 0" class="chart-card" style="padding:0;overflow:hidden">
        <table mat-table [dataSource]="templates" matSort (matSortChange)="onSort($event)" style="width:100%">
          <ng-container matColumnDef="template_text">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>Template Pattern</th>
            <td mat-cell *matCellDef="let t" class="mono" style="font-size:12px;max-width:500px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                [matTooltip]="t.template_text">
              <span [innerHTML]="highlightPlaceholders(t.template_text)"></span>
            </td>
          </ng-container>

          <ng-container matColumnDef="match_count">
            <th mat-header-cell *matHeaderCellDef mat-sort-header style="width:100px">Matches</th>
            <td mat-cell *matCellDef="let t">
              <span class="match-count">{{ t.match_count | number }}</span>
            </td>
          </ng-container>

          <ng-container matColumnDef="param_names">
            <th mat-header-cell *matHeaderCellDef style="width:180px">Parameters</th>
            <td mat-cell *matCellDef="let t" style="font-size:11px;">
              <span *ngFor="let p of (t.param_names || [])" class="param-chip">{{ p }}</span>
              <span *ngIf="!t.param_names?.length" style="color:var(--ll-text-tertiary)">—</span>
            </td>
          </ng-container>

          <ng-container matColumnDef="first_seen_ts">
            <th mat-header-cell *matHeaderCellDef mat-sort-header style="width:150px">First Seen</th>
            <td mat-cell *matCellDef="let t" class="mono" style="font-size:11px">{{ t.first_seen_ts | date:'short' }}</td>
          </ng-container>

          <ng-container matColumnDef="last_seen_ts">
            <th mat-header-cell *matHeaderCellDef mat-sort-header style="width:150px">Last Seen</th>
            <td mat-cell *matCellDef="let t" class="mono" style="font-size:11px">{{ t.last_seen_ts | date:'short' }}</td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
          <tr mat-row *matRowDef="let row; columns: displayedColumns;" (click)="selectedTemplate = row"
              [class.selected-row]="selectedTemplate?.template_id === row.template_id"></tr>
        </table>
      </div>

      <!-- Detail Panel -->
      <div *ngIf="selectedTemplate" class="template-detail" style="margin-top:20px">
        <div class="chart-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <h3 style="margin:0">Template Detail</h3>
            <button mat-icon-button (click)="selectedTemplate = null"><mat-icon>close</mat-icon></button>
          </div>
          <div style="padding:12px;background:var(--ll-bg-tertiary);border-radius:var(--ll-radius-sm);margin-bottom:12px">
            <div class="mono" style="font-size:13px" [innerHTML]="highlightPlaceholders(selectedTemplate.template_text)"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:13px">
            <div><strong>Match Count:</strong> {{ selectedTemplate.match_count | number }}</div>
            <div><strong>Template ID:</strong> <span class="mono" style="font-size:11px">{{ selectedTemplate.template_id }}</span></div>
          </div>
          <div *ngIf="selectedTemplate.example_line" style="margin-top:12px">
            <label style="font-size:11px;color:var(--ll-text-secondary);font-weight:600;text-transform:uppercase">Example Line</label>
            <pre class="mono" style="margin-top:4px;padding:10px;background:var(--ll-bg-tertiary);border-radius:var(--ll-radius-sm);font-size:11.5px;white-space:pre-wrap;word-break:break-all">{{ selectedTemplate.example_line }}</pre>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .match-count {
      font-weight: 700;
      font-size: 14px;
      color: var(--ll-primary);
    }
    .param-chip {
      display: inline-block;
      padding: 1px 6px;
      margin: 1px 2px;
      background: rgba(99,102,241,0.08);
      color: var(--ll-primary);
      border-radius: 4px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10.5px;
    }
    .selected-row {
      background: rgba(99,102,241,0.06) !important;
    }
    :host ::ng-deep .placeholder {
      color: var(--ll-accent);
      font-weight: 600;
      background: rgba(6,182,212,0.08);
      padding: 0 3px;
      border-radius: 3px;
    }
  `]
})
export class TemplatesComponent implements OnInit {
  private api = inject(ApiService);

  templates: any[] = [];
  selectedTemplate: any = null;
  displayedColumns = ['template_text', 'match_count', 'param_names', 'first_seen_ts', 'last_seen_ts'];

  ngOnInit() { this.load(); }

  private load(sort = 'match_count', dir = 'DESC') {
    this.api.getTemplates(sort, dir).subscribe({
      next: (data: any[]) => this.templates = data,
      error: () => {}
    });
  }

  onSort(sort: Sort) {
    if (!sort.active || sort.direction === '') {
      this.load();
    } else {
      this.load(sort.active, sort.direction.toUpperCase());
    }
  }

  highlightPlaceholders(text: string): string {
    if (!text) return '';
    return text.replace(/<\*>/g, '<span class="placeholder">&lt;*&gt;</span>');
  }
}
