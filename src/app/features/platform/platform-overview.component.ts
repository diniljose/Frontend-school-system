import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PA_STYLES, PLAN_STATUS, errMsg, fmtMoney } from './platform-ui';

/** The software owner's home: schools, money, approvals, marketplace. */
@Component({
  selector: 'app-platform-overview',
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent],
  template: `
    <div class="pg-head">
      <div><h1>Platform overview</h1><p>Your schools, money and marketplace at a glance.</p></div>
      <div class="bar">
        <a class="btn btn-secondary" routerLink="/" target="_blank"><app-icon name="external-link" [size]="15" /> View home page</a>
        <button class="btn btn-secondary" (click)="runBilling()" [disabled]="running()"><app-icon name="refresh" [size]="15" /> {{ running() ? 'Running…' : 'Run billing now' }}</button>
      </div>
    </div>

    @if (o(); as O) {
      @if (O.schools.pending) {
        <a class="alert" routerLink="/platform/schools" [queryParams]="{ tab: 'pending' }">
          <span class="ai"><app-icon name="clock" [size]="20" /></span>
          <span><strong>{{ O.schools.pending }} school{{ O.schools.pending === 1 ? '' : 's' }} waiting for approval</strong><small>Review their plan and approve in one click.</small></span>
          <app-icon name="arrow-right" [size]="18" />
        </a>
      }
      <div class="kpis">
        <a class="kpi" routerLink="/platform/schools"><small>Active schools</small><strong>{{ O.schools.active }}</strong><em>{{ O.schools.newLast30 }} new in 30 days</em></a>
        <a class="kpi" routerLink="/platform/schools" [queryParams]="{ planStatus: 'trial' }"><small>On free trial</small><strong>{{ O.plans.trial }}</strong><em>{{ O.plans.active }} paying</em></a>
        <div class="kpi hot"><small>Monthly revenue</small><strong>{{ money(O.money.mrr, O.currency) }}</strong><em>from paying schools</em></div>
        <a class="kpi" routerLink="/platform/billing" [queryParams]="{ status: 'due' }"><small>Waiting to be paid</small><strong>{{ money(O.money.due, O.currency) }}</strong><em>paid in 30 days: {{ money(O.money.paidLast30, O.currency) }}</em></a>
        <a class="kpi" [class.bad]="O.money.overdueCount" routerLink="/platform/billing" [queryParams]="{ status: 'overdue' }"><small>Late</small><strong>{{ money(O.money.overdue, O.currency) }}</strong><em>{{ O.money.overdueCount }} invoice{{ O.money.overdueCount === 1 ? '' : 's' }} · {{ O.plans.pastDue }} school{{ O.plans.pastDue === 1 ? '' : 's' }}</em></a>
      </div>

      <div class="cols">
        <div class="card panel">
          <div class="panel-h"><h3><app-icon name="school" [size]="16" /> Newest schools</h3><a class="btn btn-ghost btn-sm" routerLink="/platform/schools">All schools</a></div>
          <table class="tbl">
            @for (s of O.recent; track s._id) {
              <tr class="click" [routerLink]="['/platform/schools']" [queryParams]="{ open: s._id, tab: s.status === 'pending_approval' ? 'pending' : null }">
                <td><strong>{{ s.name }}</strong><small>{{ s.code }} · {{ s.createdAt | date:'d MMM y' }}</small></td>
                <td>{{ s.plan?.planName || '—' }}</td>
                <td class="n"><span class="tag" [class]="'tag ' + (s.status === 'active' ? (s.plan?.status || 'active') : s.status)">{{ label(s.status === 'active' ? (s.plan?.status || 'active') : s.status) }}</span></td>
              </tr>
            } @empty { <tr><td class="empty">No schools yet. Share your home page to get sign-ups.</td></tr> }
          </table>
        </div>
        <div class="card panel">
          <div class="panel-h"><h3><app-icon name="book-open" [size]="16" /> Tuition marketplace</h3><a class="btn btn-ghost btn-sm" routerLink="/platform/tuition">Manage</a></div>
          @if (t(); as T) {
            <div class="pad tg">
              <a routerLink="/platform/tuition" [class.hot]="T.tutors?.pending"><strong>{{ T.tutors?.pending || 0 }}</strong><small>tutors to check</small></a>
              <div><strong>{{ T.tutors?.approved || 0 }}</strong><small>live tutors</small></div>
              <div><strong>{{ T.courses?.published || 0 }}</strong><small>courses</small></div>
              <div><strong>{{ T.learners || 0 }}</strong><small>learners</small></div>
              <div><strong>{{ (T.enrollments?.active || 0) + (T.enrollments?.completed || 0) }}</strong><small>enrolments</small></div>
              <div><strong>{{ T.reviews?.total || 0 }}</strong><small>reviews</small></div>
            </div>
          } @else { <div class="empty"><div class="loader-sm"></div></div> }
        </div>
      </div>

      <div class="quick">
        <a routerLink="/platform/plans" class="q"><app-icon name="package" [size]="20" /><span><strong>Plans & modules</strong><small>Prices, bundles, what each plan includes</small></span></a>
        <a routerLink="/platform/settings" class="q"><app-icon name="settings" [size]="20" /><span><strong>Home page & trial</strong><small>Texts, FAQ, trial days, instant sign-up</small></span></a>
        <a routerLink="/platform/billing" class="q"><app-icon name="receipt" [size]="20" /><span><strong>Invoices</strong><small>Mark payments, see who is late</small></span></a>
      </div>
    } @else { <div class="empty"><div class="loader-sm"></div></div> }
  `,
  styles: [PA_STYLES, `
    .alert { display: flex; align-items: center; gap: 14px; padding: 14px 18px; border-radius: 18px; margin-bottom: 16px; text-decoration: none; color: inherit; background: linear-gradient(120deg, color-mix(in srgb, var(--warning-base) 16%, transparent), transparent); border: 1px solid color-mix(in srgb, var(--warning-base) 35%, transparent); }
    .alert > span:nth-child(2) { flex: 1; } .alert strong { display: block; } .alert small { color: var(--text-muted); }
    .ai { width: 42px; height: 42px; border-radius: 14px; display: grid; place-items: center; background: var(--warning-base); color: #fff; }
    .cols { display: grid; grid-template-columns: 1.3fr 1fr; gap: 16px; }
    .tg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .tg > * { padding: 12px; border-radius: 14px; background: var(--bg-muted); text-decoration: none; color: inherit; }
    .tg .hot { background: var(--brand-soft); } .tg strong { display: block; font-size: 22px; font-family: var(--font-heading); } .tg small { color: var(--text-muted); font-size: 12px; }
    .quick { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .q { display: flex; gap: 12px; align-items: center; padding: 16px; border-radius: 18px; background: var(--bg-surface); border: 1px solid var(--border-color); text-decoration: none; color: inherit; }
    .q:hover { border-color: var(--brand); } .q app-icon { color: var(--brand); } .q strong { display: block; } .q small { color: var(--text-muted); font-size: 12.5px; }
    @media (max-width: 900px) { .cols { grid-template-columns: 1fr; } }
  `],
})
export class PlatformOverviewComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly o = signal<any>(null);
  readonly t = signal<any>(null);
  readonly running = signal(false);

  ngOnInit(): void { this.load(); }
  load(): void {
    this.api.get<any>('/platform/overview').subscribe((r: any) => this.o.set(r?.data ?? r));
    this.api.get<any>('/tuition/admin/stats').subscribe({ next: (r: any) => this.t.set(r?.data ?? r), error: () => this.t.set({}) });
  }
  runBilling(): void {
    this.running.set(true);
    this.api.post<any>('/platform/billing/run', {}).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.running.set(false); this.toast.success('Billing done', `${d.invoices} new invoice(s), ${d.trialsEnded} trial(s) ended, ${d.pastDue} late`); this.load(); },
      error: e => { this.running.set(false); this.toast.error('Billing failed', errMsg(e)); },
    });
  }
  money(v: number, c: string) { return fmtMoney(v, c); }
  label(s: string) { return PLAN_STATUS[s] || s; }
}
