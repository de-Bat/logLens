import { ErrorHandler, Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  handleError(error: any): void {
    console.error('LogLens Uncaught Error:', error);

    try {
      const api = inject(ApiService);
      api.reportError({
        source: 'frontend',
        severity: 'ERROR',
        error_type: error?.name || 'UncaughtError',
        message: error?.message || String(error),
        stack_trace: error?.stack || '',
        route: window.location.pathname
      }).subscribe();
    } catch (e) {
      // Can't inject during early bootstrap
    }
  }
}
