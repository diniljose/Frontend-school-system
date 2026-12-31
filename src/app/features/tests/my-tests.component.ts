import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { IconComponent } from '../../shared/components/icon.component';
import { MY_STYLES } from '../my/my-shared';
import { MyClassStore } from '../my/my-class.store';
import { MyChildPickerComponent } from '../my/my-child-picker.component';

const STATE: Record<string, { label: string; tone: string }> = {
  open: { label: 'Open now', tone: 'live' }, retake: { label: 'Try again', tone: 'live' }, in_progress: { label: 'Not finished', tone: 'live' },
  upcoming: { label: 'Opens later', tone: 'info' }, done: { label: 'Done', tone: 'good' }, missed: { label: 'Missed', tone: 'muted' },
};

/** The student's online tests: open now, coming up, and done (with marks once released). */
@Component({
  selector: 'app-my-tests',
  standalone: true,
  imports: [RouterLink, DatePipe, IconComponent, MyChildPickerComponent],
  template: `
    <header class="mhead">
      <div><h1>Online tests</h1><p>{{ canTake() ? 'Tests your teachers have set for you' : 'Tests set for ' + (first() || 'your child') + ' and the marks' }}</p></div>
      <app-my-child-picker />
    </header>
    @if (!canTake() && !loading()) { <p class="pnote"><app-icon name="info" [size]="15" /> {{ first() || 'Your child' }} takes these tests from their own student sign-in. You can see what is set and the marks here.</p> }
    @if (loading()) { <div class="sk"></div> }
    @else if (!items().length) {
      <div class="card empty"><span class="ei"><app-icon name="exam" [size]="24" /></span><b>No online tests yet</b>When a teacher sets one, it shows here.</div>
    } @else {
      @for (g of groups(); track g.title) {
        @if (g.items.length) {
          <h2 class="gh">{{ g.title }}</h2>
          <div class="list">
            @for (t of g.items; track t._id) {
              <div class="card t" [attr.data-state]="t.state">
                <div class="tm">
                  <b>{{ t.title }}</b>
                  <small>{{ t.subjectName }} · {{ t.questions }} {{ t.questions === 1 ? 'question' : 'questions' }} · {{ t.maxMarks }} marks@if (t.duration) { · {{ t.duration }} min }</small>
                  <small>
                    @switch (t.state) {
                      @case ('upcoming') { Opens {{ t.opensAt | date:'EEE d MMM, h:mm a' }} }
                      @case ('missed') { Closed {{ t.closesAt | date:'d MMM, h:mm a' }} }
                      @case ('done') { @if (t.result?.waiting) { Submitted. Marks will show here. } @else if (t.result) { {{ canTake() ? 'Your marks' : 'Marks' }}: <b>{{ t.result.score }} / {{ t.result.maxScore }}</b> } }
                      @default { @if (t.closesAt) { Open until {{ t.closesAt | date:'EEE d MMM, h:mm a' }} } }
                    }
                  </small>
                </div>
                <span class="pill" [attr.data-tone]="state(t.state).tone">{{ state(t.state).label }}</span>
                @if (canTake() && (t.state === 'open' || t.state === 'in_progress' || t.state === 'retake')) {
                  <a class="btn btn-primary btn-sm" [routerLink]="['/my-tests', t._id]">{{ t.state === 'in_progress' ? 'Continue' : 'Start' }}</a>
                } @else if (t.result?.attemptId) {
                  <a class="btn btn-secondary btn-sm" [routerLink]="['/my-tests/result', t.result.attemptId]">See answers</a>
                }
              </div>
            }
          </div>
        }
      }
    }
  `,
  styles: [MY_STYLES + `
    .pnote { display: flex; gap: 8px; align-items: center; margin: 0 0 6px; padding: 10px 12px; border-radius: 10px; background: var(--bg-secondary); font-size: 13.5px; color: var(--text-secondary); }
    .gh { font-size: 15px; margin: 18px 0 8px; color: var(--text-secondary); }
    .list { display: flex; flex-direction: column; gap: 8px; }
    .t { display: flex; align-items: center; gap: 14px; padding: 14px 16px; flex-wrap: wrap; }
    .t[data-state=open], .t[data-state=in_progress], .t[data-state=retake] { border-color: color-mix(in srgb, var(--primary) 40%, var(--border)); }
    .tm { flex: 1; min-width: 200px; display: flex; flex-direction: column; gap: 2px; } .tm b { font-size: 15px; } .tm small { font-size: 13px; color: var(--text-secondary); }
    .pill { font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: var(--bg-secondary); color: var(--text-secondary); }
    .pill[data-tone=good] { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .pill[data-tone=live] { background: color-mix(in srgb, var(--primary) 14%, transparent); color: var(--primary); }
    .pill[data-tone=info] { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--warning-base); }
  `],
})
export class MyTestsComponent implements OnInit {
  private api = inject(ApiService);
  store = inject(MyClassStore);
  canTake = signal(true);
  student = signal<any>(null);
  first = () => String(this.student()?.name || '').split(' ')[0];
  private lastFor = '_';
  constructor() { effect(() => { const id = this.store.childId(); if (id !== this.lastFor) { this.lastFor = id; this.fetch(id); } }); }
  items = signal<any[]>([]);
  loading = signal(true);
  state = (s: string) => STATE[s] || { label: s, tone: 'muted' };
  groups = computed(() => {
    const i = this.items();
    return [
      { title: 'Open now', items: i.filter(t => ['open', 'in_progress', 'retake'].includes(t.state)) },
      { title: 'Coming up', items: i.filter(t => t.state === 'upcoming') },
      { title: 'Done', items: i.filter(t => t.state === 'done' || t.state === 'missed') },
    ];
  });
  ngOnInit(): void { this.store.load(); }
  private fetch(id: string) {
    this.loading.set(true);
    this.api.get<any>('/my-tests', id ? { studentId: id } : {}).subscribe({
      next: (r) => { const d = r?.data ?? r; this.items.set(d?.items || []); this.canTake.set(d?.canTake !== false); this.student.set(d?.student || null); this.loading.set(false); },
      error: () => this.loading.set(false),
    });
  }
}
