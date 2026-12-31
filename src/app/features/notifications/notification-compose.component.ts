import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, WritableSignal, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, debounceTime, switchMap, of, catchError } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';

import { ConfirmService } from '../../core/services/confirm.service';
type Mode = 'everyone' | 'groups' | 'classes' | 'people' | 'smart';
type Kind = 'student' | 'parent' | 'teacher' | 'staff';
interface Person { kind: Kind; id: string; name: string; detail?: string; hasLogin?: boolean }
interface Reach { total: number; counts: Record<string, number>; noLogin: Record<string, number>; label: string }

export interface ComposePrefill {
  title?: string;
  message?: string;
  type?: string;
  priority?: string;
  audience?: any;
  /** Names for hand-picked people, if known. */
  people?: Person[];
}

const TEMPLATES = [
  { key: 'general', label: 'Notice', icon: 'megaphone', type: 'announcement', title: '', message: '' },
  { key: 'holiday', label: 'Holiday', icon: 'calendar', type: 'holiday', title: 'School holiday', message: 'Dear parents, the school will remain closed on [date] for [reason]. Classes will resume on [date].' },
  { key: 'fee', label: 'Fee reminder', icon: 'wallet', type: 'fee', title: 'Fee reminder', message: 'Dear parent, this is a reminder that the school fee is due. Please pay at the school office or online at the earliest. Thank you.' },
  { key: 'meeting', label: 'Parent meeting', icon: 'users', type: 'meeting', title: 'Parent-teacher meeting', message: 'Dear parents, a parent-teacher meeting will be held on [date] at [time]. Your presence is requested.' },
  { key: 'exam', label: 'Exam', icon: 'book', type: 'exam', title: 'Exam schedule', message: 'The [term] exams will start on [date]. Please check the timetable and prepare well.' },
  { key: 'event', label: 'Event', icon: 'sparkles', type: 'event', title: '', message: 'We are happy to invite you to [event] on [date] at [time].' },
  { key: 'homework', label: 'Homework', icon: 'edit', type: 'assignment', title: 'Homework', message: '' },
  { key: 'urgent', label: 'Urgent alert', icon: 'alert', type: 'alert', title: 'Important', message: '', priority: 'urgent' },
];

const GROUPS = [
  { key: 'parents', label: 'All parents', icon: 'parents' },
  { key: 'students', label: 'All students', icon: 'students' },
  { key: 'teachers', label: 'All teachers', icon: 'teacher' },
  { key: 'staff', label: 'Office staff', icon: 'school', hint: 'Principal, accounts, library, reception' },
];

/**
 * Write a message and choose exactly who gets it:
 * everyone, whole groups, classes / sections (students, parents and/or teachers),
 * hand-picked people, or smart lists (e.g. parents of students with late fees).
 * Shows live how many people it will reach before sending.
 */
