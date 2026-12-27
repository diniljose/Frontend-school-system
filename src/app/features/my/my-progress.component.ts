import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { MyClassStore } from './my-class.store';
import { MyChildPickerComponent } from './my-child-picker.component';
import { MY_STYLES } from './my-shared';

/**
 * How the child is doing, from published marks only, in kind words.
 * One shared family sign-in reads it, so it talks about the child by name.
 */
@Component({
  selector: 'app-my-progress',
  standalone: true,
  imports: [IconComponent, MyChildPickerComponent, FormsModule],
  template: `
    <header class="mhead">
      <div>
        <h1>{{ name() ? name() + '’s progress' : 'Progress' }}</h1>
        @if (d(); as D) { <p>@if (D.academicYear) { {{ D.academicYear.name }} · }From published marks</p> }
      </div>
      <app-my-child-picker />
    </header>

    @if (d(); as D) {
      @if (!D.hasResults) {
        <div class="card empty"><span class="ei"><app-icon name="trending-up" [size]="24" /></span><b>Nothing to show yet</b>{{ D.message }}</div>
      } @else {
        <section class="hero card">
          <p class="hl">{{ D.headline }}</p>
          <div class="facts">
            <span><b>{{ D.summary.latest }}%</b><small>{{ D.summary.latestExam }}</small></span>
            @if (D.summary.change !== null) { <span><b [class.up]="D.summary.change > 0">{{ D.summary.change > 0 ? '+' : '' }}{{ D.summary.change }}</b><small>since {{ D.summary.previousExam }}</small></span> }
            <span><b>{{ D.summary.passed }}/{{ D.summary.total }}</b><small>subjects passed</small></span>
            @if (D.attendance) { <span><b>{{ D.attendance.percent }}%</b><small>attendance</small></span> }
            @if (D.summary.standing) { <span><b class="sm">{{ D.summary.standing }}</b><small>in the class</small></span> }
          </div>
        </section>
      }

      <!-- goals -->
      @if (D.goals?.subjects?.length) {
        <section class="block">
          <div class="bh"><h2>Goals for {{ D.goals.yearName || 'this year' }}</h2><span class="muted small">Set a goal for a subject to see what the next exams need.</span></div>
          <div class="goals">
            @for (g of D.goals.subjects; track g.subjectId) {
              <article class="card goal" [attr.data-state]="g.need?.state || ''">
                <div class="gh">
                  <b>{{ g.name }}</b>
                  <span class="muted small">@if (g.current !== null) { {{ g.current }}% so far } @else { No marks yet }</span>
                </div>
                @if (editing() === g.subjectId) {
                  <div class="set">
                    <label>Goal <input type="number" min="1" max="100" class="form-input" [(ngModel)]="draft" name="goal" [attr.aria-label]="'Goal for ' + g.name" />%</label>
                    <button type="button" class="btn btn-primary btn-sm" [disabled]="saving()" (click)="saveGoal(g)">Save</button>
                    <button type="button" class="btn btn-ghost btn-sm" (click)="editing.set('')">Cancel</button>
                    @if (g.target !== null) { <button type="button" class="btn btn-ghost btn-sm" (click)="clearGoal(g)">Remove goal</button> }
                  </div>
                } @else if (g.target !== null) {
                  <div class="tg"><span class="gl">Goal <b>{{ g.target }}%</b></span><button type="button" class="link" (click)="edit(g)">Change</button></div>
                  @if (g.need; as N) {
                    <p class="need"><span class="dot"></span>{{ N.text }}</p>
                    @if (N.papers?.length > 1) {
                      <ul class="papers">@for (p of N.papers; track p.exam + p.date) { <li>{{ p.exam }}: about {{ p.marks }} / {{ p.maxMarks }}</li> }</ul>
                    }
                  }
                } @else {
                  <div class="tg"><span class="muted small">No goal yet</span><button type="button" class="btn btn-secondary btn-sm" (click)="edit(g)">Set a goal</button></div>
                }
              </article>
            }
          </div>
          <p class="muted small note">Worked out by adding up the marks of every exam this year. The school may weigh exams differently.</p>
        </section>
      }

      @if (D.hasResults) {
        <section class="block">
          <div class="bh"><h2>Subjects</h2><span class="legend"><i class="me"></i> {{ name() }} <i class="cl"></i> class average</span></div>
          <div class="subs card">
            @for (s of D.subjects; track s.id) {
              <button type="button" class="srow" (click)="open.set(open() === s.id ? '' : s.id)" [attr.aria-expanded]="open() === s.id">
                <span class="sn"><b>{{ s.name }}</b><small [attr.data-s]="s.status">{{ s.label }}</small></span>
                <span class="track"><i class="fill" [attr.data-s]="s.status" [style.width.%]="s.recent"></i>@if (s.classAvg !== null) { <i class="avg" [style.left.%]="s.classAvg"></i> }</span>
                <span class="sv"><b>{{ s.recent }}%</b><small>{{ trendWords[s.trend] }}</small></span>
              </button>
              @if (open() === s.id) {
                <div class="hist">
                  @for (h of s.history; track h.name) {
                    <div class="hi"><span>{{ h.name }}<small>{{ h.month }}</small></span><span class="bar"><i [style.width.%]="h.pct"></i></span><b>{{ h.pct }}%</b></div>
                  }
                  <p class="muted small">Best {{ s.best }}% over {{ s.exams }} {{ s.exams === 1 ? 'exam' : 'exams' }}.</p>
                </div>
              }
            }
          </div>
        </section>

        @if (D.tips?.length) {
          <section class="block">
            <div class="bh"><h2>Ideas to try</h2></div>
            <ul class="tips card">@for (t of D.tips; track t) { <li><app-icon name="sparkles" [size]="15" />{{ t }}</li> }</ul>
          </section>
        }

        @if (D.careers?.length) {
          <section class="block">
            <div class="bh"><h2>Paths that could suit {{ name() }}</h2><span class="muted small">From strengths so far. Interests matter just as much.</span></div>
            <div class="careers">
              @for (c of D.careers; track c.title) {
                <article class="card career">
                  <div class="ch"><span class="ci"><app-icon [name]="c.icon" [size]="17" /></span><b>{{ c.title }}</b><span class="lv">{{ c.level }}</span></div>
                  @if (c.why) { <p class="muted small">{{ c.why }}</p> }
                  <p class="small"><b>Study:</b> {{ c.study }}</p>
                  <div class="paths">@for (p of c.paths; track p) { <i>{{ p }}</i> }</div>
                </article>
              }
            </div>
          </section>
        }
      }
    } @else if (loading()) { <div class="sk"></div><div class="sk"></div> }
    @else if (failed()) {
      <div class="card empty"><span class="ei"><app-icon name="info" [size]="24" /></span><b>Couldn’t load progress</b><button class="btn btn-secondary btn-sm" (click)="load()">Try again</button></div>
    }
  `,
  styles: [MY_STYLES + `
    .sk + .sk { margin-top: 12px; }
    .hero { margin-bottom: 18px; } .hl { margin: 0 0 14px; font-size: 18px; font-weight: 600; line-height: 1.4; }
    .facts { display: flex; gap: 10px; flex-wrap: wrap; } .facts span { flex: 1 1 120px; padding: 10px 12px; border-radius: 12px; background: var(--bg-secondary); }
    .facts b { display: block; font-size: 20px; } .facts b.sm { font-size: 15px; } .facts b.up { color: var(--success-base); } .facts small { color: var(--text-muted); font-size: 12px; }
    .block { margin-bottom: 22px; } .bh { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; } .bh h2 { margin: 0; font-size: 17px; }
    .small { font-size: 13px; } .note { margin: 8px 2px 0; }
    .goals { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
    .goal { display: flex; flex-direction: column; gap: 10px; padding: 16px; }
    .gh { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; } .gh b { font-size: 15.5px; }
    .tg { display: flex; justify-content: space-between; align-items: center; gap: 8px; } .gl b { font-size: 18px; }
    .set { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; } .set label { display: flex; align-items: center; gap: 6px; font-size: 14px; } .set input { width: 76px; }
    .need { display: flex; gap: 8px; align-items: flex-start; margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--bg-secondary); font-size: 13.5px; line-height: 1.45; }
    .need .dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; flex-shrink: 0; background: var(--primary); }
    [data-state=safe] .need .dot, [data-state=reached] .need .dot { background: var(--success-base); }
    [data-state=stretch] .need .dot, [data-state=too_high] .need .dot { background: var(--warning-base); }
    .papers { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); }
    .link { background: none; border: 0; color: var(--primary); font-weight: 600; cursor: pointer; padding: 0; font-size: 13.5px; }
    .legend { display: flex; gap: 6px; align-items: center; font-size: 12.5px; color: var(--text-muted); }
    .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; } .legend .me { background: var(--primary); } .legend .cl { width: 2px; height: 12px; background: var(--text-primary); margin-left: 8px; }
    .subs { padding: 6px; }
    .srow { display: grid; grid-template-columns: minmax(130px, 1fr) 2fr 90px; gap: 14px; align-items: center; width: 100%; padding: 12px; border: 0; border-radius: 10px; background: none; text-align: left; color: inherit; font: inherit; cursor: pointer; }
    .srow:hover { background: var(--bg-secondary); } .srow:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
    .sn b { display: block; font-size: 14.5px; } .sn small { font-size: 12.5px; color: var(--text-secondary); }
    .sn small[data-s=strength] { color: var(--success-base); } .sn small[data-s=support] { color: var(--warning-base); }
    .track { position: relative; height: 10px; border-radius: 99px; background: var(--bg-secondary); }
    .track .fill { position: absolute; inset: 0 auto 0 0; border-radius: 99px; background: var(--primary); }
    .track .fill[data-s=support] { background: var(--warning-base); } .track .fill[data-s=strength] { background: var(--success-base); }
    .track .avg { position: absolute; top: -3px; width: 2px; height: 16px; background: var(--text-primary); border-radius: 2px; }
    .sv { text-align: right; } .sv b { display: block; font-size: 16px; } .sv small { font-size: 12px; color: var(--text-muted); }
    .hist { padding: 4px 12px 12px; } .hi { display: grid; grid-template-columns: 150px 1fr 52px; gap: 10px; align-items: center; padding: 5px 0; font-size: 13.5px; }
    .hi small { display: block; color: var(--text-muted); font-size: 11.5px; } .hi .bar { height: 6px; border-radius: 99px; background: var(--bg-secondary); } .hi .bar i { display: block; height: 100%; border-radius: 99px; background: var(--primary); opacity: .75; }
    .hi b { text-align: right; font-variant-numeric: tabular-nums; }
    .tips { list-style: none; margin: 0; padding: 6px 16px; } .tips li { display: flex; gap: 10px; align-items: flex-start; padding: 10px 0; font-size: 14px; line-height: 1.45; } .tips li + li { border-top: 1px solid var(--border); } .tips app-icon { color: var(--primary); margin-top: 2px; }
    .careers { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
    .career p { margin: 8px 0 0; } .ch { display: flex; align-items: center; gap: 10px; } .ch b { flex: 1; font-size: 15px; }
    .ci { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px; background: color-mix(in srgb, var(--primary) 10%, var(--bg-surface)); color: var(--primary); }
    .lv { font-size: 12px; font-weight: 700; color: var(--primary); }
    .paths { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; } .paths i { font-style: normal; font-size: 12.5px; padding: 3px 9px; border-radius: 999px; background: var(--bg-secondary); }
    @media (max-width: 640px) { .srow { grid-template-columns: 1fr 70px; } .track { grid-column: 1 / -1; grid-row: 2; } .hi { grid-template-columns: 110px 1fr 48px; } }
  `],
})
export class MyProgressComponent implements OnInit {
  store = inject(MyClassStore);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  d = signal<any | null>(null);
  loading = signal(true);
  failed = signal(false);
  open = signal('');
  editing = signal('');
  saving = signal(false);
  draft: number | null = null;
  trendWords: Record<string, string> = { up: 'Improving', down: 'A little lower', steady: 'Steady', new: 'First marks' };
  private lastFor = '_';

