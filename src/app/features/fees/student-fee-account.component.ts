import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { CurrencyService } from '../../core/services/currency.service';
import { AuthService } from '../../core/services/auth.service';
import { BrandedPrintService } from '../../core/services/branded-print.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';
import { BillChangeComponent, BillChangeMode } from './bill-change.component';
import { FeeAdjustment, FeeAdjustmentFormComponent } from './fee-adjustment-form.component';
import { FeeActivityListComponent } from './fee-activity-list.component';
import { FeeActivityService } from '../../core/services/fee-activity.service';

import { ConfirmService } from '../../core/services/confirm.service';
type Method = 'cash' | 'upi' | 'card' | 'online' | 'cheque';
const METHODS: { key: Method; label: string; icon: string }[] = [
  { key: 'cash', label: 'Cash', icon: 'wallet' },
  { key: 'upi', label: 'UPI / QR', icon: 'zap' },
  { key: 'card', label: 'Card', icon: 'credit-card' },
  { key: 'online', label: 'Bank / online', icon: 'globe' },
  { key: 'cheque', label: 'Cheque', icon: 'receipt' },
];
const UNSETTLED = ['pending', 'overdue', 'partial'];

/**
 * Everything about ONE student's fees in one place:
 * what's due → receive payment (one click) → receipt; bills; discounts / extras; history.
 * Used in Fees → Collect payment, from the bills list, and on the student profile.
 */
