import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon.component';
import { MyClassStore } from './my-class.store';
import { MyChildPickerComponent } from './my-child-picker.component';
import { MY_STYLES } from './my-shared';

type Status = 'present' | 'absent' | 'late' | 'leave' | 'half_day' | 'excused' | string;
const LABEL: Record<string, string> = { present: 'Present', absent: 'Absent', late: 'Late', leave: 'On leave', half_day: 'Half day', excused: 'Excused' };

/** The student's own attendance, month by month. */
@Component({
  selector: 'app-my-attendance',
  standalone: true,
  imports: [IconComponent, MyChildPickerComponent, DatePipe],
  template: `
    <header class="mhead">
      <div>
        <h1>{{ auth.userRole() === 'parent' ? 'Attendance' : 'My attendance' }}</h1>
        @if (store.data(); as d) { <p>{{ d.student.name }}@if (store.classLabel(d)) { · {{ store.classLabel(d) }} }</p> }
      </div>
      <app-my-child-picker />
    </header>

    <div class="month">
      <button type="button" class="btn btn-ghost btn-sm" (click)="move(-1)" aria-label="Previous month"><app-icon name="chevron-left" [size]="18" /></button>
      <b>{{ monthStart() | date:'MMMM y' }}</b>
      <button type="button" class="btn btn-ghost btn-sm" (click)="move(1)" [disabled]="isThisMonth()" aria-label="Next month"><app-icon name="chevron-right" [size]="18" /></button>
    </div>

    @if (loading()) { <div class="sk"></div> }
    @else if (!days().length) {
      <div class="card empty"><span class="ei"><app-icon name="clipboard-check" [size]="24" /></span><b>Nothing marked this month</b>Days show here once the class teacher takes attendance.</div>
    } @else {
      <div class="sum">
        <div class="card big"><span>{{ rate() }}%</span><small>Present this month</small></div>
        @for (k of shown(); track k) { <div class="card st" [attr.data-s]="k"><b>{{ count(k) }}</b><small>{{ label(k) }}</small></div> }
      </div>
      <div class="cal card" role="grid" [attr.aria-label]="'Attendance for ' + (monthStart() | date:'MMMM y')">
        @for (w of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']; track w) { <span class="wd" role="columnheader">{{ w }}</span> }
        @for (c of cells(); track $index) {
          @if (c) {
            <span class="cell" role="gridcell" [attr.data-s]="c.status || ''" [class.today]="c.today" [attr.title]="c.status ? label(c.status) : ''">
              {{ c.day }}@if (c.status) { <i class="sr">{{ label(c.status) }}</i> }
            </span>
          } @else { <span class="cell blank"></span> }
        }
      </div>
      <div class="legend">@for (k of ['present','late','absent','leave']; track k) { <span><i [attr.data-s]="k"></i>{{ label(k) }}</span> }</div>
      @if (notes().length) {
        <h2 class="h2">Days to note</h2>
        <ul class="notes card">
          @for (n of notes(); track n.date) { <li><span class="dot" [attr.data-s]="n.status"></span><b>{{ n.date | date:'EEE d MMM' }}</b><span>{{ label(n.status) }}</span>@if (n.remarks) { <span class="muted">· {{ n.remarks }}</span> }</li> }
        </ul>
      }
    }
  `,
  styles: [MY_STYLES + `
    .month { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; } .month b { min-width: 140px; text-align: center; font-size: 16px; }
    .sum { display: flex; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; } .sum .card { flex: 1 1 110px; } .sum .big { flex: 1.6 1 180px; }
    .sum .card { padding: 14px 16px; } .sum small { display: block; color: var(--text-muted); font-size: 12.5px; margin-top: 2px; }
    .big span { font-size: 30px; font-weight: 800; letter-spacing: -0.02em; } .st b { font-size: 22px; }
    [data-s=present] { --c: var(--success-base); } [data-s=late] { --c: var(--warning-base); } [data-s=absent] { --c: var(--danger-base); }
    [data-s=leave], [data-s=excused], [data-s=half_day] { --c: var(--primary); }
    .st b { color: var(--c); }
    .cal { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; padding: 14px; }
    .wd { text-align: center; font-size: 12px; color: var(--text-muted); font-weight: 600; padding-bottom: 4px; }
    .cell { position: relative; display: grid; place-items: center; aspect-ratio: 1.6; border-radius: 10px; font-size: 14px; font-variant-numeric: tabular-nums; background: var(--bg-secondary); color: var(--text-secondary); }
    .cell[data-s]:not([data-s='']) { background: color-mix(in srgb, var(--c) 16%, var(--bg-surface)); color: var(--c); font-weight: 700; }
    .cell.today { outline: 2px solid var(--text-primary); outline-offset: -2px; }
    .cell.blank { background: transparent; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .legend { display: flex; gap: 16px; flex-wrap: wrap; margin: 10px 2px 0; font-size: 13px; color: var(--text-secondary); }
    .legend span { display: inline-flex; align-items: center; gap: 6px; } .legend i { width: 10px; height: 10px; border-radius: 3px; background: var(--c); }
    .h2 { font-size: 17px; margin: 22px 0 10px; }
    .notes { list-style: none; margin: 0; padding: 4px 16px; }
    .notes li { display: flex; align-items: center; gap: 10px; padding: 10px 0; font-size: 14px; } .notes li + li { border-top: 1px solid var(--border); }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--c); }
    @media (max-width: 640px) { .sum .big { flex-basis: 100%; } .cell { aspect-ratio: 1; font-size: 13px; } }
  `],
})
export class MyAttendanceComponent implements OnInit {
  store = inject(MyClassStore);
  auth = inject(AuthService);
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  loading = signal(true);
  monthStart = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  /** one status per school day (the daily register; a subject period only if there is no daily mark) */
  days = signal<{ date: string; status: Status; remarks?: string }[]>([]);
  private lastKey = '';

