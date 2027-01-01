import { ActivatedRoute } from '@angular/router';
import { ClassContextService } from '../../core/services/class-context.service';
import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ClassModel } from '../../core/models';
import { AuthService } from '../../core/services/auth.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { firstValueFrom } from 'rxjs';

import { IconComponent } from '../../shared/components/icon.component';
import { ConfirmService } from '../../core/services/confirm.service';
type AttendanceMark = 'present' | 'absent' | 'late' | 'half_day' | 'excused';

interface AttendanceRow {
  studentId: string;
  studentName: string;
  section: string;
  rollNumber: string;
  status: AttendanceMark;
  note: string;
  /** what is saved on the server now ('' when this register was never taken) */
  saved: AttendanceMark | '';
}

interface RegisterStatus {
  taken: boolean; future?: boolean; offDay?: string; takenAt?: string; takenBy?: string; lastChangedAt?: string; lastChangedBy?: string;
  lateAfter?: string; lateAfterHours: number; counts?: Record<string, number>; students?: number;
  changes?: { at: string; byName: string; reason: string; late: boolean; notified: number; items: { name: string; from: string; to: string }[] }[];
}

interface BulkAttendanceUndo {
  count: number;
  status: AttendanceMark;
  previous: Array<{ studentId: string; status: AttendanceMark }>;
}

