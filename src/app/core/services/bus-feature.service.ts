import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from './api.service';

export interface BusSettings { enabled: boolean; morning: string; evening: string }

/**
 * Whether this school uses bus attendance, and its morning / evening bus times.
 * Menus, the dashboard cards and the family's bus card only show when it is switched on.
 */
@Injectable({ providedIn: 'root' })
export class BusFeatureService {
  private api = inject(ApiService);
  readonly settings = signal<BusSettings>({ enabled: false, morning: '07:30', evening: '15:30' });
  readonly enabled = signal(false);
  private loadedAt = 0;

  /** Reads the setting (at most once a minute unless forced). */
  load(force = false): void {
    if (!force && Date.now() - this.loadedAt < 60_000) return;
    this.loadedAt = Date.now();
    this.api.get<any>('/bus-attendance/settings').subscribe({
      next: (r) => { const d = r?.data ?? r; this.set(d); },
      error: () => this.set({ enabled: false, morning: '07:30', evening: '15:30' }),
    });
  }

  set(d: Partial<BusSettings>): void {
    const s = { enabled: d?.enabled === true, morning: d?.morning || '07:30', evening: d?.evening || '15:30' };
    this.settings.set(s);
    this.enabled.set(s.enabled);
  }
}
