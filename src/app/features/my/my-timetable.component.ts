import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { IconComponent } from '../../shared/components/icon.component';
import { AuthService } from '../../core/services/auth.service';
import { MyClassStore, MyPeriod } from './my-class.store';
import { MyChildPickerComponent } from './my-child-picker.component';
import { MY_STYLES } from './my-shared';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const toMin = (t: string) => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** The student's own class timetable, one day at a time (today first). */
@Component({
  selector: 'app-my-timetable',
  standalone: true,
  imports: [IconComponent, MyChildPickerComponent],
  template: `
    <header class="mhead">
      <div>
        <h1>{{ auth.userRole() === 'parent' ? 'Timetable' : 'My timetable' }}</h1>
        @if (store.data(); as d) { <p>{{ store.classLabel(d) || 'No class yet' }}@if (d.academicYear) { · {{ d.academicYear.name }} }</p> }
      </div>
      <app-my-child-picker />
    </header>

    @if (store.data(); as d) {
      @if (!d.timetable?.schedule?.length) {
        <div class="card empty"><span class="ei"><app-icon name="clock" [size]="24" /></span><b>No timetable yet</b>The timetable shows here once the school publishes it for {{ store.classLabel(d) || 'the class' }}.</div>
      } @else {
        <div class="days" role="tablist" aria-label="Day">
          @for (day of days(); track day) {
            <button type="button" role="tab" class="day" [class.on]="day === pick()" [attr.aria-selected]="day === pick()" (click)="pick.set(day)">
              {{ short(day) }}@if (day === today) { <i>Today</i> }
            </button>
          }
        </div>
        <ol class="periods card">
          @for (p of periodsOf(pick()); track p.periodNumber + p.startTime) {
            <li [class.brk]="p.isBreak" [class.now]="isNow(p)" [class.done]="isDone(p)">
              <span class="tm">{{ p.startTime }}<small>{{ p.endTime }}</small></span>
              <span class="what">
                @if (p.isBreak) { <b>{{ p.periodName || 'Break' }}</b> }
                @else {
                  <b>{{ p.subject?.name || p.periodName || 'Free period' }}</b>
                  <small>@if (p.teacher?.name) { {{ p.teacher?.name }} }@if (p.room) { · Room {{ p.room }} }</small>
                }
              </span>
              @if (isNow(p)) { <span class="live">Now</span> }
            </li>
          } @empty { <li class="none">No classes on {{ cap(pick()) }}.</li> }
        </ol>
      }
    } @else if (store.failed()) {
      <div class="card empty"><span class="ei"><app-icon name="info" [size]="24" /></span><b>Couldn’t load the timetable</b><button class="btn btn-secondary btn-sm" (click)="store.load(undefined, true)">Try again</button></div>
    } @else {
      <div class="sk"></div>
    }
  `,
  styles: [MY_STYLES + `
    .days { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
    .day { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-surface); color: var(--text-secondary); font-weight: 600; font-size: 14px; cursor: pointer; }
    .day i { font-style: normal; font-size: 11px; font-weight: 700; color: var(--primary); }
    .day.on { background: var(--primary); border-color: var(--primary); color: #fff; } .day.on i { color: #fff; opacity: .85; }
    .day:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
    .periods { list-style: none; margin: 0; padding: 6px; }
    .periods li { display: flex; align-items: center; gap: 16px; padding: 12px 14px; border-radius: 12px; }
    .periods li + li { border-top: 1px solid var(--border); }
    .periods li.now { background: color-mix(in srgb, var(--primary) 8%, var(--bg-surface)); border-top-color: transparent; }
    .periods li.done .what b { color: var(--text-secondary); }
    .periods li.brk { background: var(--bg-secondary); }
    .tm { width: 64px; flex-shrink: 0; font-weight: 700; font-variant-numeric: tabular-nums; }
    .tm small { display: block; font-weight: 500; color: var(--text-muted); font-size: 12px; }
    .what { flex: 1; min-width: 0; } .what b { display: block; font-size: 15px; } .what small { color: var(--text-muted); font-size: 13px; }
    .live { padding: 3px 9px; border-radius: 999px; background: var(--primary); color: #fff; font-size: 11.5px; font-weight: 700; }
    .none { justify-content: center; color: var(--text-muted); padding: 28px !important; }
  `],
})
export class MyTimetableComponent implements OnInit {
  store = inject(MyClassStore);
  auth = inject(AuthService);
  readonly today = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  private chosen = signal('');
  days = computed(() => {
    const have = new Set((this.store.data()?.timetable?.schedule || []).map(p => String(p.day).toLowerCase()));
    return DAYS.filter(d => have.has(d));
  });
  /** today if there are classes today, else the next school day */
  pick = Object.assign(computed(() => {
    const ds = this.days(); const c = this.chosen();
    if (c && ds.includes(c)) return c;
    if (ds.includes(this.today)) return this.today;
    const i = DAYS.indexOf(this.today);
    return ds.find(d => DAYS.indexOf(d) > i) || ds[0] || this.today;
  }), { set: (v: string) => this.chosen.set(v) });

  ngOnInit(): void { this.store.load(); }
  periodsOf(day: string): MyPeriod[] {
    return (this.store.data()?.timetable?.schedule || []).filter(p => String(p.day).toLowerCase() === day)
      .sort((a, b) => toMin(a.startTime) - toMin(b.startTime) || a.periodNumber - b.periodNumber);
  }
  private nowMin() { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); }
  isNow(p: MyPeriod) { return this.pick() === this.today && this.nowMin() >= toMin(p.startTime) && this.nowMin() < toMin(p.endTime); }
  isDone(p: MyPeriod) { return this.pick() === this.today && this.nowMin() >= toMin(p.endTime); }
  short(d: string) { return d.slice(0, 1).toUpperCase() + d.slice(1, 3); }
  cap(d: string) { return d.slice(0, 1).toUpperCase() + d.slice(1); }
}
