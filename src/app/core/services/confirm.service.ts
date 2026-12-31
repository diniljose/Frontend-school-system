import { Injectable, signal } from '@angular/core';

export interface ConfirmRequest {
  title: string;
  /** one or two short sentences: what will happen */
  message?: string;
  /** button text, e.g. "Delete" (default "Continue") */
  confirm?: string;
  cancel?: string;
  /** red button for things that remove or cannot be undone */
  danger?: boolean;
}

/**
 * The app's own "Are you sure?" box (replaces the browser's confirm() pop-up, which looks foreign,
 * blocks the whole page and cannot be styled). Usage:  if (!(await this.confirm.ask({ ... }))) return;
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<(ConfirmRequest & { resolve: (ok: boolean) => void }) | null>(null);

  ask(req: ConfirmRequest | string): Promise<boolean> {
    const r: ConfirmRequest = typeof req === 'string' ? { title: req } : { ...req };
    // a long question reads better as a short heading plus the detail underneath
    if (!r.message && r.title.length > 70) {
      const cut = r.title.search(/[?.!]\s|\n/);
      if (cut > 10 && cut < r.title.length - 2) { r.message = r.title.slice(cut + 1).trim(); r.title = r.title.slice(0, cut + 1).trim(); }
    }
    // a second request while one is open answers the first with "no"
    this.current()?.resolve(false);
    return new Promise<boolean>(resolve => this.current.set({ ...r, resolve }));
  }

  answer(ok: boolean): void {
    const c = this.current();
    if (!c) return;
    this.current.set(null);
    c.resolve(ok);
  }
}