@Component({
  selector: 'app-student-fee-account',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HasPermissionDirective, IconComponent, SchoolCurrencyPipe, BillChangeComponent, FeeAdjustmentFormComponent, FeeActivityListComponent],
  template: `
    @if (loading() && !bills().length) {
      <div class="acc-loading" role="status"><div class="loader-sm"></div><span>Loading fees…</span></div>
    } @else {
    <div class="acc">
      <!-- LEFT: who + pay -->
      <section class="left">
        @if (showHeader) {
          <div class="who">
            <div class="avatar">{{ initials() }}</div>
            <div class="who-main">
              <strong>{{ studentName() }}</strong>
              <small>{{ studentLine() }}</small>
            </div>
            <a class="link" [routerLink]="['/students', studentId]" title="Open profile"><app-icon name="external-link" [size]="15" /></a>
          </div>
        }

        <div class="due-card" [class.clear]="due() <= 0">
          @if (due() > 0) {
            <span class="due-lbl">To pay now</span>
            <span class="due-val">{{ due() | schoolCurrency }}</span>
            <div class="due-sub">
              @if (overdue() > 0) { <span class="late"><app-icon name="alert" [size]="13" /> {{ overdue() | schoolCurrency }} late</span> }
              <span>{{ unpaid().length }} unpaid bill{{ unpaid().length === 1 ? '' : 's' }}</span>
              <span>Paid this year {{ paidTotal() | schoolCurrency:'symbol':'1.0-0' }}</span>
            </div>
          } @else {
            <app-icon name="check-circle" [size]="26" />
            <span class="due-val sm">All paid</span>
            <div class="due-sub"><span>Paid this year {{ paidTotal() | schoolCurrency:'symbol':'1.0-0' }}</span></div>
          }
        </div>

        @if (receipt(); as r) {
          <div class="done-card">
            <app-icon name="check-circle" [size]="22" />
            <div>
              <strong>Received {{ r.amount | schoolCurrency }}</strong>
              <small>Receipt {{ r.receiptNumber }} · {{ methodLabel(r.method) }}</small>
            </div>
            <div class="done-acts">
              <button class="btn btn-secondary btn-sm" (click)="printReceipt(r)"><app-icon name="printer" [size]="15" /> Print receipt</button>
              @if (r.activityId) {
                <button *appHasPermission="'fee:update'" class="btn btn-ghost btn-sm undo" (click)="undoReceipt(r)" title="Made a mistake? This removes the payment and the receipt.">
                  <app-icon name="refresh" [size]="14" /> Undo
                </button>
              }
              <button class="btn btn-ghost btn-sm" (click)="receipt.set(null)">Done</button>
            </div>
          </div>
        } @else if (due() > 0) {
          <div class="pay-card" *appHasPermission="'fee:update'">
            <label class="lbl">Receive payment</label>
            <div class="amount">
              <span>{{ cur.currencySymbol() }}</span>
              <input type="number" min="0" [max]="due()" [ngModel]="amount()" (ngModelChange)="amount.set(+$event)" aria-label="Amount received" />
            </div>
            <div class="chips">
              <button class="chip" [class.active]="amount() === due()" (click)="amount.set(due())">Full {{ due() | schoolCurrency:'symbol':'1.0-0' }}</button>
              @if (overdue() > 0 && overdue() < due()) {
                <button class="chip" [class.active]="amount() === overdue()" (click)="amount.set(overdue())">Late only {{ overdue() | schoolCurrency:'symbol':'1.0-0' }}</button>
              }
              @if (unpaid().length > 1) {
                <button class="chip" [class.active]="amount() === oldestBalance()" (click)="amount.set(oldestBalance())">Oldest bill {{ oldestBalance() | schoolCurrency:'symbol':'1.0-0' }}</button>
              }
            </div>
            <div class="methods">
              @for (m of methods; track m.key) {
                <button [class.on]="method() === m.key" (click)="method.set(m.key)"><app-icon [name]="m.icon" [size]="16" /> {{ m.label }}</button>
              }
            </div>
            @if (method() !== 'cash') {
              <input class="form-input" [(ngModel)]="reference" maxlength="100" [placeholder]="method() === 'cheque' ? 'Cheque number' : 'Transaction / reference no. (optional)'" />
            }
            @if (amount() > due()) { <small class="err">More than what is due</small> }
            <button class="btn btn-primary pay-btn" (click)="pay()" [disabled]="paying() || !(amount() > 0) || amount() > due()">
              @if (paying()) { <span class="spinner-sm"></span> Saving… } @else { <app-icon name="check" [size]="17" /> Receive {{ amount() | schoolCurrency }} }
            </button>
            <small class="hint">Pays the oldest bills first. One receipt is made.</small>
          </div>
        }

        <!-- Special fees -->
        <div class="box">
          <div class="box-head">
            <h4>Discounts & extras</h4>
            <button *appHasPermission="'fee:update'" class="mini-btn" (click)="openAdj(null)"><app-icon name="plus" [size]="14" /> Add</button>
          </div>
          @for (a of adjs(); track a._id) {
            <div class="adj">
              <span class="tag" [class]="'tag t-' + a.kind">{{ a.kind === 'waiver' ? 'Waiver' : a.kind === 'extra' ? 'Extra' : 'Discount' }}</span>
              <div class="adj-main"><strong>{{ a.label }}</strong><small>{{ adjValue(a) }} · {{ a.feeHeads?.length ? a.feeHeads.join(', ') : 'all fees' }} · {{ adjWhen(a) }}</small></div>
              <button *appHasPermission="'fee:update'" class="icon-btn" (click)="openAdj(a)" title="Edit" aria-label="Edit"><app-icon name="edit" [size]="15" /></button>
              <button *appHasPermission="'fee:update'" class="icon-btn" (click)="stopAdj(a)" title="Stop" aria-label="Stop"><app-icon name="pause" [size]="15" /></button>
            </div>
          } @empty {
            <p class="empty">Normal fees. Add a sibling discount, waiver, hostel charge, etc.</p>
          }
        </div>
      </section>

      <!-- RIGHT: bills + history -->
      <section class="right">
        <div class="seg">
          <button [class.active]="view() === 'bills'" (click)="view.set('bills')">Bills <em>{{ bills().length }}</em></button>
          <button [class.active]="view() === 'history'" (click)="view.set('history')">Payments <em>{{ history().length }}</em></button>
          <button [class.active]="view() === 'changes'" (click)="view.set('changes')">Changes</button>
        </div>

        @if (view() === 'bills') {
          <div class="bills">
            @for (b of sortedBills(); track b._id) {
              <div [class]="'bill s-' + visual(b) + (openBill() === b._id ? ' open' : '')">
                <button class="bill-row" (click)="openBill.set(openBill() === b._id ? null : b._id)">
                  <span class="dot"></span>
                  <span class="b-main"><strong>{{ b.periodLabel || 'Fee' }}</strong><small>Due {{ b.dueDate | date:'d MMM y' }}</small></span>
                  <span class="b-amt">
                    @if (isUnsettled(b)) { <strong>{{ bal(b) | schoolCurrency }}</strong><small>{{ b.paidAmount > 0 ? 'left of ' : 'of ' }}{{ net(b) | schoolCurrency:'symbol':'1.0-0' }}</small> }
                    @else { <strong class="muted">{{ net(b) | schoolCurrency }}</strong><small>{{ b.status === 'waived' ? 'Waived' : 'Paid' }}</small> }
                  </span>
                  <span class="badge-s">{{ statusLabel(b) }}</span>
                  <app-icon class="chev" name="chevron-down" [size]="16" />
                </button>
                @if (openBill() === b._id) {
                  <div class="bill-detail">
                    @for (c of b.feeComponents || []; track $index) {
                      <div class="line"><span>{{ c.name }}</span><span>{{ c.amount | schoolCurrency }}</span></div>
                    }
                    @for (a of b.adjustments || []; track $index) {
                      @if (a.kind !== 'extra') { <div class="line minus"><span>{{ a.label }}</span><span>− {{ a.amount | schoolCurrency }}</span></div> }
                    }
                    @for (c of b.changeLog || []; track $index) {
                      <div class="line" [class.minus]="c.type !== 'fine'"><span>{{ c.reason || c.type }} <small>{{ c.at | date:'d MMM' }}</small></span><span>{{ c.type === 'fine' ? '+' : '−' }} {{ c.amount | schoolCurrency }}</span></div>
                    }
                    <div class="line total"><span>To pay</span><span>{{ net(b) | schoolCurrency }}</span></div>
                    @if (b.paidAmount > 0) { <div class="line paid"><span>Paid</span><span>{{ b.paidAmount | schoolCurrency }}</span></div> }
                    @if (isUnsettled(b)) {
                      <div class="bill-acts" *appHasPermission="'fee:update'">
                        <button class="mini-btn" (click)="change(b, 'discount')"><app-icon name="tag" [size]="14" /> Discount</button>
                        <button class="mini-btn" (click)="change(b, 'fine')"><app-icon name="plus-circle" [size]="14" /> Fine</button>
                        <button class="mini-btn" (click)="change(b, 'waive')"><app-icon name="shield" [size]="14" /> Waive</button>
                        <button class="mini-btn strong" (click)="payOnly(b)"><app-icon name="check" [size]="14" /> Pay this bill</button>
                      </div>
                    }
                  </div>
                }
              </div>
            } @empty {
              <p class="empty pad">No bills yet. They appear here automatically once the class has a fee plan.</p>
            }
          </div>
        } @else if (view() === 'changes') {
          <div class="changes">
            <p class="changes-hint"><app-icon name="info" [size]="13" /> Everything done on this student's fees, newest first. Press Undo to reverse a mistake.</p>
            <app-fee-activity-list [studentId]="studentId" [limit]="15" [showPager]="true" emptyText="No changes yet for this student." />
          </div>
        } @else {
          <div class="history">
            @for (h of history(); track h.receiptNumber + h.date) {
              <div class="h-row">
                <span class="h-ic"><app-icon name="receipt" [size]="15" /></span>
                <span class="h-main"><strong>{{ h.amount | schoolCurrency }}</strong><small>{{ h.date | date:'d MMM y' }} · {{ methodLabel(h.method) }} · {{ h.receiptNumber }}</small></span>
                <button class="icon-btn" (click)="printReceipt(h)" title="Print receipt" aria-label="Print receipt"><app-icon name="printer" [size]="15" /></button>
              </div>
            } @empty { <p class="empty pad">No payments yet.</p> }
          </div>
        }
      </section>
    </div>
    }

    @if (changeBill(); as cb) {
      <app-bill-change [fee]="cb" [studentName]="studentName()" [mode]="changeMode()" (closed)="changeBill.set(null)" (done)="reload()" />
    }
    @if (adjOpen()) {
      <app-fee-adjustment-form [student]="{ _id: studentId, name: studentName() }" [editing]="adjEditing()" [academicYears]="years()"
        (closed)="adjOpen.set(false)" (saved)="reload()" />
    }
  `,
  styles: [`
    .done-acts .undo { color: var(--danger-base); }
    .changes { border: 1px solid var(--border-light); border-radius: var(--radius-lg); overflow: hidden; padding-top: 10px; background: var(--bg-surface); } .changes-hint { display: flex; gap: 6px; align-items: center; margin: 0 16px 10px; font-size: 12.5px; color: var(--text-muted); }
    :host { display: block; }
    .acc-loading { display: grid; place-items: center; gap: 10px; padding: 40px; color: var(--text-muted); font-size: 13px; }
    .acc { display: grid; grid-template-columns: minmax(300px, 380px) 1fr; gap: 18px; align-items: start; }
    .left, .right { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
    .who { display: flex; align-items: center; gap: 12px; }
    .avatar { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; font-weight: 800; color: var(--on-brand);
      background: linear-gradient(135deg, var(--brand), var(--brand-2)); flex-shrink: 0; }
    .who-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .who-main strong { font-size: 17px; } .who-main small { color: var(--text-muted); font-size: 12.5px; }
    .link { color: var(--text-muted); padding: 6px; border-radius: 8px; } .link:hover { color: var(--brand); background: var(--bg-muted); }
    .due-card { display: flex; flex-direction: column; gap: 2px; padding: 16px 18px; border-radius: var(--radius-xl); color: var(--on-brand);
      background: linear-gradient(135deg, var(--brand), color-mix(in srgb, var(--brand) 60%, var(--brand-2))); box-shadow: var(--shadow-md); }
    .due-card.clear { background: linear-gradient(135deg, var(--success-base), color-mix(in srgb, var(--success-base) 70%, #0b3d2e)); color: #fff; }
    .due-lbl { font-size: 12px; opacity: .85; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
    .due-val { font-size: 32px; font-weight: 800; font-family: var(--font-heading); line-height: 1.15; font-variant-numeric: tabular-nums; }
    .due-val.sm { font-size: 22px; }
    .due-sub { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12.5px; opacity: .92; margin-top: 4px; }
    .late { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; background: rgba(255,255,255,.18); padding: 1px 8px; border-radius: 999px; }
    .pay-card, .box, .done-card { padding: 14px 16px; border-radius: var(--radius-xl); background: var(--bg-surface); border: 1px solid var(--border-color); }
    .pay-card { display: flex; flex-direction: column; gap: 8px; }
    .lbl { font-size: 12.5px; font-weight: 700; color: var(--text-secondary); }
    .amount { display: flex; align-items: center; border: 1.5px solid var(--border-color); border-radius: var(--radius-lg); background: var(--bg-input); padding: 0 12px; }
    .amount:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px var(--brand-ring); }
    .amount span { font-weight: 700; color: var(--text-muted); font-size: 18px; }
    .amount input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 24px; font-weight: 800; padding: 8px 8px; color: var(--text-primary); font-variant-numeric: tabular-nums; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .methods { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 6px; }
    .methods button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 6px; border-radius: var(--radius-md); border: 1.5px solid var(--border-color);
      background: var(--bg-input); color: var(--text-secondary); font-weight: 600; font-size: 12.5px; cursor: pointer; }
    .methods button.on { border-color: var(--brand); background: var(--brand-softer); color: var(--brand); }
    .pay-btn { width: 100%; justify-content: center; min-height: 46px; font-size: 15px; }
    .hint { color: var(--text-muted); font-size: 11.5px; text-align: center; }
    .err { color: var(--danger-base); font-size: 12px; }
    .done-card { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 6px 12px; border-color: color-mix(in srgb, var(--success-base) 40%, transparent);
      background: color-mix(in srgb, var(--success-base) 8%, var(--bg-surface)); }
    .done-card > app-icon { color: var(--success-base); }
    .done-card > div:not(.done-acts) { flex: 1; display: flex; flex-direction: column; } .done-card small { color: var(--text-muted); }
    .done-acts { grid-column: 1 / -1; display: flex; gap: 6px; } .done-acts .btn { flex: 1; justify-content: center; }
    .box-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
    .box-head h4 { margin: 0; font-size: 14px; }
    .mini-btn { display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border-radius: var(--radius-md); border: 1px solid var(--border-color);
      background: var(--bg-surface-solid); color: var(--text-secondary); font-weight: 600; font-size: 12.5px; cursor: pointer; }
    .mini-btn:hover { border-color: var(--brand); color: var(--brand); }
    .mini-btn.strong { background: var(--brand); color: var(--on-brand); border-color: var(--brand); }
    .icon-btn { width: 30px; height: 30px; display: grid; place-items: center; border: 0; border-radius: 8px; background: none; color: var(--text-muted); cursor: pointer; flex-shrink: 0; }
    .icon-btn:hover { background: var(--bg-muted); color: var(--text-primary); }
    .adj { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-top: 1px solid var(--border-light); }
    .adj-main { flex: 1; display: flex; flex-direction: column; min-width: 0; } .adj-main small { color: var(--text-muted); font-size: 11.5px; }
    .tag { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; flex-shrink: 0; }
    .t-discount { background: var(--brand-soft); color: var(--brand); }
    .t-waiver { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .t-extra { background: color-mix(in srgb, var(--warning-base) 16%, transparent); color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); }
    .empty { margin: 4px 0 0; color: var(--text-muted); font-size: 13px; } .empty.pad { padding: 18px; text-align: center; }
    .seg { display: inline-flex; padding: 4px; gap: 4px; border-radius: var(--radius-md); background: var(--bg-muted); align-self: flex-start; }
    .seg button { border: 0; background: none; padding: 7px 14px; border-radius: var(--radius-sm); font-weight: 600; font-size: 13px; color: var(--text-secondary); cursor: pointer; }
    .seg button.active { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .seg em { font-style: normal; opacity: .6; margin-left: 4px; }
    .bills, .history { display: flex; flex-direction: column; border: 1px solid var(--border-color); border-radius: var(--radius-xl); overflow: hidden; background: var(--bg-surface); }
    .bill + .bill { border-top: 1px solid var(--border-light); }
    .bill-row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 0; background: none; text-align: left; cursor: pointer; color: inherit; }
    .bill-row:hover { background: var(--bg-muted); }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--text-muted); flex-shrink: 0; }
    .s-overdue .dot { background: var(--danger-base); } .s-pending .dot { background: var(--warning-base); } .s-partial .dot { background: var(--brand-2); }
    .s-paid .dot, .s-waived .dot { background: var(--success-base); }
    .b-main { flex: 1; display: flex; flex-direction: column; min-width: 0; } .b-main small { color: var(--text-muted); font-size: 12px; }
    .b-amt { display: flex; flex-direction: column; align-items: flex-end; font-variant-numeric: tabular-nums; } .b-amt small { color: var(--text-muted); font-size: 11.5px; }
    .b-amt .muted { color: var(--text-muted); font-weight: 600; }
    .badge-s { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); min-width: 62px; text-align: center; }
    .s-overdue .badge-s { background: color-mix(in srgb, var(--danger-base) 13%, transparent); color: var(--danger-base); }
    .s-paid .badge-s, .s-waived .badge-s { background: color-mix(in srgb, var(--success-base) 13%, transparent); color: var(--success-base); }
    .chev { color: var(--text-muted); transition: transform .15s; } .bill.open .chev { transform: rotate(180deg); }
    .bill-detail { padding: 4px 14px 14px 35px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
    .line { display: flex; justify-content: space-between; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
    .line small { color: var(--text-muted); margin-left: 4px; }
    .line.minus span:last-child { color: var(--success-base); }
    .line.total { border-top: 1px dashed var(--border-color); padding-top: 6px; margin-top: 2px; font-weight: 700; color: var(--text-primary); }
    .line.paid span:last-child { color: var(--success-base); }
    .bill-acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .h-row { display: flex; align-items: center; gap: 10px; padding: 10px 14px; } .h-row + .h-row { border-top: 1px solid var(--border-light); }
    .h-ic { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; background: color-mix(in srgb, var(--success-base) 12%, transparent); color: var(--success-base); }
    .h-main { flex: 1; display: flex; flex-direction: column; } .h-main small { color: var(--text-muted); font-size: 12px; }
    @media (max-width: 900px) { .acc { grid-template-columns: 1fr; } }
  `],
})
export class StudentFeeAccountComponent implements OnChanges {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private activity = inject(FeeActivityService);
  private undoWatch = this.activity.watchUndo(() => { this.receipt.set(null); if (this.studentId) this.reload(); });
  private printer = inject(BrandedPrintService);
  private authUser = inject(AuthService);
  readonly cur = inject(CurrencyService);

