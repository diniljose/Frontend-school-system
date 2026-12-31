import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { TestImgDirective } from './test-media';

interface Ans { choice?: string[]; bool?: boolean; text?: string[] }

/**
 * Taking an online test. The server keeps the clock and the answers; this page saves each answer
 * a moment after it changes, shows the time left, and hands the test in when time is up.
 */
@Component({
  selector: 'app-take-test',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, IconComponent, TestImgDirective],
  template: `
    @if (result(); as R) {
      <section class="done card">
        <span class="big"><app-icon name="check-circle" [size]="34" /></span>
        <h1>{{ R.title }}</h1>
        @if (R.waiting) {
          <p>Submitted{{ R.autoSubmitted ? ' automatically when the time ran out' : '' }}. {{ R.message }}</p>
        } @else {
          <p class="score"><b>{{ R.score }}</b> / {{ R.maxScore }} marks</p>
          @if (R.pending) { <p class="muted">Some written answers are still being marked.</p> }
        }
        <a routerLink="/my-tests" class="btn btn-secondary">Back to my tests</a>
      </section>
      @if (R.items?.length) {
        <section class="review">
          @for (q of R.items; track q.item; let i = $index) {
            <div class="card rq">
              <div class="rqh"><b>{{ i + 1 }}.</b><span>{{ q.text }}</span><em>{{ q.marks ?? '?' }} / {{ q.outOf }}</em></div>
              @if (q.type === 'mcq') {
                <ul class="ro">@for (o of q.options; track o.id) { <li [class.mine]="(q.yours?.choice || []).includes(o.id)" [class.right]="o.correct">{{ o.text }}@if ((q.yours?.choice || []).includes(o.id)) { <small> · your answer</small> }</li> }</ul>
              } @else if (q.type === 'true_false') {
                <p class="ra">Your answer: <b>{{ q.yours?.bool === true ? 'True' : q.yours?.bool === false ? 'False' : 'none' }}</b>@if (q.answerBool !== undefined) { · right answer {{ q.answerBool ? 'True' : 'False' }} }</p>
              } @else {
                <p class="ra">Your answer: <b>{{ (q.yours?.text || []).join(', ') || 'none' }}</b>@if (q.accepted?.length) { · right answer {{ q.accepted[0] }} }</p>
              }
              @if (q.feedback) { <p class="fb"><app-icon name="edit" [size]="13" /> {{ q.feedback }}</p> }
            </div>
          }
        </section>
      }
    }
    @if (t(); as T) {
      <!-- while the test runs it fills the whole screen, above the app's menus -->
      <div class="focus"><div class="fin">
      <header class="tb">
        <div class="tt"><b>{{ T.title }}</b><small>{{ answeredCount() }} of {{ total() }} answered</small></div>
        <span class="sv" [attr.data-s]="saveState()" role="status" aria-live="polite">
          @switch (saveState()) { @case ('saving') { Saving… } @case ('saved') { <app-icon name="check" [size]="13" /> Saved } @case ('offline') { Not saved yet, retrying } @default { } }
        </span>
        @if (T.deadline) {
          <span class="timer" [attr.data-t]="timeTone()" role="timer" [attr.aria-label]="'Time left ' + timeLeftText()"><app-icon name="clock" [size]="15" /> {{ timeLeftText() }}</span>
        }
        <button type="button" class="btn btn-primary btn-sm" (click)="askSubmit()" [disabled]="submitting()">Submit</button>
      </header>

      @if (leftWarn()) {
        <div class="leftw" role="alert"><app-icon name="alert" [size]="16" /> You left the test screen. @if (T.settings.leaveLimit) { If you leave {{ T.settings.leaveLimit - leaves() }} more {{ T.settings.leaveLimit - leaves() === 1 ? 'time' : 'times' }}, your test will be submitted automatically. } @else { Your teacher can see this. } <button type="button" class="link" (click)="leftWarn.set(false)">OK</button></div>
      }

      <nav class="nav" aria-label="Questions">
        @for (id of order(); track id; let i = $index) {
          <a [href]="'#tq-' + id" (click)="go($event, id)" [class.on]="answered(id)" [attr.aria-label]="'Question ' + (i + 1) + (answered(id) ? ', answered' : '')">{{ i + 1 }}</a>
        }
      </nav>

      @if (T.instructions) { <p class="instr card">{{ T.instructions }}</p> }

      @for (part of T.parts; track $index; let pi = $index) {
        @if (part.title) { <h2 class="pt">{{ part.title }}</h2> }
        @if (part.instructions) { <p class="pi">{{ part.instructions }}</p> }
        @for (q of part.items; track q._id) {
          <section class="card q" [id]="'tq-' + q._id" [class.ans]="answered(q._id)">
            <div class="qh"><b>{{ num(q._id) }}.</b><span class="qt">{{ q.type === 'fill_blank' ? '' : q.text }}</span><em>{{ q.marks }} {{ q.marks === 1 ? 'mark' : 'marks' }}</em></div>
            @if (q.image) { <img class="qimg" [appTestImg]="q.image" [attempt]="T.attemptId" alt="Picture for this question" /> }
            @switch (q.type) {
              @case ('mcq') {
                @if (q.multi) { <p class="hint">Choose all that are right.</p> }
                <div class="opts" [attr.role]="q.multi ? 'group' : 'radiogroup'">
                  @for (o of q.options; track o.id; let i = $index) {
                    <label class="opt" [class.on]="picked(q._id, o.id)">
                      <input [type]="q.multi ? 'checkbox' : 'radio'" [name]="'o-' + q._id" [checked]="picked(q._id, o.id)" (change)="pick(q, o.id)" />
                      <span class="ol">{{ letter(i) }}</span>
                      <span class="otx">{{ o.text }}@if (o.image) { <img [appTestImg]="o.image" [attempt]="T.attemptId" alt="" /> }</span>
                    </label>
                  }
                </div>
              }
              @case ('true_false') {
                <div class="tf" role="radiogroup">
                  <button type="button" role="radio" [attr.aria-checked]="a(q._id).bool === true" [class.on]="a(q._id).bool === true" (click)="setBool(q._id, true)">True</button>
                  <button type="button" role="radio" [attr.aria-checked]="a(q._id).bool === false" [class.on]="a(q._id).bool === false" (click)="setBool(q._id, false)">False</button>
                </div>
              }
              @case ('fill_blank') {
                <p class="fill">
                  @for (seg of segments(q.text); track $index; let si = $index) {
                    <span>{{ seg }}</span>
                    @if (si < segments(q.text).length - 1) {
                      <input class="form-input blank" [ngModel]="textAt(q._id, si)" (ngModelChange)="setText(q._id, si, $event)" [attr.aria-label]="'Blank ' + (si + 1)" autocomplete="off" spellcheck="false" />
                    }
                  }
                </p>
              }
              @case ('short') {
                <input class="form-input" [ngModel]="textAt(q._id, 0)" (ngModelChange)="setText(q._id, 0, $event)" placeholder="Your answer" aria-label="Your answer" autocomplete="off" />
              }
              @case ('long') {
                <textarea class="form-input" rows="6" [ngModel]="textAt(q._id, 0)" (ngModelChange)="setText(q._id, 0, $event)" placeholder="Write your answer" aria-label="Your answer"></textarea>
                <small class="wc">{{ words(textAt(q._id, 0)) }} words@if (q.words) { · about {{ q.words }} expected }</small>
              }
            }
          </section>
        }
      }
      <div class="end"><button type="button" class="btn btn-primary" (click)="askSubmit()" [disabled]="submitting()">Submit my test</button></div>

      @if (confirmOpen()) {
        <div class="dlg-bg" (click)="confirmOpen.set(false)">
          <div class="dlg card" role="dialog" aria-modal="true" aria-labelledby="dlgt" (click)="$event.stopPropagation()">
            <h2 id="dlgt">Submit your test?</h2>
            @if (total() - answeredCount() > 0) { <p>{{ total() - answeredCount() }} {{ total() - answeredCount() === 1 ? 'question has' : 'questions have' }} no answer yet.</p> } @else { <p>You have answered every question.</p> }
            <p class="muted">After handing in you cannot change your answers.</p>
            <div class="da"><button type="button" class="btn btn-secondary" (click)="confirmOpen.set(false)">Keep working</button><button type="button" class="btn btn-primary" (click)="submit(false)" [disabled]="submitting()">Submit</button></div>
          </div>
        </div>
      }
      </div></div>
    }
    @if (intro(); as I) {
      <section class="intro card">
        <h1>{{ I.title }}</h1>
        <p class="muted">{{ I.subjectName }} · {{ I.questions }} {{ I.questions === 1 ? 'question' : 'questions' }} · {{ I.maxMarks }} marks</p>
        <ul class="rules">
          @if (I.duration) { <li><app-icon name="clock" [size]="16" /> You have <b>{{ I.duration }} minutes</b> once you start. The test is submitted automatically when the time is up.</li> }
          <li><app-icon name="save" [size]="16" /> Your answers are saved as you go. If the page closes, open it again to continue.</li>
          <li><app-icon name="eye-off" [size]="16" /> Stay on this screen until you submit. Leaving it is noted.</li>
          @if (I.closesAt) { <li><app-icon name="calendar" [size]="16" /> Open until {{ I.closesAt | date:'EEE d MMM, h:mm a' }}.</li> }
        </ul>
        <button type="button" class="btn btn-primary btn-lg" (click)="start()" [disabled]="starting()">{{ I.state === 'in_progress' ? 'Continue the test' : 'Start the test' }}</button>
        <a routerLink="/my-tests" class="btn btn-ghost">Not now</a>
      </section>
    }
    @if (error()) {
      <div class="card intro"><b>{{ error() }}</b><a routerLink="/my-tests" class="btn btn-secondary">Back to my tests</a></div>
    } @else if (!result() && !t() && !intro()) { <div class="card intro">Loading…</div> }
  `,
  styles: [`
    :host { display: block; max-width: 780px; margin: 0 auto; padding-bottom: 80px; }
    .card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 18px; }
    .muted { color: var(--text-muted); }
    .intro { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 28px; margin-top: 12px; }
    .intro h1 { margin: 0; font-size: 24px; }
    .rules { list-style: none; margin: 4px 0; padding: 0; display: flex; flex-direction: column; gap: 10px; font-size: 14.5px; }
    .rules li { display: flex; gap: 10px; align-items: flex-start; line-height: 1.45; } .rules app-icon { color: var(--primary); margin-top: 2px; }
    .btn-lg { padding: 12px 24px; font-size: 15.5px; }
    .focus { position: fixed; inset: 0; z-index: 1500; overflow-y: auto; overscroll-behavior: contain; background: var(--bg-primary, var(--bg-body, #f4f6f8)); padding: 10px 12px 80px; }
    .fin { max-width: 780px; margin: 0 auto; }
    .tb { position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: 12px; padding: 10px 14px; margin: 0 -4px 10px; border-radius: 14px;
      background: var(--bg-surface-solid, var(--bg-surface)); border: 1px solid var(--border); box-shadow: 0 6px 18px -12px rgba(0,0,0,.3); flex-wrap: wrap; }
    .tt { flex: 1; min-width: 140px; display: flex; flex-direction: column; } .tt b { font-size: 15px; } .tt small { font-size: 12.5px; color: var(--text-secondary); }
    .sv { font-size: 12.5px; color: var(--text-muted); display: inline-flex; gap: 4px; align-items: center; } .sv[data-s=offline] { color: var(--warning-base); font-weight: 600; }
    .timer { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; font-variant-numeric: tabular-nums; padding: 5px 12px; border-radius: 999px; background: var(--bg-secondary); }
    .timer[data-t=soon] { background: color-mix(in srgb, var(--warning-base) 15%, transparent); color: var(--warning-base); }
    .timer[data-t=last] { background: color-mix(in srgb, var(--danger-base) 14%, transparent); color: var(--danger-base); }
    .leftw { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 10px 14px; border-radius: 12px; margin-bottom: 10px; font-size: 13.5px;
      background: color-mix(in srgb, var(--warning-base) 10%, var(--bg-surface)); border: 1px solid color-mix(in srgb, var(--warning-base) 35%, var(--border)); }
    .link { background: none; border: 0; color: var(--primary); font-weight: 700; cursor: pointer; padding: 0; }
    .nav { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .nav a { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 13px; font-weight: 700; color: var(--text-secondary); text-decoration: none; }
    .nav a.on { background: var(--primary); border-color: var(--primary); color: #fff; }
    .instr { font-size: 14px; white-space: pre-line; }
    .pt { font-size: 16px; margin: 18px 0 4px; } .pi { margin: 0 0 8px; color: var(--text-secondary); font-size: 13.5px; }
    .q { margin-bottom: 12px; scroll-margin-top: 90px; display: flex; flex-direction: column; gap: 10px; }
    .q.ans { border-color: color-mix(in srgb, var(--primary) 30%, var(--border)); }
    .qh { display: flex; gap: 8px; font-size: 15.5px; line-height: 1.5; } .qt { flex: 1; } .qh em { font-style: normal; font-size: 12px; color: var(--text-muted); white-space: nowrap; }
    .qimg { max-width: 100%; max-height: 320px; border-radius: 10px; border: 1px solid var(--border); align-self: flex-start; object-fit: contain; }
    .hint { margin: 0; font-size: 13px; color: var(--text-secondary); }
    .opts { display: flex; flex-direction: column; gap: 8px; }
    .opt { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 8px 14px; border-radius: 12px; border: 1.5px solid var(--border); cursor: pointer; font-size: 15px; }
    .opt:hover { border-color: color-mix(in srgb, var(--primary) 50%, var(--border)); }
    .opt.on { border-color: var(--primary); background: color-mix(in srgb, var(--primary) 7%, var(--bg-surface)); }
    .opt input { position: absolute; opacity: 0; pointer-events: none; }
    .opt:focus-within { outline: 2px solid var(--primary); outline-offset: 2px; }
    .ol { display: grid; place-items: center; width: 28px; height: 28px; flex-shrink: 0; border-radius: 50%; border: 1.5px solid var(--border); font-weight: 700; font-size: 13px; text-transform: uppercase; color: var(--text-secondary); }
    .opt.on .ol { background: var(--primary); border-color: var(--primary); color: #fff; }
    .otx { display: flex; flex-direction: column; gap: 6px; } .otx img { max-height: 120px; max-width: 100%; border-radius: 8px; }
    .tf { display: flex; gap: 10px; } .tf button { flex: 1; max-width: 180px; height: 48px; border-radius: 12px; border: 1.5px solid var(--border); background: var(--bg-surface); font-size: 15px; font-weight: 700; cursor: pointer; color: var(--text-primary); }
    .tf button.on { background: var(--primary); border-color: var(--primary); color: #fff; }
    .fill { margin: 0; font-size: 15.5px; line-height: 2.2; } .blank { display: inline-block; width: 150px; height: 34px; margin: 0 4px; vertical-align: middle; }
    textarea.form-input { font-size: 15px; line-height: 1.5; } .wc { color: var(--text-muted); font-size: 12.5px; }
    .end { display: flex; justify-content: center; margin-top: 20px; }
    .dlg-bg { position: fixed; inset: 0; z-index: 1600; background: rgba(15, 23, 42, .45); display: grid; place-items: center; padding: 16px; }
    .dlg { max-width: 420px; width: 100%; } .dlg h2 { margin: 0 0 8px; font-size: 18px; } .da { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
    .done { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: 32px; margin-top: 12px; }
    .big { color: var(--success-base); } .done h1 { margin: 0; font-size: 22px; } .done p { margin: 0; color: var(--text-secondary); }
    .score b { font-size: 36px; color: var(--text-primary); }
    .review { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; }
    .rq { padding: 14px; } .rqh { display: flex; gap: 8px; font-size: 14.5px; } .rqh span { flex: 1; } .rqh em { font-style: normal; font-weight: 700; white-space: nowrap; }
    .ro { margin: 8px 0 0; padding-left: 20px; font-size: 14px; } .ro li.right { color: var(--success-base); font-weight: 700; } .ro li.mine:not(.right) { color: var(--danger-base); }
    .ra { margin: 8px 0 0; font-size: 14px; color: var(--text-secondary); } .fb { margin: 8px 0 0; font-size: 13.5px; display: flex; gap: 6px; align-items: center; color: var(--primary); }
    @media (max-width: 560px) { .blank { width: 110px; } .tt { min-width: 0; flex-basis: 100%; } .tb { gap: 8px; } .sv { margin-right: auto; } }
  `],
})
export class TakeTestComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);

  intro = signal<any | null>(null);
  t = signal<any | null>(null);
  result = signal<any | null>(null);
  error = signal('');
  starting = signal(false);
  submitting = signal(false);
  confirmOpen = signal(false);
  saveState = signal<'' | 'saving' | 'saved' | 'offline'>('');
  leftWarn = signal(false);
  leaves = signal(0);
  now = signal(Date.now());
  answers = signal<Record<string, Ans>>({});
  private pending = new Set<string>();
  private saveTimer: any;
  private tick: any;
  private skew = 0;           // server clock minus this device's clock
  private leaving = false;

  order = computed(() => (this.t()?.parts || []).flatMap((p: any) => p.items.map((i: any) => i._id)));
  total = computed(() => this.order().length);
  answeredCount = computed(() => this.order().filter((id: string) => this.answered(id)).length);
  timeLeft = computed(() => { const d = this.t()?.deadline; return d ? Math.max(0, new Date(d).getTime() - (this.now() + this.skew)) : null; });

  ngOnInit(): void {
    const resultId = this.route.snapshot.paramMap.get('attemptId');
    if (resultId) { this.loadResult(resultId); return; }
    const id = this.route.snapshot.paramMap.get('id')!;
    this.api.get<any>('/my-tests').subscribe({
      next: (r) => {
        const it = ((r?.data ?? r)?.items || []).find((x: any) => x._id === id);
        if (!it) { this.error.set('This test is not available.'); return; }
        if (it.state === 'in_progress') { this.start(); return; }
        if (!['open', 'retake'].includes(it.state)) {
          if (it.result?.attemptId) { this.loadResult(it.result.attemptId); return; }
          this.error.set(it.state === 'upcoming' ? 'This test has not opened yet.' : 'This test has closed.'); return;
        }
        this.intro.set(it);
      },
      error: () => this.error.set('Could not open the test.'),
    });
  }
  ngOnDestroy(): void { clearInterval(this.tick); clearTimeout(this.saveTimer); if (this.pending.size) this.flush(); }

  start() {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.starting.set(true);
    this.api.post<any>(`/my-tests/${id}/start`, {}).subscribe({
      next: (r) => {
        const T = r?.data ?? r;
        this.skew = new Date(T.serverNow).getTime() - Date.now();
        const a: Record<string, Ans> = {};
        for (const p of T.parts) for (const q of p.items) if (q.answer) a[q._id] = q.answer;
        this.answers.set(a);
        this.leaves.set(T.leaves || 0);
        this.t.set(T); this.intro.set(null); this.starting.set(false);
        if (T.settings?.fullscreen && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
        clearInterval(this.tick);
        this.tick = setInterval(() => { this.now.set(Date.now()); const left = this.timeLeft(); if (left !== null && left <= 0 && !this.submitting() && !this.result()) this.submit(true); }, 1000);
      },
      error: (e) => { this.starting.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not start the test'); },
    });
  }

  // ── answers
  a(id: string): Ans { return this.answers()[id] || {}; }
  answered(id: string) { const x = this.answers()[id]; return !!x && (!!x.choice?.length || typeof x.bool === 'boolean' || (x.text || []).some(s => String(s || '').trim())); }
  picked(id: string, opt: string) { return (this.a(id).choice || []).includes(opt); }
  textAt(id: string, i: number) { return (this.a(id).text || [])[i] || ''; }
  private set(id: string, v: Ans) { this.answers.set({ ...this.answers(), [id]: v }); this.pending.add(id); this.queue(); }
  pick(q: any, opt: string) {
    const cur = this.a(q._id).choice || [];
    this.set(q._id, { choice: q.multi ? (cur.includes(opt) ? cur.filter(x => x !== opt) : [...cur, opt]) : [opt] });
  }
  setBool(id: string, v: boolean) { this.set(id, { bool: v }); }
  setText(id: string, i: number, v: string) { const t = [...(this.a(id).text || [])]; t[i] = v; this.set(id, { text: t }); }
  segments(text: string) { return String(text || '').split(/_{3,}/); }
  letter(i: number) { return String.fromCharCode(97 + i); }
  num(id: string) { return this.order().indexOf(id) + 1; }
  words(s: string) { return (String(s || '').trim().match(/\S+/g) || []).length; }

  private queue() {
    this.saveState.set('saving');
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 900);
  }
  private async flush(): Promise<boolean> {
    const T = this.t(); if (!T || !this.pending.size) return true;
    const ids = [...this.pending]; this.pending.clear();
    const list = ids.map(id => ({ item: id, ...this.a(id) }));
    try {
      await firstValueFrom(this.api.put<any>(`/my-tests/attempts/${T.attemptId}/answers`, { answers: list }));
      this.saveState.set(this.pending.size ? 'saving' : 'saved');
      return true;
    } catch (e: any) {
      if (e?.status === 400) { this.toast.info(e?.error?.message || 'Your test was submitted.'); this.loadResult(T.attemptId); return false; }
      ids.forEach(id => this.pending.add(id));
      this.saveState.set('offline');
      clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => this.flush(), 4000);
      return false;
    }
  }

  // ── time and leaving
  timeLeftText() { const ms = this.timeLeft() ?? 0; const s = Math.ceil(ms / 1000); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; }
  timeTone() { const ms = this.timeLeft() ?? Infinity; return ms <= 60_000 ? 'last' : ms <= 5 * 60_000 ? 'soon' : ''; }

  @HostListener('document:visibilitychange')
  onVisibility() {
    const T = this.t();
    if (!T || this.result() || this.submitting()) return;
    if (document.visibilityState === 'hidden') {
      if (this.leaving) return;
      this.leaving = true;
      this.flush();
      this.api.post<any>(`/my-tests/attempts/${T.attemptId}/leave`, {}).subscribe({
        next: (r) => { const d = r?.data ?? r; this.leaves.set(d.leaves || this.leaves() + 1); if (d.submitted) this.loadResult(T.attemptId); },
        error: () => {},
      });
    } else if (this.leaving) { this.leaving = false; this.leftWarn.set(true); }
  }
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(e: BeforeUnloadEvent) { if (this.t() && !this.result()) { this.flush(); e.preventDefault(); e.returnValue = ''; } }

  go(ev: Event, id: string) { ev.preventDefault(); document.getElementById('tq-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

  // ── submit
  askSubmit() { this.confirmOpen.set(true); }
  async submit(auto: boolean) {
    const T = this.t(); if (!T || this.submitting()) return;
    this.submitting.set(true); this.confirmOpen.set(false);
    clearTimeout(this.saveTimer);
    await this.flush();
    this.api.post<any>(`/my-tests/attempts/${T.attemptId}/submit`, {}).subscribe({
      next: (r) => this.showResult(r?.data ?? r, auto),
      error: () => this.loadResult(T.attemptId),
    });
  }
  private showResult(R: any, auto = false) {
    clearInterval(this.tick);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (auto && R.waiting) R.autoSubmitted = true;
    this.result.set(R); this.t.set(null); this.submitting.set(false);
    window.scrollTo({ top: 0 });
  }
  private loadResult(id: string) {
    this.api.get<any>(`/my-tests/attempts/${id}`).subscribe({ next: (r) => this.showResult(r?.data ?? r), error: () => this.error.set('Could not load your result.') });
  }
}
