import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { UserRole } from '../models';
import { PlatformPlanService } from '../services/platform-plan.service';
import { map } from 'rxjs';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isAuthenticated()) return auth.mustChangePassword() ? router.parseUrl('/choose-password') : true;
  router.navigate(['/auth/login']);
  return false;
};

/** The "choose your own password" page: signed in, and still using the password the school gave. */
export const choosePasswordGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated()) return router.parseUrl('/auth/login');
  return auth.mustChangePassword() ? true : router.parseUrl(auth.defaultRoute());
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated()) return true;
  return router.parseUrl(auth.defaultRoute());
};

export function roleGuard(...roles: UserRole[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (auth.hasRole(...roles)) return true;
    router.navigate(['/dashboard']);
    return false;
  };
}

export function permissionGuard(...permissions: string[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (permissions.some(permission => auth.hasPermission(permission))) return true;
    return router.createUrlTree(['/access-denied']);
  };
}

/** Stops a school from opening a screen that is not in its plan (sends it to Plan & billing). */
export const moduleGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const plans = inject(PlatformPlanService);
  if (!auth.isAuthenticated() || auth.userRole() === UserRole.PLATFORM_ADMIN) return true;
  const url = state.url.split('?')[0].split('#')[0];
  const check = () => plans.routeAllowed(url) ? true : router.createUrlTree(['/settings/plan'], { queryParams: { locked: plans.moduleForRoute(url) } });
  return plans.ensureLoaded().pipe(map(check));
};
