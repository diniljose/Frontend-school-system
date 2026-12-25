import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';

/** A fee plan's late fee. Saved on the plan as lateFeePenalty, lateFeeType, lateFeeRepeat, lateFeeMax, gracePeriodDays. */
export interface LateFeeRule {
  lateFeePenalty: number;              // 0 = no late fee
  lateFeeType: 'percent' | 'fixed';
  lateFeeRepeat: 'once' | 'monthly' | 'daily';
  lateFeeMax: number;                  // 0 = no limit
  gracePeriodDays: number;
}

export function lateRuleFrom(plan: any): LateFeeRule {
  return {
    lateFeePenalty: Number(plan?.lateFeePenalty) || 0,
    lateFeeType: plan?.lateFeeType === 'fixed' ? 'fixed' : 'percent',
    lateFeeRepeat: plan?.lateFeeRepeat === 'monthly' || plan?.lateFeeRepeat === 'daily' ? plan.lateFeeRepeat : 'once',
    lateFeeMax: Number(plan?.lateFeeMax) || 0,
    gracePeriodDays: plan?.gracePeriodDays ?? 5,
  };
}

/** Same rule as the server (fee-late.service.ts): simple, not compounding, capped by the limit. */
export function lateFeeAfter(r: LateFeeRule, owed: number, daysLate: number): number {
  if (!(r.lateFeePenalty > 0) || daysLate <= (r.gracePeriodDays || 0)) return 0;
  const past = daysLate - (r.gracePeriodDays || 0);
  const charges = r.lateFeeRepeat === 'once' ? 1 : r.lateFeeRepeat === 'monthly' ? Math.floor((past - 1) / 30) + 1 : past;
  const each = r.lateFeeType === 'fixed' ? r.lateFeePenalty : Math.round(owed * r.lateFeePenalty) / 100;
  const total = Math.round(each * charges * 100) / 100;
  return r.lateFeeMax > 0 ? Math.min(total, r.lateFeeMax) : total;
}

/**
 * Late fee settings for a fee plan, with a plain sentence and a table of
 * "if a family pays this late, they pay this much", so whoever sets it sees exactly what happens.
 */
@Component({
  selector: 'app-late-fee-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, SchoolCurrencyPipe],
  template: `
  <div class="lf">
    <div class="row">
      <span class="lbl" id="lf-kind">Late fee</span>
      <div class="seg" role="radiogroup" aria-labelledby="lf-kind">
        <button type="button" role="radio" [attr.aria-checked]="kind() === 'none'" [class.on]="kind() === 'none'" (click)="setKind('none')">No late fee</button>
        <button type="button" role="radio" [attr.aria-checked]="kind() === 'percent'" [class.on]="kind() === 'percent'" (click)="setKind('percent')">% of amount owed</button>
        <button type="button" role="radio" [attr.aria-checked]="kind() === 'fixed'" [class.on]="kind() === 'fixed'" (click)="setKind('fixed')">Fixed amount</button>
      </div>
    </div>

    @if (kind() !== 'none') {
      <div class="row">
        <label class="lbl" for="lf-val">{{ rule.lateFeeType === 'percent' ? 'How much' : 'Amount' }}</label>
        <div class="inline">
          <input id="lf-val" class="form-input num" type="number" min="0" [max]="rule.lateFeeType === 'percent' ? 100 : null" step="any"
                 [ngModel]="rule.lateFeePenalty" (ngModelChange)="set({ lateFeePenalty: +$event || 0 })" />
          <span>{{ rule.lateFeeType === 'percent' ? '% of what is still owed' : 'each time it is added' }}</span>
        </div>
      </div>

      <div class="row">
        <span class="lbl" id="lf-rep">Added</span>
        <div class="seg" role="radiogroup" aria-labelledby="lf-rep">
          <button type="button" role="radio" [attr.aria-checked]="rule.lateFeeRepeat === 'once'" [class.on]="rule.lateFeeRepeat === 'once'" (click)="set({ lateFeeRepeat: 'once' })">Only once</button>
          <button type="button" role="radio" [attr.aria-checked]="rule.lateFeeRepeat === 'monthly'" [class.on]="rule.lateFeeRepeat === 'monthly'" (click)="set({ lateFeeRepeat: 'monthly' })">Every month</button>
          <button type="button" role="radio" [attr.aria-checked]="rule.lateFeeRepeat === 'daily'" [class.on]="rule.lateFeeRepeat === 'daily'" (click)="set({ lateFeeRepeat: 'daily' })">Every day</button>
        </div>
      </div>

      <div class="row">
        <label class="lbl" for="lf-grace">Starts after</label>
        <div class="inline">
          <input id="lf-grace" class="form-input num" type="number" min="0" max="60" [ngModel]="rule.gracePeriodDays" (ngModelChange)="set({ gracePeriodDays: Math.max(0, +$event || 0) })" />
          <span>days past the due date (grace days)</span>
        </div>
      </div>

      @if (rule.lateFeeRepeat !== 'once') {
        <div class="row">
          <label class="lbl" for="lf-max">Limit</label>
          <div class="inline">
            <input id="lf-max" class="form-input num wide" type="number" min="0" placeholder="No limit" [ngModel]="rule.lateFeeMax || null" (ngModelChange)="set({ lateFeeMax: +$event || 0 })" />
            <span>most the late fee can add up to on one bill (leave empty for no limit)</span>
          </div>
        </div>
      }

      <div class="explain" aria-live="polite">
        <p class="sentence">{{ sentence() }}</p>
        @if (rule.lateFeePenalty > 0) {
          <table>
            <caption>For a bill of {{ sample | schoolCurrency }} that is not paid on time, the family pays:</caption>
            <tbody>
              @for (d of checkpoints(); track d) {
                <tr [class.none]="!lateFeeAfter(rule, sample, d)">
                  <th scope="row">Paid {{ d }} {{ d === 1 ? 'day' : 'days' }} late</th>
                  <td>{{ lateFeeAfter(rule, sample, d) ? '+ ' + (lateFeeAfter(rule, sample, d) | schoolCurrency) : 'no late fee' }}</td>
                  <td class="tot">{{ sample + lateFeeAfter(rule, sample, d) | schoolCurrency }}</td>
                </tr>
              }
            </tbody>
          </table>
          <p class="foot">Not compounding: a % is always taken of the amount owed, never of earlier late fees. Paying in full stops it. Staff can take a late fee back from the bill's history.</p>
        }
      </div>
    }
  </div>
  `,
  styles: [`
    .lf { display: flex; flex-direction: column; gap: 12px; }
    .row { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 10px; align-items: center; }
    .lbl { font-size: 13px; font-weight: 600; color: var(--text-secondary); }
    .seg { display: inline-flex; flex-wrap: wrap; gap: 4px; padding: 3px; border-radius: 10px; background: var(--bg-muted); justify-self: start; }
    .seg button { border: 0; background: transparent; padding: 6px 12px; border-radius: 8px; font-size: 13px; font-weight: 600; color: var(--text-secondary); cursor: pointer; }
    .seg button.on { background: var(--bg-surface-solid, var(--bg-surface)); color: var(--text-primary); box-shadow: var(--shadow-xs); }
    .seg button:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    .inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; color: var(--text-secondary); }
    .num { width: 84px; } .num.wide { width: 120px; }
    .explain { margin-top: 2px; padding: 12px 14px; border-radius: 12px; background: color-mix(in srgb, var(--brand) 7%, transparent); border: 1px solid color-mix(in srgb, var(--brand) 20%, transparent); }
    .sentence { margin: 0; font-size: 14px; font-weight: 600; color: var(--text-primary); line-height: 1.45; }
    table { width: 100%; margin-top: 10px; border-collapse: collapse; font-size: 13px; }
    caption { text-align: left; font-size: 12.5px; color: var(--text-secondary); padding-bottom: 6px; }
    th { text-align: left; font-weight: 500; color: var(--text-secondary); padding: 5px 0; }
    td { text-align: right; padding: 5px 0 5px 12px; font-variant-numeric: tabular-nums; color: var(--danger-base); font-weight: 600; }
    td.tot { color: var(--text-primary); }
    tr + tr th, tr + tr td { border-top: 1px dashed var(--border-color); }
    tr.none td:not(.tot) { color: var(--text-muted); font-weight: 500; }
    .foot { margin: 8px 0 0; font-size: 12px; color: var(--text-secondary); line-height: 1.45; }
    @media (max-width: 560px) { .row { grid-template-columns: 1fr; gap: 4px; } }
  `],
})
export class LateFeeEditorComponent {
  @Input() rule: LateFeeRule = lateRuleFrom(null);
  @Input() sample = 1000;                       // the bill amount used in the example
  @Output() ruleChange = new EventEmitter<LateFeeRule>();
  readonly Math = Math;
  private money = new SchoolCurrencyPipe();   // created with the component, so it can read the school's currency
  readonly lateFeeAfter = lateFeeAfter;
  private lastValue = 5;

