import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { TestImgDirective } from './test-media';

import { ConfirmService } from '../../core/services/confirm.service';
const STATUS: Record<string, string> = { not_started: 'Not started', in_progress: 'Taking it now', submitted: 'To mark', marked: 'Marked' };

@Component({
  selector: 'app-paper-marking',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, IconComponent, SidePanelComponent, TestImgDirective],
  template: `
    @if (d(); as D) {
      <header class="bar">
        <a [routerLink]="['/tests', D.paper._id]" class="back" aria-label="Back to the paper"><app-icon name="chevron-left" [size]="18" /></a>
        <div class="t"><h1>{{ D.paper.title }}</h1><p>Answers and marks</p></div>
        <span class="sp"></span>
        @if (D.paper.status === 'live') { <button type="button" class="btn btn-ghost btn-sm" (click)="closeNow()">Close the test now</button> }
        @if (D.paper.exam) {
          <button type="button" class="btn btn-secondary btn-sm" (click)="sendToResults()" [disabled]="busy() || D.summary.waitingForMarking > 0" [attr.title]="D.summary.waitingForMarking ? 'Mark the written answers first' : null">
            <app-icon name="send" [size]="15" /> {{ D.paper.sentToResultsAt ? 'Send marks to results again' : 'Send marks to exam results' }}
          </button>
        }
        <button type="button" class="btn btn-sm" [class.btn-primary]="!D.paper.released" [class.btn-secondary]="D.paper.released" (click)="release(!D.paper.released)" [disabled]="busy()">
          {{ D.paper.released ? 'Hide marks from students' : 'Release marks to students' }}
        </button>
      </header>

      <div class="stats">
        <span><b>{{ D.summary.handedIn }}</b>/{{ D.summary.students }}<small>submitted</small></span>
        <span><b>{{ D.summary.inProgress }}</b><small>taking it now</small></span>
        <span [class.attn]="D.summary.waitingForMarking"><b>{{ D.summary.waitingForMarking }}</b><small>to mark</small></span>
        <span><b>{{ D.summary.average ?? '–' }}</b>@if (D.summary.average !== null) { /{{ D.paper.maxMarks }} }<small>average</small></span>
        @if (D.paper.sentToResultsAt) { <span><b class="ok"><app-icon name="check" [size]="16" /></b><small>in exam results {{ D.paper.sentToResultsAt | date:'d MMM, h:mm a' }}</small></span> }
      </div>

      <div class="filters">
        <div class="seg">
          @for (f of filters; track f.v) { <button type="button" [class.on]="filter() === f.v" (click)="filter.set(f.v)">{{ f.label }}</button> }
        </div>
        <button type="button" class="btn btn-ghost btn-sm" (click)="load()"><app-icon name="refresh" [size]="14" /> Refresh</button>
      </div>

      <div class="card tbl">
        <table>
          <thead><tr><th>Student</th><th>Section</th><th>Status</th><th class="r">Marks</th><th class="r">Left screen</th><th>Submitted</th><th></th></tr></thead>
          <tbody>
            @for (r of rows(); track r.studentId) {
              <tr [class.click]="!!r.attemptId && r.status !== 'in_progress'" (click)="r.attemptId && r.status !== 'in_progress' && openAttempt(r.attemptId)">
                <td><b>{{ r.name }}</b>@if (r.roll) { <small> · {{ r.roll }}</small> }</td>
                <td>{{ r.section || '–' }}</td>
                <td><span class="st" [attr.data-s]="r.status">{{ statusText(r.status) }}@if (r.pending) { ({{ r.pending }}) }</span>@if (r.autoSubmitted) { <small class="muted"> · submitted when time ran out</small> }</td>
                <td class="r">@if (r.score !== null) { <b>{{ r.score }}</b>/{{ r.maxScore }} } @else { – }</td>
                <td class="r" [class.warn]="r.leaves > 0">{{ r.leaves || '–' }}</td>
                <td>{{ r.submittedAt ? (r.submittedAt | date:'d MMM, h:mm a') : '–' }}</td>
                <td class="r">@if (r.attemptId && r.status !== 'in_progress') { <button type="button" class="btn btn-ghost btn-sm" (click)="$event.stopPropagation(); openAttempt(r.attemptId)">{{ r.pending ? 'Mark' : 'View' }}</button> }</td>
              </tr>
            } @empty { <tr><td colspan="7" class="empty">Nobody here yet.</td></tr> }
          </tbody>
        </table>
      </div>

      <app-side-panel [open]="!!a()" (closed)="a.set(null)" [title]="a()?.student?.name || ''" [subtitle]="a() ? (a()!.score + ' / ' + a()!.maxScore + ' marks' + (a()!.pending ? ' · ' + a()!.pending + ' to mark' : '')) : ''" width="640px">
        @if (a(); as A) {
          <div class="att">
            @if (A.leaves) { <p class="note"><app-icon name="alert" [size]="14" /> Left the test screen {{ A.leaves }} {{ A.leaves === 1 ? 'time' : 'times' }}.</p> }
            @for (part of A.parts; track $index) {
              @if (part.items.length) { <h4>{{ part.title }}</h4> }
              @for (it of part.items; track it._id) {
                <div class="aq" [class.need]="needs(it)">
                  <div class="aqh"><span class="qt">{{ it.body.text }}</span><span class="mk">@if (it.answer?.marks !== undefined && it.answer?.marks !== null) { {{ it.answer.marks }} } @else { ? } / {{ it.marks }}</span></div>
                  @if (it.body.image) { <img class="aimg" [appTestImg]="it.body.image" alt="" /> }
                  @switch (it.body.type) {
                    @case ('mcq') {
                      <ul class="ao">
                        @for (o of it.body.options; track o.id) {
                          <li [class.right]="o.correct" [class.picked]="picked(it, o.id)">
                            @if (picked(it, o.id)) { <app-icon [name]="o.correct ? 'check' : 'x'" [size]="13" /> }
                            {{ o.text }}@if (o.correct) { <em>right answer</em> }
                          </li>
                        }
                      </ul>
                    }
                    @case ('true_false') { <p class="ans">Answer: <b>{{ it.answer?.bool === undefined || it.answer?.bool === null ? 'no answer' : (it.answer.bool ? 'True' : 'False') }}</b> · right answer {{ it.body.answerBool ? 'True' : 'False' }}</p> }
                    @default {
                      <div class="ans long">{{ answerText(it) || 'No answer' }}</div>
                      @if (it.body.accepted?.length) { <p class="key">Accepted: {{ it.body.accepted.join(' / ') }}</p> }
                      @if (it.body.guide) { <p class="key">Guide: {{ it.body.guide }}</p> }
                    }
                  }
                  @if (it.body.type === 'short' || it.body.type === 'long' || needs(it) || edit[it._id]) {
                    <div class="give">
                      <label>Marks <input type="number" min="0" [max]="it.marks" step="0.5" class="form-input" [(ngModel)]="draft[it._id]" [attr.aria-label]="'Marks for ' + it.body.text" /> / {{ it.marks }}</label>
                      <input class="form-input fb" [(ngModel)]="fb[it._id]" placeholder="Comment for the student (optional)" />
                    </div>
                  } @else { <button type="button" class="link" (click)="edit[it._id] = true">Change marks</button> }
                </div>
              }
            }
            <div class="actions">
              <button type="button" class="btn btn-primary" (click)="saveMarks(true)" [disabled]="busy()">Save and next to mark</button>
              <button type="button" class="btn btn-secondary" (click)="saveMarks(false)" [disabled]="busy()">Save</button>
            </div>
          </div>
        }
      </app-side-panel>
    } @else if (error()) { <div class="card empty-state">{{ error() }}</div> }
    @else { <div class="card empty-state">Loading…</div> }
  `,
  styles: [`
    .bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
    .back { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; color: var(--text-secondary); } .back:hover { background: var(--bg-secondary); }
    .t h1 { margin: 0; font-size: 20px; } .t p { margin: 0; color: var(--text-secondary); font-size: 13px; } .sp { flex: 1; }
    .stats { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
    .stats span { flex: 1 1 130px; padding: 12px 14px; border-radius: 14px; background: var(--bg-surface); border: 1px solid var(--border); font-size: 13px; color: var(--text-secondary); }
    .stats b { font-size: 22px; color: var(--text-primary); } .stats small { display: block; font-size: 12px; } .stats .attn { border-color: color-mix(in srgb, var(--warning-base) 45%, var(--border)); }
    .ok { color: var(--success-base) !important; }
    .filters { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 10px; flex-wrap: wrap; }
    .seg { display: flex; padding: 3px; border-radius: 12px; background: var(--bg-secondary); gap: 3px; }
    .seg button { padding: 7px 12px; border: 0; border-radius: 9px; background: none; font-weight: 600; cursor: pointer; color: var(--text-secondary); font-size: 13px; }
    .seg button.on { background: var(--bg-surface); color: var(--text-primary); box-shadow: 0 1px 3px rgba(0,0,0,.08); }
    .tbl { padding: 0; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    th { text-align: left; font-size: 12px; font-weight: 700; color: var(--text-secondary); padding: 10px 14px; border-bottom: 1px solid var(--border); white-space: nowrap; }
    td { padding: 10px 14px; border-bottom: 1px solid var(--border); white-space: nowrap; } td small { color: var(--text-muted); }
    .r { text-align: right; } tr.click { cursor: pointer; } tr.click:hover td { background: var(--bg-secondary); }
    td.warn { color: var(--warning-base); font-weight: 700; } .empty { text-align: center; color: var(--text-muted); padding: 24px; } .muted { color: var(--text-muted); }
    .st { font-size: 12px; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: var(--bg-secondary); color: var(--text-secondary); }
    .st[data-s=submitted] { background: color-mix(in srgb, var(--warning-base) 15%, transparent); color: var(--warning-base); }
    .st[data-s=marked] { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .st[data-s=in_progress] { background: color-mix(in srgb, var(--primary) 14%, transparent); color: var(--primary); }
    .att { display: flex; flex-direction: column; gap: 12px; } .att h4 { margin: 6px 0 0; font-size: 14px; }
    .note { display: flex; gap: 6px; align-items: center; color: var(--warning-base); font-weight: 600; font-size: 13px; margin: 0; }
    .aq { border: 1px solid var(--border); border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    .aq.need { border-color: color-mix(in srgb, var(--warning-base) 55%, var(--border)); }
    .aqh { display: flex; gap: 10px; } .qt { flex: 1; font-size: 14px; font-weight: 600; } .mk { font-weight: 700; white-space: nowrap; }
    .aimg { max-width: 100%; max-height: 160px; border-radius: 8px; align-self: flex-start; }
    .ao { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13.5px; }
    .ao li { padding: 5px 10px; border-radius: 8px; display: flex; gap: 6px; align-items: center; } .ao li.right { background: color-mix(in srgb, var(--success-base) 10%, transparent); }
    .ao li.picked:not(.right) { background: color-mix(in srgb, var(--danger-base) 10%, transparent); } .ao em { font-style: normal; font-size: 11.5px; color: var(--success-base); margin-left: auto; font-weight: 700; }
    .ans { margin: 0; font-size: 13.5px; } .ans.long { white-space: pre-wrap; padding: 10px 12px; background: var(--bg-secondary); border-radius: 8px; line-height: 1.5; }
    .key { margin: 0; font-size: 12.5px; color: var(--text-secondary); }
    .give { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; } .give label { display: flex; gap: 6px; align-items: center; font-size: 13px; font-weight: 600; }
    .give input[type=number] { width: 80px; } .fb { flex: 1; min-width: 180px; }
    .link { align-self: flex-start; background: none; border: 0; padding: 0; color: var(--primary); font-weight: 600; cursor: pointer; font-size: 12.5px; }
    .actions { display: flex; gap: 8px; position: sticky; bottom: 0; padding: 10px 0; background: var(--bg-surface); }
  `],
})
export class PaperMarkingComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  d = signal<any | null>(null);
  error = signal('');
  busy = signal(false);
  a = signal<any | null>(null);
  filter = signal<'all' | 'mark' | 'done' | 'not'>('all');
  filters = [{ v: 'all' as const, label: 'Everyone' }, { v: 'mark' as const, label: 'To mark' }, { v: 'done' as const, label: 'Marked' }, { v: 'not' as const, label: 'Not submitted' }];
  rows = computed(() => {
    const all = this.d()?.rows || [];
    const f = this.filter();
    return all.filter((r: any) => f === 'all' || (f === 'mark' && r.pending > 0) || (f === 'done' && r.status === 'marked') || (f === 'not' && (r.status === 'not_started' || r.status === 'in_progress')));
  });
  draft: Record<string, number | null> = {};
  fb: Record<string, string> = {};
  edit: Record<string, boolean> = {};
  statusText = (s: string) => STATUS[s] || s;
  private id = '';

  ngOnInit(): void { this.id = this.route.snapshot.paramMap.get('id')!; this.load(); }
  load() {
    this.api.get<any>(`/tests/papers/${this.id}/attempts`).subscribe({
      next: (r) => this.d.set(r?.data ?? r),
      error: (e) => this.error.set(e?.status === 403 ? 'Only the teacher who made this paper, or the principal, can see its answers.' : 'Could not load the answers.'),
    });
  }
  openAttempt(id: string) {
    this.api.get<any>(`/tests/attempts/${id}`).subscribe({
      next: (r) => {
        const A = r?.data ?? r;
        this.draft = {}; this.fb = {}; this.edit = {};
        for (const p of A.parts) for (const it of p.items) { this.draft[it._id] = it.answer?.marks ?? null; this.fb[it._id] = it.answer?.feedback || ''; }
        this.a.set(A);
      },
    });
  }
  needs(it: any) { return it.answer?.marks === undefined || it.answer?.marks === null; }
  picked(it: any, id: string) { return (it.answer?.choice || []).includes(id); }
  answerText(it: any) { return (it.answer?.text || []).filter((x: string) => x).join(it.body.type === 'fill_blank' ? ' · ' : '\n'); }

  saveMarks(next: boolean) {
    const A = this.a(); if (!A) return;
    const marks: any[] = [];
    for (const p of A.parts) for (const it of p.items) {
      const v = this.draft[it._id];
      const changed = v !== null && v !== undefined && (v !== it.answer?.marks || (this.fb[it._id] || '') !== (it.answer?.feedback || ''));
      if (changed) {
        if (v < 0 || v > it.marks) { this.toast.error(`Marks for "${it.body.text.slice(0, 40)}" must be between 0 and ${it.marks}`); return; }
        marks.push({ item: it._id, marks: v, feedback: this.fb[it._id] || '' });
      }
    }
    if (!marks.length && !next) { this.toast.info('Nothing changed'); return; }
    this.busy.set(true);
    const done = () => {
      this.busy.set(false);
      this.load();
      if (next) {
        const rows = (this.d()?.rows || []).filter((r: any) => r.pending > 0 && r.attemptId !== A.attemptId);
        if (rows.length) this.openAttempt(rows[0].attemptId); else { this.a.set(null); this.toast.success('Everything is marked.'); }
      }
    };
    if (!marks.length) { done(); return; }
    this.api.put<any>(`/tests/attempts/${A.attemptId}/marks`, { marks }).subscribe({
      next: (r) => { const x = r?.data ?? r; if (!next) this.openAttempt(x.attemptId); this.toast.success('Marks saved'); done(); },
      error: (e) => { this.busy.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not save the marks'); },
    });
  }
  release(on: boolean) {
    this.busy.set(true);
    this.api.post<any>(`/tests/papers/${this.id}/release`, { on }).subscribe({
      next: () => { this.busy.set(false); this.toast.success(on ? 'Students can see their marks now.' : 'Marks are hidden from students.'); this.load(); },
      error: (e) => { this.busy.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not change it'); },
    });
  }
  async sendToResults() {
    if (!(await this.confirmBox.ask({ title: 'Put these marks into the exam results for this subject? Marks already there for these students are replaced.' }))) return;
    this.busy.set(true);
    this.api.post<any>(`/tests/papers/${this.id}/send-to-results`, {}).subscribe({
      next: (r) => { this.busy.set(false); this.toast.success((r?.data ?? r)?.message || 'Sent to results'); this.load(); },
      error: (e) => { this.busy.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not send the marks'); },
    });
  }
  async closeNow() {
    if (!(await this.confirmBox.ask({ title: 'Close the test now? Answers of students still writing are submitted when their time runs out.' }))) return;
    this.api.post<any>(`/tests/papers/${this.id}/close`, {}).subscribe({ next: () => { this.toast.success('The test is closed.'); this.load(); } });
  }
}
