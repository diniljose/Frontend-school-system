import { ActivatedRoute } from '@angular/router';
import { ClassContextService } from '../../core/services/class-context.service';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ViewingYearService } from '../../core/services/viewing-year.service';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { ClassModel } from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AuthService } from '../../core/services/auth.service';

import { IconComponent } from '../../shared/components/icon.component';
interface Period {
  day: string;
  periodNumber: number;
  periodType: string;
  subject?: string;
  teacher?: string;
  startTime: string;
  endTime: string;
  duration: number;
  room?: string;
}

interface TimeSlot {
  periodNumber: number;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
  breakName?: string;
}

interface TimetableSavePayload {
  timeSlots?: TimeSlot[];
  academicYear: string;
  class: string;
  section: string;
  effectiveFrom: string;
  workingDays: string[];
  timings: {
    schoolStartTime: string;
    schoolEndTime: string;
    periodDuration: number;
    breakDuration: number;
    lunchDuration: number;
  };
  breaks: Array<{
    name: string;
    startTime: string;
    endTime: string;
    duration: number;
    days: string[];
  }>;
  schedule: Period[];
}

interface TeacherScheduleConflict {
  teacher: string;
  day: string;
  time: string;
  conflictingClass?: { name?: string } | null;
  conflictingSection?: string;
}

