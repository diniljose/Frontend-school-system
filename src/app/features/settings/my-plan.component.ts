import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { PlatformPlanService } from '../../core/services/platform-plan.service';
import { IconComponent } from '../../shared/components/icon.component';

/** A school's own plan: trial days, modules on/off, price and invoices. */
@Component({
  selector: 'app-my-plan',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <div class="page-header"><div><h1>Plan & billing</h1><p>What your school has, and what it costs.</p></div></div>
    @if (locked()) {
      <div class="lock card"><app-icon name="shield" [size]="20" /><div><strong>{{ lockedName() }} is not part of your plan.</strong><span>Ask us to add it — you can see the price below.</span></div>@if (contact()) { <a class="btn btn-primary btn-sm" [href]="mail(lockedName())">Ask to add it</a> }</div>
    }
    @if (p(); as P) {
      <div class="top">
        <div class="card hero">
          <small>Your plan</small>
          <h2>{{ P.legacy ? 'All modules' : P.planName }}</h2>
          <span class="tag" [class]="'tag ' + P.status">{{ word(P.status) }}</span>
          @if (P.status === 'trial') {
            <div class="trial"><strong>{{ P.trialDaysLeft }}</strong> day{{ P.trialDaysLeft === 1 ? '' : 's' }} of free trial left <small>(until {{ P.trialEndsAt | date:'d MMM y' }})</small></div>
            <div class="bar"><i [style.width.%]="trialPct()"></i></div>
          }
          @if (P.quote && !P.legacy) {
            <div class="price">{{ money(P.quote.total, P.quote.currency) }}<small> / {{ P.billingCycle === 'yearly' ? 'year' : 'month' }}{{ P.status === 'trial' ? ' after the trial' : '' }}</small></div>
            @if (P.quote.discount) { <small class="muted">includes your {{ P.quote.discountPercent }}% discount</small> }
          }
          @if (P.status === 'trial_ended') { <div class="late"><app-icon name="clock" [size]="16" /> Your free trial has ended. Your data is safe. Contact us to keep using every feature — or ask for a few more days.</div> }
          @if (P.status === 'past_due') { <div class="late"><app-icon name="alert" [size]="16" /> A payment is late. Please pay your open invoice to avoid interruption.</div> }
          @if (contact()) { <a class="btn btn-secondary btn-sm" [href]="mail('')"><app-icon name="mail" [size]="14" /> Contact us about your plan</a> }
        </div>
        <div class="card mods">
          <h3>Modules</h3>
          <ul>
            @for (m of P.catalog; track m.key) {
              <li [class.on]="has(m.key)">
                <span class="mi"><app-icon [name]="has(m.key) ? 'check' : 'shield'" [size]="14" [stroke]="has(m.key) ? 3 : 2" /></span>
                <span class="mn"><strong>{{ m.name }}</strong><small>{{ m.description }}</small></span>
                @if (has(m.key)) {
                  <span class="in">{{ m.core ? 'Included' : P.status === 'trial' && !inPlan(m.key) ? 'Trial only' : 'In your plan' }}</span>
                } @else {
                  <span class="add">{{ money(m.price, P.quote?.currency) }}{{ m.priceType === 'per_student' ? '/student' : '' }}/mo
                    @if (contact()) { <a [href]="mail(m.name)">Add</a> }
                  </span>
                }
              </li>
            }
          </ul>
        </div>
      </div>
      <div class="card inv">
        <h3>Invoices</h3>
        <table class="tbl">
          @for (i of P.invoices; track i._id) {
            <tr>
              <td><strong>{{ i.number }}</strong><small>{{ i.periodStart | date:'d MMM y' }} – {{ i.periodEnd | date:'d MMM y' }}</small></td>
              <td class="n">{{ money(i.total, i.currency) }}</td>
              <td><span class="tag" [class]="'tag ' + st(i)">{{ { due: 'Due', overdue: 'Late', paid: 'Paid' }[st(i)] }}</span></td>
              <td><small>{{ i.status === 'paid' ? 'Paid ' + (i.paidAt | date:'d MMM y') : 'Due ' + (i.dueDate | date:'d MMM y') }}</small></td>
            </tr>
          } @empty { <tr><td class="muted">No invoices yet{{ P.status === 'trial' ? ' — nothing is charged during the free trial' : '' }}.</td></tr> }
        </table>
      </div>
    } @else if (err()) {
      <div class="card empty">This page is for school accounts.</div>
    } @else { <div class="card empty"><div class="loader-sm"></div></div> }
  `,
  styles: [`
    .lock { display: flex; gap: 12px; align-items: center; padding: 14px 16px; margin-bottom: 14px; border-color: color-mix(in srgb, var(--warning-base) 40%, transparent); background: color-mix(in srgb, var(--warning-base) 8%, transparent); }
    .lock > div { flex: 1; } .lock strong { display: block; } .lock span { color: var(--text-muted); font-size: 13px; } .lock app-icon { color: var(--warning-base); }
    .top { display: grid; grid-template-columns: 1fr 1.4fr; gap: 16px; align-items: start; }
    .hero { padding: 20px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; background: linear-gradient(160deg, var(--brand-softer), var(--bg-surface) 60%); }
    .hero > small { font-size: 11px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); }
    .hero h2 { margin: 0; font-size: 28px; letter-spacing: -.03em; }
    .tag { display: inline-flex; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 750; background: var(--bg-muted); }
    .tag.trial { background: var(--brand-soft); color: var(--brand); } .tag.active, .tag.paid { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .tag.past_due, .tag.overdue { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); } .tag.due { background: color-mix(in srgb, var(--warning-base) 16%, transparent); }
    .trial { font-size: 15px; } .trial strong { font-size: 22px; color: var(--brand); } .trial small { color: var(--text-muted); }
    .bar { width: 100%; height: 8px; border-radius: 8px; background: var(--bg-muted); overflow: hidden; } .bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--brand), var(--brand-2)); }
    .price { font-size: 26px; font-weight: 850; font-family: var(--font-heading); } .price small { font-size: 13px; font-weight: 500; color: var(--text-muted); }
    .late { display: flex; gap: 8px; align-items: center; padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, var(--danger-base) 10%, transparent); color: var(--danger-base); font-weight: 600; font-size: 13.5px; }
    .muted { color: var(--text-muted); font-size: 12.5px; }
    .mods { padding: 16px 18px; } .mods h3, .inv h3 { margin: 0 0 10px; font-size: 15px; }
    .mods ul { list-style: none; margin: 0; padding: 0; }
    .mods li { display: flex; gap: 12px; align-items: center; padding: 9px 0; border-top: 1px solid var(--border-light); opacity: .7; } .mods li.on { opacity: 1; }
    .mi { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; flex-shrink: 0; background: var(--bg-muted); color: var(--text-muted); }
    li.on .mi { background: var(--brand); color: var(--on-brand); }
    .mn { flex: 1; min-width: 0; } .mn strong { display: block; font-size: 13.5px; } .mn small { color: var(--text-muted); font-size: 12px; }
    .in { font-size: 12px; color: var(--brand); font-weight: 700; white-space: nowrap; }
    .add { font-size: 12px; color: var(--text-muted); white-space: nowrap; } .add a { margin-left: 6px; color: var(--brand); font-weight: 800; }
    .inv { margin-top: 16px; padding: 16px 18px; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 13.5px; } .tbl td { padding: 9px 6px; border-top: 1px solid var(--border-light); } .tbl small { display: block; color: var(--text-muted); } .n { text-align: right; }
    .empty { padding: 40px; text-align: center; color: var(--text-muted); }
    @media (max-width: 900px) { .top { grid-template-columns: 1fr; } }
  `],
})
export class MyPlanComponent implements OnInit {
  private plans = inject(PlatformPlanService);
  private route = inject(ActivatedRoute);
  readonly p = signal<any>(null);
  readonly err = signal(false);
  readonly contact = signal('');
  readonly locked = signal('');
  readonly lockedName = computed(() => this.p()?.catalog?.find((m: any) => m.key === this.locked())?.name || 'This module');
  readonly trialPct = computed(() => { const P = this.p(); if (!P?.trialDays) return 0; return Math.max(0, Math.min(100, ((P.trialDays - P.trialDaysLeft) / P.trialDays) * 100)); });

  ngOnInit(): void {
    this.locked.set(this.route.snapshot.queryParamMap.get('locked') || '');
    this.plans.loadMine().subscribe(p => (p ? this.p.set(p) : this.err.set(true)));
    this.plans.catalog().subscribe({ next: c => this.contact.set(c.home?.contactEmail || ''), error: () => {} });
  }
  has(k: string): boolean { return (this.p()?.enabledModules || []).includes(k); }
  inPlan(k: string): boolean { return (this.p()?.modules || []).includes(k); }
  st(i: any): string { return i.status === 'due' && new Date(i.dueDate) < new Date() ? 'overdue' : i.status; }
  word(s: string): string { return ({ trial: 'Free trial', trial_ended: 'Trial ended', active: 'Active', past_due: 'Payment late', suspended: 'Suspended', cancelled: 'Cancelled', pending: 'Starting' } as any)[s] || s; }
  mail(mod: string): string { return `mailto:${this.contact()}?subject=${encodeURIComponent(mod ? 'Please add ' + mod + ' to our plan' : 'Our school plan')}`; }
  money(v: number, c = 'USD'): string { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: c, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v || 0); } catch { return `${c} ${v}`; } }
}
