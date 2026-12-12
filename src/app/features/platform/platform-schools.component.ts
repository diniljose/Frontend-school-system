import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PA_STYLES, PLAN_STATUS, asList, errMsg, fmtMoney } from './platform-ui';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD', 'PKR', 'BDT', 'LKR', 'NPR', 'SGD', 'MYR', 'AUD', 'CAD', 'NZD', 'ZAR', 'NGN', 'KES', 'EGP'];

/**
 * Schools: approve new ones (with plan, modules, trial and currency in one
 * step) and manage every school's plan, trial and invoices.
 */
@Component({
  selector: 'app-platform-schools',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="pg-head">
      <div><h1>Schools</h1><p>Approve sign-ups and decide what each school gets and pays.</p></div>
    </div>

    <div class="card panel">
      <div class="panel-h">
        <div class="seg">
          <button [class.on]="tab() === 'pending'" (click)="setTab('pending')"><app-icon name="clock" [size]="14" /> Waiting approval @if (pendingCount()) { <em>{{ pendingCount() }}</em> }</button>
          <button [class.on]="tab() === 'all'" (click)="setTab('all')"><app-icon name="school" [size]="14" /> All schools</button>
        </div>
        <div class="bar">
          @if (tab() === 'all') {
            <select class="form-select f" [ngModel]="planStatus()" (ngModelChange)="planStatus.set($event); load(1)" aria-label="Status">
              <option value="">Any plan status</option><option value="trial">Free trial</option><option value="trial_ended">Trial ended</option><option value="active">Active</option><option value="past_due">Payment late</option><option value="suspended">Suspended</option>
            </select>
          }
          <div class="search"><app-icon name="search" [size]="15" /><input [(ngModel)]="q" (keyup.enter)="load(1)" (ngModelChange)="soon()" placeholder="Name, code or email" aria-label="Search" /></div>
        </div>
      </div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>School</th><th>Admin</th><th>Plan</th><th>Modules</th><th>Status</th>@if (tab() === 'all') { <th class="n">Unpaid</th> }<th></th></tr></thead>
          <tbody>
            @for (s of rows(); track s._id) {
              <tr class="click" (click)="tab() === 'pending' ? startApprove(s) : open(s._id)">
                <td><strong>{{ s.name }}</strong><small>{{ s.code }} · {{ (s.status === 'pending_approval' ? s.createdAt : s.approvedAt || s.createdAt) | date:'d MMM y' }}</small></td>
                <td>{{ s.admin?.name || '—' }}<small>{{ s.admin?.email || s.email }}</small></td>
                <td>{{ s.planName }}<small>{{ s.plan?.billingCycle || '' }}</small></td>
                <td><span class="tag">{{ s.modules.length }} / {{ moduleCount() }}</span></td>
                <td>
                  <span class="tag" [class]="'tag ' + (s.status === 'active' ? s.planStatus : s.status)">{{ label(s.status === 'active' ? s.planStatus : s.status) }}</span>
                  @if (s.trialDaysLeft !== null && s.planStatus === 'trial') { <small>{{ s.trialDaysLeft }} days left</small> }
                </td>
                @if (tab() === 'all') { <td class="n">{{ s.due ? money(s.due) : '—' }}</td> }
                <td class="n" (click)="$event.stopPropagation()">
                  @if (tab() === 'pending') {
                    <button class="btn btn-primary btn-sm" (click)="startApprove(s)"><app-icon name="check" [size]="14" /> Review & approve</button>
                    <button class="btn btn-ghost btn-sm danger" (click)="startReject(s)">Reject</button>
                  } @else { <button class="btn btn-ghost btn-sm" (click)="open(s._id)">Manage</button> }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7"><div class="empty"><app-icon [name]="tab() === 'pending' ? 'check-circle' : 'school'" [size]="28" /><strong>{{ tab() === 'pending' ? 'No schools waiting' : 'No schools found' }}</strong><span>{{ tab() === 'pending' ? 'New sign-ups from the home page will appear here.' : 'Try another search.' }}</span></div></td></tr>
            }
          </tbody>
        </table>
      </div>
      @if (pages() > 1) { <div class="pager"><button class="btn btn-secondary btn-sm" [disabled]="page() === 1" (click)="load(page() - 1)">Previous</button><span>{{ page() }} / {{ pages() }}</span><button class="btn btn-secondary btn-sm" [disabled]="page() === pages()" (click)="load(page() + 1)">Next</button></div> }
    </div>

    <!-- ═════ approve ═════ -->
    @if (approving(); as S) {
      <div class="modal-backdrop" (click)="approving.set(null)">
        <div class="modal-content mdl" role="dialog" (click)="$event.stopPropagation()">
          <header><div><h2>Approve {{ S.name }}</h2><small>{{ S.admin?.name }} · {{ S.admin?.email }} · asked for <b>{{ S.planName }}</b> ({{ S.plan?.billingCycle }})</small></div><button class="close-btn" (click)="approving.set(null)" aria-label="Close"><app-icon name="x" [size]="18" /></button></header>
          <div class="mdl-body">
            <ng-container *ngTemplateOutlet="planEditor" />
            <div class="g2">
              <label class="fld"><span>Currency for this school <em>(can't change once fees exist)</em></span>
                <select class="form-select" [(ngModel)]="ed.currency">@for (c of currencies; track c) { <option [value]="c">{{ c }}</option> }</select>
              </label>
            </div>
          </div>
          <footer>
            <button class="btn btn-ghost danger" (click)="startReject(S)">Reject instead</button>
            <span style="flex:1"></span>
            <button class="btn btn-ghost" (click)="approving.set(null)">Cancel</button>
            <button class="btn btn-primary" (click)="approve()" [disabled]="busy()"><app-icon name="check" [size]="15" /> {{ busy() ? 'Approving…' : 'Approve & start ' + (ed.trialDays > 0 ? ed.trialDays + '-day trial' : 'billing') }}</button>
          </footer>
        </div>
      </div>
    }

    <!-- ═════ reject ═════ -->
    @if (rejecting(); as S) {
      <div class="modal-backdrop" (click)="rejecting.set(null)">
        <div class="modal-content mdl" style="max-width:480px !important" (click)="$event.stopPropagation()">
          <header><h2>Reject {{ S.name }}?</h2><button class="close-btn" (click)="rejecting.set(null)" aria-label="Close"><app-icon name="x" [size]="18" /></button></header>
          <div class="mdl-body"><label class="fld"><span>Reason (shown to the school)</span><textarea class="form-input" rows="3" [(ngModel)]="reason" maxlength="500"></textarea></label></div>
          <footer><button class="btn btn-ghost" (click)="rejecting.set(null)">Cancel</button><button class="btn btn-danger" (click)="reject()" [disabled]="!reason.trim() || busy()">Reject</button></footer>
        </div>
      </div>
    }

    <!-- ═════ manage one school ═════ -->
    @if (detail(); as D) {
      <div class="modal-backdrop" (click)="detail.set(null)">
        <div class="modal-content mdl wide" role="dialog" (click)="$event.stopPropagation()">
          <header>
            <div><h2>{{ D.school.name }}</h2><small>{{ D.school.code }} · {{ D.school.email }} · {{ D.school.settings?.currency }} · {{ D.plan.students }} students</small></div>
            <div class="bar">
              <span class="tag" [class]="'tag ' + (D.school.status === 'active' ? D.plan.status : D.school.status)">{{ label(D.school.status === 'active' ? D.plan.status : D.school.status) }}</span>
              <button class="close-btn" (click)="detail.set(null)" aria-label="Close"><app-icon name="x" [size]="18" /></button>
            </div>
          </header>
          <div class="mdl-body">
            @if (D.plan.legacy) { <p class="note"><app-icon name="info" [size]="14" /> This school was created before plans existed, so it has every module. Save a plan below to manage it.</p> }
            @if (D.plan.status === 'trial_ended') {
              <p class="note warn"><app-icon name="clock" [size]="14" /> The free trial ended on {{ D.plan.trialEndsAt | date:'d MMM y' }}. The school can still sign in and see its data, but extra features are paused. Give more days, or pick a plan and set the status to "Active (paying)" — the first bill is made then.</p>
            }
            @if (D.plan.status === 'trial' || D.plan.status === 'trial_ended') {
              <div class="trial"><app-icon name="sparkles" [size]="16" /> @if (D.plan.status === 'trial') { Free trial · {{ D.plan.trialDaysLeft }} days left (ends {{ D.plan.trialEndsAt | date:'d MMM y' }}) } @else { Give more free days }
                <span style="flex:1"></span>
                @for (n of [7, 14, 30]; track n) { <button class="btn btn-ghost btn-sm" (click)="extend(n)">+{{ n }} days</button> }
              </div>
            }
            <ng-container *ngTemplateOutlet="planEditor" />
            <div class="g2">
              <label class="fld"><span>Plan status</span>
                <select class="form-select" [(ngModel)]="ed.status">
                  <option value="trial">Free trial</option>@if (ed.status === 'trial_ended') { <option value="trial_ended">Trial ended (waiting)</option> }<option value="active">Active (paying)</option><option value="past_due">Payment late</option><option value="suspended">Suspended (plan)</option><option value="cancelled">Cancelled</option>
                </select>
              </label>
              <label class="fld"><span>Private notes</span><input class="form-input" [(ngModel)]="ed.notes" maxlength="1000" placeholder="e.g. agreed special price for 2 years" /></label>
            </div>

            <h3 class="sub">Invoices</h3>
            <table class="tbl small">
              @for (i of D.invoices; track i._id) {
                <tr>
                  <td><strong>{{ i.number }}</strong><small>{{ i.periodStart | date:'d MMM y' }} – {{ i.periodEnd | date:'d MMM y' }}</small></td>
                  <td class="n">{{ money(i.total, i.currency) }}</td>
                  <td><span class="tag" [class]="'tag ' + invStatus(i)">{{ invLabel(i) }}</span><small>due {{ i.dueDate | date:'d MMM' }}</small></td>
                  <td class="n">
                    @if (i.status === 'due') { <button class="btn btn-secondary btn-sm" (click)="pay(i)">Mark paid</button> }
                  </td>
                </tr>
              } @empty { <tr><td class="muted">No invoices yet{{ D.plan.status === 'trial' ? ' — the first one is made when the trial ends' : '' }}.</td></tr> }
            </table>
          </div>
          <footer>
            @if (D.school.status === 'active') { <button class="btn btn-ghost danger" (click)="suspend()"><app-icon name="pause" [size]="14" /> Suspend school</button> }
            @if (D.school.status === 'suspended') { <button class="btn btn-secondary" (click)="reactivate()"><app-icon name="play" [size]="14" /> Reactivate</button> }
            <button class="btn btn-ghost" (click)="billNow()" [disabled]="D.plan.status === 'trial' || D.plan.legacy" title="Make an invoice for the current period"><app-icon name="receipt" [size]="14" /> Bill now</button>
            <span style="flex:1"></span>
            <button class="btn btn-ghost" (click)="detail.set(null)">Close</button>
            <button class="btn btn-primary" (click)="savePlan()" [disabled]="busy()"><app-icon name="save" [size]="15" /> Save plan</button>
          </footer>
        </div>
      </div>
    }

    <!-- the plan editor used in both modals -->
    <ng-template #planEditor>
      <div class="g3">
        <label class="fld"><span>Plan</span>
          <select class="form-select" [(ngModel)]="ed.planKey" (ngModelChange)="pickPlan($event)">
            @for (p of plans(); track p.key) { <option [value]="p.key">{{ p.name }}{{ p.isActive ? '' : ' (hidden)' }}</option> }
            <option value="">Custom (pick modules)</option>
          </select>
        </label>
        <label class="fld"><span>Billing</span><select class="form-select" [(ngModel)]="ed.billingCycle" (ngModelChange)="requote()"><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
        <label class="fld"><span>Free trial days</span><input class="form-input" type="number" min="0" max="365" [(ngModel)]="ed.trialDays" /></label>
      </div>
      <div class="fld"><span>Modules</span>
        <div class="modchips">
          @for (m of modules(); track m.key) {
            <label class="mc" [class.on]="m.core || ed.modules.has(m.key)">
              <input type="checkbox" [checked]="m.core || ed.modules.has(m.key)" [disabled]="m.core" (change)="toggleModule(m.key)" />
              {{ m.name }}<small>{{ money(m.price) }}{{ m.priceType === 'per_student' ? '/st' : '' }}</small>
            </label>
          }
        </div>
      </div>
      <div class="g2">
        <label class="fld"><span>Special price per {{ ed.billingCycle === 'yearly' ? 'year' : 'month' }} <em>(empty = normal price)</em></span><input class="form-input" type="number" min="0" [(ngModel)]="ed.priceOverride" placeholder="—" /></label>
        <label class="fld"><span>Discount %</span><input class="form-input" type="number" min="0" max="100" [(ngModel)]="ed.discountPercent" /></label>
      </div>
      @if (quote(); as Q) {
        <div class="quote">
          <ul>@for (l of Q.lines; track l.label) { <li><span>{{ l.label }}</span><b>{{ money(l.amount) }}</b></li> }</ul>
          <div class="tot"><span>Price per {{ ed.billingCycle === 'yearly' ? 'year' : 'month' }} (before tax)</span><span>{{ money(final()) }}</span></div>
        </div>
      }
    </ng-template>
  `,
  styles: [PA_STYLES, `
    .f { width: auto; height: 38px; font-size: 13px; }
    .wide { max-width: 860px !important; }
    .note.warn { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--text-primary); align-items: flex-start; }
    .note { display: flex; gap: 6px; align-items: center; padding: 10px 12px; border-radius: 12px; background: var(--bg-muted); color: var(--text-secondary); font-size: 13px; margin: 0 0 12px; }
    .trial { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 10px 12px; border-radius: 12px; background: var(--brand-softer); color: var(--brand); font-weight: 700; font-size: 13.5px; margin-bottom: 14px; }
    .sub { font-size: 14px; margin: 18px 0 8px; }
    .tbl.small td { padding: 8px 10px; }
  `],
})
export class PlatformSchoolsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly currencies = CURRENCIES;

  readonly tab = signal<'pending' | 'all'>('all');
  readonly planStatus = signal('');
  readonly rows = signal<any[]>([]);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly pendingCount = signal(0);
  readonly plans = signal<any[]>([]);
  readonly modules = signal<any[]>([]);
  readonly moduleCount = computed(() => this.modules().length || 11);
  readonly currency = signal('USD');
  readonly approving = signal<any>(null);
  readonly rejecting = signal<any>(null);
  readonly detail = signal<any>(null);
  readonly quote = signal<any>(null);
  readonly busy = signal(false);
  q = '';
  reason = '';
  private timer: any;
  ed: any = this.blank();


  ngOnInit(): void {
    const p = this.route.snapshot.queryParamMap;
    if (p.get('tab') === 'pending') this.tab.set('pending');
    if (p.get('planStatus')) this.planStatus.set(p.get('planStatus')!);
    this.api.get<any>('/platform/plans').subscribe((r: any) => this.plans.set(asList(r)));
    this.api.get<any>('/platform/modules').subscribe((r: any) => this.modules.set(asList(r).filter((m: any) => m.isActive || m.core)));
    this.api.get<any>('/platform/settings').subscribe((r: any) => this.currency.set((r?.data ?? r).currency));
    this.load(1);
    if (p.get('open')) this.open(p.get('open')!);
  }

  private blank() { return { planKey: '', modules: new Set<string>(), billingCycle: 'monthly', trialDays: 14, priceOverride: null as any, discountPercent: 0, status: 'trial', notes: '', currency: 'INR' }; }

  setTab(t: 'pending' | 'all'): void { this.tab.set(t); this.router.navigate([], { queryParams: { tab: t === 'pending' ? 'pending' : null, open: null }, queryParamsHandling: 'merge', replaceUrl: true }); this.load(1); }
  soon(): void { clearTimeout(this.timer); this.timer = setTimeout(() => this.load(1), 350); }

  load(page: number): void {
    const q: any = { page, limit: 25 };
    if (this.tab() === 'pending') q.status = 'pending_approval';
    else { if (this.planStatus()) q.planStatus = this.planStatus(); }
    if (this.q.trim()) q.search = this.q.trim();
    this.api.get<any>('/platform/schools', q).subscribe((r: any) => {
      const d = r?.data ?? r;
      this.rows.set(this.tab() === 'all' ? d.data.filter((s: any) => s.status !== 'pending_approval') : d.data);
      this.page.set(page); this.pages.set(d.totalPages || 1);
    });
    this.api.get<any>('/platform/schools', { status: 'pending_approval', limit: 1 }).subscribe((r: any) => this.pendingCount.set((r?.data ?? r).total));
  }

  // ── plan editor ──
  private fill(plan: any, school: any): void {
    this.ed = {
      planKey: plan?.planKey || '', modules: new Set<string>(plan?.modules || []), billingCycle: plan?.billingCycle || 'monthly',
      trialDays: plan?.trialDays ?? 30, priceOverride: plan?.priceOverride ?? null, discountPercent: plan?.discountPercent || 0,
      status: plan?.status && plan.status !== 'pending' ? plan.status : 'trial', notes: plan?.notes || '', currency: school?.settings?.currency || 'INR',
    };
    this.requote();
  }

  pickPlan(key: string): void {
    const p = this.plans().find(x => x.key === key);
    if (p) this.ed.modules = new Set(p.modules);
    this.requote();
  }

  toggleModule(k: string): void {
    const s = new Set<string>(this.ed.modules); s.has(k) ? s.delete(k) : s.add(k); this.ed.modules = s;
    const p = this.plans().find(x => x.key === this.ed.planKey);
    if (p && !(p.modules.length === s.size && p.modules.every((m: string) => s.has(m)))) this.ed.planKey = '';
    this.requote();
  }

  requote(): void {
    this.api.post<any>('/public/platform/quote', { planKey: this.ed.planKey || null, modules: [...this.ed.modules], billingCycle: this.ed.billingCycle, students: this.detail()?.plan?.students || 0 })
      .subscribe({ next: (r: any) => this.quote.set(r?.data ?? r), error: () => this.quote.set(null) });
  }

  final(): number {
    const base = this.ed.priceOverride !== null && this.ed.priceOverride !== '' ? Number(this.ed.priceOverride) : (this.quote()?.subtotal || 0);
    return Math.round(base * (1 - (Number(this.ed.discountPercent) || 0) / 100) * 100) / 100;
  }

  private planBody(): any {
    return {
      planKey: this.ed.planKey || null, modules: [...this.ed.modules], billingCycle: this.ed.billingCycle,
      trialDays: Number(this.ed.trialDays) || 0, discountPercent: Number(this.ed.discountPercent) || 0,
      priceOverride: this.ed.priceOverride === '' || this.ed.priceOverride === null ? null : Number(this.ed.priceOverride), notes: this.ed.notes,
    };
  }

  // ── approve / reject ──
  startApprove(s: any): void {
    this.fill(s.plan, s);
    this.ed.trialDays = s.plan?.trialDays ?? 30;
    this.approving.set(s);
  }

  approve(): void {
    const s = this.approving(); this.busy.set(true);
    this.api.post<any>(`/platform/schools/${s._id}/approve`, { ...this.planBody(), currency: this.ed.currency }).subscribe({
      next: () => { this.busy.set(false); this.approving.set(null); this.toast.success(`${s.name} approved`, this.ed.trialDays > 0 ? `Their ${this.ed.trialDays}-day trial has started.` : 'Billing has started.'); this.load(1); },
      error: e => { this.busy.set(false); this.toast.error('Could not approve', errMsg(e)); },
    });
  }

  startReject(s: any): void { this.reason = ''; this.approving.set(null); this.rejecting.set(s); }
  reject(): void {
    const s = this.rejecting(); this.busy.set(true);
    this.api.post<any>(`/platform/schools/${s._id}/reject`, { reason: this.reason.trim() }).subscribe({
      next: () => { this.busy.set(false); this.rejecting.set(null); this.toast.success('Rejected'); this.load(1); },
      error: e => { this.busy.set(false); this.toast.error('Could not reject', errMsg(e)); },
    });
  }

  // ── manage ──
  open(id: string): void {
    this.api.get<any>(`/platform/schools/${id}`).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.detail.set(d); this.fill(d.plan.legacy ? { modules: d.plan.modules, status: 'active' } : d.plan, d.school); if (d.plan.legacy) this.ed.planKey = ''; },
      error: e => this.toast.error('Could not open', errMsg(e)),
    });
  }

  savePlan(): void {
    const d = this.detail(); this.busy.set(true);
    const body = { ...this.planBody(), status: this.ed.status };
    if (d.plan.status === 'trial' && Number(this.ed.trialDays) === d.plan.trialDays) delete (body as any).trialDays;
    this.api.patch<any>(`/platform/schools/${d.school._id}/plan`, body).subscribe({
      next: () => { this.busy.set(false); this.toast.success('Plan saved', 'The school sees the change straight away.'); this.open(d.school._id); this.load(this.page()); },
      error: e => { this.busy.set(false); this.toast.error('Could not save', errMsg(e)); },
    });
  }

  extend(n: number): void {
    const d = this.detail();
    this.api.patch<any>(`/platform/schools/${d.school._id}/plan`, { extendTrialDays: n }).subscribe({
      next: () => { this.toast.success(`Trial extended by ${n} days`); this.open(d.school._id); this.load(this.page()); },
      error: e => this.toast.error('Could not extend', errMsg(e)),
    });
  }

  billNow(): void {
    const d = this.detail();
    this.api.post<any>(`/platform/schools/${d.school._id}/bill`, {}).subscribe({
      next: (r: any) => { this.toast.success('Invoice created', (r?.data ?? r).number); this.open(d.school._id); },
      error: e => this.toast.error('Could not bill', errMsg(e)),
    });
  }

  pay(i: any): void {
    const ref = prompt(`Mark ${i.number} (${this.money(i.total, i.currency)}) as paid.\nPayment reference (optional):`, '');
    if (ref === null) return;
    this.api.post<any>(`/platform/invoices/${i._id}/paid`, { paymentMethod: 'bank', reference: ref }).subscribe({
      next: () => { this.toast.success('Marked paid'); this.open(this.detail().school._id); this.load(this.page()); },
      error: e => this.toast.error('Could not update', errMsg(e)),
    });
  }

  suspend(): void {
    const d = this.detail();
    const why = prompt(`Suspend ${d.school.name}? Nobody from this school can sign in until you reactivate it.\nReason:`, 'Payment overdue');
    if (why === null) return;
    this.api.post<any>(`/platform/schools/${d.school._id}/suspend`, { reason: why }).subscribe({
      next: () => { this.toast.success('School suspended'); this.open(d.school._id); this.load(this.page()); },
      error: e => this.toast.error('Could not suspend', errMsg(e)),
    });
  }

  reactivate(): void {
    const d = this.detail();
    this.api.post<any>(`/platform/schools/${d.school._id}/reactivate`, {}).subscribe({
      next: () => { this.toast.success('School reactivated'); this.open(d.school._id); this.load(this.page()); },
      error: e => this.toast.error('Could not reactivate', errMsg(e)),
    });
  }

  invStatus(i: any): string { return i.status === 'due' && new Date(i.dueDate) < new Date() ? 'overdue' : i.status; }
  invLabel(i: any): string { return { due: 'Due', overdue: 'Late', paid: 'Paid', void: 'Cancelled' }[this.invStatus(i)] || i.status; }
  money(v: number, c?: string) { return fmtMoney(v, c || this.quote()?.currency || this.currency()); }
  label(s: string) { return PLAN_STATUS[s] || s; }
}
