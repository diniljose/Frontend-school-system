import { Component, EventEmitter, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { CurrencyService } from '../../core/services/currency.service';
import { BrandedPrintService } from '../../core/services/branded-print.service';
import { FeeActivityService } from '../../core/services/fee-activity.service';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';
import { themePalette, toneColors } from '../../core/theme/brand-colors';

type Preset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';
type ClassSort = 'name' | 'worst' | 'due';

const METHOD_LABEL: Record<string, string> = { cash: 'Cash', upi: 'UPI / QR', card: 'Card', online: 'Bank / online', cheque: 'Cheque', unrecorded: 'Not recorded' };
const KIND_LABEL: Record<string, string> = { discount: 'Discount', waiver: 'Full waiver', extra: 'Extra charge', fine: 'Fine', waive: 'Bill waived' };

/**
 * Fees → Insights. More detail than the dashboard, in plain words:
 * how each class is doing, the day book (cash tally), who owes the most,
 * how late the late money is, and where discounts go.
 */
@Component({
  selector: 'app-fee-insights-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, SchoolCurrencyPipe],
  template: `
    <!-- Filters -->
    <div class="ins-filters">
      <label><span>School year</span>
        <select class="form-select" [ngModel]="yearId()" (ngModelChange)="yearId.set($event); loadAll()" aria-label="School year">
          <option value="">All years</option>
          @for (y of years(); track y._id) { <option [value]="y._id">{{ y.name }}{{ y.isCurrent ? ' (current)' : '' }}</option> }
        </select>
      </label>
      <label><span>Class</span>
        <select class="form-select" [ngModel]="classId()" (ngModelChange)="classId.set($event); loadAll()" aria-label="Class">
          <option value="">All classes</option>
          @for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
        </select>
      </label>
      @if (classId()) { <button class="chip" (click)="classId.set(''); loadAll()"><app-icon name="x" [size]="12" /> Show all classes</button> }
      <button class="icon-btn" (click)="loadAll()" title="Refresh" aria-label="Refresh"><app-icon name="refresh" [size]="16" /></button>
    </div>

    @if (a(); as A) {
      <!-- KPIs -->
      <section class="kpis">
        <div class="kpi"><small>Billed</small><strong [title]="full(A.summary.billed)">{{ short(A.summary.billed) }}</strong><em>{{ A.summary.invoices }} bills · {{ A.summary.students }} students</em></div>
        <div class="kpi"><small>Collected</small><strong class="brand" [title]="full(A.summary.collected)">{{ short(A.summary.collected) }}</strong>
          <span class="bar"><i [style.width.%]="A.summary.collectionRate"></i></span><em>{{ A.summary.collectionRate }}% of billed</em></div>
        <div class="kpi"><small>Still to collect</small><strong [title]="full(A.summary.outstanding)">{{ short(A.summary.outstanding) }}</strong><em>not late yet + late</em></div>
        <div class="kpi"><small>Late</small><strong class="late" [title]="full(A.summary.overdue)">{{ short(A.summary.overdue) }}</strong><em>{{ A.summary.overdueStudents }} students · {{ A.summary.overdueInvoices }} bills</em></div>
        <div class="kpi"><small>Discounts given</small><strong [title]="full(d()?.concessionTotals?.given || 0)">{{ short(d()?.concessionTotals?.given || 0) }}</strong><em>+ {{ short(d()?.concessionTotals?.added || 0) }} extras & fines</em></div>
      </section>

      <!-- Students: paid / partly / not -->
      @if (d(); as D) {
        <section class="card pad">
          <div class="sh"><h3><app-icon name="users" [size]="17" /> Students</h3><small>{{ stuTotal() }} students with bills</small></div>
          <div class="stack" role="img" [attr.aria-label]="D.studentsByState.fullyPaid + ' fully paid, ' + D.studentsByState.partly + ' partly paid, ' + D.studentsByState.notPaid + ' not paid'">
            @for (p of stuParts(); track p.key) {
              @if (p.n) { <span [style.flex]="p.n" [style.background]="p.color" [title]="p.label + ': ' + p.n"></span> }
            }
          </div>
          <div class="stack-legend">
            @for (p of stuParts(); track p.key) {
              <span><i [style.background]="p.color"></i><strong>{{ p.n }}</strong> {{ p.label }} <em>({{ pct(p.n, stuTotal()) }}%)</em></span>
            }
          </div>
        </section>
      }

      <!-- Collection by class / section -->
      <section class="card">
        <div class="sh pad-x">
          <h3><app-icon name="classes" [size]="17" /> {{ A.groupedBy === 'section' ? 'By section' : 'By class' }}</h3>
          <div class="seg">
            <button [class.on]="sort() === 'name'" (click)="sort.set('name')">A–Z</button>
            <button [class.on]="sort() === 'worst'" (click)="sort.set('worst')">Lowest % first</button>
            <button [class.on]="sort() === 'due'" (click)="sort.set('due')">Most pending</button>
          </div>
        </div>
        <div class="tbl-wrap">
          <table class="tbl">
            <thead><tr><th>{{ A.groupedBy === 'section' ? 'Section' : 'Class' }}</th><th class="n">Students</th><th class="n">Billed</th><th class="n">Collected</th><th class="n">To collect</th><th class="prog">Progress</th></tr></thead>
            <tbody>
              @for (g of groups(); track g.id) {
                <tr [class.click]="A.groupedBy === 'class'" (click)="A.groupedBy === 'class' && g.id && openClass(g.id)">
                  <td><strong>{{ g.name }}</strong></td>
                  <td class="n">{{ g.students }}</td>
                  <td class="n">{{ g.billed | schoolCurrency:'symbol':'1.0-0' }}</td>
                  <td class="n ok">{{ g.collected | schoolCurrency:'symbol':'1.0-0' }}</td>
                  <td class="n" [class.bad]="g.outstanding > 0">{{ g.outstanding | schoolCurrency:'symbol':'1.0-0' }}</td>
                  <td class="prog"><span class="pbar"><i [style.width.%]="g.rate" [class.low]="g.rate < 50"></i></span><b>{{ g.rate }}%</b></td>
                </tr>
              } @empty { <tr><td colspan="6" class="empty">No bills yet.</td></tr> }
            </tbody>
          </table>
        </div>
        @if (A.groupedBy === 'class' && groups().length) { <p class="tip"><app-icon name="info" [size]="13" /> Click a class to see its sections.</p> }
      </section>

      <!-- Day book -->
      <section class="card">
        <div class="sh pad-x">
          <div><h3><app-icon name="book" [size]="17" /> Day book</h3><small>Every receipt, to tally the cash drawer</small></div>
          <div class="db-acts">
            <button class="btn btn-secondary btn-sm" (click)="printDayBook()" [disabled]="!book()?.count"><app-icon name="printer" [size]="15" /> Print</button>
            <button class="btn btn-secondary btn-sm" (click)="csvDayBook()" [disabled]="!book()?.count"><app-icon name="download" [size]="15" /> Excel</button>
          </div>
        </div>
        <div class="db-filters pad-x">
          @for (p of presets; track p.key) { <button class="chip" [class.active]="preset() === p.key" (click)="setPreset(p.key)">{{ p.label }}</button> }
          @if (preset() === 'custom') {
            <input type="date" class="form-input date" [ngModel]="from()" (ngModelChange)="from.set($event); loadBook()" aria-label="From" />
            <span class="to">to</span>
            <input type="date" class="form-input date" [ngModel]="to()" (ngModelChange)="to.set($event); loadBook()" aria-label="To" />
          }
          <select class="form-select method" [ngModel]="method()" (ngModelChange)="method.set($event); loadBook()" aria-label="Payment method">
            <option value="">All methods</option>
            @for (m of methodKeys; track m) { <option [value]="m">{{ methodLabel(m) }}</option> }
          </select>
        </div>

        @if (book(); as B) {
          <div class="db-tiles pad-x">
            <div class="tile main"><small>Total received</small><strong>{{ B.total | schoolCurrency }}</strong><em>{{ B.count }} receipt{{ B.count === 1 ? '' : 's' }} · {{ B.students }} student{{ B.students === 1 ? '' : 's' }}</em></div>
            @for (m of B.byMethod; track m.method; let i = $index) {
              <div class="tile"><small><i [style.background]="methodColor(i)"></i>{{ methodLabel(m.method) }}</small><strong>{{ m.amount | schoolCurrency }}</strong><em>{{ m.count }} receipt{{ m.count === 1 ? '' : 's' }}</em></div>
            }
          </div>

          @if (B.days.length > 1) {
            <div class="days pad-x">
              @for (x of B.days; track x.date) {
                <button class="day" [title]="(x.amount | schoolCurrency) + ' · ' + x.count + ' receipts'" (click)="from.set(x.date); to.set(x.date); preset.set('custom'); loadBook()">
                  <span class="col"><i [style.height.%]="dayPct(x.amount)"></i></span>
                  <small>{{ x.date | date:'d MMM' }}</small>
                </button>
              }
            </div>
          }

          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>When</th><th>Receipt</th><th>Student</th><th>Bill</th><th>Method</th><th>Taken by</th><th class="n">Amount</th></tr></thead>
              <tbody>
                @for (r of shownReceipts(); track r.receiptNumber + r.date) {
                  <tr class="click" (click)="r.studentId && openStudent.emit(r.studentId)">
                    <td class="nowrap">{{ r.date | date:(B.from === B.to ? 'h:mm a' : 'd MMM, h:mm a') }}</td>
                    <td class="mono">{{ r.receiptNumber }}</td>
                    <td><strong>{{ r.studentName }}</strong><small class="sub">{{ r.className }}{{ r.admissionNumber ? ' · ' + r.admissionNumber : '' }}</small></td>
                    <td>{{ r.period }}</td>
                    <td><span class="mtag">{{ methodLabel(r.method) }}</span>@if (r.transactionId) { <small class="sub">{{ r.transactionId }}</small> }</td>
                    <td>{{ r.receivedBy || '—' }}</td>
                    <td class="n"><strong>{{ r.amount | schoolCurrency }}</strong></td>
                  </tr>
                } @empty { <tr><td colspan="7" class="empty"><app-icon name="receipt" [size]="22" /> No money received {{ rangeText() }}.</td></tr> }
              </tbody>
            </table>
          </div>
          @if (B.receipts.length > shown()) {
            <div class="more"><button class="btn btn-ghost btn-sm" (click)="shown.set(shown() + 100)">Show more ({{ B.receipts.length - shown() }} left)</button></div>
          }
          @if (B.receiptsTruncated) { <p class="tip pad-x"><app-icon name="info" [size]="13" /> Showing the latest {{ B.receipts.length }} receipts. Totals above include all {{ B.count }}.</p> }
        } @else { <div class="empty"><div class="loader-sm"></div></div> }
      </section>

      <div class="two">
        <!-- Who owes the most -->
        @if (d(); as D) {
          <section class="card">
            <div class="sh pad-x"><h3><app-icon name="alert" [size]="17" /> Who owes the most (late)</h3>
              @if (D.topDue.length) { <a class="btn btn-secondary btn-sm" routerLink="/notifications" [queryParams]="{ compose: 1, smart: 'fee_late' }"><app-icon name="send" [size]="14" /> Remind their parents</a> }
            </div>
            @for (t of D.topDue; track t.studentId; let i = $index) {
              <button class="row" (click)="openStudent.emit(t.studentId)">
                <span class="rank">{{ i + 1 }}</span>
                <span class="rm"><strong>{{ t.name }}</strong><small>{{ t.className }} · {{ t.bills }} bill{{ t.bills === 1 ? '' : 's' }} · {{ t.daysLate }} days late</small></span>
                <strong class="bad">{{ t.due | schoolCurrency:'symbol':'1.0-0' }}</strong>
                <span class="go">Collect <app-icon name="arrow-right" [size]="13" /></span>
              </button>
            } @empty { <div class="empty ok"><app-icon name="check-circle" [size]="24" /> Nobody is late. Great!</div> }
          </section>
        }

        <!-- How late -->
        <section class="card">
          <div class="sh pad-x"><h3><app-icon name="clock" [size]="17" /> How late is the late money?</h3></div>
          <div class="aging pad-x">
            @for (g of A.aging; track g.bucket; let i = $index) {
              <div class="ag">
                <span class="agl">{{ g.bucket }}</span>
                <span class="agb"><i [style.width.%]="agingPct(g.amount)" [style.background]="agingColor(i)"></i></span>
                <span class="agv"><strong>{{ g.amount | schoolCurrency:'symbol':'1.0-0' }}</strong><small>{{ g.count }} bill{{ g.count === 1 ? '' : 's' }}</small></span>
              </div>
            }
          </div>
          @if (agingTip()) { <p class="tip pad-x"><app-icon name="sparkles" [size]="13" /> {{ agingTip() }}</p> }
        </section>
      </div>

      <!-- Discounts by reason -->
      @if (d(); as D) {
        <section class="card">
          <div class="sh pad-x"><div><h3><app-icon name="tag" [size]="17" /> Discounts, waivers & extras by reason</h3><small>Standing rules and one-off changes on bills</small></div></div>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Reason</th><th>Type</th><th class="n">Students</th><th class="n">Bills</th><th class="n">Amount</th></tr></thead>
              <tbody>
                @for (c of D.concessions; track c.kind + c.reason) {
                  <tr>
                    <td><strong>{{ c.reason }}</strong></td>
                    <td><span class="ktag" [class]="'ktag k-' + c.kind">{{ kindLabel(c.kind) }}</span></td>
                    <td class="n">{{ c.students }}</td>
                    <td class="n">{{ c.bills }}</td>
                    <td class="n" [class.ok]="c.kind === 'extra' || c.kind === 'fine'"><strong>{{ (c.kind === 'extra' || c.kind === 'fine') ? '+' : '−' }}{{ c.amount | schoolCurrency:'symbol':'1.0-0' }}</strong></td>
                  </tr>
                } @empty { <tr><td colspan="5" class="empty">No discounts or extras yet.</td></tr> }
              </tbody>
            </table>
          </div>
        </section>
      }
    } @else if (error()) {
      <div class="card empty"><app-icon name="alert" [size]="24" /> Couldn't load the numbers. <button class="btn btn-secondary btn-sm" (click)="loadAll()">Try again</button></div>
    } @else {
      <div class="card empty"><div class="loader-sm"></div></div>
    }
  `,
  styles: [`
    :host { display: flex; flex-direction: column; gap: 16px; }
    .card { padding: 0; overflow: hidden; } .pad { padding: 16px; } .pad-x { padding-left: 16px; padding-right: 16px; }
    .ins-filters { display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap; }
    .ins-filters label { display: flex; flex-direction: column; gap: 4px; } .ins-filters label span { font-size: 11.5px; font-weight: 700; color: var(--text-muted); }
    .ins-filters select { min-width: 170px; }
    .icon-btn { width: 38px; height: 38px; border-radius: var(--radius-md); border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
    .icon-btn:hover { color: var(--brand); border-color: var(--brand); }
    .kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
    .kpi { padding: 14px; border-radius: var(--radius-lg); background: var(--bg-surface); border: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .kpi small { font-size: 10.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--text-muted); }
    .kpi strong { font-size: 21px; font-family: var(--font-heading); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .kpi strong.brand { color: var(--brand); } .kpi strong.late { color: color-mix(in srgb, var(--danger-base) 80%, var(--text-primary)); }
    .kpi em { font-style: normal; font-size: 11.5px; color: var(--text-muted); }
    .bar { height: 5px; border-radius: 5px; background: var(--bg-muted); overflow: hidden; } .bar i { display: block; height: 100%; background: var(--grad-brand-accent, var(--brand)); border-radius: 5px; }
    .sh { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 14px; padding-bottom: 12px; flex-wrap: wrap; }
    .sh h3 { margin: 0; font-size: 15px; display: inline-flex; align-items: center; gap: 8px; } .sh h3 app-icon { color: var(--brand); }
    .sh small { color: var(--text-muted); font-size: 12.5px; display: block; }
    .pad .sh { padding-top: 0; }
    .stack { display: flex; height: 16px; border-radius: 999px; overflow: hidden; gap: 3px; background: var(--bg-muted); }
    .stack span { min-width: 6px; }
    .stack-legend { display: flex; gap: 18px; flex-wrap: wrap; margin-top: 10px; font-size: 13px; color: var(--text-secondary); }
    .stack-legend span { display: inline-flex; align-items: center; gap: 6px; } .stack-legend i { width: 10px; height: 10px; border-radius: 3px; } .stack-legend em { color: var(--text-muted); font-style: normal; }
    .seg { display: inline-flex; padding: 3px; gap: 3px; border-radius: var(--radius-md); background: var(--bg-muted); }
    .seg button { border: 0; background: none; padding: 6px 10px; border-radius: var(--radius-sm); font-size: 12px; font-weight: 700; color: var(--text-secondary); cursor: pointer; }
    .seg button.on { background: var(--bg-surface-solid); color: var(--brand); box-shadow: var(--shadow-sm); }
    .tbl-wrap { overflow-x: auto; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
    .tbl th { text-align: left; font-size: 11px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: var(--text-muted); padding: 9px 16px; background: var(--bg-muted); white-space: nowrap; }
    .tbl td { padding: 10px 16px; border-top: 1px solid var(--border-light); vertical-align: middle; }
    .tbl .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .tbl tr.click { cursor: pointer; } .tbl tr.click:hover td { background: var(--brand-softer); }
    .tbl .ok { color: color-mix(in srgb, var(--success-base) 80%, var(--text-primary)); } .tbl .bad, .bad { color: color-mix(in srgb, var(--danger-base) 80%, var(--text-primary)); }
    .tbl .sub { display: block; color: var(--text-muted); font-size: 11.5px; } .mono { font-family: var(--font-mono, monospace); font-size: 12px; } .nowrap { white-space: nowrap; }
    .prog { min-width: 170px; } td.prog { display: flex; align-items: center; gap: 8px; } td.prog b { font-size: 12px; width: 42px; text-align: right; font-variant-numeric: tabular-nums; }
    .pbar { flex: 1; height: 8px; border-radius: 8px; background: var(--bg-muted); overflow: hidden; }
    .pbar i { display: block; height: 100%; border-radius: 8px; background: var(--brand); } .pbar i.low { background: color-mix(in srgb, var(--danger-base) 70%, var(--brand-2)); }
    .tip { display: flex; gap: 6px; align-items: center; margin: 0; padding-top: 10px; padding-bottom: 12px; font-size: 12.5px; color: var(--text-muted); }
    .tbl-wrap + .tip { padding-left: 16px; }
    .db-acts { display: flex; gap: 6px; }
    .db-filters { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; padding-bottom: 12px; }
    .db-filters .date { width: 150px; height: 34px; } .db-filters .to { color: var(--text-muted); font-size: 12.5px; } .db-filters .method { width: auto; min-width: 140px; height: 34px; margin-left: auto; }
    .db-tiles { display: flex; gap: 8px; flex-wrap: wrap; padding-bottom: 14px; }
    .tile { flex: 1 1 140px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--bg-muted); border: 1px solid var(--border-light); display: flex; flex-direction: column; gap: 2px; }
    .tile.main { flex: 1.4 1 190px; background: var(--brand-softer); border-color: color-mix(in srgb, var(--brand) 25%, transparent); }
    .tile small { display: inline-flex; gap: 6px; align-items: center; font-size: 11.5px; font-weight: 700; color: var(--text-muted); } .tile small i { width: 8px; height: 8px; border-radius: 3px; }
    .tile strong { font-size: 17px; font-variant-numeric: tabular-nums; } .tile.main strong { font-size: 20px; color: var(--brand); } .tile em { font-style: normal; font-size: 11.5px; color: var(--text-muted); }
    .days { display: flex; gap: 4px; align-items: flex-end; overflow-x: auto; padding-bottom: 12px; }
    .day { flex: 1 0 26px; max-width: 44px; display: flex; flex-direction: column; align-items: center; gap: 4px; border: 0; background: none; cursor: pointer; padding: 0; }
    .day .col { width: 100%; height: 70px; display: flex; align-items: flex-end; border-radius: 6px; background: var(--bg-muted); overflow: hidden; }
    .day .col i { width: 100%; background: var(--brand); border-radius: 6px 6px 0 0; min-height: 2px; }
    .day:hover .col i { background: var(--brand-2); } .day small { font-size: 10px; color: var(--text-muted); white-space: nowrap; }
    .mtag { display: inline-block; padding: 2px 8px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); font-size: 11.5px; font-weight: 700; }
    .more { display: flex; justify-content: center; padding: 8px; border-top: 1px solid var(--border-light); }
    .empty { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 26px; color: var(--text-muted); text-align: center; }
    .empty.ok { color: var(--success-base); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 10px 16px; border: 0; border-top: 1px solid var(--border-light); background: none; cursor: pointer; text-align: left; color: inherit; }
    .row:hover { background: var(--bg-muted); } .row:hover .go { opacity: 1; }
    .rank { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font-size: 12px; font-weight: 800; background: var(--brand-soft); color: var(--brand); flex-shrink: 0; }
    .rm { flex: 1; min-width: 0; display: flex; flex-direction: column; } .rm small { color: var(--text-muted); font-size: 12px; }
    .go { font-size: 12px; font-weight: 700; color: var(--brand); display: inline-flex; align-items: center; gap: 3px; opacity: .5; }
    .aging { display: flex; flex-direction: column; gap: 12px; padding-bottom: 8px; }
    .ag { display: grid; grid-template-columns: 92px 1fr 110px; gap: 10px; align-items: center; font-size: 13px; }
    .agl { color: var(--text-secondary); font-weight: 600; }
    .agb { height: 12px; border-radius: 12px; background: var(--bg-muted); overflow: hidden; } .agb i { display: block; height: 100%; border-radius: 12px; min-width: 2px; }
    .agv { display: flex; flex-direction: column; align-items: flex-end; } .agv small { color: var(--text-muted); font-size: 11px; }
    .ktag { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 700; background: var(--brand-soft); color: var(--brand); }
    .k-extra, .k-fine { background: color-mix(in srgb, var(--brand-2) 16%, transparent); color: color-mix(in srgb, var(--brand-2) 80%, var(--text-primary)); }
    .k-waiver, .k-waive { background: var(--bg-muted); color: var(--text-secondary); }
    @media (max-width: 1100px) { .kpis { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 860px) { .two { grid-template-columns: 1fr; } .kpis { grid-template-columns: 1fr 1fr; } .db-filters .method { margin-left: 0; } }
  `],
})
export class FeeInsightsDetailComponent implements OnInit {
  private api = inject(ApiService);
  private cur = inject(CurrencyService);
  private printer = inject(BrandedPrintService);
  private activity = inject(FeeActivityService);
  private undoWatch = this.activity.watchUndo(() => this.loadAll());

  @Output() openStudent = new EventEmitter<string>();

  readonly presets: { key: Preset; label: string }[] = [
    { key: 'today', label: 'Today' }, { key: 'yesterday', label: 'Yesterday' }, { key: 'week', label: 'Last 7 days' },
    { key: 'month', label: 'This month' }, { key: 'custom', label: 'Pick dates' },
  ];
  readonly methodKeys = ['cash', 'upi', 'card', 'online', 'cheque'];
  private readonly tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  readonly years = signal<any[]>([]);
  readonly classes = signal<any[]>([]);
  readonly yearId = signal('');
  readonly classId = signal('');
  readonly a = signal<any>(null);
  readonly d = signal<any>(null);
  readonly book = signal<any>(null);
  readonly error = signal(false);
  readonly sort = signal<ClassSort>('name');
  readonly preset = signal<Preset>('today');
  readonly from = signal(this.day(0));
  readonly to = signal(this.day(0));
  readonly method = signal('');
  readonly shown = signal(100);

  readonly groups = computed(() => {
    const g = [...(this.a()?.byGroup || [])];
    if (this.sort() === 'worst') g.sort((x, y) => x.rate - y.rate);
    else if (this.sort() === 'due') g.sort((x, y) => y.outstanding - x.outstanding);
    return g;
  });
  readonly stuTotal = computed(() => { const s = this.d()?.studentsByState; return s ? s.fullyPaid + s.partly + s.notPaid : 0; });
  readonly stuParts = computed(() => {
    const s = this.d()?.studentsByState || { fullyPaid: 0, partly: 0, notPaid: 0 };
    const t = toneColors();
    return [
      { key: 'paid', label: 'fully paid', n: s.fullyPaid, color: t.good },
      { key: 'partly', label: 'partly paid', n: s.partly, color: t.warn },
      { key: 'not', label: 'paid nothing yet', n: s.notPaid, color: t.late },
    ];
  });
  readonly shownReceipts = computed(() => (this.book()?.receipts || []).slice(0, this.shown()));
  private readonly maxDay = computed(() => Math.max(1, ...((this.book()?.days || []).map((x: any) => x.amount))));
  private readonly maxAging = computed(() => Math.max(1, ...((this.a()?.aging || []).map((x: any) => x.amount))));
  readonly agingTip = computed(() => {
    const ag = this.a()?.aging || [];
    const total = ag.reduce((t: number, x: any) => t + x.amount, 0);
    const old = ag.filter((x: any) => x.bucket !== '1–30 days').reduce((t: number, x: any) => t + x.amount, 0);
    if (!total) return '';
    return old > 0 ? `${this.pct(old, total)}% of the late money is more than a month late. These students need a call.` : 'All late money is less than a month late.';
  });

  ngOnInit(): void {
    this.api.get<any>('/academic-years').subscribe({
      next: (r: any) => {
        const ys = r?.data?.data ?? r?.data ?? r; const list = Array.isArray(ys) ? ys : [];
        this.years.set(list);
        this.yearId.set((list.find((y: any) => y.isCurrent) || list[0])?._id || '');
        this.loadAll();
      },
      error: () => this.loadAll(),
    });
    this.api.get<any>('/classes', { limit: 200 }).subscribe({ next: (r: any) => { const c = r?.data?.data ?? r?.data ?? []; this.classes.set(Array.isArray(c) ? c : []); } });
  }

  loadAll(): void {
    this.error.set(false);
    const q: any = { tz: this.tz, months: 12 };
    if (this.yearId()) q.academicYearId = this.yearId();
    if (this.classId()) q.classId = this.classId();
    this.api.get<any>('/fee-analytics', q).subscribe({
      next: (r: any) => this.a.set(r?.data?.summary ? r.data : r?.data?.data ?? null),
      error: () => this.error.set(true),
    });
    const dq: any = {};
    if (this.yearId()) dq.academicYearId = this.yearId();
    if (this.classId()) dq.classId = this.classId();
    this.api.get<any>('/fee-analytics/details', dq).subscribe({ next: (r: any) => this.d.set(r?.data ?? r), error: () => this.d.set(null) });
    this.loadBook();
  }

  loadBook(): void {
    const q: any = { tz: this.tz, from: this.from(), to: this.to() };
    if (this.classId()) q.classId = this.classId();
    if (this.method()) q.method = this.method();
    this.shown.set(100);
    this.api.get<any>('/fee-analytics/daybook', q).subscribe({ next: (r: any) => this.book.set(r?.data ?? r), error: () => this.book.set(null) });
  }

  setPreset(p: Preset): void {
    this.preset.set(p);
    const now = new Date();
    if (p === 'today') { this.from.set(this.day(0)); this.to.set(this.day(0)); }
    if (p === 'yesterday') { this.from.set(this.day(-1)); this.to.set(this.day(-1)); }
    if (p === 'week') { this.from.set(this.day(-6)); this.to.set(this.day(0)); }
    if (p === 'month') { this.from.set(this.ymd(new Date(now.getFullYear(), now.getMonth(), 1))); this.to.set(this.day(0)); }
    if (p !== 'custom') this.loadBook();
  }

  openClass(id: string): void { this.classId.set(id); this.loadAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  rangeText(): string {
    const p = this.preset();
    if (p === 'today') return 'today'; if (p === 'yesterday') return 'yesterday';
    if (p === 'week') return 'in the last 7 days'; if (p === 'month') return 'this month';
    return this.from() === this.to() ? `on ${this.from()}` : `from ${this.from()} to ${this.to()}`;
  }

  printDayBook(): void {
    const B = this.book(); if (!B) return;
    const cls = this.classes().find(c => c._id === this.classId())?.name;
    this.printer.print({
      title: 'Day book',
      subtitle: B.from === B.to ? new Date(B.from + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : `${B.from} to ${B.to}`,
      meta: [
        ...(cls ? [{ label: 'Class', value: cls }] : []),
        ...(this.method() ? [{ label: 'Method', value: this.methodLabel(this.method()) }] : []),
        { label: 'Printed', value: new Date().toLocaleString() },
      ],
      stats: [
        { label: 'Total received', value: this.cur.format(B.total), tone: 'brand' },
        ...B.byMethod.map((m: any) => ({ label: this.methodLabel(m.method), value: this.cur.format(m.amount), tone: 'success' as const })),
      ],
      columns: ['Date & time', 'Receipt', 'Student', 'Class', 'Bill', 'Method', 'Taken by', 'Amount'],
      rows: B.receipts.map((r: any) => [new Date(r.date).toLocaleString(), r.receiptNumber, r.studentName, r.className, r.period, this.methodLabel(r.method) + (r.transactionId ? ` (${r.transactionId})` : ''), r.receivedBy, this.cur.format(r.amount)]),
      extraHtml: '<p style="margin-top:28px;font-size:12px;color:#667">Cash counted: ____________ &nbsp;&nbsp; Difference: ____________ &nbsp;&nbsp; Signature: ____________</p>',
    });
  }

  csvDayBook(): void {
    const B = this.book(); if (!B) return;
    this.printer.downloadCsv(`Day book ${B.from}${B.to !== B.from ? ' to ' + B.to : ''}`,
      ['Date', 'Time', 'Receipt', 'Student', 'Admission no.', 'Class', 'Bill', 'Method', 'Reference', 'Taken by', 'Amount'],
      B.receipts.map((r: any) => { const dt = new Date(r.date); return [r.day, dt.toLocaleTimeString(), r.receiptNumber, r.studentName, r.admissionNumber, r.className, r.period, this.methodLabel(r.method), r.transactionId, r.receivedBy, r.amount]; }),
      `day-book-${B.from}${B.to !== B.from ? '-to-' + B.to : ''}.csv`);
  }

  methodLabel(m: string): string { return METHOD_LABEL[m] || (m ? m[0].toUpperCase() + m.slice(1) : '—'); }
  methodColor(i: number): string { return themePalette(i + 1)[i]; }
  kindLabel(k: string): string { return KIND_LABEL[k] || k; }
  dayPct(v: number): number { return Math.max(3, Math.round((v / this.maxDay()) * 100)); }
  agingPct(v: number): number { return v > 0 ? Math.max(2, Math.round((v / this.maxAging()) * 100)) : 0; }
  agingColor(i: number): string {
    const t = toneColors(); return [t.warn, t.warn, t.late, t.late][i] || t.late;
  }
  pct(n: number, t: number): number { return t > 0 ? Math.round((n / t) * 100) : 0; }
  short(v: number): string { return this.cur.formatShort(v || 0); }
  full(v: number): string { return this.cur.format(v || 0); }
  private day(offset: number): string { const d = new Date(); d.setDate(d.getDate() + offset); return this.ymd(d); }
  private ymd(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
}
