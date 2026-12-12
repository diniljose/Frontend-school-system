import { FeeActivityService } from '../../core/services/fee-activity.service';
import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { CurrencyService } from '../../core/services/currency.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { FeeAdjustment, FeeAdjustmentFormComponent } from './fee-adjustment-form.component';

/** Fees → Discounts & waivers: every student's special fee in one place. */
@Component({
  selector: 'app-fee-adjustments',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HasPermissionDirective, IconComponent, FeeAdjustmentFormComponent],
  template: `
    <div class="page-header" [class.embedded-bar]="embedded">
      @if (!embedded) {
      <div>
        <h1>Discounts & waivers</h1>
        <p>Special fees for some students. Applied to their bills automatically.</p>
      </div>
      } @else {
        <p class="embedded-hint">Sibling discounts, staff-child waivers, scholarships, hostel charges… set once, added to every bill automatically.</p>
      }
      <div class="header-actions">
        @if (!embedded) { <a routerLink="/fees" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Fees</a> }
        <button *appHasPermission="'fee:update'" class="btn btn-primary" (click)="openNew_()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add</button>
      </div>
    </div>

    <div class="kpis">
      <button class="kpi" [class.on]="kind === ''" (click)="setKind('')"><strong>{{ total() }}</strong><span>All {{ status === 'active' ? 'active' : '' }}</span></button>
      <button class="kpi k-discount" [class.on]="kind === 'discount'" (click)="setKind('discount')"><app-icon name="tag" [size]="16" /><span>Discounts</span></button>
      <button class="kpi k-waiver" [class.on]="kind === 'waiver'" (click)="setKind('waiver')"><app-icon name="shield" [size]="16" /><span>Waivers</span></button>
      <button class="kpi k-extra" [class.on]="kind === 'extra'" (click)="setKind('extra')"><app-icon name="plus-circle" [size]="16" /><span>Extra charges</span></button>
    </div>

    <div class="card filters">
      <div class="search"><app-icon name="search" [size]="16" />
        <input class="form-input" [(ngModel)]="search" (ngModelChange)="search$.next($event)" placeholder="Search student or reason" aria-label="Search" />
      </div>
      <select class="form-select" [(ngModel)]="classId" (ngModelChange)="reload()" aria-label="Class">
        <option value="">All classes</option>
        @for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
      </select>
      <select class="form-select" [(ngModel)]="yearId" (ngModelChange)="reload()" aria-label="Academic year">
        @for (y of years(); track y._id) { <option [value]="y._id">{{ y.name }}{{ y.isCurrent ? ' (current)' : '' }}</option> }
      </select>
      <select class="form-select" [(ngModel)]="status" (ngModelChange)="reload()" aria-label="Status">
        <option value="active">Active</option><option value="stopped">Stopped</option><option value="all">All</option>
      </select>
    </div>

    <div class="card list">
      @if (loading()) {
        <div class="empty"><div class="loader-sm"></div></div>
      } @else if (!rows().length) {
        <div class="empty">
          <app-icon name="tag" [size]="32" />
          <h3>{{ search || classId || kind ? 'Nothing matches' : 'No discounts or waivers yet' }}</h3>
          <p>Give a sibling discount, staff-child waiver, scholarship or an extra charge, for one student or a whole class.</p>
          <button *appHasPermission="'fee:update'" class="btn btn-primary" (click)="openNew_()"><app-icon name="plus" [size]="16" /> Add the first one</button>
        </div>
      } @else {
        <table class="st-table">
          <thead><tr><th>Student</th><th>Type</th><th>Amount</th><th>On fees</th><th>When</th><th></th></tr></thead>
          <tbody>
            @for (a of rows(); track a._id) {
              <tr [class.stopped]="!a.isActive">
                <td>
                  @if (embedded) { <button class="nm as-link" (click)="openStudent.emit(a.student?._id)">{{ name(a) }}</button> }
                  @else { <a class="nm" [routerLink]="['/students', a.student?._id]">{{ name(a) }}</a> }
                  <small>{{ a.student?.currentClass?.name }}{{ a.student?.currentSection ? ' · ' + a.student.currentSection : '' }}{{ a.student?.admissionNumber ? ' · ' + a.student.admissionNumber : '' }}</small>
                </td>
                <td><span class="tag" [class]="'tag t-' + a.kind">{{ kindLabel(a.kind) }}</span><small>{{ a.label }}</small></td>
                <td class="amt">{{ valueText(a) }}</td>
                <td>{{ a.feeHeads?.length ? a.feeHeads.join(', ') : 'All fees' }}</td>
                <td><small class="when">{{ whenText(a) }}</small></td>
                <td class="acts">
                  @if (a.isActive) {
                    <button *appHasPermission="'fee:update'" class="btn btn-ghost btn-sm" (click)="edit(a)" title="Edit"><app-icon name="edit" [size]="15" /></button>
                    <button *appHasPermission="'fee:update'" class="btn btn-ghost btn-sm" (click)="stop(a)" title="Stop"><app-icon name="pause" [size]="15" /> Stop</button>
                  } @else { <span class="muted">Stopped</span> }
                </td>
              </tr>
            }
          </tbody>
        </table>
        @if (pages() > 1) {
          <div class="pager">
            <button class="btn btn-secondary btn-sm" [disabled]="page() === 1" (click)="go(page() - 1)">Prev</button>
            <span>Page {{ page() }} of {{ pages() }}</span>
            <button class="btn btn-secondary btn-sm" [disabled]="page() === pages()" (click)="go(page() + 1)">Next</button>
          </div>
        }
      }
    </div>

    @if (formOpen()) {
      <app-fee-adjustment-form [editing]="editing()" [academicYearId]="yearId" [academicYears]="years()" [classes]="classes()"
        (closed)="formOpen.set(false)" (saved)="reload()" />
    }
  `,
  styles: [`
    .embedded-bar { align-items: center; margin-bottom: var(--space-4); }
    .embedded-hint { margin: 0; color: var(--text-muted); font-size: 13.5px; max-width: 560px; }
    .as-link { border: 0; background: none; padding: 0; cursor: pointer; font-size: inherit; text-align: left; }
    .as-link:hover { color: var(--brand); text-decoration: underline; }
    .kpis { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: var(--space-4); }
    .kpi { display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: var(--radius-lg); border: 1px solid var(--border-color);
      background: var(--bg-surface); color: var(--text-secondary); cursor: pointer; font-weight: 600; font-size: 13.5px; }
    .kpi strong { font-size: 18px; color: var(--text-primary); font-family: var(--font-heading); }
    .kpi.on { border-color: var(--brand); background: var(--brand-softer); color: var(--brand); box-shadow: 0 0 0 3px var(--brand-ring); }
    .filters { display: flex; gap: 10px; flex-wrap: wrap; padding: 12px; margin-bottom: var(--space-4); }
    .filters .search { flex: 1; min-width: 220px; display: flex; align-items: center; gap: 8px; padding-left: 10px; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-input); color: var(--text-muted); }
    .filters .search input { border: 0 !important; box-shadow: none !important; background: transparent; }
    .filters select { width: auto; min-width: 150px; }
    .list { padding: 0; overflow: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--text-muted); padding: 12px 14px; background: var(--bg-muted); }
    td { padding: 12px 14px; border-top: 1px solid var(--border-light); vertical-align: middle; }
    td small { display: block; color: var(--text-muted); font-size: 12px; margin-top: 2px; }
    .nm { font-weight: 700; color: var(--text-primary); text-decoration: none; }
    .amt { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .tag { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 700; }
    .t-discount { background: var(--brand-soft); color: var(--brand); }
    .t-waiver { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .t-extra { background: color-mix(in srgb, var(--warning-base) 16%, transparent); color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); }
    tr.stopped td { opacity: .55; }
    .acts { text-align: right; white-space: nowrap; }
    .muted { color: var(--text-muted); font-size: 12px; }
    .when { white-space: nowrap; }
    .empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 48px 20px; text-align: center; color: var(--text-muted); }
    .empty h3 { margin: 6px 0 0; color: var(--text-primary); } .empty p { margin: 0 0 8px; max-width: 420px; }
    .pager { display: flex; justify-content: center; align-items: center; gap: 12px; padding: 12px; font-size: 13px; }
    @media (max-width: 760px) { th:nth-child(4), td:nth-child(4), th:nth-child(5), td:nth-child(5) { display: none; } }
  `],
})
export class FeeAdjustmentsComponent implements OnInit {
  @Input() embedded = false;
  @Input() openNew = false;
  @Output() openStudent = new EventEmitter<string>();
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private activity = inject(FeeActivityService);
  private undoWatch = this.activity.watchUndo(() => this.load());
  private currency = inject(CurrencyService);

