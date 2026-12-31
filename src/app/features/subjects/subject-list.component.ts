import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of, switchMap } from 'rxjs';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { SchoolStructureService } from '../../core/services/school-structure.service';
import { ViewingYearService } from '../../core/services/viewing-year.service';
import { AuthService } from '../../core/services/auth.service';
import { SubjectTeachingEditorComponent, TeacherOption, TeachingRows, rowKey } from './subject-teaching-editor.component';
import { CommonModule, TitleCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { ConfirmService } from '../../core/services/confirm.service';
import {
  AssessmentComponent,
  AssessmentScheme,
  ClassModel,
  Subject,
} from '../../core/models';

// Subject types matching backend enum
const SUBJECT_TYPES = [
  { value: 'core', label: 'Core Subject', description: 'Mandatory core curriculum subjects', icon: 'book' },
  { value: 'elective', label: 'Elective', description: 'Optional subjects students can choose', icon: 'target' },
  { value: 'language', label: 'Language', description: 'Language learning subjects', icon: 'globe' },
  { value: 'practical', label: 'Practical', description: 'Hands-on practical subjects', icon: 'zap' },
  { value: 'theory', label: 'Theory', description: 'Theoretical subjects', icon: 'file' },
  { value: 'lab', label: 'Laboratory', description: 'Lab-based subjects', icon: 'sparkles' },
  { value: 'activity', label: 'Activity', description: 'Extra-curricular activities', icon: 'palette' },
  { value: 'sports', label: 'Sports', description: 'Physical education & sports', icon: 'award' },
];

const ASSESSMENT_CATEGORIES: { value: AssessmentComponent['category']; label: string }[] = [
  { value: 'theory', label: 'Theory' },
  { value: 'assignment', label: 'Assignment' },
  { value: 'lab', label: 'Lab / practical' },
  { value: 'internal', label: 'Internal' },
  { value: 'external', label: 'External' },
  { value: 'other', label: 'Other' },
];

interface ClassSchemeForm {
  classId: string;
  customize: boolean;
  components: AssessmentComponent[];
  passingMarks: number;
}

interface SubjectForm {
  name: string;
  code: string;
  type: string;
  classes: string[];
  assessmentScheme: AssessmentScheme;
  classAssessmentSchemes: ClassSchemeForm[];
}

@Component({
  selector: 'app-subject-list',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, TranslateModule, HasPermissionDirective, SidePanelComponent, SubjectTeachingEditorComponent],
  template: `
    <div class="page-container">
      <!-- Page Header -->
      <div class="page-header">
        <div class="header-content">
          <div class="header-icon"><app-icon name="book" [size]="22" /></div>
          <div>
            <h1>{{ 'nav.subjects' | translate }}</h1>
            <p class="header-subtitle">What each class studies, and who teaches it@if (year()) { · {{ year() }} }</p>
          </div>
        </div>
        <button *appHasPermission="'subject:create'" class="btn btn-primary btn-with-icon" (click)="openForm()">
          <app-icon name="plus" [size]="16" [stroke]="2.25" />
          <span>Add subject</span>
        </button>
      </div>

      <!-- Summary: what needs attention first -->
      <div class="sum">
        <button type="button" class="sum-i" [class.on]="view() === 'all'" (click)="view.set('all')"><b>{{ activeCount() }}</b><small>Subjects taught</small></button>
        <button type="button" class="sum-i" [class.on]="view() === 'gaps'" [class.warn]="gapSections() > 0" (click)="view.set('gaps')"><b>{{ gapSections() }}</b><small>{{ gapSections() === 1 ? 'Class section needs a teacher' : 'Class sections need a teacher' }}</small></button>
        <button type="button" class="sum-i" [class.on]="view() === 'unused'" (click)="view.set('unused')"><b>{{ unusedCount() }}</b><small>Not in any class yet</small></button>
        @if (offCount()) { <button type="button" class="sum-i" [class.on]="view() === 'off'" (click)="view.set('off')"><b>{{ offCount() }}</b><small>Switched off</small></button> }
      </div>
      <div class="tools">
        <label class="search"><app-icon name="search" [size]="16" /><input type="search" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Search subject, code or teacher" aria-label="Search subjects" /></label>
        <select class="form-select" [ngModel]="classFilter()" (ngModelChange)="classFilter.set($event)" aria-label="Filter by class">
          <option value="">All classes</option>
          @for (c of structureClasses(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
        </select>
      </div>

      <!-- Form Modal -->
      @if (showForm()) {
        <div class="modal-overlay" (click)="cancelForm()">
          <div class="modal-content animate-scale-in" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2>{{ editId() ? 'Edit subject' : 'New subject' }}</h2>
              <button type="button" class="btn btn-ghost btn-icon modal-close" (click)="cancelForm()" aria-label="Close"><app-icon name="x" [size]="18" /></button>
            </div>
            <form (ngSubmit)="onSubmit()" class="modal-body">
              <div class="form-grid">
                <div class="form-group">
                  <label class="form-label">
                    <span class="label-icon"><app-icon name="exam" [size]="18" /></span>
                    Subject Name *
                  </label>
                  <input 
                    type="text" 
                    class="form-input" 
                    [(ngModel)]="form.name" 
                    name="name" 
                    placeholder="e.g., Mathematics, English" 
                    required 
                  />
                  <span class="form-hint">Enter the full subject name</span>
                </div>
                <div class="form-group">
                  <label class="form-label">
                    <span class="label-icon"><app-icon name="star" [size]="18" /></span>
                    Subject Code *
                  </label>
                  <input 
                    type="text" 
                    class="form-input" 
                    [(ngModel)]="form.code" 
                    name="code" 
                    placeholder="e.g., MATH, ENG" 
                    required 
                    style="text-transform: uppercase"
                  />
                  <span class="form-hint">Unique identifier for the subject</span>
                </div>
              </div>
              
              <div class="form-group">
                <label class="form-label">
                  <span class="label-icon"><app-icon name="layers" [size]="18" /></span>
                  Subject Type *
                </label>
                <div class="type-selector">
                  @for (type of subjectTypes; track type.value) {
                    <div 
                      class="type-option" 
                      [class.selected]="form.type === type.value"
                      (click)="form.type = type.value"
                    >
                      <span class="type-icon"><app-icon [name]="type.icon" [size]="18" /></span>
                      <div class="type-content">
                        <span class="type-label">{{ type.label }}</span>
                        <span class="type-description">{{ type.description }}</span>
                      </div>
                      <span class="type-check" *ngIf="form.type === type.value"><app-icon name="check" [size]="14" /></span>
                    </div>
                  }
                </div>
              </div>

              <section class="assessment-section">
                <div class="assessment-heading">
                  <div>
                    <h3>Assessment setup</h3>
                    <p class="form-hint">This default applies to every class unless you customize a class below.</p>
                  </div>
                </div>

                <label class="form-label">Classes that teach this subject</label>
                @if (classes().length === 0) {
                  <p class="form-hint">No classes found. You can save the default setup now and assign classes later.</p>
                } @else {
                  <div class="class-actions">
                    <button type="button" class="btn btn-ghost btn-sm" (click)="selectAllClasses()">Select all</button>
                    <button type="button" class="btn btn-ghost btn-sm" (click)="clearClasses()">Clear</button>
                  </div>
                  <div class="class-choice-grid">
                    @for (classItem of classes(); track classItem._id) {
                      <label class="class-choice">
                        <input
                          type="checkbox"
                          [checked]="isClassSelected(classItem._id)"
                          (change)="toggleClass(classItem._id)"
                        />
                        <span>{{ classItem.name }}</span>
                      </label>
                    }
                  </div>
                }

                <div class="teach-step">
                  <label class="form-label">Who teaches it</label>
                  <p class="form-hint">A different teacher can take it in each class, or in each section.</p>
                  <app-subject-teaching-editor [classIds]="form.classes" [rows]="formRows()" (rowsChange)="formRows.set($event)"
                    [teachers]="teachers()" [subjectId]="editId() || ''" [subjectName]="form.name" />
                </div>

                <div class="assessment-components">
                  <div class="assessment-subheading">
                    <div>
                      <strong>Default components</strong>
                      <span class="form-hint">Add theory, assignments, lab work, or other parts.</span>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" (click)="addComponent(form.assessmentScheme.components)">
                      <app-icon name="plus" [size]="16" [stroke]="2.25" /> Add component
                    </button>
                  </div>
                  @for (component of form.assessmentScheme.components; track $index; let componentIndex = $index) {
                    <div class="assessment-component-row">
                      <input
                        class="form-input"
                        [(ngModel)]="component.name"
                        [name]="'defaultComponentName' + componentIndex"
                        placeholder="e.g. Written exam"
                        aria-label="Assessment component name"
                        required
                      />
                      <select
                        class="form-select"
                        [(ngModel)]="component.category"
                        [name]="'defaultComponentCategory' + componentIndex"
                        aria-label="Assessment component type"
                      >
                        @for (category of assessmentCategories; track category.value) {
                          <option [value]="category.value">{{ category.label }}</option>
                        }
                      </select>
                      <label class="mark-input">
                        <span>Max marks</span>
                        <input
                          class="form-input"
                          type="number"
                          min="0"
                          step="0.5"
                          [(ngModel)]="component.maxMarks"
                          [name]="'defaultComponentMarks' + componentIndex"
                          required
                        />
                      </label>
                      <button
                        type="button"
                        class="btn btn-ghost btn-sm text-danger"
                        (click)="removeComponent(form.assessmentScheme.components, componentIndex)"
                        [disabled]="form.assessmentScheme.components.length <= 1"
                        aria-label="Remove assessment component"
                      >✕</button>
                    </div>
                  }
                  <div class="assessment-summary">
                    <span>Total maximum: <strong>{{ getTotalMarks(form.assessmentScheme.components) }}</strong></span>
                    <label class="passing-marks">
                      Passing marks
                      <input
                        class="form-input"
                        type="number"
                        min="0"
                        [max]="getTotalMarks(form.assessmentScheme.components)"
                        [(ngModel)]="form.assessmentScheme.passingMarks"
                        name="defaultPassingMarks"
                        required
                      />
                    </label>
                  </div>
                </div>

                @for (classScheme of form.classAssessmentSchemes; track classScheme.classId; let classIndex = $index) {
                  <div class="class-override">
                    <label class="override-toggle">
                      <input
                        type="checkbox"
                        [(ngModel)]="classScheme.customize"
                        [name]="'customizeClass' + classIndex"
                        (change)="toggleClassCustomization(classScheme)"
                      />
                      <span><strong>{{ getClassName(classScheme.classId) }}</strong> uses custom marks</span>
                    </label>
                    @if (classScheme.customize) {
                      <div class="assessment-components override-components">
                        <div class="assessment-subheading">
                          <span class="form-hint">These marks replace the default for this class only.</span>
                          <button type="button" class="btn btn-secondary btn-sm" (click)="addComponent(classScheme.components)">
                            <app-icon name="plus" [size]="16" [stroke]="2.25" /> Add component
                          </button>
                        </div>
                        @for (component of classScheme.components; track $index; let componentIndex = $index) {
                          <div class="assessment-component-row">
                            <input
                              class="form-input"
                              [(ngModel)]="component.name"
                              [name]="'class' + classIndex + 'ComponentName' + componentIndex"
                              placeholder="e.g. Lab work"
                              aria-label="Class assessment component name"
                              required
                            />
                            <select
                              class="form-select"
                              [(ngModel)]="component.category"
                              [name]="'class' + classIndex + 'ComponentCategory' + componentIndex"
                              aria-label="Class assessment component type"
                            >
                              @for (category of assessmentCategories; track category.value) {
                                <option [value]="category.value">{{ category.label }}</option>
                              }
                            </select>
                            <label class="mark-input">
                              <span>Max marks</span>
                              <input
                                class="form-input"
                                type="number"
                                min="0"
                                step="0.5"
                                [(ngModel)]="component.maxMarks"
                                [name]="'class' + classIndex + 'ComponentMarks' + componentIndex"
                                required
                              />
                            </label>
                            <button
                              type="button"
                              class="btn btn-ghost btn-sm text-danger"
                              (click)="removeComponent(classScheme.components, componentIndex)"
                              [disabled]="classScheme.components.length <= 1"
                              aria-label="Remove class assessment component"
                            >✕</button>
                          </div>
                        }
                        <div class="assessment-summary">
                          <span>Total maximum: <strong>{{ getTotalMarks(classScheme.components) }}</strong></span>
                          <label class="passing-marks">
                            Passing marks
                            <input
                              class="form-input"
                              type="number"
                              min="0"
                              [max]="getTotalMarks(classScheme.components)"
                              [(ngModel)]="classScheme.passingMarks"
                              [name]="'classPassingMarks' + classIndex"
                              required
                            />
                          </label>
                        </div>
                      </div>
                    }
                  </div>
                }
              </section>

              <div class="modal-footer">
                <button type="button" class="btn btn-secondary" (click)="cancelForm()">Cancel</button>
                <button *appHasPermission="editId() ? 'subject:update' : 'subject:create'" type="submit" class="btn btn-primary" [disabled]="!form.name || !form.code || !form.type || saving()">
                  @if (saving()) { <span class="spinner"></span> }
                  {{ editId() ? 'Update Subject' : 'Create Subject' }}
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Subjects -->
      @if (loading()) {
        <div class="list">@for (i of [1,2,3,4]; track i) { <div class="sk-row"></div> }</div>
      } @else if (!subjects().length) {
        <div class="empty-state">
          <div class="empty-icon"><app-icon name="book" [size]="34" /></div>
          <h3>No subjects yet</h3>
          <p>Add the subjects your school teaches, choose the classes, and pick the teachers.</p>
          <button *appHasPermission="'subject:create'" class="btn btn-primary" (click)="openForm()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add first subject</button>
        </div>
      } @else if (!shown().length) {
        <div class="empty-state small"><h3>Nothing matches</h3><p>Try another search or filter.</p><button class="btn btn-secondary btn-sm" (click)="clearFilters()">Show all subjects</button></div>
      } @else {
        <div class="list" role="list">
          <div class="lh" aria-hidden="true"><span>Subject</span><span>Classes</span><span>Teachers</span><span>Teacher in every section?</span></div>
          @for (s of shown(); track s._id) {
            <button type="button" class="li" role="listitem" [class.off]="!s.isActive" [class.cur]="cur()?._id === s._id" (click)="open(s)">
              <span class="nm">
                <span class="ti" [attr.data-type]="s.type"><app-icon [name]="getTypeIcon(s.type)" [size]="16" /></span>
                <span><b>{{ s.name }}</b><small>{{ s.code }} · {{ getTypeLabel(s.type) }}@if (!s.isActive) { · Switched off }</small></span>
              </span>
              <span class="cl">
                @for (c of s.classes.slice(0, 4); track c._id) { <i>{{ c.name }}</i> }
                @if (s.classes.length > 4) { <i class="more">+{{ s.classes.length - 4 }}</i> }
                @if (!s.classes.length) { <em>Not in any class</em> }
              </span>
              <span class="tc">
                @if (s.teachers.length) { {{ teacherNames(s) }} } @else if (s.classes.length) { <em>No teacher yet</em> } @else { <span class="muted">—</span> }
              </span>
              <span class="cv">
                @if (s.sectionCount) {
                  <span class="bar" [attr.aria-label]="s.withTeacher + ' of ' + s.sectionCount + ' class sections have a teacher'"><span [style.width.%]="100 * s.withTeacher / s.sectionCount" [class.full]="s.withTeacher === s.sectionCount"></span></span>
                  <small [class.warn]="s.withTeacher < s.sectionCount">@if (s.withTeacher === s.sectionCount) { All {{ s.sectionCount }} {{ s.sectionCount === 1 ? 'section' : 'sections' }} } @else { {{ s.sectionCount - s.withTeacher }} of {{ s.sectionCount }} sections without a teacher }</small>
                } @else { <small class="muted">—</small> }
              </span>
            </button>
          }
        </div>
      }
    </div>

    <app-side-panel [open]="!!cur()" (closed)="close()" width="560px" [title]="cur()?.name || ''" [subtitle]="cur() ? (cur()!.code + ' · ' + getTypeLabel(cur()!.type)) : ''">
      @if (cur(); as S) {
        @if (!S.isActive) { <p class="off-note"><app-icon name="info" [size]="15" /> Switched off. It stays on old mark sheets and timetables, but can’t be used for anything new.</p> }
        <div class="facts">
          <span><b>{{ S.classes.length }}</b><small>{{ S.classes.length === 1 ? 'Class' : 'Classes' }}</small></span>
          <span><b>{{ S.withTeacher }}/{{ S.sectionCount }}</b><small>Sections with a teacher</small></span>
          <span><b>{{ S.teachers.length }}</b><small>{{ S.teachers.length === 1 ? 'Teacher' : 'Teachers' }}</small></span>
          @if (S.maxMarks) { <span><b>{{ S.passingMarks || 0 }}/{{ S.maxMarks }}</b><small>Pass mark</small></span> }
        </div>
        <h4 class="ph">Who teaches it@if (year()) { <small>{{ year() }}</small> }</h4>
        @if (S.classes.length) {
          <app-subject-teaching-editor [classIds]="panelClassIds()" [rows]="panelRows()" (rowsChange)="panelRows.set($event)"
            [teachers]="teachers()" [subjectId]="S._id" [subjectName]="S.name" [readonly]="!canEdit" />
        } @else {
          <p class="muted small">Not taught in any class yet.@if (canEdit) { Use Edit to choose the classes. }</p>
        }
        @if (canEdit && addable().length) {
          <div class="addcls">
            <select class="form-select" [ngModel]="addClassId" (ngModelChange)="addClassId = $event" aria-label="Add a class">
              <option value="">Add another class…</option>
              @for (c of addable(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
            </select>
            <button type="button" class="btn btn-secondary btn-sm" [disabled]="!addClassId" (click)="addPanelClass()"><app-icon name="plus" [size]="15" /> Add</button>
          </div>
        }
        @if (usage(); as u) {
          @if (u.timetables || u.exams || u.results) {
            <p class="usage"><app-icon name="layers" [size]="14" /> Used in @for (x of usageParts(u); track x; let last = $last) { {{ x }}{{ last ? '' : ', ' }} }</p>
          }
        }
      }
      <div panel-foot>
        @if (cur(); as S) {
          @if (canEdit && panelDirty()) {
            <button type="button" class="btn btn-primary btn-sm" [disabled]="savingPanel()" (click)="savePanel()">@if (savingPanel()) { <span class="spinner"></span> } Save teachers</button>
            <button type="button" class="btn btn-ghost btn-sm" (click)="resetPanel()">Undo changes</button>
          } @else {
            <button *appHasPermission="'subject:update'" type="button" class="btn btn-secondary btn-sm" (click)="edit(S)"><app-icon name="edit" [size]="15" /> Edit subject</button>
            <button *appHasPermission="'subject:update'" type="button" class="btn btn-ghost btn-sm" (click)="toggleActive(S)">{{ S.isActive ? 'Switch off' : 'Switch on' }}</button>
            <button *appHasPermission="'subject:delete'" type="button" class="btn btn-ghost btn-sm danger" (click)="delete(S._id)"><app-icon name="trash" [size]="15" /> Delete</button>
          }
        }
      </div>
    </app-side-panel>
  `,
  styles: [`
    .page-container {
      max-width: 1400px;
      margin: 0 auto;
    }

    .page-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: var(--space-6);
      flex-wrap: wrap;
      gap: var(--space-4);
    }

    .header-content {
      display: flex;
      align-items: center;
      gap: var(--space-4);
    }

    .header-icon {
      width: 56px;
      height: 56px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, var(--color-primary), var(--color-accent));
      border-radius: var(--radius-xl);
      font-size: 28px;
      box-shadow: 0 4px 14px rgba(59, 130, 246, 0.3);
    }

    .header-subtitle {
      color: var(--text-secondary);
      margin-top: var(--space-1);
      font-size: var(--text-sm);
    }

    .btn-with-icon {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-3) var(--space-5);
    }

    .btn-icon {
      font-size: var(--text-lg);
      font-weight: 600;
    }

    /* Stats Row */
    .stats-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: var(--space-4);
      margin-bottom: var(--space-6);
    }

    .mini-stat {
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: var(--space-4);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-1);
      transition: all var(--transition-fast);
    }

    .mini-stat:hover {
      border-color: var(--color-primary);
      box-shadow: var(--shadow-md);
    }

    .mini-stat-value {
      font-size: var(--text-2xl);
      font-weight: 700;
      color: var(--color-primary);
      font-family: var(--font-mono);
    }

    .mini-stat-label {
      font-size: var(--text-xs);
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    /* Subjects Grid */
    .subjects-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: var(--space-5);
    }

    .subject-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-xl);
      padding: var(--space-5);
      transition: all var(--transition-base);
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }

    .subject-card:hover {
      transform: translateY(-4px);
      box-shadow: var(--shadow-lg);
      border-color: var(--color-primary);
    }

    .subject-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .subject-type-badge {
      width: 48px;
      height: 48px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--radius-lg);
      font-size: 24px;
      background: var(--bg-muted);
    }

    .subject-type-badge[data-type="core"] { background: rgba(59, 130, 246, 0.12); }
    .subject-type-badge[data-type="elective"] { background: color-mix(in srgb, var(--brand-2) 12%, transparent); }
    .subject-type-badge[data-type="language"] { background: rgba(6, 182, 212, 0.12); }
    .subject-type-badge[data-type="practical"] { background: rgba(16, 185, 129, 0.12); }
    .subject-type-badge[data-type="theory"] { background: rgba(245, 158, 11, 0.12); }
    .subject-type-badge[data-type="lab"] { background: rgba(236, 72, 153, 0.12); }
    .subject-type-badge[data-type="activity"] { background: rgba(251, 146, 60, 0.12); }
    .subject-type-badge[data-type="sports"] { background: rgba(34, 197, 94, 0.12); }

    .subject-actions {
      display: flex;
      gap: var(--space-1);
      opacity: 0;
      transition: opacity var(--transition-fast);
    }

    .subject-card:hover .subject-actions {
      opacity: 1;
    }

    .subject-body {
      flex: 1;
    }

    .subject-name {
      font-size: var(--text-lg);
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: var(--space-2);
    }

    .subject-meta {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      flex-wrap: wrap;
    }

    .subject-code {
      display: inline-flex;
      padding: var(--space-1) var(--space-2);
      background: var(--color-primary);
      color: white;
      border-radius: var(--radius-md);
      font-size: var(--text-xs);
      font-weight: 600;
      font-family: var(--font-mono);
    }

    .subject-type-label {
      font-size: var(--text-xs);
      color: var(--text-muted);
      text-transform: capitalize;
    }

    .subject-footer {
      padding-top: var(--space-3);
      border-top: 1px solid var(--border-color);
    }

    .subject-stats {
      display: flex;
      gap: var(--space-4);
    }

    .stat-item {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      font-size: var(--text-sm);
      color: var(--text-secondary);
    }

    .stat-icon {
      font-size: 14px;
    }

    /* Modal Styles */
    .modal-content {
      max-width: 820px;
      width: 100%;
    }

    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-5) var(--space-6);
      border-bottom: 1px solid var(--border-color);
    }

    .modal-header h2 {
      font-size: var(--text-xl);
      font-weight: 600;
    }

    .modal-close {
      width: 36px;
      height: 36px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--radius-full);
    }

    .modal-body {
      padding: var(--space-6);
    }

    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-3);
      padding-top: var(--space-6);
      margin-top: var(--space-4);
      border-top: 1px solid var(--border-color);
    }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: var(--space-4);
      margin-bottom: var(--space-5);
    }

    .form-label {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-sm);
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: var(--space-2);
    }

    .label-icon {
      font-size: 14px;
    }

    .form-hint {
      font-size: var(--text-xs);
      color: var(--text-muted);
      margin-top: var(--space-1);
    }

    .assessment-section {
      margin-top: var(--space-6);
      padding: var(--space-4);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      background: var(--bg-muted);
    }

    .assessment-heading h3 {
      margin: 0;
      font-size: var(--text-base);
    }

    .assessment-heading p {
      margin: var(--space-1) 0 var(--space-4);
    }

    .class-actions, .assessment-subheading, .assessment-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }

    .class-actions {
      justify-content: flex-start;
      margin-bottom: var(--space-2);
    }

    .class-choice-grid {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-bottom: var(--space-4);
    }

    .class-choice, .override-toggle {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
      cursor: pointer;
    }

    .assessment-components {
      margin-top: var(--space-4);
      padding: var(--space-3);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
      background: var(--bg-surface);
    }

    .assessment-subheading {
      margin-bottom: var(--space-3);
    }

    .assessment-component-row {
      display: grid;
      grid-template-columns: minmax(140px, 1fr) minmax(120px, 0.8fr) minmax(110px, 0.55fr) auto;
      align-items: end;
      gap: var(--space-2);
      margin-bottom: var(--space-2);
    }

    .mark-input {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      font-size: var(--text-xs);
      color: var(--text-secondary);
    }

    .assessment-summary {
      justify-content: flex-end;
      padding-top: var(--space-3);
      margin-top: var(--space-3);
      border-top: 1px solid var(--border-color);
    }

    .passing-marks {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-sm);
    }

    .passing-marks .form-input {
      width: 90px;
    }

    .class-override {
      margin-top: var(--space-3);
    }

    .override-toggle {
      width: 100%;
    }

    .override-components {
      margin-left: var(--space-4);
    }

    /* Type Selector */
    .type-selector {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: var(--space-3);
      max-height: 320px;
      overflow-y: auto;
      padding: var(--space-1);
    }

    .type-option {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3);
      border: 2px solid var(--border-color);
      border-radius: var(--radius-lg);
      cursor: pointer;
      transition: all var(--transition-fast);
      position: relative;
    }

    .type-option:hover {
      border-color: var(--color-primary);
      background: var(--bg-surface-hover);
    }

    .type-option.selected {
      border-color: var(--color-primary);
      background: rgba(59, 130, 246, 0.08);
    }

    .type-icon {
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bg-muted);
      border-radius: var(--radius-md);
      font-size: 20px;
      flex-shrink: 0;
    }

    .type-content {
      flex: 1;
      min-width: 0;
    }

    .type-label {
      display: block;
      font-weight: 600;
      font-size: var(--text-sm);
      color: var(--text-primary);
    }

    .type-description {
      display: block;
      font-size: var(--text-xs);
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .type-check {
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--color-primary);
      color: white;
      border-radius: var(--radius-full);
      font-size: 12px;
      font-weight: 700;
      flex-shrink: 0;
    }

    /* Empty State */
    .empty-state {
      text-align: center;
      padding: var(--space-12) var(--space-4);
      background: var(--bg-surface);
      border: 2px dashed var(--border-color);
      border-radius: var(--radius-xl);
    }

    .empty-icon {
      font-size: 64px;
      margin-bottom: var(--space-4);
      opacity: 0.5;
    }

    .empty-state h3 {
      font-size: var(--text-lg);
      margin-bottom: var(--space-2);
    }

    .empty-state p {
      color: var(--text-muted);
      margin-bottom: var(--space-6);
    }

    /* Skeleton Loading */
    .skeleton-card {
      min-height: 180px;
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      padding: var(--space-5);
    }

    .skeleton-icon {
      width: 48px;
      height: 48px;
      border-radius: var(--radius-lg);
    }

    .skeleton-text {
      height: 24px;
      width: 70%;
    }

    .skeleton-text-sm {
      height: 16px;
      width: 50%;
    }

    /* Animation */
    @keyframes scaleIn {
      from { opacity: 0; transform: scale(0.95); }
      to { opacity: 1; transform: scale(1); }
    }

    .animate-scale-in {
      animation: scaleIn 0.2s ease-out;
    }

    /* Responsive */
    @media (max-width: 1024px) {
      .stats-row {
        grid-template-columns: repeat(2, 1fr);
      }
      
      .type-selector {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 768px) {
      .page-header {
        flex-direction: column;
        align-items: flex-start;
      }

      .header-content {
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-3);
      }

      .header-icon {
        width: 48px;
        height: 48px;
        font-size: 24px;
      }

      .stats-row {
        grid-template-columns: repeat(2, 1fr);
      }

      .form-grid {
        grid-template-columns: 1fr;
      }

      .assessment-component-row {
        grid-template-columns: 1fr 1fr;
      }

      .assessment-summary {
        align-items: flex-start;
        flex-direction: column;
      }

      .modal-content {
        margin: var(--space-4);
        max-height: calc(100vh - var(--space-8));
      }

      .modal-body {
        padding: var(--space-4);
      }

      .type-selector {
        grid-template-columns: 1fr;
        max-height: 240px;
      }

      .subjects-grid {
        grid-template-columns: 1fr;
      }

      .subject-actions {
        opacity: 1;
      }
    }

    @media (max-width: 480px) {
      .stats-row {
        grid-template-columns: 1fr;
      }

      h1 {
        font-size: var(--text-xl);
      }
    }

    /* ── summary, tools, list ── */
    .sum { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
    .sum-i { flex: 1 1 170px; text-align: left; padding: 14px 16px; border-radius: var(--radius-lg); border: 1px solid var(--border); background: var(--bg-surface); cursor: pointer; color: inherit; font: inherit; }
    .sum-i b { display: block; font-size: 24px; letter-spacing: -0.01em; } .sum-i small { color: var(--text-secondary); font-size: 13px; }
    .sum-i.warn b { color: var(--warning-base); }
    .sum-i.on { border-color: var(--primary); box-shadow: inset 0 0 0 1px var(--primary); }
    .sum-i:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
    .tools { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
    .tools .form-select { width: auto; min-width: 170px; }
    .search { flex: 1 1 260px; display: flex; align-items: center; gap: 8px; padding: 0 12px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-surface); color: var(--text-muted); }
    .search input { flex: 1; border: 0; background: none; padding: 10px 0; font: inherit; color: var(--text-primary); outline: none; }
    .search:focus-within { border-color: var(--primary); }
    .list { border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--bg-surface); overflow: hidden; }
    .lh, .li { display: grid; grid-template-columns: minmax(200px, 1.3fr) minmax(160px, 1.2fr) minmax(150px, 1fr) 170px; gap: 14px; align-items: center; padding: 12px 16px; }
    .lh { background: var(--bg-secondary); font-size: 12px; font-weight: 600; color: var(--text-muted); }
    .li { width: 100%; border: 0; border-top: 1px solid var(--border); background: none; text-align: left; cursor: pointer; color: inherit; font: inherit; }
    .li:hover, .li.cur { background: color-mix(in srgb, var(--primary) 5%, var(--bg-surface)); }
    .li:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
    .li.off { opacity: .6; }
    .nm { display: flex; align-items: center; gap: 10px; min-width: 0; } .nm b { display: block; font-size: 14.5px; } .nm small { color: var(--text-muted); font-size: 12.5px; }
    .ti { display: grid; place-items: center; width: 32px; height: 32px; flex-shrink: 0; border-radius: 9px; background: color-mix(in srgb, var(--primary) 10%, var(--bg-surface)); color: var(--primary); }
    .cl { display: flex; flex-wrap: wrap; gap: 4px; } .cl i { font-style: normal; font-size: 12.5px; padding: 2px 8px; border-radius: 999px; background: var(--bg-secondary); white-space: nowrap; }
    .cl i.more { color: var(--text-muted); } .cl em, .tc em { font-style: normal; font-size: 13px; color: var(--warning-base); font-weight: 600; }
    .tc { font-size: 13.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .cv small { display: block; font-size: 12.5px; color: var(--text-secondary); margin-top: 4px; } .cv small.warn { color: var(--warning-base); font-weight: 600; }
    .bar { display: block; height: 6px; border-radius: 99px; background: var(--bg-secondary); overflow: hidden; }
    .bar span { display: block; height: 100%; border-radius: 99px; background: var(--warning-base); } .bar span.full { background: var(--success-base); }
    .muted { color: var(--text-muted); } .small { font-size: 13px; }
    .sk-row { height: 58px; border-top: 1px solid var(--border); background: linear-gradient(90deg, var(--bg-secondary), var(--bg-surface), var(--bg-secondary)); background-size: 200% 100%; animation: skl 1.2s linear infinite; }
    @keyframes skl { to { background-position: -200% 0; } }
    .empty-state.small { padding: 32px; }
    .teach-step { margin: 16px 0; }
    /* ── side panel ── */
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 8px; margin-bottom: 16px; }
    .facts span { padding: 10px 12px; border-radius: 12px; background: var(--bg-secondary); } .facts b { display: block; font-size: 18px; } .facts small { color: var(--text-muted); font-size: 12px; }
    .ph { display: flex; align-items: baseline; gap: 8px; margin: 0 0 10px; font-size: 15px; } .ph small { color: var(--text-muted); font-weight: 500; font-size: 12.5px; }
    .addcls { display: flex; gap: 8px; margin-top: 10px; } .addcls .form-select { flex: 1; }
    .usage { display: flex; align-items: center; gap: 6px; margin: 14px 0 0; font-size: 13px; color: var(--text-secondary); }
    .off-note { display: flex; gap: 8px; align-items: center; margin: 0 0 12px; padding: 10px 12px; border-radius: 10px; background: var(--bg-secondary); font-size: 13px; color: var(--text-secondary); }
    .danger { color: var(--danger-base); }
    @media (max-width: 860px) {
      .lh { display: none; }
      .li { grid-template-columns: 1fr; gap: 6px; }
    }
    @media (prefers-reduced-motion: reduce) { .sk-row { animation: none; } }
  `]
})
export class SubjectListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  
  loading = signal(true);
  subjects = signal<Subject[]>([]);
  classes = signal<ClassModel[]>([]);
  showForm = signal(false);
  editId = signal<string | null>(null);
  saving = signal(false);
  form: SubjectForm = this.createEmptyForm();
  
  subjectTypes = SUBJECT_TYPES;
  assessmentCategories = ASSESSMENT_CATEGORIES;

  // ── overview: where each subject is taught and by whom ──
  private structure = inject(SchoolStructureService);
  private viewingYear = inject(ViewingYearService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  overview = signal<any[]>([]);
  teachers = signal<TeacherOption[]>([]);
  year = signal('');
  view = signal<'all' | 'gaps' | 'unused' | 'off'>('all');
  q = signal('');
  classFilter = signal('');
  cur = signal<any | null>(null);
  usage = signal<any | null>(null);
  panelRows = signal<TeachingRows>({});
  private panelStart: TeachingRows = {};
  panelExtra = signal<string[]>([]);
  savingPanel = signal(false);
  addClassId = '';
  formRows = signal<TeachingRows>({});
  private formStart: TeachingRows = {};
  get canEdit() { return this.auth.hasPermission('subject:update'); }

  structureClasses = computed(() => this.structure.overview()?.classes || []);
  activeCount = computed(() => this.overview().filter(s => s.isActive && s.classes.length).length);
  gapSections = computed(() => this.overview().filter(s => s.isActive).reduce((n, s) => n + (s.sectionCount - s.withTeacher), 0));
  unusedCount = computed(() => this.overview().filter(s => s.isActive && !s.classes.length).length);
  offCount = computed(() => this.overview().filter(s => !s.isActive).length);
  shown = computed(() => {
    const q = this.q().trim().toLowerCase(); const cf = this.classFilter(); const v = this.view();
    return this.overview().filter(s => {
      if (v === 'off' ? s.isActive : !s.isActive) return false;
      if (v === 'gaps' && !(s.sectionCount > s.withTeacher)) return false;
      if (v === 'unused' && s.classes.length) return false;
      if (cf && !s.classes.some((c: any) => c._id === cf)) return false;
      if (q && !(`${s.name} ${s.code} ${s.teachers.map((t: any) => t.name).join(' ')}`.toLowerCase().includes(q))) return false;
      return true;
    });
  });

  ngOnInit(): void {
    this.load();
    this.loadClasses();
  }

  /** Full subject records (for the form) and the overview (for the list), for the year being viewed. */
  private loadOverview(): void {
    this.structure.load(true).subscribe();
    this.api.get<any>('/subjects/overview', this.viewingYear.params()).subscribe({
      next: (res) => {
        const d = res?.data ?? res;
        this.overview.set(d?.subjects || []); this.teachers.set(d?.teachers || []); this.year.set(d?.academicYear?.name || '');
        const want = this.route.snapshot.queryParamMap.get('open');
        const c = this.cur(); const id = c?._id || want;
        if (id) { const s = this.overview().find(x => x._id === id); if (s) this.open(s, !!c); }
      },
    });
  }
  teacherNames(s: any) { const n = s.teachers.map((t: any) => t.name); return n.length > 3 ? `${n.slice(0, 3).join(', ')} +${n.length - 3}` : n.join(', '); }
  clearFilters() { this.q.set(''); this.classFilter.set(''); this.view.set('all'); }

  // ── side panel ──
  private rowsOf(s: any): TeachingRows {
    const r: TeachingRows = {};
    for (const c of s.classes) for (const x of c.sections) r[rowKey(c._id, x.name)] = x.teacher?._id || '';
    return r;
  }
  open(s: any, keepEdits = false): void {
    this.cur.set(s); this.usage.set(null); this.addClassId = '';
    if (!keepEdits) { this.panelExtra.set([]); this.panelStart = this.rowsOf(s); this.panelRows.set({ ...this.panelStart }); }
    this.router.navigate([], { queryParams: { open: s._id }, queryParamsHandling: 'merge', replaceUrl: true });
    this.api.get<any>(`/subjects/${s._id}/teaching`, this.viewingYear.params()).subscribe({ next: (r) => this.usage.set((r?.data ?? r)?.usage || null) });
  }
  async close(): Promise<void> {
    if (this.panelDirty() && !(await this.confirmBox.ask({ title: 'You changed some teachers but did not save. Close anyway?' }))) return;
    this.cur.set(null); this.panelExtra.set([]);
    this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  panelClassIds() { const s = this.cur(); return s ? [...s.classes.map((c: any) => c._id), ...this.panelExtra()] : []; }
  addable() { const have = new Set(this.panelClassIds()); return this.structureClasses().filter(c => !have.has(c._id)); }
  addPanelClass() {
    if (!this.addClassId) return;
    const c = this.structure.classById(this.addClassId);
    this.panelExtra.set([...this.panelExtra(), this.addClassId]);
    const rows = { ...this.panelRows() }; for (const x of c?.sections || [{ name: '' } as any]) rows[rowKey(this.addClassId, x.name)] = '';
    this.panelRows.set(rows); this.addClassId = '';
  }
  panelDirty() { if (this.panelExtra().length) return true; const a = this.panelRows(); return Object.keys(a).some(k => (a[k] || '') !== (this.panelStart[k] || '')); }
  resetPanel() { this.panelExtra.set([]); this.panelRows.set({ ...this.panelStart }); }
  private changedRows(rows: TeachingRows, start: TeachingRows, classIds: string[]) {
    const keep = new Set(classIds);
    return Object.entries(rows)
      .filter(([k, v]) => keep.has(k.split('|')[0]) && ((v || '') !== (start[k] || '') || !(k in start)))
      .map(([k, v]) => { const [classId, section] = k.split('|'); return { classId, section: section || '', teacherId: v || null }; });
  }
  savePanel() {
    const s = this.cur(); if (!s) return;
    const rows = this.changedRows(this.panelRows(), this.panelStart, this.panelClassIds());
    if (!rows.length) return;
    this.savingPanel.set(true);
    this.api.put<any>(`/subjects/${s._id}/teaching`, { rows, ...this.viewingYear.params() }).subscribe({
      next: () => { this.savingPanel.set(false); this.panelExtra.set([]); this.toast.success(`Teachers for ${s.name} saved`); this.panelStart = { ...this.panelRows() }; this.loadOverview(); },
      error: (e) => { this.savingPanel.set(false); if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not save the teachers'); },
    });
  }
  usageParts(u: any): string[] {
    return [u.timetables ? `${u.timetables} ${u.timetables === 1 ? 'timetable' : 'timetables'}` : '', u.exams ? `${u.exams} ${u.exams === 1 ? 'exam' : 'exams'}` : '', u.results ? `${u.results} mark ${u.results === 1 ? 'sheet' : 'sheets'}` : ''].filter(Boolean);
  }
  async toggleActive(s: any) {
    const on = !s.isActive;
    if (!on && !(await this.confirmBox.ask({ title: `Switch off ${s.name}? It stays on old mark sheets and timetables, but can’t be picked for anything new.`, danger: true }))) return;
    this.api.patch(`/subjects/${s._id}`, { isActive: on }).subscribe({
      next: () => { this.toast.success(on ? `${s.name} is switched on` : `${s.name} is switched off`); this.loadOverview(); },
      error: (e) => { if (!e?.shownByApp) this.toast.error(e?.error?.message || 'Could not change it'); },
    });
  }

  load(): void {
    this.loading.set(true);
    this.api.get<any>('/subjects').subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        this.subjects.set(Array.isArray(data) ? data : []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.loadOverview();
  }

  openForm(): void {
    this.form = this.createEmptyForm();
    this.editId.set(null);
    this.formStart = {}; this.formRows.set({});
    this.showForm.set(true);
  }

  edit(input: any): void {
    // the list shows overview rows; the form needs the full subject (assessment setup etc.)
    const s: Subject = this.subjects().find(x => x._id === input._id) || input;
    const o = this.overview().find(x => x._id === s._id);
    this.formStart = o ? this.rowsOf(o) : {}; this.formRows.set({ ...this.formStart });
    const components = this.copyComponents(
      s.assessmentScheme?.components || [
        {
          name: 'Written exam',
          category: 'theory',
          maxMarks: Number(s.maxMarks ?? 100),
        },
      ],
    );
    const selectedClassIds = (s.classes || []).map((classItem) =>
      typeof classItem === 'string' ? classItem : classItem._id,
    );
    const savedOverrides = new Map(
      (s.classAssessmentSchemes || []).map((scheme) => [
        typeof scheme.class === 'string' ? scheme.class : scheme.class._id,
        scheme,
      ]),
    );
    this.form = {
      name: s.name,
      code: s.code || '',
      type: s.type || 'core',
      classes: selectedClassIds,
      assessmentScheme: {
        components,
        passingMarks: Number(
          s.assessmentScheme?.passingMarks ?? (s.passingMarks || 40),
        ),
      },
      classAssessmentSchemes: selectedClassIds.map((classId) => {
        const saved = savedOverrides.get(classId);
        return {
          classId,
          customize: !!saved,
          components: this.copyComponents(saved?.components || components),
          passingMarks: Number(
            saved?.passingMarks ??
              s.assessmentScheme?.passingMarks ??
              (s.passingMarks || 40),
          ),
        };
      }),
    };
    this.editId.set(s._id);
    this.showForm.set(true);
  }

  cancelForm(): void {
    this.form = this.createEmptyForm();
    this.editId.set(null);
    this.saving.set(false);
    this.showForm.set(false);
  }

  onSubmit(): void {
    const defaultTotal = this.getTotalMarks(this.form.assessmentScheme.components);
    if (!this.isValidScheme(this.form.assessmentScheme, defaultTotal)) {
      this.toast.error('Check the default component names, maximum marks, and passing marks.');
      return;
    }

    const invalidClassScheme = this.form.classAssessmentSchemes.find(
      (scheme) =>
        scheme.customize &&
        !this.isValidScheme(scheme, this.getTotalMarks(scheme.components)),
    );
    if (invalidClassScheme) {
      this.toast.error(`Check the assessment marks for ${this.getClassName(invalidClassScheme.classId)}.`);
      return;
    }

    this.saving.set(true);
    const payload = { 
      name: this.form.name, 
      code: this.form.code.toUpperCase(), 
      type: this.form.type,
      classes: this.form.classes,
      maxMarks: defaultTotal,
      passingMarks: Number(this.form.assessmentScheme.passingMarks),
      assessmentScheme: {
        components: this.form.assessmentScheme.components.map((component) => ({
          ...component,
          maxMarks: Number(component.maxMarks),
        })),
        passingMarks: Number(this.form.assessmentScheme.passingMarks),
      },
      classAssessmentSchemes: this.form.classAssessmentSchemes
        .filter((scheme) => scheme.customize)
        .map((scheme) => ({
          classId: scheme.classId,
          components: scheme.components.map((component) => ({
            ...component,
            maxMarks: Number(component.maxMarks),
          })),
          passingMarks: Number(scheme.passingMarks),
        })),
    };
    const editing = this.editId();
    const obs = editing
      ? this.api.patch(`/subjects/${editing}`, payload) 
      : this.api.post('/subjects', payload);
    // then who teaches it in each class (saved after the subject, so a new subject has its id)
    const chosen = [...this.form.classes];
    const withTeachers = obs.pipe(switchMap((res: any) => {
      const id = editing || (res?.data ?? res)?._id;
      const rows = this.changedRows(this.formRows(), this.formStart, chosen).filter(r => r.teacherId || this.formStart[rowKey(r.classId, r.section)]);
      return rows.length && id ? this.api.put(`/subjects/${id}/teaching`, { rows, ...this.viewingYear.params() }) : of(null);
    }));
    
    withTeachers.subscribe({
      next: () => {
        this.toast.success(editing ? 'Subject updated' : 'Subject added');
        this.cancelForm();
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        if (!err?.shownByApp) this.toast.error(err?.error?.message || 'Could not save the subject');
        this.load();
      }
    });
  }

  loadClasses(): void {
    this.api.get<any>('/classes', { limit: 1000 }).subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        this.classes.set(Array.isArray(data) ? data : []);
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to load classes'),
    });
  }

  isClassSelected(classId: string): boolean {
    return this.form.classes.includes(classId);
  }

  toggleClass(classId: string): void {
    if (this.isClassSelected(classId)) {
      this.form.classes = this.form.classes.filter((id) => id !== classId);
      this.form.classAssessmentSchemes = this.form.classAssessmentSchemes.filter(
        (scheme) => scheme.classId !== classId,
      );
      return;
    }
    this.form.classes = [...this.form.classes, classId];
    this.form.classAssessmentSchemes = [
      ...this.form.classAssessmentSchemes,
      {
        classId,
        customize: false,
        components: this.copyComponents(this.form.assessmentScheme.components),
        passingMarks: Number(this.form.assessmentScheme.passingMarks),
      },
    ];
  }

  selectAllClasses(): void {
    this.classes().forEach((classItem) => {
      if (!this.isClassSelected(classItem._id)) {
        this.toggleClass(classItem._id);
      }
    });
  }

  clearClasses(): void {
    this.form.classes = [];
    this.form.classAssessmentSchemes = [];
  }

  toggleClassCustomization(scheme: ClassSchemeForm): void {
    if (scheme.customize) {
      scheme.components = this.copyComponents(this.form.assessmentScheme.components);
      scheme.passingMarks = Number(this.form.assessmentScheme.passingMarks);
    }
  }

  addComponent(components: AssessmentComponent[]): void {
    components.push({ name: '', category: 'other', maxMarks: 0 });
  }

  removeComponent(components: AssessmentComponent[], index: number): void {
    if (components.length > 1) {
      components.splice(index, 1);
    }
  }

  getTotalMarks(components: AssessmentComponent[]): number {
    return components.reduce((total, component) => total + (Number(component.maxMarks) || 0), 0);
  }

  getClassName(classId: string): string {
    return this.classes().find((classItem) => classItem._id === classId)?.name || 'Selected class';
  }

  private createEmptyForm(): SubjectForm {
    return {
      name: '',
      code: '',
      type: 'core',
      classes: [],
      assessmentScheme: {
        components: [{ name: 'Written exam', category: 'theory', maxMarks: 100 }],
        passingMarks: 40,
      },
      classAssessmentSchemes: [],
    };
  }

  private copyComponents(components: AssessmentComponent[]): AssessmentComponent[] {
    return components.map((component) => ({
      name: component.name,
      category: component.category || 'other',
      maxMarks: Number(component.maxMarks),
    }));
  }

  private isValidScheme(
    scheme: { components: AssessmentComponent[]; passingMarks: number },
    totalMarks: number,
  ): boolean {
    const names = scheme.components.map((component) => component.name.trim().toLowerCase());
    const passingMarks = Number(scheme.passingMarks);
    return (
      scheme.components.length > 0 &&
      names.every(Boolean) &&
      new Set(names).size === names.length &&
      scheme.components.every((component) =>
        Number.isFinite(Number(component.maxMarks)) && Number(component.maxMarks) >= 0,
      ) &&
      totalMarks > 0 &&
      Number.isFinite(passingMarks) &&
      passingMarks >= 0 &&
      passingMarks <= totalMarks
    );
  }

  async delete(id: string): Promise<void> {
    if (!(await this.confirmBox.ask({ title: 'Delete this subject for good? This can’t be undone. (A subject already used for marks or timetables can only be switched off.)', danger: true, confirm: 'Delete' }))) return;
    this.api.delete(`/subjects/${id}`).subscribe({
      next: () => {
        this.toast.success('Subject deleted');
        this.cur.set(null);
        this.load();
      },
      error: (err) => { if (!err?.shownByApp) this.toast.error(err?.error?.message || 'Could not delete it'); }
    });
  }

  getTypeIcon(type: string): string {
    const found = SUBJECT_TYPES.find(t => t.value === type);
    return found?.icon || 'book';
  }

  getTypeLabel(type: string): string {
    const found = SUBJECT_TYPES.find(t => t.value === type);
    return found?.label || type || 'Unknown';
  }

  getTypeCount(type: string): number {
    return this.subjects().filter(s => s.type === type).length;
  }
}
