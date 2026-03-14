import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatBadgeModule } from '@angular/material/badge';
import { ThemeService } from './core/theme.service';
import { ApiService } from './core/api.service';

@Component({
  selector: 'll-root',
  standalone: true,
  imports: [
    CommonModule, RouterOutlet, RouterLink, RouterLinkActive,
    MatToolbarModule, MatIconModule, MatButtonModule, MatTooltipModule, MatBadgeModule
  ],
  template: `
    <div class="app-shell" [class.sidebar-collapsed]="sidebarCollapsed">
      <!-- Sidebar -->
      <aside class="sidebar" [class.collapsed]="sidebarCollapsed">
        <div class="sidebar-header">
          <div class="logo" *ngIf="!sidebarCollapsed">
            <span class="logo-icon">🔍</span>
            <span class="logo-text">Log<span class="logo-accent">Lens</span></span>
          </div>
          <button mat-icon-button class="collapse-btn" (click)="sidebarCollapsed = !sidebarCollapsed"
                  [matTooltip]="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'">
            <mat-icon>{{ sidebarCollapsed ? 'chevron_right' : 'chevron_left' }}</mat-icon>
          </button>
        </div>

        <nav class="sidebar-nav">
          <a *ngFor="let item of navItems" [routerLink]="item.route"
             routerLinkActive="active" class="nav-item"
             [matTooltip]="sidebarCollapsed ? item.label : ''" matTooltipPosition="right">
            <mat-icon class="nav-icon">{{ item.icon }}</mat-icon>
            <span class="nav-label" *ngIf="!sidebarCollapsed">{{ item.label }}</span>
            <span *ngIf="item.badge && item.badge > 0 && !sidebarCollapsed"
                  class="nav-badge" [class]="'badge-' + item.badgeColor">
              {{ item.badge }}
            </span>
          </a>
        </nav>

        <div class="sidebar-footer" *ngIf="!sidebarCollapsed">
          <div class="version-info">LogLens v1.0</div>
        </div>
      </aside>

      <!-- Main Area -->
      <div class="main-area">
        <!-- Top Bar -->
        <header class="topbar">
          <div class="topbar-left">
            <h2 class="topbar-title">{{ currentPageTitle }}</h2>
          </div>
          <div class="topbar-right">
            <button mat-icon-button (click)="theme.toggle()" matTooltip="Toggle theme">
              <mat-icon>{{ theme.isDark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
            </button>
            <div class="health-dot" [class.healthy]="isHealthy" [class.unhealthy]="!isHealthy"
                 [matTooltip]="isHealthy ? 'Backend connected' : 'Backend disconnected'"></div>
          </div>
        </header>

        <!-- Content -->
        <main class="content">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .app-shell {
      display: flex;
      height: 100vh;
      overflow: hidden;
    }

    /* ── Sidebar ── */
    .sidebar {
      width: var(--ll-sidebar-width);
      background: var(--ll-bg-sidebar);
      display: flex;
      flex-direction: column;
      transition: width var(--ll-transition);
      z-index: 100;
      box-shadow: 2px 0 8px rgba(0, 0, 0, 0.15);
    }
    .sidebar.collapsed { width: var(--ll-sidebar-collapsed); }

    .sidebar-header {
      height: var(--ll-topbar-height);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 12px;
      border-bottom: 1px solid rgba(255,255,255,0.06);
    }
    .logo {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .logo-icon { font-size: 24px; }
    .logo-text {
      font-size: 20px;
      font-weight: 700;
      color: #fff;
      letter-spacing: -0.02em;
    }
    .logo-accent { color: var(--ll-accent-light); }

    .collapse-btn {
      color: var(--ll-text-on-sidebar) !important;
      opacity: 0.6;
    }
    .collapse-btn:hover { opacity: 1; }

    .sidebar-nav {
      flex: 1;
      padding: 12px 8px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      overflow-y: auto;
    }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: var(--ll-radius-sm);
      color: var(--ll-text-on-sidebar);
      text-decoration: none;
      font-size: 13.5px;
      font-weight: 500;
      transition: var(--ll-transition);
      position: relative;
    }
    .nav-item:hover {
      background: rgba(255,255,255,0.08);
      color: #fff;
    }
    .nav-item.active {
      background: rgba(99, 102, 241, 0.2);
      color: #fff;
    }
    .nav-item.active::before {
      content: '';
      position: absolute;
      left: -8px;
      top: 50%;
      transform: translateY(-50%);
      width: 3px;
      height: 20px;
      background: var(--ll-primary-light);
      border-radius: 0 3px 3px 0;
    }
    .nav-icon { font-size: 20px; opacity: 0.8; }
    .nav-item.active .nav-icon { opacity: 1; }
    .nav-badge {
      margin-left: auto;
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 10px;
      font-weight: 700;
    }
    .badge-red { background: var(--ll-error); color: #fff; }
    .badge-amber { background: var(--ll-warn); color: #000; }

    .sidebar-footer {
      padding: 12px 16px;
      border-top: 1px solid rgba(255,255,255,0.06);
    }
    .version-info {
      font-size: 11px;
      color: rgba(255,255,255,0.3);
      text-align: center;
    }

    .collapsed .nav-item { justify-content: center; padding: 10px; }
    .collapsed .nav-item::before { left: 0; }

    /* ── Main Area ── */
    .main-area {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--ll-bg-primary);
    }

    .topbar {
      height: var(--ll-topbar-height);
      background: var(--ll-bg-topbar);
      border-bottom: 1px solid var(--ll-border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 24px;
      flex-shrink: 0;
    }
    .topbar-title {
      font-size: 16px;
      font-weight: 600;
      color: var(--ll-text-primary);
    }
    .topbar-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .health-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      transition: var(--ll-transition);
    }
    .health-dot.healthy { background: var(--ll-success); box-shadow: 0 0 6px var(--ll-success); }
    .health-dot.unhealthy { background: var(--ll-error); box-shadow: 0 0 6px var(--ll-error); animation: pulse 2s infinite; }

    .content {
      flex: 1;
      overflow: hidden;
    }
  `]
})
export class AppComponent implements OnInit {
  theme = inject(ThemeService);
  private api = inject(ApiService);

