import { Component, EventEmitter, Input, OnChanges, OnInit, Output, effect, inject, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FeeActivity, FeeActivityService } from '../../core/services/fee-activity.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';

const KINDS: Record<string, { label: string; icon: string; tone: string }> = {
  payment: { label: 'Payment', icon: 'wallet', tone: 'ok' },
  discount: { label: 'Discount', icon: 'tag', tone: 'brand' },
  fine: { label: 'Fine', icon: 'plus-circle', tone: 'warn' },
  waive: { label: 'Waived', icon: 'shield', tone: 'brand' },
  adj_create: { label: 'Special fee', icon: 'tag', tone: 'brand' },
  adj_update: { label: 'Special fee', icon: 'edit', tone: 'brand' },
  adj_stop: { label: 'Special fee', icon: 'pause', tone: 'muted' },
  plan_create: { label: 'Fee plan', icon: 'layers', tone: 'brand' },
  plan_update: { label: 'Fee plan', icon: 'layers', tone: 'brand' },
  plan_active: { label: 'Fee plan', icon: 'pause', tone: 'muted' },
  copy_year: { label: 'Fee plan', icon: 'copy', tone: 'brand' },
  undo: { label: 'Undo', icon: 'refresh', tone: 'danger' },
};

const FILTERS = [
  { key: '', label: 'Everything' },
  { key: 'payment', label: 'Payments' },
  { key: 'discount', label: 'Discounts' },
  { key: 'fine', label: 'Fines' },
  { key: 'waive', label: 'Waived bills' },
  { key: 'adj_create,adj_update,adj_stop', label: 'Special fees' },
  { key: 'plan_create,plan_update,plan_active,copy_year', label: 'Fee plans' },
  { key: 'undo', label: 'Undone' },
];

/**
 * "Recent activity": who did what, for which student and class, when — newest first,
 * each with a one-click Undo. Used on the Fees overview, the History tab and a student's fee account.
 */
@Component({
  selector: 'app-fee-activity-list',
  standalone: true,
  imports: [CommonModule, FormsModule, HasPermissionDirective, IconComponent, SchoolCurrencyPipe],
  template: `
    @if (showFilters) {
      <div class="fal-filters">
        @for (f of filters; track f.key) {
          <button class="chip" [class.active]="type() === f.key" (click)="setType(f.key)">{{ f.label }}</button>
        }
      </div>
    }
    @if (loading() && !items().length) {
      <div class="fal-empty"><div class="loader-sm"></div></div>
    } @else {
      <ul class="fal">
        @for (a of items(); track a._id) {
          <li [class.undone]="a.undoneAt">
            <span class="ic" [class]="'ic t-' + kind(a).tone"><app-icon [name]="kind(a).icon" [size]="16" /></span>
            <div class="main">
              <div class="l1">
                <strong>{{ a.title }}</strong>
                @if (a.amount) { <span class="amt">{{ a.amount | schoolCurrency }}</span> }
              </div>
              <div class="l2">
                @if (!studentId && a.studentName) {
                  @if (a.student) { <button class="who" (click)="openStudent.emit(a.student)">{{ a.studentName }}</button> }
                  @else { <span class="who-txt">{{ a.studentName }}</span> }
                }
                @if (!studentId && a.className) { <span>{{ a.className }}</span> }
                @if (a.detail) { <span>{{ cap(a.detail) }}</span> }
              </div>
              <div class="l3">
                <span [title]="a.createdAt | date:'medium'">{{ ago(a.createdAt) }}</span>
                @if (a.byName) { <span>by {{ a.byName }}</span> }
                @if (a.undoneAt) { <span class="und">Undone {{ ago(a.undoneAt) }}{{ a.undoneByName ? ' by ' + a.undoneByName : '' }}</span> }
              </div>
            </div>
            @if (a.canUndo) {
              @if (confirming() === a._id) {
                <span class="confirm">
                  <button class="btn btn-danger btn-sm" (click)="undo(a)" [disabled]="busy()">Yes, undo</button>
                  <button class="btn btn-ghost btn-sm" (click)="confirming.set(null)">Keep</button>
                </span>
              } @else {
                <button *appHasPermission="'fee:update'" class="undo-btn" (click)="confirming.set(a._id)" title="Reverse this">
                  <app-icon name="refresh" [size]="14" /> Undo
                </button>
              }
            }
          </li>
        } @empty {
          <li class="fal-empty"><app-icon name="clock" [size]="24" /><span>{{ emptyText }}</span></li>
        }
      </ul>
      @if (showPager && totalPages() > 1) {
        <div class="fal-pager">
          <button class="btn btn-secondary btn-sm" [disabled]="page() === 1" (click)="go(page() - 1)">Newer</button>
          <span>Page {{ page() }} of {{ totalPages() }}</span>
          <button class="btn btn-secondary btn-sm" [disabled]="page() === totalPages()" (click)="go(page() + 1)">Older</button>
        </div>
      }
    }
  `,
  styles: [`
    :host { display: block; }
    .fal-filters { display: flex; gap: 6px; flex-wrap: wrap; padding: 0 16px 12px; }
    .fal { list-style: none; margin: 0; padding: 0; }
    .fal li { display: flex; gap: 12px; align-items: flex-start; padding: 11px 16px; border-top: 1px solid var(--border-light); }
    .fal li.undone .main { opacity: .55; } .fal li.undone strong { text-decoration: line-through; }
    .ic { width: 34px; height: 34px; border-radius: 11px; display: grid; place-items: center; flex-shrink: 0; }
    .t-ok { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .t-brand { background: var(--brand-soft); color: var(--brand); }
    .t-warn { background: color-mix(in srgb, var(--warning-base) 16%, transparent); color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); }
    .t-danger { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); }
    .t-muted { background: var(--bg-muted); color: var(--text-muted); }
    .main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .l1 { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
    .l1 strong { font-size: 13.5px; } .amt { font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .l2, .l3 { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 12.5px; color: var(--text-secondary); }
    .l3 { font-size: 11.5px; color: var(--text-muted); }
    .who { border: 0; background: none; padding: 0; color: var(--brand); font-weight: 700; cursor: pointer; font-size: inherit; }
    .who:hover { text-decoration: underline; } .who-txt { font-weight: 700; }
    .und { color: var(--danger-base); font-weight: 600; }
    .undo-btn { align-self: center; display: inline-flex; align-items: center; gap: 5px; padding: 6px 11px; border-radius: 999px; cursor: pointer;
      border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-secondary); font-weight: 700; font-size: 12px; white-space: nowrap; }
    .undo-btn:hover { border-color: var(--danger-base); color: var(--danger-base); background: color-mix(in srgb, var(--danger-base) 6%, transparent); }
    .confirm { align-self: center; display: inline-flex; gap: 4px; }
    .fal-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 28px 16px !important; color: var(--text-muted); font-size: 13px; border-top: 0 !important; }
    .fal-pager { display: flex; justify-content: center; align-items: center; gap: 12px; padding: 12px; font-size: 13px; border-top: 1px solid var(--border-light); }
    @media (max-width: 560px) { .fal li { flex-wrap: wrap; } .undo-btn, .confirm { margin-left: 46px; } }
  `],
})
export class FeeActivityListComponent implements OnInit, OnChanges {
  private activity = inject(FeeActivityService);

