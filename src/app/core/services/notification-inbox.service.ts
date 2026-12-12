import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';

export interface InboxItem {
  _id: string;
  title: string;
  message: string;
  type: string;
  priority: string;
  senderName?: string;
  sentAt: string;
  isRead: boolean;
  actionRequired?: { type?: string; url?: string; dueDate?: string };
}

/** The signed-in person's messages: unread count for the bell, list, mark as read. */
@Injectable({ providedIn: 'root' })
export class NotificationInboxService implements OnDestroy {
  private api = inject(ApiService);
  readonly unread = signal(0);
  private timer: any;

  /** Check the unread count now and then every minute (only while the tab is visible). */
  start(): void {
    this.refresh();
    if (this.timer) return;
    this.timer = setInterval(() => { if (document.visibilityState === 'visible') this.refresh(); }, 60_000);
  }

  stop(): void { clearInterval(this.timer); this.timer = null; }
  ngOnDestroy(): void { this.stop(); }

  refresh(): void {
    this.api.get<any>('/notifications/my/unread-count').subscribe({
      next: (r: any) => this.unread.set(Number((r?.data ?? r)?.unreadCount) || 0),
      error: () => {},
    });
  }

  list(params: { page?: number; limit?: number; isRead?: boolean; type?: string } = {}): Observable<{ data: InboxItem[]; total: number; totalPages: number; unread: number }> {
    const q: any = { page: params.page ?? 1, limit: params.limit ?? 20 };
    if (params.isRead !== undefined) q.isRead = String(params.isRead);
    if (params.type) q.type = params.type;
    return this.api.get<any>('/notifications/my', q).pipe(map((r: any) => {
      const d = r?.data ?? r;
      this.unread.set(Number(d?.unreadCount) || 0);
      return { data: d?.data || [], total: d?.pagination?.total || 0, totalPages: d?.pagination?.totalPages || 1, unread: Number(d?.unreadCount) || 0 };
    }));
  }

  markRead(id: string): void {
    this.api.patch(`/notifications/${id}/read`, {}).subscribe({ next: () => this.refresh(), error: () => {} });
  }

  markAllRead(): Observable<any> {
    return this.api.patch('/notifications/my/mark-all-read', {}).pipe(map(r => { this.unread.set(0); return r; }));
  }
}
