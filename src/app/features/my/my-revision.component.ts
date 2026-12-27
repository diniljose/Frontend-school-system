import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { MyClassStore } from './my-class.store';
import { MyChildPickerComponent } from './my-child-picker.component';
import { MY_STYLES } from './my-shared';

/**
 * A calm plan for the next exam: two short sessions a day at most, Sundays off,
 * a light look the evening before a paper. Nothing is ever marked as missed.
 */
@Component({
  selector: 'app-my-revision',
  standalone: true,
  imports: [IconComponent, MyChildPickerComponent, DatePipe],
  template: `
    <header class="mhead">
      <div><h1>Revision plan</h1>@if (d(); as D) { <p>{{ D.student?.name }}</p> }</div>
      <app-my-child-picker />
    </header>

    @if (d(); as D) {
      @if (!D.exam) {
        <div class="card empty"><span class="ei"><app-icon name="calendar" [size]="24" /></span><b>No exams coming up</b>{{ D.message }}</div>
      } @else {
        <section class="top card">
          <div class="count"><b>{{ D.exam.daysTo }}</b><small>{{ D.exam.daysTo === 1 ? 'day' : 'days' }} to go</small></div>
          <div class="ti">
            <h2>{{ D.exam.name }}</h2>
            <p class="muted">{{ D.exam.startDate | date:'EEE d MMM' }}@if (D.exam.endDate !== D.exam.startDate) { – {{ D.exam.endDate | date:'EEE d MMM' }} }</p>
            <p class="calm">{{ D.message }}</p>
          </div>
          @if (D.totalCount) {
            <div class="ring" [attr.aria-label]="D.doneCount + ' of ' + D.totalCount + ' sessions done'">
              <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" class="bg" /><circle cx="18" cy="18" r="15.5" class="fg" [attr.stroke-dasharray]="(97.4 * D.doneCount / D.totalCount) + ' 97.4'" /></svg>
              <span><b>{{ D.doneCount }}</b>/{{ D.totalCount }}</span>
            </div>
          }
        </section>

        <div class="how">
          <span><app-icon name="clock" [size]="14" /> Two short sessions a day at most</span>
          <span><app-icon name="sparkles" [size]="14" /> Sundays off</span>
          <span><app-icon name="check-circle" [size]="14" /> Tick a session when it’s done</span>
        </div>

        @if (D.subjects?.length) {
          <div class="subs">
            @for (s of D.subjects; track s.key) {
              <span class="sub" [class.care]="s.moreCare"><b>{{ s.name }}</b><small>{{ s.paperDate | date:'EEE d MMM' }} · {{ s.done }}/{{ s.sessions }} done@if (s.moreCare) { · a bit more time }</small></span>
            }
          </div>
        }

        @if (hasPast()) { <button type="button" class="link" (click)="showPast.set(!showPast())">{{ showPast() ? 'Hide earlier days' : 'Show earlier days' }}</button> }
        <ol class="days">
          @for (day of visibleDays(); track day.date) {
            <li class="day card" [attr.data-kind]="day.kind" [class.today]="day.today" [class.past]="day.past">
              <div class="dh">
                <span class="dd"><b>{{ day.date | date:'EEE d' }}</b><small>{{ day.date | date:'MMM' }}</small></span>
                <span class="dk">{{ kindText(day) }}</span>
              </div>
              @if (day.papers?.length) {
                <ul class="items">@for (p of day.papers; track p.subject) { <li class="paper"><app-icon name="file" [size]="15" /> {{ p.subject }}<small>{{ p.startTime }}–{{ p.endTime }}</small></li> }</ul>
              }
              @if (day.sessions?.length) {
                <ul class="items">
                  @for (s of day.sessions; track s.key) {
                    <li>
                      <label class="sess" [class.done]="s.done">
                        <input type="checkbox" [checked]="s.done" [disabled]="busy() === s.key" (change)="tick(s, $any($event.target).checked)" />
                        <span>{{ s.light ? 'Light look over ' + s.subject + ' notes' : s.subject }}<small>{{ s.minutes }} min{{ s.light ? ', then an early night' : '' }}</small></span>
                      </label>
                    </li>
                  }
                </ul>
              }
            </li>
          }
        </ol>
        @if (D.later?.length) {
          <p class="muted small later">After this: @for (e of D.later; track e._id; let last = $last) { {{ e.name }} ({{ e.startDate | date:'d MMM' }}){{ last ? '' : ', ' }} }</p>
        }
      }
    } @else if (loading()) { <div class="sk"></div> }
    @else if (failed()) {
      <div class="card empty"><span class="ei"><app-icon name="info" [size]="24" /></span><b>Couldn’t load the plan</b><button class="btn btn-secondary btn-sm" (click)="load()">Try again</button></div>
    }
  `,
  styles: [MY_STYLES + `
    .top { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; margin-bottom: 12px; }
    .count { display: grid; place-items: center; width: 84px; height: 84px; border-radius: 22px; background: color-mix(in srgb, var(--primary) 9%, var(--bg-surface)); color: var(--primary); }
    .count b { font-size: 30px; line-height: 1; } .count small { font-size: 12px; font-weight: 600; }
    .ti { flex: 1; min-width: 200px; } .ti h2 { margin: 0; font-size: 19px; } .ti p { margin: 2px 0 0; } .calm { color: var(--text-secondary); font-size: 14px; margin-top: 6px !important; }
    .ring { position: relative; width: 72px; height: 72px; } .ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
    .ring circle { fill: none; stroke-width: 3.2; } .ring .bg { stroke: var(--bg-secondary); } .ring .fg { stroke: var(--success-base); stroke-linecap: round; transition: stroke-dasharray .4s ease; }
    .ring span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 13px; color: var(--text-secondary); } .ring b { font-size: 16px; color: var(--text-primary); }
    .how { display: flex; gap: 16px; flex-wrap: wrap; margin: 0 2px 14px; font-size: 13px; color: var(--text-secondary); } .how span { display: inline-flex; align-items: center; gap: 6px; }
    .subs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
    .sub { padding: 8px 12px; border-radius: 12px; border: 1px solid var(--border); background: var(--bg-surface); } .sub b { display: block; font-size: 14px; } .sub small { font-size: 12px; color: var(--text-muted); }
    .sub.care { border-color: color-mix(in srgb, var(--primary) 35%, var(--border)); }
    .link { background: none; border: 0; color: var(--primary); font-weight: 600; cursor: pointer; padding: 0; margin-bottom: 10px; font-size: 13.5px; }
    .days { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; }
    .day { padding: 14px; } .day.today { border-color: var(--primary); box-shadow: inset 0 0 0 1px var(--primary); } .day.past { opacity: .65; }
    .day[data-kind=rest] { background: var(--bg-secondary); } .day[data-kind=exam] { border-color: color-mix(in srgb, var(--primary) 30%, var(--border)); }
    .dh { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
    .dd b { font-size: 15px; } .dd small { margin-left: 4px; color: var(--text-muted); font-size: 12px; } .dk { font-size: 12px; font-weight: 600; color: var(--text-secondary); }
    .items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .paper { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14px; } .paper small { margin-left: auto; color: var(--text-muted); font-weight: 500; }
    .sess { display: flex; gap: 10px; align-items: flex-start; padding: 8px 10px; border-radius: 10px; background: var(--bg-secondary); cursor: pointer; font-size: 14px; }
    .sess input { margin-top: 3px; accent-color: var(--success-base); width: 16px; height: 16px; } .sess small { display: block; font-size: 12px; color: var(--text-muted); }
    .sess.done span { color: var(--text-secondary); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--text-secondary) 50%, transparent); }
    .later { margin-top: 14px; } .small { font-size: 13px; }
    @media (prefers-reduced-motion: reduce) { .ring .fg { transition: none; } }
  `],
})
export class MyRevisionComponent implements OnInit {
  store = inject(MyClassStore);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  d = signal<any | null>(null);
  loading = signal(true);
  failed = signal(false);
  busy = signal('');
  showPast = signal(false);
  private lastFor = '_';
  hasPast = computed(() => (this.d()?.days || []).some((x: any) => x.past && (x.sessions?.length || x.papers?.length)));
  visibleDays = computed(() => (this.d()?.days || []).filter((x: any) => this.showPast() || !x.past));