  sidebarCollapsed = false;
  isHealthy = false;
  currentPageTitle = 'Dashboard';

  navItems = [
    { route: '/dashboard', icon: 'dashboard', label: 'Dashboard', badge: 0, badgeColor: '' },
    { route: '/ingest', icon: 'upload_file', label: 'Ingest', badge: 0, badgeColor: '' },
    { route: '/logs', icon: 'list_alt', label: 'Log Viewer', badge: 0, badgeColor: '' },
    { route: '/templates', icon: 'pattern', label: 'Templates', badge: 0, badgeColor: '' },
    { route: '/anomalies', icon: 'warning_amber', label: 'Anomalies', badge: 0, badgeColor: 'amber' },
    { route: '/errors', icon: 'error_outline', label: 'Errors', badge: 0, badgeColor: 'red' },
    { route: '/settings', icon: 'settings', label: 'Settings', badge: 0, badgeColor: '' },
  ];

  ngOnInit() {
    this.theme.init();
    this.checkHealth();
    this.loadBadgeCounts();
    setInterval(() => this.checkHealth(), 30000);
    setInterval(() => this.loadBadgeCounts(), 15000);
  }

  private checkHealth() {
    this.api.healthCheck().subscribe({
      next: () => this.isHealthy = true,
      error: () => this.isHealthy = false
    });
  }

  private loadBadgeCounts() {
    this.api.getAnomalyCount().subscribe({
      next: (res: any) => {
        const anomalyNav = this.navItems.find(n => n.route === '/anomalies');
        if (anomalyNav) anomalyNav.badge = res.total || 0;
      },
      error: () => {}
    });
    this.api.getErrorCount().subscribe({
      next: (res: any) => {
        const errorNav = this.navItems.find(n => n.route === '/errors');
        if (errorNav) errorNav.badge = res.count || 0;
      },
      error: () => {}
    });
  }
}
