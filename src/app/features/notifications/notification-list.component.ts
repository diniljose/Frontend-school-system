import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationInboxService, InboxItem } from '../../core/services/notification-inbox.service';
import { IconComponent } from '../../shared/components/icon.component';
import { ComposePrefill, NotificationComposeComponent } from './notification-compose.component';

import { ConfirmService } from '../../core/services/confirm.service';
type Tab = 'inbox' | 'sent' | 'scheduled';

const TYPE_ICON: Record<string, string> = {
  announcement: 'megaphone', general: 'megaphone', holiday: 'calendar', fee: 'wallet', meeting: 'users', exam: 'book',
  event: 'sparkles', assignment: 'edit', alert: 'alert', reminder: 'clock', attendance: 'check-circle', result: 'trending',
};

/**
 * Notifications:
 *  - Inbox: what was sent to me (everyone has this)
 *  - Sent / Scheduled & drafts: for people who can send; who got it, who read it, remind the rest
 */
@Component({
  selector: 'app-notification-list',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, NotificationComposeComponent],
  template: `
    <div class="page-header">
      <div><h1>Notifications</h1><p>{{ canSend ? 'Send messages to anyone in the school and see who has read them' : 'Messages from your school' }}</p></div>
      @if (canSend) {
        <button class="btn btn-primary" (click)="openCompose(null)"><app-icon name="send" [size]="16" /> New message</button>
      }
    </div>

    @if (canSend) {
      <div class="tabs" role="tablist">
        <button role="tab" [class.on]="tab() === 'inbox'" (click)="go('inbox')"><app-icon name="bell" [size]="15" /> Inbox @if (inbox.unread()) { <em>{{ inbox.unread() }}</em> }</button>
        <button role="tab" [class.on]="tab() === 'sent'" (click)="go('sent')"><app-icon name="send" [size]="15" /> Sent</button>
        <button role="tab" [class.on]="tab() === 'scheduled'" (click)="go('scheduled')"><app-icon name="clock" [size]="15" /> Scheduled & drafts @if (waiting()) { <em class="muted-badge">{{ waiting() }}</em> }</button>
      </div>
    }

    <!-- ───────── INBOX ───────── -->
    @if (tab() === 'inbox') {
      <div class="card list">
        <div class="list-head">
          <div class="chips">
            <button class="chip" [class.active]="inboxFilter() === 'all'" (click)="inboxFilter.set('all'); loadInbox(1)">All</button>
            <button class="chip" [class.active]="inboxFilter() === 'unread'" (click)="inboxFilter.set('unread'); loadInbox(1)">Unread @if (inbox.unread()) { ({{ inbox.unread() }}) }</button>
          </div>
          @if (inbox.unread()) { <button class="btn btn-ghost btn-sm" (click)="markAll()"><app-icon name="check" [size]="14" /> Mark all as read</button> }
        </div>
        @if (loading()) { @for (i of [1,2,3]; track i) { <div class="skeleton sk"></div> } }
        @else {
          @for (n of inboxItems(); track n._id) {
            <article class="msg" [class.unread]="!n.isRead" (click)="openInbox(n)">
              <span class="ic" [class]="'ic p-' + n.priority"><app-icon [name]="icon(n.type)" [size]="17" /></span>
              <div class="body">
                <div class="top">
                  <strong>{{ n.title }}</strong>
                  @if (n.priority === 'urgent' || n.priority === 'high') { <span class="pr" [class]="'pr pr-' + n.priority">{{ n.priority === 'urgent' ? 'Urgent' : 'Important' }}</span> }
                  <span class="time">{{ ago(n.sentAt) }}</span>
                </div>
                <p [class.clamp]="openId() !== n._id">{{ n.message }}</p>
                <small>From {{ n.senderName || 'School' }}</small>
              </div>
              @if (!n.isRead) { <span class="dot" aria-label="Unread"></span> }
            </article>
          } @empty {
            <div class="empty"><app-icon name="bell" [size]="30" /><strong>{{ inboxFilter() === 'unread' ? 'All caught up!' : 'No messages yet' }}</strong><span>Messages from the school will appear here.</span></div>
          }
          @if (inboxPages() > 1) { <div class="pager"><button class="btn btn-secondary btn-sm" [disabled]="inboxPage() === 1" (click)="loadInbox(inboxPage() - 1)">Newer</button><span>Page {{ inboxPage() }} of {{ inboxPages() }}</span><button class="btn btn-secondary btn-sm" [disabled]="inboxPage() === inboxPages()" (click)="loadInbox(inboxPage() + 1)">Older</button></div> }
        }
      </div>
    }

    <!-- ───────── SENT / SCHEDULED ───────── -->
    @if (tab() === 'sent' || tab() === 'scheduled') {
      <div class="card list">
        <div class="list-head">
          <div class="search"><app-icon name="search" [size]="15" /><input [(ngModel)]="q" (keyup.enter)="loadSent(1)" (ngModelChange)="searchSoon()" placeholder="Search title, message or who it was for" aria-label="Search" /></div>
        </div>
        @if (loading()) { @for (i of [1,2,3]; track i) { <div class="skeleton sk"></div> } }
        @else {
          @for (n of sent(); track n._id) {
            <article class="msg sent" (click)="tab() === 'sent' ? openDetail(n) : null">
              <span class="ic" [class]="'ic p-' + n.priority"><app-icon [name]="icon(n.type)" [size]="17" /></span>
              <div class="body">
                <div class="top">
                  <strong>{{ n.title }}</strong>
                  @if (n.status === 'scheduled') { <span class="st st-sch"><app-icon name="clock" [size]="11" /> {{ n.scheduledFor | date:'d MMM, h:mm a' }}</span> }
                  @if (n.status === 'draft') { <span class="st">Draft</span> }
                  @if (n.status === 'cancelled') { <span class="st st-off">Cancelled</span> }
                  @if (n.status === 'failed') { <span class="st st-off">Failed</span> }
                  <span class="time">{{ ago(n.sentAt || n.createdAt) }}</span>
                </div>
                <p class="clamp">{{ n.message }}</p>
                <div class="aud"><app-icon name="users" [size]="13" /> {{ n.audienceLabel || 'Everyone' }}@if (n.senderName) { <span>· by {{ n.senderName }}</span> }</div>
              </div>
              @if (n.status === 'sent') {
                <div class="readbox" [title]="n.readCount + ' of ' + (n.reach?.total || 0) + ' have read it'">
                  <span class="ring" [style.--p]="pct(n.readCount, n.reach?.total)"><b>{{ pct(n.readCount, n.reach?.total) }}%</b></span>
                  <small>{{ n.readCount }}/{{ n.reach?.total || 0 }} read</small>
                </div>
              } @else {
                <div class="row-acts" (click)="$event.stopPropagation()">
                  @if (n.status === 'draft' || n.status === 'scheduled') {
                    <button class="btn btn-primary btn-sm" (click)="sendNow(n)"><app-icon name="send" [size]="13" /> Send now</button>
                  }
                  @if (n.status === 'scheduled') { <button class="btn btn-ghost btn-sm" (click)="cancel(n)">Cancel</button> }
                  <button class="btn btn-ghost btn-sm" (click)="again(n)" title="Open a copy to edit"><app-icon name="copy" [size]="13" /> Edit copy</button>
                  <button class="icon-del" (click)="remove(n)" title="Delete"><app-icon name="trash" [size]="15" /></button>
                </div>
              }
            </article>
          } @empty {
            <div class="empty"><app-icon [name]="tab() === 'sent' ? 'send' : 'clock'" [size]="30" />
              <strong>{{ tab() === 'sent' ? 'Nothing sent yet' : 'Nothing waiting' }}</strong>
              <span>{{ tab() === 'sent' ? 'Messages you send will show here with who has read them.' : 'Scheduled messages and drafts show here.' }}</span>
              <button class="btn btn-primary btn-sm" (click)="openCompose(null)"><app-icon name="send" [size]="14" /> New message</button>
            </div>
          }
          @if (sentPages() > 1) { <div class="pager"><button class="btn btn-secondary btn-sm" [disabled]="sentPage() === 1" (click)="loadSent(sentPage() - 1)">Newer</button><span>Page {{ sentPage() }} of {{ sentPages() }}</span><button class="btn btn-secondary btn-sm" [disabled]="sentPage() === sentPages()" (click)="loadSent(sentPage() + 1)">Older</button></div> }
        }
      </div>
    }

    <!-- ───────── detail: who read it ───────── -->
    @if (detail(); as d) {
      <div class="modal-backdrop" (click)="detail.set(null)">
        <div class="modal-content det" role="dialog" (click)="$event.stopPropagation()">
          <header>
            <div><h2>{{ d.title }}</h2><small>Sent {{ d.sentAt | date:'d MMM y, h:mm a' }}{{ d.senderName ? ' by ' + d.senderName : '' }}</small></div>
            <button class="close-btn" (click)="detail.set(null)" aria-label="Close"><app-icon name="x" [size]="18" /></button>
          </header>
          <div class="det-body">
            <p class="det-msg">{{ d.message }}</p>
            <div class="det-aud"><app-icon name="users" [size]="14" /> {{ d.audienceLabel }}</div>
            <div class="det-stats">
              <div><strong>{{ d.reach?.total || 0 }}</strong><small>got it</small></div>
              <div class="ok"><strong>{{ rec()?.readCount ?? d.readCount }}</strong><small>read</small></div>
              <div class="wait"><strong>{{ (d.reach?.total || 0) - (rec()?.readCount ?? d.readCount) }}</strong><small>not yet</small></div>
              @if (noLogin(d)) { <div class="nl"><strong>{{ noLogin(d) }}</strong><small>no app login</small></div> }
            </div>
            <div class="bar"><i [style.width.%]="pct(rec()?.readCount ?? d.readCount, d.reach?.total)"></i></div>
            <div class="chips who-tabs">
              <button class="chip" [class.active]="recFilter() === 'unread'" (click)="loadRec('unread', 1)">Not read yet</button>
              <button class="chip" [class.active]="recFilter() === 'read'" (click)="loadRec('read', 1)">Read</button>
              <button class="chip" [class.active]="recFilter() === 'all'" (click)="loadRec('all', 1)">Everyone</button>
            </div>
            <ul class="people">
              @for (p of rec()?.data || []; track p.userId) {
                <li><span class="av">{{ initials(p.name) }}</span><span class="pm"><strong>{{ p.name }}</strong><small>{{ capFirst(p.detail) }}</small></span>
                  @if (p.readAt) { <span class="rd"><app-icon name="check" [size]="12" [stroke]="3" /> {{ ago(p.readAt) }}</span> } @else { <span class="nr">Not read</span> }
                </li>
              } @empty { <li class="none">{{ recFilter() === 'unread' ? 'Everyone has read it.' : 'Nobody here.' }}</li> }
            </ul>
            @if ((rec()?.totalPages || 1) > 1) {
              <div class="pager"><button class="btn btn-secondary btn-sm" [disabled]="rec()!.page === 1" (click)="loadRec(recFilter(), rec()!.page - 1)">Back</button><span>{{ rec()!.page }} / {{ rec()!.totalPages }}</span><button class="btn btn-secondary btn-sm" [disabled]="rec()!.page === rec()!.totalPages" (click)="loadRec(recFilter(), rec()!.page + 1)">More</button></div>
            }
          </div>
          <footer>
            <button class="btn btn-ghost danger" (click)="remove(d)"><app-icon name="trash" [size]="14" /> Delete</button>
            <span class="sp"></span>
            <button class="btn btn-secondary" (click)="again(d)"><app-icon name="copy" [size]="14" /> Send again / edit</button>
            <button class="btn btn-primary" (click)="remind(d)" [disabled]="(d.reach?.total || 0) - (rec()?.readCount ?? d.readCount) <= 0"><app-icon name="bell" [size]="14" /> Remind who hasn't read</button>
          </footer>
        </div>
      </div>
    }

    @if (composing()) {
      <app-notification-compose [prefill]="prefill()" (close)="composing.set(false)" (sent)="afterSend($event)" />
    }
  `,
  styles: [`
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; animation: au-fade .15s both; }
    .tabs { display: inline-flex; gap: 4px; padding: 4px; border-radius: var(--radius-md); background: var(--bg-muted); margin-bottom: 14px; }
    .tabs button { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border: 0; border-radius: var(--radius-sm); background: none; font-weight: 700; font-size: 13px; color: var(--text-secondary); cursor: pointer; }
    .tabs button.on { background: var(--bg-surface-solid); color: var(--brand); box-shadow: var(--shadow-sm); }
    .tabs em { font-style: normal; font-size: 11px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--danger-base); color: #fff; display: inline-grid; place-items: center; }
    .tabs em.muted-badge { background: var(--text-muted); }
    .list { padding: 0; overflow: hidden; }
    .list-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--border-light); flex-wrap: wrap; }
    .chips { display: flex; gap: 6px; flex-wrap: wrap; }
    .search { flex: 1; display: flex; align-items: center; gap: 8px; max-width: 460px; height: 38px; padding: 0 12px; border-radius: var(--radius-md); border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-muted); }
    .search input { flex: 1; border: 0; outline: 0; background: none; color: var(--text-primary); font-size: 13.5px; }
    .sk { height: 76px; margin: 10px 16px; }
    .msg { display: flex; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--border-light); cursor: pointer; position: relative; }
    .msg:hover { background: var(--bg-muted); }
    .msg.unread { background: var(--brand-softer); } .msg.unread strong { font-weight: 800; }
    .ic { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; flex-shrink: 0; background: var(--brand-soft); color: var(--brand); }
    .ic.p-urgent { background: color-mix(in srgb, var(--danger-base) 14%, transparent); color: var(--danger-base); }
    .ic.p-high { background: color-mix(in srgb, var(--warning-base) 18%, transparent); color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); }
    .body { flex: 1; min-width: 0; }
    .top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } .top strong { font-size: 14.5px; }
    .time { margin-left: auto; font-size: 12px; color: var(--text-muted); white-space: nowrap; }
    .body p { margin: 4px 0; font-size: 13.5px; color: var(--text-secondary); white-space: pre-line; line-height: 1.5; }
    .clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .body small, .aud { font-size: 12px; color: var(--text-muted); }
    .aud { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-weight: 600; color: var(--text-secondary); }
    .aud span { font-weight: 400; color: var(--text-muted); }
    .dot { position: absolute; right: 16px; bottom: 16px; width: 9px; height: 9px; border-radius: 50%; background: var(--brand); }
    .pr { font-size: 10.5px; font-weight: 800; padding: 2px 8px; border-radius: 999px; text-transform: uppercase; letter-spacing: .04em; }
    .pr-urgent { background: var(--danger-base); color: #fff; } .pr-high { background: color-mix(in srgb, var(--warning-base) 20%, transparent); color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); }
    .st { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); }
    .st-sch { background: var(--brand-soft); color: var(--brand); } .st-off { color: var(--danger-base); }
    .readbox { display: flex; flex-direction: column; align-items: center; gap: 3px; flex-shrink: 0; }
    .ring { --p: 0; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(var(--brand) calc(var(--p) * 1%), var(--bg-muted) 0); }
    .ring b { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--bg-surface-solid); font-size: 10.5px; }
    .readbox small { font-size: 11px; color: var(--text-muted); white-space: nowrap; }
    .row-acts { display: flex; align-items: center; gap: 4px; flex-shrink: 0; flex-wrap: wrap; justify-content: flex-end; }
    .icon-del { width: 32px; height: 32px; border-radius: 8px; border: 0; background: none; color: var(--text-muted); cursor: pointer; display: grid; place-items: center; }
    .icon-del:hover { color: var(--danger-base); background: color-mix(in srgb, var(--danger-base) 8%, transparent); }
    .empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 48px 16px; color: var(--text-muted); text-align: center; }
    .empty strong { color: var(--text-primary); font-size: 15px; } .empty .btn { margin-top: 8px; }
    .pager { display: flex; justify-content: center; align-items: center; gap: 12px; padding: 12px; font-size: 13px; }
    .det { max-width: 640px !important; padding: 0 !important; display: flex; flex-direction: column; max-height: 90vh !important; overflow: hidden !important; }
    .det header { display: flex; justify-content: space-between; gap: 12px; padding: 18px 20px 10px; } .det h2 { margin: 0; font-size: 18px; } .det header small { color: var(--text-muted); }
    .det-body { padding: 0 20px 12px; overflow-y: auto; }
    .det-msg { white-space: pre-line; font-size: 14px; line-height: 1.55; padding: 12px 14px; border-radius: var(--radius-md); background: var(--bg-muted); margin: 0 0 10px; }
    .det-aud { display: flex; gap: 6px; align-items: center; font-weight: 700; font-size: 13px; color: var(--text-secondary); margin-bottom: 12px; }
    .det-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 8px; }
    .det-stats div { padding: 10px 12px; border-radius: var(--radius-md); border: 1px solid var(--border-light); }
    .det-stats strong { display: block; font-size: 20px; font-family: var(--font-heading); } .det-stats small { color: var(--text-muted); font-size: 12px; }
    .det-stats .ok strong { color: var(--brand); } .det-stats .wait strong { color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); } .det-stats .nl strong { color: var(--text-muted); }
    .bar { height: 6px; border-radius: 6px; background: var(--bg-muted); overflow: hidden; margin: 10px 0 14px; } .bar i { display: block; height: 100%; background: var(--brand); }
    .who-tabs { margin-bottom: 8px; }
    .people { list-style: none; margin: 0; padding: 0; border: 1px solid var(--border-light); border-radius: var(--radius-md); }
    .people li { display: flex; align-items: center; gap: 10px; padding: 8px 12px; } .people li + li { border-top: 1px solid var(--border-light); }
    .av { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); font-size: 11.5px; font-weight: 800; flex-shrink: 0; }
    .pm { flex: 1; min-width: 0; } .pm strong { display: block; font-size: 13.5px; } .pm small { color: var(--text-muted); font-size: 12px; }
    .rd { display: inline-flex; gap: 4px; align-items: center; font-size: 11.5px; color: var(--brand); font-weight: 700; white-space: nowrap; }
    .nr { font-size: 11.5px; color: var(--text-muted); } .none { justify-content: center; color: var(--text-muted); font-size: 13px; padding: 16px !important; }
    .det footer { display: flex; gap: 8px; padding: 12px 20px; border-top: 1px solid var(--border-light); flex-wrap: wrap; } .det footer .sp { flex: 1; }
    .danger { color: var(--danger-base); }
    @media (max-width: 640px) { .readbox small { display: none; } .row-acts .btn-ghost { display: none; } }
  `],
})
export class NotificationListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly inbox = inject(NotificationInboxService);

  readonly canSend = this.auth.hasPermission('notification:create');
  readonly tab = signal<Tab>('inbox');
  readonly loading = signal(true);

  readonly inboxItems = signal<InboxItem[]>([]);
  readonly inboxFilter = signal<'all' | 'unread'>('all');
  readonly inboxPage = signal(1);
  readonly inboxPages = signal(1);
  readonly openId = signal<string | null>(null);

  readonly sent = signal<any[]>([]);
  readonly sentPage = signal(1);
  readonly sentPages = signal(1);
  readonly waiting = signal(0);
  q = '';
  private searchTimer: any;

  readonly detail = signal<any>(null);
  readonly rec = signal<any>(null);
  readonly recFilter = signal<'all' | 'read' | 'unread'>('unread');

  readonly composing = signal(false);
  readonly prefill = signal<ComposePrefill | null>(null);

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(p => {
      const t = p.get('tab') as Tab;
      const next: Tab = this.canSend && (t === 'sent' || t === 'scheduled') ? t : 'inbox';
      this.tab.set(next);
      next === 'inbox' ? this.loadInbox(1) : this.loadSent(1);
      if (p.get('compose') === '1' && this.canSend) this.openCompose(this.prefillFromQuery(p));
    });
    if (this.canSend) this.loadWaiting();
  }

  go(t: Tab): void { this.router.navigate([], { queryParams: { tab: t === 'inbox' ? null : t }, queryParamsHandling: 'merge' }); }

  /** /notifications?compose=1&classId=…&who=parents or &student=…  (used by other pages) */
  private prefillFromQuery(p: any): ComposePrefill | null {
    const classId = p.get('classId'), student = p.get('student'), who = p.get('who');
    if (classId) return { audience: { classes: [{ classId, ...(p.get('section') ? { sections: [p.get('section')] } : {}) }], classGroups: who ? who.split(',') : ['parents'] } };
    if (student) return { audience: { people: { students: [student] }, includeParents: who !== 'student' } };
    if (p.get('smart')) return { audience: { smart: p.get('smart'), smartGroups: ['parents'] }, type: 'fee', title: 'Fee reminder' };
    return null;
  }

  loadInbox(page: number): void {
    this.loading.set(true);
    this.inbox.list({ page, limit: 20, ...(this.inboxFilter() === 'unread' ? { isRead: false } : {}) }).subscribe({
      next: r => { this.inboxItems.set(r.data); this.inboxPage.set(page); this.inboxPages.set(r.totalPages); this.loading.set(false); },
      error: () => { this.inboxItems.set([]); this.loading.set(false); },
    });
  }

  openInbox(n: InboxItem): void {
    this.openId.set(this.openId() === n._id ? null : n._id);
    if (!n.isRead) {
      this.inbox.markRead(n._id);
      this.inboxItems.update(l => l.map(x => (x._id === n._id ? { ...x, isRead: true } : x)));
    }
  }

  markAll(): void {
    this.inbox.markAllRead().subscribe(() => { this.inboxItems.update(l => l.map(x => ({ ...x, isRead: true }))); this.toast.success('All marked as read'); });
  }

  loadSent(page: number): void {
    this.loading.set(true);
    const q: any = { page, limit: 20 };
    if (this.tab() === 'sent') q.status = 'sent';
    if (this.q.trim()) q.search = this.q.trim();
    const done = (rows: any[], pages: number) => { this.sent.set(rows); this.sentPage.set(page); this.sentPages.set(pages); this.loading.set(false); };
    if (this.tab() === 'scheduled') {
      // scheduled first, then drafts
      Promise.all(['scheduled', 'draft'].map(s => new Promise<any[]>(res => this.api.get<any>('/notifications', { ...q, status: s, limit: 50 }).subscribe({ next: (r: any) => res((r?.data ?? r)?.data || []), error: () => res([]) })))).then(([a, b]) => done([...a, ...b], 1));
      return;
    }
    this.api.get<any>('/notifications', q).subscribe({
      next: (r: any) => { const d = r?.data ?? r; done(d?.data || [], d?.pagination?.totalPages || 1); },
      error: () => done([], 1),
    });
  }

  private loadWaiting(): void {
    this.api.get<any>('/notifications', { limit: 1 }).subscribe({ next: (r: any) => { const c = (r?.data ?? r)?.counts || {}; this.waiting.set((c.scheduled || 0) + (c.draft || 0)); }, error: () => {} });
  }

  searchSoon(): void { clearTimeout(this.searchTimer); this.searchTimer = setTimeout(() => this.loadSent(1), 350); }

  openDetail(n: any): void {
    this.detail.set(n); this.rec.set(null);
    this.loadRec(n.readCount >= (n.reach?.total || 0) ? 'read' : 'unread', 1);
  }
  loadRec(f: 'all' | 'read' | 'unread', page: number): void {
    const d = this.detail(); if (!d) return;
    this.recFilter.set(f);
    this.api.get<any>(`/notifications/${d._id}/recipients`, { status: f, page, limit: 50 }).subscribe({ next: (r: any) => this.rec.set(r?.data ?? r) });
  }

  async remind(d: any): Promise<void> {
    const left = (d.reach?.total || 0) - (this.rec()?.readCount ?? d.readCount);
    if (!(await this.confirmBox.ask({ title: `Send this again to the ${left} ${left === 1 ? 'person' : 'people'} who haven't read it?` }))) return;
    this.api.post<any>(`/notifications/${d._id}/remind`, {}).subscribe({
      next: (r: any) => { this.toast.success(`Reminder sent to ${(r?.data ?? r)?.reach?.total}`); this.detail.set(null); this.loadSent(1); },
      error: (e) => this.toast.error('Could not remind', e?.error?.message),
    });
  }

  sendNow(n: any): void {
    this.api.post<any>(`/notifications/${n._id}/send`, {}).subscribe({
      next: (r: any) => { this.toast.success(`Sent to ${(r?.data ?? r)?.reach?.total} people`); this.loadSent(1); this.loadWaiting(); },
      error: (e) => this.toast.error('Could not send', e?.error?.message),
    });
  }

  cancel(n: any): void {
    this.api.put<any>(`/notifications/${n._id}/cancel`, {}).subscribe({ next: () => { this.toast.success('Cancelled. It will not be sent.'); this.loadSent(1); this.loadWaiting(); } });
  }

  async remove(n: any): Promise<void> {
    const sentMsg = n.status === 'sent';
    if (!(await this.confirmBox.ask({ title: sentMsg ? 'Delete this message? It will disappear from everyone\'s inbox.' : 'Delete this message?', danger: true }))) return;
    this.api.delete<any>(`/notifications/${n._id}`).subscribe({
      next: () => { this.toast.success('Deleted'); this.detail.set(null); this.loadSent(this.sentPage()); this.loadWaiting(); },
      error: (e) => this.toast.error('Could not delete', e?.error?.message),
    });
  }

  again(n: any): void {
    this.detail.set(null);
    this.openCompose({ title: n.title, message: n.message, type: n.type, priority: n.priority, audience: n.audience });
  }

  openCompose(p: ComposePrefill | null): void { this.prefill.set(p); this.composing.set(true); }

  afterSend(n: any): void {
    this.composing.set(false);
    this.router.navigate([], { queryParams: { compose: null, classId: null, student: null, who: null, section: null, smart: null, tab: n.status === 'sent' ? 'sent' : 'scheduled' }, queryParamsHandling: 'merge' });
    this.loadWaiting();
    this.inbox.refresh();
  }

  capFirst(t: string): string { return t ? t[0].toUpperCase() + t.slice(1) : ''; }
  icon(t: string): string { return TYPE_ICON[t] || 'bell'; }
  pct(a: number, b: number): number { return b > 0 ? Math.round(((a || 0) / b) * 100) : 0; }
  noLogin(d: any): number { const n = d.reach?.noLogin || {}; return (n.students || 0) + (n.parents || 0) + (n.teachers || 0); }
  initials(n: string): string { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase(); }
  ago(d: string): string {
    if (!d) return '';
    const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    if (s < 86400 * 7) { const n = Math.round(s / 86400); return `${n} day${n === 1 ? '' : 's'} ago`; }
    return new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
