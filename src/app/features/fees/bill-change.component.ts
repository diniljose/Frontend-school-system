import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { CurrencyService } from '../../core/services/currency.service';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';
import { ReasonPickerComponent } from '../../shared/components/reason-picker.component';
import { FeeActivityService, ReasonKind } from '../../core/services/fee-activity.service';

export type BillChangeMode = 'discount' | 'fine' | 'waive';

const REASONS: Record<BillChangeMode, string[]> = {
  discount: ['Goodwill', 'Paid early', 'Correction', 'Financial help'],
  fine: ['Late payment', 'Cheque bounced', 'Lost ID card', 'Damage'],
  waive: ['Financial help', 'Management decision', 'Student left', 'Correction'],
};

/** One-off change on ONE bill: discount, fine or waive the rest. */
@Component({
  selector: 'app-bill-change',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, SchoolCurrencyPipe, ReasonPickerComponent],
  template: `
    <div class="bc-backdrop" (click)="close()">
      <div class="bc" role="dialog" (click)="$event.stopPropagation()">
        <header>
          <h2>{{ titles[mode] }}</h2>
          <button class="close-btn" (click)="close()" aria-label="Close"><app-icon name="x" [size]="18" /></button>
        </header>
        <p class="who">{{ studentName }} · {{ fee?.periodLabel }}</p>

        <div class="tabs">
          <button [class.active]="mode === 'discount'" (click)="setMode('discount')"><app-icon name="tag" [size]="14" /> Discount</button>
          <button [class.active]="mode === 'fine'" (click)="setMode('fine')"><app-icon name="plus-circle" [size]="14" /> Fine / charge</button>
          <button [class.active]="mode === 'waive'" (click)="setMode('waive')"><app-icon name="shield" [size]="14" /> Waive</button>
        </div>

        @if (mode !== 'waive') {
          <label class="lbl">{{ mode === 'fine' ? 'Amount to add' : 'Discount' }}</label>
          <div class="val">
            <input class="form-input" type="number" min="0" [(ngModel)]="amount" placeholder="0" aria-label="Amount" />
            @if (mode === 'discount') {
              <div class="seg">
                <button [class.active]="valueType === 'amount'" (click)="valueType = 'amount'">{{ cur.currencySymbol() }}</button>
                <button [class.active]="valueType === 'percent'" (click)="valueType = 'percent'">%</button>
              </div>
            }
          </div>
        } @else {
          <p class="waive">The student will not need to pay the remaining <strong>{{ due() | schoolCurrency }}</strong> on this bill.</p>
        }

        <label class="lbl">Reason</label>
        <app-reason-picker [kind]="reasonKind()" [defaults]="reasons()" [value]="reason" (valueChange)="reason = $event" [max]="120" />

        <div class="preview">
          <span>Now to pay</span><strong>{{ due() | schoolCurrency }}</strong>
          <app-icon name="arrow-right" [size]="14" />
          <strong class="after">{{ after() | schoolCurrency }}</strong>
        </div>

        <footer>
          <button class="btn btn-ghost" (click)="close()">Cancel</button>
          <button class="btn" [class.btn-primary]="mode !== 'waive'" [class.btn-danger]="mode === 'waive'" (click)="save()" [disabled]="busy() || !valid()">
            @if (busy()) { <span class="spinner-sm"></span> } {{ buttons[mode] }}
          </button>
        </footer>
      </div>
    </div>
  `,
  styles: [`
    .bc-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; background: color-mix(in srgb, #041014 55%, transparent); backdrop-filter: blur(6px); }
    .bc { width: min(460px, 100%); background: var(--bg-surface-solid); border: 1px solid var(--border-color); border-radius: var(--radius-2xl); box-shadow: var(--shadow-xl); padding: 20px 22px; display: flex; flex-direction: column; gap: 8px; animation: au-pop .18s both; }
    header { display: flex; justify-content: space-between; align-items: center; }
    h2 { margin: 0; font-size: 18px; font-weight: 800; }
    .who { margin: 0; color: var(--text-muted); font-size: 13px; }
    .tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px; border-radius: var(--radius-md); background: var(--bg-muted); margin: 6px 0; }
    .tabs button { border: 0; background: none; padding: 8px 6px; border-radius: var(--radius-sm); font-weight: 600; font-size: 12.5px; color: var(--text-secondary); cursor: pointer; display: inline-flex; gap: 5px; align-items: center; justify-content: center; }
    .tabs button.active { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .lbl { font-size: 12.5px; font-weight: 700; color: var(--text-secondary); margin-top: 4px; }
    .val { display: flex; gap: 8px; } .val input { flex: 1; font-size: 18px; font-weight: 700; }
    .seg { display: inline-flex; border: 1px solid var(--border-color); border-radius: var(--radius-md); overflow: hidden; }
    .seg button { border: 0; background: none; padding: 0 14px; font-weight: 700; color: var(--text-muted); cursor: pointer; }
    .seg button.active { background: var(--brand); color: var(--on-brand); }
    .waive { margin: 4px 0; font-size: 14px; color: var(--text-secondary); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .preview { display: flex; align-items: center; gap: 10px; padding: 12px 14px; margin-top: 6px; border-radius: var(--radius-lg); background: var(--bg-muted); font-size: 13px; color: var(--text-muted); }
    .preview strong { color: var(--text-primary); font-size: 15px; } .preview .after { color: var(--brand); font-size: 17px; }
    footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
  `],
})
export class BillChangeComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private activity = inject(FeeActivityService);
  readonly cur = inject(CurrencyService);

  @Input() fee: any;
  @Input() studentName = '';
  @Input() mode: BillChangeMode = 'discount';
  @Output() closed = new EventEmitter<void>();
  @Output() done = new EventEmitter<any>();

  readonly titles = { discount: 'Discount on this bill', fine: 'Add a fine or charge', waive: 'Waive this bill' };
  readonly buttons = { discount: 'Apply discount', fine: 'Add to bill', waive: 'Waive bill' };
  readonly busy = signal(false);
  amount: number | null = null;
  valueType: 'amount' | 'percent' = 'amount';
  reason = '';

  ngOnInit(): void { this.reason = REASONS[this.mode][0]; }
  reasons(): string[] { return REASONS[this.mode]; }
  reasonKind(): ReasonKind { return this.mode === 'discount' ? 'billDiscount' : this.mode; }
  setMode(m: BillChangeMode): void {
    if (REASONS[this.mode].includes(this.reason)) this.reason = REASONS[m][0];
    this.mode = m; this.amount = null; this.valueType = 'amount';
  }

  due(): number {
    const f = this.fee || {};
    return Math.max(0, Number(f.balanceAmount ?? (Number(f.netAmount ?? f.totalAmount) - Number(f.paidAmount || 0))) || 0);
  }
  private change(): number {
    const a = Number(this.amount) || 0;
    if (this.mode === 'waive') return -this.due();
    if (this.mode === 'fine') return a;
    const off = this.valueType === 'percent' ? (Number(this.fee?.totalAmount) || 0) * Math.min(100, a) / 100 : a;
    return -Math.min(off, this.due());
  }
  after(): number { return Math.max(0, Math.round((this.due() + this.change()) * 100) / 100); }
  valid(): boolean {
    if (!this.reason.trim()) return false;
    if (this.mode === 'waive') return this.due() > 0;
    const a = Number(this.amount);
    return a > 0 && !(this.mode === 'discount' && this.valueType === 'percent' && a > 100);
  }

  save(): void {
    if (!this.valid()) return;
    const url = `/fees/${this.fee._id}/${this.mode === 'waive' ? 'waive' : this.mode}`;
    const body = this.mode === 'waive' ? { reason: this.reason.trim() } : { amount: Number(this.amount), valueType: this.valueType, reason: this.reason.trim() };
    this.busy.set(true);
    this.api.post<any>(url, body).subscribe({
      next: (res: any) => {
        this.busy.set(false);
        this.activity.done(this.mode === 'waive' ? 'Bill waived' : this.mode === 'fine' ? 'Added to the bill' : 'Discount applied', this.reason.trim(), res?.data ?? res);
        this.done.emit(res?.data ?? res);
        this.closed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        const m = err?.error?.message;
        this.toast.error('Could not update the bill', Array.isArray(m) ? m.join(', ') : m || 'Please try again');
      },
    });
  }
  close(): void { if (!this.busy()) this.closed.emit(); }
}