@Component({
  selector: 'app-notification-compose',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="modal-backdrop" (click)="close.emit()">
      <div class="nc modal-content" role="dialog" aria-label="New message" (click)="$event.stopPropagation()">
        <header class="nc-head">
          <div><h2>New message</h2><p>Choose who gets it, write it, send. That's it.</p></div>
          <button class="close-btn" (click)="close.emit()" aria-label="Close"><app-icon name="x" [size]="18" /></button>
        </header>

        <div class="nc-body">
          <!-- ── WHO ── -->
          <section class="who">
            <h3><span class="step">1</span> Who should get it?</h3>
            @if (limited()) { <p class="lim"><app-icon name="info" [size]="13" /> As a teacher you can message your own classes and their students and parents.</p> }
            <div class="modes" role="tablist">
              @for (m of modes(); track m.key) {
                <button role="tab" [class.on]="mode() === m.key" (click)="mode.set(m.key)">
                  <app-icon [name]="m.icon" [size]="16" /> {{ m.label }}
                  @if (modeCount(m.key)) { <em>{{ modeCount(m.key) }}</em> }
                </button>
              }
            </div>

            <div class="pane">
              @switch (mode()) {
                @case ('everyone') {
                  <button class="big" [class.on]="everyone()" (click)="everyone.set(!everyone()); changed()">
                    <span class="tick">@if (everyone()) { <app-icon name="check" [size]="14" [stroke]="3" /> }</span>
                    <span><strong>Everyone in the school</strong><small>All parents, students, teachers and staff who use the app</small></span>
                  </button>
                }
                @case ('groups') {
                  <div class="tiles">
                    @for (g of groupsList; track g.key) {
                      <button class="big" [class.on]="groups().has(g.key)" (click)="toggleSet(groups, g.key)">
                        <span class="tick">@if (groups().has(g.key)) { <app-icon name="check" [size]="14" [stroke]="3" /> }</span>
                        <app-icon [name]="g.icon" [size]="18" />
                        <span><strong>{{ g.label }}</strong>@if (g.hint) { <small>{{ g.hint }}</small> }</span>
                      </button>
                    }
                  </div>
                }
                @case ('classes') {
                  <div class="row-label">Send to</div>
                  <div class="chips">
                    @for (w of classWhoList(); track w.key) {
                      <button class="chip" [class.active]="classGroups().has(w.key)" (click)="toggleSet(classGroups, w.key, true)">
                        @if (classGroups().has(w.key)) { <app-icon name="check" [size]="12" [stroke]="3" /> } {{ w.label }}
                      </button>
                    }
                  </div>
                  <div class="row-label">of these classes <button class="link" (click)="allClasses()">{{ classSel().size === classes().length ? 'Clear' : 'Select all' }}</button></div>
                  <div class="cls-list">
                    @for (c of classes(); track c._id) {
                      <div class="cls" [class.on]="classSel().has(c._id)">
                        <button class="cls-main" (click)="toggleClass(c._id)">
                          <span class="tick">@if (classSel().has(c._id)) { <app-icon name="check" [size]="12" [stroke]="3" /> }</span>{{ c.name }}
                        </button>
                        @if (classSel().has(c._id) && c.sections.length > 1) {
                          <span class="secs">
                            <button class="sec" [class.on]="!classSel().get(c._id)!.length" (click)="setSections(c._id, [])">All</button>
                            @for (s of c.sections; track s) {
                              <button class="sec" [class.on]="classSel().get(c._id)!.includes(s)" (click)="toggleSection(c._id, s)">{{ s }}</button>
                            }
                          </span>
                        }
                      </div>
                    } @empty { <p class="muted">No classes yet.</p> }
                  </div>
                }
                @case ('people') {
                  <div class="search">
                    <app-icon name="search" [size]="16" />
                    <input [(ngModel)]="search" (ngModelChange)="find$.next()" placeholder="Type a name, admission no. or phone…" aria-label="Search people" />
                  </div>
                  <div class="chips kinds">
                    @for (k of kindList(); track k.key) {
                      <button class="chip" [class.active]="kind() === k.key" (click)="kind.set(k.key); find$.next()">{{ k.label }}</button>
                    }
                    <select class="form-select mini" [ngModel]="findClass()" (ngModelChange)="findClass.set($event); find$.next()" aria-label="Class">
                      <option value="">Any class</option>
                      @for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
                    </select>
                  </div>
                  <ul class="results">
                    @for (p of results(); track p.kind + p.id) {
                      <li>
                        <button (click)="togglePerson(p)" [class.on]="picked().has(p.kind + ':' + p.id)">
                          <span class="tick">@if (picked().has(p.kind + ':' + p.id)) { <app-icon name="check" [size]="12" [stroke]="3" /> }</span>
                          <span class="av" [class]="'k-' + p.kind">{{ initials(p.name) }}</span>
                          <span class="pm"><strong>{{ p.name }}</strong><small>{{ kindWord(p.kind) }}{{ p.detail ? ' · ' + p.detail : '' }}</small></span>
                          @if (!p.hasLogin) { <span class="nologin" title="Has no app login yet, so won't see in-app messages">no login</span> }
                        </button>
                      </li>
                    } @empty { <li class="muted pad">{{ searching() ? 'Searching…' : 'No one found. Try another name.' }}</li> }
                  </ul>
                  @if (pickedStudents() > 0) {
                    <label class="check"><input type="checkbox" [ngModel]="includeParents()" (ngModelChange)="includeParents.set($event); changed()" /> Also send to the parents of the picked students</label>
                  }
                }
                @case ('smart') {
                  <div class="tiles">
                    <button class="big" [class.on]="smart() === 'fee_late'" (click)="smart.set(smart() === 'fee_late' ? '' : 'fee_late'); changed()">
                      <span class="tick">@if (smart() === 'fee_late') { <app-icon name="check" [size]="14" [stroke]="3" /> }</span>
                      <app-icon name="alert" [size]="18" />
                      <span><strong>Fees are late</strong><small>Students with a bill past its due date</small></span>
                    </button>
                    <button class="big" [class.on]="smart() === 'fee_due'" (click)="smart.set(smart() === 'fee_due' ? '' : 'fee_due'); changed()">
                      <span class="tick">@if (smart() === 'fee_due') { <app-icon name="check" [size]="14" [stroke]="3" /> }</span>
                      <app-icon name="wallet" [size]="18" />
                      <span><strong>Fees not fully paid</strong><small>Any unpaid amount, late or not</small></span>
                    </button>
                  </div>
                  @if (smart()) {
                    <div class="row-label">Send to</div>
                    <div class="chips">
                      @for (w of [{k:'parents',l:'Their parents'},{k:'students',l:'The students'}]; track w.k) {
                        <button class="chip" [class.active]="smartGroups().has(w.k)" (click)="toggleSet(smartGroups, w.k, true)">
                          @if (smartGroups().has(w.k)) { <app-icon name="check" [size]="12" [stroke]="3" /> } {{ w.l }}
                        </button>
                      }
                    </div>
                  }
                }
              }
            </div>

            <!-- what is chosen -->
            @if (chosen().length) {
              <div class="chosen">
                @for (c of chosen(); track c.key) {
                  <span class="pill"><app-icon [name]="c.icon" [size]="13" /> {{ c.label }} <button (click)="removeChosen(c.key)" aria-label="Remove"><app-icon name="x" [size]="12" /></button></span>
                }
                <button class="link" (click)="clearAll()">Clear all</button>
              </div>
            }
          </section>

          <!-- ── WHAT ── -->
          <section class="what">
            <h3><span class="step">2</span> What do you want to say?</h3>
            <div class="chips tpl">
              @for (t of templates; track t.key) {
                <button class="chip" [class.active]="type === t.type && tplKey === t.key" (click)="useTemplate(t)"><app-icon [name]="t.icon" [size]="13" /> {{ t.label }}</button>
              }
            </div>
            <input class="form-input title" [(ngModel)]="title" maxlength="200" placeholder="Title, e.g. School closed on Monday" aria-label="Title" />
            <textarea class="form-input msg" [(ngModel)]="message" maxlength="5000" rows="6" placeholder="Write your message…" aria-label="Message"></textarea>
            <div class="msg-meta">
              @if (hasBlanks()) { <span class="warn"><app-icon name="edit" [size]="12" /> Fill in the [brackets]</span> }
              <span>{{ message.length }}/5000</span>
            </div>
            <div class="row-label">How important?</div>
            <div class="chips">
              @for (p of prios; track p.key) {
                <button class="chip" [class.active]="priority === p.key" [class]="'chip pr-' + p.key + (priority === p.key ? ' active' : '')" (click)="priority = p.key">{{ p.label }}</button>
              }
            </div>
            <div class="row-label">When?</div>
            <div class="chips">
              <button class="chip" [class.active]="!scheduleOn" (click)="scheduleOn = false"><app-icon name="send" [size]="12" /> Send now</button>
              <button class="chip" [class.active]="scheduleOn" (click)="scheduleOn = true; ensureTime()"><app-icon name="clock" [size]="12" /> Later</button>
              @if (scheduleOn) { <input type="datetime-local" class="form-input when" [(ngModel)]="when" [min]="minWhen()" aria-label="Send at" /> }
            </div>
            <details class="more">
              <summary>More options</summary>
              <label class="opt">Remove from inboxes after
                <input type="date" class="form-input" [(ngModel)]="expires" [min]="today()" aria-label="Hide after" />
              </label>
            </details>
          </section>
        </div>

        <!-- ── reach + send ── -->
        <footer class="nc-foot">
          <div class="reach">
            @if (!hasTarget()) { <span class="muted"><app-icon name="users" [size]="16" /> Choose who should get it</span> }
            @else if (previewing() && !reach()) { <span class="muted">Counting…</span> }
            @else if (reach()) {
              <span class="num" [class.zero]="!reach()!.total"><strong>{{ reach()!.total }}</strong> {{ reach()!.total === 1 ? 'person' : 'people' }}</span>
              <span class="split">
                @for (g of reachParts(); track g.k) { <span>{{ g.n }} {{ g.k }}</span> }
              </span>
              @if (noLoginTotal()) {
                <span class="nl" [title]="noLoginText()"><app-icon name="alert" [size]="13" /> {{ noLoginTotal() }} without app login won't see it</span>
              }
            }
            @if (previewError()) { <span class="err">{{ previewError() }}</span> }
          </div>
          <div class="acts">
            <button class="btn btn-ghost" (click)="save(false)" [disabled]="busy() || !canSave()">Save draft</button>
            <button class="btn btn-primary send" (click)="save(true)" [disabled]="busy() || !canSend()">
              <app-icon [name]="scheduleOn ? 'clock' : 'send'" [size]="16" />
              {{ busy() ? 'Sending…' : scheduleOn ? 'Schedule' : (reach()?.total ? 'Send to ' + reach()!.total : 'Send') }}
            </button>
          </div>
        </footer>
      </div>
    </div>
  `,
  styles: [`
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; animation: au-fade .15s both; }
    .nc { max-width: 1040px !important; width: 100%; padding: 0 !important; display: flex; flex-direction: column; max-height: 92vh !important; overflow: hidden !important; }
    .nc-head { display: flex; justify-content: space-between; align-items: flex-start; padding: 18px 22px 12px; border-bottom: 1px solid var(--border-light); }
    .nc-head h2 { margin: 0; font-size: 19px; } .nc-head p { margin: 2px 0 0; color: var(--text-muted); font-size: 13px; }
    .nc-body { display: grid; grid-template-columns: 1.1fr 1fr; gap: 0; overflow-y: auto; flex: 1; min-height: 0; }
    .who, .what { padding: 16px 22px; min-width: 0; } .who { border-right: 1px solid var(--border-light); }
    h3 { display: flex; align-items: center; gap: 8px; font-size: 14.5px; margin: 0 0 12px; }
    .step { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; background: var(--brand); color: var(--on-brand); }
    .lim { display: flex; gap: 6px; align-items: center; margin: -4px 0 10px; font-size: 12.5px; color: var(--text-muted); }
    .modes { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px; border-radius: var(--radius-md); background: var(--bg-muted); }
    .modes button { flex: 1 1 auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 8px; border: 0; border-radius: var(--radius-sm); background: none; cursor: pointer; font-weight: 700; font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; }
    .modes button.on { background: var(--bg-surface-solid); color: var(--brand); box-shadow: var(--shadow-sm); }
    .modes em { font-style: normal; font-size: 10.5px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--brand); color: var(--on-brand); display: inline-grid; place-items: center; }
    .pane { padding-top: 12px; min-height: 230px; }
    .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .big { width: 100%; display: flex; align-items: center; gap: 10px; padding: 12px; text-align: left; cursor: pointer; border-radius: var(--radius-md); border: 1.5px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary); }
    .big:hover { border-color: color-mix(in srgb, var(--brand) 50%, transparent); }
    .big.on { border-color: var(--brand); background: var(--brand-softer); }
    .big strong { display: block; font-size: 13.5px; } .big small { display: block; font-size: 12px; color: var(--text-muted); }
    .big > app-icon { color: var(--brand); }
    .tick { width: 20px; height: 20px; flex-shrink: 0; border-radius: 6px; border: 1.5px solid var(--border-color); display: grid; place-items: center; background: var(--bg-surface); color: var(--on-brand); }
    .on > .tick, .on .tick { background: var(--brand); border-color: var(--brand); }
    .row-label { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: var(--text-muted); margin: 12px 0 6px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; } .chip { display: inline-flex; align-items: center; gap: 5px; }
    .link { border: 0; background: none; color: var(--brand); font-weight: 700; font-size: 12px; cursor: pointer; padding: 0; text-transform: none; letter-spacing: 0; }
    .cls-list { display: flex; flex-direction: column; gap: 4px; max-height: 300px; overflow-y: auto; padding-right: 4px; }
    .cls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 4px 6px; border-radius: var(--radius-sm); }
    .cls.on { background: var(--brand-softer); }
    .cls-main { display: inline-flex; align-items: center; gap: 8px; border: 0; background: none; cursor: pointer; font-weight: 650; font-size: 13.5px; color: var(--text-primary); padding: 4px 0; min-width: 120px; text-align: left; }
    .cls-main .tick { width: 18px; height: 18px; }
    .secs { display: inline-flex; gap: 4px; flex-wrap: wrap; }
    .sec { border: 1px solid var(--border-color); background: var(--bg-surface); border-radius: 999px; padding: 2px 10px; font-size: 12px; font-weight: 700; cursor: pointer; color: var(--text-secondary); }
    .sec.on { background: var(--brand); border-color: var(--brand); color: var(--on-brand); }
    .search { display: flex; align-items: center; gap: 8px; padding: 0 12px; height: 42px; border-radius: var(--radius-md); border: 1.5px solid var(--border-color); background: var(--bg-surface); color: var(--text-muted); }
    .search:focus-within { border-color: var(--brand); }
    .search input { flex: 1; border: 0; outline: 0; background: none; font-size: 14px; color: var(--text-primary); }
    .kinds { margin: 8px 0; } .mini { width: auto; height: 30px; padding: 0 28px 0 10px; font-size: 12.5px; }
    .results { list-style: none; margin: 0; padding: 0; max-height: 290px; overflow-y: auto; border: 1px solid var(--border-light); border-radius: var(--radius-md); }
    .results li + li { border-top: 1px solid var(--border-light); }
    .results button { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; background: none; cursor: pointer; text-align: left; color: inherit; }
    .results button:hover { background: var(--bg-muted); } .results button.on { background: var(--brand-softer); }
    .results .tick { width: 18px; height: 18px; }
    .av { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; font-size: 12px; font-weight: 800; flex-shrink: 0; background: var(--brand-soft); color: var(--brand); }
    .av.k-parent { background: color-mix(in srgb, var(--brand-2) 18%, transparent); color: color-mix(in srgb, var(--brand-2) 85%, var(--text-primary)); }
    .av.k-teacher, .av.k-staff { background: var(--bg-muted); color: var(--text-secondary); }
    .pm { flex: 1; min-width: 0; } .pm strong { display: block; font-size: 13.5px; } .pm small { display: block; font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nologin { font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: color-mix(in srgb, var(--warning-base) 16%, transparent); color: color-mix(in srgb, var(--warning-base) 75%, var(--text-primary)); white-space: nowrap; }
    .check { display: flex; gap: 8px; align-items: center; margin-top: 10px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .muted { color: var(--text-muted); font-size: 13px; } .pad { padding: 16px; text-align: center; }
    .chosen { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--border-color); }
    .pill { display: inline-flex; align-items: center; gap: 5px; padding: 4px 4px 4px 10px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); font-size: 12.5px; font-weight: 700; max-width: 100%; }
    .pill button { border: 0; background: none; color: inherit; cursor: pointer; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; }
    .pill button:hover { background: color-mix(in srgb, var(--brand) 20%, transparent); }
    .tpl { margin-bottom: 10px; }
    .title { font-weight: 700; margin-bottom: 8px; } .msg { resize: vertical; min-height: 130px; line-height: 1.5; }
    .msg-meta { display: flex; justify-content: flex-end; gap: 12px; font-size: 11.5px; color: var(--text-muted); margin-top: 4px; } .msg-meta .warn { color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); font-weight: 700; display: inline-flex; gap: 4px; align-items: center; }
    .pr-urgent.active { background: var(--danger-base) !important; border-color: var(--danger-base) !important; color: #fff !important; }
    .pr-high.active { background: color-mix(in srgb, var(--warning-base) 85%, #000) !important; border-color: transparent !important; color: #fff !important; }
    .when { width: auto; height: 34px; }
    .more { margin-top: 12px; font-size: 13px; } .more summary { cursor: pointer; color: var(--text-muted); font-weight: 700; }
    .opt { display: flex; align-items: center; gap: 8px; margin-top: 8px; } .opt input { width: auto; height: 34px; }
    .nc-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 22px; border-top: 1px solid var(--border-light); background: color-mix(in srgb, var(--bg-muted) 55%, transparent); flex-wrap: wrap; }
    .reach { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 13px; min-width: 0; }
    .reach .num strong { font-size: 20px; font-family: var(--font-heading); color: var(--brand); } .reach .num.zero strong { color: var(--danger-base); }
    .split { display: inline-flex; gap: 8px; color: var(--text-secondary); } .split span + span::before { content: '·'; margin-right: 8px; color: var(--text-muted); }
    .nl { display: inline-flex; align-items: center; gap: 4px; color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); font-weight: 600; cursor: help; }
    .err { color: var(--danger-base); font-weight: 600; }
    .acts { display: flex; gap: 8px; } .send { min-width: 150px; justify-content: center; }
    @media (max-width: 880px) { .nc-body { grid-template-columns: 1fr; } .who { border-right: 0; border-bottom: 1px solid var(--border-light); } .tiles { grid-template-columns: 1fr; } }
  `],
})
export class NotificationComposeComponent implements OnInit, OnDestroy {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);

  @Input() prefill: ComposePrefill | null = null;
  @Output() close = new EventEmitter<void>();
  @Output() sent = new EventEmitter<any>();

  readonly templates = TEMPLATES;
  readonly groupsList = GROUPS;
  readonly prios = [{ key: 'medium', label: 'Normal' }, { key: 'high', label: 'Important' }, { key: 'urgent', label: 'Urgent' }];

  readonly limited = signal(false);
  readonly mode = signal<Mode>('groups');
  readonly classes = signal<{ _id: string; name: string; sections: string[] }[]>([]);

  // audience
  readonly everyone = signal(false);
  readonly groups = signal(new Set<string>());
  readonly classSel = signal(new Map<string, string[]>());
  readonly classGroups = signal(new Set<string>(['students', 'parents']));
  readonly picked = signal(new Map<string, Person>());
  readonly includeParents = signal(false);
  readonly smart = signal<'' | 'fee_late' | 'fee_due'>('');
  readonly smartGroups = signal(new Set<string>(['parents']));

  // people search
  search = '';
  readonly kind = signal<'all' | 'students' | 'parents' | 'teachers' | 'staff'>('all');
  readonly findClass = signal('');
  readonly results = signal<Person[]>([]);
  readonly searching = signal(false);
  readonly find$ = new Subject<void>();

  // message
  title = '';
  message = '';
  type = 'announcement';
  tplKey = 'general';
  priority = 'medium';
  scheduleOn = false;
  when = '';
  expires = '';

  readonly reach = signal<Reach | null>(null);
  readonly previewing = signal(false);
  readonly previewError = signal('');
  readonly busy = signal(false);
  private preview$ = new Subject<void>();
  private subs: Subscription[] = [];

  readonly modes = computed(() => {
    const all: { key: Mode; label: string; icon: string }[] = [
      { key: 'everyone', label: 'Everyone', icon: 'school' },
      { key: 'groups', label: 'Groups', icon: 'users' },
      { key: 'classes', label: 'Classes', icon: 'classes' },
      { key: 'people', label: 'People', icon: 'user' },
      { key: 'smart', label: 'Smart lists', icon: 'sparkles' },
    ];
    return this.limited() ? all.filter(m => m.key === 'classes' || m.key === 'people') : all;
  });
  readonly classWhoList = computed(() => [
    { key: 'students', label: 'Students' }, { key: 'parents', label: 'Parents' },
    ...(this.limited() ? [] : [{ key: 'teachers', label: 'Their teachers' }]),
  ]);
  readonly kindList = computed(() => [
    { key: 'all' as const, label: 'Everyone' }, { key: 'students' as const, label: 'Students' }, { key: 'parents' as const, label: 'Parents' },
    ...(this.limited() ? [] : [{ key: 'teachers' as const, label: 'Teachers' }, { key: 'staff' as const, label: 'Staff' }]),
  ]);
  readonly pickedStudents = computed(() => [...this.picked().values()].filter(p => p.kind === 'student').length);

  readonly audience = computed(() => {
    const a: any = {};
    if (this.everyone()) a.everyone = true;
    if (this.groups().size) a.groups = [...this.groups()];
    if (this.classSel().size) {
      a.classes = [...this.classSel()].map(([classId, sections]) => ({ classId, ...(sections.length ? { sections } : {}) }));
      a.classGroups = [...this.classGroups()];
    }
    const p = [...this.picked().values()];
    if (p.length) {
      const by = (k: Kind) => p.filter(x => x.kind === k).map(x => x.id);
      a.people = {};
      for (const [k, key] of [['student', 'students'], ['parent', 'parents'], ['teacher', 'teachers'], ['staff', 'staff']] as const) {
        const ids = by(k); if (ids.length) a.people[key] = ids;
      }
      if (this.includeParents() && by('student').length) a.includeParents = true;
    }
    if (this.smart()) { a.smart = this.smart(); a.smartGroups = [...this.smartGroups()]; }
    return a;
  });
  readonly hasTarget = computed(() => Object.keys(this.audience()).some(k => k !== 'classGroups' && k !== 'smartGroups' && k !== 'includeParents'));

  readonly chosen = computed(() => {
    const out: { key: string; label: string; icon: string }[] = [];
    if (this.everyone()) out.push({ key: 'everyone', label: 'Everyone', icon: 'school' });
    this.groups().forEach(g => out.push({ key: 'g:' + g, label: GROUPS.find(x => x.key === g)?.label || g, icon: 'users' }));
    if (this.classSel().size) {
      const who = [...this.classGroups()].map(w => (w === 'teachers' ? 'teachers' : w)).join(' & ');
      this.classSel().forEach((secs, id) => {
        const c = this.classes().find(x => x._id === id);
        out.push({ key: 'c:' + id, label: `${cap(who)} · ${c?.name || 'Class'}${secs.length ? ' ' + secs.join(', ') : ''}`, icon: 'classes' });
      });
    }
    this.picked().forEach((p, k) => out.push({ key: 'p:' + k, label: p.name, icon: p.kind === 'parent' ? 'parents' : p.kind === 'student' ? 'students' : 'user' }));
    if (this.smart()) out.push({ key: 'smart', label: `${cap([...this.smartGroups()].join(' & '))} · ${this.smart() === 'fee_late' ? 'late fees' : 'unpaid fees'}`, icon: 'sparkles' });
    return out;
  });

  readonly reachParts = computed(() => {
    const c = this.reach()?.counts || {};
    return [['parents', c['parents']], ['students', c['students']], ['teachers', c['teachers']], ['staff', c['staff']]]
      .filter(([, n]) => (n as number) > 0).map(([k, n]) => ({ k: k as string, n: n as number }));
  });
  readonly noLoginTotal = computed(() => { const n = this.reach()?.noLogin || {}; return (n['students'] || 0) + (n['parents'] || 0) + (n['teachers'] || 0); });

  ngOnInit(): void {
    this.api.get<any>('/notifications/scope').subscribe({
      next: (r: any) => {
        const sc = r?.data ?? r;
        this.limited.set(!!sc?.limited);
        if (sc?.limited) { this.mode.set('classes'); this.classGroups.set(new Set(['students', 'parents'])); }
        this.loadClasses(sc?.limited ? sc.classIds || [] : null);
      },
      error: () => this.loadClasses(null),
    });
    this.subs.push(this.preview$.pipe(
      debounceTime(350),
      switchMap(() => {
        if (!this.hasTarget()) { this.reach.set(null); return of(null); }
        this.previewing.set(true); this.previewError.set('');
        return this.api.post<any>('/notifications/audience/preview', { audience: this.audience() }).pipe(catchError(err => {
          const m = err?.error?.message; this.previewError.set(Array.isArray(m) ? m.join(', ') : m || ''); return of(null);
        }));
      }),
    ).subscribe((r: any) => { this.previewing.set(false); if (r) this.reach.set(r?.data ?? r); }));
    this.subs.push(this.find$.pipe(
      debounceTime(250),
      switchMap(() => {
        this.searching.set(true);
        const q: any = { kind: this.kind(), limit: 25 };
        if (this.search.trim()) q.search = this.search.trim();
        if (this.findClass()) q.classId = this.findClass();
        return this.api.get<any>('/notifications/people', q).pipe(catchError(() => of(null)));
      }),
    ).subscribe((r: any) => { this.searching.set(false); this.results.set((r?.data ?? r)?.data || []); }));
    this.find$.next();
    if (this.prefill) this.applyPrefill(this.prefill);
  }

  ngOnDestroy(): void { this.subs.forEach(s => s.unsubscribe()); }

  private loadClasses(only: string[] | null): void {
    this.api.get<any>('/classes', { limit: 300 }).subscribe({
      next: (r: any) => {
        const list = (r?.data?.data ?? r?.data ?? []) as any[];
        const mapped = (Array.isArray(list) ? list : [])
          .filter(c => !only || only.includes(c._id))
          .map(c => ({ _id: c._id, name: c.name, sections: (c.sections || []).map((s: any) => (typeof s === 'string' ? s : s?.name)).filter(Boolean) }));
        this.classes.set(mapped);
      },
    });
  }

  private applyPrefill(p: ComposePrefill): void {
    this.title = p.title || ''; this.message = p.message || '';
    this.type = p.type || 'announcement'; this.priority = p.priority || 'medium';
    const a = p.audience || {};
    if (a.everyone) { this.everyone.set(true); this.mode.set('everyone'); }
    if (a.groups?.length) { this.groups.set(new Set(a.groups)); this.mode.set('groups'); }
    if (a.classes?.length) {
      this.classSel.set(new Map(a.classes.map((c: any) => [c.classId, c.sections || []])));
      if (a.classGroups?.length) this.classGroups.set(new Set(a.classGroups));
      this.mode.set('classes');
    }
    const ppl = new Map<string, Person>();
    (p.people || []).forEach(x => ppl.set(x.kind + ':' + x.id, x));
    const add = (kind: Kind, ids?: string[]) => (ids || []).forEach(id => { if (!ppl.has(kind + ':' + id)) ppl.set(kind + ':' + id, { kind, id, name: `1 ${kind} picked before` }); });
    add('student', a.people?.students); add('parent', a.people?.parents); add('teacher', a.people?.teachers); add('staff', a.people?.staff);
    if (ppl.size) { this.picked.set(ppl); this.mode.set('people'); }
    if (a.includeParents) this.includeParents.set(true);
    if (a.smart) { this.smart.set(a.smart); this.smartGroups.set(new Set(a.smartGroups || ['parents'])); this.mode.set('smart'); }
    this.changed();
  }

  changed(): void { this.preview$.next(); }

  toggleSet(sig: WritableSignal<Set<string>>, key: string, keepOne = false): void {
    const s = new Set(sig());
    if (s.has(key)) { if (keepOne && s.size === 1) return; s.delete(key); } else s.add(key);
    sig.set(s);
    this.changed();
  }

  toggleClass(id: string): void {
    const m = new Map(this.classSel());
    m.has(id) ? m.delete(id) : m.set(id, []);
    this.classSel.set(m); this.changed();
  }
  allClasses(): void {
    this.classSel.set(this.classSel().size === this.classes().length ? new Map() : new Map(this.classes().map(c => [c._id, [] as string[]])));
    this.changed();
  }
  setSections(id: string, secs: string[]): void { const m = new Map(this.classSel()); m.set(id, secs); this.classSel.set(m); this.changed(); }
  toggleSection(id: string, s: string): void {
    const cur = this.classSel().get(id) || [];
    const next = cur.includes(s) ? cur.filter(x => x !== s) : [...cur, s];
    const all = this.classes().find(c => c._id === id)?.sections || [];
    this.setSections(id, next.length === all.length ? [] : next);
  }

  togglePerson(p: Person): void {
    const m = new Map(this.picked());
    const k = p.kind + ':' + p.id;
    m.has(k) ? m.delete(k) : m.set(k, p);
    this.picked.set(m); this.changed();
  }

  removeChosen(key: string): void {
    if (key === 'everyone') this.everyone.set(false);
    else if (key.startsWith('g:')) { const s = new Set(this.groups()); s.delete(key.slice(2)); this.groups.set(s); }
    else if (key.startsWith('c:')) { const m = new Map(this.classSel()); m.delete(key.slice(2)); this.classSel.set(m); }
    else if (key.startsWith('p:')) { const m = new Map(this.picked()); m.delete(key.slice(2)); this.picked.set(m); }
    else if (key === 'smart') this.smart.set('');
    this.changed();
  }
  clearAll(): void {
    this.everyone.set(false); this.groups.set(new Set()); this.classSel.set(new Map()); this.picked.set(new Map()); this.smart.set('');
    this.changed();
  }

  modeCount(m: Mode): number {
    if (m === 'everyone') return this.everyone() ? 1 : 0;
    if (m === 'groups') return this.groups().size;
    if (m === 'classes') return this.classSel().size;
    if (m === 'people') return this.picked().size;
    return this.smart() ? 1 : 0;
  }

  async useTemplate(t: typeof TEMPLATES[number]): Promise<void> {
    const typedSomething = this.message.trim() && !TEMPLATES.some(x => x.message === this.message);
    if (typedSomething && t.message && !(await this.confirmBox.ask({ title: 'Replace your message with this template?' }))) return;
    this.tplKey = t.key; this.type = t.type;
    if (t.title && (!this.title || TEMPLATES.some(x => x.title === this.title))) this.title = t.title;
    if (t.message) this.message = t.message;
    if ((t as any).priority) this.priority = (t as any).priority;
    if (t.key === 'fee' && !this.hasTarget() && !this.limited()) { this.smart.set('fee_late'); this.mode.set('smart'); this.changed(); }
  }

  hasBlanks(): boolean { return /\[[^\]]+\]/.test(this.title + this.message); }
  canSave(): boolean { return !!this.title.trim() && !!this.message.trim() && this.hasTarget(); }
  canSend(): boolean { return this.canSave() && (!this.reach() || this.reach()!.total > 0) && (!this.scheduleOn || !!this.when); }

  ensureTime(): void {
    if (this.when) return;
    const d = new Date(Date.now() + 60 * 60 * 1000); d.setMinutes(0, 0, 0);
    this.when = this.local(d);
  }
  minWhen(): string { return this.local(new Date(Date.now() + 60_000)); }
  today(): string { return this.local(new Date()).slice(0, 10); }
  private local(d: Date): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  noLoginText(): string {
    const n = this.reach()?.noLogin || {};
    const parts = [['parents', n['parents']], ['students', n['students']], ['teachers', n['teachers']]].filter(([, v]) => v).map(([k, v]) => `${v} ${k}`);
    return `${parts.join(', ')} have no app login yet, so they can't see in-app messages. Give them a login to reach them.`;
  }

  async save(send: boolean): Promise<void> {
    if (send && this.hasBlanks() && !(await this.confirmBox.ask({ title: 'Your message still has [brackets] to fill in. Send anyway?' }))) return;
    const body: any = {
      title: this.title.trim(), message: this.message.trim(), type: this.type, priority: this.priority,
      audience: this.audience(),
    };
    if (send && this.scheduleOn) body.scheduledFor = new Date(this.when).toISOString();
    else body.sendNow = send;
    if (this.expires) body.expiresAt = new Date(this.expires + 'T23:59:59').toISOString();
    this.busy.set(true);
    this.api.post<any>('/notifications', body).subscribe({
      next: (r: any) => {
        const n = r?.data ?? r;
        this.busy.set(false);
        if (n.status === 'sent') this.toast.success(`Sent to ${n.reach?.total ?? ''} ${n.reach?.total === 1 ? 'person' : 'people'}`, n.audienceLabel);
        else if (n.status === 'scheduled') this.toast.success('Scheduled', `Will be sent ${new Date(n.scheduledFor).toLocaleString()}`);
        else this.toast.success('Saved as draft');
        this.sent.emit(n);
      },
      error: (err) => {
        this.busy.set(false);
        const m = err?.error?.message;
        this.toast.error('Could not send', Array.isArray(m) ? m.join(', ') : m || 'Please try again');
      },
    });
  }

  initials(n: string): string { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase(); }
  kindWord(k: Kind): string { return { student: 'Student', parent: 'Parent', teacher: 'Teacher', staff: 'Staff' }[k]; }
}

function cap(s: string) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