  @Input({ required: true }) studentId!: string;
  /** Show name/class at the top (off on the student profile, which already shows it) */
  @Input() showHeader = true;
  @Output() changed = new EventEmitter<void>();

  readonly methods = METHODS;
  readonly loading = signal(true);
  readonly student = signal<any>(null);
  readonly bills = signal<any[]>([]);
  readonly adjs = signal<FeeAdjustment[]>([]);
  readonly years = signal<any[]>([]);
  readonly view = signal<'bills' | 'history' | 'changes'>('bills');
  readonly openBill = signal<string | null>(null);
  readonly amount = signal(0);
  readonly method = signal<Method>('cash');
  readonly paying = signal(false);
  readonly receipt = signal<any>(null);
  readonly changeBill = signal<any>(null);
  readonly changeMode = signal<BillChangeMode>('discount');
  readonly adjOpen = signal(false);
  readonly adjEditing = signal<FeeAdjustment | null>(null);
  private onlyBill: string | null = null;
  reference = '';

  readonly unpaid = computed(() => this.bills().filter(b => this.isUnsettled(b)).sort((a, b) => +new Date(a.dueDate) - +new Date(b.dueDate)));
  readonly due = computed(() => this.round(this.unpaid().reduce((t, b) => t + this.bal(b), 0)));
  readonly overdue = computed(() => {
    const now = Date.now();
    return this.round(this.unpaid().filter(b => new Date(b.dueDate).getTime() < now).reduce((t, b) => t + this.bal(b), 0));
  });
  readonly oldestBalance = computed(() => this.unpaid()[0] ? this.bal(this.unpaid()[0]) : 0);
  readonly paidTotal = computed(() => this.round(this.bills().reduce((t, b) => t + (Number(b.paidAmount) || 0), 0)));
  readonly sortedBills = computed(() => {
    const rank = (b: any) => (this.isUnsettled(b) ? 0 : 1);
    return [...this.bills()].sort((a, b) => rank(a) - rank(b) || +new Date(b.dueDate) - +new Date(a.dueDate));
  });
  readonly history = computed(() => {
    const byReceipt = new Map<string, any>();
    for (const b of this.bills()) {
      for (const p of b.payments || []) {
        const key = p.receiptNumber || `${p.date}-${p.amount}`;
        const h = byReceipt.get(key) || { receiptNumber: p.receiptNumber || '—', date: p.date || p.paidAt, method: p.method || p.paymentMethod, reference: p.transactionId, amount: 0, allocations: [] as any[] };
        h.amount = this.round(h.amount + (Number(p.amount) || 0));
        h.allocations.push({ periodLabel: b.periodLabel, amount: Number(p.amount) || 0 });
        byReceipt.set(key, h);
      }
    }
    return [...byReceipt.values()].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  });
  readonly studentName = computed(() => { const s = this.student(); return s ? `${s.firstName || ''} ${s.lastName || ''}`.trim() : 'Student'; });
  readonly initials = computed(() => this.studentName().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
  readonly studentLine = computed(() => {
    const s = this.student() || {};
    const cls = s.currentClass?.name || s.className || '';
    return [cls + (s.currentSection ? ' · ' + s.currentSection : ''), s.admissionNumber].filter(Boolean).join(' · ');
  });

  ngOnChanges(ch: SimpleChanges): void {
    if (ch['studentId'] && this.studentId) {
      this.receipt.set(null);
      this.openBill.set(null);
      this.student.set(null);
      this.bills.set([]);
      this.reload(true);
    }
  }

  reload(first = false): void {
    const id = this.studentId;
    this.loading.set(true);
    if (first || !this.student()) {
      this.api.get<any>(`/students/${id}`).subscribe({ next: (r: any) => this.student.set(r?.data ?? r) });
    }
    if (!this.years().length) {
      this.api.get<any>('/academic-years').subscribe({ next: (r: any) => { const d = r?.data?.data ?? r?.data ?? r; this.years.set(Array.isArray(d) ? d : []); } });
    }
    this.api.get<any>('/fees', { studentId: id, limit: 200 }).subscribe({
      next: (r: any) => {
        const d = r?.data?.items ?? r?.data?.data ?? r?.data ?? [];
        this.bills.set(Array.isArray(d) ? d : []);
        this.amount.set(this.due());
        this.loading.set(false);
      },
      error: () => { this.bills.set([]); this.loading.set(false); },
    });
    this.api.get<any>('/fee-adjustments', { student: id, status: 'active', limit: 50 }).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.adjs.set(Array.isArray(d?.data) ? d.data : []); },
      error: () => this.adjs.set([]),
    });
    if (!first) this.changed.emit();
  }

  // ── helpers ──
  private round(n: number): number { return Math.round((Number(n) || 0) * 100) / 100; }
  isUnsettled(b: any): boolean { return UNSETTLED.includes(b.status) && this.bal(b) > 0; }
  net(b: any): number { return Number(b.netAmount ?? b.totalAmount) || 0; }
  bal(b: any): number { return this.round(Math.max(0, Number(b.balanceAmount ?? this.net(b) - (Number(b.paidAmount) || 0)) || 0)); }
  statusLabel(b: any): string {
    if (b.status === 'paid') return 'Paid';
    if (b.status === 'waived') return 'Waived';
    if (b.status === 'partial') return 'Part paid';
    return new Date(b.dueDate).getTime() < Date.now() ? 'Late' : 'Due';
  }
  /** Colour key: late / due / partial / paid / waived */
  visual(b: any): string {
    if (b.status === 'paid' || b.status === 'waived') return b.status;
    if (new Date(b.dueDate).getTime() < Date.now()) return 'overdue';
    return b.status === 'partial' ? 'partial' : 'pending';
  }
  methodLabel(m: string): string { return METHODS.find(x => x.key === m)?.label || (m ? m[0].toUpperCase() + m.slice(1) : '—'); }
  adjValue(a: FeeAdjustment): string {
    if (a.kind === 'waiver') return 'pays nothing';
    const v = a.valueType === 'percent' ? `${a.value}%` : this.cur.format(a.value);
    return a.kind === 'extra' ? `+${v}` : `−${v}`;
  }
  adjWhen(a: FeeAdjustment): string {
    const f = (d: any) => new Date(d).toLocaleString(undefined, { month: 'short', year: 'numeric' });
    return a.repeat === 'once' ? 'next bill only' : `from ${f(a.startDate)}${a.endDate ? ' to ' + f(a.endDate) : ''}`;
  }

  // ── actions ──
  payOnly(b: any): void {
    this.onlyBill = b._id;
    this.amount.set(this.bal(b));
    this.toast.info(`Paying ${b.periodLabel || 'this bill'} only`, 'Choose how they pay, then press Receive');
    document.querySelector('.pay-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  pay(): void {
    const amount = this.round(this.amount());
    if (!(amount > 0) || amount > this.due()) return;
    const onlyBill = this.onlyBill && this.unpaid().some(b => b._id === this.onlyBill) && amount <= this.bal(this.unpaid().find(b => b._id === this.onlyBill)) ? this.onlyBill : null;
    this.paying.set(true);
    this.api.post<any>('/fee-collection/pay', {
      studentId: this.studentId, amount, method: this.method(),
      ...(this.reference.trim() ? { transactionId: this.reference.trim() } : {}),
      ...(onlyBill ? { feeIds: [onlyBill] } : {}),
    }).subscribe({
      next: (r: any) => {
        this.paying.set(false);
        const d = r?.data ?? r;
        this.receipt.set({ ...d, reference: this.reference.trim() });
        this.reference = '';
        this.onlyBill = null;
        this.activity.done(`Received ${this.cur.format(amount)}`, `Receipt ${d.receiptNumber}`, d);
        this.reload();
      },
      error: (err) => {
        this.paying.set(false);
        const m = err?.error?.message;
        this.toast.error('Payment not saved', Array.isArray(m) ? m.join(', ') : m || 'Please try again');
        // someone else paid this student at the same moment: show what is due now
        if (err?.status === 409) this.reload();
      },
    });
  }

  /** who took the money: named on the receipt (the person signed in, for a payment they just took) */
  private receiverName(r: any): string {
    if (r?.receivedByName) return r.receivedByName;
    if (r?.receivedBy?.firstName) return `${r.receivedBy.firstName} ${r.receivedBy.lastName || ''}`.trim();
    const me: any = this.authUser.user?.();
    const myId = String(me?._id || me?.id || '');
    return !r?.receivedBy || String(r.receivedBy) === myId ? (this.authUser.userName?.() || '') : '';
  }

  printReceipt(r: any): void {
    const s = this.student() || {};
    this.printer.print({
      title: 'Fee receipt',
      subtitle: `Receipt ${r.receiptNumber}`,
      meta: [
        { label: 'Student', value: this.studentName() },
        { label: 'Class', value: this.studentLine() },
        { label: 'Date', value: new Date(r.date || Date.now()).toLocaleDateString() },
        { label: 'Paid by', value: this.methodLabel(r.method) + (r.reference ? ` (${r.reference})` : '') },
        ...(this.receiverName(r) ? [{ label: 'Received by', value: this.receiverName(r) }] : []),
      ],
      stats: [
        { label: 'Received', value: this.cur.format(r.amount), tone: 'success' },
        { label: 'Still to pay', value: this.cur.format(r.dueAfter ?? this.due()), tone: (r.dueAfter ?? this.due()) > 0 ? 'warning' : 'brand' },
      ],
      columns: ['Bill', 'Amount'],
      rows: (r.allocations || []).map((a: any) => [a.periodLabel || 'Fee', this.cur.format(a.amount)]),
      extraHtml: s?.admissionNumber ? `<p style="margin-top:24px;font-size:12px;color:#667">Admission no. ${s.admissionNumber}. This is a computer-generated receipt.</p>` : '',
    });
  }

  async undoReceipt(r: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Undo this payment of ${this.cur.format(r.amount)}? Receipt ${r.receiptNumber} will be cancelled.`, danger: true, confirm: 'Undo' }))) return;
    this.activity.undo(String(r.activityId));
  }

  change(b: any, mode: BillChangeMode): void { this.changeMode.set(mode); this.changeBill.set(b); }
  openAdj(a: FeeAdjustment | null): void { this.adjEditing.set(a); this.adjOpen.set(true); }
  stopAdj(a: FeeAdjustment): void {
    this.api.delete<any>(`/fee-adjustments/${a._id}`).subscribe({
      next: (res: any) => { this.activity.done(`Stopped “${a.label}”`, 'Unpaid bills were updated', res?.data ?? res); this.reload(); },
      error: (err) => this.toast.error(err?.error?.message || 'Could not stop it'),
    });
  }
}
