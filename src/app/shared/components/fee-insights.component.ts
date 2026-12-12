import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartType } from 'chart.js';
import { ApiService } from '../../core/services/api.service';
import { CurrencyService } from '../../core/services/currency.service';
import { SchoolCurrencyPipe } from '../pipes/school-currency.pipe';
import { brandColor, accentColor, mixColor, surfaceColor, themePalette, toneColors } from '../../core/theme/brand-colors';
import { IconComponent } from './icon.component';

type View = 'overview' | 'monthly' | 'class' | 'feetype' | 'method' | 'aging';

interface FeeAnalytics {
  groupedBy: 'class' | 'section';
  summary: {
    billed: number; collected: number; outstanding: number; overdue: number; overdueInvoices: number; overdueStudents: number;
    discount: number; fine: number; invoices: number; students: number; collectionRate: number;
    collectedThisMonth: number; collectedLastMonth: number; monthChange: number | null;
  };
  monthly: { key: string; label: string; collected: number; billed: number; outstanding: number }[];
  byGroup: { id: string; name: string; billed: number; collected: number; outstanding: number; students: number; rate: number }[];
  byComponent: { name: string; billed: number; share: number }[];
  byMethod: { method: string; amount: number; count: number }[];
  aging: { bucket: string; amount: number; count: number }[];
}

/**
 * Dashboard fee panel. All numbers come from /fee-analytics, which aggregates
 * inside the database, so it stays fast for very large schools.
 */