  kind(): 'none' | 'percent' | 'fixed' { return this.rule.lateFeePenalty > 0 || this.editing ? this.rule.lateFeeType : 'none'; }
  /** keeps the fields open while someone clears the box to type a new number */
  private editing = false;

  setKind(k: 'none' | 'percent' | 'fixed'): void {
    if (k === 'none') {
      if (this.rule.lateFeePenalty > 0) this.lastValue = this.rule.lateFeePenalty;
      this.editing = false;
      this.set({ lateFeePenalty: 0 });
      return;
    }
    this.editing = true;
    const value = this.rule.lateFeePenalty > 0 && this.rule.lateFeeType === k ? this.rule.lateFeePenalty : k === 'percent' ? 5 : (this.lastValue > 100 ? this.lastValue : 100);
    this.set({ lateFeeType: k, lateFeePenalty: value });
  }

  set(p: Partial<LateFeeRule>): void {
    this.rule = { ...this.rule, ...p };
    this.ruleChange.emit(this.rule);
  }

  checkpoints(): number[] {
    const g = this.rule.gracePeriodDays || 0;
    const days = [Math.max(1, g), g + 1, 15, 30, 60, 90].filter((d, i, a) => a.indexOf(d) === i && d >= 1).sort((a, b) => a - b);
    // keep it short: the grace edge, the first late day, and a few later points
    return days.filter(d => d <= g + 1 || [15, 30, 60, 90].includes(d)).slice(0, 6);
  }

  sentence(): string {
    const r = this.rule;
    if (!(r.lateFeePenalty > 0)) return 'Enter how much the late fee is.';
    const amt = r.lateFeeType === 'percent' ? `${r.lateFeePenalty}% of what is still owed` : this.money.transform(r.lateFeePenalty);
    const g = r.gracePeriodDays || 0;
    const start = g ? `${g} ${g === 1 ? 'day' : 'days'} after the due date` : 'the day after the due date';
    const limit = r.lateFeeMax > 0 ? `, up to ${this.money.transform(r.lateFeeMax)} in total` : '';
    if (r.lateFeeRepeat === 'once') return `If a bill is still unpaid ${start}, ${amt} is added once. It does not grow after that.`;
    if (r.lateFeeRepeat === 'monthly') return `If a bill is still unpaid ${start}, ${amt} is added, then again every month it stays unpaid${limit}.`;
    return `If a bill is still unpaid ${start}, ${amt} is added for every day it stays unpaid${limit}.`;
  }
}
