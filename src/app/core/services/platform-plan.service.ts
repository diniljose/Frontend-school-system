import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map, of, shareReplay, tap, catchError } from 'rxjs';
import { ApiService } from './api.service';

export interface CatalogModule { key: string; name: string; description: string; icon: string; category: string; core: boolean; price: number; priceType: 'flat' | 'per_student'; highlights: string[] }
export interface CatalogPlan { key: string; name: string; tagline?: string; description?: string; modules: string[]; monthlyPrice: number; yearlyPrice: number; maxStudents: number; highlight: boolean }
export interface PublicCatalog {
  brandName: string; tagline: string; currency: string; trialDays: number; trialAllModules: boolean;
  yearlyDiscountPercent: number; taxPercent: number; taxLabel: string; tuitionEnabled: boolean;
  home: { heroBadge: string; heroTitle: string; heroSubtitle: string; showPricing: boolean; showTuition: boolean; contactEmail: string; contactPhone: string; footerText: string; faq: { q: string; a: string }[] };
  products: { key: string; name: string; tagline: string; enabled: boolean }[];
  modules: CatalogModule[];
  plans: CatalogPlan[];
}

/** Which front-end screens each module unlocks (mirrors the backend list). */
export const MODULE_ROUTES: Record<string, string[]> = {
  attendance: ['/attendance'], exams: ['/exams', '/results'], timetable: ['/timetable'], fees: ['/fees'],
  notifications: ['/notifications'], events: ['/events'], transport: ['/transport'], promotions: ['/promotions', '/transfers'],
  reports: ['/reports', '/activity-logs'], branding: ['/settings/branding'],
};

/** Home-page catalog + the signed-in school's plan (for menus, trial banner). */
@Injectable({ providedIn: 'root' })
export class PlatformPlanService {
  private api = inject(ApiService);
  private catalog$?: Observable<PublicCatalog>;

  /** null = not loaded or no plan limits (everything allowed). */
  readonly enabled = signal<Set<string> | null>(null);
  readonly myPlan = signal<any>(null);
  readonly trialDaysLeft = computed(() => (this.myPlan()?.status === 'trial' ? this.myPlan()?.trialDaysLeft : null));

  catalog(refresh = false): Observable<PublicCatalog> {
    if (!this.catalog$ || refresh) {
      this.catalog$ = this.api.get<any>('/public/platform').pipe(map((r: any) => r?.data ?? r), shareReplay(1));
    }
    return this.catalog$;
  }

  quote(body: { planKey?: string | null; modules?: string[]; billingCycle?: string; students?: number }) {
    return this.api.post<any>('/public/platform/quote', body).pipe(map((r: any) => r?.data ?? r));
  }

  /** Load the school's plan (school users only). */
  loadMine(): Observable<any> {
    return this.api.get<any>('/platform/my-plan').pipe(
      map((r: any) => r?.data ?? r),
      tap(p => { this.myPlan.set(p); this.enabled.set(new Set(p?.enabledModules || [])); }),
      catchError(() => { this.enabled.set(null); return of(null); }),
    );
  }

  private loaded$?: Observable<any>;

  /** Load the school's plan once (shared by the menu and the route check). */
  ensureLoaded(): Observable<any> {
    let who: string | null = null;
    try { who = localStorage.getItem('accessToken'); } catch { /* ignore */ }
    if (who !== this.loadedFor) { this.loaded$ = undefined; this.enabled.set(null); this.myPlan.set(null); }
    if (!this.loaded$) { this.loadedFor = who; this.loaded$ = this.loadMine().pipe(shareReplay(1)); }
    return this.loaded$;
  }
  private loadedFor: string | null = null;

  clear(): void { this.enabled.set(null); this.myPlan.set(null); this.loaded$ = undefined; }

  /** Is this module part of the school's plan right now? (true when there are no plan limits) */
  has(module: string): boolean { const on = this.enabled(); return !on || on.has(module); }

  /** Is this screen part of the school's plan? */
  routeAllowed(route: string): boolean {
    const on = this.enabled();
    if (!on) return true;
    for (const [key, routes] of Object.entries(MODULE_ROUTES)) {
      if (routes.some(r => route === r || route.startsWith(r + '/') || route.startsWith(r + '?'))) return on.has(key);
    }
    return true;
  }

  moduleForRoute(route: string): string | null {
    for (const [key, routes] of Object.entries(MODULE_ROUTES)) if (routes.some(r => route === r || route.startsWith(r + '/'))) return key;
    return null;
  }
}
