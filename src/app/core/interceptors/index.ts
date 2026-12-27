import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError, switchMap } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

/** Tuition marketplace calls use the tuition login, not the school one (except admin moderation). */
const isTuition = (url: string) => url.includes('/tuition/') && !url.includes('/tuition/admin');

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (isTuition(req.url)) {
    let tt: string | null = null;
    try { tt = localStorage.getItem('tuitionToken'); } catch { /* ignore */ }
    return next(tt && !req.url.includes('/tuition/auth/') ? req.clone({ setHeaders: { Authorization: `Bearer ${tt}` } }) : req);
  }
  if (req.url.includes('/public/platform')) return next(req);
  const token = auth.getToken();

  let authReq = req;
  if (token && !req.url.includes('/auth/login') && !req.url.includes('/auth/register')) {
    authReq = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` }
    });
  }

  return next(authReq);
};

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const auth = inject(AuthService);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // a module that is not in the school's plan: screens show their own message
      if (error.status === 403 && error.error?.code === 'MODULE_DISABLED') return throwError(() => error);
      if (isTuition(req.url)) {
        if (error.status === 401 && !req.url.includes('/tuition/auth/')) {
          try { localStorage.removeItem('tuitionToken'); localStorage.removeItem('tuitionAccount'); } catch { /* ignore */ }
        }
        return throwError(() => error);
      }
      const shown = () => { try { (error as any).shownByApp = true; } catch { /* ignore */ } };
      if (error.status === 401 && !req.url.includes('/auth/')) {
        auth.logout();
        toast.error('Session Expired', 'Please login again'); shown();
      } else if (error.status === 403) {
        // Loading something this person may not see is not their mistake: the page shows what it can, no pop-up.
        // Only an action they tried (save, delete, …) gets a message.
        if (req.method !== 'GET') {
          const m = error.error?.message;
          toast.error('Not allowed', typeof m === 'string' && m && !/insufficient permissions/i.test(m) ? m : 'Your role can’t do this. Ask your school office if you need it.');
          shown();
        }
      } else if (error.status === 0) {
        toast.error('Connection Error', 'Unable to connect to the server'); shown();
      } else if (error.status >= 500) {
        toast.error('Server Error', error.error?.message || 'Something went wrong'); shown();
      } else if (error.status === 400 || error.status === 422) {
        const msg = error.error?.message;
        if (typeof msg === 'string') {
          toast.error('Please check', msg); shown();
        } else if (Array.isArray(msg)) {
          toast.error('Please check', msg.join(', ')); shown();
        }
      }
      return throwError(() => error);
    })
  );
};
