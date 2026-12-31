import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { TestImgDirective } from './test-media';
import { STATUS_TEXT, typeLabel } from './tests.models';

import { ConfirmService } from '../../core/services/confirm.service';
@Component({
  selector: 'app-tests-home',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, IconComponent, SidePanelComponent, TestImgDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>Question papers</h1>
        <p>Make papers for your exams and class tests, print them or give them online.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="openNew()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> New paper</button>
    </div>

    <div class="tabs" role="tablist">
      <button role="tab" class="tab" [class.active]="tab() === 'papers'" [attr.aria-selected]="tab() === 'papers'" (click)="tab.set('papers')">Papers</button>
      <button role="tab" class="tab" [class.active]="tab() === 'bank'" [attr.aria-selected]="tab() === 'bank'" (click)="tab.set('bank'); loadBank()">Question bank</button>
    </div>

    @if (tab() === 'papers') {
      <!-- exam papers waiting for a question paper -->
      @if (todo().length) {
        <section class="todo">
          <h2>Exam papers without a question paper</h2>
          <div class="todo-row">
            @for (o of todo().slice(0, 6); track o.scheduleId) {
              <button type="button" class="todo-card" (click)="createFromExam(o)" [disabled]="creating()">
                <b>{{ o.subjectName }}</b><span>{{ o.className }}@if (o.section) { {{ ' ' + o.section }} } · {{ o.examName }}</span>
                <small>{{ o.date | date:'EEE d MMM' }} · {{ o.maxMarks }} marks</small>
                <em><app-icon name="plus" [size]="13" /> Make paper</em>
              </button>
            }
          </div>
        </section>
      }

      <div class="filters">
        <input class="form-input" [(ngModel)]="search" (ngModelChange)="load()" placeholder="Search papers" aria-label="Search papers" />
        <select class="form-select" [(ngModel)]="status" (ngModelChange)="load()" aria-label="Status">
          <option value="">All</option><option value="draft">Drafts</option><option value="ready">Ready</option>
        </select>
      </div>

      @if (loading()) { <div class="card empty-state">Loading…</div> }
      @else if (!papers().length) {
        <div class="card empty-state">
          <app-icon name="file" [size]="28" />
          <b>No question papers yet</b>
          <span>Start with "New paper". You can pick an exam so its class, subject, date and marks fill in by themselves.</span>
        </div>
      } @else {
        <div class="list">
          @for (x of papers(); track x._id) {
            <a class="row card" [routerLink]="['/tests', x._id]">
              <span class="ic" [attr.data-mode]="x.mode"><app-icon [name]="x.mode === 'offline' ? 'printer' : 'monitor'" [size]="18" /></span>
              <span class="main">
                <b>{{ x.title }}</b>
                <small>{{ x.className }}@if (x.sections.length) { {{ ' ' + x.sections.join(', ') }} } · {{ x.subjectName }}@if (x.examName) { · {{ x.examName }} }@if (!x.mine && x.createdByName) { · by {{ x.createdByName }} }</small>
              </span>
              <span class="nums"><b>{{ x.total }}@if (x.maxMarks && x.maxMarks !== x.total) { /{{ x.maxMarks }} }</b><small>{{ x.questions }} {{ x.questions === 1 ? 'question' : 'questions' }}</small></span>
              @if (x.mode !== 'offline' && x.attempts.started) {
                <span class="nums"><b>{{ x.attempts.submitted }}</b><small>submitted@if (x.attempts.pending) { · {{ x.attempts.pending }} to mark }</small></span>
              }
              <span class="pill" [attr.data-tone]="tone(x.status)">{{ label(x.status) }}</span>
              <span class="upd">{{ x.updatedAt | date:'d MMM' }}</span>
            </a>
          }
        </div>
      }
    }

    @if (tab() === 'bank') {
      <div class="filters">
        <input class="form-input" [(ngModel)]="bankSearch" (ngModelChange)="loadBank()" placeholder="Search questions" aria-label="Search questions" />
        <select class="form-select" [(ngModel)]="bankSubject" (ngModelChange)="loadBank()" aria-label="Subject">
          <option value="">All subjects</option>@for (s of subjects(); track s._id) { <option [value]="s._id">{{ s.name }}</option> }
        </select>
        <select class="form-select" [(ngModel)]="bankType" (ngModelChange)="loadBank()" aria-label="Type">
          <option value="">All types</option><option value="mcq">Multiple choice</option><option value="true_false">True or false</option><option value="fill_blank">Fill in the blank</option><option value="short">Short answer</option><option value="long">Long answer</option>
        </select>
        <label class="chk"><input type="checkbox" [(ngModel)]="bankMine" (ngModelChange)="loadBank()" /> Only mine</label>
      </div>
      @if (!bank().length) {
        <div class="card empty-state"><app-icon name="book" [size]="28" /><b>No saved questions{{ bankSearch || bankSubject || bankType ? ' match' : ' yet' }}</b><span>On any paper, press "Save to bank" under a question to keep it for future papers and other classes.</span></div>
      } @else {
        <p class="muted">{{ bankTotal() }} {{ bankTotal() === 1 ? 'question' : 'questions' }}</p>
        <div class="bank">
          @for (q of bank(); track q._id) {
            <div class="card bq">
              <div class="st"><span class="tag">{{ typeLabel(q.body.type) }}</span><span class="tag soft">{{ q.subjectName }}</span>@if (q.topic) { <span class="tag soft">{{ q.topic }}</span> }
                <span class="muted small">{{ q.marks }} {{ q.marks === 1 ? 'mark' : 'marks' }} · used {{ q.usedCount || 0 }}×@if (q.visibility === 'private') { · only you }</span></div>
              <p>{{ q.body.text }}</p>
              @if (q.body.image) { <img class="bimg" [appTestImg]="q.body.image" alt="" /> }
              @if (q.body.type === 'mcq') { <ul class="so">@for (o of q.body.options; track o.id) { <li [class.r]="o.correct">{{ o.text }}</li> }</ul> }
              <div class="bf"><small class="muted">{{ q.mine ? 'You' : q.createdByName }} · {{ q.updatedAt | date:'d MMM y' }}</small>
                @if (q.canEdit) { <button type="button" class="btn btn-ghost btn-sm" (click)="removeBank(q)"><app-icon name="trash" [size]="14" /> Remove</button> }
              </div>
            </div>
          }
        </div>
      }
    }

    <!-- new paper -->
    <app-side-panel [open]="newOpen()" (closed)="newOpen.set(false)" title="New question paper" width="560px">
      <div class="np">
        <div class="seg" role="tablist">
          <button role="tab" [class.on]="newKind === 'exam'" (click)="newKind = 'exam'">For an exam</button>
          <button role="tab" [class.on]="newKind === 'class'" (click)="newKind = 'class'">Class test</button>
        </div>
        @if (newKind === 'exam') {
          <p class="muted small">Pick the exam paper. Its class, subject, date, time and maximum marks go on the paper's header.</p>
          @for (o of options(); track o.scheduleId) {
            <button type="button" class="opt" (click)="o.paperId ? open(o.paperId) : createFromExam(o)" [disabled]="creating()">
              <span><b>{{ o.examName }} · {{ o.subjectName }}</b><small>{{ o.className }}@if (o.section) { {{ ' ' + o.section }} } · {{ o.date | date:'EEE d MMM' }} · {{ o.maxMarks }} marks</small></span>
              <em>{{ o.paperId ? 'Open paper' : 'Make paper' }}</em>
            </button>
          } @empty { <p class="muted">No exam papers for your classes and subjects this year. Make a class test instead.</p> }
        } @else {
          <label>Name <input class="form-input" [(ngModel)]="nf.title" placeholder="e.g. Chapter 4 test" maxlength="200" /></label>
          <label>Class and subject
            <select class="form-select" [(ngModel)]="nf.pick" (ngModelChange)="pickChanged()">
              <option value="">Choose…</option>
              @for (c of choices(); track c.key) { <option [value]="c.key">{{ c.label }}</option> }
            </select>
          </label>
          @if (pickSections().length) {
            <div class="secs"><small>Sections</small>
              @if (canWholeClass()) { <button type="button" class="chip" [class.on]="!nf.sections.length" (click)="nf.sections = []">Whole class</button> }
              @for (s of pickSections(); track s) { <button type="button" class="chip" [class.on]="nf.sections.includes(s)" (click)="toggleNewSection(s)">{{ s }}</button> }
            </div>
          }
          <label>Maximum marks (optional) <input type="number" min="1" class="form-input" [(ngModel)]="nf.maxMarks" placeholder="Leave empty to use the total" /></label>
          <div class="seg">
            <button type="button" [class.on]="nf.mode === 'offline'" (click)="nf.mode = 'offline'">On paper</button>
            <button type="button" [class.on]="nf.mode === 'online'" (click)="nf.mode = 'online'">Online</button>
            <button type="button" [class.on]="nf.mode === 'both'" (click)="nf.mode = 'both'">Both</button>
          </div>
          <button type="button" class="btn btn-primary" (click)="createClassTest()" [disabled]="creating() || !nf.pick">Make paper</button>
        }
      </div>
    </app-side-panel>
  `,
  styles: [`
    .tabs { margin: 4px 0 16px; }
    .todo h2 { font-size: 14px; margin: 0 0 8px; color: var(--text-secondary); }
    .todo-row { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; margin-bottom: 18px; }
    .todo-card { display: flex; flex-direction: column; gap: 3px; text-align: left; padding: 12px 14px; border-radius: 14px; border: 1.5px dashed color-mix(in srgb, var(--primary) 40%, var(--border)); background: var(--bg-surface); cursor: pointer; color: var(--text-primary); }
    .todo-card:hover { border-style: solid; border-color: var(--primary); }
    .todo-card span, .todo-card small { font-size: 12.5px; color: var(--text-secondary); } .todo-card em { font-style: normal; color: var(--primary); font-weight: 700; font-size: 12.5px; display: inline-flex; gap: 4px; align-items: center; margin-top: 4px; }
    .filters { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
    .filters .form-input { flex: 1 1 220px; max-width: 360px; } .filters .form-select { width: auto; }
    .chk { display: inline-flex; gap: 6px; align-items: center; font-size: 13.5px; }
    .list { display: flex; flex-direction: column; gap: 8px; }
    .row { display: flex; align-items: center; gap: 14px; padding: 12px 16px; text-decoration: none; color: inherit; }
    .row:hover { border-color: color-mix(in srgb, var(--primary) 40%, var(--border)); }
    .ic { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 10px; background: var(--bg-secondary); color: var(--text-secondary); flex-shrink: 0; }
    .ic[data-mode=online], .ic[data-mode=both] { background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary); }
    .main { flex: 1; min-width: 0; display: flex; flex-direction: column; } .main b { font-size: 14.5px; } .main small { font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .nums { display: flex; flex-direction: column; align-items: flex-end; min-width: 84px; } .nums small { font-size: 11.5px; color: var(--text-muted); }
    .pill { font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: var(--bg-secondary); color: var(--text-secondary); white-space: nowrap; }
    .pill[data-tone=good] { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .pill[data-tone=live] { background: color-mix(in srgb, var(--primary) 14%, transparent); color: var(--primary); }
    .pill[data-tone=info] { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--warning-base); }
    .upd { font-size: 12px; color: var(--text-muted); min-width: 44px; text-align: right; }
    .bank { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 10px; }
    .bq { display: flex; flex-direction: column; gap: 6px; padding: 14px; } .bq p { margin: 0; font-size: 14px; line-height: 1.45; }
    .st { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .tag { font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary); }
    .tag.soft { background: var(--bg-secondary); color: var(--text-secondary); }
    .so { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); } .so li.r { color: var(--success-base); font-weight: 700; }
    .bimg { max-width: 100%; max-height: 140px; border-radius: 8px; border: 1px solid var(--border); align-self: flex-start; }
    .bf { display: flex; justify-content: space-between; align-items: center; margin-top: auto; }
    .muted { color: var(--text-muted); } .small { font-size: 12.5px; }
    .np { display: flex; flex-direction: column; gap: 12px; }
    .np label { display: flex; flex-direction: column; gap: 5px; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
    .seg { display: flex; padding: 3px; border-radius: 12px; background: var(--bg-secondary); gap: 3px; }
    .seg button { flex: 1; padding: 8px; border: 0; border-radius: 9px; background: none; font-weight: 600; cursor: pointer; color: var(--text-secondary); }
    .seg button.on { background: var(--bg-surface); color: var(--text-primary); box-shadow: 0 1px 3px rgba(0,0,0,.08); }
    .opt { display: flex; justify-content: space-between; align-items: center; gap: 10px; text-align: left; padding: 11px 13px; border-radius: 12px; border: 1px solid var(--border); background: var(--bg-surface); cursor: pointer; color: var(--text-primary); }
    .opt:hover { border-color: var(--primary); } .opt span { display: flex; flex-direction: column; } .opt small { color: var(--text-secondary); font-size: 12.5px; }
    .opt em { font-style: normal; color: var(--primary); font-weight: 700; font-size: 13px; white-space: nowrap; }
    .secs { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; } .secs small { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); margin-right: 4px; }
    .chip { padding: 5px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-surface); font-size: 13px; font-weight: 600; cursor: pointer; color: var(--text-secondary); }
    .chip.on { background: var(--primary); border-color: var(--primary); color: #fff; }
    @media (max-width: 720px) { .upd, .nums:nth-of-type(2) { display: none; } .row { flex-wrap: wrap; } }
  `],
})
export class TestsHomeComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  tab = signal<'papers' | 'bank'>('papers');
  papers = signal<any[]>([]);
  loading = signal(true);
  options = signal<any[]>([]);
  todo = computed(() => this.options().filter(o => !o.paperId && (!o.date || new Date(o.date).getTime() >= Date.now() - 86400000)));
  newOpen = signal(false);
  creating = signal(false);
  search = ''; status = '';
  typeLabel = typeLabel;
  label = (s: string) => STATUS_TEXT[s]?.label || s;
  tone = (s: string) => STATUS_TEXT[s]?.tone || 'muted';

  ngOnInit(): void {
    this.load();
    this.api.get<any>('/tests/exam-papers').subscribe({ next: (r) => this.options.set((r?.data ?? r)?.items || []), error: () => this.options.set([]) });
  }
  private loadTimer: any;
  load() {
    clearTimeout(this.loadTimer);
    this.loadTimer = setTimeout(() => {
      this.api.get<any>('/tests/papers', { search: this.search || undefined, status: this.status || undefined }).subscribe({
        next: (r) => { this.papers.set((r?.data ?? r)?.items || []); this.loading.set(false); },
        error: () => { this.papers.set([]); this.loading.set(false); },
      });
    }, this.search ? 300 : 0);
  }
  open(id: string) { this.newOpen.set(false); this.router.navigate(['/tests', id]); }

  // ── new paper
  newKind: 'exam' | 'class' = 'exam';
  places = signal<{ all: boolean; places: any[] }>({ all: false, places: [] });
  classes = signal<any[]>([]);
  subjects = signal<any[]>([]);
  nf: { title: string; pick: string; sections: string[]; maxMarks: number | null; mode: string } = { title: '', pick: '', sections: [], maxMarks: null, mode: 'offline' };
  openNew() {
    this.newOpen.set(true);
    this.newKind = this.options().some(o => !o.paperId) ? 'exam' : 'class';
    this.api.get<any>('/tests/places').subscribe({ next: (r) => this.places.set(r?.data ?? r) });
    if (!this.classes().length) this.api.get<any>('/classes').subscribe({ next: (r: any) => { const d = r?.data?.data || r?.data || r || []; this.classes.set(Array.isArray(d) ? d : []); } });
    this.loadSubjects();
  }
  private loadSubjects() { if (!this.subjects().length) this.api.get<any>('/subjects', { limit: 500 }).subscribe({ next: (r: any) => { const d = r?.data?.data || r?.data || r || []; this.subjects.set(Array.isArray(d) ? d : []); } }); }
  /** class + subject pairs this person can make a test for */
  choices = computed(() => {
    const pl = this.places();
    if (pl.all) {
      const subs = this.subjects();
      return this.classes().flatMap((c: any) => {
        const ids = (c.subjects || []).map((s: any) => String(s?._id || s));
        // a class with no subjects linked yet: offer every subject
        return subs.filter((s: any) => !ids.length || ids.includes(String(s._id))).map((s: any) => ({ key: `${c._id}|${s._id}`, label: `${c.name} · ${s.name}`, sections: (c.sections || []).map((x: any) => x.name || x), whole: true }));
      });
    }
    const map = new Map<string, any>();
    for (const p of pl.places) for (const s of p.subjects) {
      const k = `${p.classId}|${s._id}`;
      const cur = map.get(k) || { key: k, label: `${p.className} · ${s.name}`, sections: [] as string[], whole: false };
      if (p.section) cur.sections.push(p.section); else cur.whole = true;
      map.set(k, cur);
    }
    return [...map.values()];
  });
  pickSections() { return this.choices().find(c => c.key === this.nf.pick)?.sections || []; }
  canWholeClass() { return !!this.choices().find(c => c.key === this.nf.pick)?.whole; }
  pickChanged() { const c = this.choices().find(x => x.key === this.nf.pick); this.nf.sections = c && !c.whole ? [...c.sections] : []; }
  toggleNewSection(s: string) { this.nf.sections = this.nf.sections.includes(s) ? this.nf.sections.filter(x => x !== s) : [...this.nf.sections, s]; }

  createFromExam(o: any) {
    this.creating.set(true);
    this.api.post<any>('/tests/papers', { examId: o.examId, scheduleId: o.scheduleId, mode: 'offline' }).subscribe({
      next: (r) => { this.creating.set(false); this.open((r?.data ?? r)._id); },
      error: (e) => { this.creating.set(false); const id = e?.error?.paperId || e?.error?.message?.paperId; if (id) { this.open(id); return; } if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not make the paper'); },
    });
  }
  createClassTest() {
    const [cls, subject] = this.nf.pick.split('|');
    if (!this.canWholeClass() && !this.nf.sections.length) { this.toast.error('Choose at least one section'); return; }
    this.creating.set(true);
    this.api.post<any>('/tests/papers', { class: cls, subject, sections: this.nf.sections, title: this.nf.title || undefined, maxMarks: this.nf.maxMarks || undefined, mode: this.nf.mode }).subscribe({
      next: (r) => { this.creating.set(false); this.open((r?.data ?? r)._id); },
      error: (e) => { this.creating.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not make the paper'); },
    });
  }

  // ── bank
  bank = signal<any[]>([]);
  bankTotal = signal(0);
  bankSearch = ''; bankSubject = ''; bankType = ''; bankMine = false;
  private bankTimer: any;
  loadBank() {
    this.loadSubjects();
    clearTimeout(this.bankTimer);
    this.bankTimer = setTimeout(() => this.api.get<any>('/tests/bank', { search: this.bankSearch || undefined, subject: this.bankSubject || undefined, type: this.bankType || undefined, mine: this.bankMine || undefined, limit: 60 }).subscribe({
      next: (r) => { const d = r?.data ?? r; this.bank.set(d.items || []); this.bankTotal.set(d.total || 0); },
      error: () => this.bank.set([]),
    }), 250);
  }
  async removeBank(q: any) {
    if (!(await this.confirmBox.ask({ title: 'Remove this question from the bank? Papers that already use it keep their copy.', danger: true, confirm: 'Remove' }))) return;
    this.api.delete<any>(`/tests/bank/${q._id}`).subscribe({ next: () => { this.toast.success('Removed from the bank'); this.loadBank(); } });
  }
}