@Component({
  selector: 'app-attendance',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ 'nav.attendance' | translate }}</h1>
        <p>Take today’s register quickly, then review exceptions before saving.</p>
      </div>
    </div>

    <div class="card">
      <div class="attendance-toolbar">
        <div class="form-group">
          <label>Date</label>
          <input type="date" class="form-input" [(ngModel)]="selectedDate" [max]="maxDate" (change)="loadAttendance()" [disabled]="savingAll()" />
        </div>
        <div class="form-group">
          <label>Class</label>
          <select class="form-select" [(ngModel)]="selectedClass" (change)="onClassChange()" [disabled]="savingAll()">
            <option value="">Select class</option>
            @for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
          </select>
        </div>
        <div class="form-group">
          <label>Section</label>
          <select class="form-select" [(ngModel)]="selectedSection" (change)="loadAttendance()" [disabled]="!selectedClass || availableSections().length === 0 || savingAll()">
            @if (availableSections().length > 0) { <option value="" disabled>Select section</option> }
            @else { <option value="">Single-section class</option> }
            @for (s of availableSections(); track s) { <option [value]="s">{{ s }}</option> }
          </select>
        </div>
        <button *ngIf="canMarkHere()" class="btn btn-primary save-button" [disabled]="!canSave()" (click)="saveAll()">
          @if (savingAll()) { <span class="spinner-sm"></span> }
          {{ reg()?.taken ? 'Save changes' : 'Save attendance' }}
        </button>
      </div>
    </div>

    @if (selectedClass) {
      <div class="card" style="margin-top:var(--space-4)">
        @if (reg(); as R) {
          @if (R.taken) {
            <div class="reg-state taken" [class.editing]="editing()" role="status">
              <app-icon name="check-circle" [size]="20" />
              <div class="rs-t">
                <b>Attendance taken {{ R.takenAt | date:'h:mm a' }}@if (R.takenBy) { by {{ R.takenBy }} }</b>
                <small>{{ R.counts?.['present'] || 0 }} present · {{ R.counts?.['absent'] || 0 }} absent@if (R.counts?.['late']) { · {{ R.counts?.['late'] }} late }@if (R.lastChangedAt) { · last changed {{ R.lastChangedAt | date:'h:mm a' }}@if (R.lastChangedBy) { by {{ R.lastChangedBy }} } }</small>
              </div>
              @if (canMarkHere() && !editing()) { <button type="button" class="btn btn-outline btn-sm" (click)="startEditing()"><app-icon name="edit" [size]="15" /> Change attendance</button> }
              @if (editing()) { <button type="button" class="btn btn-ghost btn-sm" [disabled]="savingAll()" (click)="cancelEditing()">Cancel changes</button> }
              @if (!editing() && !removing()) { <button *appHasPermission="'attendance:delete'" type="button" class="btn btn-ghost btn-sm danger-outline" (click)="startRemove()" title="Remove this register if it was saved by mistake"><app-icon name="trash" [size]="15" /> Delete register</button> }
            </div>
            @if (removing()) {
              <div class="reg-remove" role="group" aria-label="Delete this register">
                <p>Delete the whole register for {{ selectedDate | date:'EEE d MMM' }}? Use this only if it was saved by mistake, for example the wrong class or a day the school was closed.</p>
                <div class="rr-row">
                  <input id="reg-remove-reason" class="form-input" [(ngModel)]="removeReason" maxlength="200" placeholder="Reason, e.g. school was closed" aria-label="Reason for deleting the register" />
                  <button type="button" class="btn btn-danger btn-sm" [disabled]="removeBusy() || removeReason.trim().length < 3" (click)="removeRegister()">Delete register</button>
                  <button type="button" class="btn btn-ghost btn-sm" (click)="removing.set(false)">Keep it</button>
                </div>
              </div>
            }
            @if (editing()) {
              <div class="reg-note" [class.late]="isLate()">
                <app-icon [name]="isLate() ? 'bell' : 'info'" [size]="16" />
                @if (isLate()) { <span>It’s more than {{ R.lateAfterHours }} hours since attendance was taken. When you save, each student you change, and their parents, will get a message saying what changed.</span> }
                @else { <span>You can fix mistakes until {{ R.lateAfter | date:'h:mm a' }} without telling families. After that, students and parents get a message for every change.</span> }
              </div>
            }
            @if (R.changes?.length) {
              <details class="reg-hist">
                <summary>Changes after it was taken ({{ R.changes!.length }})</summary>
                @for (c of R.changes; track c.at) {
                  <div class="rh">
                    <b>{{ c.at | date:'d MMM, h:mm a' }}@if (c.byName) { · {{ c.byName }} }</b>@if (c.late) { <span class="tag">{{ c.notified ? 'families told (' + c.notified + ')' : 'late, nobody had the app' }}</span> }
                    <small>@for (i of c.items.slice(0, 6); track $index; let l = $last) { {{ i.name }}: {{ label(i.from) }} → {{ label(i.to) }}{{ l ? '' : '; ' }} }@if (c.items.length > 6) { and {{ c.items.length - 6 }} more }</small>
                    @if (c.reason) { <small class="why">Reason: {{ c.reason }}</small> }
                  </div>
                }
              </details>
            }
          } @else {
            <div class="reg-state todo" role="status">
              <app-icon name="attendance" [size]="20" />
              <div class="rs-t"><b>Not taken yet for {{ selectedDate | date:'EEE d MMM' }}</b><small>Everyone starts as present. Mark who is absent or late, then save.</small></div>
            </div>
          }
        }
        @if (reg()?.future) {
          <div class="reg-note warn" role="alert">
            <app-icon name="alert" [size]="16" />
            <span>{{ selectedDate | date:'EEE d MMM' }} is in the future. Attendance can be marked on the day or after it.</span>
          </div>
        } @else if (reg()?.offDay && !reg()?.taken) {
          <div class="reg-note warn" role="alert">
            <app-icon name="alert" [size]="16" />
            <span>{{ reg()!.offDay }}. Save attendance only if the school was open.</span>
            <label class="open-ok"><input type="checkbox" [(ngModel)]="schoolWasOpen" /> The school was open on this day</label>
          </div>
        }
        @if (!canMarkHere()) {
          <div class="reg-note" role="note">
            <app-icon name="info" [size]="16" />
            <span>You can view this register. Only its class teacher or the principal can mark it.@if (myPlaces().length) { You mark {{ myPlaceText() }}. }</span>
          </div>
        }
        <fieldset class="lock" [disabled]="locked()">
        <div class="roster-heading">
          <div>
            <h2>Class register</h2>
            <p>Everyone starts as present. Mark only exceptions, or switch to individual status entry.</p>
          </div>
          <button *ngIf="canMarkHere() && presentCount() < records().length" type="button" class="btn btn-outline" [disabled]="loading() || savingAll() || records().length === 0" (click)="markEveryonePresent()">
            Set everyone back to present
          </button>
        </div>

        <div class="attendance-summary" aria-live="polite">
          <div class="summary-item present"><strong>{{ presentCount() }}</strong><span>Present</span></div>
          <div class="summary-item absent"><strong>{{ absentCount() }}</strong><span>Absent</span></div>
          <div class="summary-item late"><strong>{{ lateCount() }}</strong><span>Late</span></div>
          <div class="summary-item other"><strong>{{ otherCount() }}</strong><span>Other</span></div>
          <div class="summary-total"><strong>{{ records().length }}</strong><span>Students</span></div>
        </div>

        <div class="register-tools">
          <div *ngIf="canMarkHere()" class="mode-switch" role="group" aria-label="Attendance marking mode">
            <button type="button" [disabled]="savingAll()" [class.active]="markingMode() === 'absentees'" (click)="markingMode.set('absentees')">Quick: mark absentees</button>
            <button type="button" [disabled]="savingAll()" [class.active]="markingMode() === 'individual'" (click)="markingMode.set('individual')">Individual statuses</button>
          </div>
          <label class="search-box">
            <span class="sr-only">Search students</span>
            <span aria-hidden="true">⌕</span>
            <input type="search" [ngModel]="searchQuery()" (ngModelChange)="searchQuery.set($event); currentPage.set(1)" placeholder="Find by name or roll number" />
          </label>
        </div>

        <div *ngIf="canMarkHere()" class="selection-tools">
          <div>
            <strong>Bulk select</strong>
            <span>Tap anywhere on a student row to select. Buttons still change attendance; selection stays while you search and change pages.</span>
          </div>
          <button type="button" class="btn btn-outline" [disabled]="filteredRecords().length === 0 || selectedFilteredCount() === filteredRecords().length || savingAll()" (click)="selectAllFiltered()">
            Select all {{ filteredRecords().length }} matching
          </button>
          @if (selectedCount() > 0) {
            <button type="button" class="text-button" [disabled]="savingAll()" (click)="clearSelection()">Clear selection</button>
          }
        </div>

        @if (selectedCount() > 0) {
          <div *ngIf="canMarkHere()" class="bulk-action-bar" role="region" aria-label="Bulk attendance actions">
            <div class="selection-count"><strong>{{ selectedCount() }}</strong><span>{{ selectedCount() === 1 ? 'student' : 'students' }} selected</span></div>
            <div class="bulk-actions">
              <button type="button" class="btn btn-danger" [disabled]="savingAll()" (click)="applyBulkStatus('absent')">Mark selected absent</button>
              <button type="button" class="btn btn-outline" [disabled]="savingAll()" (click)="applyBulkStatus('present')">Mark selected present</button>
              <button type="button" class="text-button" [disabled]="savingAll()" (click)="clearSelection()">Cancel</button>
            </div>
          </div>
        }

        @if (isDirty()) {
          <div class="unsaved-notice">Unsaved changes · review the totals, then save attendance.</div>
        }
        @if (bulkUndo()) {
          <div class="bulk-undo" role="status">
            {{ bulkUndo()!.count }} students marked {{ bulkUndo()!.status }}.
            <button type="button" class="text-button" [disabled]="savingAll()" (click)="undoBulkStatus()">Undo</button>
          </div>
        }
        @if (rosterChanged()) {
          <div class="roster-changed" role="alert">
            The class roster changed while you were marking. Reload before saving; unsaved edits will be discarded.
            <button type="button" class="btn btn-outline" (click)="loadAttendance()">Reload roster</button>
          </div>
        }

        @if (loading()) {
          <div class="loading-state"><span class="spinner-sm"></span> Loading the class list and saved attendance…</div>
        } @else if (loadError()) {
          <div class="load-error" role="alert">
            <strong>Couldn’t load attendance safely.</strong>
            <span>{{ loadError() }}</span>
            <button type="button" class="btn btn-outline" (click)="loadAttendance()">Try again</button>
          </div>
        } @else {
          <div class="list-meta">
            <span>Showing {{ visibleRecords().length }} of {{ filteredRecords().length }} students</span>
            @if (markingMode() === 'absentees') { <span>Change only the students who are not present.</span> }
          </div>
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th *ngIf="canMarkHere()" class="select-col">
                    <input type="checkbox" aria-label="Select all matching students" [ngModel]="areAllFilteredSelected()" [indeterminate]="hasPartiallySelectedFiltered()" [ngModelOptions]="{standalone: true}" (ngModelChange)="selectFiltered($event)" />
                  </th>
                  <th class="roll-col">Roll</th><th>Student</th><th class="section-col">Section</th><th>Status / action</th><th class="note-col">Note</th>
                </tr>
              </thead>
              <tbody>
                @for (record of visibleRecords(); track record.studentId) {
                  <tr
                    class="attendance-selectable-row"
                    [class.attendance-selected-row]="selectedStudentIds().has(record.studentId)"
                    (click)="toggleRowSelection($event, record.studentId)">
                    <td *ngIf="canMarkHere()" class="select-col" data-label="Select">
                      <input type="checkbox" [attr.aria-label]="'Select ' + record.studentName" [ngModel]="selectedStudentIds().has(record.studentId)" [ngModelOptions]="{standalone: true}" (click)="$event.stopPropagation()" (ngModelChange)="setStudentSelected(record.studentId, $event)" />
                    </td>
                    <td class="roll-col" data-label="Roll">{{ record.rollNumber || '—' }}</td>
                    <td data-label="Student Name"><strong>{{ record.studentName }}</strong></td>
                    <td class="section-col" data-label="Section"><span class="section-badge">{{ record.section || selectedSection || '—' }}</span></td>
                    <td data-label="Status">
                      @if (canMarkHere()) {
                      @if (markingMode() === 'absentees') {
                        <!-- one switch per student: the highlighted word is their mark -->
                        <div class="mark-seg" role="radiogroup" [attr.aria-label]="'Mark for ' + record.studentName" (click)="$event.stopPropagation()">
                          @for (m of quickMarks; track m.key) {
                            <button type="button" role="radio" class="seg" [class]="'seg ' + m.key" [class.on]="record.status === m.key"
                              [attr.aria-checked]="record.status === m.key" [disabled]="savingAll()" (click)="setStatus(record, m.key)">{{ m.label }}</button>
                          }
                          @if (record.status !== 'present' && record.status !== 'absent' && record.status !== 'late') { <span class="seg-other">{{ markLabel(record.status) }}</span> }
                        </div>
                      } @else {
                        <select class="form-select status-select" [disabled]="savingAll()" [ngModel]="record.status" [ngModelOptions]="{standalone: true}" (ngModelChange)="setStatus(record, $event)">
                          <option value="present">Present</option>
                          <option value="absent">Absent</option>
                          <option value="late">Late</option>
                          <option value="half_day">Half day</option>
                          <option value="excused">Excused</option>
                        </select>
                      }
                      } @else {
                        <span class="status-readonly" [class]="'status-readonly ' + record.status">{{ markLabel(record.status) }}</span>
                      }
                    </td>
                    <td class="note-col" data-label="Note">
                      @if (canMarkHere()) {
                      <details class="note-details">
                        <summary>{{ record.note ? 'Edit note' : 'Add note' }}</summary>
                        <input type="text" class="form-input note-input" [disabled]="savingAll()" [ngModel]="record.note" [ngModelOptions]="{standalone: true}" (ngModelChange)="setNote(record, $event)" placeholder="Optional note" />
                      </details>
                      } @else {
                        <span>{{ record.note || '—' }}</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="empty-state">
                    @if (records().length === 0) { No active students are assigned to this class and section. }
                    @else { No students match this search. Try another name or roll number. }
                  </td></tr>
                }
              </tbody>
            </table>
          </div>
          @if (filteredRecords().length > pageSize) {
            <div class="pagination-controls">
              <button type="button" class="btn btn-outline" [disabled]="currentPage() <= 1" (click)="previousPage()">Previous</button>
              <span>Page {{ currentPage() }} of {{ pageCount() }}</span>
              <button type="button" class="btn btn-outline" [disabled]="currentPage() >= pageCount()" (click)="nextPage()">Next</button>
            </div>
          }
        }
        </fieldset>
      </div>
    } @else {
      <div class="card" style="margin-top:var(--space-4)">
        <div class="empty-state">
          <div class="empty-icon"><app-icon name="attendance" [size]="34" /></div>
          <h3>Select a class to get started</h3>
          <p>Choose a class, section, and date. The register will load the students and any attendance already saved.</p>
        </div>
      </div>
    }
  
    @if (confirmOpen()) {
      <div class="cf-bg" (click)="confirmOpen.set(false)"></div>
      <section class="cf" role="dialog" aria-modal="true" aria-labelledby="cf-t">
        <h2 id="cf-t">Tell families about {{ pendingChanges().length }} {{ pendingChanges().length === 1 ? 'change' : 'changes' }}?</h2>
        <p>Attendance was taken more than {{ reg()?.lateAfterHours }} hours ago. Each student below, and their parents, will get a message in the app.</p>
        <ul class="cf-list">
          @for (c of pendingChanges().slice(0, 8); track c.studentId) { <li><b>{{ c.studentName }}</b> {{ label(c.saved || 'not marked') }} → {{ label(c.status) }}</li> }
          @if (pendingChanges().length > 8) { <li class="muted">and {{ pendingChanges().length - 8 }} more</li> }
        </ul>
        <label class="cf-r"><span>Reason (included in the message)</span>
          <input class="form-input" [(ngModel)]="changeReason" maxlength="200" placeholder="e.g. Came after assembly" /></label>
        <div class="cf-b">
          <button type="button" class="btn btn-ghost" (click)="confirmOpen.set(false)">Go back</button>
          <button type="button" class="btn btn-primary" (click)="confirmOpen.set(false); send()">Save and tell families</button>
        </div>
      </section>
    }
`,
  styles: [`
    .reg-remove { margin: 8px 0 12px; padding: 12px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--danger-base) 35%, transparent); background: color-mix(in srgb, var(--danger-base) 6%, transparent); }
    .reg-remove p { margin: 0 0 8px; font-size: 13px; color: var(--text-primary); }
    .rr-row { display: flex; gap: 8px; flex-wrap: wrap; } .rr-row .form-input { flex: 1; min-width: 200px; }
    .mark-seg { display: inline-flex; border: 1px solid var(--border-light); border-radius: 10px; overflow: hidden; background: var(--bg-surface, transparent); }
    .mark-seg .seg { border: 0; background: transparent; padding: 6px 12px; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); cursor: pointer; min-width: 64px; }
    .mark-seg .seg + .seg { border-left: 1px solid var(--border-light); }
    .mark-seg .seg:hover:not(:disabled):not(.on) { background: var(--bg-muted); }
    .mark-seg .seg.on.present { background: color-mix(in srgb, var(--success-base) 16%, transparent); color: var(--success-base); }
    .mark-seg .seg.on.absent { background: color-mix(in srgb, var(--danger-base) 15%, transparent); color: var(--danger-base); }
    .mark-seg .seg.on.late { background: color-mix(in srgb, var(--warning-base) 18%, transparent); color: var(--warning-base); }
    .mark-seg .seg:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
    .mark-seg .seg-other { padding: 6px 10px; font-size: 12px; color: var(--text-muted); border-left: 1px solid var(--border-light); }
    .status-readonly.absent { color: var(--danger-base); font-weight: 600; } .status-readonly.late { color: var(--warning-base); font-weight: 600; }
    .reg-state { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 14px; border-radius: 14px; margin-bottom: 12px; }
    .reg-state .rs-t { flex: 1; min-width: 200px; } .reg-state b { display: block; font-size: 14.5px; color: var(--text-primary); } .reg-state small { color: var(--text-muted); font-size: 13px; }
    .reg-note.warn { color: var(--text-primary); background: color-mix(in srgb, var(--warning-base) 10%, transparent); border: 1px solid color-mix(in srgb, var(--warning-base) 35%, var(--border-light)); flex-wrap: wrap; }
    .reg-note.warn > app-icon { color: var(--warning-base); }
    .reg-note .open-ok { display: flex; align-items: center; gap: 8px; width: 100%; font-weight: 600; cursor: pointer; }
    .reg-state.taken { background: color-mix(in srgb, var(--success-base) 9%, transparent); border: 1px solid color-mix(in srgb, var(--success-base) 30%, var(--border-light)); }
    .reg-state.taken > app-icon { color: var(--success-base); }
    .reg-state.taken.editing { background: color-mix(in srgb, var(--brand) 6%, transparent); border-color: color-mix(in srgb, var(--brand) 30%, var(--border-light)); }
    .reg-state.todo { background: var(--bg-muted); } .reg-state.todo > app-icon { color: var(--brand); }
    .reg-note { display: flex; gap: 10px; align-items: flex-start; padding: 10px 14px; border-radius: 12px; margin-bottom: 12px; font-size: 13.5px; color: var(--text-secondary); background: var(--bg-muted); }
    .reg-note app-icon { color: var(--brand); flex-shrink: 0; margin-top: 1px; }
    .reg-note.late { background: color-mix(in srgb, var(--warning-base) 10%, transparent); color: var(--text-primary); } .reg-note.late app-icon { color: var(--warning-base); }
    .reg-hist { margin-bottom: 12px; font-size: 13px; } .reg-hist summary { cursor: pointer; font-weight: 700; color: var(--brand); padding: 4px 0; }
    .rh { padding: 8px 0; border-bottom: 1px solid var(--border-light); } .rh b { font-size: 13px; } .rh small { display: block; color: var(--text-muted); }
    .rh .tag { margin-left: 8px; font-size: 11.5px; font-weight: 700; padding: 1px 8px; border-radius: 999px; background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--warning-base); }
    .rh .why { font-style: italic; }
    .lock { border: 0; padding: 0; margin: 0; min-width: 0; }
    .lock:disabled .status-btn, .lock:disabled .status-select, .lock:disabled .note-details { opacity: .65; }
    .cf-bg { position: fixed; inset: 0; z-index: 1100; background: rgba(4, 20, 19, .35); }
    .cf { position: fixed; z-index: 1101; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(480px, calc(100vw - 24px)); max-height: calc(100vh - 40px); overflow: auto; padding: 22px; border-radius: 20px; background: var(--bg-surface-solid); box-shadow: 0 30px 80px -20px rgba(0,0,0,.4); }
    .cf h2 { margin: 0 0 6px; font-size: 19px; } .cf p { margin: 0 0 12px; color: var(--text-secondary); font-size: 14px; }
    .cf-list { margin: 0 0 14px; padding: 10px 14px 10px 30px; border-radius: 12px; background: var(--bg-muted); font-size: 13.5px; } .cf-list li { margin: 3px 0; }
    .cf-r { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 650; color: var(--text-muted); margin-bottom: 16px; }
    .cf-b { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }

    .attendance-toolbar { display: flex; gap: var(--space-4); align-items: flex-end; flex-wrap: wrap; }
    .attendance-toolbar .form-group { margin-bottom: 0; min-width: 160px; flex: 1; max-width: 240px; }
    .save-button { min-width: 170px; }
    .roster-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-4); }
    .roster-heading h2 { margin: 0 0 var(--space-1); font-size: var(--text-lg); color: var(--text-primary); }
    .roster-heading p { margin: 0; color: var(--text-secondary); font-size: var(--text-sm); }
    .attendance-summary { display: grid; grid-template-columns: repeat(5, minmax(100px, 1fr)); gap: var(--space-2); margin-bottom: var(--space-4); }
    .summary-item, .summary-total { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-3); border-radius: var(--radius-md); font-size: var(--text-sm); }
    .summary-item strong, .summary-total strong { font-size: var(--text-lg); }
    .summary-item.present { background: rgba(34,197,94,0.1); color: #16a34a; }
    .summary-item.absent { background: rgba(239,68,68,0.1); color: #dc2626; }
    .summary-item.late { background: rgba(245,158,11,0.1); color: #d97706; }
    .summary-item.other, .summary-total { background: var(--bg-muted); color: var(--text-secondary); }
    .register-tools { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); flex-wrap: wrap; }
    .mode-switch { display: inline-flex; gap: 2px; padding: 3px; border-radius: var(--radius-md); background: var(--bg-muted); }
    .mode-switch button { border: 0; border-radius: var(--radius-sm); padding: 8px 12px; color: var(--text-secondary); background: transparent; cursor: pointer; font-weight: 600; }
    .mode-switch button.active { background: var(--bg-surface); color: var(--text-primary); box-shadow: 0 1px 3px rgba(0,0,0,.12); }
    .search-box { display: flex; align-items: center; gap: 8px; min-width: min(100%, 280px); padding: 0 12px; border: 1px solid var(--border-color); border-radius: var(--radius-md); color: var(--text-muted); }
    .search-box input { width: 100%; height: 40px; border: 0; outline: 0; color: var(--text-primary); background: transparent; }
    .unsaved-notice { margin-bottom: var(--space-3); padding: 10px 12px; border-radius: var(--radius-md); background: rgba(245,158,11,.1); color: #a16207; font-size: var(--text-sm); font-weight: 600; }
    .selection-tools { display: flex; align-items: center; gap: var(--space-3); margin: var(--space-3) 0; padding: 12px; border: 1px solid var(--border-color); border-radius: var(--radius-md); }
    .selection-tools > div { display: flex; flex: 1; flex-direction: column; gap: 2px; }
    .selection-tools strong { color: var(--text-primary); font-size: var(--text-sm); }
    .selection-tools span { color: var(--text-secondary); font-size: var(--text-xs); }
    .text-button { padding: 6px 8px; border: 0; background: transparent; color: var(--text-secondary); cursor: pointer; font-weight: 600; }
    .text-button:disabled { opacity: .5; cursor: not-allowed; }
    .bulk-action-bar { position: sticky; bottom: 12px; z-index: 4; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin: var(--space-3) 0; padding: 12px 14px; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-surface); box-shadow: 0 8px 24px rgba(0,0,0,.14); }
    .selection-count { display: flex; align-items: baseline; gap: 6px; white-space: nowrap; color: var(--text-secondary); font-size: var(--text-sm); }
    .selection-count strong { color: var(--text-primary); font-size: var(--text-lg); }
    .bulk-actions { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
    .bulk-actions .btn-danger { border: 1px solid #dc2626; color: #fff; background: #dc2626; }
    .bulk-actions .btn-danger:hover { background: #b91c1c; }
    .bulk-undo { display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-3); padding: 10px 12px; border-radius: var(--radius-md); background: rgba(34,197,94,.1); color: #15803d; font-size: var(--text-sm); }
    .roster-changed { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-3); padding: 12px; border-radius: var(--radius-md); background: rgba(239,68,68,.08); color: #b91c1c; font-size: var(--text-sm); }
    .list-meta { display: flex; justify-content: space-between; gap: var(--space-3); margin: var(--space-3) 0; color: var(--text-secondary); font-size: var(--text-sm); }
    .section-badge { display: inline-flex; min-width: 24px; height: 24px; align-items: center; justify-content: center; border-radius: 50%; background: var(--bg-muted); font-weight: 600; font-size: var(--text-xs); padding: 0 4px; }
    .table-responsive { overflow-x: auto; margin: 0 -var(--space-6); padding: 0 var(--space-6); }
    .roll-col { width: 90px; }
    .select-col { width: 44px; text-align: center; }
    .select-col input { width: 18px; height: 18px; accent-color: #2563eb; cursor: pointer; }
    .attendance-selectable-row { cursor: pointer; touch-action: manipulation; }
    .attendance-selectable-row:hover { background: rgba(37,99,235,.05); }
    .attendance-selected-row, .attendance-selected-row:hover { background: rgba(37,99,235,.12) !important; }
    .section-col { width: 100px; }
    .status-actions { display: flex; gap: var(--space-1); flex-wrap: wrap; }
    .status-btn { padding: 7px 10px; border-radius: var(--radius-sm); border: 1px solid var(--border-color); background: var(--bg-surface); cursor: pointer; font-size: var(--text-xs); font-weight: 600; white-space: nowrap; }
    .status-btn:hover { background: var(--bg-surface-hover); }
    .status-btn.present { color: #15803d; background: rgba(34,197,94,.08); border-color: rgba(34,197,94,.3); }
    .status-btn.absent { color: #b91c1c; background: rgba(239,68,68,.08); border-color: rgba(239,68,68,.35); }
    .status-btn.late.active { color: #a16207; background: rgba(245,158,11,.12); border-color: rgba(245,158,11,.4); }
    .status-select { min-width: 140px; max-width: 170px; }
    .note-col { min-width: 90px; }
    .note-details { position: relative; }
    .note-details summary { color: var(--text-secondary); cursor: pointer; font-size: var(--text-xs); }
    .note-input { min-width: 180px; margin-top: 6px; font-size: var(--text-xs); padding: 4px 8px; height: 32px; }
    .pagination-controls { display: flex; justify-content: center; align-items: center; gap: var(--space-3); padding-top: var(--space-4); color: var(--text-secondary); }
    .loading-state, .load-error { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-6); color: var(--text-secondary); }
    .loading-state .spinner-sm { border-color: var(--border-color); border-top-color: #2563eb; }
    .load-error { flex-wrap: wrap; color: #b91c1c; background: rgba(239,68,68,.06); border-radius: var(--radius-md); }
    .load-error span { flex-basis: 100%; }
    .empty-state { text-align: center; padding: var(--space-8) !important; color: var(--text-muted); }
    .empty-icon { font-size: 48px; margin-bottom: var(--space-3); opacity: 0.6; }
    .empty-state h3 { font-size: var(--text-lg); color: var(--text-secondary); margin-bottom: var(--space-2); }
    .empty-state p { font-size: var(--text-sm); max-width: 300px; margin: 0 auto; }
    .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
    .spinner-sm { width: 14px; height: 14px; border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; border-radius: 50%; animation: spin 0.6s linear infinite; display: inline-block; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (max-width: 768px) {
      .attendance-toolbar { flex-direction: column; align-items: stretch; }
      .attendance-toolbar .form-group { max-width: none; }
      .attendance-toolbar .btn { width: 100%; }
      .roster-heading { flex-direction: column; }
      .roster-heading .btn { width: 100%; }
      .attendance-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .summary-total { grid-column: span 2; }
      .register-tools { align-items: stretch; }
      .selection-tools { align-items: stretch; flex-direction: column; }
      .selection-tools .btn { width: 100%; }
      .bulk-action-bar { align-items: stretch; flex-direction: column; }
      .bulk-actions { display: grid; grid-template-columns: 1fr 1fr; }
      .bulk-actions .text-button { grid-column: span 2; }
      .mode-switch { display: grid; grid-template-columns: 1fr 1fr; }
      .mode-switch button { padding: 8px 6px; font-size: var(--text-xs); }
      .search-box { min-width: 100%; }
      .list-meta { flex-direction: column; }
      .roster-changed { align-items: stretch; flex-direction: column; }
      .table-responsive { margin: 0 -var(--space-3); padding: 0 var(--space-3); }
      .roll-col, .section-col, .note-col { display: none; }
      .status-btn { padding: 7px 8px; }
    }
  `]
})
export class AttendanceComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  readonly removing = signal(false);
  readonly removeBusy = signal(false);
  removeReason = '';
  startRemove(): void {
    this.removeReason = ''; this.removing.set(true);
    setTimeout(() => (document.getElementById('reg-remove-reason') as HTMLInputElement | null)?.focus(), 30);
  }
  removeRegister(): void {
    const body: any = { classId: this.selectedClass, date: this.selectedDate, reason: this.removeReason.trim() };
    if (this.selectedSection) body.section = this.selectedSection;
    this.removeBusy.set(true);
    this.api.delete<any>('/attendance/register', body).subscribe({
      next: (r: any) => { this.removeBusy.set(false); this.removing.set(false); this.toast.success('Register deleted', (r?.data ?? r)?.message || ''); this.loadAttendance(); },
      error: (e: any) => { this.removeBusy.set(false); if (e?.shownByApp) return; const m = e?.error?.message; this.toast.error('Register not deleted', Array.isArray(m) ? m[0] : m || 'Please try again.'); },
    });
  }
  auth = inject(AuthService);
  private api = inject(ApiService);
  private ctx = inject(ClassContextService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private loadRequestId = 0;

  loading = signal(false);
  savingAll = signal(false);
  classes = signal<ClassModel[]>([]);
  availableSections = signal<string[]>([]);
  records = signal<AttendanceRow[]>([]);
  loadError = signal('');
  isDirty = signal(false);
  /** server state of this register: taken? by whom? when do changes start telling families? */
  reg = signal<RegisterStatus | null>(null);
  editing = signal(false);
  confirmOpen = signal(false);
  changeReason = '';
  /** the teacher confirms a weekly off day / holiday was a school day */
  schoolWasOpen = false;
  /** no picking days after today on the device (the server checks with the school's own clock) */
  readonly maxDate = (() => { const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); })();
  readonly canTake = inject(AuthService).hasPermission('attendance:create');
  /** principal/admin mark any register; a class teacher marks only their own section (or class without sections) */
  private readonly markOwnOnly = !this.canTake && inject(AuthService).hasPermission('attendance:mark_own');
  myPlaces = signal<{ classId: string; className: string; section: string }[]>([]);
  canMarkHere(): boolean {
    if (this.canTake) return true;
    if (!this.markOwnOnly || !this.selectedClass) return false;
    return this.myPlaces().some(p => p.classId === this.selectedClass && p.section === (this.selectedSection || ''));
  }
  myPlaceText(): string { return this.myPlaces().map(p => `${p.className}${p.section ? ' ' + p.section : ''}`).join(', '); }
  /** a taken register is read-only until someone presses "Change attendance" */
  locked = computed(() => !!this.reg()?.taken && !this.editing());
  isLate = computed(() => { const r = this.reg(); return !!r?.taken && !!r.lateAfter && Date.now() > new Date(r.lateAfter).getTime(); });
  /** students whose status differs from what is saved */
  pendingChanges = computed(() => this.records().filter(r => (r.saved || 'present') !== r.status || (!r.saved && !!this.reg()?.taken)));
  /** A new register can be saved as it is (everyone present); a taken one only after changing something. */
  canSave(): boolean {
    return !!this.selectedClass && !this.loading() && !this.loadError() && !this.rosterChanged() && !this.savingAll() && this.records().length > 0
      && !this.reg()?.future && (!this.reg()?.offDay || !!this.reg()?.taken || this.schoolWasOpen)
      && (this.reg()?.taken ? this.editing() && this.pendingChanges().length > 0 : true);
  }
  rosterChanged = signal(false);
  selectedStudentIds = signal<Set<string>>(new Set());
  bulkUndo = signal<BulkAttendanceUndo | null>(null);
  markingMode = signal<'absentees' | 'individual'>('absentees');
  searchQuery = signal('');
  currentPage = signal(1);
  readonly pageSize = 50;
  selectedDate = this.todayLocal();
  selectedClass = '';
  selectedSection = '';

  presentCount = signal(0);
  absentCount = signal(0);
  lateCount = signal(0);
  otherCount = signal(0);

  filteredRecords = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const rows = this.records();
    return query
      ? rows.filter((record) =>
          `${record.studentName} ${record.rollNumber}`.toLowerCase().includes(query),
        )
      : rows;
  });
  pageCount = computed(() =>
    Math.max(1, Math.ceil(this.filteredRecords().length / this.pageSize)),
  );
  visibleRecords = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredRecords().slice(start, start + this.pageSize);
  });
  selectedCount = computed(() => this.selectedStudentIds().size);
  selectedFilteredCount = computed(() =>
    this.filteredRecords().filter((record) =>
      this.selectedStudentIds().has(record.studentId),
    ).length,
  );
  areAllFilteredSelected = computed(() =>
    this.filteredRecords().length > 0 &&
    this.selectedFilteredCount() === this.filteredRecords().length,
  );
  hasPartiallySelectedFiltered = computed(() =>
    this.selectedFilteredCount() > 0 && !this.areAllFilteredSelected(),
  );

  ngOnInit(): void {
    this.api.get<any>('/classes').subscribe({
      next: (res) => {
        const data = res.data?.data || res.data || res || [];
        this.classes.set(Array.isArray(data) ? data : []);
        // open on the class the person was already working with
        const c = this.ctx.initial(this.route);
        if (c && this.classes().some(x => x._id === c.classId)) {
          this.selectedClass = c.classId;
          this.onClassChange(c.section);
        }
        // a class teacher starts on their own register
        if (this.markOwnOnly) {
          this.api.get<any>('/attendance/my-classes').subscribe({
            next: (r) => {
              const places = (r?.data ?? r)?.places || [];
              this.myPlaces.set(places);
              if (places.length && !places.some((p: any) => p.classId === this.selectedClass && p.section === (this.selectedSection || ''))
                && this.classes().some(x => x._id === places[0].classId)) {
                this.selectedClass = places[0].classId;
                this.onClassChange(places[0].section);
              }
            },
            error: () => this.myPlaces.set([]),
          });
        }
      },
      error: () => this.toast.error('Could not load classes. Refresh the page and try again.'),
    });
  }

  onClassChange(preferSection = ''): void {
    const selectedClassData = this.classes().find(c => c._id === this.selectedClass);
    if (selectedClassData?.sections && Array.isArray(selectedClassData.sections)) {
      this.availableSections.set(selectedClassData.sections.map((s: any) => typeof s === 'string' ? s : s.name));
    } else {
      this.availableSections.set([]);
    }
    this.selectedSection = this.availableSections().includes(preferSection) ? preferSection : (this.availableSections()[0] || '');
    this.loadAttendance();
  }

  async loadAttendance(): Promise<void> {
    const requestId = ++this.loadRequestId;
    if (!this.selectedClass) {
      this.records.set([]);
      this.loadError.set('');
      this.isDirty.set(false);
      this.rosterChanged.set(false);
      this.selectedStudentIds.set(new Set());
      this.bulkUndo.set(null);
      this.updateCounts();
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.loadError.set('');
    this.rosterChanged.set(false);
    this.isDirty.set(false);
    this.editing.set(false);
    this.reg.set(null);
    this.schoolWasOpen = false;
    this.loadStatus(requestId);
    this.searchQuery.set('');
    this.currentPage.set(1);
    this.selectedStudentIds.set(new Set());
    this.bulkUndo.set(null);
    const classId = this.selectedClass;
    const section = this.selectedSection;
    const date = this.selectedDate;
    this.ctx.set(classId, section);

    try {
      const [students, attendanceResponse] = await Promise.all([
        this.fetchStudentsForClass(classId, section),
        firstValueFrom(this.api.get<any>('/attendance', {
          classId,
          date,
          section: section || undefined,
        })),
      ]);
      if (requestId !== this.loadRequestId) return;
      const attendancePayload: any = attendanceResponse?.data;
      const attendanceDocs = Array.isArray(attendancePayload?.data)
        ? attendancePayload.data
        : Array.isArray(attendancePayload)
          ? attendancePayload
          : [];
      const savedByStudent = new Map<string, { status: AttendanceMark; note: string }>();

      for (const attendance of attendanceDocs) {
        for (const record of attendance.records || []) {
          const studentId = typeof record.student === 'object'
            ? record.student?._id
            : record.student;
          if (studentId) {
            savedByStudent.set(String(studentId), {
              status: record.status || 'present',
              note: record.remarks || record.note || '',
            });
          }
        }
      }

      this.records.set(students.map((student: any) => {
        const studentId = String(student._id);
        const saved = savedByStudent.get(studentId);
        return {
          studentId,
          studentName: `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'Unknown',
          section: student.currentSection || section || '',
          rollNumber: String(student.rollNumber || ''),
          status: saved?.status || 'present',
          note: saved?.note || '',
          saved: saved?.status || '',
        };
      }));
      this.updateCounts();
    } catch (error: any) {
      if (requestId !== this.loadRequestId) return;
      const message = error?.error?.message;
      this.loadError.set(Array.isArray(message) ? message.join(', ') : message || 'Please check your connection and try again.');
      this.records.set([]);
      this.updateCounts();
    } finally {
      if (requestId === this.loadRequestId) this.loading.set(false);
    }
  }

  previousPage(): void {
    this.currentPage.set(Math.max(1, this.currentPage() - 1));
  }

  nextPage(): void {
    this.currentPage.set(Math.min(this.pageCount(), this.currentPage() + 1));
  }

  updateCounts(): void {
    const r = this.records();
    this.presentCount.set(r.filter(x => x.status === 'present').length);
    this.absentCount.set(r.filter(x => x.status === 'absent').length);
    this.lateCount.set(r.filter(x => x.status === 'late').length);
    this.otherCount.set(r.filter(x => x.status === 'half_day' || x.status === 'excused').length);
  }

  /** the three everyday marks shown as one switch per student */
  readonly quickMarks: { key: AttendanceMark; label: string }[] = [
    { key: 'present', label: 'Present' }, { key: 'absent', label: 'Absent' }, { key: 'late', label: 'Late' },
  ];
  markLabel(s: string): string { return ({ present: 'Present', absent: 'Absent', late: 'Late', half_day: 'Half day', excused: 'Excused', leave: 'On leave' } as any)[s] || s; }

  setStatus(record: AttendanceRow, status: AttendanceMark): void {
    this.bulkUndo.set(null);
    this.records.update((records) =>
      records.map((item) => item.studentId === record.studentId ? { ...item, status } : item),
    );
    this.isDirty.set(true);
    this.updateCounts();
  }

  setNote(record: AttendanceRow, note: string): void {
    this.records.update((records) =>
      records.map((item) => item.studentId === record.studentId ? { ...item, note } : item),
    );
    this.isDirty.set(true);
  }

  markEveryonePresent(): void {
    this.bulkUndo.set(null);
    this.records.update((records) => records.map((record) => ({ ...record, status: 'present' })));
    this.isDirty.set(true);
    this.updateCounts();
  }

  setStudentSelected(studentId: string, selected: boolean): void {
    const selection = new Set(this.selectedStudentIds());
    if (selected) selection.add(studentId);
    else selection.delete(studentId);
    this.selectedStudentIds.set(selection);
  }

  toggleRowSelection(event: MouseEvent, studentId: string): void {
    if (!this.canMarkHere()) return;
    const target = event.target as Element | null;
    if (
      !target ||
      target.closest('button, a, input, select, textarea, summary, details, [role="button"]')
    ) {
      return;
    }
    this.setStudentSelected(
      studentId,
      !this.selectedStudentIds().has(studentId),
    );
  }

  selectFiltered(selected: boolean): void {
    const selection = new Set(this.selectedStudentIds());
    for (const record of this.filteredRecords()) {
      if (selected) selection.add(record.studentId);
      else selection.delete(record.studentId);
    }
    this.selectedStudentIds.set(selection);
  }

  selectAllFiltered(): void {
    this.selectFiltered(true);
  }

  clearSelection(): void {
    this.selectedStudentIds.set(new Set());
  }

  applyBulkStatus(status: AttendanceMark): void {
    const selected = this.selectedStudentIds();
    if (selected.size === 0) return;

    const previous = this.records()
      .filter((record) => selected.has(record.studentId))
      .map((record) => ({ studentId: record.studentId, status: record.status }));
    this.bulkUndo.set({ count: previous.length, status, previous });
    this.records.update((records) =>
      records.map((record) =>
        selected.has(record.studentId) ? { ...record, status } : record,
      ),
    );
    this.clearSelection();
    this.isDirty.set(true);
    this.updateCounts();
  }

  undoBulkStatus(): void {
    const undo = this.bulkUndo();
    if (!undo) return;
    const previousByStudent = new Map(
      undo.previous.map((record) => [record.studentId, record.status]),
    );
    this.records.update((records) =>
      records.map((record) => {
        const status = previousByStudent.get(record.studentId);
        return status ? { ...record, status } : record;
      }),
    );
    this.bulkUndo.set(null);
    this.isDirty.set(true);
    this.updateCounts();
  }

  private loadStatus(requestId = this.loadRequestId): void {
    if (!this.selectedClass) return;
    this.api.get<any>('/attendance/status', { classId: this.selectedClass, section: this.selectedSection || undefined, date: this.selectedDate }).subscribe({
      next: (r: any) => { if (requestId === this.loadRequestId) this.reg.set((r?.data ?? r) as RegisterStatus); },
      error: () => { if (requestId === this.loadRequestId) this.reg.set({ taken: false, lateAfterHours: 3 }); },
    });
  }

  label(st: string): string {
    return ({ present: 'Present', absent: 'Absent', late: 'Late', half_day: 'Half day', excused: 'Excused', leave: 'On leave', 'not marked': 'Not marked' } as any)[st] || st;
  }

  startEditing(): void { this.editing.set(true); this.changeReason = ''; }
  async cancelEditing(): Promise<void> {
    if (this.pendingChanges().length && !(await this.confirmBox.ask({ title: 'Throw away the changes you made?', danger: true }))) return;
    this.records.update(rs => rs.map(r => ({ ...r, status: (r.saved || 'present') as AttendanceMark })));
    this.isDirty.set(false); this.bulkUndo.set(null); this.editing.set(false); this.updateCounts();
  }

  saveAll(): void {
    if (!this.selectedClass || this.records().length === 0) {
      this.toast.error('No attendance data to save');
      return;
    }
    // late changes reach families: say who will be told, and ask for a reason
    if (this.reg()?.taken && this.isLate() && this.pendingChanges().length) { this.confirmOpen.set(true); return; }
    this.send();
  }

  send(): void {

    this.updateCounts();
    this.savingAll.set(true);

    const isQuickMode = this.markingMode() === 'absentees';
    const cleanRecords = this.records()
      .filter((record) => !isQuickMode || record.status !== 'present' || !!record.note)
      .map((record) => ({
        studentId: record.studentId,
        status: record.status,
        note: record.note || '',
      }));

    this.api.post('/attendance', {
      classId: this.selectedClass,
      section: this.selectedSection || undefined,
      date: this.selectedDate,
      expectedStudentCount: this.records().length,
      ...(isQuickMode ? { defaultStatus: 'present' } : {}),
      records: cleanRecords,
      ...(this.changeReason.trim() ? { changeReason: this.changeReason.trim().slice(0, 200) } : {}),
      ...(this.reg()?.offDay ? { schoolWasOpen: true } : {}),
    }).subscribe({
      next: (r: any) => {
        const cs = (r?.data ?? r)?.changeSummary || {};
        if (cs.first || !this.reg()?.taken) this.toast.success(`Attendance saved for ${this.records().length} students.`);
        else if (cs.late) this.toast.success(`${cs.changed} ${cs.changed === 1 ? 'change' : 'changes'} saved`, cs.notified ? `${cs.notified} people were told (students and parents).` : 'Nobody was told: none of them use the app yet.');
        else this.toast.success(`${cs.changed ?? this.pendingChanges().length} ${cs.changed === 1 ? 'change' : 'changes'} saved`);
        this.records.update(rs => rs.map(x => ({ ...x, saved: x.status })));
        this.isDirty.set(false);
        this.bulkUndo.set(null);
        this.savingAll.set(false);
        this.editing.set(false);
        this.changeReason = '';
        this.loadStatus();
      },
      error: (err) => {
        const message = err?.error?.message;
        if (err?.status === 409) {
          this.rosterChanged.set(true);
          this.toast.warning(Array.isArray(message) ? message.join(', ') : message || 'The class roster changed. Reload it before saving.');
        } else {
          this.toast.error(Array.isArray(message) ? message.join(', ') : message || 'Attendance could not be saved. Please try again.');
        }
        this.savingAll.set(false);
      },
    });
  }

  private async fetchStudentsForClass(classId: string, section: string): Promise<any[]> {
    const students: any[] = [];
    let page = 1;
    let totalPages = 1;
    const limit = 200;

    do {
      const response: any = await firstValueFrom(this.api.get<any>(`/attendance/class/${classId}/roster`, {
        section: section || undefined,
        page,
        limit,
      }));
      const payload = response?.data;
      const items = payload?.data || payload?.items || payload;
      if (!Array.isArray(items)) {
        throw new Error('The student roster response was not a list.');
      }
      if (items.length === 0 && Number(payload?.total || 0) > 0) {
        throw new Error('The complete class roster could not be loaded. Please try again.');
      }
      students.push(...items);
      totalPages = Number(payload?.totalPages || payload?.pages || 1);
      page += 1;
    } while (page <= totalPages);

    return students;
  }

  private todayLocal(): string {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }
}
