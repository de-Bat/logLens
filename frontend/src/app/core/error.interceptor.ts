import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ApiService } from './api.service';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // Don't report errors about the error endpoint itself (avoid infinite loop)
      if (!req.url.includes('/api/errors')) {
        try {
          const api = inject(ApiService);
          api.reportError({
            source: 'frontend',
            severity: error.status >= 500 ? 'ERROR' : 'WARN',
            error_type: `HTTP_${error.status}`,
            message: `${error.status} ${error.statusText}: ${req.method} ${req.url}`,
            route: window.location.pathname,
            context: {
              status: error.status,
              method: req.method,
              url: req.url,
              body: error.error
            }
          }).subscribe();
        } catch (e) {
          // Silently fail — can't report errors during bootstrap
        }
      }
      return throwError(() => error);
    })
  );
};
