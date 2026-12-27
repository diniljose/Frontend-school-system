import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolStructureService } from '../../core/services/school-structure.service';

export interface TeacherOption { _id: string; name: string; designation?: string; subjects?: string[]; load?: number }
/** key = classId|section ('' for a class without sections) → teacher id ('' = nobody yet) */
export type TeachingRows = Record<string, string>;
export const rowKey = (classId: string, section: string) => `${classId}|${section || ''}`;

/**
 * Pick who teaches a subject in each chosen class and section.
 * A subject can have one teacher in one class and another teacher in another class (or section).
 */
@Component({
  selector: 'app-subject-teaching-editor',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    @if (!classIds.length) {
      <p class="none">Choose the classes above first. Then pick who teaches it in each one.</p>
    } @else {
      <div class="classes">
        @for (cid of classIds; track cid) {
          @let secs = sections(cid);
          <div class="cls">
            <div class="ch">
              <b>{{ className(cid) }}</b>
              @if (secs.length > 1 && !readonly) {
                <label class="all">Same teacher for all sections
                  <select class="form-select sm" [ngModel]="sameFor(cid)" (ngModelChange)="setAll(cid, $event)" [name]="'all-' + cid" [attr.aria-label]="'Teacher for all sections of ' + className(cid)">
                    <option value="__mixed" disabled hidden>Different teachers</option>
                    <option value="">Not assigned yet</option>
                    @if (teachesIt().length) { <optgroup label="Already teach {{ subjectName || 'this subject' }}">@for (t of teachesIt(); track t._id) { <option [value]="t._id">{{ t.name }}</option> }</optgroup> }
                    <optgroup [label]="teachesIt().length ? 'Other teachers' : 'Teachers'">@for (t of others(); track t._id) { <option [value]="t._id">{{ t.name }}</option> }</optgroup>
                  </select>
                </label>
              }
            </div>
            @for (sec of secs; track sec.name) {
              <div class="row" [class.gap]="!rows[key(cid, sec.name)]">
                <span class="sn">{{ sec.name ? 'Section ' + sec.name : 'Whole class' }}<small>{{ sec.students }} {{ sec.students === 1 ? 'student' : 'students' }}</small></span>
                @if (readonly) {
                  <span class="who">@if (teacherName(rows[key(cid, sec.name)]); as n) { {{ n }} } @else { <em>No teacher yet</em> }</span>
                } @else {
                  <select class="form-select" [ngModel]="rows[key(cid, sec.name)] || ''" (ngModelChange)="set(cid, sec.name, $event)" [name]="'t-' + cid + '-' + sec.name" [attr.aria-label]="'Teacher for ' + className(cid) + (sec.name ? ' section ' + sec.name : '')">
                    <option value="">Not assigned yet</option>
                    @if (teachesIt().length) { <optgroup label="Already teach {{ subjectName || 'this subject' }}">@for (t of teachesIt(); track t._id) { <option [value]="t._id">{{ t.name }}{{ t.load ? ' · teaches ' + t.load + (t.load === 1 ? ' section' : ' sections') : '' }}</option> }</optgroup> }
                    <optgroup [label]="teachesIt().length ? 'Other teachers' : 'Teachers'">@for (t of others(); track t._id) { <option [value]="t._id">{{ t.name }}{{ t.designation ? ' · ' + t.designation : '' }}</option> }</optgroup>
                  </select>
                }
              </div>
            }
          </div>
        }
      </div>
      @if (!readonly && missing()) { <p class="hint"><app-icon name="info" [size]="14" /> {{ missing() }} {{ missing() === 1 ? 'section has' : 'sections have' }} no teacher yet. You can save now and add them later.</p> }
    }
  `,
  styles: [`
    .none { margin: 0; padding: 14px; border-radius: 12px; background: var(--bg-secondary); color: var(--text-secondary); font-size: 14px; }
    .classes { display: flex; flex-direction: column; gap: 10px; }
    .cls { border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--bg-surface); }
    .ch { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 10px 14px; background: var(--bg-secondary); }
    .ch b { font-size: 14.5px; }
    .all { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text-secondary); }
    .all .form-select { width: auto; min-width: 180px; }
    .form-select.sm { padding-top: 6px; padding-bottom: 6px; font-size: 13px; }
    .row { display: flex; align-items: center; gap: 12px; padding: 8px 14px; border-top: 1px solid var(--border); }
    .row:first-of-type { border-top: 0; }
    .sn { width: 130px; flex-shrink: 0; font-weight: 600; font-size: 14px; } .sn small { display: block; font-weight: 400; color: var(--text-muted); font-size: 12px; }
    .row .form-select { flex: 1; min-width: 0; }
    .row.gap .form-select { border-color: color-mix(in srgb, var(--warning-base) 55%, var(--border)); }
    .who { flex: 1; font-size: 14px; } .who em { color: var(--warning-base); font-style: normal; font-weight: 600; }
    .hint { display: flex; align-items: center; gap: 6px; margin: 8px 0 0; color: var(--text-secondary); font-size: 13px; }
    @media (max-width: 560px) { .row { flex-direction: column; align-items: stretch; gap: 6px; } .sn { width: auto; } .all { width: 100%; } .all .form-select { flex: 1; } }
  `],
})
export class SubjectTeachingEditorComponent {
  private structure = inject(SchoolStructureService);
  @Input() classIds: string[] = [];
  @Input() rows: TeachingRows = {};
  @Input() teachers: TeacherOption[] = [];
  @Input() subjectId = '';
  @Input() subjectName = '';
  @Input() readonly = false;
  @Output() rowsChange = new EventEmitter<TeachingRows>();

  key = rowKey;
  sections(cid: string) { return this.structure.classById(cid)?.sections || [{ name: '', students: 0 } as any]; }
  className(cid: string) { return this.structure.classById(cid)?.name || 'Class'; }
  teachesIt() { return this.subjectId ? this.teachers.filter(t => t.subjects?.includes(this.subjectId)) : []; }
  others() { const ids = new Set(this.teachesIt().map(t => t._id)); return this.teachers.filter(t => !ids.has(t._id)); }
  teacherName(id: string) { return id ? (this.teachers.find(t => t._id === id)?.name || 'A teacher') : ''; }

  set(cid: string, section: string, teacherId: string) {
    this.rowsChange.emit({ ...this.rows, [rowKey(cid, section)]: teacherId || '' });
  }
  sameFor(cid: string): string {
    const vals = new Set(this.sections(cid).map(s => this.rows[rowKey(cid, s.name)] || ''));
    return vals.size === 1 ? [...vals][0] : '__mixed';
  }
  setAll(cid: string, teacherId: string) {
    const next = { ...this.rows };
    for (const s of this.sections(cid)) next[rowKey(cid, s.name)] = teacherId || '';
    this.rowsChange.emit(next);
  }
  missing() { return this.classIds.reduce((n, cid) => n + this.sections(cid).filter(s => !this.rows[rowKey(cid, s.name)]).length, 0); }
}