  constructor() {
    effect(() => { const id = this.store.childId(); if (id !== this.lastFor) { this.lastFor = id; this.load(); } });
  }
  ngOnInit(): void { this.store.load(); }
  load() {
    this.loading.set(true); this.failed.set(false);
    const id = this.store.childId();
    this.api.get<any>('/my-growth/revision', id ? { studentId: id } : {}).subscribe({
      next: (r) => { this.d.set(r?.data ?? r); this.loading.set(false); },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }
  kindText(day: any) {
    if (day.kind === 'rest') return 'Rest day';
    if (day.kind === 'exam') return 'Exam day';
    if (day.kind === 'light') return 'Easy evening';
    return day.today ? 'Today' : day.sessions?.length ? `${day.sessions.length} short ${day.sessions.length === 1 ? 'session' : 'sessions'}` : 'Free';
  }
  tick(s: any, done: boolean) {
    const D = this.d(); if (!D?.exam) return;
    this.busy.set(s.key);
    const id = this.store.childId();
    this.api.put<any>(`/my-growth/revision/${D.exam._id}`, { key: s.key, done, ...(id ? { studentId: id } : {}) }).subscribe({
      next: () => {
        this.busy.set('');
        s.done = done;
        const subs = (D.subjects || []).map((x: any) => x.key === s.subjectId ? { ...x, done: Math.max(0, x.done + (done ? 1 : -1)) } : x);
        this.d.set({ ...D, subjects: subs, doneCount: Math.max(0, D.doneCount + (done ? 1 : -1)) });
      },
      error: (e) => { this.busy.set(''); if (!e?.shownByApp) this.toast.error('Could not save that'); },
    });
  }
}
