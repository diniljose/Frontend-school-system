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
type AttendanceMark = 'present' | 'absent' | 'late' | 'half_day' | 'excused';

interface AttendanceRow {
  studentId: string;
  studentName: string;
  section: string;
  rollNumber: string;
  status: AttendanceMark;
  note: string;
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
          <input type="date" class="form-input" [(ngModel)]="selectedDate" (change)="loadAttendance()" [disabled]="savingAll()" />
        </div>
        <div class="form-group">
          <label>Class</label>
          <select class="form-select" [(ngModel)]="selectedClass" (change)="onClassChange()" [disabled]="savingAll()">
            <option value="">Select class</option>
            @for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }} (Grade {{ c.grade }})</option> }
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
        <button *appHasPermission="'attendance:create'" class="btn btn-primary save-button" [disabled]="!selectedClass || loading() || !!loadError() || rosterChanged() || !isDirty() || savingAll() || records().length === 0" (click)="saveAll()">
          @if (savingAll()) { <span class="spinner-sm"></span> }
          Save attendance
        </button>
      </div>
    </div>

    @if (selectedClass) {
      <div class="card" style="margin-top:var(--space-4)">
        <div class="roster-heading">
          <div>
            <h2>Class register</h2>
            <p>Everyone starts as present. Mark only exceptions, or switch to individual status entry.</p>
          </div>
          <button *appHasPermission="'attendance:create'" type="button" class="btn btn-outline" [disabled]="loading() || savingAll() || records().length === 0" (click)="markEveryonePresent()">
            Mark everyone present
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
          <div *appHasPermission="'attendance:create'" class="mode-switch" role="group" aria-label="Attendance marking mode">
            <button type="button" [disabled]="savingAll()" [class.active]="markingMode() === 'absentees'" (click)="markingMode.set('absentees')">Quick: mark absentees</button>
            <button type="button" [disabled]="savingAll()" [class.active]="markingMode() === 'individual'" (click)="markingMode.set('individual')">Individual statuses</button>
          </div>
          <label class="search-box">
            <span class="sr-only">Search students</span>
            <span aria-hidden="true">⌕</span>
            <input type="search" [ngModel]="searchQuery()" (ngModelChange)="searchQuery.set($event); currentPage.set(1)" placeholder="Find by name or roll number" />
          </label>
        </div>

        <div *appHasPermission="'attendance:create'" class="selection-tools">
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
          <div *appHasPermission="'attendance:create'" class="bulk-action-bar" role="region" aria-label="Bulk attendance actions">
            <div class="selection-count"><strong>{{ selectedCount() }}</strong><span>students selected</span></div>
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
            @if (markingMode() === 'absentees') { <span>Tap “Mark absent” only for students not present.</span> }
          </div>
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th *appHasPermission="'attendance:create'" class="select-col">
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
                    <td *appHasPermission="'attendance:create'" class="select-col" data-label="Select">
                      <input type="checkbox" [attr.aria-label]="'Select ' + record.studentName" [ngModel]="selectedStudentIds().has(record.studentId)" [ngModelOptions]="{standalone: true}" (click)="$event.stopPropagation()" (ngModelChange)="setStudentSelected(record.studentId, $event)" />
                    </td>
                    <td class="roll-col" data-label="Roll">{{ record.rollNumber || '—' }}</td>
                    <td data-label="Student Name"><strong>{{ record.studentName }}</strong></td>
                    <td class="section-col" data-label="Section"><span class="section-badge">{{ record.section || selectedSection || '—' }}</span></td>
                    <td data-label="Status">
                      @if (auth.hasPermission('attendance:create')) {
                      @if (markingMode() === 'absentees') {
                        <div class="status-actions">
                          <button type="button" class="status-btn" [disabled]="savingAll()" [class.present]="record.status === 'present'" [class.absent]="record.status === 'absent'" (click)="setStatus(record, record.status === 'absent' ? 'present' : 'absent')">
                            {{ record.status === 'absent' ? 'Absent · mark present' : 'Mark absent' }}
                          </button>
                          <button type="button" class="status-btn late" [disabled]="savingAll()" [class.active]="record.status === 'late'" (click)="setStatus(record, record.status === 'late' ? 'present' : 'late')">
                            {{ record.status === 'late' ? 'Late · undo' : 'Late' }}
                          </button>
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
                        <span class="status-readonly">{{ record.status }}</span>
                      }
                    </td>
                    <td class="note-col" data-label="Note">
                      @if (auth.hasPermission('attendance:create')) {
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
  `,
  styles: [`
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
  auth = inject(AuthService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private loadRequestId = 0;

  loading = signal(false);
  savingAll = signal(false);
  classes = signal<ClassModel[]>([]);
  availableSections = signal<string[]>([]);
  records = signal<AttendanceRow[]>([]);
  loadError = signal('');
  isDirty = signal(false);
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
      },
      error: () => this.toast.error('Could not load classes. Refresh the page and try again.'),
    });
  }

  onClassChange(): void {
    const selectedClassData = this.classes().find(c => c._id === this.selectedClass);
    if (selectedClassData?.sections && Array.isArray(selectedClassData.sections)) {
      this.availableSections.set(selectedClassData.sections.map((s: any) => typeof s === 'string' ? s : s.name));
    } else {
      this.availableSections.set([]);
    }
    this.selectedSection = this.availableSections()[0] || '';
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
    this.searchQuery.set('');
    this.currentPage.set(1);
    this.selectedStudentIds.set(new Set());
    this.bulkUndo.set(null);
    const classId = this.selectedClass;
    const section = this.selectedSection;
    const date = this.selectedDate;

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
    if (!this.auth.hasPermission('attendance:create')) return;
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

  saveAll(): void {
    if (!this.selectedClass || this.records().length === 0) {
      this.toast.error('No attendance data to save');
      return;
    }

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
    }).subscribe({
      next: () => {
        this.toast.success(`Attendance saved for ${this.records().length} students.`);
        this.isDirty.set(false);
        this.bulkUndo.set(null);
        this.savingAll.set(false);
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
