import { Component, OnInit, computed, inject, signal, effect, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ViewingYearService } from '../../core/services/viewing-year.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { SClass, SSection, SchoolStructureService } from '../../core/services/school-structure.service';
import { ClassContextService } from '../../core/services/class-context.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { PeopleStackComponent } from '../../shared/components/people-stack.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { TeacherPickerComponent, PickedTeacher } from '../../shared/components/teacher-picker.component';

type View = 'cards' | 'table';
type Focus = '' | 'over' | 'noct' | 'nosub';

/**
 * Classes: every class and section at a glance — how full it is, who the class teacher is,
 * and who can see it. Click a section to manage its teachers and see its students in a side panel.
 */
@Component({
  selector: 'app-class-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HasPermissionDirective, IconComponent, PersonAvatarComponent, PeopleStackComponent, SidePanelComponent, TeacherPickerComponent],
  template: `
    <div class="page">
      <header class="top">
        <div>
          <h1>Classes</h1>
          @if (o(); as O) {
            <p class="sum">{{ O.academicYear?.name || 'No academic year' }} · {{ O.totals.classes }} {{ O.totals.classes === 1 ? 'class' : 'classes' }} · {{ O.totals.sections }} {{ O.totals.sections === 1 ? 'section' : 'sections' }} · {{ O.totals.students | number }} {{ O.totals.students === 1 ? 'student' : 'students' }}</p>
          }
        </div>
        <div class="top-act">
          <a *appHasPermission="'subject:view'" routerLink="/subjects" class="btn btn-ghost"><app-icon name="book-open" [size]="16" /> Subjects</a>
          <a *appHasPermission="'class:create'" routerLink="/classes/new" class="btn btn-primary"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add class</a>
        </div>
      </header>

      @if (o(); as O) {
        @if (!O.totals.students && O.totals.studentsWithoutClass) {
          <div class="newyear" role="status">
            <app-icon name="calendar" [size]="20" />
            <div><b>No students are placed in {{ O.academicYear?.name }} yet</b>
              <span>A new year starts empty. Move last year’s classes up on the Promotions page, or place students one by one from the Students page.</span></div>
            <a *appHasPermission="'promotion:view'" routerLink="/promotions" class="btn btn-primary btn-sm">Go to Promotions</a>
          </div>
        }
        <!-- what needs attention -->
        <div class="health" role="group" aria-label="What needs attention">
          <button type="button" class="hc" [class.on]="focus() === 'over'" [class.bad]="O.totals.overCapacity" (click)="toggleFocus('over')" [disabled]="!O.totals.overCapacity">
            <app-icon [name]="O.totals.overCapacity ? 'alert' : 'check-circle'" [size]="16" />
            {{ O.totals.overCapacity ? O.totals.overCapacity + (O.totals.overCapacity === 1 ? ' section is' : ' sections are') + ' over capacity' : 'No section is over capacity' }}
          </button>
          <button type="button" class="hc" [class.on]="focus() === 'noct'" [class.bad]="O.totals.noClassTeacher" (click)="toggleFocus('noct')" [disabled]="!O.totals.noClassTeacher">
            <app-icon [name]="O.totals.noClassTeacher ? 'user' : 'check-circle'" [size]="16" />
            {{ O.totals.noClassTeacher ? O.totals.noClassTeacher + ' without a class teacher' : 'Every section has a class teacher' }}
          </button>
          <button type="button" class="hc" [class.on]="focus() === 'nosub'" [class.bad]="O.totals.missingSubjectTeacher" (click)="toggleFocus('nosub')" [disabled]="!O.totals.missingSubjectTeacher">
            <app-icon [name]="O.totals.missingSubjectTeacher ? 'book' : 'check-circle'" [size]="16" />
            {{ O.totals.missingSubjectTeacher ? O.totals.missingSubjectTeacher + ' subjects need a teacher' : 'Every subject has a teacher' }}
          </button>
          @if (O.totals.studentsWithoutClass) {
            <a class="hc bad" routerLink="/students" [queryParams]="{ noClass: 'yes' }"><app-icon name="students" [size]="16" /> {{ O.totals.studentsWithoutClass }} students not placed in {{ O.academicYear?.name || 'a class' }}</a>
          }
        </div>

        <div class="bar">
          <label class="search">
            <app-icon name="search" [size]="17" />
            <input type="search" [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Find a class, section or teacher" aria-label="Find a class, section or teacher" />
          </label>
          <div class="seg" role="group" aria-label="View">
            <button type="button" [class.on]="view() === 'cards'" (click)="setView('cards')" aria-label="Cards"><app-icon name="grid" [size]="16" /> <span>Cards</span></button>
            <button type="button" [class.on]="view() === 'table'" (click)="setView('table')" aria-label="Table"><app-icon name="list" [size]="16" /> <span>Table</span></button>
          </div>
        </div>

        @if (focus()) {
          <div class="focus-note"><app-icon name="filter" [size]="14" /> Showing only {{ focusLabel() }} <button type="button" (click)="focus.set('')">Show all</button></div>
        }

        @if (!list().length) {
          <div class="empty">
            <app-icon name="classes" [size]="34" />
            @if (O.classes.length) { <h3>Nothing matches “{{ q() }}”</h3><p>Try a class name like “5” or a teacher’s name.</p> }
            @else { <h3>No classes yet</h3><p>Add your first class and its sections to get started.</p><a *appHasPermission="'class:create'" routerLink="/classes/new" class="btn btn-primary"><app-icon name="plus" [size]="16" /> Add class</a> }
          </div>
        } @else if (view() === 'cards') {
          <div class="grid">
            @for (c of list(); track c._id) {
              <article class="card">
                <header class="ch">
                  <span class="grade">{{ badge(c) }}</span>
                  <div class="cht"><h3>{{ c.name }}</h3><small>{{ c.sections.length }} {{ c.hasSections ? (c.sections.length === 1 ? 'section' : 'sections') : 'group' }}@if (c.roomNumber) { · Room {{ c.roomNumber }} }</small></div>
                  <div class="cnum"><b>{{ c.students | number }}</b><small>students</small></div>
                  <a *appHasPermission="'class:update'" class="icon-btn" [routerLink]="['/classes', c._id]" [attr.aria-label]="'Edit ' + c.name" title="Edit class and sections"><app-icon name="edit" [size]="15" /></a>
                </header>
                @for (s of c.sections; track s.name) {
                  <button type="button" class="sec" (click)="openSection(c, s)" [attr.aria-label]="'Open ' + c.name + ' ' + (s.name || '') ">
                    <span class="sn" [class.warn]="!s.classTeacher">{{ s.name || '–' }}</span>
                    <div class="smain">
                      <div class="srow">
                        @if (s.classTeacher) {
                          <span class="ct"><app-person-avatar [name]="s.classTeacher.name" [photo]="s.classTeacher.photo" [size]="22" /> {{ s.classTeacher.name }}</span>
                        } @else { <span class="ct none"><app-icon name="alert" [size]="13" /> No class teacher</span> }
                        <span class="cap" [class.over]="over(s)">{{ s.students }}<small>/{{ s.capacity || '–' }}</small></span>
                      </div>
                      <div class="srow2">
                        <div class="fill" [class.over]="over(s)"><i [style.width.%]="fill(s)"></i></div>
                        <span class="who" (click)="$event.stopPropagation()"><app-people-stack [groups]="groups(s)" [max]="3" [size]="22" title="Who can see this section" emptyText="No teachers" /></span>
                      </div>
                    </div>
                    <app-icon class="go" name="chevron-right" [size]="16" />
                  </button>
                }
              </article>
            }
          </div>
        } @else {
          <div class="table-wrap">
            <table class="tbl">
              <thead><tr><th>Class</th><th>Students</th><th>Class teacher</th><th>Subjects</th><th>Who can see</th><th></th></tr></thead>
              <tbody>
                @for (r of rows(); track r.c._id + r.s.name) {
                  <tr (click)="openSection(r.c, r.s)" tabindex="0" (keydown.enter)="openSection(r.c, r.s)">
                    <td><div class="cell-c"><span class="grade sm">{{ badge(r.c) }}</span><b>{{ r.c.name }}</b>@if (r.s.name) { <span class="pill">{{ r.s.name }}</span> }</div></td>
                    <td class="w-st"><div class="stc"><span [class.over]="over(r.s)">{{ r.s.students }}<small>/{{ r.s.capacity || '–' }}</small></span><div class="fill" [class.over]="over(r.s)"><i [style.width.%]="fill(r.s)"></i></div></div></td>
                    <td>@if (r.s.classTeacher) { <span class="ct"><app-person-avatar [name]="r.s.classTeacher.name" [photo]="r.s.classTeacher.photo" [size]="26" /> {{ r.s.classTeacher.name }}</span> } @else { <span class="ct none"><app-icon name="alert" [size]="13" /> None</span> }</td>
                    <td>@if (r.s.subjects.length) { <span [class.warnt]="r.s.missingSubjectTeachers">{{ r.s.subjects.length - r.s.missingSubjectTeachers }} of {{ r.s.subjects.length }} have a teacher</span> } @else { <span class="muted">No subjects yet</span> }</td>
                    <td (click)="$event.stopPropagation()"><app-people-stack [groups]="groups(r.s)" [max]="4" [size]="24" title="Who can see this section" emptyText="No teachers" /></td>
                    <td class="w-go"><app-icon name="chevron-right" [size]="16" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      } @else if (failed()) {
        <div class="empty"><app-icon name="alert" [size]="30" /><h3>Classes didn’t load</h3><p>Check your connection and try again.</p><button class="btn btn-primary" (click)="reload()">Try again</button></div>
      } @else {
        <div class="grid">@for (i of [1, 2, 3, 4, 5, 6]; track i) { <div class="card sk"></div> }</div>
      }
    </div>

    <!-- section panel -->
    <app-side-panel [open]="!!sel()" (closed)="closeSection()" width="560px" [title]="sel() ? sel()!.c.name + (sel()!.s.name ? ' · Section ' + sel()!.s.name : '') : ''" [subtitle]="panelSub()">
      @if (sel(); as S) {
        @let s = liveSection();
        @let lc = structure.classById(S.c._id) || S.c;
        @if (lc.sections.length > 1) {
          <div class="secsw" role="tablist" [attr.aria-label]="lc.name + ' sections'">
            @for (x of lc.sections; track x.name) {
              <button type="button" role="tab" [class.on]="x.name === S.s.name" [attr.aria-selected]="x.name === S.s.name" (click)="switchSection(lc, x)">
                <b>Section {{ x.name }}</b><small>{{ x.students }} students</small>
              </button>
            }
          </div>
        }
        <div class="stats">
          <div><b>{{ s.students }}</b><small>students</small><em>{{ s.boys }} boys · {{ s.girls }} girls</em></div>
          <div [class.bad]="over(s)"><b>{{ s.capacity || '–' }}</b><small>seats</small><em>{{ seatsText(s) }}</em></div>
          <div><b>{{ s.teacherCount }}</b><small>teachers</small><em>{{ s.subjects.length }} subjects</em></div>
        </div>

        <div class="access">
          <div class="acc-t"><app-icon name="eye" [size]="16" /><div><b>Who can see this section</b><small>Its teachers, the families of its students, and the school office.</small></div></div>
          <app-people-stack [groups]="groups(s)" [max]="7" [size]="30" title="Who can see this section" label="Show everyone" footnote="Teachers see the classes they teach. Parents only see their own children." />
        </div>

        <div class="tabs" role="tablist">
          <button role="tab" [class.on]="tab() === 'teachers'" [attr.aria-selected]="tab() === 'teachers'" (click)="tab.set('teachers')"><app-icon name="teacher" [size]="15" /> Teachers</button>
          <button role="tab" [class.on]="tab() === 'students'" [attr.aria-selected]="tab() === 'students'" (click)="openStudents()"><app-icon name="students" [size]="15" /> Students <span class="tc">{{ s.students }}</span></button>
        </div>

        @if (tab() === 'teachers') {
          <h4 class="sub">Class teacher</h4>
          <div class="slot" [class.empty-slot]="!s.classTeacher">
            @if (editing() === 'ct') {
              <app-teacher-picker [currentId]="s.classTeacher?._id || ''" [clearable]="!!s.classTeacher" clearLabel="Remove class teacher" [autofocus]="true" (picked)="pickClassTeacher($event)" />
              <button type="button" class="link" (click)="editing.set('')">Cancel</button>
            } @else if (s.classTeacher) {
              <app-person-avatar [name]="s.classTeacher.name" [photo]="s.classTeacher.photo" [size]="40" />
              <div class="who-t"><b>{{ s.classTeacher.name }}</b><small>Looks after this section: attendance, notices and parents</small></div>
              @if (canEdit) { <button type="button" class="btn btn-ghost btn-sm" (click)="editing.set('ct')">Change</button> }
            } @else {
              <span class="nob"><app-icon name="user-plus" [size]="18" /></span>
              <div class="who-t"><b>No class teacher yet</b><small>Choose who looks after this section.</small></div>
              @if (canEdit) { <button type="button" class="btn btn-primary btn-sm" (click)="editing.set('ct')">Choose</button> }
            }
          </div>

          <h4 class="sub">Subjects and who teaches them</h4>
          @if (!s.subjects.length && editing() !== 'add') { <p class="muted small">No subjects yet. Add the subjects taught in this section and pick a teacher for each.</p> }
          <div class="subs">
            @for (r of s.subjects; track r.subject._id) {
              <div class="subrow" [class.missing]="!r.teacher">
                <span class="sbadge">{{ r.subject.code || r.subject.name.slice(0, 3).toUpperCase() }}</span>
                <div class="sname"><b>{{ r.subject.name }}</b>
                  @if (editing() !== r.subject._id) {
                    @if (r.teacher) { <span class="tch"><app-person-avatar [name]="r.teacher.name" [photo]="r.teacher.photo" [size]="20" /> {{ r.teacher.name }}</span> }
                    @else { <span class="tch none"><app-icon name="alert" [size]="12" /> No teacher yet</span> }
                  }
                </div>
                @if (editing() === r.subject._id) {
                  <div class="inline-pick">
                    <app-teacher-picker [preferSubjectId]="r.subject._id" [preferLabel]="'Already teach ' + r.subject.name" [currentId]="r.teacher?._id || ''" [clearable]="!!r.teacher" clearLabel="Nobody teaches this here" [autofocus]="true" (picked)="pickSubjectTeacher(r.subject._id, $event)" />
                    <button type="button" class="link" (click)="editing.set('')">Cancel</button>
                  </div>
                } @else if (canEdit) {
                  <button type="button" class="btn btn-ghost btn-sm" (click)="editing.set(r.subject._id)">{{ r.teacher ? 'Change' : 'Choose' }}</button>
                }
              </div>
            }
          </div>
          @if (canEdit) {
            @if (editing() === 'add') {
              <div class="addsub">
                <select class="form-select" [ngModel]="newSubject()" (ngModelChange)="newSubject.set($event)" aria-label="Subject to add">
                  <option value="">Pick a subject…</option>
                  @for (x of freeSubjects(); track x._id) { <option [value]="x._id">{{ x.name }}</option> }
                </select>
                @if (newSubject()) { <app-teacher-picker [preferSubjectId]="newSubject()" preferLabel="Already teach this subject" placeholder="Who teaches it here?" [autofocus]="true" (picked)="pickSubjectTeacher(newSubject(), $event)" /> }
                <button type="button" class="link" (click)="editing.set(''); newSubject.set('')">Cancel</button>
              </div>
            } @else if (freeSubjects().length) {
              <button type="button" class="btn btn-ghost btn-sm addbtn" (click)="editing.set('add')"><app-icon name="plus" [size]="15" /> Add a subject</button>
            }
          }
        } @else {
          <label class="search sm">
            <app-icon name="search" [size]="15" />
            <input type="search" [ngModel]="sq()" (ngModelChange)="searchStudents($event)" placeholder="Search in this section" aria-label="Search students in this section" />
          </label>
          <div class="stl">
            @for (st of students(); track st._id) {
              <a class="str" [routerLink]="['/students']" [queryParams]="{ classId: S.c._id, section: S.s.name || null, open: st._id }">
                <app-person-avatar [name]="st.firstName + ' ' + st.lastName" [photo]="st.photo" [size]="32" [dot]="st.status === 'active' ? '' : 'off'" />
                <div><b>{{ st.firstName }} {{ st.lastName }}</b><small>Roll {{ st.rollNumber || '–' }} · {{ st.admissionNumber }}</small></div>
                <app-icon name="chevron-right" [size]="15" />
              </a>
            } @empty {
              @if (!stBusy()) { <p class="muted small pad">{{ sq() ? 'Nobody matches “' + sq() + '”.' : 'No students in this section in ' + (year.viewing()?.name || 'this year') + '.' }}</p> }
            }
            @if (stBusy()) { @for (i of [1, 2, 3]; track i) { <div class="str sk-row"></div> } }
          </div>
          @if (students().length < stTotal() && !stBusy()) { <button type="button" class="btn btn-ghost btn-sm more" (click)="moreStudents()">Show more ({{ stTotal() - students().length }} left)</button> }
        }
      }
      <div panel-foot>
        @if (sel(); as S) {
          <a *appHasPermission="'student:view'" class="btn btn-secondary btn-sm" [routerLink]="['/students']" [queryParams]="{ classId: S.c._id, section: S.s.name || null }"><app-icon name="students" [size]="15" /> All students</a>
          <a *appHasPermission="'attendance:view'" class="btn btn-ghost btn-sm" [routerLink]="['/attendance']" [queryParams]="{ classId: S.c._id, section: S.s.name || null }"><app-icon name="attendance" [size]="15" /> Attendance</a>
          <a *appHasPermission="'timetable:view'" class="btn btn-ghost btn-sm" [routerLink]="['/timetable']" [queryParams]="{ classId: S.c._id, section: S.s.name || null }"><app-icon name="calendar" [size]="15" /> Timetable</a>
          <a *appHasPermission="'exam:view'" class="btn btn-ghost btn-sm" [routerLink]="['/exams']" [queryParams]="{ classId: S.c._id, section: S.s.name || null }"><app-icon name="exam" [size]="15" /> Exams</a>
          <a *appHasPermission="'result:view'" class="btn btn-ghost btn-sm" [routerLink]="['/results']" [queryParams]="{ classId: S.c._id, section: S.s.name || null }"><app-icon name="results" [size]="15" /> Results</a>
          <a *appHasPermission="'class:update'" class="btn btn-ghost btn-sm" [routerLink]="['/classes', S.c._id]"><app-icon name="edit" [size]="15" /> Edit class</a>
        }
      </div>
    </app-side-panel>
  `,
  styles: [`
    .newyear { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px 16px; margin-bottom: 14px; border-radius: 16px; background: var(--brand-soft); border: 1px solid color-mix(in srgb, var(--brand) 30%, var(--border-light)); }
    .newyear > app-icon { color: var(--brand); flex-shrink: 0; } .newyear div { flex: 1; min-width: 220px; } .newyear b { display: block; } .newyear span { font-size: 13.5px; color: var(--text-secondary); }
    .secsw { display: flex; gap: 6px; padding: 4px; margin-bottom: 14px; border-radius: 14px; background: var(--bg-muted); overflow-x: auto; scrollbar-width: none; }
    .secsw::-webkit-scrollbar { display: none; }
    .secsw button { flex: 1 0 auto; min-width: 92px; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; padding: 8px 12px; border: 0; border-radius: 10px; background: none; font: inherit; color: var(--text-secondary); cursor: pointer; text-align: left; }
    .secsw button b { font-size: 14px; } .secsw button small { font-size: 12px; color: var(--text-muted); }
    .secsw button.on { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .secsw button.on b { color: var(--brand); }
    .secsw button:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
    .page { display: flex; flex-direction: column; gap: 16px; }
    .top { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: clamp(24px, 3vw, 30px); letter-spacing: -.02em; }
    .sum { margin: 4px 0 0; color: var(--text-muted); font-size: 14.5px; }
    .top-act { display: flex; gap: 8px; }
    .health { display: flex; flex-wrap: wrap; gap: 8px; }
    .hc { display: inline-flex; align-items: center; gap: 8px; padding: 9px 14px; border-radius: 999px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); font: inherit; font-size: 13.5px; font-weight: 600; color: var(--success-base); cursor: pointer; text-decoration: none; }
    .hc:disabled { cursor: default; }
    .hc.bad { color: var(--text-primary); border-color: color-mix(in srgb, var(--warning-base) 40%, var(--border-light)); background: color-mix(in srgb, var(--warning-base) 8%, var(--bg-surface-solid)); }
    .hc.bad app-icon { color: var(--warning-base); }
    .hc.on { background: var(--warning-base); color: #1f1300; border-color: var(--warning-base); } .hc.on app-icon { color: inherit; }
    .hc:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .bar { display: flex; gap: 10px; align-items: center; }
    .search { flex: 1; display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border-color); background: var(--bg-surface-solid); color: var(--text-muted); }
    .search:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent); }
    .search input { flex: 1; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px; color: var(--text-primary); min-width: 0; }
    .search.sm { height: 40px; margin-bottom: 10px; } .search.sm input { font-size: 14px; }
    .seg { display: inline-flex; padding: 4px; border-radius: 12px; background: var(--bg-muted); gap: 2px; }
    .seg button { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; padding: 8px 12px; border-radius: 9px; font: inherit; font-size: 13.5px; font-weight: 650; color: var(--text-muted); cursor: pointer; }
    .seg button.on { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .focus-note { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--text-secondary); }
    .focus-note button { border: 0; background: none; color: var(--brand); font-weight: 700; cursor: pointer; font: inherit; font-size: 13.5px; }

    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 14px; }
    .card { border-radius: 20px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-sm); overflow: hidden; }
    .card.sk { height: 210px; animation: pulse 1.2s ease-in-out infinite alternate; } @keyframes pulse { to { opacity: .5; } }
    .ch { display: flex; align-items: center; gap: 12px; padding: 14px 14px 10px 16px; }
    .grade { width: 42px; height: 42px; border-radius: 13px; display: grid; place-items: center; font-weight: 800; font-size: 15px; color: var(--brand); background: var(--brand-soft); flex-shrink: 0; }
    .grade.sm { width: 30px; height: 30px; border-radius: 9px; font-size: 12.5px; }
    .cht { flex: 1; min-width: 0; } .cht h3 { margin: 0; font-size: 17px; } .cht small { color: var(--text-muted); font-size: 12.5px; }
    .cnum { text-align: right; } .cnum b { display: block; font-size: 18px; line-height: 1.1; } .cnum small { color: var(--text-muted); font-size: 11.5px; }
    .icon-btn { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--text-muted); } .icon-btn:hover { background: var(--bg-muted); color: var(--text-primary); }
    .sec { width: 100%; display: flex; align-items: center; gap: 12px; padding: 11px 14px 11px 16px; border: 0; border-top: 1px solid var(--border-light); background: none; text-align: left; font: inherit; color: inherit; cursor: pointer; }
    .sec:hover { background: color-mix(in srgb, var(--brand) 5%, transparent); } .sec:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
    .sn { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 13px; background: var(--bg-muted); color: var(--text-secondary); flex-shrink: 0; }
    .sn.warn { background: color-mix(in srgb, var(--warning-base) 18%, transparent); color: var(--warning-base); }
    .smain { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
    .srow { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .ct { display: inline-flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 600; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ct.none { color: var(--warning-base); font-weight: 650; }
    .cap { font-weight: 750; font-size: 13.5px; } .cap small { color: var(--text-muted); font-weight: 600; } .cap.over, .over { color: var(--danger-base); }
    .fill { height: 6px; border-radius: 4px; background: var(--bg-muted); overflow: hidden; } .fill i { display: block; height: 100%; border-radius: 4px; background: var(--brand); }
    .fill.over i { background: var(--danger-base); }
    .srow2 { display: flex; align-items: center; gap: 10px; } .srow2 .fill { flex: 1; }
    .who { flex-shrink: 0; } .go { color: var(--text-muted); flex-shrink: 0; }

    .table-wrap { overflow: auto; border-radius: 18px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); }
    .tbl { width: 100%; border-collapse: collapse; font-size: 14px; }
    .tbl th { text-align: left; font-size: 12px; font-weight: 700; color: var(--text-muted); padding: 12px 14px; background: var(--bg-surface); border-bottom: 1px solid var(--border-light); position: sticky; top: 0; }
    .tbl td { padding: 10px 14px; border-bottom: 1px solid var(--border-light); vertical-align: middle; }
    .tbl tr { cursor: pointer; } .tbl tbody tr:hover { background: color-mix(in srgb, var(--brand) 5%, transparent); } .tbl tr:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
    .cell-c { display: flex; align-items: center; gap: 10px; white-space: nowrap; }
    .pill { padding: 2px 9px; border-radius: 999px; background: var(--bg-muted); font-weight: 750; font-size: 12.5px; }
    .w-st { min-width: 130px; } .stc { display: flex; flex-direction: column; gap: 5px; } .stc span { font-weight: 700; } .stc small { color: var(--text-muted); }
    .w-go { width: 30px; color: var(--text-muted); }
    .warnt { color: var(--warning-base); font-weight: 650; } .muted { color: var(--text-muted); } .small { font-size: 13.5px; } .pad { padding: 8px 4px; }

    .empty { text-align: center; padding: 60px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); }
    .empty h3 { color: var(--text-primary); margin: 12px 0 4px; } .empty p { margin: 0 0 16px; }

    /* panel */
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
    .stats div { padding: 12px; border-radius: 14px; background: var(--bg-muted); display: flex; flex-direction: column; }
    .stats b { font-size: 22px; line-height: 1.1; } .stats small { font-size: 12px; color: var(--text-muted); font-weight: 650; } .stats em { font-style: normal; font-size: 12px; color: var(--text-secondary); margin-top: 4px; }
    .stats div.bad { background: color-mix(in srgb, var(--danger-base) 10%, transparent); } .stats div.bad em { color: var(--danger-base); font-weight: 650; }
    .access { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 12px 14px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--brand) 25%, var(--border-light)); background: color-mix(in srgb, var(--brand) 5%, transparent); margin-bottom: 16px; }
    .acc-t { display: flex; gap: 10px; align-items: flex-start; color: var(--brand); } .acc-t b { display: block; color: var(--text-primary); font-size: 14px; } .acc-t small { color: var(--text-muted); font-size: 12.5px; }
    .tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--border-light); margin-bottom: 14px; }
    .tabs button { display: inline-flex; align-items: center; gap: 7px; border: 0; background: none; padding: 10px 12px; font: inherit; font-weight: 650; font-size: 14px; color: var(--text-muted); cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
    .tabs button.on { color: var(--text-primary); border-color: var(--brand); }
    .tc { font-size: 11.5px; padding: 1px 7px; border-radius: 999px; background: var(--bg-muted); }
    .sub { margin: 4px 0 8px; font-size: 13px; color: var(--text-muted); font-weight: 700; }
    .slot { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 14px; border: 1px solid var(--border-light); margin-bottom: 18px; flex-wrap: wrap; }
    .slot app-teacher-picker { flex: 1; min-width: 220px; }
    .slot.empty-slot { border-style: dashed; border-color: color-mix(in srgb, var(--warning-base) 50%, var(--border-color)); }
    .who-t { flex: 1; min-width: 0; } .who-t b { display: block; font-size: 15px; } .who-t small { color: var(--text-muted); font-size: 12.5px; }
    .nob { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--warning-base) 15%, transparent); color: var(--warning-base); }
    .subs { display: flex; flex-direction: column; border: 1px solid var(--border-light); border-radius: 14px; overflow: visible; }
    .subs:empty { display: none; }
    .subrow { display: flex; align-items: center; gap: 12px; padding: 10px 12px; flex-wrap: wrap; } .subrow + .subrow { border-top: 1px solid var(--border-light); }
    .subrow.missing { background: color-mix(in srgb, var(--warning-base) 6%, transparent); }
    .sbadge { width: 42px; height: 32px; border-radius: 9px; display: grid; place-items: center; font-size: 11px; font-weight: 800; letter-spacing: .02em; background: var(--brand-soft); color: var(--brand); flex-shrink: 0; }
    .sname { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; } .sname b { font-size: 14px; }
    .tch { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary); } .tch.none { color: var(--warning-base); font-weight: 650; }
    .inline-pick { flex-basis: 100%; display: flex; gap: 8px; align-items: center; } .inline-pick app-teacher-picker { flex: 1; }
    .link { border: 0; background: none; color: var(--text-muted); font: inherit; font-size: 13px; font-weight: 650; cursor: pointer; padding: 6px; }
    .addsub { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; padding: 12px; border-radius: 14px; border: 1px dashed var(--border-color); }
    .addbtn { margin-top: 10px; }
    .stl { display: flex; flex-direction: column; }
    .str { display: flex; align-items: center; gap: 12px; padding: 9px 8px; border-radius: 12px; text-decoration: none; color: inherit; }
    .str:hover { background: var(--bg-muted); } .str div { flex: 1; min-width: 0; } .str b { display: block; font-size: 14px; } .str small { color: var(--text-muted); font-size: 12.5px; }
    .str app-icon { color: var(--text-muted); }
    .sk-row { height: 50px; background: var(--bg-muted); margin: 4px 0; animation: pulse 1.2s infinite alternate; }
    .more { margin-top: 8px; width: 100%; justify-content: center; }

    @media (max-width: 700px) {
      .top-act .btn-ghost { display: none; }
      .seg { display: none; }
      .health { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; } .hc { flex-shrink: 0; }
      .grid { grid-template-columns: 1fr; }
      .stats b { font-size: 19px; }
    }
  `],
})
export class ClassListComponent implements OnInit {
  readonly year = inject(ViewingYearService);
  /** the year the page last loaded for ('' until the years are known: then the first known year reloads the page) */
  private yearSeen = this.year.id();
  /** another academic year chosen in the top bar: show that year's classes */
  private yearWatch = effect(() => {
    const y = this.year.id();
    if (!y || y === this.yearSeen) return;
    this.yearSeen = y;
    untracked(() => { this.sel.set(null); this.reload(true); });
  });
  readonly structure = inject(SchoolStructureService);
  private ctx = inject(ClassContextService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly o = this.structure.overview;
  readonly failed = signal(false);
  readonly q = signal('');
  readonly focus = signal<Focus>('');
  readonly view = signal<View>((localStorage.getItem('classes.view') as View) || 'cards');
  readonly sel = signal<{ c: SClass; s: SSection } | null>(null);
  readonly tab = signal<'teachers' | 'students'>('teachers');
  readonly editing = signal<string>('');
  readonly newSubject = signal('');
  readonly students = signal<any[]>([]);
  readonly stTotal = signal(0);
  readonly stBusy = signal(false);
  readonly sq = signal('');
  private stPage = 1;
  private sqTimer: any;
  canEdit = false;

  readonly list = computed(() => {
    const O = this.o(); if (!O) return [];
    const q = this.q().trim().toLowerCase();
    const f = this.focus();
    return O.classes.map(c => {
      const nameHit = !q || c.name.toLowerCase().includes(q) || String(c.grade) === q;
      const sections = c.sections.filter(s => {
        if (f === 'over' && !this.over(s)) return false;
        if (f === 'noct' && s.classTeacher) return false;
        if (f === 'nosub' && !s.missingSubjectTeachers) return false;
        if (nameHit) return true;
        return `${c.name} ${s.name}`.toLowerCase().includes(q) || (s.classTeacher?.name || '').toLowerCase().includes(q)
          || s.subjects.some(r => (r.teacher?.name || '').toLowerCase().includes(q) || r.subject.name.toLowerCase().includes(q));
      });
      return { ...c, sections };
    }).filter(c => c.sections.length);
  });
  readonly rows = computed(() => this.list().flatMap(c => c.sections.map(s => ({ c, s }))));
  readonly liveSection = computed(() => {
    const cur = this.sel(); if (!cur) return null as any;
    return this.structure.section(cur.c._id, cur.s.name) || cur.s;
  });
  readonly freeSubjects = computed(() => {
    const s = this.liveSection(); const O = this.o(); if (!s || !O) return [];
    const used = new Set(s.subjects.map((r: any) => r.subject._id));
    return O.subjects.filter(x => !used.has(x._id));
  });

  ngOnInit(): void {
    this.canEdit = this.auth.hasPermission('class:update');
    if (window.innerWidth < 700) this.view.set('cards');
    this.reload(true);
  }

  reload(force = false): void {
    this.failed.set(false);
    this.structure.load(force).subscribe(o => {
      if (!o) { this.failed.set(true); return; }
      const qp = this.route.snapshot.queryParamMap;
      const cid = qp.get('classId');
      if (cid && !this.sel()) { const c = o.classes.find(x => x._id === cid); const s = c?.sections.find(x => x.name === (qp.get('section') || '')) || c?.sections[0]; if (c && s) this.openSection(c, s); }
    });
  }

  setView(v: View): void { this.view.set(v); localStorage.setItem('classes.view', v); }
  toggleFocus(f: Focus): void { this.focus.set(this.focus() === f ? '' : f); }
  focusLabel(): string { return { over: 'sections over capacity', noct: 'sections without a class teacher', nosub: 'sections with subjects that need a teacher', '': '' }[this.focus()]; }

  badge(c: SClass): string {
    const m = c.name.match(/\d+/); if (m) return m[0];
    return c.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || '·';
  }
  over(s: SSection): boolean { return !!s.capacity && s.students > s.capacity; }
  fill(s: SSection): number { return s.capacity ? Math.min(100, Math.round((s.students / s.capacity) * 100)) : (s.students ? 100 : 0); }
  seatsText(s: SSection): string {
    if (!s.capacity) return 'No limit set';
    const d = s.capacity - s.students;
    return d >= 0 ? `${d} free` : `${-d} over`;
  }
  groups(s: SSection) { return this.structure.sectionGroups(s, this.o()?.staff); }
  panelSub(): string {
    const cur = this.sel(); if (!cur) return '';
    return [cur.c.roomNumber ? `Room ${cur.c.roomNumber}` : '', this.o()?.academicYear?.name || ''].filter(Boolean).join(' · ');
  }

  openSection(c: SClass, s: SSection): void {
    this.sel.set({ c, s }); this.ctx.set(c._id, s.name); this.tab.set('teachers'); this.editing.set(''); this.newSubject.set('');
    this.students.set([]); this.stTotal.set(0); this.sq.set('');
    this.router.navigate([], { queryParams: { classId: c._id, section: s.name || null }, replaceUrl: true });
  }
  /** Move to another section of the same class and stay on the same tab. */
  switchSection(c: SClass, s: SSection): void {
    const t = this.tab(); this.openSection(c, s);
    if (t === 'students') this.openStudents();
  }
  closeSection(): void { this.sel.set(null); this.router.navigate([], { queryParams: {}, replaceUrl: true }); }

  pickClassTeacher(t: PickedTeacher | null): void {
    const cur = this.sel(); if (!cur) return;
    this.editing.set('');
    this.structure.setClassTeacher(cur.c._id, cur.s.key, t?._id || null).subscribe({
      next: () => { this.toast.success(t ? `${t.name} is now the class teacher` : 'Class teacher removed'); this.reload(true); },
      error: (e) => this.toast.error(e?.error?.message || 'Could not save'),
    });
  }
  pickSubjectTeacher(subjectId: string, t: PickedTeacher | null): void {
    const cur = this.sel(); if (!cur || !subjectId) return;
    const name = this.o()?.subjects.find(x => x._id === subjectId)?.name || 'Subject';
    this.editing.set(''); this.newSubject.set('');
    this.structure.setSubjectTeacher(cur.c._id, cur.s.key, subjectId, t?._id || null).subscribe({
      next: () => { this.toast.success(t ? `${t.name} teaches ${name} here` : `${name} has no teacher here now`); this.reload(true); },
      error: (e) => this.toast.error(e?.error?.message || 'Could not save'),
    });
  }

  openStudents(): void { this.tab.set('students'); if (!this.students().length) { this.stPage = 1; this.fetchStudents(); } }
  searchStudents(v: string): void { this.sq.set(v); clearTimeout(this.sqTimer); this.sqTimer = setTimeout(() => { this.stPage = 1; this.students.set([]); this.fetchStudents(); }, 250); }
  moreStudents(): void { this.stPage++; this.fetchStudents(); }
  private fetchStudents(): void {
    const cur = this.sel(); if (!cur) return;
    this.stBusy.set(true);
    // the students in this section in the year being viewed (in another year: whoever was there, whatever their status today)
    const p: any = { classId: cur.c._id, page: this.stPage, limit: 30, sortBy: 'rollNumber', ...this.year.params(), ...(this.year.other() ? {} : { status: 'active' }) };
    if (cur.s.name) p.section = cur.s.name;
    if (this.sq().trim()) p.search = this.sq().trim();
    this.api.get<any>('/students', p).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.students.update(a => [...a, ...(d?.data || [])]); this.stTotal.set(d?.total || 0); this.stBusy.set(false); },
      error: () => this.stBusy.set(false),
    });
  }
}
