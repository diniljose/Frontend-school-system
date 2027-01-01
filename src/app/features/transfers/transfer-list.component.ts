import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';

import { ConfirmService } from '../../core/services/confirm.service';
type Status = '' | 'pending' | 'completed' | 'cancelled';
interface Errs { toSchool?: string; reason?: string; transferDate?: string; lastAttendanceDate?: string }
const CONDUCT = ['Excellent', 'Very good', 'Good', 'Satisfactory', 'Needs improvement'];
const DAY = 864e5;

/** yyyy-mm-dd of a date in local time */
function iso(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function dayOf(v: string | Date | undefined | null): Date | null {
  if (!v) return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d); }
  const x = new Date(v); return isNaN(+x) ? null : new Date(x.getFullYear(), x.getMonth(), x.getDate());
}
const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * Transfers: a student leaving for another school.
 * Start (the student stays in class) → Complete on or after the leaving day (they leave, a certificate number is issued) or Cancel.
 */
@Component({
  selector: 'app-transfer-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HasPermissionDirective, IconComponent, PersonAvatarComponent, SidePanelComponent],
  template: `
    <div class="page">
      <header class="top">
        <div>
          <h1>Transfers</h1>
          <p class="sum">Students leaving for another school. They stay in their class until the transfer is completed.</p>
        </div>
        <button *appHasPermission="'transfer:create'" type="button" class="btn btn-primary" (click)="startNew()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Start a transfer</button>
      </header>

      <div class="chips" role="tablist" aria-label="Show">
        @for (c of chips; track c.v) {
          <button type="button" role="tab" [class.on]="status() === c.v" [attr.aria-selected]="status() === c.v" (click)="setStatus(c.v)">
            {{ c.label }} <span class="n">{{ c.n() | number }}</span>
          </button>
        }
      </div>

      <label class="search">
        <app-icon name="search" [size]="17" />
        <input type="search" [ngModel]="q()" (ngModelChange)="onSearch($event)" placeholder="Student, admission number, new school or certificate number" aria-label="Search transfers" />
      </label>

      @if (loading() && !rows().length) {
        <div class="list">@for (i of [1, 2, 3, 4]; track i) { <div class="row sk"></div> }</div>
      } @else if (failed()) {
        <div class="empty"><app-icon name="alert" [size]="30" /><h3>Transfers didn’t load</h3><p>Check your connection and try again.</p><button class="btn btn-primary" (click)="load()">Try again</button></div>
      } @else if (!rows().length) {
        <div class="empty">
          <app-icon name="shuffle" [size]="34" />
          @if (q()) { <h3>Nothing matches</h3><p>Try another name, or show all transfers.</p><button class="btn btn-ghost" (click)="q.set(''); setStatus('')">Show all</button> }
          @else if (status()) { <h3>No {{ label(status()).toLowerCase() }} transfers</h3><p>{{ status() === 'pending' ? 'Every started transfer has been completed or cancelled.' : 'They will show here.' }}</p><button class="btn btn-ghost" (click)="setStatus('')">Show all</button> }
          @else { <h3>No transfers yet</h3><p>When a student is leaving for another school, start a transfer here or from the student’s page.</p> }
        </div>
      } @else {
        <div class="list" [class.dim]="loading()">
          @for (t of rows(); track t._id) {
            <article class="row" tabindex="0" (click)="open(t)" (keydown.enter)="open(t)" [attr.aria-label]="(t.student?.name || 'Student') + ', ' + label(t.status)">
              <app-person-avatar [name]="t.student?.name || '?'" [photo]="t.student?.photo" [size]="44" />
              <div class="who">
                <h3>{{ t.student?.name || 'Student removed' }}</h3>
                <small>{{ t.student?.admissionNumber || '' }}{{ t.fromClass ? ' · ' + t.fromClass : '' }}</small>
              </div>
              <div class="to"><small>Going to</small><b>{{ t.toSchool }}</b></div>
              <div class="when"><small>{{ t.status === 'completed' ? 'Left on' : 'Leaving on' }}</small><b>{{ t.transferDate | date: 'd MMM y' }}</b></div>
              <div class="st">
                <span class="pill" [class]="'pill ' + t.status">{{ label(t.status) }}</span>
                @if (t.status === 'completed') { <small>{{ t.tcNumber }}</small> }
                @if (t.status === 'pending' && t.dues.count) { <small class="due"><app-icon name="wallet" [size]="12" /> {{ t.dues.amount | number }} unpaid</small> }
                @if (t.status === 'pending' && !t.dues.count && isDue(t)) { <small class="ready">Ready to complete</small> }
              </div>
            </article>
          }
        </div>
      }

      @if (total() > limit) {
        <nav class="pager" aria-label="Pages">
          <span>{{ (page() - 1) * limit + 1 }}–{{ min(page() * limit, total()) }} of {{ total() | number }}</span>
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="page() <= 1" (click)="go(page() - 1)" aria-label="Previous page"><app-icon name="chevron-left" [size]="16" /></button>
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="page() >= pages()" (click)="go(page() + 1)" aria-label="Next page"><app-icon name="chevron-right" [size]="16" /></button>
        </nav>
      }
    </div>

    <!-- one transfer -->
    <app-side-panel [open]="!!cur()" (closed)="cur.set(null)" width="560px">
      @if (cur(); as T) {
        <div panel-head class="phd">
          <app-person-avatar [name]="T.student?.name || '?'" [photo]="T.student?.photo" [size]="54" />
          <div><h2>{{ T.student?.name }}</h2><p>{{ T.fromClass || 'No class' }} → {{ T.toSchool }} · <span [class]="'pill ' + T.status">{{ label(T.status) }}</span></p></div>
        </div>
      }
      @if (cur(); as T) {
        @if (T.status === 'completed') {
          <div class="done">
            <app-icon name="check-circle" [size]="20" />
            <div><b>Left on {{ T.transferDate | date: 'd MMM y' }}</b><span>Certificate {{ T.tcNumber }} · issued {{ T.tcDate | date: 'd MMM y' }}@if (T.removedBills) { · {{ T.removedBills }} later bill{{ T.removedBills > 1 ? 's' : '' }} removed }</span></div>
          </div>
        }
        @if (T.status === 'cancelled') {
          <div class="note off"><app-icon name="x" [size]="17" /><span><b>Cancelled {{ T.cancelledAt | date: 'd MMM y' }}.</b> {{ T.cancelReason }}. The student stayed in their class.</span></div>
        }
        @if (T.status === 'pending') {
          @if (T.dues.count) {
            <div class="note"><app-icon name="wallet" [size]="17" /><span><b>{{ T.dues.count }} unpaid bill{{ T.dues.count > 1 ? 's' : '' }}, {{ T.dues.amount | number }} in total,</b> due on or before the leaving date. Settle them in Fees before completing; they stay on record after the student leaves.</span>
              <a class="btn btn-ghost btn-sm" [routerLink]="['/fees']" [queryParams]="{ studentId: T.student?._id }">Open fees</a></div>
          }
          @if (!isDue(T)) {
            <div class="note info"><app-icon name="clock" [size]="17" /><span>The student stays in class until <b>{{ T.transferDate | date: 'd MMM y' }}</b>. You can complete the transfer on or after that day.</span></div>
          }
        }

        @if (T.status === 'pending' && canUpdate) {
          <h4 class="sub">Details</h4>
          <div class="form">
            <label class="fl wide"><span>New school *</span><input class="form-input" [(ngModel)]="e.toSchool" maxlength="150" />@if (errs(e).toSchool; as m) { <em class="bad">{{ m }}</em> }</label>
            <label class="fl wide"><span>New school address</span><input class="form-input" [(ngModel)]="e.toSchoolAddress" maxlength="250" placeholder="Optional" /></label>
            <label class="fl wide"><span>Reason *</span><textarea class="form-input" rows="2" [(ngModel)]="e.reason" maxlength="300"></textarea>@if (errs(e).reason; as m) { <em class="bad">{{ m }}</em> }</label>
            <label class="fl"><span>Leaving date *</span><input class="form-input" type="date" [(ngModel)]="e.transferDate" [min]="minLeave(T)" [max]="maxLeave" />@if (errs(e, T).transferDate; as m) { <em class="bad">{{ m }}</em> }</label>
            <label class="fl"><span>Remarks</span><input class="form-input" [(ngModel)]="e.remarks" maxlength="500" placeholder="Optional" /></label>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" [disabled]="busy() || !changed(T) || hasErrs(errs(e, T))" (click)="saveEdit(T)"><app-icon name="save" [size]="15" /> Save changes</button>

          <div class="finish">
            <h4>Complete the transfer</h4>
            <p>{{ first(T) }} leaves {{ T.fromClass || 'the class' }}: they stop showing in class lists and attendance, their login stops working, and the certificate number is issued.</p>
            <div class="form">
              <label class="fl"><span>Conduct on the certificate *</span><select class="form-select" [(ngModel)]="c.conduct"><option value="">Choose</option>@for (x of conduct; track x) { <option [value]="x">{{ x }}</option> }</select></label>
              <label class="fl"><span>Last day in class</span><input class="form-input" type="date" [(ngModel)]="c.lastAttendanceDate" [max]="lastMax(T)" /></label>
            </div>
            <label class="check"><input type="checkbox" [(ngModel)]="c.removeLaterBills" /> Remove unpaid bills that fall due after the leaving date</label>
            @if (completeProblem(T); as m) { <p class="warn small"><app-icon name="info" [size]="13" /> {{ m }}</p> }
          </div>
        }

        @if (T.status !== 'pending' || !canUpdate) {
          <dl class="facts">
            <div><dt>Admission number</dt><dd>{{ T.student?.admissionNumber || '—' }}</dd></div>
            <div><dt>Class when leaving</dt><dd>{{ T.fromClass || '—' }}</dd></div>
            <div class="w"><dt>New school</dt><dd>{{ T.toSchool }}{{ T.toSchoolAddress ? ', ' + T.toSchoolAddress : '' }}</dd></div>
            <div class="w"><dt>Reason</dt><dd>{{ T.reason }}</dd></div>
            <div><dt>Leaving date</dt><dd>{{ T.transferDate | date: 'd MMM y' }}</dd></div>
            <div><dt>Last day in class</dt><dd>{{ (T.lastAttendanceDate | date: 'd MMM y') || '—' }}</dd></div>
            <div><dt>Conduct</dt><dd>{{ T.conduct || '—' }}</dd></div>
            <div><dt>Started</dt><dd>{{ T.createdAt | date: 'd MMM y' }}</dd></div>
            @if (T.remarks) { <div class="w"><dt>Remarks</dt><dd>{{ T.remarks }}</dd></div> }
          </dl>
        }

        @if (T.status === 'pending' && canUpdate && cancelling()) {
          <div class="cancelbox">
            <label class="fl"><span>Why is the transfer cancelled? *</span><input id="cancel-reason" class="form-input" [(ngModel)]="cancelReason" maxlength="200" placeholder="e.g. Family decided to stay" /></label>
            @if (cancelReason && cancelReason.trim().length < 3) { <em class="bad">At least 3 characters</em> }
          </div>
        }
      }
      <div panel-foot>
        @if (cur(); as T) {
          @if (T.status === 'pending' && canUpdate) {
            @if (!cancelling()) {
              <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !!completeProblem(T)" (click)="complete(T)"><app-icon name="check" [size]="15" /> Complete: {{ first(T) }} leaves</button>
              <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy()" (click)="startCancel()">Cancel transfer</button>
            } @else {
              <button type="button" class="btn btn-primary btn-sm danger-bg" [disabled]="busy() || cancelReason.trim().length < 3" (click)="cancel(T)">Cancel this transfer</button>
              <button type="button" class="btn btn-ghost btn-sm" (click)="cancelling.set(false)">Keep it</button>
            }
          }
          @if (T.status === 'completed') {
            <button type="button" class="btn btn-primary btn-sm" (click)="print(T)"><app-icon name="printer" [size]="15" /> Print certificate</button>
          }
          @if (T.student?._id) { <a class="btn btn-ghost btn-sm" [routerLink]="['/students', T.student._id]"><app-icon name="user" [size]="15" /> Student profile</a> }
        }
      </div>
    </app-side-panel>

    <!-- start a transfer -->
    <app-side-panel [open]="adding()" (closed)="adding.set(false)" title="Start a transfer" subtitle="The student stays in class until you complete it on or after the leaving date." width="560px">
      @if (adding()) {
        <h4 class="sub">Who is leaving? *</h4>
        @if (n.student; as S) {
          <div class="box picked">
            <app-person-avatar [name]="S.firstName + ' ' + S.lastName" [photo]="S.photo" [size]="38" />
            <div class="it"><b>{{ S.firstName }} {{ S.lastName }}</b><small>{{ S.currentClass?.name || 'No class' }}{{ S.currentSection ? ' · ' + S.currentSection : '' }}{{ S.admissionNumber ? ' · ' + S.admissionNumber : '' }}</small></div>
            <button type="button" class="xbtn" (click)="n.student = null" aria-label="Choose another student"><app-icon name="x" [size]="15" /></button>
          </div>
        } @else {
          <div class="addf">
            <label class="search sm"><app-icon name="search" [size]="15" /><input type="search" [ngModel]="sq()" (ngModelChange)="findStudents($event)" placeholder="Student name or admission number" aria-label="Find a student" autofocus /></label>
            @for (s of sFound(); track s._id) {
              <button type="button" class="opt" [disabled]="!canLeave(s)" (click)="n.student = s">
                <app-person-avatar [name]="s.firstName + ' ' + s.lastName" [photo]="s.photo" [size]="30" />
                <span><b>{{ s.firstName }} {{ s.lastName }}</b><small>{{ s.currentClass?.name || 'No class' }}{{ s.currentSection ? ' · ' + s.currentSection : '' }}{{ s.admissionNumber ? ' · ' + s.admissionNumber : '' }}</small></span>
                <em>{{ canLeave(s) ? 'Choose' : statusWord(s.status) }}</em>
              </button>
            }
            @if (sq().trim().length >= 2 && !sFound().length && !searching()) { <p class="muted small">No student found.</p> }
          </div>
        }
        <h4 class="sub">Where are they going?</h4>
        <div class="form">
          <label class="fl wide"><span>New school *</span><input class="form-input" [(ngModel)]="n.toSchool" maxlength="150" placeholder="School name" />@if (touched && errs(n).toSchool; as m) { <em class="bad">{{ m }}</em> }</label>
          <label class="fl wide"><span>New school address</span><input class="form-input" [(ngModel)]="n.toSchoolAddress" maxlength="250" placeholder="Optional" /></label>
          <label class="fl wide"><span>Reason *</span><textarea class="form-input" rows="2" [(ngModel)]="n.reason" maxlength="300" placeholder="e.g. Family moving to another city"></textarea>@if (touched && errs(n).reason; as m) { <em class="bad">{{ m }}</em> }</label>
          <label class="fl"><span>Leaving date *</span><input class="form-input" type="date" [(ngModel)]="n.transferDate" [max]="maxLeave" />@if (errs(n, n.student).transferDate; as m) { <em class="bad">{{ m }}</em> }</label>
          <label class="fl"><span>Last day in class</span><input class="form-input" type="date" [(ngModel)]="n.lastAttendanceDate" [max]="today" />@if (errs(n, n.student).lastAttendanceDate; as m) { <em class="bad">{{ m }}</em> }</label>
          <label class="fl"><span>Conduct</span><select class="form-select" [(ngModel)]="n.conduct"><option value="">Choose later</option>@for (c of conduct; track c) { <option [value]="c">{{ c }}</option> }</select></label>
          <label class="fl"><span>Remarks</span><input class="form-input" [(ngModel)]="n.remarks" maxlength="500" placeholder="Optional" /></label>
        </div>
      }
      <div panel-foot>
        <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !n.student || hasErrs(errs(n, n.student))" (click)="saveNew()"><app-icon name="check" [size]="15" /> Start transfer</button>
        <button type="button" class="btn btn-ghost btn-sm" (click)="adding.set(false)">Cancel</button>
      </div>
    </app-side-panel>
  `,
  styles: [`
    .page { display: flex; flex-direction: column; gap: 14px; }
    .top { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: clamp(24px, 3vw, 30px); letter-spacing: -.02em; } .sum { margin: 4px 0 0; color: var(--text-muted); font-size: 14.5px; max-width: 640px; }
    .chips { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; } .chips::-webkit-scrollbar { display: none; }
    .chips button { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; padding: 9px 14px; border-radius: 999px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); font: inherit; font-size: 13.5px; font-weight: 650; color: var(--text-secondary); cursor: pointer; }
    .chips button.on { background: var(--brand); border-color: var(--brand); color: var(--on-brand); }
    .chips .n { font-size: 12px; padding: 1px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); } .chips button.on .n { background: rgba(255,255,255,.22); color: inherit; }
    .search { display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border-color); background: var(--bg-surface-solid); color: var(--text-muted); }
    .search.sm { height: 40px; border-radius: 12px; }
    .search:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent); }
    .search input { flex: 1; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px; color: var(--text-primary); min-width: 0; }
    .list { display: flex; flex-direction: column; gap: 10px; transition: opacity .2s; } .dim { opacity: .55; pointer-events: none; }
    .row { display: grid; grid-template-columns: auto minmax(150px, 1.3fr) minmax(140px, 1.3fr) 120px 150px; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 18px;
      background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-sm); cursor: pointer; }
    .row:hover { border-color: color-mix(in srgb, var(--brand) 40%, var(--border-light)); } .row:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .row.sk { height: 74px; cursor: default; animation: pulse 1.2s ease-in-out infinite alternate; } @keyframes pulse { to { opacity: .5; } }
    .who, .to, .when { min-width: 0; } .who h3 { margin: 0; font-size: 15.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .row small { display: block; color: var(--text-muted); font-size: 12.5px; } .to b, .when b { display: block; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .st { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .pill.pending { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--warning-base); }
    .pill.completed { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .pill.cancelled { background: var(--bg-muted); color: var(--text-muted); }
    .due { color: var(--warning-base) !important; font-weight: 650; display: inline-flex !important; align-items: center; gap: 4px; } .ready { color: var(--success-base) !important; font-weight: 650; }
    .pager { display: flex; justify-content: flex-end; align-items: center; gap: 8px; color: var(--text-muted); font-size: 13.5px; }
    .empty { text-align: center; padding: 60px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); }
    .empty h3 { color: var(--text-primary); margin: 12px 0 4px; } .empty p { margin: 0 0 16px; }
    .phd { display: flex; align-items: center; gap: 14px; min-width: 0; } .phd h2 { margin: 0; font-size: 20px; } .phd p { margin: 2px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .note { display: flex; gap: 10px; align-items: flex-start; flex-wrap: wrap; padding: 12px 14px; border-radius: 14px; font-size: 13.5px; color: var(--text-secondary); margin-bottom: 12px;
      background: color-mix(in srgb, var(--warning-base) 9%, transparent); border: 1px solid color-mix(in srgb, var(--warning-base) 30%, var(--border-light)); }
    .note app-icon { color: var(--warning-base); flex-shrink: 0; margin-top: 1px; } .note span { flex: 1; min-width: 200px; } .note b { color: var(--text-primary); }
    .note.info { background: var(--brand-soft); border-color: color-mix(in srgb, var(--brand) 25%, var(--border-light)); } .note.info app-icon { color: var(--brand); }
    .note.off { background: var(--bg-muted); border-color: var(--border-light); } .note.off app-icon { color: var(--text-muted); }
    .done { display: flex; gap: 12px; align-items: center; padding: 14px; border-radius: 14px; margin-bottom: 14px; background: color-mix(in srgb, var(--success-base) 10%, transparent); color: var(--success-base); }
    .done b { display: block; color: var(--text-primary); } .done span { font-size: 13px; color: var(--text-secondary); }
    .sub { margin: 4px 0 8px; font-size: 13px; color: var(--text-muted); font-weight: 700; }
    .form { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; } .wide { grid-column: 1 / -1; }
    .fl { display: flex; flex-direction: column; gap: 5px; min-width: 0; } .fl > span { font-size: 12.5px; font-weight: 650; color: var(--text-muted); }
    .bad { font-style: normal; font-size: 12.5px; color: var(--danger-base); font-weight: 600; }
    .finish { margin-top: 18px; padding: 16px; border-radius: 16px; border: 1px solid color-mix(in srgb, var(--brand) 30%, var(--border-light)); background: color-mix(in srgb, var(--brand) 4%, transparent); }
    .finish h4 { margin: 0 0 4px; font-size: 15px; } .finish p { margin: 0 0 12px; font-size: 13.5px; color: var(--text-secondary); }
    .check { display: flex; gap: 8px; align-items: center; font-size: 13.5px; font-weight: 600; margin-bottom: 6px; cursor: pointer; }
    .cancelbox { margin-top: 14px; display: flex; flex-direction: column; gap: 6px; }
    .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0; } .facts div { padding: 10px 12px; border-radius: 12px; background: var(--bg-muted); min-width: 0; } .facts .w { grid-column: 1 / -1; }
    .facts dt { font-size: 12px; color: var(--text-muted); font-weight: 650; } .facts dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
    .box { border: 1px solid var(--border-light); border-radius: 14px; padding: 8px 12px; margin-bottom: 16px; }
    .picked { display: flex; align-items: center; gap: 12px; border-color: var(--brand); background: var(--brand-soft); }
    .it { flex: 1; min-width: 0; } .it b { display: block; font-size: 14px; } .it small { color: var(--text-muted); font-size: 12.5px; }
    .xbtn { border: 0; background: none; color: var(--text-muted); width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; cursor: pointer; }
    .xbtn:hover { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); }
    .addf { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
    .opt { display: flex; align-items: center; gap: 10px; padding: 8px; border: 1px solid var(--border-light); border-radius: 12px; background: none; font: inherit; text-align: left; cursor: pointer; color: inherit; }
    .opt:hover:not(:disabled) { border-color: var(--brand); } .opt:disabled { opacity: .6; cursor: not-allowed; }
    .opt span { flex: 1; min-width: 0; } .opt b { display: block; font-size: 13.5px; } .opt small { color: var(--text-muted); font-size: 12px; } .opt em { font-style: normal; font-size: 12.5px; font-weight: 700; color: var(--brand); }
    .opt:disabled em { color: var(--text-muted); }
    .warn { display: flex; gap: 6px; color: var(--warning-base); margin: 6px 0 0; font-weight: 600; }
    .muted { color: var(--text-muted); } .small { font-size: 13px; } .danger { color: var(--danger-base); }
    .danger-bg { background: var(--danger-base); border-color: var(--danger-base); }
    @media (max-width: 860px) {
      .row { grid-template-columns: auto 1fr auto; } .to, .when { display: none; }
    }
    @media (max-width: 600px) { .form, .facts { grid-template-columns: 1fr; } }
  `],
})
export class TransferListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private location = inject(Location);

  readonly conduct = CONDUCT;
  readonly limit = 20;
  readonly today = iso(new Date());
  readonly maxLeave = iso(new Date(Date.now() + 180 * DAY));
  readonly rows = signal<any[]>([]);
  readonly total = signal(0);
  readonly counts = signal<Record<string, number>>({ pending: 0, completed: 0, cancelled: 0 });
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly busy = signal(false);
  readonly status = signal<Status>('');
  readonly q = signal('');
  readonly page = signal(1);
  readonly cur = signal<any>(null);
  readonly adding = signal(false);
  readonly cancelling = signal(false);
  /** show the reason box and bring it into view, with the cursor in it */
  startCancel(): void {
    this.cancelling.set(true);
    setTimeout(() => { const el = document.getElementById('cancel-reason'); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLInputElement | null)?.focus(); }, 30);
  }
  readonly sq = signal('');
  readonly sFound = signal<any[]>([]);
  readonly searching = signal(false);
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit)));
  readonly chips: { v: Status; label: string; n: () => number }[] = [
    { v: '', label: 'All', n: () => this.counts()['pending'] + this.counts()['completed'] + this.counts()['cancelled'] },
    { v: 'pending', label: 'Waiting', n: () => this.counts()['pending'] },
    { v: 'completed', label: 'Completed', n: () => this.counts()['completed'] },
    { v: 'cancelled', label: 'Cancelled', n: () => this.counts()['cancelled'] },
  ];
  canUpdate = false;
  touched = false;
  n: any = {}; e: any = {}; c: any = {};
  cancelReason = '';
  private timer: any; private sTimer: any;

  ngOnInit(): void {
    this.canUpdate = this.auth.hasPermission('transfer:update') || this.auth.hasPermission('transfer:approve');
    const qp = this.route.snapshot.queryParamMap;
    this.load(qp.get('open') || '');
    const sid = qp.get('student');
    if (sid && this.auth.hasPermission('transfer:create')) {
      this.startNew();
      this.api.get<any>(`/students/${sid}`).subscribe({ next: (r: any) => { const s = r?.data ?? r; if (s?._id && this.canLeave(s)) this.n.student = s; else if (s?._id) this.toast.warning(`${s.firstName} ${s.lastName} ${this.statusWord(s.status)}`); } });
      this.location.replaceState('/transfers'); // a refresh should not start it again
    }
  }

  load(openId = ''): void {
    this.loading.set(true); this.failed.set(false);
    this.api.get<any>('/transfers', { status: this.status() || undefined, search: this.q().trim() || undefined, page: this.page(), limit: this.limit }).subscribe({
      next: (r: any) => {
        const d = r?.data || {};
        this.rows.set(d.data || []); this.total.set(d.total || 0); if (d.counts) this.counts.set(d.counts); this.loading.set(false);
        if (openId) this.api.get<any>(`/transfers/${openId}`).subscribe({ next: (x: any) => this.open(x?.data ?? x) });
      },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }
  setStatus(v: Status): void { this.status.set(v); this.page.set(1); this.load(); }
  onSearch(v: string): void { this.q.set(v); clearTimeout(this.timer); this.timer = setTimeout(() => { this.page.set(1); this.load(); }, 300); }
  go(p: number): void { this.page.set(p); this.load(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  min(a: number, b: number) { return Math.min(a, b); }
  label(s: string) { return s === 'pending' ? 'Waiting' : s === 'completed' ? 'Completed' : 'Cancelled'; }
  first(t: any) { return (t.student?.name || 'The student').split(' ')[0]; }
  isDue(t: any) { const d = dayOf(t.transferDate); return !!d && d <= dayOf(this.today)!; }

  open(t: any): void {
    this.cur.set(t); this.cancelling.set(false); this.cancelReason = '';
    this.e = {
      toSchool: t.toSchool, toSchoolAddress: t.toSchoolAddress, reason: t.reason, transferDate: t.transferDate ? iso(dayOf(t.transferDate)!) : '',
      lastAttendanceDate: t.lastAttendanceDate ? iso(dayOf(t.lastAttendanceDate)!) : '', conduct: t.conduct || '', remarks: t.remarks,
    };
    this.c = { conduct: t.conduct || '', lastAttendanceDate: this.e.lastAttendanceDate, removeLaterBills: true };
  }

  // ---- checks (the same rules as the server, so mistakes show before saving)
  minLeave(t: any) { return iso(new Date(Date.now() - 365 * DAY)); }
  lastMax(t: any) { const l = dayOf(t.transferDate)!; const td = dayOf(this.today)!; return iso(l < td ? l : td); }
  errs(f: any, student?: any): Errs {
    const out: Errs = {};
    const school = (f.toSchool || '').trim(), reason = (f.reason || '').trim();
    if (school.length < 2) out.toSchool = 'Type the new school’s name (at least 2 characters)';
    if (reason.length < 3) out.reason = 'Give a short reason (at least 3 characters)';
    const leave = dayOf(f.transferDate), td = dayOf(this.today)!;
    if (!leave) out.transferDate = 'Choose the leaving date';
    else if (leave.getTime() > td.getTime() + 180 * DAY) out.transferDate = 'At most 6 months from today';
    else if (leave.getTime() < td.getTime() - 365 * DAY) out.transferDate = 'Cannot be more than a year ago';
    const adm = dayOf(student?.admissionDate);
    if (leave && adm && leave < adm) out.transferDate = 'Before the admission date (' + adm.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ')';
    const last = dayOf(f.lastAttendanceDate);
    if (last && leave && last > leave) out.lastAttendanceDate = 'Must be on or before the leaving date';
    return out;
  }
  hasErrs(e: Errs) { return Object.keys(e).length > 0; }
  changed(t: any) {
    const a = this.e;
    return (a.toSchool || '') !== (t.toSchool || '') || (a.toSchoolAddress || '') !== (t.toSchoolAddress || '') || (a.reason || '') !== (t.reason || '')
      || a.transferDate !== (t.transferDate ? iso(dayOf(t.transferDate)!) : '') || (a.remarks || '') !== (t.remarks || '');
  }
  completeProblem(t: any): string {
    if (!this.isDue(t)) return `Available from ${dayOf(t.transferDate)!.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, the leaving date.`;
    if (this.changed(t)) return 'Save your changes to the details first.';
    if (!this.c.conduct) return 'Choose the conduct to print on the certificate.';
    const last = dayOf(this.c.lastAttendanceDate);
    if (last && last > dayOf(t.transferDate)!) return 'Last day in class cannot be after the leaving date.';
    return '';
  }
  canLeave(s: any) { return ['active', 'suspended', 'transferred_in'].includes(s?.status); }
  statusWord(st: string) {
    return ({ transferred_out: 'has already left', graduated: 'has graduated', dropped: 'has left (withdrawn)', inactive: 'is inactive', pending_approval: 'is waiting for approval', rejected: 'was not admitted' } as any)[st] || st;
  }

  // ---- actions
  startNew(): void {
    this.n = { student: null, toSchool: '', toSchoolAddress: '', reason: '', transferDate: this.today, lastAttendanceDate: '', conduct: '', remarks: '' };
    this.touched = false; this.sq.set(''); this.sFound.set([]); this.adding.set(true);
  }
  findStudents(v: string): void {
    this.sq.set(v); clearTimeout(this.sTimer);
    if (v.trim().length < 2) { this.sFound.set([]); return; }
    this.searching.set(true);
    this.sTimer = setTimeout(() => this.api.get<any>('/students', { search: v.trim(), limit: 8 }).subscribe({
      next: (r: any) => { this.sFound.set(r?.data?.data || []); this.searching.set(false); }, error: () => { this.sFound.set([]); this.searching.set(false); },
    }), 300);
  }
  private body(f: any) {
    const b: any = { toSchool: (f.toSchool || '').trim(), reason: (f.reason || '').trim(), transferDate: f.transferDate };
    b.toSchoolAddress = (f.toSchoolAddress || '').trim() || undefined;
    b.lastAttendanceDate = f.lastAttendanceDate || undefined;
    b.conduct = f.conduct || undefined;
    b.remarks = (f.remarks || '').trim() || undefined;
    return b;
  }
  saveNew(): void {
    this.touched = true;
    if (!this.n.student || this.hasErrs(this.errs(this.n, this.n.student))) return;
    this.busy.set(true);
    this.api.post<any>('/transfers', { studentId: this.n.student._id, ...this.body(this.n) }).subscribe({
      next: (r: any) => {
        const t = r?.data ?? r;
        this.toast.success('Transfer started', `${this.n.student.firstName} stays in class until ${dayOf(t.transferDate)!.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.`);
        this.busy.set(false); this.adding.set(false); this.status.set('pending'); this.page.set(1); this.load(); this.open(t);
      },
      error: (e) => this.err(e, 'Transfer not started'),
    });
  }
  saveEdit(t: any): void {
    const b = this.body(this.e);
    delete b.lastAttendanceDate; delete b.conduct; // these are set when completing
    if (!(this.e.remarks || '').trim() && t.remarks) b.remarks = '';
    if (!(this.e.toSchoolAddress || '').trim() && t.toSchoolAddress) b.toSchoolAddress = '';
    this.busy.set(true);
    this.api.patch<any>(`/transfers/${t._id}`, b).subscribe({ next: (r: any) => this.after(r, 'Changes saved'), error: (e) => this.err(e, 'Not saved') });
  }
  async complete(t: any): Promise<void> {
    if (this.completeProblem(t)) return;
    const name = t.student?.name || 'The student';
    if (!(await this.confirmBox.ask({ title: `Complete the transfer?\n\n${name} leaves ${t.fromClass || 'the class'} and the transfer certificate is issued. This can’t be undone here.`, danger: true }))) return;
    this.busy.set(true);
    this.api.post<any>(`/transfers/${t._id}/complete`, {
      conduct: this.c.conduct, lastAttendanceDate: this.c.lastAttendanceDate || undefined, removeLaterBills: !!this.c.removeLaterBills,
    }).subscribe({ next: (r: any) => this.after(r, `${name} has left`, `Certificate ${(r?.data ?? r).tcNumber}`), error: (e) => this.err(e, 'Not completed') });
  }
  cancel(t: any): void {
    if (this.cancelReason.trim().length < 3) return;
    this.busy.set(true);
    this.api.post<any>(`/transfers/${t._id}/cancel`, { reason: this.cancelReason.trim() }).subscribe({ next: (r: any) => this.after(r, 'Transfer cancelled', 'The student stays in their class.'), error: (e) => this.err(e, 'Not cancelled') });
  }
  private after(r: any, title: string, msg = ''): void {
    const t = r?.data ?? r;
    this.toast.success(title, msg); this.busy.set(false); this.open(t); this.load();
  }
  private err(e: any, title: string) { const m = e?.error?.message; this.toast.error(title, Array.isArray(m) ? m[0] : m || 'Please try again.'); this.busy.set(false); }

  /** Opens the certificate in a new window, ready to print or save as PDF. */
  print(t: any): void {
    const w = window.open('', '_blank');
    if (!w) { this.toast.warning('Allow pop-ups to print', 'Your browser blocked the certificate window.'); return; }
    w.document.write('<p style="font-family:sans-serif;padding:40px">Preparing the certificate…</p>');
    this.api.get<any>(`/transfers/${t._id}/certificate`).subscribe({
      next: (r: any) => { w.document.open(); w.document.write(this.certHtml(r?.data ?? r)); w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 400); },
      error: (e) => { w.close(); this.err(e, 'Certificate not available'); },
    });
  }
  private certHtml(c: any): string {
    const d = (v: any) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
    const s = c.student || {};
    const parents = (s.parents || []).map((p: any) => `${esc(p.name)} (${esc(p.relationship)})`).join(', ') || '—';
    const row = (k: string, v: string) => `<tr><th>${k}</th><td>${v}</td></tr>`;
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Transfer certificate ${esc(c.tcNumber)}</title>
<style>
 @page { size: A4; margin: 18mm; }
 body { font-family: Georgia, 'Times New Roman', serif; color: #111; margin: 0; }
 .sheet { max-width: 720px; margin: 0 auto; padding: 24px; border: 2px solid #111; }
 header { text-align: center; border-bottom: 1px solid #111; padding-bottom: 14px; margin-bottom: 18px; }
 header img { max-height: 64px; margin-bottom: 6px; }
 header h1 { margin: 0; font-size: 24px; } header p { margin: 4px 0 0; font-size: 13px; }
 h2 { text-align: center; font-size: 19px; letter-spacing: .06em; margin: 0 0 4px; }
 .no { display: flex; justify-content: space-between; font-size: 13.5px; margin: 10px 0 16px; }
 table { width: 100%; border-collapse: collapse; font-size: 14px; }
 th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #ccc; vertical-align: top; } th { width: 42%; font-weight: 600; }
 .sign { display: flex; justify-content: space-between; margin-top: 64px; font-size: 13.5px; } .sign div { border-top: 1px solid #111; padding-top: 6px; width: 40%; text-align: center; }
 @media print { .sheet { border: 0; padding: 0; } }
</style></head><body><div class="sheet">
<header>${c.school?.logo ? `<img src="${esc(c.school.logo)}" alt="">` : ''}<h1>${esc(c.school?.name || 'School')}</h1>
<p>${esc(c.school?.address || '')}${c.school?.phone ? ' · ' + esc(c.school.phone) : ''}${c.school?.email ? ' · ' + esc(c.school.email) : ''}</p></header>
<h2>TRANSFER CERTIFICATE</h2>
<div class="no"><span>Certificate no: <b>${esc(c.tcNumber)}</b></span><span>Date of issue: <b>${d(c.tcDate)}</b></span></div>
<table>
${row('Name of student', `<b>${esc(s.name)}</b>`)}
${row('Admission number', esc(s.admissionNumber || '—'))}
${row('Date of birth', d(s.dateOfBirth))}
${row('Gender', esc(s.gender ? s.gender[0].toUpperCase() + s.gender.slice(1) : '—'))}
${s.nationality ? row('Nationality', esc(s.nationality)) : ''}
${row('Parent / guardian', parents)}
${row('Date of admission', d(s.admissionDate))}
${row('Class at leaving', esc(c.lastClass || '—') + (c.academicYear ? ` (${esc(c.academicYear)})` : ''))}
${row('Last day in class', d(c.lastAttendanceDate))}
${row('Date of leaving', d(c.transferDate))}
${row('Reason for leaving', esc(c.reason))}
${row('Transferring to', esc(c.toSchool) + (c.toSchoolAddress ? ', ' + esc(c.toSchoolAddress) : ''))}
${row('Conduct', esc(c.conduct))}
${c.remarks ? row('Remarks', esc(c.remarks)) : ''}
</table>
<div class="sign"><div>Class teacher</div><div>Principal</div></div>
</div></body></html>`;
  }
}
