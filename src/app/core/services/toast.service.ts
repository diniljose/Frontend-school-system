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
    const id = ++this.counter;
    const toast: Toast = { id, type, title, message, duration, action };
    this.toasts.update(t => [...t, toast]);
    if (duration > 0) {
      setTimeout(() => this.dismiss(id), duration);
    }
    return id;
  }
}