  @Input() studentId?: string | null;
  @Input() limit = 20;
  @Input() showFilters = false;
  @Input() showPager = false;
  @Input() emptyText = 'Nothing yet. Payments, discounts and changes will show up here.';
  @Output() openStudent = new EventEmitter<string>();
  /** Fired after an undo so the parent can refresh its numbers. */
  @Output() undone = new EventEmitter<void>();

  readonly filters = FILTERS;
  readonly items = signal<FeeActivity[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly confirming = signal<string | null>(null);
  readonly type = signal('');
  readonly page = signal(1);
  readonly totalPages = signal(1);
  private ready = false;

  constructor() {
    // refresh when anything is done or undone anywhere in the app
    effect(() => { this.activity.changes(); if (this.ready) untracked(() => this.load()); });
  }

  ngOnInit(): void { this.ready = true; this.load(); }
  ngOnChanges(): void { if (this.ready) { this.page.set(1); this.load(); } }

  load(): void {
    this.loading.set(true);
    this.activity.list({ studentId: this.studentId || undefined, type: this.type() || undefined, page: this.page(), limit: this.limit }).subscribe({
      next: r => { this.items.set(r.data); this.totalPages.set(r.totalPages); this.loading.set(false); },
      error: () => { this.items.set([]); this.loading.set(false); },
    });
  }

  setType(t: string): void { this.type.set(t); this.page.set(1); this.load(); }
  go(p: number): void { this.page.set(p); this.load(); }

  undo(a: FeeActivity): void {
    this.busy.set(true);
    this.activity.undo(a._id, () => { this.busy.set(false); this.confirming.set(null); this.undone.emit(); });
    setTimeout(() => this.busy.set(false), 4000);
  }

  cap(t: string): string { return t ? t.replace(/^upi\b/i, 'UPI').replace(/^\w/, c => c.toUpperCase()) : t; }

  kind(a: FeeActivity) { return KINDS[a.type] || { label: a.type, icon: 'clock', tone: 'muted' }; }

  ago(d: string): string {
    const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    if (s < 86400 * 7) return `${Math.round(s / 86400)} day${Math.round(s / 86400) === 1 ? '' : 's'} ago`;
    return new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