  constructor() {
    effect(() => { const sid = this.store.data()?.student?._id; const m = this.monthStart(); if (sid) this.load(sid, m); });
  }
  ngOnInit(): void {
    const want = this.route.snapshot.queryParamMap.get('student');
    if (want && this.auth.userRole() === 'parent') this.store.pickChild(want); else this.store.load();
  }
  private iso(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  private load(sid: string, m: Date) {
    const key = sid + this.iso(m); if (key === this.lastKey) return; this.lastKey = key;
    const end = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    this.loading.set(true);
    this.api.get<any>(`/attendance/student/${sid}`, { startDate: this.iso(m), endDate: this.iso(end), limit: 500 }).subscribe({
      next: (res) => {
        const d = res?.data ?? res; const rows: any[] = d?.data ?? d ?? [];
        const byDay = new Map<string, any>();
        for (const r of rows) {
          const k = String(r.date).slice(0, 10); const cur = byDay.get(k);
          if (!cur || (cur.subject && !r.subject)) byDay.set(k, r);
        }
        this.days.set([...byDay.entries()].map(([date, r]) => ({ date, status: r.status, remarks: r.remarks })).sort((a, b) => a.date.localeCompare(b.date)));
        this.loading.set(false);
      },
      error: () => { this.days.set([]); this.loading.set(false); },
    });
  }
  move(n: number) { const m = this.monthStart(); this.monthStart.set(new Date(m.getFullYear(), m.getMonth() + n, 1)); }
  isThisMonth() { const m = this.monthStart(), n = new Date(); return m.getFullYear() === n.getFullYear() && m.getMonth() === n.getMonth(); }
  count(s: string) { return this.days().filter(d => d.status === s).length; }
  shown() { return ['present', 'absent', 'late', 'leave'].filter(k => k === 'present' || k === 'absent' || this.count(k) > 0); }
  rate() { const all = this.days().length; if (!all) return 0; const ok = this.days().filter(d => d.status === 'present' || d.status === 'late').length; return Math.round((ok / all) * 100); }
  label(s: string) { return LABEL[s] || (s ? s.charAt(0).toUpperCase() + s.slice(1) : ''); }
  notes() { return this.days().filter(d => d.status !== 'present'); }
  cells = computed(() => {
    const m = this.monthStart(); const first = (m.getDay() + 6) % 7; const total = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const by = new Map(this.days().map(d => [d.date, d.status])); const today = this.iso(new Date());
    const out: ({ day: number; status: string; today: boolean } | null)[] = Array(first).fill(null);
    for (let i = 1; i <= total; i++) { const k = this.iso(new Date(m.getFullYear(), m.getMonth(), i)); out.push({ day: i, status: by.get(k) || '', today: k === today }); }
    return out;
  });
}