  constructor() {
    effect(() => { const id = this.store.childId(); if (id !== this.lastFor) { this.lastFor = id; this.load(); } });
  }
  ngOnInit(): void { this.store.load(); }
  name() { return this.d()?.student?.firstName || ''; }
  load() {
    this.loading.set(true); this.failed.set(false);
    const id = this.store.childId();
    this.api.get<any>('/my-growth/progress', id ? { studentId: id } : {}).subscribe({
      next: (r) => { this.d.set(r?.data ?? r); this.loading.set(false); },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }
  edit(g: any) { this.draft = g.target ?? g.suggested; this.editing.set(g.subjectId); }
  private put(g: any, target: number | null) {
    this.saving.set(true);
    const id = this.store.childId();
    this.api.put<any>('/my-growth/goals', { subjectId: g.subjectId, ...(target !== null ? { target } : {}), ...(id ? { studentId: id } : {}) }).subscribe({
      next: () => { this.saving.set(false); this.editing.set(''); this.load(); },
      error: (e) => { this.saving.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not save the goal'); },
    });
  }
  saveGoal(g: any) {
    const t = Math.round(Number(this.draft));
    if (!Number.isFinite(t) || t < 1 || t > 100) { this.toast.error('A goal is a percentage from 1 to 100'); return; }
    this.put(g, t);
  }
  clearGoal(g: any) { this.put(g, null); }
}
