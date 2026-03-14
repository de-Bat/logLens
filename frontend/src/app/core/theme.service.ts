import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  isDark = signal(this.loadTheme());

  private loadTheme(): boolean {
    const saved = localStorage.getItem('ll-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  toggle(): void {
    this.isDark.set(!this.isDark());
    this.apply();
  }

  apply(): void {
    const body = document.body;
    if (this.isDark()) {
      body.classList.add('dark-theme');
    } else {
      body.classList.remove('dark-theme');
    }
    localStorage.setItem('ll-theme', this.isDark() ? 'dark' : 'light');
  }

  init(): void {
    this.apply();
  }
}
