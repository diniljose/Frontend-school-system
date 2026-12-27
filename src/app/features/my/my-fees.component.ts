import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';
import { MyClassStore } from './my-class.store';
import { MyChildPickerComponent } from './my-child-picker.component';
import { MY_STYLES } from './my-shared';

/** Bills for one of the family's children (or the student's own), with what is still to pay. */
@Component({
  selector: 'app-my-fees',
  standalone: true,
  imports: [IconComponent, MyChildPickerComponent, DatePipe, SchoolCurrencyPipe],
  template: `
    <header class="mhead">
      <div><h1>Fees</h1>@if (store.data(); as d) { <p>{{ d.student.name }}@if (store.classLabel(d)) { · {{ store.classLabel(d) }} }</p> }</div>
      <app-my-child-picker />
    </header>

    @if (loading()) { <div class="sk"></div> }
    @else if (!bills().length) {
      <div class="card empty"><span class="ei"><app-icon name="credit-card" [size]="24" /></span><b>No bills yet</b>Bills from the school show here.</div>
    } @else {
      <div class="sum">
        <div class="card due" [class.zero]="!toPay()"><small>Still to pay</small><b>{{ toPay() | schoolCurrency }}</b>@if (late()) { <span class="lt">{{ late() }} {{ late() === 1 ? 'bill is' : 'bills are' }} past the due date</span> }</div>
        <div class="card"><small>Paid so far</small><b>{{ paid() | schoolCurrency }}</b></div>
      </div>
      <ul class="bills">
        @for (f of bills(); track f._id) {
          <li class="card">
            <span class="bt">
              <b>{{ f.periodLabel || 'Bill' }}</b>
              <small class="muted">Due {{ f.dueDate | date:'d MMM y' }}@if (f.feeComponents?.length) { · {{ names(f) }} }</small>
              @if (parts(f); as p) { <small class="parts">{{ p }}</small> }
            </span>
            <span class="amt"><b>{{ f.netAmount | schoolCurrency }}</b>@if (f.paidAmount > 0 && f.status !== 'paid') { <small class="muted">{{ f.paidAmount | schoolCurrency }} paid</small> }</span>
            <span class="pill" [attr.data-s]="state(f)">{{ stateLabel(f) }}</span>
          </li>
        }
      </ul>
      <p class="muted small">To pay, contact the school office. Ask them if something looks wrong.</p>
    }
  `,
  styles: [MY_STYLES + `
    .sum { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; } .sum .card { flex: 1 1 200px; }
    .sum small { display: block; color: var(--text-muted); font-size: 13px; } .sum b { display: block; font-size: 24px; margin-top: 2px; }
    .due b { color: var(--danger-base); } .due.zero b { color: var(--success-base); }
    .lt { display: block; margin-top: 4px; font-size: 13px; color: var(--danger-base); }
    .bills { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .bills li { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
    .bt { flex: 1 1 240px; min-width: 0; } .bt b { display: block; font-size: 15.5px; } .bt small { display: block; font-size: 13px; }
    .parts { color: var(--text-secondary); margin-top: 2px; }
    .amt { text-align: right; font-variant-numeric: tabular-nums; } .amt b { display: block; font-size: 16px; } .amt small { font-size: 12.5px; }
    .pill { padding: 4px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 700; background: var(--bg-secondary); color: var(--text-secondary); }
    .pill[data-s=paid] { background: color-mix(in srgb, var(--success-base) 14%, var(--bg-surface)); color: var(--success-base); }
    .pill[data-s=late] { background: color-mix(in srgb, var(--danger-base) 12%, var(--bg-surface)); color: var(--danger-base); }
    .pill[data-s=partial] { background: color-mix(in srgb, var(--warning-base) 14%, var(--bg-surface)); color: var(--warning-base); }
    .small { font-size: 13px; margin-top: 14px; }
  `],
})
export class MyFeesComponent implements OnInit {
  store = inject(MyClassStore);
  auth = inject(AuthService);
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  bills = signal<any[]>([]);
  loading = signal(true);
  private lastFor = '';

  toPay = computed(() => this.bills().filter(f => !['paid', 'waived', 'cancelled'].includes(f.status)).reduce((n, f) => n + this.owed(f), 0));
  paid = computed(() => this.bills().reduce((n, f) => n + (Number(f.paidAmount) || 0), 0));
  late = computed(() => this.bills().filter(f => this.state(f) === 'late').length);

  constructor() {
    effect(() => { const sid = this.store.data()?.student?._id; if (sid && sid !== this.lastFor) this.load(sid); });
  }
  ngOnInit(): void {
    const want = this.route.snapshot.queryParamMap.get('student');
    if (want && this.auth.userRole() === 'parent') this.store.pickChild(want); else this.store.load();
  }
  private load(sid: string) {
    this.lastFor = sid; this.loading.set(true);
    const req = this.auth.userRole() === 'student' ? this.api.get<any>('/fees/my-fees', { limit: 100 }) : this.api.get<any>('/fees', { studentId: sid, limit: 100 });
    req.subscribe({
      next: (res) => {
        const raw = res?.data ?? res; const rows: any[] = Array.isArray(raw) ? raw : (raw?.data ?? raw?.fees ?? []);
        rows.sort((a, b) => +new Date(b.dueDate) - +new Date(a.dueDate));
        this.bills.set(rows); this.loading.set(false);
      },
      error: () => { this.bills.set([]); this.loading.set(false); },
    });
  }
  owed(f: any) { const b = Number(f.balanceAmount); return Number.isFinite(b) ? Math.max(0, b) : Math.max(0, (Number(f.netAmount) || 0) - (Number(f.paidAmount) || 0)); }
  state(f: any): string {
    if (f.status === 'paid' || f.status === 'waived') return 'paid';
    const start = new Date(); start.setHours(0, 0, 0, 0);
    if (this.owed(f) > 0 && new Date(f.dueDate) < start) return 'late';
    return f.status === 'partial' ? 'partial' : 'due';
  }
  stateLabel(f: any) { return ({ paid: f.status === 'waived' ? 'Waived' : 'Paid', late: 'Past due', partial: 'Part paid', due: 'To pay' } as any)[this.state(f)]; }
  names(f: any) { return (f.feeComponents || []).map((c: any) => c.name).filter(Boolean).slice(0, 3).join(', '); }
  parts(f: any) {
    const out: string[] = [];
    if (f.lateFee?.amount > 0) out.push(`includes ${this.money(f.lateFee.amount)} late fee`);
    if (f.fine > 0 && !(f.lateFee?.amount > 0)) out.push(`includes ${this.money(f.fine)} fine`);
    const disc = (Number(f.discount) || 0) + (Number(f.adjustmentDiscount) || 0);
    if (disc > 0) out.push(`${this.money(disc)} discount`);
    return out.join(' · ');
  }
  private cur = new SchoolCurrencyPipe();
  private money(n: number) { return this.cur.transform(n); }
}
