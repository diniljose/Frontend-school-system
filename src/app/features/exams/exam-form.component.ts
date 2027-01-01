import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { ClassModel, Subject } from '../../core/models';

import { IconComponent } from '../../shared/components/icon.component';
interface ExamScheduleItem {
  _id?: string;
  class: string;
  section?: string;
  subject: string;
  date: string;
  startTime: string;
  endTime: string;
  maxMarks: number;
  passingMarks: number;
  room?: string;
  instructions?: string;
}

@Component({
  selector: 'app-exam-form',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterLink, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ownOnly() ? (isEdit() ? 'Edit class test' : 'Set a class test') : (isEdit() ? 'Edit Exam' : 'Create Exam') }}</h1>
        <p>{{ ownOnly() ? 'For the classes and subjects you teach. Term and final exams are set by the school office.' : (isEdit() ? 'Update examination details and schedule' : 'Schedule a new examination') }}</p>
      </div>
      <a routerLink="/exams" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
    </div>

    @if (lockedReason()) {
      <div class="card notice"><app-icon name="info" [size]="18" /> {{ lockedReason() }}</div>
    }
    <form (ngSubmit)="onSubmit()" class="exam-form">
      <!-- Basic Info Card -->
      <div class="card section-card">
        <h3><app-icon name="attendance" [size]="18" class="h-ico" /> Basic Information</h3>
        <div class="grid grid-2">
          <div class="form-group">
            <label>Academic Year *</label>
            <select class="form-select" [(ngModel)]="exam.academicYear" name="academicYear" required>
              <option value="">Select Academic Year</option>
              @for (ay of academicYears(); track ay._id) {
                <option [value]="ay._id">{{ ay.name }}{{ ay.isCurrent ? ' (Current)' : '' }}</option>
              }
            </select>
          </div>
          <div class="form-group">
            <label>Exam Type *</label>
            <select class="form-select" [(ngModel)]="exam.examType" name="examType" required>
              <option value="">Select Type</option>
              @for (t of examTypes(); track t.value) { <option [value]="t.value">{{ t.label }}</option> }
            </select>
          </div>
        </div>

        <div class="grid grid-2">
          <div class="form-group">
            <label>Exam Name *</label>
            <input type="text" class="form-input" [(ngModel)]="exam.name" name="name" required placeholder="e.g. First Term Exam" />
          </div>
          <div class="form-group">
            <label>Start Date *</label>
            <input type="date" class="form-input" [(ngModel)]="exam.startDate" name="startDate" required />
          </div>
        </div>

        <div class="grid grid-2">
          <div class="form-group">
            <label>End Date *</label>
            <input type="date" class="form-input" [(ngModel)]="exam.endDate" name="endDate" required />
          </div>
          <div class="form-group">
            <label>Description</label>
            <textarea class="form-input" [(ngModel)]="exam.description" name="description" rows="2" placeholder="Optional exam description"></textarea>
          </div>
        </div>

      </div>

      @if (ownOnly()) {
      <div class="card section-card">
        <h3><app-icon name="school" [size]="18" class="h-ico" /> Your classes</h3>
        <p class="section-desc">Pick the class sections this test is for. Only the classes and subjects you teach are shown.</p>
        @if (placesLoading()) {
          <div class="empty-schedule">Loading your classes…</div>
        } @else if (!places().length) {
          <div class="empty-schedule">No classes or subjects are assigned to you this year. Ask the school office to add your teaching subjects.</div>
        } @else {
          <div class="section-chips wrap">
            @for (p of places(); track placeKey(p)) {
              <button type="button" class="chip" [class.selected]="isPlaceSelected(p)" (click)="togglePlace(p)" [attr.aria-pressed]="isPlaceSelected(p)">
                {{ placeLabel(p) }}@if (p.classTeacher) { <small> · your class</small> }
              </button>
            }
          </div>
        }
      </div>
      } @else {
      <!-- Class & Section Assignment -->
      <div class="card section-card">
        <h3><app-icon name="school" [size]="18" class="h-ico" /> Classes & Sections</h3>
        <p class="section-desc">Select which classes and sections this exam applies to. Leave sections empty to include all sections.</p>
        
        <div class="class-selection">
          @for (cls of classes(); track cls._id) {
            <label class="class-checkbox">
              <input type="checkbox" [checked]="isClassSelected(cls._id)" (change)="toggleClass(cls._id)" />
              <span class="checkbox-label">{{ cls.name }}</span>
            </label>
          }
        </div>

        @if (selectedClasses().length) {
          <div class="sections-selection">
            <label>Sections (optional - leave empty for all sections)</label>
            <div class="section-chips">
              @for (sec of sectionChoices(); track sec) {
                <button type="button" class="chip" [class.selected]="isSectionSelected(sec)" (click)="toggleSection(sec)">
                  {{ sec }}
                </button>
              }
            </div>
          </div>
        }
      </div>

      }

      <!-- Exam Schedule / Timetable -->
      <div class="card section-card">
        <div class="section-header">
          <h3><app-icon name="calendar" [size]="18" class="h-ico" /> Exam Schedule</h3>
          <div class="sched-actions">
            @if (!ownOnly()) {
              <button type="button" class="btn btn-secondary btn-sm" (click)="addAllSubjects()" [disabled]="!selectedClasses().length" title="One paper for every subject of the chosen classes, a day apart">
                <app-icon name="sparkles" [size]="16" /> Add all subjects
              </button>
            }
            <button type="button" class="btn btn-secondary btn-sm" (click)="addScheduleItem()" [disabled]="ownOnly() ? !selectedPlaces().length : !selectedClasses().length">
              <app-icon name="plus" [size]="16" [stroke]="2.25" /> Add Subject
            </button>
          </div>
        </div>
        @if (ownOnly()) {
          <p class="section-desc">Add one paper for each class section and subject in this test.</p>
        } @else if (selectedClasses().length === 1) {
          <p class="section-desc">Define the exam timetable for <strong>{{ selectedClassObjects()[0]?.name }}</strong>{{ selectedSections().length === 1 ? ' Section ' + selectedSections()[0] : '' }}.</p>
        } @else {
          <p class="section-desc">Define the exam timetable with subjects, dates, and times for each class/section.</p>
        }

        @if (ownOnly()) {
          @if (!selectedPlaces().length) {
            <div class="empty-schedule">Pick at least one of your classes first.</div>
          } @else if (!schedule().length) {
            <div class="empty-schedule">No papers yet. Click "Add Subject" to add one.</div>
          } @else {
            <div class="own-rows">
              @for (item of schedule(); track $index; let i = $index) {
                <div class="own-row">
                  <label>Class
                    <select class="form-select" [ngModel]="item.class + '|' + (item.section || '')" (ngModelChange)="setItemPlace(i, $event)" [name]="'ownPlace'+i" required>
                      @for (p of selectedPlaceObjects(); track placeKey(p)) { <option [value]="placeKey(p)">{{ placeLabel(p) }}</option> }
                    </select>
                  </label>
                  <label>Subject
                    <select class="form-select" [(ngModel)]="item.subject" [name]="'ownSubj'+i" (ngModelChange)="onScheduleSubjectChange(i)" required>
                      <option value="">Subject</option>
                      @for (s of placeSubjects(item); track s._id) { <option [value]="s._id">{{ s.name }}</option> }
                    </select>
                  </label>
                  <label>Date <input type="date" class="form-input" [(ngModel)]="item.date" [name]="'ownDate'+i" [min]="exam.startDate" [max]="exam.endDate" required /></label>
                  <label>Time
                    <span class="time-inputs">
                      <input type="time" class="form-input" [(ngModel)]="item.startTime" [name]="'ownStart'+i" required />
                      <span>-</span>
                      <input type="time" class="form-input" [(ngModel)]="item.endTime" [name]="'ownEnd'+i" required />
                    </span>
                  </label>
                  <label>Max marks <input type="number" class="form-input" [(ngModel)]="item.maxMarks" [name]="'ownMax'+i" min="1" /></label>
                  <label>Pass marks <input type="number" class="form-input" [(ngModel)]="item.passingMarks" [name]="'ownPass'+i" min="0" /></label>
                  <label>Room <input type="text" class="form-input" [(ngModel)]="item.room" [name]="'ownRoom'+i" placeholder="Optional" /></label>
                  <button type="button" class="btn btn-ghost btn-sm text-danger rm" (click)="removeScheduleItem(i)" [attr.aria-label]="'Remove paper ' + (i + 1)"><app-icon name="trash" [size]="16" /></button>
                </div>
              }
            </div>
          }
        } @else if (!selectedClasses().length) {
          <div class="empty-schedule">Select at least one class to add exam schedule</div>
        } @else if (!schedule().length) {
          <div class="empty-schedule">No subjects scheduled yet. Click "Add Subject" to create the exam timetable.</div>
        } @else {
          <div class="schedule-table">
            <div class="schedule-header">
              <span>Date</span>
              <span>Time</span>
              <span>Subject</span>
              @if (selectedClasses().length > 1) { <span>Class</span> }
              @if (selectedSections().length !== 1) { <span>Section</span> }
              <span>Marks</span>
              <span>Room</span>
              <span></span>
            </div>
            @for (item of schedule(); track $index; let i = $index) {
              <div class="schedule-row" [class.simplified]="selectedClasses().length === 1 && selectedSections().length === 1">
                <input type="date" class="form-input" [(ngModel)]="item.date" [name]="'schedDate'+i" (ngModelChange)="fitEndDate()" required />
                <div class="time-inputs">
                  <input type="time" class="form-input" [(ngModel)]="item.startTime" [name]="'schedStart'+i" required />
                  <span>-</span>
                  <input type="time" class="form-input" [(ngModel)]="item.endTime" [name]="'schedEnd'+i" required />
                </div>
                <select class="form-select" [(ngModel)]="item.subject" [name]="'schedSubj'+i" (ngModelChange)="onScheduleSubjectChange(i)" required>
                  <option value="">Subject</option>
                  @if (subjectsOf(item.class).length) {
                    <optgroup label="Taught in this class">
                      @for (s of subjectsOf(item.class); track s._id) { <option [value]="s._id">{{ s.name }}</option> }
                    </optgroup>
                    <optgroup label="Other subjects">
                      @for (s of otherSubjectsOf(item.class); track s._id) { <option [value]="s._id">{{ s.name }}</option> }
                    </optgroup>
                  } @else {
                    @for (s of subjects(); track s._id) { <option [value]="s._id">{{ s.name }}</option> }
                  }
                </select>
                @if (selectedClasses().length > 1) {
                  <select class="form-select" [(ngModel)]="item.class" [name]="'schedClass'+i" (ngModelChange)="onScheduleClassChange(i)" required>
                    <option value="">Class</option>
                    @for (c of selectedClassObjects(); track c._id) {
                      <option [value]="c._id">{{ c.name }}</option>
                    }
                  </select>
                }
                @if (selectedSections().length !== 1) {
                  <select class="form-select" [(ngModel)]="item.section" [name]="'schedSec'+i">
                    <option value="">All</option>
                    @for (sec of selectedSections().length ? selectedSections() : sectionChoices(); track sec) {
                      <option [value]="sec">{{ sec }}</option>
                    }
                  </select>
                }
                <div class="marks-inputs">
                  <label class="mini">Out of<input type="number" class="form-input" [(ngModel)]="item.maxMarks" [name]="'schedMax'+i" min="1" (ngModelChange)="syncPass(item)" /></label>
                  <label class="mini">Pass<input type="number" class="form-input" [(ngModel)]="item.passingMarks" [name]="'schedPass'+i" min="0" [max]="item.maxMarks" /></label>
                </div>
                <input type="text" class="form-input" [(ngModel)]="item.room" [name]="'schedRoom'+i" placeholder="Room" />
                <button type="button" class="btn btn-ghost btn-sm text-danger" (click)="removeScheduleItem(i)" aria-label="Remove paper"><app-icon name="trash" [size]="16" /></button>
              </div>
            }
          </div>
        }
      </div>

      <!-- Study Leave Days -->
      <div class="card section-card">
        <h3><app-icon name="book" [size]="18" class="h-ico" /> Study Leave Days</h3>
        <p class="section-desc">Optionally specify dates within the exam period that are study/preparation days (no exams scheduled).</p>
        <div class="study-days">
          @for (day of studyLeaveDays(); track $index; let i = $index) {
            <div class="study-day-row">
              <input type="date" class="form-input" [(ngModel)]="studyLeaveDays()[i]" [name]="'studyDay'+i" />
              <button type="button" class="btn btn-ghost btn-sm text-danger" (click)="removeStudyDay(i)" aria-label="Remove day"><app-icon name="trash" [size]="16" /></button>
            </div>
          }
          <button type="button" class="btn btn-ghost btn-sm" (click)="addStudyDay()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add Study Day</button>
        </div>
      </div>

      <!-- Actions -->
      <div class="form-actions">
        <a routerLink="/exams" class="btn btn-secondary">Cancel</a>
        <button type="submit" class="btn btn-primary" [disabled]="saving() || !!lockedReason()">
          @if (saving()) { <span class="spinner"></span> }
          {{ ownOnly() ? (isEdit() ? 'Save test' : 'Set test') : (isEdit() ? 'Update Exam' : 'Create Exam') }}
        </button>
      </div>
    </form>
  `,
  styles: [`
    .sched-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .exam-form { display: flex; flex-direction: column; gap: var(--space-6); max-width: 1000px; }
    .notice { display: flex; align-items: center; gap: 10px; margin-bottom: var(--space-4); max-width: 1000px; color: var(--text-secondary); }
    .section-chips.wrap { flex-wrap: wrap; } .chip small { opacity: .75; }
    .own-rows { display: flex; flex-direction: column; gap: 12px; }
    .own-row { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) minmax(220px, 1.3fr); gap: 10px 12px; padding: 14px 48px 14px 14px; border-radius: var(--radius-md); background: var(--surface-hover); }
    .own-row label { display: flex; flex-direction: column; gap: 4px; font-size: var(--text-sm); color: var(--text-secondary); font-weight: 600; }
    .own-row .time-inputs { display: flex; align-items: center; gap: 6px; } .own-row .time-inputs input { min-width: 0; flex: 1; }
    .own-row .rm { position: absolute; top: 10px; right: 8px; }
    @media (max-width: 760px) { .own-row { grid-template-columns: 1fr 1fr; } }
    .section-card h3 { margin: 0 0 var(--space-4); font-size: var(--text-lg); }
    .section-desc { font-size: var(--text-sm); color: var(--text-secondary); margin: -8px 0 16px; }
    .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-4); }
    .section-header h3 { margin: 0; }
    
    .class-selection { display: flex; flex-wrap: wrap; gap: var(--space-3); }
    .class-checkbox { 
      display: flex; 
      align-items: center; 
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      background: var(--surface-hover);
      border-radius: var(--radius-md);
      cursor: pointer;
      transition: all 0.2s;
    }
    .class-checkbox:hover { background: var(--primary); color: white; }
    .class-checkbox input:checked + .checkbox-label { font-weight: 600; }
    
    .sections-selection { margin-top: var(--space-4); }
    .section-chips { display: flex; gap: var(--space-2); margin-top: var(--space-2); }
    .chip {
      padding: var(--space-2) var(--space-4);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-full);
      background: transparent;
      cursor: pointer;
      transition: all 0.2s;
    }
    .chip:hover { border-color: var(--primary); }
    .chip.selected { background: var(--primary); color: white; border-color: var(--primary); }
    
    .empty-schedule {
      text-align: center;
      padding: var(--space-8);
      color: var(--text-tertiary);
      background: var(--surface-hover);
      border-radius: var(--radius-md);
    }
    
    .schedule-table { display: flex; flex-direction: column; gap: var(--space-2); }
    .schedule-header {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      padding: var(--space-2);
      background: var(--surface-hover);
      border-radius: var(--radius-md);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .schedule-header span { flex: 1; min-width: 60px; }
    .schedule-row {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      align-items: center;
      padding: var(--space-2);
      background: var(--bg-secondary);
      border-radius: var(--radius-md);
      margin-bottom: var(--space-2);
    }
    .schedule-row.simplified { background: var(--surface); border: 1px solid var(--border-color); }
    .schedule-row .form-input, .schedule-row .form-select { 
      padding: var(--space-2); 
      font-size: var(--text-sm);
      flex: 1;
      min-width: 100px;
    }
    .schedule-row input[type="date"] { min-width: 130px; max-width: 150px; }
    .time-inputs { display: flex; align-items: center; gap: 4px; min-width: 230px; }
    .time-inputs .form-input { width: 108px; min-width: 108px; flex: 0 0 auto; }
    .marks-inputs { display: flex; gap: 6px; min-width: 150px; }
    .marks-inputs .mini { display: flex; flex-direction: column; font-size: 11px; color: var(--text-muted); gap: 2px; }
    .marks-inputs .form-input { width: 70px; min-width: 70px; text-align: center; flex: 0 0 auto; }
    .schedule-row input[type="text"][placeholder="Room"] { max-width: 100px; }
    
    .study-days { display: flex; flex-direction: column; gap: var(--space-2); }
    .study-day-row { display: flex; gap: var(--space-2); align-items: center; }
    .study-day-row .form-input { width: 200px; }
    
    .form-actions { 
      display: flex; 
      justify-content: flex-end; 
      gap: var(--space-3); 
      padding-top: var(--space-4); 
      border-top: 1px solid var(--border-color); 
    }
    .text-danger { color: var(--danger) !important; }
    .spinner { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; border-radius: 50%; animation: spin 0.6s linear infinite; display: inline-block; }
    @keyframes spin { to { transform: rotate(360deg); } }

    @media (max-width: 1024px) {
      .schedule-header, .schedule-row { 
        grid-template-columns: 1fr; 
        gap: var(--space-3);
      }
      .schedule-header { display: none; }
      .schedule-row {
        padding: var(--space-3);
        background: var(--surface-hover);
        border-radius: var(--radius-md);
      }
    }
  `]
})
export class ExamFormComponent implements OnInit {
  private auth = inject(AuthService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  isEdit = signal(false);
  saving = signal(false);
  classes = signal<ClassModel[]>([]);
  subjects = signal<Subject[]>([]);
  academicYears = signal<any[]>([]);
  selectedClasses = signal<string[]>([]);
  selectedSections = signal<string[]>([]);
  schedule = signal<ExamScheduleItem[]>([]);
  studyLeaveDays = signal<string[]>([]);

  // ── teacher mode: a class test only for the class sections and subjects this teacher teaches ──
  private static ALL_TYPES = [
    { value: 'unit_test', label: 'Unit Test' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' },
    { value: 'quarterly', label: 'Quarterly' }, { value: 'half_yearly', label: 'Half Yearly' }, { value: 'midterm', label: 'Mid Term' },
    { value: 'final', label: 'Final' }, { value: 'practical', label: 'Practical' }, { value: 'oral', label: 'Oral' }, { value: 'project', label: 'Project' },
  ];
  private static TEACHER_TYPES = ['unit_test', 'weekly', 'monthly', 'practical', 'oral', 'project'];
  ownOnly = signal(false);
  examTypes = computed(() => this.ownOnly()
    ? ExamFormComponent.ALL_TYPES.filter(t => ExamFormComponent.TEACHER_TYPES.includes(t.value))
    : ExamFormComponent.ALL_TYPES.filter(t => t.value !== 'weekly' || this.exam?.examType === 'weekly'));
  places = signal<any[]>([]);
  placesLoading = signal(false);
  selectedPlaces = signal<string[]>([]);
  selectedPlaceObjects = computed(() => this.places().filter(p => this.selectedPlaces().includes(this.placeKey(p))));
  lockedReason = signal('');
  placeKey(p: any) { return `${p.classId}|${p.section || ''}`; }
  placeLabel(p: any) { return `${p.className}${p.section ? ' ' + p.section : ''}`; }
  isPlaceSelected(p: any) { return this.selectedPlaces().includes(this.placeKey(p)); }
  togglePlace(p: any) {
    const k = this.placeKey(p);
    const on = this.selectedPlaces().includes(k);
    this.selectedPlaces.set(on ? this.selectedPlaces().filter(x => x !== k) : [...this.selectedPlaces(), k]);
    if (on) this.schedule.set(this.schedule().filter(i => `${i.class}|${i.section || ''}` !== k));
    this.syncPlaces();
  }
  /** keep classes/sections in step with the chosen places (the server also works them out from the papers) */
  private syncPlaces() {
    const objs = this.selectedPlaceObjects();
    this.selectedClasses.set([...new Set(objs.map(p => p.classId))]);
    this.selectedSections.set([...new Set(objs.map(p => p.section).filter(Boolean))]);
  }
  placeSubjects(item: ExamScheduleItem) {
    const p = this.places().find(x => x.classId === item.class && (x.section || '') === (item.section || ''));
    return p?.subjects || [];
  }
  setItemPlace(i: number, key: string) {
    const [cls, sec] = key.split('|');
    const item = this.schedule()[i]; if (!item) return;
    item.class = cls; item.section = sec || '';
    if (!this.placeSubjects(item).some((s: any) => s._id === item.subject)) item.subject = this.placeSubjects(item).length === 1 ? this.placeSubjects(item)[0]._id : '';
    this.schedule.set([...this.schedule()]);
    if (item.subject) this.applyAssessmentDefaults(i);
  }
  private loadPlaces() {
    this.placesLoading.set(true);
    this.api.get<any>('/exams/my-teaching', this.exam.academicYear ? { academicYear: this.exam.academicYear } : {}).subscribe({
      next: (r) => {
        const d = r?.data ?? r;
        this.places.set(d?.places || []);
        // subject names and marks setup for the papers
        const subs = new Map<string, any>();
        for (const p of d?.places || []) for (const s of p.subjects || []) subs.set(s._id, s);
        if (!this.subjects().length) this.subjects.set([...subs.values()]);
        if (!this.exam.academicYear && d?.academicYear?._id) this.exam.academicYear = d.academicYear._id;
        // places already used by the test being edited
        const used = new Set(this.schedule().map(i => `${i.class}|${i.section || ''}`));
        if (used.size) this.selectedPlaces.set([...used]);
        else if ((d?.places || []).length === 1) this.selectedPlaces.set([this.placeKey(d.places[0])]);
        this.syncPlaces();
        this.placesLoading.set(false);
      },
      error: () => { this.places.set([]); this.placesLoading.set(false); },
    });
  }
  
  exam: any = {
    name: '',
    examType: '',
    academicYear: '',
    startDate: '',
    endDate: '',
    description: '',
  };
  private examId = '';

  selectedClassObjects = signal<any[]>([]);

  ngOnInit(): void {
    const id0 = this.route.snapshot.params['id'];
    const editing = !!id0 && id0 !== 'new';
    this.ownOnly.set(!this.auth.hasPermission(editing ? 'exam:update' : 'exam:create') && this.auth.hasPermission('exam:create_own'));
    if (this.ownOnly() && !editing) this.loadPlaces();
    this.loadClasses();
    this.loadSubjects();
    this.loadAcademicYears();
    
    const id = this.route.snapshot.params['id'];
    if (id && id !== 'new') {
      this.isEdit.set(true);
      this.examId = id;
      this.loadExam();
    }
  }

  loadExam(): void {
    this.api.get(`/exams/${this.examId}`).subscribe({
      next: (res: any) => {
        const data = res.data || res;
        this.exam = {
          name: data.name || '',
          examType: data.examType || '',
          academicYear: data.academicYear?._id || data.academicYear || '',
          startDate: data.startDate ? String(data.startDate).substring(0, 10) : '',
          endDate: data.endDate ? String(data.endDate).substring(0, 10) : '',
          description: data.description || '',
        };
        
        // Load selected classes
        const classIds = (data.classes || []).map((c: any) => c._id || c);
        this.selectedClasses.set(classIds);
        this.updateSelectedClassObjects();
        
        // Load sections
        this.selectedSections.set(data.sections || []);
        
        // Load schedule
        const scheduleItems = (data.schedule || []).map((s: any) => ({
          _id: s._id,
          class: s.class?._id || s.class || '',
          section: s.section || '',
          subject: s.subject?._id || s.subject || '',
          date: s.date ? String(s.date).substring(0, 10) : '',
          startTime: s.startTime || '',
          endTime: s.endTime || '',
          maxMarks: s.maxMarks || 100,
          passingMarks: s.passingMarks || 40,
          room: s.room || '',
        }));
        this.schedule.set(scheduleItems);
        
        // Load study leave days
        const studyDays = (data.studyLeaveDays || []).map((d: any) =>
          d ? String(d).substring(0, 10) : ''
        );
        this.studyLeaveDays.set(studyDays);
        if (this.ownOnly()) {
          const me = (this.auth.user() as any)?._id || (this.auth.user() as any)?.id;
          const mine = data.scope === 'teacher' && !!me && String(data.createdBy?._id || data.createdBy || '') === String(me);
          if (!mine) this.lockedReason.set('Only the school office, or the teacher who set it, can change this exam.');
          this.loadPlaces();
        }
      },
      error: () => this.toast.error('Failed to load exam'),
    });
  }

  loadClasses(): void {
    this.api.get<any>('/classes', { limit: 100 }).subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        this.classes.set(Array.isArray(data) ? data : []);
        this.updateSelectedClassObjects();
      }
    });
  }

  loadSubjects(): void {
    this.api.get<any>('/subjects', { limit: 100 }).subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        this.subjects.set(Array.isArray(data) ? data : []);
      }
    });
  }

  loadAcademicYears(): void {
    this.api.get<any>('/academic-years', { limit: 100 }).subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        const years = Array.isArray(data) ? data : [];
        this.academicYears.set(years);
        
        // Auto-select current academic year for new exams
        if (!this.isEdit() && !this.exam.academicYear) {
          const currentYear = years.find((y: any) => y.isCurrent);
          if (currentYear) {
            this.exam.academicYear = currentYear._id;
          }
        }
      }
    });
  }

  isClassSelected(classId: string): boolean {
    return this.selectedClasses().includes(classId);
  }

  toggleClass(classId: string): void {
    const current = this.selectedClasses();
    if (current.includes(classId)) {
      this.selectedClasses.set(current.filter(id => id !== classId));
    } else {
      this.selectedClasses.set([...current, classId]);
    }
    this.updateSelectedClassObjects();
  }

  updateSelectedClassObjects(): void {
    const selected = this.classes().filter(c => this.selectedClasses().includes(c._id));
    this.selectedClassObjects.set(selected);
  }

  isSectionSelected(section: string): boolean {
    return this.selectedSections().includes(section);
  }

  toggleSection(section: string): void {
    const current = this.selectedSections();
    if (current.includes(section)) {
      this.selectedSections.set(current.filter(s => s !== section));
    } else {
      this.selectedSections.set([...current, section]);
    }
  }

  addScheduleItem(): void {
    const defaultClass = this.selectedClasses()[0] || '';
    const defaultSection = this.selectedSections().length === 1 ? this.selectedSections()[0] : '';
    // the next paper starts like the last one: same class, times and marks, one school day later
    const last = this.schedule()[this.schedule().length - 1];
    const newItem: ExamScheduleItem = {
      class: last?.class || defaultClass,
      section: last ? last.section : defaultSection,
      subject: '',
      date: last?.date ? this.nextExamDay(last.date) : (this.exam.startDate || ''),
      startTime: last?.startTime || '09:00',
      endTime: last?.endTime || '11:00',
      maxMarks: last?.maxMarks ?? 100,
      passingMarks: last?.passingMarks ?? 40,
      room: '',
    };
    if (this.ownOnly()) {
      const p = this.selectedPlaceObjects()[0];
      if (p) {
        newItem.class = p.classId; newItem.section = p.section || '';
        if (p.subjects?.length === 1) newItem.subject = p.subjects[0]._id;
        newItem.startTime = '09:00'; newItem.endTime = '10:00';
      }
    }
    this.schedule.set([...this.schedule(), newItem]);
    if (newItem.subject) this.applyAssessmentDefaults(this.schedule().length - 1);
    this.fitEndDate();
  }

  /** the exam ends on its last paper unless a later end date was chosen */
  fitEndDate(): void {
    const last = this.schedule().map(r => (r.date || '').slice(0, 10)).filter(Boolean).sort().pop();
    if (last && (!this.exam.endDate || String(this.exam.endDate).slice(0, 10) < last)) this.exam.endDate = last;
  }

  /** 40% of the total when a subject has no pass mark of its own */
  defaultPass(max: number): number { return Math.round((Number(max) || 100) * 0.4); }
  /** keep the pass mark sensible when "out of" changes */
  syncPass(item: ExamScheduleItem): void {
    if (!item.passingMarks || item.passingMarks > item.maxMarks) item.passingMarks = this.defaultPass(item.maxMarks);
  }
  /** sections of the chosen classes (A–D when none are set up) */
  sectionChoices(): string[] {
    const names = new Set<string>();
    for (const c of this.selectedClassObjects() as any[]) for (const x of c.sections || []) names.add(typeof x === 'string' ? x : x.name);
    return names.size ? [...names].sort() : ['A', 'B', 'C', 'D'];
  }
  private subjectInClass(s: any, classId: string): boolean { return (s.classes || []).some((c: any) => String(c?._id || c) === classId); }
  subjectsOf(classId: string): any[] { return classId ? this.subjects().filter(s => this.subjectInClass(s, classId)) : []; }
  otherSubjectsOf(classId: string): any[] { return this.subjects().filter(s => !this.subjectInClass(s, classId)); }

  /** the next day that is not a Sunday (and not after the exam's last day when one is set) */
  nextExamDay(d: string): string {
    const x = new Date(d.slice(0, 10) + 'T00:00:00Z');
    if (Number.isNaN(x.getTime())) return d;
    do { x.setUTCDate(x.getUTCDate() + 1); } while (x.getUTCDay() === 0);
    return x.toISOString().slice(0, 10);
  }

  /** one paper for every subject of each chosen class that is not listed yet, a school day apart */
  addAllSubjects(): void {
    const rows = [...this.schedule()];
    const have = new Set(rows.map(r => `${r.class}|${r.section}|${r.subject}`));
    const section = this.selectedSections().length === 1 ? this.selectedSections()[0] : '';
    let date = rows.length ? rows[rows.length - 1].date : (this.exam.startDate || '');
    const last = rows[rows.length - 1];
    let added = 0;
    for (const classId of this.selectedClasses()) {
      const subs = this.subjects().filter((s: any) => (s.classes || []).some((c: any) => String(c?._id || c) === classId));
      for (const sub of subs) {
        if (have.has(`${classId}|${section}|${sub._id}`)) continue;
        if (rows.length && date) date = this.nextExamDay(date);
        rows.push({ class: classId, section, subject: sub._id, date: date || '', startTime: last?.startTime || '09:00', endTime: last?.endTime || '11:00', maxMarks: last?.maxMarks ?? 100, passingMarks: last?.passingMarks ?? 40, room: '' });
        have.add(`${classId}|${section}|${sub._id}`);
        added++;
      }
    }
    if (!added) { this.toast.info('Nothing to add', 'Every subject of the chosen classes is already listed, or the classes have no subjects yet.'); return; }
    this.schedule.set(rows);
    for (let i = rows.length - added; i < rows.length; i++) this.applyAssessmentDefaults(i);
    this.fitEndDate();
    this.toast.success(`${added} ${added === 1 ? 'paper' : 'papers'} added`, 'Check the dates and marks, then save.');
  }

  onScheduleSubjectChange(index: number): void {
    this.applyAssessmentDefaults(index);
  }

  onScheduleClassChange(index: number): void {
    this.applyAssessmentDefaults(index);
  }

  private applyAssessmentDefaults(index: number): void {
    const item = this.schedule()[index];
    if (!item?.subject) {
      return;
    }

    const subject = this.subjects().find((entry) => entry._id === item.subject);
    if (!subject) {
      return;
    }

    const classScheme = (subject.classAssessmentSchemes || []).find(
      (scheme) => this.getId(scheme.class) === item.class,
    );
    const scheme = classScheme || subject.assessmentScheme;
    if (scheme?.components?.length) {
      item.maxMarks = scheme.components.reduce(
        (total, component) => total + Number(component.maxMarks || 0),
        0,
      );
      item.passingMarks = Number(scheme.passingMarks || 0) || this.defaultPass(item.maxMarks);
    } else {
      item.maxMarks = Number(subject.maxMarks) > 0 ? Number(subject.maxMarks) : 100;
      item.passingMarks = Number(subject.passingMarks) > 0 ? Number(subject.passingMarks) : this.defaultPass(item.maxMarks);
    }
    this.schedule.set([...this.schedule()]);
  }

  private getId(value: string | ClassModel): string {
    return typeof value === 'string' ? value : value._id;
  }

  removeScheduleItem(index: number): void {
    const current = this.schedule();
    current.splice(index, 1);
    this.schedule.set([...current]);
  }

  addStudyDay(): void {
    this.studyLeaveDays.set([...this.studyLeaveDays(), '']);
  }

  removeStudyDay(index: number): void {
    const current = this.studyLeaveDays();
    current.splice(index, 1);
    this.studyLeaveDays.set([...current]);
  }

  onSubmit(): void {
    if (!this.exam.name || !this.exam.examType || !this.exam.startDate || !this.exam.endDate || !this.exam.academicYear) {
      this.toast.error('Please fill in all required fields including Academic Year');
      return;
    }

    if (this.ownOnly()) {
      const items = this.schedule();
      if (!items.length) { this.toast.error('Add at least one subject paper'); return; }
      if (items.some(i => !i.class || !i.subject || !i.date || !i.startTime || !i.endTime)) { this.toast.error('Fill in the class, subject, date and time of every paper'); return; }
      if (items.some(i => i.date < this.exam.startDate || i.date > this.exam.endDate)) { this.toast.error('Each paper date must be between the start and end dates'); return; }
      if (this.exam.endDate < this.exam.startDate) { this.toast.error('The end date cannot be before the start date'); return; }
    }

    this.saving.set(true);
    
    const payload: any = {
      name: this.exam.name,
      examType: this.exam.examType,
      academicYear: this.exam.academicYear,
      startDate: this.exam.startDate,
      endDate: this.exam.endDate,
      description: this.exam.description || '',
      classes: this.selectedClasses(),
      sections: this.selectedSections(),
      schedule: this.schedule().filter(s => s.class && s.subject && s.date),
      studyLeaveDays: this.studyLeaveDays().filter(d => d),
    };

    const obs = this.isEdit()
      ? this.api.patch(`/exams/${this.examId}`, payload)
      : this.api.post('/exams', payload);
      
    obs.subscribe({
      next: () => {
        this.toast.success(this.isEdit() ? 'Exam updated successfully' : 'Exam created successfully');
        // open the list on the exam's class, so the exam just saved is in view
        const first: any = (this.selectedClasses() as any[])[0];
        const classId = typeof first === 'string' ? first : first?._id || first?.classId;
        this.router.navigate(['/exams'], classId ? { queryParams: { classId } } : {});
      },
      error: (err) => { 
        this.saving.set(false); 
        if (!err?.shownByApp) this.toast.error(err?.error?.message?.join?.(', ') || err?.error?.message || 'Failed to save exam'); 
      }
    });
  }
}
