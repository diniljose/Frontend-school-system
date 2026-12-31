import { AfterViewInit, Component, ElementRef, OnInit, ViewChild, computed, inject, signal, effect, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ViewingYearService } from '../../core/services/viewing-year.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { SchoolStructureService } from '../../core/services/school-structure.service';
import { ClassContextService } from '../../core/services/class-context.service';
import { PlatformPlanService } from '../../core/services/platform-plan.service';
import { forkJoin } from 'rxjs';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { PeopleStackComponent, StackGroup } from '../../shared/components/people-stack.component';
import { FamilyBoxComponent } from '../../shared/components/family-box.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { SmartCellDirective, SmartColumn, SmartTableComponent } from '../../shared/components/smart-table.component';
import { StudentActionModalComponent, StudentActionOption } from './student-action-modal.component';

const STATUS: { value: string; label: string; tone: string }[] = [
  { value: 'active', label: 'Active', tone: 'ok' }, { value: 'inactive', label: 'Inactive', tone: 'off' },
  { value: 'pending_approval', label: 'Waiting for approval', tone: 'warn' }, { value: 'graduated', label: 'Graduated', tone: 'info' },
  { value: 'transferred_out', label: 'Left (transferred)', tone: 'off' }, { value: 'dropped', label: 'Left (withdrawn)', tone: 'off' },
  { value: 'suspended', label: 'Suspended', tone: 'bad' }, { value: 'rejected', label: 'Rejected', tone: 'bad' },
];

/**
 * Students for schools of any size: pick a class (and section) from the strip, search by anything,
 * see the list as cards or a table. Click someone to see them, their family and who can see them.
 */
