import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';

import { ConfirmService } from '../../core/services/confirm.service';
interface Yr { _id: string; name: string; stage: 'past' | 'current' | 'next' | 'later'; isCurrent: boolean; students: number; startDate: string }
interface Sec { section: string; students: number; promoted: number; retained: number; graduated: number; waiting: number; state: 'todo' | 'partly' | 'done' | 'empty'; nextPlaces: { className: string; section: string; n: number }[] }
interface Cls { classId: string; name: string; isLast: boolean; defaultNext: { classId: string; name: string } | null; sections: Sec[] }

/**
 * Promotions: moving every class into the next school year.
 * For each section: promote everyone, keep some back, or graduate the last class.
 * Next year's places are booked now; students move when the new year is made current.
 */
@Component({
  selector: 'app-promotion-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, PersonAvatarComponent, SidePanelComponent],
  template: `
    <div class="page">
      <header class="top">
        <div>
          <h1>Promotions</h1>
          <p class="sum">At the end of a school year, decide where every class goes next year. Students keep their class until the new year starts.</p>
        </div>
      </header>

      @let O = ov();
      @if (loading() && !O) {
        <div class="sk big"></div><div class="sk"></div><div class="sk"></div>
      } @else if (failed()) {
        <div class="empty"><app-icon name="alert" [size]="30" /><h3>This didn’t load</h3><p>Check your connection and try again.</p><button class="btn btn-primary" (click)="load()">Try again</button></div>
      } @else if (O) {
        <section class="pair" aria-label="Years">
          <label><span>Year that is ending</span>
            <select class="form-select" [ngModel]="fromId()" (ngModelChange)="pickFrom($event)">
              @for (y of O.years; track y._id) { <option [value]="y._id">{{ y.name }}{{ y.isCurrent ? ' (current)' : '' }}</option> }
            </select></label>
          <app-icon name="arrow-right" [size]="20" class="arrow" />
          <label><span>Next year</span>
            <select class="form-select" [ngModel]="O.to?._id || ''" (ngModelChange)="pickTo($event)" [disabled]="!laterYears().length">
              @if (!laterYears().length) { <option value="">None yet</option> }
              @for (y of laterYears(); track y._id) { <option [value]="y._id">{{ y.name }}{{ y.isCurrent ? ' (current)' : '' }}</option> }
            </select></label>
          @if (O.totals && O.to) {
            <div class="prog">
              <div class="pt"><b>{{ O.totals.decided | number }}</b> of {{ O.totals.students | number }} students decided · {{ O.totals.sectionsDone }} of {{ O.totals.sections }} sections done</div>
              <div class="bar" role="progressbar" [attr.aria-valuenow]="pct()" aria-valuemin="0" aria-valuemax="100"><i [style.width.%]="pct()"></i></div>
            </div>
          }
        </section>

        @if (!O.to) {
          <div class="empty">
            <app-icon name="calendar" [size]="32" />
            <h3>Create {{ guessNext(O.from?.name) || 'next year' }} first</h3>
            <p>Promotions move students from {{ O.from?.name }} into the year after it. That year doesn’t exist yet.</p>
            <a class="btn btn-primary" routerLink="/academic-years">Open Academic Years</a>
          </div>
        } @else {
          @if (O.to.isCurrent) {
            <div class="note info"><app-icon name="info" [size]="17" /><span><b>{{ O.to.name }} has already started.</b> Decisions made now move students straight away, and can no longer be undone here.</span></div>
          } @else if (O.totals && O.totals.waiting === 0 && O.totals.students) {
            <div class="note ok"><app-icon name="check-circle" [size]="17" /><span><b>Every class has a decision.</b> When {{ O.to.name }} begins, make it the current year; booked students move into their new classes then.</span><a class="btn btn-primary btn-sm" routerLink="/academic-years">Open Academic Years</a></div>
          } @else {
            <details class="how">
              <summary><app-icon name="help-circle" [size]="16" /> How this works</summary>
              <ol>
                <li><b>Open a section</b> and check its students. Their average marks for {{ O.from?.name }} are shown to help you decide.</li>
                <li><b>Tick “Keep back”</b> for anyone repeating the class. Everyone else is promoted to the class you choose. The last class graduates instead.</li>
                <li><b>Nothing moves yet.</b> Students stay in their {{ O.from?.name }} class for attendance, fees and exams. Their {{ O.to.name }} place is booked.</li>
                <li><b>When {{ O.to.name }} starts</b>, make it the current year in Academic Years. Everyone moves across at once; graduates leave the class lists.</li>
              </ol>
              <p>Made a mistake? Open the section and undo it, any time before {{ O.to.name }} starts.</p>
            </details>
          }

          <div class="ftabs" role="tablist" aria-label="Show">
            @for (f of filters; track f.v) {
              <button type="button" role="tab" [class.on]="show() === f.v" [attr.aria-selected]="show() === f.v" (click)="show.set(f.v)">{{ f.label }} <span class="n">{{ count(f.v) }}</span></button>
            }
          </div>

          <div class="classes">
            @for (c of visible(); track c.classId) {
              <article class="cls">
                <header>
                  <h2>{{ c.name }}</h2>
                  <span class="dest">@if (c.isLast) { <app-icon name="award" [size]="14" /> Graduates } @else { <app-icon name="arrow-right" [size]="14" /> {{ c.defaultNext?.name }} }</span>
                </header>
                <div class="secs">
                  @for (s of shown(c); track s.section) {
                    <button type="button" class="sec" [class]="'sec ' + s.state" (click)="openSection(c, s)" [attr.aria-label]="c.name + ' ' + s.section + ': ' + stateLabel(s)">
                      <span class="sn">{{ s.section ? 'Section ' + s.section : c.name }}</span>
                      <span class="sc">{{ s.students }} student{{ s.students === 1 ? '' : 's' }}</span>
                      <span class="st">
                        @switch (s.state) {
                          @case ('done') { <app-icon name="check-circle" [size]="14" /> }
                          @case ('partly') { <app-icon name="clock" [size]="14" /> }
                          @default { <app-icon name="circle" [size]="14" /> }
                        }
                        {{ stateLabel(s) }}
                      </span>
                      @if (s.nextPlaces.length) { <span class="np">→ {{ placesText(s) }}</span> }
                    </button>
                  }
                </div>
              </article>
            } @empty {
              <div class="empty small"><p>No sections here.</p><button class="btn btn-ghost btn-sm" (click)="show.set('all')">Show all</button></div>
            }
          </div>
        }
      }
    </div>

    <app-side-panel [open]="!!sec()" (closed)="sec.set(null)" width="620px">
      @if (sec(); as S) {
        <div panel-head class="phd">
          <div><h2>{{ S.class.name }}{{ S.class.section ? ' ' + S.class.section : '' }}</h2><p>{{ S.from.name }} → {{ S.to?.name }}</p></div>
        </div>
      }
      @if (sec(); as S) {
        @if (waiting().length) {
          @if (canDecide) {
            <div class="dest-box">
              @if (S.isLast) {
                <label class="radio"><input type="radio" name="mode" [checked]="mode === 'graduate'" (change)="mode = 'graduate'" /> <span><b>Graduate</b><small>They finish school. They leave the class lists when {{ S.to?.name }} starts.</small></span></label>
                <label class="radio"><input type="radio" name="mode" [checked]="mode === 'promote'" (change)="mode = 'promote'" /> <span><b>Promote to another class</b></span></label>
              }
              @if (mode === 'promote') {
                <div class="form">
                  <label class="fl"><span>Promote to</span>
                    <select class="form-select" [(ngModel)]="toClassId" (ngModelChange)="toSection = sectionsOf($event)[0] || ''">
                      <option value="">Choose a class</option>
                      @for (c of S.classes; track c._id) { @if (c._id !== S.class._id) { <option [value]="c._id">{{ c.name }}</option> } }
                    </select></label>
                  @if (sectionsOf(toClassId).length) {
                    <label class="fl"><span>Section</span>
                      <select class="form-select" [(ngModel)]="toSection">@for (x of sectionsOf(toClassId); track x) { <option [value]="x">{{ x }}</option> }</select></label>
                  }
                </div>
              }
            </div>
          }
          <h4 class="sub">Waiting for a decision ({{ waiting().length }})
            @if (canDecide) { <span class="hint">Tick anyone who repeats {{ S.class.name }}</span> }
          </h4>
          <ul class="kids">
            @for (k of waiting(); track k._id) {
              <li [class.kb]="keep.has(k._id)">
                <app-person-avatar [name]="k.name" [photo]="k.photo" [size]="34" />
                <div class="kn"><b>{{ k.name }}</b><small>{{ k.admissionNumber }}{{ k.rollNumber ? ' · Roll ' + k.rollNumber : '' }}</small></div>
                <span class="avg" [class.low]="k.average !== null && k.average < 40" [title]="k.exams ? 'Average of ' + k.exams + ' exam results in ' + S.from.name : 'No exam results this year'">
                  {{ k.average !== null ? (k.average | number: '1.0-1') + '%' : 'No marks' }}
                </span>
                @if (canDecide) {
                  <label class="kbk"><input type="checkbox" [checked]="keep.has(k._id)" (change)="toggleKeep(k._id)" /> Keep back</label>
                }
              </li>
            }
          </ul>
        }
        @if (decided().length) {
          <h4 class="sub">Decided ({{ decided().length }})</h4>
          <ul class="kids">
            @for (k of decided(); track k._id) {
              <li>
                <app-person-avatar [name]="k.name" [photo]="k.photo" [size]="34" />
                <div class="kn"><b>{{ k.name }}</b><small>{{ k.admissionNumber }}</small></div>
                <span [class]="'pill ' + k.outcome">{{ outcomeLabel(k.outcome) }}</span>
                <span class="to">{{ k.outcome === 'graduated' ? 'Leaves school' : k.next ? k.next.className + (k.next.section ? ' ' + k.next.section : '') : '' }}</span>
                @if (canDecide && !S.to?.isCurrent) { <button type="button" class="xbtn" (click)="undo([k._id], k.name)" [attr.aria-label]="'Undo ' + k.name" title="Undo"><app-icon name="rotate-ccw" [size]="15" /></button> }
              </li>
            }
          </ul>
        }
        @if (!S.students.length) { <p class="muted">No students in this section in {{ S.from.name }}.</p> }
      }
      <div panel-foot>
        @if (sec(); as S) {
          @if (waiting().length && canDecide) {
            <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || (mode === 'promote' && (!toClassId || (sectionsOf(toClassId).length && !toSection)))" (click)="decide()">
              <app-icon name="check" [size]="15" /> {{ decideLabel() }}
            </button>
          }
          @if (decided().length && canDecide && !S.to?.isCurrent) {
            <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy()" (click)="undo(null, '')"><app-icon name="rotate-ccw" [size]="15" /> Undo this section</button>
          }
          <button type="button" class="btn btn-ghost btn-sm" (click)="sec.set(null)">Close</button>
        }
      </div>
    </app-side-panel>
  `,
  styles: [`
    .page { display: flex; flex-direction: column; gap: 14px; }
    h1 { margin: 0; font-size: clamp(24px, 3vw, 30px); letter-spacing: -.02em; } .sum { margin: 4px 0 0; color: var(--text-muted); font-size: 14.5px; max-width: 700px; }
    .pair { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; padding: 16px 18px; border-radius: 18px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-sm); }
    .pair label { display: flex; flex-direction: column; gap: 5px; min-width: 170px; } .pair label span { font-size: 12.5px; font-weight: 650; color: var(--text-muted); }
    .arrow { color: var(--text-muted); margin-bottom: 10px; }
    .prog { flex: 1; min-width: 260px; display: flex; flex-direction: column; gap: 8px; margin-left: auto; } .pt { font-size: 14px; color: var(--text-secondary); } .pt b { color: var(--text-primary); font-size: 18px; }
    .bar { height: 8px; border-radius: 99px; background: var(--bg-muted); overflow: hidden; } .bar i { display: block; height: 100%; background: var(--brand); border-radius: inherit; transition: width .4s; }
    .note { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 12px 14px; border-radius: 14px; font-size: 13.5px; color: var(--text-secondary); }
    .note span { flex: 1; min-width: 220px; } .note b { color: var(--text-primary); }
    .note.info { background: var(--brand-soft); } .note.info app-icon { color: var(--brand); }
    .note.ok { background: color-mix(in srgb, var(--success-base) 10%, transparent); } .note.ok app-icon { color: var(--success-base); }
    .how { border: 1px solid var(--border-light); border-radius: 14px; padding: 10px 14px; background: var(--bg-surface-solid); font-size: 13.5px; color: var(--text-secondary); }
    .how summary { cursor: pointer; font-weight: 650; color: var(--text-primary); display: flex; align-items: center; gap: 8px; list-style: none; } .how summary::-webkit-details-marker { display: none; }
    .how ol { margin: 10px 0 6px; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; } .how p { margin: 4px 0 2px; }
    .ftabs { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
    .ftabs button { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; padding: 8px 13px; border-radius: 999px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); font: inherit; font-size: 13.5px; font-weight: 650; color: var(--text-secondary); cursor: pointer; }
    .ftabs button.on { background: var(--brand); border-color: var(--brand); color: var(--on-brand); }
    .ftabs .n { font-size: 12px; padding: 1px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); } .ftabs button.on .n { background: rgba(255,255,255,.22); color: inherit; }
    .classes { display: flex; flex-direction: column; gap: 12px; }
    .cls { padding: 14px 16px; border-radius: 18px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-sm); }
    .cls header { display: flex; align-items: baseline; gap: 12px; margin-bottom: 10px; } .cls h2 { margin: 0; font-size: 17px; }
    .dest { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; color: var(--text-muted); font-weight: 600; }
    .secs { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
    .sec { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--border-light); background: var(--bg-muted); font: inherit; text-align: left; cursor: pointer; color: inherit; }
    .sec:hover { border-color: var(--brand); } .sec:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .sn { font-weight: 700; font-size: 14.5px; } .sc { font-size: 12.5px; color: var(--text-muted); }
    .st { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 700; margin-top: 4px; color: var(--text-secondary); }
    .sec.done { background: color-mix(in srgb, var(--success-base) 8%, transparent); border-color: color-mix(in srgb, var(--success-base) 30%, var(--border-light)); } .sec.done .st { color: var(--success-base); }
    .sec.partly .st { color: var(--warning-base); }
    .np { font-size: 12px; color: var(--text-muted); }
    .empty { text-align: center; padding: 50px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); }
    .empty h3 { color: var(--text-primary); margin: 12px 0 4px; } .empty p { margin: 0 0 16px; } .empty.small { padding: 24px; }
    .sk { height: 90px; border-radius: 18px; background: var(--bg-muted); animation: pulse 1.2s ease-in-out infinite alternate; } .sk.big { height: 110px; } @keyframes pulse { to { opacity: .5; } }
    .phd h2 { margin: 0; font-size: 20px; } .phd p { margin: 2px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .dest-box { padding: 14px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--brand) 30%, var(--border-light)); background: color-mix(in srgb, var(--brand) 4%, transparent); margin-bottom: 14px; display: flex; flex-direction: column; gap: 10px; }
    .radio { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; } .radio span { display: flex; flex-direction: column; } .radio small { color: var(--text-muted); font-size: 12.5px; }
    .form { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .fl { display: flex; flex-direction: column; gap: 5px; } .fl > span { font-size: 12.5px; font-weight: 650; color: var(--text-muted); }
    .sub { margin: 6px 0 8px; font-size: 13px; color: var(--text-muted); font-weight: 700; display: flex; justify-content: space-between; gap: 10px; } .hint { font-weight: 500; }
    .kids { list-style: none; margin: 0 0 14px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .kids li { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; border: 1px solid var(--border-light); }
    .kids li.kb { border-color: var(--warning-base); background: color-mix(in srgb, var(--warning-base) 7%, transparent); }
    .kn { flex: 1; min-width: 0; } .kn b { display: block; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .kn small { color: var(--text-muted); font-size: 12px; }
    .avg { font-size: 13px; font-weight: 700; color: var(--text-secondary); min-width: 64px; text-align: right; } .avg.low { color: var(--danger-base); }
    .kbk { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .pill.promoted { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .pill.retained { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--warning-base); }
    .pill.graduated { background: var(--brand-soft); color: var(--brand); }
    .to { font-size: 12.5px; color: var(--text-muted); min-width: 80px; text-align: right; }
    .xbtn { border: 0; background: none; color: var(--text-muted); width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; cursor: pointer; } .xbtn:hover { background: var(--bg-muted); color: var(--text-primary); }
    .muted { color: var(--text-muted); }
    @media (max-width: 640px) { .form { grid-template-columns: 1fr; } .avg { min-width: 0; } .kids li { flex-wrap: wrap; } .prog { margin-left: 0; } }
  `],
})
export class PromotionListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);

  readonly ov = signal<any>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly busy = signal(false);
  readonly fromId = signal('');
  readonly toId = signal('');
  readonly show = signal<'all' | 'todo' | 'done'>('all');
  readonly sec = signal<any>(null);
  readonly filters: { v: 'all' | 'todo' | 'done'; label: string }[] = [{ v: 'all', label: 'All sections' }, { v: 'todo', label: 'Still to do' }, { v: 'done', label: 'Done' }];
  readonly laterYears = computed(() => {
    const O = this.ov(); if (!O?.from) return [];
    return (O.years as Yr[]).filter(y => new Date(y.startDate) > new Date(O.from.startDate));
  });
  readonly pct = computed(() => { const t = this.ov()?.totals; return t?.students ? Math.round((t.decided / t.students) * 100) : 0; });
  readonly waiting = computed(() => (this.sec()?.students || []).filter((k: any) => k.outcome === 'waiting'));
  readonly decided = computed(() => (this.sec()?.students || []).filter((k: any) => k.outcome !== 'waiting'));
  readonly visible = computed(() => ((this.ov()?.classes || []) as Cls[]).filter(c => this.shown(c).length));
  canDecide = false;
  keep = new Set<string>();
  mode: 'promote' | 'graduate' = 'promote';
  toClassId = ''; toSection = '';
  private openKey: { classId: string; section: string } | null = null;

  ngOnInit(): void {
    this.canDecide = this.auth.hasPermission('promotion:create') || this.auth.hasPermission('promotion:execute');
    this.load();
  }

  load(): void {
    this.loading.set(true); this.failed.set(false);
    const p: any = {};
    if (this.fromId()) p.fromYear = this.fromId();
    if (this.toId()) p.toYear = this.toId();
    this.api.get<any>('/year-end/overview', p).subscribe({
      next: (r: any) => {
        const d = r?.data ?? r;
        this.ov.set(d); this.loading.set(false);
        if (d?.from) this.fromId.set(String(d.from._id));
        if (d?.to) this.toId.set(String(d.to._id));
      },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }
  pickFrom(id: string): void { this.fromId.set(id); this.toId.set(''); this.load(); }
  pickTo(id: string): void { this.toId.set(id); this.load(); }

  shown(c: Cls): Sec[] {
    const v = this.show();
    return c.sections.filter(s => s.students && (v === 'all' || (v === 'done' ? s.state === 'done' : s.state !== 'done')));
  }
  count(v: 'all' | 'todo' | 'done'): number {
    let n = 0;
    for (const c of (this.ov()?.classes || []) as Cls[]) for (const s of c.sections) if (s.students && (v === 'all' || (v === 'done' ? s.state === 'done' : s.state !== 'done'))) n++;
    return n;
  }
  stateLabel(s: Sec): string {
    if (s.state === 'done') {
      const parts = [s.promoted && `${s.promoted} promoted`, s.retained && `${s.retained} kept back`, s.graduated && `${s.graduated} graduating`].filter(Boolean);
      return parts.join(' · ') || 'Done';
    }
    if (s.state === 'partly') return `${s.waiting} still to decide`;
    return 'Not started';
  }
  placesText(s: Sec): string { return s.nextPlaces.slice(0, 2).map(p => `${p.className}${p.section ? ' ' + p.section : ''}`).join(', ') + (s.nextPlaces.length > 2 ? '…' : ''); }
  outcomeLabel(o: string): string { return o === 'promoted' ? 'Promoted' : o === 'retained' ? 'Kept back' : 'Graduating'; }
  guessNext(name?: string): string {
    const m = /(\d{4})\s*[-/]\s*(\d{2,4})/.exec(name || ''); if (!m) return '';
    const a = +m[1] + 1, b = m[2].length === 2 ? String((+m[2] + 1) % 100).padStart(2, '0') : String(+m[2] + 1);
    return `${a}-${b}`;
  }

  openSection(c: Cls, s: Sec): void {
    this.openKey = { classId: c.classId, section: s.section };
    this.keep = new Set(); this.mode = c.isLast ? 'graduate' : 'promote';
    this.toClassId = c.defaultNext?.classId || ''; this.toSection = '';
    this.fetchSection(true);
  }
  private fetchSection(first = false): void {
    const k = this.openKey; const O = this.ov(); if (!k || !O?.from) return;
    this.api.get<any>('/year-end/section', { fromYear: O.from._id, toYear: O.to?._id, classId: k.classId, section: k.section || undefined }).subscribe({
      next: (r: any) => {
        const d = r?.data ?? r; this.sec.set(d);
        if (first && d.defaultNext) { this.toClassId = String(d.defaultNext.classId); this.toSection = d.defaultNext.section || this.sectionsOf(this.toClassId)[0] || ''; }
      },
      error: (e) => this.err(e, 'Section didn’t load'),
    });
  }
  sectionsOf(classId: string): string[] { return (this.sec()?.classes || []).find((c: any) => c._id === classId)?.sections || []; }
  toggleKeep(id: string): void { const n = new Set(this.keep); n.has(id) ? n.delete(id) : n.add(id); this.keep = n; }
  decideLabel(): string {
    const w = this.waiting().length, k = [...this.keep].filter(id => this.waiting().some((x: any) => x._id === id)).length, go = w - k;
    const S = this.sec();
    const main = this.mode === 'graduate' ? `Graduate ${go}` : `Promote ${go} to ${S?.classes.find((c: any) => c._id === this.toClassId)?.name || '…'}${this.toSection ? ' ' + this.toSection : ''}`;
    return k ? `${main}, keep back ${k}` : main;
  }
  async decide(): Promise<void> {
    const S = this.sec(); const O = this.ov(); if (!S || !O) return;
    const go = this.waiting().length - this.keep.size;
    const where = this.mode === 'graduate' ? 'graduate' : `move to ${S.classes.find((c: any) => c._id === this.toClassId)?.name} ${this.toSection}`.trim();
    if (!(await this.confirmBox.ask({ title: `${S.class.name}${S.class.section ? ' ' + S.class.section : ''}: ${go} student${go === 1 ? '' : 's'} ${where}${this.keep.size ? `, ${this.keep.size} repeat ${S.class.name}` : ''} in ${S.to?.name}.\n\n${S.to?.isCurrent ? 'This year has already started, so they move now.' : `They stay in their class until ${S.to?.name} starts. You can undo this until then.`}`, confirm: 'Confirm' }))) return;
    this.busy.set(true);
    const body: any = { fromYear: O.from._id, toYear: O.to._id, classId: S.class._id, section: S.class.section || undefined, keepBack: [...this.keep] };
    if (this.mode === 'graduate') body.graduate = true; else { body.toClassId = this.toClassId; body.toSection = this.toSection || undefined; }
    this.api.post<any>('/year-end/section', body).subscribe({
      next: (r: any) => {
        const d = r?.data ?? r; this.busy.set(false);
        const parts = [d.promoted && `${d.promoted} promoted`, d.retained && `${d.retained} kept back`, d.graduated && `${d.graduated} graduating`].filter(Boolean).join(', ');
        if (d.failed?.length) this.toast.warning(`${parts || 'Nothing saved'}; ${d.failed.length} not saved`, `${d.failed[0].name}: ${d.failed[0].reason}`);
        else this.toast.success('Saved', parts);
        this.keep = new Set(); this.fetchSection(); this.load();
      },
      error: (e) => this.err(e, 'Not saved'),
    });
  }
  async undo(ids: string[] | null, name: string): Promise<void> {
    const S = this.sec(); const O = this.ov(); if (!S || !O) return;
    if (!(await this.confirmBox.ask({ title: ids ? `Undo the decision for ${name}?` : `Undo all decisions for ${S.class.name}${S.class.section ? ' ' + S.class.section : ''}? Their ${S.to?.name} places are removed.`, danger: true }))) return;
    this.busy.set(true);
    this.api.post<any>('/year-end/section/undo', { fromYear: O.from._id, toYear: O.to._id, classId: S.class._id, section: S.class.section || undefined, ...(ids ? { studentIds: ids } : {}) }).subscribe({
      next: (r: any) => { this.busy.set(false); this.toast.success('Undone', `${(r?.data ?? r).undone} back to waiting`); this.fetchSection(); this.load(); },
      error: (e) => this.err(e, 'Not undone'),
    });
  }
  private err(e: any, title: string) { const m = e?.error?.message; this.toast.error(title, Array.isArray(m) ? m[0] : m || 'Please try again.'); this.busy.set(false); }
}