@Component({
  selector: 'app-timetable',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, TranslateModule, HasPermissionDirective, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ 'nav.timetable' | translate }}</h1>
        <p>Manage class schedules</p>
      </div>
    </div>

    <div class="card">
      <div class="timetable-toolbar">
        <div class="toolbar-left">
          <div class="filter-group">
            <label>Academic Year</label>
            <select class="form-select" [(ngModel)]="selectedAcademicYear" (change)="loadTimetable()">
              <option value="">Select academic year</option>
              @for (y of academicYears(); track y._id) {
                <option [value]="y._id">{{ y.name }}{{ y.isCurrent ? ' (Current)' : '' }}</option>
              }
            </select>
          </div>
          <div class="filter-group">
            <label>Class</label>
            <select class="form-select" [(ngModel)]="selectedClass" (change)="onClassChange()">
              <option value="">Select a class</option>
              @for (c of classes(); track c._id) { 
                <option [value]="c._id">{{ c.name }}</option> 
              }
            </select>
          </div>
          <div class="filter-group">
            <label>Section</label>
            <select class="form-select" [(ngModel)]="selectedSection" (change)="loadTimetable()" [disabled]="!selectedClass">
              <option value="">Select section</option>
              @for (s of availableSections(); track s) {
                <option [value]="s">Section {{ s }}</option>
              }
            </select>
          </div>
          <button *appHasPermission="existingTimetableId ? 'timetable:update' : 'timetable:create'" class="btn btn-secondary btn-sm" (click)="showTimeSettings.set(true)" title="Configure time slots">
            <app-icon name="clock" [size]="16" /> School day
          </button>
          <button *appHasPermission="'timetable:create'" type="button" class="btn btn-secondary btn-sm" [disabled]="!selectedClass || !selectedSection" (click)="openAuto()" title="Fill the week from this class's subjects and teachers">
            <app-icon name="sparkles" [size]="16" /> Fill automatically
          </button>
        </div>
        @if (selectedClass && selectedSection) {
          <div class="toolbar-right">
            @if (saving()) {
              <span class="save-state"><span class="spinner"></span> Saving…</span>
            } @else if (dirty()) {
              <span class="save-state warn">Not saved yet</span>
              <button type="button" class="btn btn-ghost btn-sm" (click)="discardChanges()">Discard</button>
              <button *appHasPermission="existingTimetableId ? 'timetable:update' : 'timetable:create'" class="btn btn-primary" (click)="saveTimetable()">
                <app-icon name="save" [size]="16" /> Save timetable
              </button>
            } @else if (existingTimetableId) {
              <span class="save-state ok"><app-icon name="check" [size]="14" /> All changes saved</span>
            } @else {
              <span class="save-state">Tap a cell to add a period</span>
            }
          </div>
        }
      </div>

      @if (selectedClass && selectedSection) {
        @if (autoNotes().length && dirty()) {
          <ul class="auto-notes" role="status">@for (n of autoNotes(); track n) { <li>{{ n }}</li> }</ul>
        }
<div class="tt-scroll">
        <div class="timetable-grid" [style.--tt-days]="days.length">
          <div class="tt-header">
            <div class="tt-time-col">Time</div>
            @for (day of days; track day.value) { 
              <div class="tt-day-col">{{ day.label }}</div> 
            }
          </div>
          @for (slot of timeSlots; track trackSlot($index, slot)) {
            <div class="tt-row" [class.break-row]="slot.isBreak">
              <div class="tt-time-col">
                <span class="time-range">{{ slot.startTime }} - {{ slot.endTime }}</span>
                @if (!slot.isBreak) {
                  <span class="period-badge">P{{ slot.periodNumber }}</span>
                }
              </div>
              @for (day of days; track day.value) {
                <div class="tt-cell" 
                     [class.break]="slot.isBreak"
                     [class.has-data]="getEntry(day.value, slot.periodNumber)?.subject"
                     (click)="!slot.isBreak && canEditTimetable() && editCell(day.value, slot)">
                  @if (slot.isBreak) {
                    <span class="break-label">{{ slot.breakName || 'Break' }}</span>
                  } @else {
                    @if (getEntry(day.value, slot.periodNumber)?.subject) {
                      <div class="cell-content filled">
                        <span class="subject">{{ getSubjectName(getEntry(day.value, slot.periodNumber)?.subject) }}</span>
                        <span class="teacher">{{ getTeacherName(getEntry(day.value, slot.periodNumber)?.teacher) }}</span>
                        <button *appHasPermission="existingTimetableId ? 'timetable:update' : 'timetable:create'" class="clear-btn" (click)="clearEntry(day.value, slot.periodNumber, $event)" title="Remove this period" aria-label="Remove this period"><app-icon name="x" [size]="12" /></button>
                      </div>
                    } @else {
                      <div class="cell-content empty">
                        <span>+ Add</span>
                      </div>
                    }
                  }
                </div>
              }
            </div>
          }
        </div>
        </div>
      } @else {
        <div class="empty-state">
          <div class="empty-icon"><app-icon name="calendar" [size]="34" /></div>
          <h3>Select Class and Section</h3>
          <p>Choose a class and section to view or create the timetable</p>
        </div>
      }
    </div>

    <!-- Edit Period Modal -->
    @if (showEditModal()) {
      <div class="modal-overlay" (click)="showEditModal.set(false)">
        <div class="modal-content" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2>{{ editingDay | titlecase }} - Period {{ editingSlot?.periodNumber }}</h2>
            <button class="close-btn" (click)="showEditModal.set(false)">✕</button>
          </div>
          <div class="modal-body">
            <div class="time-info">{{ editingSlot?.startTime }} - {{ editingSlot?.endTime }}</div>
            
            <div class="form-group">
              <label>Subject *</label>
              <select class="form-select" [(ngModel)]="editForm.subject" (change)="onSubjectChange()">
                <option value="">Select subject</option>
                @if (classSubjects().length) {
                  <optgroup label="Taught in this class">
                    @for (s of classSubjects(); track s._id) { <option [value]="s._id">{{ s.name }}{{ assignedFor(s._id).length === 1 ? ' · ' + assignedFor(s._id)[0].name : assignedFor(s._id).length > 1 ? ' · ' + assignedFor(s._id).length + ' teachers' : '' }}</option> }
                  </optgroup>
                  @if (otherSubjects().length) {
                    <optgroup label="Other subjects">
                      @for (s of otherSubjects(); track s._id) { <option [value]="s._id">{{ s.name }}</option> }
                    </optgroup>
                  }
                } @else {
                  @for (s of subjects(); track s._id) { <option [value]="s._id">{{ s.name }}</option> }
                }
              </select>
            </div>
            <div class="form-group">
              <label>Teacher <span class="opt">(optional)</span></label>
              <select class="form-select" [(ngModel)]="editForm.teacher">
                <option value="">No teacher yet</option>
                @if (assignedFor(editForm.subject).length) {
                  <optgroup [label]="'Teaches ' + subjectLabel(editForm.subject) + ' in ' + sectionLabel()">
                    @for (t of assignedFor(editForm.subject); track t._id) { <option [value]="t._id">{{ t.name }}</option> }
                  </optgroup>
                }
                @if (canTeachFor(editForm.subject).length) {
                  <optgroup [label]="'Also teaches ' + subjectLabel(editForm.subject)">
                    @for (t of canTeachFor(editForm.subject); track t._id) { <option [value]="t._id">{{ t.name }}</option> }
                  </optgroup>
                }
                <optgroup label="All teachers">
                  @for (t of otherTeachers(editForm.subject); track t._id) { <option [value]="t._id">{{ t.firstName }} {{ t.lastName }}</option> }
                </optgroup>
              </select>
              @if (teacherNote(); as note) { <small class="auto-note">{{ note }}</small> }
            </div>
            @if (showRoom || editForm.room) {
              <div class="form-group">
                <label>Room <span class="opt">(optional)</span></label>
                <input type="text" class="form-input" [(ngModel)]="editForm.room" placeholder="e.g. Room 101" maxlength="30" />
              </div>
            } @else {
              <button type="button" class="link-btn" (click)="showRoom = true"><app-icon name="plus" [size]="13" /> Add a room</button>
            }
          </div>
          <div class="modal-footer">
            @if (getEntry(editingDay, editingSlot?.periodNumber || 0)) {
              <button *appHasPermission="'timetable:update'" class="btn btn-ghost danger-outline" style="margin-right:auto" (click)="removeFromModal()" [disabled]="saving()"><app-icon name="trash" [size]="15" /> Remove period</button>
            }
            <button class="btn btn-secondary" (click)="showEditModal.set(false)">Cancel</button>
            <button *appHasPermission="existingTimetableId ? 'timetable:update' : 'timetable:create'" class="btn btn-primary" (click)="saveEntry()" [disabled]="!editForm.subject || saving()">Save period</button>
          </div>
        </div>
      </div>
    }

    @if (showConflictModal()) {
      <div class="modal-overlay" (click)="cancelConflictOverride()">
        <div class="modal-content conflict-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Teacher scheduling conflict</h2>
              <p class="conflict-intro">One or more teachers are already scheduled during these times.</p>
            </div>
            <button class="close-btn" (click)="cancelConflictOverride()">✕</button>
          </div>
          <div class="modal-body">
            <div class="conflict-list">
              @for (conflict of teacherConflicts(); track $index) {
                <div class="conflict-item">
                  <div class="conflict-heading">
                    <strong>{{ getTeacherName(conflict.teacher) || 'Selected teacher' }}</strong>
                    <span>{{ conflict.day | titlecase }} · {{ conflict.time }}</span>
                  </div>
                  <p>
                    Already scheduled for {{ conflict.conflictingClass?.name || 'another class' }}
                    @if (conflict.conflictingSection) { · Section {{ conflict.conflictingSection }} }
                  </p>
                </div>
              }
            </div>
            <p class="conflict-warning">Save anyway only if this overlap is intentional.</p>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" (click)="cancelConflictOverride()">Cancel</button>
            <button *appHasPermission="existingTimetableId ? 'timetable:update' : 'timetable:create'" class="btn btn-danger" (click)="confirmConflictOverride()" [disabled]="saving()">
              @if (saving()) { <span class="spinner"></span> }
              Save Anyway
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Fill automatically -->
    @if (autoOpen()) {
      <div class="modal-overlay" (click)="autoOpen.set(false)">
        <div class="modal-content modal-lg" (click)="$event.stopPropagation()" role="dialog" aria-label="Fill the timetable automatically">
          <div class="modal-header">
            <h2><app-icon name="sparkles" [size]="18" class="h-ico" /> Fill automatically</h2>
            <button class="close-btn" (click)="autoOpen.set(false)" aria-label="Close"><app-icon name="x" [size]="16" /></button>
          </div>
          <div class="modal-body">
            @if (!plan()?.subjects?.length) {
              <div class="auto-empty">
                <app-icon name="book" [size]="26" />
                <p><b>{{ sectionLabel() }} has no subjects yet.</b> Link subjects to this class and assign their teachers, then come back.</p>
                <a routerLink="/classes" class="btn btn-secondary btn-sm">Open Classes</a>
              </div>
            } @else {
              <p class="hint">Uses each subject's teacher for {{ sectionLabel() }}, spreads subjects over the week, and never puts a teacher in two classes at once.</p>
              <table class="auto-table">
                <thead><tr><th>Subject</th><th>Teacher</th><th class="num">Periods a week</th></tr></thead>
                <tbody>
                  @for (sub of plan()!.subjects; track sub._id) {
                    <tr>
                      <td>{{ sub.name }}</td>
                      <td>@if (sub.teachers.length) { {{ names(sub.teachers) }} } @else { <span class="warn-txt">No teacher yet</span> }</td>
                      <td class="num"><input type="number" class="form-input per-week" min="0" [max]="weekSize()" step="1" [(ngModel)]="autoCounts[sub._id]" [attr.aria-label]="'Periods a week for ' + sub.name" /></td>
                    </tr>
                  }
                </tbody>
              </table>
              <div class="auto-total" [class.over]="autoTotal() > weekSize()">
                {{ autoTotal() }} of {{ weekSize() }} periods used
                @if (autoTotal() > weekSize()) { · {{ autoTotal() - weekSize() }} too many. Lower some numbers. }
                @else if (autoTotal() < weekSize()) { · {{ weekSize() - autoTotal() }} left free }
              </div>
              <div class="ct-first">
                <div class="ct-head">
                  <b>Class teacher takes the first period</b>
                  @if (plan()?.classTeacher; as ct) { <span class="muted">{{ ct.name }} is the class teacher of {{ sectionLabel() }}</span> }
                  @else { <span class="warn-txt">{{ sectionLabel() }} has no class teacher yet (set one under Classes).</span> }
                </div>
                <div class="day-chips" role="radiogroup" aria-label="Days the class teacher takes the first period">
                  <button type="button" class="chip" [class.on]="ctDays === 0" [attr.aria-pressed]="ctDays === 0" (click)="ctDays = 0">Off</button>
                  @for (n of ctDayChoices(); track n) {
                    <button type="button" class="chip" [class.on]="ctDays === n" [attr.aria-pressed]="ctDays === n" (click)="ctDays = n">{{ n === days.length ? 'Every day' : n + (n === 1 ? ' day' : ' days') }}</button>
                  }
                </div>
                @if (ctDays > 0 && autoScope === 'all') { <small class="muted">Each section uses its own class teacher. A teacher who is class teacher of two sections gets different days in each.</small> }
              </div>
              <div class="auto-options">
                @if (schedule.length) {
                  <label class="check"><input type="checkbox" [(ngModel)]="autoKeep" /> Keep the {{ schedule.length }} {{ schedule.length === 1 ? 'period' : 'periods' }} already placed</label>
                }
                @if (sectionsOfClass().length > 1) {
                  <div class="scope" role="radiogroup" aria-label="Which sections">
                    <label><input type="radio" name="scope" value="one" [(ngModel)]="autoScope" /> Only {{ sectionLabel() }} (see it first)</label>
                    <label><input type="radio" name="scope" value="all" [(ngModel)]="autoScope" /> All {{ sectionsOfClass().length }} sections of {{ className() }} (saved straight away)</label>
                  </div>
                }
              </div>
              @if (autoResults().length) {
                <div class="auto-results" role="status">
                  @for (r of autoResults(); track r.label) {
                    <div class="ar">
                      <b>{{ r.label }}</b>: {{ r.placed }} {{ r.placed === 1 ? 'period' : 'periods' }} {{ r.saved ? 'saved' : 'placed' }}
                      @for (w of r.warnings; track w) { <small>{{ w }}</small> }
                    </div>
                  }
                </div>
              }
            }
          </div>
          <div class="modal-footer">
            <button [class]="autoResults().length && autoScope === 'all' ? 'btn btn-primary' : 'btn btn-secondary'" (click)="autoOpen.set(false)">{{ autoResults().length && autoScope === 'all' ? 'Done' : 'Cancel' }}</button>
            @if (plan()?.subjects?.length && !(autoResults().length && autoScope === 'all')) {
              <button class="btn btn-primary" [disabled]="autoBusy() || autoTotal() > weekSize() || autoTotal() === 0" (click)="runAuto()">
                @if (autoBusy()) { <span class="loader-sm"></span> }
                {{ autoScope === 'all' && sectionsOfClass().length > 1 ? 'Make and save ' + sectionsOfClass().length + ' timetables' : 'Show on the timetable' }}
              </button>
            }
          </div>
        </div>
      </div>
    }

    <!-- Time Settings Modal -->
    @if (showTimeSettings()) {
      <div class="modal-overlay" (click)="closeTimeSettings()">
        <div class="modal-content modal-lg" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2><app-icon name="clock" [size]="18" class="h-ico" /> School day</h2>
            <button class="close-btn" (click)="closeTimeSettings()">✕</button>
          </div>
          <div class="modal-body">
            <p class="hint">Set the start and end time of each period and break for {{ getClassLabel() }}. "Save times" stores them straight away.</p>
            @if (slotError()) { <div class="slot-error" role="alert"><app-icon name="alert" [size]="15" /> {{ slotError() }}</div> }
            <div class="day-chips" role="group" aria-label="School days">
              <span class="dc-label">School days</span>
              @for (d of allDays; track d.value) {
                <button type="button" class="chip" [class.on]="isDayOn(d.value)" [attr.aria-pressed]="isDayOn(d.value)" (click)="toggleDay(d.value)">{{ d.label }}</button>
              }
            </div>
            
            <div class="time-slots-editor">
              @for (slot of timeSlots; track trackSlot($index, slot); let i = $index) {
                <div class="slot-row" [class.break-slot]="slot.isBreak" [class.slot-bad]="badSlot === i">
                  <div class="slot-type">
                    @if (slot.isBreak) {
                      <input type="text" class="form-input break-name" [(ngModel)]="slot.breakName" placeholder="Break name" />
                    } @else {
                      <span class="period-label">Period {{ slot.periodNumber }}</span>
                    }
                  </div>
                  <div class="slot-times">
                    <input type="time" class="form-input" [(ngModel)]="slot.startTime" />
                    <span>to</span>
                    <input type="time" class="form-input" [(ngModel)]="slot.endTime" />
                  </div>
                  <div class="slot-actions">
                    <label class="break-toggle">
                      <input type="checkbox" [checked]="slot.isBreak" (change)="toggleBreak(i)" />
                      Break
                    </label>
                    @if (timeSlots.length > 1) {
                      <button *appHasPermission="existingTimetableId ? 'timetable:update' : 'timetable:create'" class="btn btn-ghost btn-sm" (click)="removeSlot(i)" title="Remove this period" aria-label="Remove this period"><app-icon name="trash" [size]="15" /></button>
                    }
                  </div>
                </div>
              }
            </div>
            
            <button class="btn btn-secondary btn-sm" (click)="addSlot()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add Time Slot</button>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" (click)="closeTimeSettings()">Close</button>
            <button *appHasPermission="existingTimetableId ? 'timetable:update' : 'timetable:create'" class="btn btn-primary" (click)="applyTimeSettings()">Save times</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .ct-first { margin: 12px 0; padding: 12px; border-radius: 12px; border: 1px solid var(--border-light); }
    .ct-head { display: flex; flex-direction: column; gap: 2px; margin-bottom: 8px; font-size: 13.5px; } .ct-first .day-chips { margin: 0; } .muted { color: var(--text-muted); font-size: 12.5px; }
    .tt-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .auto-note { display: block; margin-top: 5px; font-size: 12px; color: var(--text-secondary); }
    .link-btn { background: none; border: 0; padding: 2px 0; color: var(--brand); font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
    .day-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 4px 0 14px; } .dc-label { font-size: 13px; font-weight: 600; margin-right: 6px; }
    .chip { border: 1px solid var(--border-light); background: transparent; border-radius: 999px; padding: 5px 12px; font-size: 13px; cursor: pointer; color: var(--text-secondary); }
    .chip.on { background: color-mix(in srgb, var(--brand) 14%, transparent); border-color: var(--brand); color: var(--brand); font-weight: 600; }
    .auto-table { width: 100%; border-collapse: collapse; font-size: 13.5px; } .auto-table th, .auto-table td { padding: 8px 6px; border-bottom: 1px solid var(--border-light); text-align: left; } .auto-table .num { text-align: right; width: 140px; }
    .per-week { width: 80px; text-align: right; display: inline-block; } .warn-txt { color: var(--warning-base); font-weight: 600; }
    .auto-total { margin: 10px 0; font-size: 13px; font-weight: 600; color: var(--text-secondary); } .auto-total.over { color: var(--danger-base); }
    .auto-options { display: grid; gap: 8px; font-size: 13.5px; } .auto-options .scope { display: grid; gap: 6px; } .auto-options label { display: flex; gap: 8px; align-items: center; cursor: pointer; }
    .auto-results { margin-top: 12px; display: grid; gap: 8px; } .auto-results .ar { padding: 10px 12px; border-radius: 10px; background: var(--bg-muted); font-size: 13px; } .auto-results small { display: block; color: var(--text-secondary); margin-top: 2px; }
    .auto-empty { display: grid; justify-items: center; text-align: center; gap: 8px; padding: 18px; color: var(--text-secondary); }
    .auto-notes { margin: 0 0 12px; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--warning-base) 10%, transparent); font-size: 13px; } .auto-notes li { margin-left: 16px; }
    @media (hover: none) { .cell-content.filled .clear-btn { display: flex; } }
    .slot-error { display: flex; align-items: center; gap: 8px; padding: 10px 12px; margin-bottom: 12px; border-radius: 10px; background: color-mix(in srgb, var(--danger-base) 10%, transparent); color: var(--danger-base); font-size: 13px; font-weight: 600; }
    .slot-row.slot-bad { outline: 2px solid var(--danger-base); outline-offset: -2px; border-radius: 10px; }
    .slot-row input[type=time] { min-width: 112px; }
    .opt { font-weight: 400; color: var(--text-muted); font-size: 12px; }
    .save-state { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary); margin-right: 8px; }
    .save-state.ok { color: var(--success-base); } .save-state.warn { color: var(--warning-base); font-weight: 600; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: var(--space-6); }
    .page-header h1 { font-size: var(--text-2xl); font-weight: 700; margin-bottom: var(--space-1); }
    .page-header p { color: var(--text-secondary); font-size: var(--text-sm); }
    
    .timetable-toolbar { 
      display: flex; justify-content: space-between; align-items: flex-end; 
      flex-wrap: wrap; gap: var(--space-4); margin-bottom: var(--space-4);
      padding-bottom: var(--space-4); border-bottom: 1px solid var(--border);
    }
    .toolbar-left { display: flex; gap: var(--space-4); align-items: flex-end; flex-wrap: wrap; }
    .filter-group { display: flex; flex-direction: column; gap: var(--space-1); }
    .filter-group label { font-size: var(--text-xs); font-weight: 500; color: var(--text-secondary); }
    .filter-group .form-select { min-width: 180px; }
    
    .timetable-grid {
      display: grid;
      grid-template-columns: 120px repeat(var(--tt-days, 5), minmax(92px, 1fr));
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      overflow: hidden;
    }
    .tt-header {
      display: contents;
    }
    .tt-header > div {
      background: var(--surface-secondary);
      padding: var(--space-3);
      font-weight: 600;
      font-size: var(--text-sm);
      text-align: center;
      border-bottom: 1px solid var(--border);
    }
    .tt-row { display: contents; }
    .tt-time-col {
      padding: var(--space-3);
      background: var(--surface-secondary);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--space-1);
      border-bottom: 1px solid var(--border);
      font-size: var(--text-xs);
    }
    .time-range { font-weight: 500; color: var(--text-primary); }
    .period-badge { 
      background: var(--primary); color: white; 
      padding: 2px 6px; border-radius: var(--radius-sm); 
      font-size: 10px; font-weight: 600;
    }
    .tt-cell {
      padding: var(--space-2);
      border-bottom: 1px solid var(--border);
      border-left: 1px solid var(--border);
      min-height: 70px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.15s;
    }
    .tt-cell:hover:not(.break) { background: var(--surface-secondary); }
    .tt-cell.break { 
      background: linear-gradient(135deg, #fef3cd, #fff3cd); 
      cursor: default;
    }
    .tt-cell.has-data { background: rgba(59, 130, 246, 0.08); }
    
    .break-row .tt-time-col { background: #fff3cd; }
    .break-label { color: #856404; font-style: italic; font-size: var(--text-sm); }
    
    .cell-content { text-align: center; width: 100%; position: relative; }
    .cell-content.empty { color: var(--text-tertiary); font-size: var(--text-sm); }
    .cell-content.filled .subject { display: block; font-weight: 600; font-size: var(--text-sm); color: var(--text-primary); }
    .cell-content.filled .teacher { display: block; font-size: var(--text-xs); color: var(--text-secondary); margin-top: 2px; }
    .clear-btn {
      position: absolute; top: -4px; right: -4px;
      width: 18px; height: 18px; border-radius: 50%;
      background: var(--danger); color: white;
      border: none; cursor: pointer; font-size: 10px;
      display: none; align-items: center; justify-content: center;
    }
    .cell-content.filled:hover .clear-btn { display: flex; }
    
    .empty-state {
      text-align: center; padding: var(--space-12); color: var(--text-secondary);
    }
    .empty-icon { font-size: 48px; margin-bottom: var(--space-4); }
    .empty-state h3 { font-size: var(--text-lg); color: var(--text-primary); margin-bottom: var(--space-2); }
    
    /* Modal */
    .modal-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.5);
      display: flex; align-items: center; justify-content: center;
      z-index: 1000; padding: var(--space-4);
    }
    .modal-content {
      background: var(--surface); border-radius: var(--radius-lg);
      width: 100%; max-width: 400px; box-shadow: var(--shadow-xl);
    }
    .modal-content.modal-lg { max-width: 600px; }
    .modal-content.conflict-modal { max-width: 560px; max-height: 90vh; overflow-y: auto; }
    .modal-header {
      display: flex; justify-content: space-between; align-items: center;
      padding: var(--space-4) var(--space-5); border-bottom: 1px solid var(--border);
    }
    .modal-header h2 { font-size: var(--text-lg); font-weight: 600; margin: 0; }
    .close-btn { background: none; border: none; font-size: 24px; cursor: pointer; color: var(--text-secondary); }
    .modal-body { padding: var(--space-5); }
    .modal-footer { 
      padding: var(--space-4) var(--space-5); border-top: 1px solid var(--border);
      display: flex; justify-content: flex-end; gap: var(--space-3);
    }

    .conflict-intro {
      margin: var(--space-1) 0 0;
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }

    .conflict-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      max-height: 320px;
      overflow-y: auto;
    }

    .conflict-item {
      padding: var(--space-3);
      border: 1px solid rgba(239, 68, 68, 0.25);
      border-radius: var(--radius-md);
      background: rgba(239, 68, 68, 0.06);
    }

    .conflict-heading {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
      color: var(--text-primary);
      font-size: var(--text-sm);
    }

    .conflict-heading span,
    .conflict-item p {
      color: var(--text-secondary);
      font-size: var(--text-xs);
    }

    .conflict-item p {
      margin: var(--space-1) 0 0;
    }

    .conflict-warning {
      margin: var(--space-4) 0 0;
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }

    .conflict-modal .btn-danger {
      background: #dc2626;
      border-color: #dc2626;
      color: white;
    }
    
    .time-info { 
      background: var(--surface-secondary); padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md); font-size: var(--text-sm); margin-bottom: var(--space-4);
      text-align: center; color: var(--text-secondary);
    }
    .form-group { margin-bottom: var(--space-4); }
    .form-group label { display: block; font-size: var(--text-sm); font-weight: 500; margin-bottom: var(--space-1); }
    
    .hint { color: var(--text-secondary); font-size: var(--text-sm); margin-bottom: var(--space-4); }
    
    .time-slots-editor { display: flex; flex-direction: column; gap: var(--space-3); margin-bottom: var(--space-4); }
    .slot-row {
      display: flex; align-items: center; gap: var(--space-3);
      padding: var(--space-3); background: var(--surface-secondary);
      border-radius: var(--radius-md);
    }
    .slot-row.break-slot { background: #fff3cd; }
    .slot-type { min-width: 120px; }
    .period-label { font-weight: 600; }
    .break-name { width: 100px; padding: var(--space-1) var(--space-2); font-size: var(--text-sm); }
    .slot-times { display: flex; align-items: center; gap: var(--space-2); }
    .slot-times input { width: 100px; }
    .slot-times span { color: var(--text-secondary); }
    .slot-actions { display: flex; align-items: center; gap: var(--space-3); margin-left: auto; }
    .break-toggle { display: flex; align-items: center; gap: var(--space-1); font-size: var(--text-sm); cursor: pointer; }
    
    .spinner { 
      width: 16px; height: 16px; border: 2px solid rgba(255,255,255,0.3);
      border-top-color: white; border-radius: 50%; animation: spin 0.6s linear infinite;
      display: inline-block; margin-right: var(--space-2);
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  `]
})
export class TimetableComponent implements OnInit {
  private viewYear = inject(ViewingYearService);
  private api = inject(ApiService);
  private ctx = inject(ClassContextService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private auth = inject(AuthService);

  classes = signal<ClassModel[]>([]);
  subjects = signal<any[]>([]);
  teachers = signal<any[]>([]);
  academicYears = signal<any[]>([]);
  availableSections = signal<string[]>([]);
  
  selectedClass = '';
  selectedSection = '';
  selectedAcademicYear = '';
  existingTimetableId = '';
  
  schedule: Period[] = [];
  
  saving = signal(false);
  loading = signal(false);
  showEditModal = signal(false);
  showTimeSettings = signal(false);
  showConflictModal = signal(false);
  teacherConflicts = signal<TeacherScheduleConflict[]>([]);
  private pendingSavePayload: TimetableSavePayload | null = null;
  
  editingDay = '';
  editingSlot: TimeSlot | null = null;
  editForm = { subject: '', teacher: '', room: '' };
  
  days = [
    { value: 'monday', label: 'Mon' },
    { value: 'tuesday', label: 'Tue' },
    { value: 'wednesday', label: 'Wed' },
    { value: 'thursday', label: 'Thu' },
    { value: 'friday', label: 'Fri' }
  ];
  
  // Default time slots - user can customize these
  timeSlots: TimeSlot[] = [
    { periodNumber: 1, startTime: '08:00', endTime: '08:45' },
    { periodNumber: 2, startTime: '08:45', endTime: '09:30' },
    { periodNumber: 3, startTime: '09:30', endTime: '10:15' },
    { periodNumber: 0, startTime: '10:15', endTime: '10:30', isBreak: true, breakName: 'Short Break' },
    { periodNumber: 4, startTime: '10:30', endTime: '11:15' },
    { periodNumber: 5, startTime: '11:15', endTime: '12:00' },
    { periodNumber: 6, startTime: '12:00', endTime: '12:45' },
    { periodNumber: 0, startTime: '12:45', endTime: '13:30', isBreak: true, breakName: 'Lunch Break' },
    { periodNumber: 7, startTime: '13:30', endTime: '14:15' },
    { periodNumber: 8, startTime: '14:15', endTime: '15:00' },
  ];

  ngOnInit(): void {
    this.loadClasses();
    this.loadSubjects();
    this.loadTeachers();
    this.loadAcademicYears();
  }

  loadClasses(): void {
    this.api.get<any>('/classes').subscribe({
      next: (res) => {
        const data = res.data?.data || res.data || [];
        this.classes.set(Array.isArray(data) ? data : []);
        const c = this.ctx.initial(this.route);
        if (c && this.classes().some(x => x._id === c.classId)) {
          this.selectedClass = c.classId;
          this.onClassChange();
          if (c.section && this.availableSections().includes(c.section)) { this.selectedSection = c.section; this.loadTimetable(); }
        }
      },
      error: () => this.classes.set([])
    });
  }

  loadSubjects(): void {
    this.api.get<any>('/subjects').subscribe({
      next: (res) => {
        const data = res.data?.data || res.data || [];
        this.subjects.set(Array.isArray(data) ? data : []);
      },
      error: () => this.subjects.set([])
    });
  }

  loadTeachers(): void {
    this.api.get<any>('/teachers').subscribe({
      next: (res) => {
        const data = res.data?.data || res.data || [];
        this.teachers.set(Array.isArray(data) ? data : []);
      },
      error: () => this.teachers.set([])
    });
  }

  loadAcademicYears(): void {
    this.api.get<any>('/academic-years').subscribe({
      next: (res) => {
        const data = res.data?.data || res.data || [];
        this.academicYears.set(Array.isArray(data) ? data : []);
        // Auto-select current academic year
        // the year chosen at the top of the screen, else the current one
        const current = data.find((y: any) => y._id === this.viewYear.id()) || data.find((y: any) => y.isCurrent);
        if (current) {
          this.selectedAcademicYear = current._id;
        } else if (data.length > 0) {
          this.selectedAcademicYear = data[0]._id;
        }
        if (this.selectedClass && this.selectedSection) this.loadTimetable();
      },
      error: () => this.academicYears.set([])
    });
  }

  onClassChange(): void {
    const cls = this.classes().find(c => c._id === this.selectedClass);
    if (cls?.sections?.length) {
      const sections = cls.sections.map((s: any) => typeof s === 'string' ? s : s.name);
      this.availableSections.set(sections);
      // open the first section straight away (the others are one tap away)
      this.selectedSection = sections[0];
      this.loadTimetable();
    } else {
      this.availableSections.set(['A', 'B', 'C', 'D']);
      this.selectedSection = '';
      this.schedule = [];
    }
  }

  loadTimetable(): void {
    if (!this.selectedClass || !this.selectedSection) return;
    this.ctx.set(this.selectedClass, this.selectedSection);
    this.loadPlan();
    
    this.loading.set(true);
    const params: any = { classId: this.selectedClass, section: this.selectedSection };
    if (this.selectedAcademicYear) {
      params.academicYearId = this.selectedAcademicYear;
    }
    this.api.get<any>(`/timetable`, params).subscribe({
      next: (res) => {
        const data = res.data?.data || res.data || [];
        if (Array.isArray(data) && data.length > 0) {
          const timetable = data[0];
          this.existingTimetableId = timetable._id || '';
          this.schedule = timetable.schedule || [];
          
          // Load saved time slots if available
          if (timetable.timeSlots?.length) {
            this.timeSlots = timetable.timeSlots;
          }
          if (timetable.workingDays?.length) this.setDays(timetable.workingDays);
          this.snapshot();
          this.loading.set(false);
        } else {
          this.schedule = [];
          this.existingTimetableId = '';
          // nothing saved for this section yet: start from the times and days another class already uses
          this.copySchoolDay(() => { this.snapshot(); this.loading.set(false); });
        }
      },
      error: () => {
        this.schedule = [];
        this.existingTimetableId = '';
        this.loading.set(false);
      }
    });
  }

  // ---- fill automatically
  readonly autoOpen = signal(false);
  readonly autoBusy = signal(false);
  readonly autoResults = signal<any[]>([]);
  autoCounts: Record<string, number> = {};
  autoKeep = true;
  autoScope: 'one' | 'all' = 'one';
  ctDays = 0;
  ctDayChoices(): number[] { return Array.from({ length: this.days.length }, (_, i) => i + 1); }
  weekSize(): number { return this.days.length * this.timeSlots.filter(t => !t.isBreak).length; }
  autoTotal(): number { return Object.values(this.autoCounts).reduce((a, b) => a + (Number(b) > 0 ? Math.floor(Number(b)) : 0), 0); }
  sectionsOfClass(): string[] { const c: any = this.classes().find((x: any) => x._id === this.selectedClass); return (c?.sections || []).map((x: any) => x.name || x); }
  className(): string { const c: any = this.classes().find((x: any) => x._id === this.selectedClass); return c?.name || 'this class'; }
  openAuto(): void {
    this.autoResults.set([]);
    this.autoKeep = this.schedule.length > 0;
    this.autoScope = 'one';
    const subs = this.plan()?.subjects || [];
    // suggested numbers: the subject's own "hours per week", otherwise a fair share of the week
    const week = this.weekSize();
    const fixed = subs.filter(x => x.hoursPerWeek > 0).reduce((a, x) => a + x.hoursPerWeek, 0);
    const open = subs.filter(x => !(x.hoursPerWeek > 0));
    const fair = subs.length ? Math.ceil(week / subs.length) : 0;
    const share = open.length ? Math.min(fair, Math.floor(Math.max(0, week - fixed) / open.length)) : 0;
    let extra = open.length && share < fair ? Math.min(Math.max(0, week - fixed) - share * open.length, open.length) : 0;
    // most schools start the day with the class teacher: on by default when the section has one
    this.ctDays = this.plan()?.classTeacher ? this.days.length : 0;
    this.autoCounts = {};
    for (const x of subs) this.autoCounts[x._id] = x.hoursPerWeek > 0 ? x.hoursPerWeek : share + (extra-- > 0 ? 1 : 0);
    this.autoOpen.set(true);
    if (!this.plan()) this.loadPlan();
  }
  runAuto(): void {
    const all = this.autoScope === 'all' && this.sectionsOfClass().length > 1;
    const periodsPerSubject: Record<string, number> = {};
    for (const [k, v] of Object.entries(this.autoCounts)) periodsPerSubject[k] = Math.max(0, Math.floor(Number(v) || 0));
    const body = {
      classId: this.selectedClass, academicYearId: this.selectedAcademicYear,
      sections: all ? this.sectionsOfClass() : [this.selectedSection],
      workingDays: this.days.map(d => d.value),
      timeSlots: this.timeSlots.map(t => ({ periodNumber: t.periodNumber, startTime: t.startTime, endTime: t.endTime, isBreak: !!t.isBreak, breakName: t.breakName || undefined })),
      periodsPerSubject, keepExisting: this.autoKeep && this.schedule.length > 0, save: all,
      classTeacherFirstDays: this.ctDays,
    };
    this.autoBusy.set(true);
    this.api.post<any>('/timetable/auto', body).subscribe({
      next: (r) => {
        this.autoBusy.set(false);
        const res = (r?.data ?? r)?.results || [];
        if (all) {
          this.autoResults.set(res);
          this.toast.success(`${res.filter((x: any) => x.saved).length} timetables saved`);
          this.loadTimetable();
          return;
        }
        const mine = res[0];
        if (!mine) return;
        // show it on the grid; nothing is stored until "Save timetable"
        this.schedule = (mine.schedule || []).map((p: any) => ({ ...p, subject: String(p.subject), teacher: p.teacher ? String(p.teacher) : undefined }));
        this.dirty.set(true);
        this.autoOpen.set(false);
        this.autoNotes.set(mine.warnings || []);
        this.toast.success(`${mine.placed} periods placed`, 'Check the week, then press "Save timetable".');
      },
      error: (e) => { this.autoBusy.set(false); if (e?.shownByApp) return; const m = e?.error?.message; this.toast.error('Could not fill the timetable', Array.isArray(m) ? m[0] : m || 'Please try again.'); },
    });
  }
  readonly autoNotes = signal<string[]>([]);
  names(list: { name: string }[]): string { return list.map(t => t.name).join(', '); }

  readonly allDays = [
    { value: 'monday', label: 'Mon' }, { value: 'tuesday', label: 'Tue' }, { value: 'wednesday', label: 'Wed' },
    { value: 'thursday', label: 'Thu' }, { value: 'friday', label: 'Fri' }, { value: 'saturday', label: 'Sat' }, { value: 'sunday', label: 'Sun' },
  ];
  setDays(values: string[]): void {
    const keep = this.allDays.filter(d => values.includes(d.value));
    if (keep.length) this.days = keep;
  }
  isDayOn(v: string): boolean { return this.days.some(d => d.value === v); }
  toggleDay(v: string): void {
    const next = this.isDayOn(v) ? this.days.filter(d => d.value !== v).map(d => d.value) : [...this.days.map(d => d.value), v];
    if (!next.length) return; // at least one school day
    this.setDays(next);
  }
  private copySchoolDay(done: () => void): void {
    const params: any = { limit: 1 };
    if (this.selectedAcademicYear) params.academicYearId = this.selectedAcademicYear;
    this.api.get<any>('/timetable', params).subscribe({
      next: (r) => {
        const t = (r?.data?.data || r?.data || [])[0];
        if (t?.timeSlots?.length) this.timeSlots = JSON.parse(JSON.stringify(t.timeSlots));
        if (t?.workingDays?.length) this.setDays(t.workingDays);
        done();
      },
      error: () => done(),
    });
  }

  getEntry(day: string, periodNumber: number): Period | undefined {
    return this.schedule.find(s => s.day === day && s.periodNumber === periodNumber);
  }

  getSubjectName(subjectId: any): string {
    if (!subjectId) return '';
    if (typeof subjectId === 'object') return subjectId.name || subjectId.code || '';
    const sub = this.subjects().find(s => s._id === subjectId);
    return sub?.name || sub?.code || '';
  }

  getTeacherName(teacherId: any): string {
    if (!teacherId) return '';
    if (typeof teacherId === 'object') return `${teacherId.firstName || ''} ${teacherId.lastName || ''}`.trim();
    const t = this.teachers().find(tc => tc._id === teacherId);
    return t ? `${t.firstName || ''} ${t.lastName || ''}`.trim() : '';
  }

  canEditTimetable(): boolean {
    return this.auth.hasPermission(this.existingTimetableId ? 'timetable:update' : 'timetable:create');
  }

  editCell(day: string, slot: TimeSlot): void {
    this.editingDay = day;
    this.editingSlot = slot;
    
    const existing = this.getEntry(day, slot.periodNumber);
    if (existing) {
      this.editForm = {
        subject: (existing.subject as any)?._id || existing.subject || '',
        teacher: (existing.teacher as any)?._id || existing.teacher || '',
        room: existing.room || ''
      };
    } else {
      this.editForm = { subject: '', teacher: '', room: '' };
    }
    this.autoPicked = false;
    this.showRoom = false;
    this.showEditModal.set(true);
  }

  /** pick the teacher who teaches this subject here; with several, the one with the fewest periods this week */
  onSubjectChange(): void {
    const assigned = this.assignedFor(this.editForm.subject);
    const ids = assigned.map(t => t._id);
    if (!assigned.length) { if (this.editForm.teacher && !this.canTeachFor(this.editForm.subject).some(t => t._id === this.editForm.teacher)) this.editForm.teacher = ''; this.autoPicked = false; return; }
    if (this.editForm.teacher && ids.includes(this.editForm.teacher)) return;
    const count = (id: string) => this.schedule.filter(p => ((p.teacher as any)?._id || p.teacher) === id).length;
    this.editForm.teacher = [...assigned].sort((a, b) => count(a._id) - count(b._id))[0]._id;
    this.autoPicked = true;
  }

  // ---- who teaches what in this class and section (from teacher assignments)
  readonly plan = signal<{ classTeacher?: { _id: string; name: string } | null; subjects: { _id: string; name: string; hoursPerWeek: number; teachers: { _id: string; name: string }[]; canTeach: { _id: string; name: string }[] }[] } | null>(null);
  autoPicked = false;
  showRoom = false;
  loadPlan(): void {
    if (!this.selectedClass) { this.plan.set(null); return; }
    const params: any = { classId: this.selectedClass };
    if (this.selectedSection) params.section = this.selectedSection;
    if (this.selectedAcademicYear) params.academicYearId = this.selectedAcademicYear;
    this.api.get<any>('/timetable/plan', params).subscribe({ next: (r) => this.plan.set(r?.data ?? r), error: () => this.plan.set(null) });
  }
  private planFor(subjectId: string) { return this.plan()?.subjects.find(x => x._id === subjectId); }
  assignedFor(subjectId: string) { return subjectId ? this.planFor(subjectId)?.teachers || [] : []; }
  canTeachFor(subjectId: string) { return subjectId ? this.planFor(subjectId)?.canTeach || [] : []; }
  otherTeachers(subjectId: string) {
    const skip = new Set([...this.assignedFor(subjectId), ...this.canTeachFor(subjectId)].map(t => t._id));
    return this.teachers().filter(t => !skip.has(t._id));
  }
  subjectLabel(id: string): string { return this.planFor(id)?.name || this.getSubjectName(id) || 'this subject'; }
  sectionLabel(): string { const c = this.classes().find((x: any) => x._id === this.selectedClass); return `${c?.name || 'this class'}${this.selectedSection ? ' ' + this.selectedSection : ''}`; }
  teacherNote(): string {
    const sid = this.editForm.subject; if (!sid) return '';
    const a = this.assignedFor(sid);
    if (!a.length) return this.plan() ? `Nobody is assigned to teach ${this.subjectLabel(sid)} in ${this.sectionLabel()} yet. Assign one under Classes, or pick any teacher.` : '';
    if (this.autoPicked && a.length === 1) return `Filled in: ${a[0].name} teaches ${this.subjectLabel(sid)} here.`;
    if (a.length > 1) return `${a.length} teachers teach ${this.subjectLabel(sid)} here. Picked the one with fewer periods; change it if needed.`;
    return '';
  }

  saveEntry(): void {
    if (!this.editForm.subject || !this.editingSlot) return;

    const newEntry: Period = {
      day: this.editingDay,
      periodNumber: this.editingSlot.periodNumber,
      periodType: 'lecture',
      subject: this.editForm.subject,
      teacher: this.editForm.teacher || undefined,
      startTime: this.editingSlot.startTime,
      endTime: this.editingSlot.endTime,
      duration: 45,
      room: this.editForm.room || undefined
    };

    const existingIdx = this.schedule.findIndex(s => s.day === this.editingDay && s.periodNumber === this.editingSlot?.periodNumber);
    if (existingIdx >= 0) {
      this.schedule[existingIdx] = newEntry;
    } else {
      this.schedule.push(newEntry);
    }

    this.showEditModal.set(false);
    this.saveTimetable('Period saved');
  }

  removeFromModal(): void {
    if (!this.editingSlot) return;
    this.schedule = this.schedule.filter(s => !(s.day === this.editingDay && s.periodNumber === this.editingSlot?.periodNumber));
    this.showEditModal.set(false);
    this.saveTimetable('Period removed');
  }

  clearEntry(day: string, periodNumber: number, event: Event): void {
    event.stopPropagation();
    this.schedule = this.schedule.filter(s => !(s.day === day && s.periodNumber === periodNumber));
    this.saveTimetable('Period removed');
  }

  /** true while the grid holds changes that are not stored yet */
  readonly dirty = signal(false);
  private savedSnapshot: { schedule: Period[]; slots: TimeSlot[] } = { schedule: [], slots: [] };
  private snapshot(): void { this.savedSnapshot = { schedule: JSON.parse(JSON.stringify(this.schedule)), slots: JSON.parse(JSON.stringify(this.timeSlots)) }; this.dirty.set(false); }
  private okMessage = 'Timetable saved';
  discardChanges(): void {
    this.schedule = JSON.parse(JSON.stringify(this.savedSnapshot.schedule));
    this.timeSlots = JSON.parse(JSON.stringify(this.savedSnapshot.slots));
    this.autoNotes.set([]);
    this.dirty.set(false);
  }

  /** subjects linked to the chosen class come first in the period box */
  private inClass(sub: any): boolean {
    const ids = (sub?.classes || []).map((c: any) => String(c?._id || c));
    return ids.includes(String(this.selectedClass));
  }
  classSubjects(): any[] { return this.subjects().filter((x: any) => this.inClass(x)); }
  otherSubjects(): any[] { return this.subjects().filter((x: any) => !this.inClass(x)); }

  saveTimetable(okMessage = 'Timetable saved'): void {
    this.okMessage = okMessage;
    this.dirty.set(true);
    if (!this.selectedClass || !this.selectedSection || !this.selectedAcademicYear) {
      this.toast.error('Please select academic year, class and section');
      return;
    }

    // Calculate timings from timeSlots
    const nonBreakSlots = this.timeSlots.filter(s => !s.isBreak);
    const breakSlots = this.timeSlots.filter(s => s.isBreak);
    const schoolStartTime = this.timeSlots[0]?.startTime || '08:00';
    const schoolEndTime = this.timeSlots[this.timeSlots.length - 1]?.endTime || '15:00';
    const periodDuration = this.calcDuration(nonBreakSlots[0]?.startTime, nonBreakSlots[0]?.endTime) || 45;
    const breakDuration = breakSlots.length > 0 ? this.calcDuration(breakSlots[0]?.startTime, breakSlots[0]?.endTime) || 15 : 15;
    const lunchBreak = breakSlots.find(b => b.breakName?.toLowerCase().includes('lunch'));
    const lunchDuration = lunchBreak ? this.calcDuration(lunchBreak.startTime, lunchBreak.endTime) || 45 : 45;
    
    const payload: TimetableSavePayload = {
      academicYear: this.selectedAcademicYear,
      class: this.selectedClass,
      section: this.selectedSection,
      effectiveFrom: new Date().toISOString(),
      workingDays: this.days.map(d => d.value),
      timeSlots: this.timeSlots.map(t => ({ periodNumber: t.periodNumber, startTime: t.startTime, endTime: t.endTime, isBreak: !!t.isBreak, breakName: t.breakName || undefined })),
      timings: {
        schoolStartTime,
        schoolEndTime,
        periodDuration,
        breakDuration,
        lunchDuration
      },
      breaks: breakSlots.map(b => ({
        name: b.breakName || 'Break',
        startTime: b.startTime,
        endTime: b.endTime,
        duration: this.calcDuration(b.startTime, b.endTime) || 15,
        days: this.days.map(d => d.value)
      })),
      // each period takes its times from the school day rows, so edits in "Time Settings" reach every period
      schedule: this.schedule.map(s => {
        const slot = this.timeSlots.find(t => !t.isBreak && t.periodNumber === s.periodNumber);
        const startTime = slot?.startTime || s.startTime;
        const endTime = slot?.endTime || s.endTime;
        return {
        day: s.day,
        periodNumber: s.periodNumber,
        periodType: s.periodType || 'lecture',
        subject: (s.subject as any)?._id || s.subject,
        teacher: (s.teacher as any)?._id || s.teacher,
        startTime,
        endTime,
        duration: this.calcDuration(startTime, endTime) || s.duration || periodDuration,
        room: s.room
      };
      })
    };

    this.persistTimetable(payload, false);
  }

  private persistTimetable(payload: TimetableSavePayload, allowTeacherConflicts: boolean): void {
    this.saving.set(true);
    const requestPayload = { ...payload, allowTeacherConflicts };
    const saveRequest = this.existingTimetableId
      ? this.api.patch(`/timetable/${this.existingTimetableId}`, requestPayload)
      : this.api.post('/timetable', requestPayload);
    saveRequest.subscribe({
      next: (res: any) => {
        this.existingTimetableId = res.data?._id || this.existingTimetableId;
        this.pendingSavePayload = null;
        this.teacherConflicts.set([]);
        this.showConflictModal.set(false);
        this.toast.success(this.okMessage);
        this.saving.set(false);
        this.autoNotes.set([]);
        this.snapshot();
      },
      error: (err) => {
        this.saving.set(false);
        const conflicts = err?.error?.conflicts;
        const responseMessage = Array.isArray(err?.error?.message)
          ? err.error.message.join(', ')
          : err?.error?.message;
        const isTeacherConflict =
          (Array.isArray(conflicts) && conflicts.length > 0) ||
          (typeof responseMessage === 'string' &&
            responseMessage.toLowerCase().includes('teacher schedule conflict'));
        if (err?.status === 409 && !allowTeacherConflicts && isTeacherConflict) {
          this.pendingSavePayload = payload;
          const fallbackConflicts: TeacherScheduleConflict[] = payload.schedule
            .filter(period => !!period.teacher)
            .map(period => ({
              teacher: period.teacher || '',
              day: period.day,
              time: `${period.startTime} - ${period.endTime}`
            }));
          this.teacherConflicts.set(
            Array.isArray(conflicts) && conflicts.length > 0 ? conflicts : fallbackConflicts
          );
          this.showConflictModal.set(true);
          return;
        }

        const msg = responseMessage;
        this.toast.error(Array.isArray(msg) ? msg.join(', ') : (typeof msg === 'string' ? msg : 'Failed to save'));
      }
    });
  }

  confirmConflictOverride(): void {
    if (!this.pendingSavePayload) return;
    this.showConflictModal.set(false);
    this.persistTimetable(this.pendingSavePayload, true);
  }

  cancelConflictOverride(): void {
    this.showConflictModal.set(false);
    this.pendingSavePayload = null;
    this.teacherConflicts.set([]);
    // put the grid back to what is stored, so the screen never shows a period that was not saved
    this.schedule = JSON.parse(JSON.stringify(this.savedSnapshot.schedule));
    this.timeSlots = JSON.parse(JSON.stringify(this.savedSnapshot.slots));
    this.dirty.set(false);
    this.toast.info('Not saved', 'That change was taken back. Pick another teacher or time.');
  }

  // Time Settings Methods
  addSlot(): void {
    const lastSlot = this.timeSlots[this.timeSlots.length - 1];
    const nextPeriod = this.timeSlots.filter(s => !s.isBreak).length + 1;
    this.timeSlots.push({
      periodNumber: nextPeriod,
      startTime: lastSlot?.endTime || '15:00',
      endTime: '15:45',
      isBreak: false
    });
  }

  removeSlot(index: number): void {
    this.timeSlots.splice(index, 1);
    this.renumberPeriods();
  }

  toggleBreak(index: number): void {
    const slot = this.timeSlots[index];
    slot.isBreak = !slot.isBreak;
    if (slot.isBreak) {
      slot.breakName = 'Break';
      slot.periodNumber = 0;
    }
    this.renumberPeriods();
  }

  renumberPeriods(): void {
    let periodNum = 1;
    this.timeSlots.forEach(slot => {
      if (!slot.isBreak) {
        slot.periodNumber = periodNum++;
      }
    });
  }

  getClassLabel(): string {
    const c: any = (this as any).classes?.().find((x: any) => x._id === this.selectedClass);
    return c ? `${c.name}${this.selectedSection ? ' · Section ' + this.selectedSection : ''}` : 'this class';
  }

  readonly slotError = signal('');
  badSlot = -1;

  /** closing without saving puts the times back as they were */
  closeTimeSettings(): void {
    this.timeSlots = JSON.parse(JSON.stringify(this.savedSnapshot.slots.length ? this.savedSnapshot.slots : this.timeSlots));
    this.slotError.set(''); this.badSlot = -1;
    this.showTimeSettings.set(false);
  }

  private findSlotProblem(): string {
    const m = (t: string) => { const [h, mm] = String(t || '').split(':').map(Number); return h * 60 + mm; };
    const name = (sl: TimeSlot) => sl.isBreak ? (sl.breakName || 'Break') : `Period ${sl.periodNumber}`;
    for (let i = 0; i < this.timeSlots.length; i++) {
      const sl = this.timeSlots[i];
      this.badSlot = i;
      if (!sl.startTime || !sl.endTime) return `${name(sl)}: fill in both times.`;
      if (m(sl.endTime) <= m(sl.startTime)) return `${name(sl)} ends (${sl.endTime}) before it starts (${sl.startTime}).`;
      const next = this.timeSlots[i + 1];
      if (next && next.startTime && m(next.startTime) < m(sl.endTime)) return `${name(sl)} ends at ${sl.endTime} but ${name(next)} starts at ${next.startTime}. They overlap.`;
    }
    this.badSlot = -1;
    return '';
  }

  applyTimeSettings(): void {
    const problem = this.findSlotProblem();
    this.slotError.set(problem);
    if (problem) return;
    this.renumberPeriods();
    this.showTimeSettings.set(false);
    this.saveTimetable('School day times saved');
  }

  calcDuration(start: string, end: string): number {
    if (!start || !end) return 0;
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    return (eh * 60 + em) - (sh * 60 + sm);
  }

  trackSlot(index: number, slot: TimeSlot): string {
    return `${index}-${slot.periodNumber}-${slot.isBreak ? 'break' : 'period'}`;
  }
}
