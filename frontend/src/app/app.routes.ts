import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent)
  },
  {
    path: 'ingest',
    loadComponent: () => import('./features/ingest/ingest.component').then(m => m.IngestComponent)
  },
  {
    path: 'logs',
    loadComponent: () => import('./features/log-viewer/log-viewer.component').then(m => m.LogViewerComponent)
  },
  {
    path: 'templates',
    loadComponent: () => import('./features/templates/templates.component').then(m => m.TemplatesComponent)
  },
  {
    path: 'anomalies',
    loadComponent: () => import('./features/anomalies/anomalies.component').then(m => m.AnomaliesComponent)
  },
  {
    path: 'errors',
    loadComponent: () => import('./features/errors/errors.component').then(m => m.ErrorsComponent)
  },
  {
    path: 'settings',
    loadComponent: () => import('./features/settings/settings.component').then(m => m.SettingsComponent)
  },
  { path: '**', redirectTo: 'dashboard' }
];