@Component({
  selector: 'app-fee-insights',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BaseChartDirective, SchoolCurrencyPipe, IconComponent],
  template: `
    <div class="card-header fi-head">
      <div class="card-title">
        <span class="title-icon"><app-icon name="wallet" [size]="18" /></span>
        <h3>Fee Collection</h3>
      </div>
      <div class="fi-tools">
        @if (view() === 'class' || classId) {
          <select class="chart-select" [(ngModel)]="classId" (ngModelChange)="load()" aria-label="Class">
            <option value="">All classes</option>
            @for (c of classes; track c._id) { <option [value]="c._id">{{ c.name }}</option> }
          </select>
        }
        <button class="fi-refresh" (click)="load()" title="Refresh" aria-label="Refresh"><app-icon name="refresh" [size]="15" /></button>
      </div>
    </div>

    <div class="fi-views" role="tablist" aria-label="Fee chart view">
      @for (v of views; track v.key) {
        <button role="tab" [class.active]="view() === v.key" [attr.aria-selected]="view() === v.key" (click)="setView(v.key)">
          <app-icon [name]="v.icon" [size]="14" /> {{ v.label }}
        </button>
      }
    </div>

    @if (loading()) {
      <div class="fi-loading"><span class="skeleton"></span><span class="skeleton"></span><span class="skeleton tall"></span></div>
    } @else if (error()) {
      <div class="fi-empty"><app-icon name="alert" [size]="26" /><strong>Couldn't load fee data</strong>
        <button class="btn btn-secondary btn-sm" (click)="load()">Try again</button></div>
    } @else if (!data()?.summary?.invoices) {
      <div class="fi-empty">
        <span class="fi-empty-ico"><app-icon name="wallet" [size]="26" /></span>
        <strong>No fees generated yet</strong>
        <small>Create a fee structure and generate fees to see collection insights here.</small>
        <a class="btn btn-primary btn-sm" routerLink="/fees/structures"><app-icon name="plus" [size]="15" /> Set up fees</a>
      </div>
    } @else {
      <div class="fi-kpis">
        <div class="kpi"><small>Collected</small><strong [title]="full(s().collected)">{{ short(s().collected) }}</strong>
          <span class="bar"><i [style.width.%]="s().collectionRate"></i></span><em [title]="full(s().billed) + ' billed'">{{ s().collectionRate }}% of {{ short(s().billed) }}</em></div>
        <div class="kpi"><small>Outstanding</small><strong class="warn" [title]="full(s().outstanding)">{{ short(s().outstanding) }}</strong>
          <em>{{ s().students }} students billed</em></div>
        <div class="kpi"><small>Overdue</small><strong class="danger" [title]="full(s().overdue)">{{ short(s().overdue) }}</strong>
          <em>{{ s().overdueStudents }} students · {{ s().overdueInvoices }} invoices</em></div>
        <div class="kpi"><small>This month</small><strong class="ok" [title]="full(s().collectedThisMonth)">{{ short(s().collectedThisMonth) }}</strong>
          @if (s().monthChange !== null) {
            <em [class.up]="s().monthChange! >= 0" [class.down]="s().monthChange! < 0">{{ s().monthChange! >= 0 ? '▲' : '▼' }} {{ abs(s().monthChange!) }}% vs last month</em>
          } @else { <em>received</em> }
        </div>
      </div>

      @if (!hasChartData()) {
        <div class="fi-chart"><div class="fi-empty small"><app-icon name="results" [size]="22" /><span>{{ emptyText() }}</span></div></div>
      } @else if (chartType() === 'doughnut') {
        <div class="fi-donut">
          <div class="fi-ring">
            <canvas baseChart type="doughnut" [data]="chartData()" [options]="chartOptions()"></canvas>
            <div class="fi-center"><strong>{{ short(donutTotal()) }}</strong><small>{{ donutCaption() }}</small></div>
          </div>
          <ul class="fi-legend">
            @for (l of legend(); track l.label) {
              <li>
                <i [style.background]="l.color"></i>
                <span class="nm">{{ l.label }}</span>
                <span class="vl" [title]="full(l.value)">{{ short(l.value) }}</span>
                <span class="pc">{{ l.pct }}%</span>
                <span class="track"><b [style.width.%]="l.pct" [style.background]="l.color"></b></span>
              </li>
            }
          </ul>
        </div>
      } @else {
        <div class="fi-chart"><canvas baseChart [type]="chartType()" [data]="chartData()" [options]="chartOptions()"></canvas></div>
      }

      @if (insight()) {
        <div class="fi-insight"><app-icon name="sparkles" [size]="15" /> <span>{{ insight() }}</span></div>
      }
    }
  `,
  styles: [`
    :host { display: flex; flex-direction: column; gap: 12px; }
    .fi-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: 0; padding: 0; border: 0; }
    .card-title { display: flex; align-items: center; gap: 10px; }
    .card-title h3 { margin: 0; font-size: 16px; font-weight: 700; }
    .title-icon { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); }
    .chart-select { height: 32px; padding: 0 28px 0 10px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); background-color: var(--bg-input); color: var(--text-primary); font-size: 12.5px; }
    .fi-tools { display: flex; gap: 6px; align-items: center; }
    .fi-refresh { width: 32px; height: 32px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
    .fi-refresh:hover { color: var(--brand); border-color: var(--brand); }
    .fi-views { display: flex; gap: 4px; flex-wrap: wrap; padding: 3px; border-radius: var(--radius-md); background: var(--bg-muted); border: 1px solid var(--border-light); }
    .fi-views button {
      display: inline-flex; align-items: center; gap: 5px; border: 0; background: transparent; color: var(--text-secondary);
      font-size: 12px; font-weight: 600; padding: 6px 10px; border-radius: calc(var(--radius-md) - 3px); cursor: pointer; white-space: nowrap;
    }
    .fi-views button:hover { color: var(--text-primary); }
    .fi-views button.active { background: var(--bg-surface-solid); color: var(--brand); box-shadow: var(--shadow-sm); }
    .fi-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
    .kpi { padding: 10px 12px; border-radius: var(--radius-md); background: var(--bg-muted); border: 1px solid var(--border-light); display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .kpi small { font-size: 10.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--text-muted); }
    .kpi strong { font-size: 18px; font-family: var(--font-heading); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .kpi strong.ok { color: color-mix(in srgb, var(--success-base) 85%, var(--text-primary)); }
    .kpi strong.warn { color: color-mix(in srgb, var(--warning-base) 75%, var(--text-primary)); }
    .kpi strong.danger { color: color-mix(in srgb, var(--danger-base) 85%, var(--text-primary)); }
    .kpi em { font-style: normal; font-size: 11px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .kpi em.up { color: var(--success-base); } .kpi em.down { color: var(--danger-base); }
    .bar { height: 5px; border-radius: 5px; background: var(--border-color); overflow: hidden; margin: 3px 0 1px; }
    .bar i { display: block; height: 100%; border-radius: 5px; background: var(--grad-brand-accent); }
    .fi-chart { position: relative; height: 260px; }
    .fi-donut { display: grid; grid-template-columns: minmax(180px, 230px) 1fr; gap: 22px; align-items: center; min-height: 230px; }
    .fi-ring { position: relative; height: 220px; }
    .fi-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; pointer-events: none; text-align: center; }
    .fi-center strong { font-family: var(--font-heading); font-size: 22px; font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
    .fi-center small { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--text-muted); }
    .fi-legend { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
    .fi-legend li { display: grid; grid-template-columns: 12px 1fr auto 44px; grid-template-rows: auto 5px; column-gap: 10px; row-gap: 5px; align-items: center; font-size: 13px; }
    .fi-legend i { width: 12px; height: 12px; border-radius: 4px; }
    .fi-legend .nm { color: var(--text-secondary); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .fi-legend .vl { font-weight: 800; font-variant-numeric: tabular-nums; }
    .fi-legend .pc { color: var(--text-muted); font-size: 12px; text-align: right; font-variant-numeric: tabular-nums; }
    .fi-legend .track { grid-column: 2 / -1; height: 5px; border-radius: 5px; background: var(--bg-muted); overflow: hidden; }
    .fi-legend .track b { display: block; height: 100%; border-radius: 5px; opacity: .9; }
    @media (max-width: 640px) { .fi-donut { grid-template-columns: 1fr; } .fi-ring { height: 200px; } }
    .fi-insight { display: flex; gap: 8px; align-items: flex-start; padding: 9px 12px; border-radius: var(--radius-md); font-size: 12.5px; color: var(--text-secondary); background: var(--brand-softer); border: 1px solid color-mix(in srgb, var(--brand) 15%, transparent); }
    .fi-insight app-icon { color: var(--brand); margin-top: 1px; }
    .fi-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 36px 12px; text-align: center; color: var(--text-muted); }
    .fi-empty strong { color: var(--text-primary); }
    .fi-empty.small { height: 100%; padding: 0; flex-direction: row; font-size: 13px; }
    .fi-empty-ico { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); }
    .fi-loading { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .fi-loading .skeleton { height: 56px; border-radius: var(--radius-md); display: block; }
    .fi-loading .tall { grid-column: 1 / -1; height: 220px; }
    @media (max-width: 900px) { .fi-kpis { grid-template-columns: 1fr 1fr; } }
  `],
})
export class FeeInsightsComponent implements OnInit {
  private api = inject(ApiService);
  private currency = inject(CurrencyService);

