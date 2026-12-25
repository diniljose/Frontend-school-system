import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';

export interface YearInfo { _id: string; name: string; isCurrent: boolean; startDate?: string; endDate?: string }

const KEY = 'viewYear';

/**
 * The academic year the screens show. Starts on the school's current year;
 * the switch in the top bar lets people look at another year (kept for this browser tab).
 * Classes, Students and the year pickers on other pages follow it.
 */
@Injectable({ providedIn: 'root' })
export class ViewingYearService {
  private api = inject(ApiService);
  readonly years = signal<YearInfo[]>([]);
  private chosen = signal<string>(this.read());
  private loaded = false;

  readonly current = computed(() => this.years().find(y => y.isCurrent) || this.years()[0] || null);
  /** the year being viewed: the chosen one if it still exists, else the current one */
  readonly viewing = computed<YearInfo | null>(() => this.years().find(y => y._id === this.chosen()) || this.current());
  readonly id = computed(() => this.viewing()?._id || '');
  /** true when looking at a year other than the current one */
  readonly other = computed(() => !!this.viewing() && !!this.current() && this.viewing()!._id !== this.current()!._id);
  readonly past = computed(() => {
    const v = this.viewing(), c = this.current();
    if (!v || !c || v._id === c._id) return false;
    return new Date(v.startDate || 0).getTime() < new Date(c.startDate || 0).getTime();
  });

  load(force = false): void {
    if (this.loaded && !force) return;
    this.loaded = true;
    this.api.get<any>('/academic-years', { page: 1, limit: 100 }).subscribe({
      next: (r: any) => {
        const d = r?.data;
        const list: YearInfo[] = (Array.isArray(d) ? d : d?.data || d?.items || []).map((y: any) => ({ _id: y._id, name: y.name, isCurrent: !!y.isCurrent, startDate: y.startDate, endDate: y.endDate }));
        list.sort((a, b) => new Date(b.startDate || 0).getTime() - new Date(a.startDate || 0).getTime());
        this.years.set(list);
      },
      error: () => { this.loaded = false; },
    });
  }

  set(id: string): void {
    const cur = this.current();
    const v = !id || id === cur?._id ? '' : id; // the current year is the default, nothing to remember
    this.chosen.set(v);
    try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch {}
  }
  backToCurrent(): void { this.set(''); }
  /** the school changed which year is current: reload and show it */
  currentChanged(): void { this.set(''); this.load(true); }

  /** `{ academicYearId }` for API calls, or {} before the years are known */
  params(): Record<string, string> { const id = this.id(); return id ? { academicYearId: id } : {}; }

  private read(): string { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } }
}
