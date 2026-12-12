import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';
import { ToastService } from './toast.service';

export interface FeeActivity {
  _id: string;
  type: string;
  title: string;
  detail?: string;
  student?: string;
  studentName?: string;
  className?: string;
  admissionNumber?: string;
  amount?: number;
  byName?: string;
  createdAt: string;
  undoneAt?: string;
  undoneByName?: string;
  canUndo: boolean;
}

export type ReasonKind = 'discount' | 'waiver' | 'extra' | 'billDiscount' | 'fine' | 'waive';

/**
 * Recent fee activity + one-click undo.
 * Every money action on the server is logged with what is needed to reverse it;
 * this service lists those entries, undoes one, and shows an "Undo" toast right after an action.
 */
@Injectable({ providedIn: 'root' })
export class FeeActivityService {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  /** Goes up after every action or undo: activity lists refresh themselves. */
  readonly changes = signal(0);
  /** Goes up after every undo: screens showing bills / plans reload their data. */
  readonly undone = signal(0);

  /**
   * Call from a component field / constructor: runs `reload` after any undo
   * (not on start), so the screen shows the reversed numbers straight away.
   */
  watchUndo(reload: () => void) {
    let seen = untracked(() => this.undone());
    return effect(() => {
      const v = this.undone();
      if (v === seen) return;
      seen = v;
      untracked(reload);
    });
  }

  list(params: { studentId?: string; type?: string; page?: number; limit?: number } = {}): Observable<{ data: FeeActivity[]; total: number; page: number; totalPages: number }> {
    const q: any = { limit: params.limit ?? 20, page: params.page ?? 1 };
    if (params.studentId) q.studentId = params.studentId;
    if (params.type) q.type = params.type;
    return this.api.get<any>('/fee-activity', q).pipe(map((r: any) => {
      const d = r?.data ?? r;
      return { data: Array.isArray(d?.data) ? d.data : [], total: Number(d?.total) || 0, page: Number(d?.page) || 1, totalPages: Number(d?.totalPages) || 1 };
    }));
  }

  undo(id: string, after?: () => void): void {
    this.api.post<any>(`/fee-activity/${id}/undo`, {}).subscribe({
      next: () => {
        this.toast.success('Undone', 'Everything is back the way it was.');
        this.undone.update(v => v + 1);
        this.changes.update(v => v + 1);
        after?.();
      },
      error: (err) => {
        const m = err?.error?.message;
        this.toast.error('Could not undo', Array.isArray(m) ? m.join(', ') : m || 'Please try again');
      },
    });
  }

  /** Success toast with an Undo button, used right after a money action. */
  done(title: string, message: string | undefined, response: any, after?: () => void): void {
    const id = response?.activityId ?? response?.data?.activityId;
    if (!id) { this.toast.success(title, message); this.changes.update(v => v + 1); return; }
    this.toast.withAction('success', title, message, { label: 'Undo', run: () => this.undo(String(id), after) });
    this.changes.update(v => v + 1);
  }

  /** Reasons used before in this school (newest list each time a form opens). */
  reasons(): Observable<Partial<Record<ReasonKind, string[]>>> {
    return this.api.get<any>('/fee-activity/reasons').pipe(map((r: any) => {
      const d = r?.data ?? r ?? {};
      return d;
    }));
  }

  /** Default reasons first, then ones the school typed before (no duplicates). */
  static merge(defaults: string[], used: string[] | undefined): string[] {
    const seen = new Set<string>();
    return [...defaults, ...(used || [])].filter(r => {
      const k = (r || '').trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
}
