import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PA_STYLES, errMsg, fmtMoney } from './platform-ui';

import { ConfirmService } from '../../core/services/confirm.service';
/** Every invoice to schools: who paid, who is late, mark payments. */
@Component({
  selector: 'app-platform-billing',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="pg-head">
      <div><h1>Invoices</h1><p>Made automatically when trials end and each new period starts.</p></div>
      <button class="btn btn-secondary" (click)="run()" [disabled]="busy()"><app-icon name="refresh" [size]="15" /> Run billing now</button>
    </div>
    @if (totals(); as T) {
      <div class="kpis">
        <button class="kpi" (click)="setStatus('due')"><small>Waiting to be paid</small><strong>{{ money(T.due) }}</strong><em>{{ T.dueCount }} invoice{{ T.dueCount === 1 ? '' : 's' }}</em></button>
        <button class="kpi" [class.bad]="T.overdueCount" (click)="setStatus('overdue')"><small>Late</small><strong>{{ money(T.overdue) }}</strong><em>{{ T.overdueCount }} past due date</em></button>
        <button class="kpi" (click)="setStatus('paid')"><small>Paid (all time)</small><strong>{{ money(T.paid) }}</strong></button>
      </div>
    }
    <div class="card panel">
      <div class="panel-h">
        <div class="seg">
          @for (s of filters; track s.k) { <button [class.on]="status() === s.k" (click)="setStatus(s.k)">{{ s.l }}</button> }
        </div>
        <div class="search"><app-icon name="search" [size]="15" /><input [(ngModel)]="q" (keyup.enter)="load(1)" placeholder="Invoice no. or school" aria-label="Search" /></div>
      </div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Invoice</th><th>School</th><th>Period</th><th class="n">Amount</th><th>Status</th><th></th></tr></thead>
          <tbody>
            @for (i of rows(); track i._id) {
              <tr>
                <td><strong>{{ i.number }}</strong><small>{{ i.notes }}</small></td>
                <td>{{ i.schoolName }}<small>{{ i.schoolCode }}</small></td>
                <td>{{ i.periodStart | date:'d MMM y' }} – {{ i.periodEnd | date:'d MMM y' }}</td>
                <td class="n"><strong>{{ money(i.total, i.currency) }}</strong>@if (i.discount) { <small>−{{ money(i.discount, i.currency) }} discount</small> }</td>
                <td>
                  <span class="tag" [class]="'tag ' + st(i)">{{ word(i) }}</span>
                  <small>{{ i.status === 'paid' ? 'paid ' + (i.paidAt | date:'d MMM y') + (i.reference ? ' · ' + i.reference : '') : 'due ' + (i.dueDate | date:'d MMM y') }}</small>
                </td>
                <td class="n">
                  @if (i.status === 'due') {
                    <button class="btn btn-primary btn-sm" (click)="paying.set(i); method = 'bank'; ref = ''">Mark paid</button>
                    <button class="btn btn-ghost btn-sm" (click)="voidIt(i)">Cancel</button>
                  }
                  @if (i.status === 'paid') { <button class="btn btn-ghost btn-sm" (click)="unpay(i)">Undo paid</button> }
                  <button class="btn btn-ghost btn-sm" (click)="print(i)" title="Print"><app-icon name="printer" [size]="14" /></button>
                </td>
              </tr>
            } @empty { <tr><td colspan="6"><div class="empty"><app-icon name="receipt" [size]="28" /><strong>No invoices here</strong><span>Invoices appear when a school's trial ends or a new period starts.</span></div></td></tr> }
          </tbody>
        </table>
      </div>
      @if (pages() > 1) { <div class="pager"><button class="btn btn-secondary btn-sm" [disabled]="page() === 1" (click)="load(page() - 1)">Previous</button><span>{{ page() }} / {{ pages() }}</span><button class="btn btn-secondary btn-sm" [disabled]="page() === pages()" (click)="load(page() + 1)">Next</button></div> }
    </div>

    @if (paying(); as I) {
      <div class="modal-backdrop" (click)="paying.set(null)">
        <div class="modal-content mdl" style="max-width:460px !important" (click)="$event.stopPropagation()">
          <header><div><h2>Mark {{ I.number }} paid</h2><small>{{ I.schoolName }} · {{ money(I.total, I.currency) }}</small></div><button class="close-btn" (click)="paying.set(null)" aria-label="Close"><app-icon name="x" [size]="18" /></button></header>
          <div class="mdl-body">
            <label class="fld"><span>How was it paid?</span><select class="form-select" [(ngModel)]="method"><option value="bank">Bank transfer</option><option value="card">Card</option><option value="upi">UPI</option><option value="cash">Cash</option><option value="cheque">Cheque</option><option value="other">Other</option></select></label>
            <label class="fld"><span>Reference <em>(optional)</em></span><input class="form-input" [(ngModel)]="ref" maxlength="80" placeholder="Transaction ID, cheque no…" /></label>
          </div>
          <footer><button class="btn btn-ghost" (click)="paying.set(null)">Cancel</button><button class="btn btn-primary" (click)="markPaid()" [disabled]="busy()"><app-icon name="check" [size]="15" /> Mark paid</button></footer>
        </div>
      </div>
    }
  `,
  styles: [PA_STYLES, `button.kpi { text-align: left; cursor: pointer; font: inherit; }`],
})
export class PlatformBillingComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly filters = [{ k: '', l: 'All' }, { k: 'due', l: 'Due' }, { k: 'overdue', l: 'Late' }, { k: 'paid', l: 'Paid' }, { k: 'void', l: 'Cancelled' }];
  readonly status = signal('');
  readonly rows = signal<any[]>([]);
  readonly totals = signal<any>(null);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly busy = signal(false);
  readonly paying = signal<any>(null);
  readonly currency = signal('USD');
  q = ''; method = 'bank'; ref = '';

  ngOnInit(): void {
    this.status.set(this.route.snapshot.queryParamMap.get('status') || '');
    this.api.get<any>('/platform/settings').subscribe((r: any) => this.currency.set((r?.data ?? r).currency));
    this.load(1);
  }

  setStatus(s: string): void { this.status.set(s); this.router.navigate([], { queryParams: { status: s || null }, replaceUrl: true }); this.load(1); }

  load(page: number): void {
    const q: any = { page, limit: 25 };
    if (this.status()) q.status = this.status();
    if (this.q.trim()) q.search = this.q.trim();
    this.api.get<any>('/platform/invoices', q).subscribe((r: any) => { const d = r?.data ?? r; this.rows.set(d.data); this.totals.set(d.totals); this.page.set(page); this.pages.set(d.totalPages || 1); });
  }

  markPaid(): void {
    const i = this.paying(); this.busy.set(true);
    this.api.post<any>(`/platform/invoices/${i._id}/paid`, { paymentMethod: this.method, reference: this.ref.trim() }).subscribe({
      next: () => { this.busy.set(false); this.paying.set(null); this.toast.success('Marked paid'); this.load(this.page()); },
      error: e => { this.busy.set(false); this.toast.error('Could not update', errMsg(e)); },
    });
  }
  voidIt(i: any): void {
    const why = prompt(`Cancel invoice ${i.number}? The school won't owe it.\nReason:`, '');
    if (why === null) return;
    this.api.post<any>(`/platform/invoices/${i._id}/void`, { reason: why }).subscribe({ next: () => { this.toast.success('Invoice cancelled'); this.load(this.page()); }, error: e => this.toast.error('Could not cancel', errMsg(e)) });
  }
  async unpay(i: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Mark ${i.number} as not paid again?` }))) return;
    this.api.post<any>(`/platform/invoices/${i._id}/unpaid`, {}).subscribe({ next: () => { this.toast.success('Marked unpaid'); this.load(this.page()); }, error: e => this.toast.error('Could not update', errMsg(e)) });
  }
  run(): void {
    this.busy.set(true);
    this.api.post<any>('/platform/billing/run', {}).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.busy.set(false); this.toast.success('Billing done', `${d.invoices} new invoice(s), ${d.trialsEnded} trial(s) ended`); this.load(1); },
      error: e => { this.busy.set(false); this.toast.error('Billing failed', errMsg(e)); },
    });
  }

  print(i: any): void {
    const esc = (s: any) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const m = (v: number) => esc(this.money(v, i.currency));
    const rows = (i.lines || []).map((l: any) => `<tr><td>${esc(l.label)}</td><td style="text-align:right">${m(l.amount)}</td></tr>`).join('');
    const w = window.open('', '_blank', 'width=800,height=900'); if (!w) return;
    w.document.write(`<!doctype html><html><head><title>${esc(i.number)}</title><style>body{font-family:system-ui,sans-serif;padding:40px;color:#0b2a2c}h1{margin:0}table{width:100%;border-collapse:collapse;margin-top:24px}td,th{padding:10px;border-bottom:1px solid #e3e8ea;text-align:left}.t td{font-weight:800;font-size:18px;border:0}.muted{color:#6b7c80}</style></head><body>
      <h1>Invoice ${esc(i.number)}</h1><p class="muted">${esc(i.schoolName)} (${esc(i.schoolCode)})<br>Period ${new Date(i.periodStart).toLocaleDateString()} – ${new Date(i.periodEnd).toLocaleDateString()}<br>Due ${new Date(i.dueDate).toLocaleDateString()} · Status: ${esc(this.word(i))}</p>
      <table><tr><th>Item</th><th style="text-align:right">Amount</th></tr>${rows}
      ${i.discount ? `<tr><td>Discount</td><td style="text-align:right">−${m(i.discount)}</td></tr>` : ''}${i.tax ? `<tr><td>Tax</td><td style="text-align:right">${m(i.tax)}</td></tr>` : ''}
      <tr class="t"><td>Total</td><td style="text-align:right">${m(i.total)}</td></tr></table><script>window.print()</script></body></html>`);
    w.document.close();
  }

  st(i: any): string { return i.status === 'due' && new Date(i.dueDate) < new Date() ? 'overdue' : i.status; }
  word(i: any): string { return { due: 'Due', overdue: 'Late', paid: 'Paid', void: 'Cancelled' }[this.st(i)] || i.status; }
  money(v: number, c?: string) { return fmtMoney(v, c || this.currency()); }
}