@Component({
  selector: 'app-student-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HasPermissionDirective, IconComponent, PersonAvatarComponent, PeopleStackComponent, SidePanelComponent, SmartTableComponent, SmartCellDirective, StudentActionModalComponent, FamilyBoxComponent],
  template: `
    <div class="page">
      <header class="top">
        <div>
          <h1>Students</h1>
          <p class="sum">{{ headline() }}</p>
        </div>
        <div class="top-act">
          <a *appHasPermission="'student:approve'" routerLink="/pending-students" class="btn btn-ghost"><app-icon name="user-check" [size]="16" /> Waiting for approval</a>
          <a *appHasPermission="'student:create'" routerLink="/students/new" class="btn btn-primary"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add student</a>
        </div>
      </header>

      <!-- class strip -->
      <div class="railw" [class.l]="railL()" [class.r]="railR()">
      <button type="button" class="ra left" (click)="railBy(-1)" aria-label="Earlier classes" tabindex="-1"><app-icon name="chevron-left" [size]="18" /></button>
      <div class="rail" #rail role="tablist" aria-label="Class" (scroll)="railCheck()">
        <button type="button" role="tab" class="rc" [class.on]="!classId() && !noClass()" (click)="pickClass('')"><b>All classes</b><small>{{ (o()?.totals?.students ?? 0) | number }}</small></button>
        @for (c of o()?.classes || []; track c._id) {
          <button type="button" role="tab" class="rc" [class.on]="classId() === c._id" (click)="pickClass(c._id)" [attr.aria-selected]="classId() === c._id"><b>{{ c.name }}</b><small>{{ c.students }}</small></button>
        }
        @if (o()?.totals?.studentsWithoutClass) {
          <button type="button" class="rc warn" [class.on]="noClass()" (click)="pickNoClass()" [title]="'Active students who have no class in ' + (year.viewing()?.name || 'this year')"><b>Not placed in {{ year.viewing()?.name || 'a class' }}</b><small>{{ o()!.totals.studentsWithoutClass | number }}</small></button>
        }
      </div>
      <button type="button" class="ra right" (click)="railBy(1)" aria-label="More classes" tabindex="-1"><app-icon name="chevron-right" [size]="18" /></button>
      </div>

      @if (cls(); as C) {
        <div class="secbar">
          @if (C.hasSections) {
            <div class="secs" role="tablist" aria-label="Section">
              <button type="button" role="tab" [class.on]="!section()" (click)="pickSection('')">All sections</button>
              @for (s of C.sections; track s.name) {
                <button type="button" role="tab" [class.on]="section() === s.name" (click)="pickSection(s.name)">
                  <b>{{ s.name }}</b> <span>{{ s.students }}</span>
                </button>
              }
            </div>
          }
          @if (sec(); as S) {
            <div class="secinfo">
              @if (S.classTeacher) { <span class="ct"><app-person-avatar [name]="S.classTeacher.name" [photo]="S.classTeacher.photo" [size]="24" /> {{ S.classTeacher.name }} <small>class teacher</small></span> }
              @else { <span class="ct none"><app-icon name="alert" [size]="13" /> No class teacher</span> }
              <app-people-stack [groups]="secGroups()" [max]="5" [size]="26" [title]="'Who can see ' + C.name + (S.name ? ' ' + S.name : '')" label="Who can see" />
              <a class="link" [routerLink]="['/classes']" [queryParams]="{ classId: C._id, section: S.name || null }">Manage section</a>
            </div>
          }
          @if (links().length) {
            <div class="qlinks" role="group" [attr.aria-label]="'Open ' + C.name + (section() ? ' ' + section() : '') + ' in'">
              <span class="ql-t">Open {{ C.name }}{{ section() ? ' ' + section() : '' }} in</span>
              @for (l of links(); track l.label) {
                <a class="ql" [routerLink]="l.route" [queryParams]="l.q"><app-icon [name]="l.icon" [size]="15" /> {{ l.label }}</a>
              }
            </div>
          }
        </div>
      }

      <!-- search & filters -->
      <div class="bar">
        <label class="search">
          <app-icon name="search" [size]="17" />
          <input type="search" [ngModel]="q()" (ngModelChange)="onSearch($event)" placeholder="Search by name, admission no., roll no. or phone" aria-label="Search students" />
        </label>
        <select class="form-select stsel" [ngModel]="status()" (ngModelChange)="setP('status', $event)" aria-label="Status">
          <option value="">Any status</option>@for (s of statuses; track s.value) { <option [value]="s.value">{{ s.label }}</option> }
        </select>
        <button type="button" class="btn btn-ghost filt" [class.on]="showMore() || moreCount()" (click)="showMore.set(!showMore())" [attr.aria-expanded]="showMore()"><app-icon name="filter" [size]="16" /> <span>More</span> @if (moreCount()) { <span class="dotn">{{ moreCount() }}</span> }</button>
        <div class="seg vseg" role="group" aria-label="View">
          <button type="button" [class.on]="view() === 'list'" (click)="setView('list')" aria-label="Table"><app-icon name="list" [size]="16" /></button>
          <button type="button" [class.on]="view() === 'cards'" (click)="setView('cards')" aria-label="Cards"><app-icon name="grid" [size]="16" /></button>
        </div>
      </div>
      @if (showMore()) {
        <div class="filters">
          <label><span>Gender</span><select class="form-select" [ngModel]="gender()" (ngModelChange)="setP('gender', $event)"><option value="">Any</option><option value="male">Boys</option><option value="female">Girls</option><option value="other">Other</option></select></label>
          <label><span>School bus</span><select class="form-select" [ngModel]="transport()" (ngModelChange)="setP('transport', $event)"><option value="">Any</option><option value="yes">Uses the bus</option><option value="no">Doesn’t use the bus</option></select></label>
          <label><span>Sort by</span><select class="form-select" [ngModel]="sortBy()" (ngModelChange)="setP('sortBy', $event)"><option value="name">Name</option><option value="rollNumber">Roll number</option><option value="admissionNumber">Admission number</option><option value="createdAt">Newest admissions</option></select></label>
          @if (moreCount()) { <button type="button" class="link" (click)="clearMore()">Clear</button> }
        </div>
      }

      @if (noClass()) {
        <div class="np-note" role="note">
          <app-icon name="info" [size]="18" />
          <div>
            <b>{{ (o()?.totals?.studentsWithoutClass ?? 0) | number }} active student{{ o()?.totals?.studentsWithoutClass === 1 ? ' has' : 's have' }} no class in {{ year.viewing()?.name || 'this year' }}.</b>
            Each row says why. Tick students and choose <b>Place in a class</b> from “Do something…”, or move whole classes up in <a routerLink="/promotions">Promotions</a>.
            @if (npKinds(); as K) {
              <div class="npk" role="group" aria-label="Show only">
                <button type="button" [class.on]="npKind() === 'new'" (click)="pickKind('new')" [disabled]="!K.new"><b>{{ K.new | number }}</b> new, never had a class</button>
                <button type="button" [class.on]="npKind() === 'earlier'" (click)="pickKind('earlier')" [disabled]="!K.earlier"><b>{{ K.earlier | number }}</b> had a class last year, not moved up yet</button>
                <button type="button" [class.on]="npKind() === 'later'" (click)="pickKind('later')" [disabled]="!K.later"><b>{{ K.later | number }}</b> placed only for a later year</button>
              </div>
            }
          </div>
        </div>
      }

      @if (view() === 'list') {
        <app-smart-table #table endpoint="/students" storageKey="students.v2" [columns]="columns" [params]="params()" [showSearch]="false" [selectable]="canBulk"
          exportName="students" emptyIcon="students" [emptyTitle]="q() ? 'Nobody matches “' + q() + '”' : 'No students here yet'" emptyText="Try another class, status or search." (rowClick)="open($event)" (loaded)="onLoaded($event)">
          <span lead class="count">{{ shownTotal() | number }} {{ shownTotal() === 1 ? 'student' : 'students' }}</span>
          <ng-template appCell="student" let-r>
            <div class="pc"><app-person-avatar [name]="r.firstName + ' ' + r.lastName" [photo]="r.photo" [size]="34" [dot]="dotOf(r.status)" /><div><b>{{ r.firstName }} {{ r.lastName }}</b><small>{{ r.admissionNumber }}</small></div></div>
          </ng-template>
          <ng-template appCell="class" let-r>
            @if (r.notPlaced) { <span [class]="'why ' + r.notPlaced.kind">{{ r.notPlaced.text }}</span> }
            @else if (r.currentClass) { <span class="clp">{{ r.currentClass?.name || 'Class' }}@if (r.currentSection) { <i>{{ r.currentSection }}</i> }</span> } @else { <span class="muted">No class</span> }
          </ng-template>
          <ng-template appCell="parents" let-r>
            @if (r.parents?.length) { <span class="par">{{ r.parents[0].firstName }} {{ r.parents[0].lastName }} @if (r.parents[0].phone) { <small>{{ r.parents[0].phone }}</small> }</span> } @else { <span class="muted">—</span> }
          </ng-template>
          <ng-template appCell="who" let-r>
            <span class="whoc" (click)="$event.stopPropagation()"><app-people-stack [groups]="groupsFor(r)" [max]="3" [size]="24" [title]="'Who can see ' + r.firstName" emptyText="No teachers" /></span>
          </ng-template>
          <div bulk class="bulk">
            <select class="form-select form-select-sm" [ngModel]="''" (ngModelChange)="bulk($event)" aria-label="Do something with the selected students">
              <option value="">Do something…</option>
              @for (a of actions(); track a.action) { @if (a.action !== 'transfer_out') { <option [value]="a.action">{{ a.label }}</option> } }
            </select>
          </div>
        </app-smart-table>
      } @else if (grouped()) {
        <div class="cards-head"><span class="count">{{ groupTotal() | number }} {{ groupTotal() === 1 ? 'student' : 'students' }} in {{ groups().length }} {{ groups().length === 1 ? 'section' : 'sections' }}</span></div>
        @for (g of groups(); track g.name) {
          @let GS = sectionOf(g.name);
          <section class="sgrp">
            <header class="sgh">
              <span class="sgn">{{ g.name }}</span>
              <div class="sgt"><b>Section {{ g.name }}</b><small>{{ g.total }} {{ g.total === 1 ? 'student' : 'students' }}@if (GS?.classTeacher) { · {{ GS!.classTeacher!.name }} } @else { · no class teacher }</small></div>
              <span class="sgw"><app-people-stack [groups]="groupsOfSection(g.name)" [max]="4" [size]="24" [title]="'Who can see ' + cls()?.name + ' ' + g.name" /></span>
              <button type="button" class="btn btn-ghost btn-sm" (click)="pickSection(g.name)">Open section <app-icon name="chevron-right" [size]="14" /></button>
            </header>
            @if (g.loading && !g.rows.length) {
              <div class="grid">@for (i of [1, 2, 3, 4]; track i) { <div class="sc sk"></div> }</div>
            } @else if (!g.rows.length) {
              <p class="muted small sgempty">{{ q() ? 'Nobody in this section matches.' : 'No students in this section yet.' }}</p>
            } @else {
              <div class="grid">
                @for (r of g.rows; track r._id) { <ng-container *ngTemplateOutlet="scard; context: { $implicit: r }" /> }
              </div>
              @if (g.total > g.rows.length) { <button type="button" class="btn btn-ghost btn-sm more" (click)="pickSection(g.name)">Show all {{ g.total }} in section {{ g.name }}</button> }
            }
          </section>
        }
      } @else {
        <div class="cards-head"><span class="count">{{ cTotal() | number }} {{ cTotal() === 1 ? 'student' : 'students' }}</span></div>
        @if (cLoading() && !cRows().length) {
          <div class="grid">@for (i of [1, 2, 3, 4, 5, 6, 7, 8]; track i) { <div class="sc sk"></div> }</div>
        } @else if (!cRows().length) {
          <div class="empty"><app-icon name="students" [size]="32" /><h3>{{ q() ? 'Nobody matches “' + q() + '”' : 'No students here yet' }}</h3><p>Try another class, status or search.</p></div>
        } @else {
          <div class="grid" [class.dim]="cLoading()">
            @for (r of cRows(); track r._id) { <ng-container *ngTemplateOutlet="scard; context: { $implicit: r }" /> }
          </div>
          @if (cTotal() > cRows().length) { <button type="button" class="btn btn-secondary more" [disabled]="cLoading()" (click)="cMore()">{{ cLoading() ? 'Loading…' : 'Show more (' + (cTotal() - cRows().length | number) + ' left)' }}</button> }
        }
      }
    </div>

    <ng-template #scard let-r>
      <article class="sc" tabindex="0" (click)="open(r)" (keydown.enter)="open(r)">
                <div class="sch">
                  <app-person-avatar [name]="r.firstName + ' ' + r.lastName" [photo]="r.photo" [size]="46" [dot]="dotOf(r.status)" />
                  <div class="scn"><b>{{ r.firstName }} {{ r.lastName }}</b>@if (r.notPlaced) { <small [class]="'why ' + r.notPlaced.kind">{{ r.notPlaced.text }}</small> } @else { <small>{{ r.currentClass?.name || 'No class' }}{{ r.currentSection ? ' · ' + r.currentSection : '' }}{{ r.rollNumber ? ' · Roll ' + r.rollNumber : '' }}</small> }</div>
                </div>
                <div class="scf">
                  <span (click)="$event.stopPropagation()"><app-people-stack [groups]="groupsFor(r)" [max]="3" [size]="22" [title]="'Who can see ' + r.firstName" emptyText="No teachers" /></span>
                  @if (r.parents?.[0]?.phone) { <a class="cbtn" [href]="'tel:' + r.parents[0].phone" (click)="$event.stopPropagation()" [attr.aria-label]="'Call ' + r.firstName + '’s parent'" title="Call parent"><app-icon name="phone" [size]="15" /></a> }
                </div>
                @if (r.status !== 'active') { <span class="stb" [class]="'stb ' + dotOf(r.status)">{{ statusLabel(r.status) }}</span> }
              </article>
    </ng-template>

    <!-- student panel -->
    <app-side-panel [open]="!!cur()" (closed)="close()" width="540px">
      @if (cur(); as S) {
        <div panel-head class="ph">
          <app-person-avatar [name]="S.firstName + ' ' + S.lastName" [photo]="S.photo" [size]="58" [dot]="dotOf(S.status)" />
          <div><h2>{{ S.firstName }} {{ S.lastName }}</h2><p>{{ S.currentClass?.name || 'No class' }}{{ S.currentSection ? ' · Section ' + S.currentSection : '' }}{{ S.rollNumber ? ' · Roll ' + S.rollNumber : '' }}</p>
            <span class="stb inline" [class]="'stb inline ' + dotOf(S.status)">{{ statusLabel(S.status) }}</span></div>
        </div>
      }
      @if (cur(); as S) {
        @let P = primaryParent(S);
        @if (P?.phone) {
          <div class="contacts">
            <a class="btn btn-secondary btn-sm" [href]="'tel:' + P.phone"><app-icon name="phone" [size]="15" /> Call {{ P.relationship || 'parent' }}</a>
            <a class="btn btn-secondary btn-sm" [href]="'https://wa.me/' + digits(P.phone)" target="_blank" rel="noopener"><app-icon name="send" [size]="15" /> WhatsApp</a>
          </div>
        }

        <div class="access">
          <div class="acc-t"><app-icon name="eye" [size]="16" /><div><b>Who can see {{ S.firstName }}</b><small>{{ accessSummary() }}</small></div></div>
          @if (accessBusy()) { <span class="muted small">Checking…</span> }
          @else { <app-people-stack [groups]="accessGroups()" [max]="7" [size]="30" [title]="'Who can see ' + S.firstName" label="Show everyone" footnote="Teachers see the classes they teach. Parents only see their own children." /> }
        </div>

        <h4 class="sub">Family</h4>
        <app-family-box [studentId]="S._id" [studentName]="S.firstName" [lastName]="S.lastName" (changed)="familyChanged()" />

        <h4 class="sub">Details</h4>
        <dl class="facts">
          <div><dt>Admission no.</dt><dd>{{ S.admissionNumber || '—' }}</dd></div>
          <div><dt>Gender</dt><dd>{{ (S.gender | titlecase) || '—' }}</dd></div>
          <div><dt>Date of birth</dt><dd>{{ S.dateOfBirth ? (S.dateOfBirth | date:'d MMM y') : '—' }}</dd></div>
          <div><dt>Joined</dt><dd>{{ S.admissionDate ? (S.admissionDate | date:'d MMM y') : '—' }}</dd></div>
          <div><dt>Phone</dt><dd>{{ S.phone || '—' }}</dd></div>
          <div><dt>School bus</dt><dd>{{ S.transportInfo?.usesTransport ? 'Yes' : 'No' }}</dd></div>
        </dl>

        <h4 class="sub">School journey</h4>
        @if (journey(); as J) {
          @for (t of J.transfers; track t._id) {
            @if (t.status === 'pending') { <a class="jt" [routerLink]="['/transfers']" [queryParams]="{ open: t._id }"><app-icon name="shuffle" [size]="15" /> Leaving for {{ t.toSchool }} on {{ t.transferDate | date: 'd MMM y' }}</a> }
            @else { <div class="jt done"><app-icon name="shuffle" [size]="15" /> Left for {{ t.toSchool }} on {{ t.transferDate | date: 'd MMM y' }} · {{ t.tcNumber }}</div> }
          }
          @if (J.years.length) {
            <ol class="jy">
              @for (y of J.years; track y._id) {
                <li [class]="'jy-' + y.stage">
                  <div class="jyh"><b>{{ y.name }}</b><span>{{ y.stage === 'current' ? 'This year' : y.stage === 'next' ? 'Next year' : y.stage === 'past' ? 'Past' : '' }}</span></div>
                  @for (e of y.entries; track $index) {
                    <div class="je"><span class="jd" [class]="'jd ' + journeyTone(e, y.stage)"></span>
                      <div><b>{{ e.className }}{{ e.section ? ' ' + e.section : '' }}</b><small>{{ journeyText(e, y.stage) }}</small></div>
                    </div>
                  }
                </li>
              }
            </ol>
          } @else { <p class="muted small">No class in any year yet.</p> }
        } @else { <div class="sk-line"></div> }

        @if (canAct && actionGroups(S).length) {
          <h4 class="sub">Change something</h4>
          @for (g of actionGroups(S); track g.label) {
            <p class="ag">{{ g.label }}@if (g.hint) { <span> · {{ g.hint }} <a routerLink="/promotions">Promotions</a></span> }</p>
            <div class="acts">@for (a of g.items; track a.action) { <button type="button" class="act" [class.danger]="isDanger(a.action)" (click)="startAction(a, [S._id], S.firstName + ' ' + S.lastName)">{{ a.label }}</button> }</div>
          }
        }
      }
      <div panel-foot>
        @if (cur(); as S) {
          <a class="btn btn-secondary btn-sm" [routerLink]="['/students', S._id]"><app-icon name="user" [size]="15" /> Full profile</a>
          <a *appHasPermission="'student:update'" class="btn btn-ghost btn-sm" [routerLink]="['/students', S._id, 'edit']"><app-icon name="edit" [size]="15" /> Edit</a>
          <a class="btn btn-ghost btn-sm" [routerLink]="['/students', S._id, 'analytics']"><app-icon name="trending-up" [size]="15" /> Progress and career</a>
        }
      </div>
    </app-side-panel>

    <app-student-action-modal [action]="act()" [ids]="actIds()" [studentName]="actName()" [classes]="o()?.classes || []" [years]="years()" [currentYearId]="o()?.academicYear?._id || ''"
      (closed)="act.set(null)" (done)="afterAction()" />
  `,
  styles: [`
    .page { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
    .top { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: clamp(24px, 3vw, 30px); letter-spacing: -.02em; } .sum { margin: 4px 0 0; color: var(--text-muted); font-size: 14.5px; }
    .top-act { display: flex; gap: 8px; }
    .railw { position: relative; min-width: 0; }
    .rail { display: flex; gap: 8px; overflow-x: auto; padding: 2px 2px 6px; scroll-snap-type: x proximity; scrollbar-width: none; scroll-padding: 0 40px; }
    .rail::-webkit-scrollbar { display: none; }
    .ra { position: absolute; top: 4px; bottom: 10px; z-index: 2; width: 40px; border: 0; display: none; place-items: center; cursor: pointer; color: var(--text-primary); }
    .ra.left { left: 0; background: linear-gradient(90deg, var(--bg-body, var(--bg-surface)) 45%, transparent); justify-items: start; }
    .ra.right { right: 0; background: linear-gradient(270deg, var(--bg-body, var(--bg-surface)) 45%, transparent); justify-items: end; }
    .railw.l .ra.left, .railw.r .ra.right { display: grid; }
    .rc { flex-shrink: 0; scroll-snap-align: start; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-width: 84px; padding: 9px 14px; border-radius: 14px;
      border: 1px solid var(--border-light); background: var(--bg-surface-solid); font: inherit; cursor: pointer; text-align: left; color: var(--text-primary); }
    .rc b { font-size: 14px; white-space: nowrap; } .rc small { font-size: 12px; color: var(--text-muted); font-weight: 650; }
    .rc:hover { border-color: color-mix(in srgb, var(--brand) 40%, var(--border-light)); }
    .rc.on { background: var(--brand); border-color: var(--brand); color: var(--on-brand); } .rc.on small { color: inherit; opacity: .85; }
    .rc.warn small { color: var(--warning-base); } .rc:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .secbar { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 10px 12px; border-radius: 16px; background: var(--bg-surface); border: 1px solid var(--border-light); }
    .secs { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--bg-muted); flex-wrap: wrap; }
    .secs button { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; padding: 7px 12px; border-radius: 9px; font: inherit; font-size: 13.5px; font-weight: 650; color: var(--text-muted); cursor: pointer; }
    .secs button span { font-size: 12px; opacity: .8; } .secs button.on { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .secinfo { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; min-width: 0; }
    .qlinks { flex-basis: 100%; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding-top: 10px; border-top: 1px dashed var(--border-light); }
    .ql-t { font-size: 12.5px; font-weight: 650; color: var(--text-muted); margin-right: 4px; }
    .ql { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 650; text-decoration: none; color: var(--text-primary); background: var(--bg-surface-solid); border: 1px solid var(--border-light); }
    .ql:hover { border-color: var(--brand); color: var(--brand); } .ql app-icon { color: var(--brand); }
    .ct { display: inline-flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 650; } .ct small { color: var(--text-muted); font-weight: 600; } .ct.none { color: var(--warning-base); }
    .link { color: var(--brand); font-weight: 700; font-size: 13.5px; text-decoration: none; border: 0; background: none; cursor: pointer; font-family: inherit; } .link:hover { text-decoration: underline; }
    .bar { display: flex; gap: 10px; align-items: center; }
    .search { flex: 1; display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border-color); background: var(--bg-surface-solid); color: var(--text-muted); min-width: 0; }
    .search:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent); }
    .search input { flex: 1; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px; color: var(--text-primary); min-width: 0; }
    .stsel { width: auto; height: 46px; max-width: 200px; }
    .filt { height: 46px; } .filt.on { color: var(--brand); border-color: var(--brand); }
    .dotn { min-width: 18px; height: 18px; border-radius: 9px; display: inline-grid; place-items: center; font-size: 11px; font-weight: 800; background: var(--brand); color: var(--on-brand); }
    .seg { display: inline-flex; padding: 4px; border-radius: 12px; background: var(--bg-muted); gap: 2px; }
    .seg button { display: inline-grid; place-items: center; border: 0; background: none; width: 38px; height: 36px; border-radius: 9px; color: var(--text-muted); cursor: pointer; }
    .seg button.on { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .filters { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; align-items: end; padding: 14px; border-radius: 16px; background: var(--bg-surface); border: 1px solid var(--border-light); }
    .filters label { display: flex; flex-direction: column; gap: 5px; } .filters label span { font-size: 12.5px; font-weight: 650; color: var(--text-muted); }
    .count { font-weight: 700; color: var(--text-secondary); font-size: 14px; }
    .pc { display: flex; align-items: center; gap: 10px; min-width: 190px; } .pc > div { min-width: 0; } .pc b { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 240px; } .pc small { color: var(--text-muted); font-size: 12.5px; }
    .clp { display: inline-flex; align-items: center; gap: 6px; font-weight: 650; white-space: nowrap; } .clp i { font-style: normal; font-size: 12px; padding: 1px 8px; border-radius: 999px; background: var(--bg-muted); }
    .par { display: flex; flex-direction: column; font-size: 13.5px; white-space: nowrap; max-width: 190px; overflow: hidden; text-overflow: ellipsis; } .par small { color: var(--text-muted); }
    .whoc { display: inline-flex; min-width: 120px; }
    .muted { color: var(--text-muted); } .small { font-size: 13.5px; } .pad { padding: 4px 2px; margin: 0; }
    .np-note { display: flex; gap: 12px; align-items: flex-start; padding: 12px 16px; border-radius: 14px; margin-bottom: 12px; font-size: 13.5px; color: var(--text-secondary);
      background: color-mix(in srgb, var(--warning-base) 9%, transparent); border: 1px solid color-mix(in srgb, var(--warning-base) 28%, var(--border-light)); }
    .np-note app-icon { color: var(--warning-base); flex-shrink: 0; margin-top: 1px; } .np-note b { color: var(--text-primary); } .np-note a { color: var(--brand); font-weight: 650; }
    .npk { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .npk button { border: 1px solid var(--border-light); background: var(--bg-surface-solid); border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 13px; color: var(--text-secondary); cursor: pointer; }
    .npk button b { color: var(--text-primary); } .npk button.on { background: var(--brand); border-color: var(--brand); color: var(--on-brand); } .npk button.on b { color: inherit; }
    .npk button:disabled { opacity: .5; cursor: default; }
    .why { display: inline-block; font-size: 12.5px; font-weight: 600; line-height: 1.35; max-width: 260px; }
    .why.new { color: var(--brand); } .why.earlier { color: var(--warning-base); } .why.later { color: var(--text-muted); }
    .jt { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 12px; margin-bottom: 8px; font-size: 13.5px; font-weight: 650; text-decoration: none;
      background: color-mix(in srgb, var(--warning-base) 10%, transparent); color: var(--warning-base); } .jt.done { background: var(--bg-muted); color: var(--text-secondary); }
    .jy { list-style: none; margin: 0 0 6px; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    .jy > li { padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border-light); }
    .jy > li.jy-current { border-color: color-mix(in srgb, var(--brand) 35%, var(--border-light)); background: color-mix(in srgb, var(--brand) 4%, transparent); }
    .jyh { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; } .jyh b { font-size: 14px; } .jyh span { font-size: 12px; color: var(--text-muted); font-weight: 650; }
    .je { display: flex; gap: 10px; align-items: flex-start; padding: 3px 0; } .je b { display: block; font-size: 13.5px; } .je small { color: var(--text-muted); font-size: 12.5px; }
    .jd { width: 10px; height: 10px; border-radius: 50%; margin-top: 5px; flex-shrink: 0; background: var(--border-color); }
    .jd.now { background: var(--brand); } .jd.booked { background: transparent; border: 2px solid var(--brand); } .jd.good { background: var(--success-base); } .jd.warn { background: var(--warning-base); }
    .ag { margin: 8px 0 6px; font-size: 12.5px; font-weight: 700; color: var(--text-muted); } .ag span { font-weight: 500; } .ag a { color: var(--brand); font-weight: 650; }
    .sk-line { height: 60px; border-radius: 12px; background: var(--bg-muted); }
    .bulk { display: inline-flex; } .bulk select { min-width: 180px; }
    .cards-head { display: flex; justify-content: space-between; }
    .sgrp { display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: 20px; background: var(--bg-surface); border: 1px solid var(--border-light); }
    .sgh { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .sgn { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; font-weight: 800; font-size: 16px; background: var(--brand); color: var(--on-brand); flex-shrink: 0; }
    .sgt { flex: 1; min-width: 160px; } .sgt b { display: block; font-size: 15.5px; } .sgt small { color: var(--text-muted); font-size: 13px; }
    .sgempty { margin: 4px 0; } .sgrp .more { align-self: flex-start; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; transition: opacity .2s; } .dim { opacity: .55; }
    .sc { position: relative; display: flex; flex-direction: column; gap: 12px; padding: 14px; border-radius: 18px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-sm); cursor: pointer; }
    .sc:hover { border-color: color-mix(in srgb, var(--brand) 40%, var(--border-light)); } .sc:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .sc.sk { height: 118px; cursor: default; animation: pulse 1.2s ease-in-out infinite alternate; } @keyframes pulse { to { opacity: .5; } }
    .sch { display: flex; align-items: center; gap: 12px; } .scn { min-width: 0; } .scn b { display: block; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .scn small { color: var(--text-muted); font-size: 12.5px; }
    .scf { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 10px; border-top: 1px solid var(--border-light); }
    .cbtn { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--text-muted); border: 1px solid var(--border-light); flex-shrink: 0; } .cbtn:hover { color: var(--brand); border-color: var(--brand); }
    .stb { position: absolute; top: 12px; right: 12px; font-size: 11px; font-weight: 750; padding: 2px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); }
    .stb.inline { position: static; display: inline-block; margin-top: 6px; } .stb.ok { color: var(--success-base); background: color-mix(in srgb, var(--success-base) 12%, transparent); }
    .stb.warn { color: var(--warning-base); background: color-mix(in srgb, var(--warning-base) 14%, transparent); } .stb.bad { color: var(--danger-base); background: color-mix(in srgb, var(--danger-base) 12%, transparent); }
    .more { align-self: center; }
    .empty { text-align: center; padding: 60px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); } .empty h3 { color: var(--text-primary); margin: 12px 0 4px; } .empty p { margin: 0; }

    .ph { display: flex; align-items: center; gap: 14px; } .ph h2 { margin: 0; font-size: 20px; } .ph p { margin: 2px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .contacts { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .access { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 12px 14px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--brand) 25%, var(--border-light)); background: color-mix(in srgb, var(--brand) 5%, transparent); margin-bottom: 16px; }
    .acc-t { display: flex; gap: 10px; align-items: flex-start; color: var(--brand); } .acc-t b { display: block; color: var(--text-primary); font-size: 14.5px; } .acc-t small { color: var(--text-muted); font-size: 12.5px; }
    .sub { margin: 4px 0 8px; font-size: 13px; color: var(--text-muted); font-weight: 700; }
    .box { border: 1px solid var(--border-light); border-radius: 14px; padding: 6px 12px; margin-bottom: 16px; }
    .item { display: flex; align-items: center; gap: 12px; padding: 8px 0; } .item + .item { border-top: 1px solid var(--border-light); }
    .it { flex: 1; min-width: 0; } .it b { display: block; font-size: 14px; } .it small { color: var(--text-muted); font-size: 12.5px; }
    .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 16px; } .facts div { padding: 10px 12px; border-radius: 12px; background: var(--bg-muted); min-width: 0; }
    .facts dt { font-size: 12px; color: var(--text-muted); font-weight: 650; } .facts dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
    .acts { display: flex; flex-wrap: wrap; gap: 6px; }
    .act { border: 1px solid var(--border-color); background: var(--bg-surface-solid); border-radius: 999px; padding: 7px 13px; font: inherit; font-size: 13px; font-weight: 650; cursor: pointer; color: var(--text-primary); }
    .act:hover { border-color: var(--brand); color: var(--brand); } .act.danger:hover { border-color: var(--danger-base); color: var(--danger-base); }

    @media (max-width: 760px) {
      .top-act .btn-ghost { display: none; }
      .vseg { display: none; }
      .sgh .btn { flex-basis: 100%; justify-content: center; }
      .bar { flex-wrap: wrap; } .search { flex-basis: 100%; } .stsel { flex: 1 1 120px; min-width: 0; max-width: none; } .filt span:not(.dotn) { display: none; }
      .grid { grid-template-columns: 1fr 1fr; gap: 8px; } .sc { padding: 12px; }
      .facts { grid-template-columns: 1fr; }
    }
    @media (max-width: 420px) { .grid { grid-template-columns: 1fr; } }
  `],
})
export class StudentListComponent implements OnInit, AfterViewInit {
  readonly year = inject(ViewingYearService);
  /** the year the page last loaded for ('' until the years are known: then the first known year reloads the page) */
  private yearSeen = this.year.id();
  /** a different academic year was chosen in the top bar: show that year's classes and students */
  private yearWatch = effect(() => {
    const y = this.year.id();
    if (!y || y === this.yearSeen) return;
    this.yearSeen = y;
    untracked(() => { this.structure.load(true).subscribe(() => { if (this.classId() && !this.structure.classById(this.classId())) this.pickClass(''); else this.changed(); }); });
  });
  private structure = inject(SchoolStructureService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ctx = inject(ClassContextService);
  private plan = inject(PlatformPlanService);
  @ViewChild('table') table?: SmartTableComponent;
  @ViewChild('rail') rail?: ElementRef<HTMLElement>;
  readonly railL = signal(false); readonly railR = signal(false);
  // cards grouped by section (a class with several sections, "All sections")
  readonly groups = signal<{ name: string; rows: any[]; total: number; loading: boolean }[]>([]);
  readonly grouped = computed(() => this.view() === 'cards' && !!this.cls()?.hasSections && (this.cls()?.sections.length || 0) > 1 && !this.section());
  readonly groupTotal = computed(() => this.groups().reduce((a, g) => a + g.total, 0));
  /** Other pages to open on the chosen class (only the ones this person and this school's plan allow). */
  readonly links = computed(() => {
    const c = this.cls(); if (!c) return [];
    const q = { classId: c._id, section: this.section() || null };
    return [
      { label: 'Attendance', icon: 'attendance', route: '/attendance', perm: 'attendance:view', q },
      { label: 'Timetable', icon: 'calendar', route: '/timetable', perm: 'timetable:view', q },
      { label: 'Exams', icon: 'exam', route: '/exams', perm: 'exam:view', q },
      { label: 'Results', icon: 'results', route: '/results', perm: 'result:view', q },
      { label: 'Fees', icon: 'wallet', route: '/fees', perm: 'fee:view', q: { ...q, tab: 'bills' } },
    ]
      // the register is always for today, so it is hidden while another year is being viewed
      .filter(l => !(l.route === '/attendance' && this.year.other()))
      .filter(l => this.auth.hasPermission(l.perm) && this.plan.routeAllowed(l.route));
  });

  readonly o = this.structure.overview;
  readonly statuses = STATUS;
  readonly classId = signal(''); readonly section = signal(''); readonly noClass = signal(false);
  readonly q = signal(''); readonly status = signal('active'); readonly gender = signal(''); readonly transport = signal(''); readonly sortBy = signal('name');
  readonly view = signal<'list' | 'cards'>((localStorage.getItem('students.view') as any) || (window.innerWidth < 760 ? 'cards' : 'list'));
  readonly showMore = signal(false);
  readonly shownTotal = signal(0);
  readonly actions = signal<StudentActionOption[]>([]);
  readonly years = signal<any[]>([]);
  readonly cur = signal<any>(null);
  readonly access = signal<any>(null);
  readonly accessBusy = signal(false);
  readonly act = signal<StudentActionOption | null>(null);
  readonly actIds = signal<string[]>([]);
  readonly actName = signal('');
  // cards view
  readonly cRows = signal<any[]>([]); readonly cTotal = signal(0); readonly cLoading = signal(false);
  private cPage = 1; private timer: any;
  canBulk = false; canAct = false;

  readonly columns: SmartColumn[] = [
    { key: 'student', label: 'Student', sortable: true, sortKey: 'name', value: r => `${r.firstName} ${r.lastName}`, sub: r => r.admissionNumber },
    { key: 'class', label: 'Class', sortable: true, sortKey: 'class', value: r => `${r.currentClass?.name || ''} ${r.currentSection || ''}`.trim() },
    { key: 'roll', label: 'Roll', sortable: true, sortKey: 'rollNumber', value: r => r.rollNumber || '—', width: '70px' },
    { key: 'parents', label: 'Parent', value: r => r.parents?.[0] ? `${r.parents[0].firstName} ${r.parents[0].lastName} ${r.parents[0].phone || ''}`.trim() : '' },
    { key: 'who', label: 'Who can see', value: r => '' },
    { key: 'status', label: 'Status', type: 'badge', value: r => STATUS.find(s => s.value === r.status)?.label || r.status, tone: r => (r.status === 'active' ? 'success' : r.status === 'pending_approval' ? 'warning' : ['suspended', 'rejected'].includes(r.status) ? 'danger' : 'neutral') },
    { key: 'gender', label: 'Gender', hidden: true, value: r => r.gender || '' },
    { key: 'phone', label: 'Phone', hidden: true, value: r => r.phone || '' },
    { key: 'bus', label: 'School bus', hidden: true, value: r => (r.transportInfo?.usesTransport ? 'Yes' : 'No') },
    { key: 'admitted', label: 'Joined', type: 'date', hidden: true, sortable: true, sortKey: 'createdAt', value: r => r.admissionDate || r.createdAt },
  ];

  readonly cls = computed(() => (this.classId() ? this.structure.classById(this.classId()) : undefined));
  readonly sec = computed(() => { const c = this.cls(); if (!c) return undefined; return c.hasSections ? (this.section() ? c.sections.find(s => s.name === this.section()) : undefined) : c.sections[0]; });
  readonly secGroups = computed(() => this.structure.sectionGroups(this.sec(), this.o()?.staff));
  readonly moreCount = computed(() => [this.gender(), this.transport(), this.sortBy() !== 'name' ? 1 : ''].filter(Boolean).length);
  /** "Not placed": which of the three kinds is shown ('' = all), and how many of each */
  readonly npKind = signal<'' | 'new' | 'earlier' | 'later'>('');
  readonly npKinds = signal<{ new: number; earlier: number; later: number } | null>(null);
  pickKind(k: '' | 'new' | 'earlier' | 'later'): void { this.npKind.set(this.npKind() === k ? '' : k); this.changed(); }
  // counts follow the list: opening "Not placed", switching year
  private kindsFx = effect(() => { if (this.noClass()) { this.year.id(); untracked(() => this.loadKinds()); } });
  private loadKinds(): void {
    this.npKinds.set(null);
    this.api.get<any>('/students', { noClass: 'yes', limit: 1, ...this.year.params() }).subscribe({ next: (r: any) => this.npKinds.set(r?.data?.notPlacedKinds || null) });
  }
  readonly params = computed(() => {
    const p: Record<string, any> = { sortBy: this.sortBy(), ...this.year.params() };
    if (this.classId()) p['classId'] = this.classId();
    if (this.section()) p['section'] = this.section();
    if (this.noClass()) p['noClass'] = 'yes';
    if (this.noClass() && this.npKind()) p['notPlacedKind'] = this.npKind();
    // in another year, who was in the class that year counts, whatever their status is today
    if (this.status() && !(this.year.other() && this.status() === 'active')) p['status'] = this.status();
    if (this.gender()) p['gender'] = this.gender();
    if (this.transport()) p['transport'] = this.transport();
    if (this.q().trim()) p['search'] = this.q().trim();
    return p;
  });
  readonly headline = computed(() => {
    const O = this.o(); if (!O) return 'Loading…';
    const st = STATUS.find(s => s.value === this.status())?.label.toLowerCase();
    return `${O.totals.students.toLocaleString()} active student${O.totals.students === 1 ? '' : 's'} in ${O.totals.classes} class${O.totals.classes === 1 ? '' : 'es'}${O.academicYear ? ' · ' + O.academicYear.name : ''}${this.status() && this.status() !== 'active' ? ` · showing ${st}` : ''}`;
  });
  readonly accessGroups = computed<StackGroup[]>(() => {
    const a = this.access(); if (!a) return [];
    const teachers = [
      ...(a.classTeacher ? [{ name: a.classTeacher.name, photo: a.classTeacher.photo, note: ['Class teacher', ...(a.classTeacher.subjects || [])].join(' · ') }] : []),
      ...a.subjectTeachers.map((t: any) => ({ name: t.name, photo: t.photo, note: t.subjects.join(', ') })),
    ];
    const office = a.office.reduce((s: number, o: any) => s + o.count, 0);
    return [
      { label: 'Teaches ' + (a.student.className || 'this student') + (a.student.section ? ' ' + a.student.section : ''), icon: 'teacher', people: teachers, tone: 'brand' },
      { label: 'Family', icon: 'parents', people: a.parents.map((p: any) => ({ name: p.name, note: [(p.relationship || 'Parent'), p.hasLogin ? 'uses the app' : 'no app login yet'].join(' · ') })) },
      { label: 'School office', icon: 'shield', people: a.admins.map((u: any) => ({ name: u.name, note: this.role(u.role) })), count: office || undefined, countLabel: 'office staff (fees, front desk, library)' },
    ];
  });
  readonly accessSummary = computed(() => {
    const a = this.access(); if (!a) return '';
    const t = (a.classTeacher ? 1 : 0) + a.subjectTeachers.length;
    return `${t} ${t === 1 ? 'teacher' : 'teachers'}, ${a.parents.length} ${a.parents.length === 1 ? 'family member' : 'family members'} and the school office.`;
  });

  ngOnInit(): void {
    this.canBulk = this.auth.hasPermission('student:update');
    this.canAct = this.auth.hasPermission('student:update');
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('noClass') === 'yes') { this.noClass.set(true); this.status.set(''); }
    else {
      // a link can ask for one section; otherwise reopen the last class with all its sections showing
      const fromLink = this.route.snapshot.queryParamMap.has('classId');
      const c = this.ctx.initial(this.route); if (c) { this.classId.set(c.classId); this.section.set(fromLink ? c.section : ''); }
    }
    if (window.innerWidth < 760) this.view.set('cards');
    if (qp.has('status')) this.status.set(qp.get('status') || '');
    if (qp.get('q')) this.q.set(qp.get('q')!);
    this.structure.load().subscribe(o => {
      // a remembered class that no longer exists: fall back to all classes
      if (o && this.classId() && !o.classes.some(c => c._id === this.classId())) { this.classId.set(''); this.section.set(''); this.ctx.set(null); this.changed(); }
      if (this.view() === 'cards' && this.grouped()) this.cLoad(true);
      setTimeout(() => this.railCheck(true));
    });
    this.api.get<any>('/students/options/actions').subscribe({ next: (r: any) => { const d = r?.data?.data || r?.data || []; this.actions.set(Array.isArray(d) ? d : []); } });
    this.api.get<any>('/academic-years').subscribe({ next: (r: any) => { const d = r?.data?.data || r?.data?.items || r?.data || []; this.years.set(Array.isArray(d) ? d : []); } });
    if (this.view() === 'cards') this.cLoad(true);
    const openId = qp.get('open');
    if (openId) this.api.get<any>(`/students/${openId}`).subscribe({ next: (r: any) => { const s = r?.data ?? r; if (s?._id) this.open(s); } });
  }