  readonly views: { key: View; label: string; icon: string }[] = [
    { key: 'overview', label: 'Overview', icon: 'reports' },
    { key: 'monthly', label: 'Monthly', icon: 'trending' },
    { key: 'class', label: 'By class', icon: 'classes' },
    { key: 'feetype', label: 'Fee type', icon: 'layers' },
    { key: 'method', label: 'Payment mode', icon: 'wallet' },
    { key: 'aging', label: 'Overdue age', icon: 'clock' },
  ];
  readonly view = signal<View>((localStorage.getItem('dash:feeView') as View) || 'overview');
  readonly data = signal<FeeAnalytics | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  classes: any[] = [];
  classId = '';

  readonly s = computed(() => this.data()!.summary);

  ngOnInit(): void {
    this.api.get<any>('/classes', { limit: 200 }).subscribe({
      next: (res: any) => { const d = res?.data?.data || res?.data || []; this.classes = Array.isArray(d) ? d : []; },
      error: () => (this.classes = []),
    });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    const params: any = { months: 12, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
    if (this.classId) params.classId = this.classId;
    this.api.get<FeeAnalytics>('/fee-analytics', params).subscribe({
      next: (res: any) => { this.data.set(res?.data?.summary ? res.data : res?.data?.data || null); this.loading.set(false); },
      error: () => { this.error.set(true); this.loading.set(false); },
    });
  }

  setView(v: View): void {
    this.view.set(v);
    localStorage.setItem('dash:feeView', v);
  }

  abs(n: number): number { return Math.abs(n); }
  short(v: number): string { return this.currency.formatShort(v || 0); }
  full(v: number): string { return this.currency.format(v || 0); }

  // ───────── chart building ─────────
  readonly chartType = computed<ChartType>(() => (['overview', 'feetype', 'method'].includes(this.view()) ? 'doughnut' : 'bar'));

  readonly hasChartData = computed(() => {
    const d = this.data();
    if (!d) return false;
    switch (this.view()) {
      case 'overview': return d.summary.billed > 0;
      case 'monthly': return d.monthly.some(m => m.collected || m.billed);
      case 'class': return d.byGroup.length > 0;
      case 'feetype': return d.byComponent.length > 0;
      case 'method': return d.byMethod.length > 0;
      case 'aging': return d.aging.some(a => a.amount > 0);
    }
  });

  readonly emptyText = computed(() => ({
    overview: 'No fees billed yet.',
    monthly: 'No payments or dues in the last 12 months.',
    class: 'No class data yet.',
    feetype: 'Fee heads appear once fees are generated from a structure.',
    method: 'No payments recorded yet.',
    aging: 'Nothing overdue. Great job!',
  } as Record<View, string>)[this.view()]);

  readonly chartData = computed<ChartConfiguration['data']>(() => {
    const d = this.data();
    if (!d) return { labels: [], datasets: [] };
    const brand = brandColor(), accent = accentColor();
    const t = toneColors();
    const gap = surfaceColor();
    const ring = { borderWidth: 3, borderColor: gap, hoverBorderColor: gap, borderRadius: 6, hoverOffset: 4, spacing: 1 };
    const s = d.summary;
    switch (this.view()) {
      case 'overview': {
        const notYetDue = Math.max(0, s.outstanding - s.overdue);
        return {
          labels: ['Collected', 'Due (not late)', 'Overdue'],
          datasets: [{ data: [s.collected, notYetDue, s.overdue], backgroundColor: [t.good, t.waiting, t.late], ...ring }],
        };
      }
      case 'monthly':
        return {
          labels: d.monthly.map(m => m.label),
          datasets: [
            { type: 'bar', label: 'Collected', data: d.monthly.map(m => m.collected), backgroundColor: brand, borderRadius: 6, order: 2 },
            { type: 'line', label: 'Billed (due that month)', data: d.monthly.map(m => m.billed), borderColor: accent, backgroundColor: accent,
              tension: 0.35, pointRadius: 3, borderWidth: 2, order: 1 } as any,
          ],
        };
      case 'class': {
        const rows = [...d.byGroup].slice(0, 20);
        return {
          labels: rows.map(r => r.name),
          datasets: [
            { label: 'Collected', data: rows.map(r => r.collected), backgroundColor: brand, borderRadius: 4, stack: 'fee' },
            { label: 'Outstanding', data: rows.map(r => r.outstanding), backgroundColor: mixColor(accent, gap, 0.45), borderRadius: 4, stack: 'fee' },
          ],
        };
      }
      case 'feetype':
        return {
          labels: d.byComponent.map(c => c.name),
          datasets: [{ data: d.byComponent.map(c => c.billed), backgroundColor: themePalette(d.byComponent.length), ...ring }],
        };
      case 'method':
        return {
          labels: d.byMethod.map(m => this.pretty(m.method)),
          datasets: [{ data: d.byMethod.map(m => m.amount), backgroundColor: themePalette(d.byMethod.length), ...ring }],
        };
      case 'aging':
        return {
          labels: d.aging.map(a => a.bucket),
          datasets: [{ label: 'Overdue amount', data: d.aging.map(a => a.amount),
            backgroundColor: [mixColor(t.warn, gap, 0.35), t.warn, mixColor(t.warn, t.late, 0.6), t.late], borderRadius: 6 }],
        };
    }
  });

  readonly chartOptions = computed<ChartConfiguration['options']>(() => {
    const money = (v: any) => this.currency.formatShort(Number(v) || 0);
    const full = (v: number) => this.currency.format(v);
    const grid = document.documentElement.classList.contains('dark') ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
    const isDoughnut = this.chartType() === 'doughnut';
    const horizontal = this.view() === 'class' && (this.data()?.byGroup.length || 0) > 8;
    const d = this.data();
    return {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: horizontal ? 'y' : 'x',
      cutout: isDoughnut ? '74%' : undefined,
      layout: isDoughnut ? { padding: 6 } : undefined,
      plugins: {
        legend: { display: !isDoughnut, position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, padding: 14 } },
        tooltip: {
          callbacks: {
            label: (ctx: any) => {
              const v = Number(ctx.raw) || 0;
              if (isDoughnut) {
                const total = (ctx.dataset.data as number[]).reduce((a, b) => a + (Number(b) || 0), 0) || 1;
                return ` ${ctx.label}: ${full(v)} (${Math.round((v / total) * 100)}%)`;
              }
              if (this.view() === 'class' && d) {
                const row = d.byGroup[ctx.dataIndex];
                return ` ${ctx.dataset.label}: ${full(v)}${ctx.datasetIndex === 0 && row ? ` · ${row.rate}% collected` : ''}`;
              }
              if (this.view() === 'aging' && d) return ` ${full(v)} · ${d.aging[ctx.dataIndex]?.count || 0} invoices`;
              return ` ${ctx.dataset.label}: ${full(v)}`;
            },
          },
        },
      },
      scales: isDoughnut ? {} : {
        x: { stacked: this.view() === 'class', grid: { display: horizontal, color: grid }, ticks: horizontal ? { callback: money } : {} },
        y: { stacked: this.view() === 'class', beginAtZero: true, grid: { display: !horizontal, color: grid }, ticks: horizontal ? {} : { callback: money } },
      },
    } as any;
  });