  readonly rows = signal<FeeAdjustment[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly loading = signal(true);
  readonly years = signal<any[]>([]);
  readonly classes = signal<any[]>([]);
  readonly formOpen = signal(false);
  readonly editing = signal<FeeAdjustment | null>(null);
  readonly search$ = new Subject<string>();

  search = '';
  classId = '';
  yearId = '';
  kind = '';
  status: 'active' | 'stopped' | 'all' = 'active';

  ngOnInit(): void {
    this.search$.pipe(debounceTime(300)).subscribe(() => this.reload());
    this.api.get<any>('/classes', { limit: 100 }).subscribe({ next: (r: any) => this.classes.set(this.arr(r)) });
    this.api.get<any>('/academic-years').subscribe({
      next: (r: any) => {
        const ys = this.arr(r);
        this.years.set(ys);
        this.yearId = (ys.find((y: any) => y.isCurrent) || ys[0])?._id || '';
        this.reload();
        if (this.openNew) { this.openNew = false; this.openNew_(); }
      },
      error: () => this.reload(),
    });
  }

  private arr(r: any): any[] { const d = r?.data?.data ?? r?.data ?? r; return Array.isArray(d) ? d : []; }

  reload(): void { this.page.set(1); this.load(); }
  go(p: number): void { this.page.set(p); this.load(); }
  setKind(k: string): void { this.kind = k; this.reload(); }

  load(): void {
    this.loading.set(true);
    const q: any = { page: this.page(), limit: 50, status: this.status };
    if (this.yearId) q.academicYear = this.yearId;
    if (this.classId) q.classId = this.classId;
    if (this.kind) q.kind = this.kind;
    if (this.search.trim()) q.search = this.search.trim();
    this.api.get<any>('/fee-adjustments', q).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.rows.set(Array.isArray(d?.data) ? d.data : Array.isArray(d) ? d : []);
        this.total.set(Number(d?.total) || this.rows().length);
        this.pages.set(Number(d?.totalPages) || 1);
        this.loading.set(false);
      },
      error: () => { this.rows.set([]); this.loading.set(false); },
    });
  }

  openNew_(): void { this.editing.set(null); this.formOpen.set(true); }
  edit(a: FeeAdjustment): void { this.editing.set(a); this.formOpen.set(true); }

  stop(a: FeeAdjustment): void {
    this.api.delete<any>(`/fee-adjustments/${a._id}`).subscribe({
      next: (res: any) => {
        const n = Number((res?.data ?? res)?.billsUpdated) || 0;
        this.activity.done(`Stopped “${a.label}” for ${this.name(a)}`, n ? `${n} unpaid bill(s) updated` : 'New bills will not include it', res?.data ?? res);
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Could not stop it'),
    });
  }

  name(a: any): string { const s = a.student || {}; return `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Student'; }
  kindLabel(k: string): string { return k === 'waiver' ? 'Waiver' : k === 'extra' ? 'Extra charge' : 'Discount'; }
  valueText(a: FeeAdjustment): string {
    if (a.kind === 'waiver') return 'Pays nothing';
    const v = a.valueType === 'percent' ? `${a.value}%` : this.currency.format(a.value);
    return a.kind === 'extra' ? `+ ${v}` : `− ${v}`;
  }
  whenText(a: FeeAdjustment): string {
    const f = (d: any) => new Date(d).toLocaleString(undefined, { month: 'short', year: 'numeric' });
    if (a.repeat === 'once') return a.usedOnFee ? `Used once (from ${f(a.startDate)})` : `Next bill from ${f(a.startDate)}`;
    return `${f(a.startDate)} – ${a.endDate ? f(a.endDate) : 'end of year'}`;
  }
}
