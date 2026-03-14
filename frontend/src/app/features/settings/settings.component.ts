import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSliderModule } from '@angular/material/slider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDividerModule } from '@angular/material/divider';
import { ThemeService } from '../../core/theme.service';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'll-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatButtonModule, MatSliderModule, MatFormFieldModule, MatInputModule, MatSnackBarModule, MatDividerModule],
  template: `
    <div class="page-container">
      <div class="page-header">
        <h1>Settings</h1>
        <p>Configure LogLens analysis parameters and appearance</p>
      </div>

      <!-- Appearance -->
      <div class="settings-section">
        <h2 class="section-title">Appearance</h2>
        <div class="setting-row">
          <div class="setting-info">
            <h3>Theme</h3>
            <p>Toggle between light and dark mode</p>
          </div>
          <button mat-stroked-button (click)="theme.toggle()">
            <mat-icon>{{ theme.isDark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
            {{ theme.isDark() ? 'Switch to Light' : 'Switch to Dark' }}
          </button>
        </div>
      </div>

      <mat-divider style="margin:24px 0"></mat-divider>

      <!-- Drain3 Settings -->
      <div class="settings-section">
        <h2 class="section-title">Template Mining (Drain3)</h2>

        <div class="setting-row">
          <div class="setting-info">
            <h3>Similarity Threshold</h3>
            <p>Lower values produce more granular templates; higher values merge more aggressively (default: 0.4)</p>
          </div>
          <div style="display:flex;align-items:center;gap:12px">
            <mat-slider min="0.1" max="0.9" step="0.05" style="width:200px">
              <input matSliderThumb [(ngModel)]="settings.drain3_sim_th">
            </mat-slider>
            <span class="mono" style="width:40px;text-align:right">{{ settings.drain3_sim_th }}</span>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h3>Parse Tree Depth</h3>
            <p>Depth of the Drain3 parsing tree (default: 4)</p>
          </div>
          <mat-form-field appearance="outline" style="width:100px">
            <input matInput type="number" [(ngModel)]="settings.drain3_depth" min="2" max="10">
          </mat-form-field>
        </div>
      </div>

      <mat-divider style="margin:24px 0"></mat-divider>

      <!-- Anomaly Settings -->
      <div class="settings-section">
        <h2 class="section-title">Anomaly Detection</h2>

        <div class="setting-row">
          <div class="setting-info">
            <h3>Z-Score Threshold</h3>
            <p>Volume spikes are flagged when z-score exceeds this value (default: 3.0)</p>
          </div>
          <div style="display:flex;align-items:center;gap:12px">
            <mat-slider min="1" max="5" step="0.5" style="width:200px">
              <input matSliderThumb [(ngModel)]="settings.anomaly_zscore_threshold">
            </mat-slider>
            <span class="mono" style="width:40px;text-align:right">{{ settings.anomaly_zscore_threshold }}</span>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <h3>Rare Template Percentile</h3>
            <p>Templates below this frequency percentile are flagged (default: 5)</p>
          </div>
          <mat-form-field appearance="outline" style="width:100px">
            <input matInput type="number" [(ngModel)]="settings.anomaly_rare_percentile" min="1" max="25">
          </mat-form-field>
        </div>
      </div>

      <mat-divider style="margin:24px 0"></mat-divider>

      <!-- Data Management -->
      <div class="settings-section">
        <h2 class="section-title">Data Management</h2>
        <div class="setting-row" style="border-color: var(--ll-error);">
          <div class="setting-info">
            <h3 style="color: var(--ll-error)">Danger Zone</h3>
            <p>Permanently delete all ingested logs, templates, anomalies, and errors.</p>
          </div>
          <button mat-flat-button color="warn" (click)="confirmReset()">
            <mat-icon>delete_forever</mat-icon> Reset Database
          </button>
        </div>
      </div>

      <div style="margin-top:32px;display:flex;gap:12px">
        <button mat-flat-button color="primary" (click)="save()">
          <mat-icon>save</mat-icon> Save Settings
        </button>
        <button mat-stroked-button (click)="loadSettings()">
          <mat-icon>refresh</mat-icon> Reset
        </button>
      </div>
    </div>
  `,
  styles: [`
    .settings-section {
      margin-bottom: 8px;
    }
    .section-title {
      font-size: 16px;
      font-weight: 600;
      color: var(--ll-text-primary);
      margin-bottom: 16px;
    }
    .setting-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      background: var(--ll-bg-elevated);
      border: 1px solid var(--ll-border);
      border-radius: var(--ll-radius-md);
      margin-bottom: 8px;
    }
    .setting-info h3 {
      font-size: 14px;
      font-weight: 600;
      color: var(--ll-text-primary);
      margin-bottom: 2px;
    }
    .setting-info p {
      font-size: 12px;
      color: var(--ll-text-secondary);
    }
  `]
})
export class SettingsComponent implements OnInit {
  theme = inject(ThemeService);
  private api = inject(ApiService);
  private snackBar = inject(MatSnackBar);

  settings = {
    drain3_sim_th: 0.4,
    drain3_depth: 4,
    anomaly_zscore_threshold: 3.0,
    anomaly_rare_percentile: 5
  };

  ngOnInit() { this.loadSettings(); }

  loadSettings() {
    this.api.getSettings().subscribe({
      next: (s: any) => this.settings = { ...this.settings, ...s },
      error: () => {}
    });
  }

  save() {
    this.api.updateSettings(this.settings).subscribe({
      next: () => this.snackBar.open('Settings saved', 'OK', { duration: 3000 }),
      error: () => this.snackBar.open('Failed to save settings', 'OK', { duration: 3000 })
    });
  }

  confirmReset() {
    if (confirm("Are you sure you want to delete all ingested data? This action cannot be undone.")) {
      this.api.resetDatabase().subscribe({
        next: () => this.snackBar.open('Database successfully reset', 'OK', { duration: 3000 }),
        error: () => this.snackBar.open('Failed to reset database', 'OK', { duration: 3000 })
      });
    }
  }
}