  /** Legend rows for the doughnut views (colour, name, amount, share). */
  readonly legend = computed(() => {
    const cd: any = this.chartData();
    const ds = cd?.datasets?.[0];
    if (!ds) return [];
    const vals = (ds.data as number[]).map(v => Number(v) || 0);
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    return (cd.labels as string[]).map((label, i) => ({
      label, value: vals[i], color: (ds.backgroundColor as string[])[i], pct: Math.round((vals[i] / total) * 1000) / 10,
    }));
  });
  readonly donutTotal = computed(() => this.legend().reduce((t, l) => t + l.value, 0));
  readonly donutCaption = computed(() => ({ overview: 'Billed', feetype: 'Billed', method: 'Received' } as Record<string, string>)[this.view()] || 'Total');

  /** One plain-language takeaway for the current view. */
  readonly insight = computed(() => {
    const d = this.data();
    if (!d) return '';
    const f = (v: number) => this.currency.format(v);
    const s = d.summary;
    switch (this.view()) {
      case 'overview':
        return s.overdue > 0
          ? `${s.collectionRate}% collected. ${f(s.overdue)} is overdue from ${s.overdueStudents} student(s). Follow up from Fees → Collect payment.`
          : `${s.collectionRate}% collected and nothing overdue.`;
      case 'monthly': {
        const best = [...d.monthly].sort((a, b) => b.collected - a.collected)[0];
        return best?.collected ? `Best month: ${best.label} with ${f(best.collected)} received.` : '';
      }
      case 'class': {
        const worst = [...d.byGroup].sort((a, b) => b.outstanding - a.outstanding)[0];
        const unit = d.groupedBy === 'section' ? 'Section' : '';
        return worst?.outstanding ? `${unit} ${worst.name} has the most pending: ${f(worst.outstanding)} (${worst.rate}% collected).`.trim() : '';
      }
      case 'feetype': {
        const top = d.byComponent[0];
        return top ? `${top.name} is ${top.share}% of everything billed.` : '';
      }
      case 'method': {
        const total = d.byMethod.reduce((t, m) => t + m.amount, 0) || 1;
        const top = d.byMethod[0];
        return top ? `${Math.round((top.amount / total) * 100)}% of money comes in by ${this.pretty(top.method).toLowerCase()}.` : '';
      }
      case 'aging': {
        const old = d.aging.find(a => a.bucket === '90+ days');
        return old?.amount ? `${f(old.amount)} has been unpaid for more than 90 days.` : '';
      }
    }
  });

  private pretty(v: string): string {
    if (!v || v === 'unrecorded') return 'Not recorded';
    const known: Record<string, string> = { upi: 'UPI', cash: 'Cash', card: 'Card', online: 'Bank / online', cheque: 'Cheque' };
    if (known[v.toLowerCase()]) return known[v.toLowerCase()];
    return v.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}