  // ── filters ──
  private changed(): void {
    this.router.navigate([], { queryParams: { classId: this.classId() || null, section: this.section() || null, noClass: this.noClass() ? 'yes' : null, status: this.status() === 'active' ? null : this.status(), q: this.q() || null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.table?.clearSelection();
    if (!this.noClass()) this.ctx.set(this.classId(), this.section());
    if (this.view() === 'cards') this.cLoad(true);
    setTimeout(() => this.railCheck(true));
  }
  pickClass(id: string): void { this.classId.set(id); this.section.set(''); this.noClass.set(false); this.npKind.set(''); this.changed(); }
  pickNoClass(): void { this.classId.set(''); this.section.set(''); this.noClass.set(true); this.npKind.set(''); this.changed(); }
  pickSection(s: string): void { this.section.set(s); this.changed(); }
  onSearch(v: string): void { clearTimeout(this.timer); this.timer = setTimeout(() => { this.q.set(v); this.changed(); }, 280); }
  setP(k: 'status' | 'gender' | 'transport' | 'sortBy', v: string): void { (this as any)[k].set(v); this.changed(); }
  clearMore(): void { this.gender.set(''); this.transport.set(''); this.sortBy.set('name'); this.changed(); }
  setView(v: 'list' | 'cards'): void { this.view.set(v); localStorage.setItem('students.view', v); if (v === 'cards') this.cLoad(true); }
  onLoaded(e: { total: number }): void { this.shownTotal.set(e.total); }

  // ── cards view ──
  cLoad(reset = false): void {
    if (this.grouped()) { this.loadGroups(); return; }
    if (reset) { this.cPage = 1; this.cRows.set([]); }
    this.cLoading.set(true);
    this.api.get<any>('/students', { ...this.params(), page: this.cPage, limit: 48 }).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.cRows.update(a => (reset ? d?.data || [] : [...a, ...(d?.data || [])])); this.cTotal.set(d?.total || 0); this.cLoading.set(false); },
      error: () => this.cLoading.set(false),
    });
  }
  cMore(): void { this.cPage++; this.cLoad(); }

