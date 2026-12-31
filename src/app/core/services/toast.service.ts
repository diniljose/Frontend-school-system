import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
  duration?: number;
  /** Optional button on the toast, e.g. "Undo". */
  action?: { label: string; run: () => void };
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private counter = 0;
  private recent: { id: number; text: string; at: number }[] = [];

  success(title: string, message?: string): void {
    this.show('success', title, message);
  }

  error(title: string, message?: string): void {
    this.show('error', title, message, 6000);
  }

  warning(title: string, message?: string): void {
    this.show('warning', title, message);
  }

  info(title: string, message?: string): void {
    this.show('info', title, message);
  }

  /** A toast with one button (e.g. Undo). Stays a little longer so there is time to click. */
  withAction(type: Toast['type'], title: string, message: string | undefined, action: Toast['action'], duration = 9000): number {
    return this.show(type, title, message, duration, action);
  }

  dismiss(id: number): void {
    this.toasts.update(t => t.filter(x => x.id !== id));
  }

  private show(type: Toast['type'], title: string, message?: string, duration = 4000, action?: Toast['action']): number {
    // the same problem reported twice (by the page and by the general error handler) shows once
    const text = (message || title || '').toLowerCase().replace(/[\s,.;:!]+/g, '');
    const now = Date.now();
    const twin = this.recent.find(r => r.text === text && now - r.at < 2000);
    if (twin && !action) {
      // keep the clearer one: a page's own title ("Could not delete") over the general "Please check"
      if (title && !/^please check$/i.test(title)) this.toasts.update(t => t.map(x => x.id === twin.id ? { ...x, title } : x));
      return twin.id;
    }
    const id = ++this.counter;
    this.recent = [...this.recent.filter(r => now - r.at < 2000), { id, text, at: now }];
    const toast: Toast = { id, type, title, message, duration, action };
    this.toasts.update(t => [...t, toast]);
    if (duration > 0) {
      setTimeout(() => this.dismiss(id), duration);
    }
    return id;
  }
}