  /** One small request per section: the first 12 students of each, plus the section's total. */
  private loadGroups(): void {
    const c = this.cls(); if (!c) return;
    const names = c.sections.map(x => x.name);
    this.groups.set(names.map(name => ({ name, rows: this.groups().find(g => g.name === name)?.rows || [], total: this.groups().find(g => g.name === name)?.total || 0, loading: true })));
    const base = { ...this.params() }; delete base['section'];
    forkJoin(names.map(name => this.api.get<any>('/students', { ...base, section: name, page: 1, limit: 12 }))).subscribe({
      next: (res: any[]) => this.groups.set(names.map((name, i) => { const d = res[i]?.data ?? res[i]; return { name, rows: d?.data || [], total: d?.total || 0, loading: false }; })),
      error: () => this.groups.update(gs => gs.map(g => ({ ...g, loading: false }))),
    });
  }
  sectionOf(name: string) { const c = this.cls(); return c ? this.structure.section(c._id, name) : undefined; }
  groupsOfSection(name: string) { return this.structure.sectionGroups(this.sectionOf(name), this.o()?.staff); }

  // ── class strip scrolling ──
  ngAfterViewInit(): void { setTimeout(() => this.railCheck(true), 300); }
  railCheck(reveal = false): void {
    const el = this.rail?.nativeElement; if (!el) return;
    if (reveal) el.querySelector<HTMLElement>('.rc.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.railL.set(el.scrollLeft > 4);
    this.railR.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }
  railBy(dir: number): void { const el = this.rail?.nativeElement; if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' }); }

  // ── helpers ──
  statusLabel(s: string): string { return STATUS.find(x => x.value === s)?.label || s; }
  dotOf(s: string): any { return (STATUS.find(x => x.value === s)?.tone as any) === 'ok' ? '' : (STATUS.find(x => x.value === s)?.tone || 'off'); }
  isDanger(a: string): boolean { return ['fail', 'withdraw', 'suspend', 'reject', 'transfer_out'].includes(a); }
  digits(p: string): string { return (p || '').replace(/\D/g, ''); }
  role(r: string): string { return ({ principal: 'Principal', vice_principal: 'Vice principal', school_admin: 'School admin', admin: 'Admin' } as any)[r] || r; }
  primaryParent(s: any): any { return (s.parents || []).find((p: any) => p.isPrimary && p.phone) || (s.parents || []).find((p: any) => p.phone) || null; }
  actionsFor(status: string): StudentActionOption[] { return this.actions().filter(a => a.applicableStatuses?.includes(status)); }
  /** Only the actions that fit this student now, grouped by when you'd use them */
  actionGroups(S: any): { label: string; hint?: string; items: StudentActionOption[] }[] {
    const has = !!S.currentClass;
    const all = this.actionsFor(S.status).filter(a => {
      if (a.action === 'enroll') return !has;
      if (['change_section', 'promote', 'retain', 'pass', 'fail'].includes(a.action)) return has;
      return true;
    });
    const yearEnd = ['promote', 'retain', 'pass', 'fail', 'graduate'];
    const groups = [
      { label: 'Now', items: all.filter(a => !yearEnd.includes(a.action)) },
      { label: 'End of the year', hint: 'for whole classes use', items: all.filter(a => yearEnd.includes(a.action)) },
    ];
    return groups.filter(g => g.items.length);
  }
  readonly journey = signal<any>(null);
  private loadJourney(id: string): void {
    this.journey.set(null);
    this.api.get<any>(`/year-end/student/${id}`).subscribe({ next: (r: any) => { const d = r?.data ?? r; if (String(d?.student?._id) === String(this.cur()?._id)) this.journey.set(d); }, error: () => this.journey.set({ years: [], transfers: [] }) });
  }
  journeyText(e: any, stage: string): string {
    const d = (v: any) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
    const pct = e.percentage != null ? ` · ${Math.round(e.percentage)}%` : '';
    if (e.moved) return `${d(e.from)} – ${d(e.to)} · ${e.remarks || 'Moved'}`;
    if (e.result === 'graduated') return `Finished school${pct}`;
    if (e.status === 'promoted' || e.result === 'promoted') return `Promoted${pct}`;
    if (e.status === 'retained' || e.result === 'retained') return `Kept back: repeats the class${pct}`;
    if (e.status === 'passed') return `Passed${pct}`;
    if (e.status === 'failed') return `Failed${pct}`;
    if (e.status === 'transferred') return `Left the school${e.to ? ' on ' + d(e.to) : ''}`;
    if (e.status === 'withdrawn') return `Withdrawn${e.to ? ' on ' + d(e.to) : ''}`;
    if (e.status === 'active') return stage === 'next' || stage === 'later' ? (e.remarks || 'Class booked for this year') : `In this class${e.from ? ' since ' + d(e.from) : ''}`;
    return e.remarks || e.status;
  }
  journeyTone(e: any, stage: string): string {
    if (e.moved) return 'muted';
    if (e.status === 'active') return stage === 'current' ? 'now' : 'booked';
    if (['promoted', 'passed'].includes(e.status) || e.result === 'graduated') return 'good';
    if (['retained', 'failed'].includes(e.status)) return 'warn';
    return 'muted';
  }

  /** Small "who can see" stack for a row: the section's teachers + this student's family + the office. */
  groupsFor(r: any): StackGroup[] {
    const cid = r.currentClass?._id || r.currentClass;
    const base = cid ? this.structure.sectionGroups(this.structure.section(String(cid), r.currentSection || ''), this.o()?.staff) : [];
    const fam = (r.parents || []).map((p: any) => ({ name: `${p.firstName} ${p.lastName}`, note: p.relationship || 'Parent' }));
    return [base[0] || { label: 'Teaches this class', people: [] }, ...(fam.length ? [{ label: 'Family', icon: 'parents', people: fam }] : []), ...base.filter(g => g.label === 'School office')];
  }

  // ── panel ──
  open(s: any): void {
    this.cur.set(s); this.access.set(null); this.accessBusy.set(true); this.loadJourney(s._id);
    this.router.navigate([], { queryParams: { open: s._id }, queryParamsHandling: 'merge', replaceUrl: true });
    this.structure.studentAccess(s._id).subscribe({ next: a => { this.access.set(a); this.accessBusy.set(false); }, error: () => this.accessBusy.set(false) });
    // the list row is enough to show at once; fetch the full record for date of birth, photo, etc.
    this.api.get<any>(`/students/${s._id}`).subscribe({ next: (r: any) => { const full = r?.data ?? r; if (full?._id === this.cur()?._id) this.cur.set({ ...s, ...full, currentClass: full.currentClass?.name ? full.currentClass : s.currentClass }); } });
  }
  /** a parent was added, linked or changed: refresh the student, who-can-see, and the list (parent column) */
  familyChanged(): void {
    const s = this.cur(); if (!s) return;
    this.api.get<any>(`/students/${s._id}`).subscribe({ next: (r: any) => { const full = r?.data ?? r; if (full?._id === this.cur()?._id) this.cur.set({ ...this.cur(), parents: full.parents || [] }); } });
    this.structure.studentAccess(s._id).subscribe({ next: a => this.access.set(a) });
    if (this.view() === 'cards') this.cLoad(true); else this.table?.reload();
  }
  close(): void { this.cur.set(null); this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true }); }

  // ── actions ──
  startAction(a: StudentActionOption, ids: string[], name = ''): void {
    // Leaving for another school goes through Transfers, so the certificate and the checks are always the same
    if (a.action === 'transfer_out') { if (ids.length === 1) this.router.navigate(['/transfers'], { queryParams: { student: ids[0] } }); return; }
    this.actIds.set(ids); this.actName.set(name); this.act.set(a);
  }
  bulk(action: string): void {
    const ids = [...(this.table?.selected() || [])] as string[];
    const a = this.actions().find(x => x.action === action);
    if (a && ids.length) this.startAction(a, ids);
  }
  afterAction(): void {
    if (this.noClass()) this.loadKinds();
    this.act.set(null); this.table?.clearSelection(); this.table?.reload(); this.structure.load(true).subscribe();
    if (this.view() === 'cards') this.cLoad(true);
    const c = this.cur(); if (c) this.loadJourney(c._id);
    if (c) this.api.get<any>(`/students/${c._id}`).subscribe({ next: (r: any) => { const full = r?.data ?? r; if (full?._id) this.open(full); } });
  }
}
