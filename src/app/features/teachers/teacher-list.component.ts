import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { concat, toArray } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { SchoolStructureService } from '../../core/services/school-structure.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { PeopleStackComponent, StackGroup } from '../../shared/components/people-stack.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';

import { ConfirmService } from '../../core/services/confirm.service';
type Role = '' | 'class_teacher' | 'subject_only' | 'unassigned';

/**
 * Teachers: who they are, what they look after, and how many students that reaches.
 * Works the same for 10 or 1,000 teachers: the server filters, counts and pages.
 */
@Component({
  selector: 'app-teacher-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HasPermissionDirective, IconComponent, PersonAvatarComponent, PeopleStackComponent, SidePanelComponent],
  template: `
    <div class="page">
      <header class="top">
        <div>
          <h1>Teachers</h1>
          <p class="sum">{{ facets().all }} {{ status() === 'inactive' ? 'inactive' : '' }} teachers @if (year()) { · {{ year() }} }</p>
        </div>
        <div class="top-act">
          <a *appHasPermission="'teacher:approve'" routerLink="/pending-teachers" class="btn btn-ghost"><app-icon name="user-check" [size]="16" /> Waiting for approval</a>
          <a *appHasPermission="'teacher:create'" routerLink="/teachers/new" class="btn btn-primary"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add teacher</a>
        </div>
      </header>

      <div class="chips" role="tablist" aria-label="Show">
        @for (c of roleChips; track c.v) {
          <button type="button" role="tab" [class.on]="role() === c.v" [attr.aria-selected]="role() === c.v" (click)="setRole(c.v)">
            <app-icon [name]="c.icon" [size]="15" /> {{ c.label }} <span class="n">{{ count(c.v) }}</span>
          </button>
        }
      </div>

      <div class="bar">
        <label class="search">
          <app-icon name="search" [size]="17" />
          <input type="search" [ngModel]="q()" (ngModelChange)="onSearch($event)" placeholder="Search by name, phone, email or staff ID" aria-label="Search teachers" />
        </label>
        <button type="button" class="btn btn-ghost filt" [class.on]="showFilters() || activeFilters()" (click)="showFilters.set(!showFilters())" [attr.aria-expanded]="showFilters()">
          <app-icon name="filter" [size]="16" /> <span>Filters</span> @if (activeFilters()) { <span class="dotn">{{ activeFilters() }}</span> }
        </button>
        <div class="seg" role="group" aria-label="View">
          <button type="button" [class.on]="view() === 'cards'" (click)="setView('cards')" aria-label="Cards"><app-icon name="grid" [size]="16" /></button>
          <button type="button" [class.on]="view() === 'list'" (click)="setView('list')" aria-label="List"><app-icon name="list" [size]="16" /></button>
        </div>
      </div>

      @if (showFilters()) {
        <div class="filters">
          <label><span>Department</span>
            <select class="form-select" [ngModel]="dept()" (ngModelChange)="set('dept', $event)"><option value="">Any department</option>@for (d of facetsFull()?.departments || []; track d.name) { <option [value]="d.name">{{ d.name }} ({{ d.count }})</option> }</select></label>
          <label><span>Teaches subject</span>
            <select class="form-select" [ngModel]="subject()" (ngModelChange)="set('subject', $event)"><option value="">Any subject</option>@for (s of o()?.subjects || []; track s._id) { <option [value]="s._id">{{ s.name }}</option> }</select></label>
          <label><span>Works with class</span>
            <select class="form-select" [ngModel]="klass()" (ngModelChange)="set('klass', $event)"><option value="">Any class</option>@for (c of o()?.classes || []; track c._id) { <option [value]="c._id">{{ c.name }}</option> }</select></label>
          <label><span>Sort by</span>
            <select class="form-select" [ngModel]="sort()" (ngModelChange)="set('sort', $event)">
              <option value="name">Name (A–Z)</option><option value="reach:desc">Most students</option><option value="classes:desc">Most sections</option><option value="department">Department</option><option value="newest">Newest first</option>
            </select></label>
          <label><span>Status</span>
            <select class="form-select" [ngModel]="status()" (ngModelChange)="set('status', $event)"><option value="active">Working now</option><option value="inactive">Inactive</option><option value="all">Everyone</option></select></label>
          @if (activeFilters()) { <button type="button" class="link" (click)="clearFilters()">Clear filters</button> }
        </div>
      }

      @if (loading() && !rows().length) {
        <div class="grid">@for (i of [1, 2, 3, 4, 5, 6]; track i) { <div class="card sk"></div> }</div>
      } @else if (failed()) {
        <div class="empty"><app-icon name="alert" [size]="30" /><h3>Teachers didn’t load</h3><p>Check your connection and try again.</p><button class="btn btn-primary" (click)="load()">Try again</button></div>
      } @else if (!rows().length) {
        <div class="empty">
          <app-icon name="teacher" [size]="34" />
          @if (q() || activeFilters() || role()) { <h3>No teacher matches</h3><p>Try another name or clear the filters.</p><button class="btn btn-ghost" (click)="resetAll()">Show all teachers</button> }
          @else { <h3>No teachers yet</h3><p>Add your teachers, then give them classes and subjects.</p><a *appHasPermission="'teacher:create'" routerLink="/teachers/new" class="btn btn-primary"><app-icon name="plus" [size]="16" /> Add teacher</a> }
        </div>
      } @else if (view() === 'cards') {
        <div class="grid" [class.dim]="loading()">
          @for (t of rows(); track t._id) {
            <article class="card" tabindex="0" (click)="open(t)" (keydown.enter)="open(t)" [attr.aria-label]="t.name">
              <div class="th">
                <app-person-avatar [name]="t.name" [photo]="t.photo" [size]="48" [dot]="t.isActive ? '' : 'off'" />
                <div class="tn"><h3>{{ t.name }}</h3><small>{{ line(t) }}</small></div>
              </div>
              @if (t.classTeacherOf.length) {
                <div class="ctb"><app-icon name="star" [size]="13" /> Class teacher of {{ ctText(t) }}</div>
              }
              <div class="teach">
                @for (g of subjectGroups(t).slice(0, 3); track g.name) {
                  <div class="tg"><b>{{ g.name }}</b><span class="secs">@for (x of g.secs.slice(0, 5); track x) { <i>{{ x }}</i> } @if (g.secs.length > 5) { <i class="m">+{{ g.secs.length - 5 }}</i> }</span></div>
                }
                @if (subjectGroups(t).length > 3) { <small class="muted">+{{ subjectGroups(t).length - 3 }} more subjects</small> }
                @if (!t.teaches.length && !t.classTeacherOf.length) { <div class="unas"><app-icon name="info" [size]="14" /> No classes or subjects yet</div> }
              </div>
              <footer class="tf">
                <span class="reach" [title]="'Can see ' + t.reach + ' students in ' + t.sectionsCount + ' sections'"><app-icon name="eye" [size]="14" /> {{ t.reach | number }} students · {{ t.sectionsCount }} {{ t.sectionsCount === 1 ? 'section' : 'sections' }}</span>
                <span class="contact" (click)="$event.stopPropagation()">
                  @if (t.phone) { <a [href]="'tel:' + t.phone" class="cbtn" [attr.aria-label]="'Call ' + t.name" title="Call"><app-icon name="phone" [size]="15" /></a> }
                  @if (t.email) { <a [href]="'mailto:' + t.email" class="cbtn" [attr.aria-label]="'Email ' + t.name" title="Email"><app-icon name="mail" [size]="15" /></a> }
                </span>
              </footer>
            </article>
          }
        </div>
      } @else {
        <div class="table-wrap" [class.dim]="loading()">
          <table class="tbl">
            <thead><tr><th>Teacher</th><th>Class teacher of</th><th>Teaches</th><th class="r">Can see</th><th>Contact</th></tr></thead>
            <tbody>
              @for (t of rows(); track t._id) {
                <tr (click)="open(t)" tabindex="0" (keydown.enter)="open(t)">
                  <td><div class="pc"><app-person-avatar [name]="t.name" [photo]="t.photo" [size]="34" [dot]="t.isActive ? '' : 'off'" /><div><b>{{ t.name }}</b><small>{{ line(t) }}</small></div></div></td>
                  <td>@if (t.classTeacherOf.length) { <span class="ctb sm"><app-icon name="star" [size]="12" /> {{ ctText(t) }}</span> } @else { <span class="muted">—</span> }</td>
                  <td class="w-t">@for (g of subjectGroups(t).slice(0, 2); track g.name) { <div class="tl"><b>{{ g.name }}</b> {{ g.secs.slice(0, 4).join(', ') }}@if (g.secs.length > 4) { +{{ g.secs.length - 4 }} }</div> } @if (subjectGroups(t).length > 2) { <small class="muted">+{{ subjectGroups(t).length - 2 }} more</small> } @if (!t.teaches.length) { <span class="muted">—</span> }</td>
                  <td class="r"><b>{{ t.reach | number }}</b><small class="muted"> in {{ t.sectionsCount }}</small></td>
                  <td (click)="$event.stopPropagation()"><span class="contact">
                    @if (t.phone) { <a [href]="'tel:' + t.phone" class="cbtn" [attr.aria-label]="'Call ' + t.name"><app-icon name="phone" [size]="15" /></a> }
                    @if (t.email) { <a [href]="'mailto:' + t.email" class="cbtn" [attr.aria-label]="'Email ' + t.name"><app-icon name="mail" [size]="15" /></a> }
                  </span></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (total() > limit()) {
        <nav class="pager" aria-label="Pages">
          <span>{{ (page() - 1) * limit() + 1 }}–{{ min(page() * limit(), total()) }} of {{ total() }}</span>
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="page() <= 1" (click)="go(page() - 1)" aria-label="Previous page"><app-icon name="chevron-left" [size]="16" /></button>
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="page() >= pages()" (click)="go(page() + 1)" aria-label="Next page"><app-icon name="chevron-right" [size]="16" /></button>
        </nav>
      }
    </div>

    <!-- teacher panel -->
    <app-side-panel [open]="!!cur()" (closed)="close()" width="540px">
      @if (cur(); as T) {
        <div panel-head class="ph">
          <app-person-avatar [name]="T.name" [photo]="T.photo" [size]="56" [dot]="T.isActive ? 'ok' : 'off'" />
          <div><h2>{{ T.name }}</h2><p>{{ line(T) }}@if (T.employeeId) { · {{ T.employeeId }} }</p></div>
        </div>
      }
      @if (cur(); as T) {
        <div class="contacts">
          @if (T.phone) { <a class="btn btn-secondary btn-sm" [href]="'tel:' + T.phone"><app-icon name="phone" [size]="15" /> Call</a>
            <a class="btn btn-secondary btn-sm" [href]="wa(T.phone)" target="_blank" rel="noopener"><app-icon name="send" [size]="15" /> WhatsApp</a> }
          @if (T.email) { <a class="btn btn-secondary btn-sm" [href]="'mailto:' + T.email"><app-icon name="mail" [size]="15" /> Email</a> }
          @if (!T.phone && !T.email) { <span class="muted small">No phone or email saved.</span> }
        </div>

        <div class="access">
          <div class="acc-t"><app-icon name="eye" [size]="16" /><div><b>Can see {{ T.reach | number }} students</b><small>Because of the {{ T.sectionsCount }} {{ T.sectionsCount === 1 ? 'section' : 'sections' }} below.</small></div></div>
          @if (sectionsOf(T).length) { <div class="secchips">@for (x of sectionsOf(T); track x.key) { <a class="schip" [routerLink]="['/classes']" [queryParams]="{ classId: x.classId, section: x.section || null }">{{ x.label }} <small>{{ x.students }}</small></a> }</div> }
        </div>

        <h4 class="sub">Class teacher</h4>
        <div class="box">
          @for (c of T.classTeacherOf; track c.classId + c.section) {
            <div class="item"><span class="ib star"><app-icon name="star" [size]="15" /></span><div class="it"><b>{{ c.className }}{{ c.section ? ' · Section ' + c.section : '' }}</b><small>{{ c.students }} students</small></div>
              @if (canEdit) { <button type="button" class="xbtn" (click)="removeClassTeacher(T, c)" [attr.aria-label]="'Stop being class teacher of ' + c.className + ' ' + c.section"><app-icon name="x" [size]="15" /></button> }
            </div>
          } @empty { <p class="muted small pad">Not a class teacher.</p> }
          @if (canEdit) {
            @if (adding() === 'ct') {
              <div class="addf">
                <select class="form-select" [ngModel]="fClass()" (ngModelChange)="fClass.set($event); fSection.set(firstSection($event))" aria-label="Class"><option value="">Class…</option>@for (c of o()?.classes || []; track c._id) { <option [value]="c._id">{{ c.name }}</option> }</select>
                @if (sectionsFor(fClass()).length > 1 || sectionsFor(fClass())[0]) {
                  <select class="form-select" [ngModel]="fSection()" (ngModelChange)="fSection.set($event)" aria-label="Section">@for (s of sectionsFor(fClass()); track s) { <option [value]="s">Section {{ s }}</option> }</select>
                }
                @if (replacing(); as r) { <p class="warn small"><app-icon name="info" [size]="13" /> This replaces {{ r }} as class teacher.</p> }
                <div class="addb"><button type="button" class="btn btn-primary btn-sm" [disabled]="!fClass() || busy()" (click)="makeClassTeacher(T)">Make class teacher</button><button type="button" class="link" (click)="adding.set('')">Cancel</button></div>
              </div>
            } @else { <button type="button" class="btn btn-ghost btn-sm addbtn" (click)="startAdd('ct')"><app-icon name="plus" [size]="15" /> Make class teacher of…</button> }
          }
        </div>

        <h4 class="sub">Subjects and classes</h4>
        <div class="box">
          @for (g of subjectGroups(T); track g.name) {
            <div class="item top"><span class="ib">{{ g.code || g.name.slice(0, 3).toUpperCase() }}</span>
              <div class="it"><b>{{ g.name }}</b>
                <div class="pills">@for (p of g.items; track p.key) { <span class="pill">{{ p.label }}@if (canEdit) { <button type="button" (click)="removeSubject(T, g.id, p)" [attr.aria-label]="'Remove ' + g.name + ' in ' + p.label"><app-icon name="x" [size]="11" /></button> }</span> }</div>
              </div>
            </div>
          } @empty { <p class="muted small pad">Doesn’t teach any subject yet.</p> }
          @if (canEdit) {
            @if (adding() === 'sub') {
              <div class="addf">
                <select class="form-select" [ngModel]="fSubject()" (ngModelChange)="fSubject.set($event)" aria-label="Subject"><option value="">Subject…</option>@for (s of o()?.subjects || []; track s._id) { <option [value]="s._id">{{ s.name }}</option> }</select>
                <select class="form-select" [ngModel]="fClass()" (ngModelChange)="fClass.set($event); fSecs.set(sectionsFor($event))" aria-label="Class"><option value="">Class…</option>@for (c of o()?.classes || []; track c._id) { <option [value]="c._id">{{ c.name }}</option> }</select>
                @if (fClass() && sectionsFor(fClass())[0]) {
                  <div class="secpick" role="group" aria-label="Sections">@for (s of sectionsFor(fClass()); track s) { <label class="sp" [class.on]="fSecs().includes(s)"><input type="checkbox" [checked]="fSecs().includes(s)" (change)="toggleSec(s)" /> {{ s }}</label> }</div>
                }
                @for (w of subjectReplaces(); track w) { <p class="warn small"><app-icon name="info" [size]="13" /> {{ w }}</p> }
                <div class="addb"><button type="button" class="btn btn-primary btn-sm" [disabled]="!fSubject() || !fClass() || !fSecs().length || busy()" (click)="addSubject(T)">Add</button><button type="button" class="link" (click)="adding.set('')">Cancel</button></div>
              </div>
            } @else { <button type="button" class="btn btn-ghost btn-sm addbtn" (click)="startAdd('sub')"><app-icon name="plus" [size]="15" /> Add a subject and class</button> }
          }
        </div>

        <h4 class="sub">Details</h4>
        <dl class="facts">
          <div><dt>Phone</dt><dd>{{ T.phone || '—' }}</dd></div>
          <div><dt>Email</dt><dd>{{ T.email || '—' }}</dd></div>
          <div><dt>Department</dt><dd>{{ T.department || '—' }}</dd></div>
          <div><dt>Joined</dt><dd>{{ T.joiningDate ? (T.joiningDate | date:'d MMM y') : '—' }}</dd></div>
        </dl>
      }
      <div panel-foot>
        @if (cur(); as T) {
          <a class="btn btn-primary btn-sm" [routerLink]="['/teachers', T._id, 'analytics']"><app-icon name="trending-up" [size]="15" /> Teaching impact</a>
          <a class="btn btn-secondary btn-sm" [routerLink]="['/teachers', T._id, 'profile']"><app-icon name="user" [size]="15" /> Full profile</a>
          <a *appHasPermission="'teacher:update'" class="btn btn-ghost btn-sm" [routerLink]="['/teachers', T._id]"><app-icon name="edit" [size]="15" /> Edit details</a>
        }
      </div>
    </app-side-panel>
  `,
  styles: [`
    .page { display: flex; flex-direction: column; gap: 14px; }
    .top { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: clamp(24px, 3vw, 30px); letter-spacing: -.02em; } .sum { margin: 4px 0 0; color: var(--text-muted); font-size: 14.5px; }
    .top-act { display: flex; gap: 8px; }
    .chips { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; } .chips::-webkit-scrollbar { display: none; }
    .chips button { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; padding: 9px 14px; border-radius: 999px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); font: inherit; font-size: 13.5px; font-weight: 650; color: var(--text-secondary); cursor: pointer; }
    .chips button.on { background: var(--brand); border-color: var(--brand); color: var(--on-brand); }
    .chips .n { font-size: 12px; padding: 1px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); } .chips button.on .n { background: rgba(255,255,255,.22); color: inherit; }
    .bar { display: flex; gap: 10px; align-items: center; }
    .search { flex: 1; display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border-color); background: var(--bg-surface-solid); color: var(--text-muted); }
    .search:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent); }
    .search input { flex: 1; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px; color: var(--text-primary); min-width: 0; }
    .filt { height: 46px; position: relative; } .filt.on { color: var(--brand); border-color: var(--brand); }
    .dotn { min-width: 18px; height: 18px; border-radius: 9px; display: inline-grid; place-items: center; font-size: 11px; font-weight: 800; background: var(--brand); color: var(--on-brand); }
    .seg { display: inline-flex; padding: 4px; border-radius: 12px; background: var(--bg-muted); gap: 2px; }
    .seg button { display: inline-grid; place-items: center; border: 0; background: none; width: 38px; height: 36px; border-radius: 9px; color: var(--text-muted); cursor: pointer; }
    .seg button.on { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .filters { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; align-items: end; padding: 14px; border-radius: 16px; background: var(--bg-surface); border: 1px solid var(--border-light); }
    .filters label { display: flex; flex-direction: column; gap: 5px; } .filters label span { font-size: 12.5px; font-weight: 650; color: var(--text-muted); }
    .link { border: 0; background: none; color: var(--brand); font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; padding: 8px; justify-self: start; }

    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; transition: opacity .2s; }
    .dim { opacity: .55; pointer-events: none; }
    .card { display: flex; flex-direction: column; gap: 12px; padding: 16px; border-radius: 20px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-sm); cursor: pointer; transition: border-color .2s, box-shadow .2s; }
    .card:hover { border-color: color-mix(in srgb, var(--brand) 40%, var(--border-light)); box-shadow: var(--shadow-md, var(--shadow-sm)); } .card:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .card.sk { height: 200px; cursor: default; animation: pulse 1.2s ease-in-out infinite alternate; } @keyframes pulse { to { opacity: .5; } }
    .th { display: flex; align-items: center; gap: 12px; } .tn { min-width: 0; } .tn h3 { margin: 0; font-size: 16.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tn small { color: var(--text-muted); font-size: 13px; }
    .ctb { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 700; color: var(--brand); background: var(--brand-soft); }
    .ctb.sm { padding: 3px 9px; }
    .teach { display: flex; flex-direction: column; gap: 7px; flex: 1; }
    .tg { display: flex; align-items: baseline; gap: 10px; } .tg b { font-size: 13.5px; min-width: 0; white-space: nowrap; }
    .secs { display: flex; flex-wrap: wrap; gap: 4px; } .secs i { font-style: normal; font-size: 11.5px; font-weight: 700; padding: 2px 7px; border-radius: 7px; background: var(--bg-muted); color: var(--text-secondary); } .secs i.m { background: none; }
    .unas { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; color: var(--warning-base); font-weight: 650; }
    .tf { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 10px; border-top: 1px solid var(--border-light); }
    .reach { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 650; color: var(--text-secondary); }
    .contact { display: inline-flex; gap: 4px; }
    .cbtn { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--text-muted); border: 1px solid var(--border-light); } .cbtn:hover { color: var(--brand); border-color: var(--brand); }
    .table-wrap { overflow: auto; border-radius: 18px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); transition: opacity .2s; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 14px; }
    .tbl th { text-align: left; font-size: 12px; font-weight: 700; color: var(--text-muted); padding: 12px 14px; background: var(--bg-surface); border-bottom: 1px solid var(--border-light); white-space: nowrap; }
    .tbl td { padding: 10px 14px; border-bottom: 1px solid var(--border-light); vertical-align: middle; }
    .tbl tbody tr { cursor: pointer; } .tbl tbody tr:hover { background: color-mix(in srgb, var(--brand) 5%, transparent); }
    .r { text-align: right; white-space: nowrap; }
    .pc { display: flex; align-items: center; gap: 10px; } .pc b { display: block; } .pc small { color: var(--text-muted); font-size: 12.5px; }
    .w-t { min-width: 220px; } .tl { font-size: 13px; } .tl b { margin-right: 4px; }
    .muted { color: var(--text-muted); } .small { font-size: 13.5px; } .pad { padding: 4px 2px; margin: 0; }
    .pager { display: flex; justify-content: flex-end; align-items: center; gap: 8px; color: var(--text-muted); font-size: 13.5px; }
    .empty { text-align: center; padding: 60px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); }
    .empty h3 { color: var(--text-primary); margin: 12px 0 4px; } .empty p { margin: 0 0 16px; }

    /* panel */
    .ph { display: flex; align-items: center; gap: 14px; } .ph h2 { margin: 0; font-size: 20px; } .ph p { margin: 2px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .contacts { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .access { padding: 12px 14px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--brand) 25%, var(--border-light)); background: color-mix(in srgb, var(--brand) 5%, transparent); margin-bottom: 16px; }
    .acc-t { display: flex; gap: 10px; align-items: flex-start; color: var(--brand); } .acc-t b { display: block; color: var(--text-primary); font-size: 14.5px; } .acc-t small { color: var(--text-muted); font-size: 12.5px; }
    .secchips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .schip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 700; color: var(--text-primary); background: var(--bg-surface-solid); border: 1px solid var(--border-light); text-decoration: none; }
    .schip small { color: var(--text-muted); font-weight: 650; } .schip:hover { border-color: var(--brand); }
    .sub { margin: 4px 0 8px; font-size: 13px; color: var(--text-muted); font-weight: 700; }
    .box { border: 1px solid var(--border-light); border-radius: 14px; padding: 6px 12px; margin-bottom: 16px; }
    .item { display: flex; align-items: center; gap: 12px; padding: 8px 0; } .item.top { align-items: flex-start; } .item + .item { border-top: 1px solid var(--border-light); }
    .ib { width: 38px; height: 32px; border-radius: 9px; display: grid; place-items: center; font-size: 11px; font-weight: 800; background: var(--brand-soft); color: var(--brand); flex-shrink: 0; } .ib.star { width: 32px; border-radius: 50%; }
    .it { flex: 1; min-width: 0; } .it b { display: block; font-size: 14px; } .it small { color: var(--text-muted); font-size: 12.5px; }
    .pills { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
    .pill { display: inline-flex; align-items: center; gap: 4px; padding: 3px 4px 3px 9px; border-radius: 999px; font-size: 12.5px; font-weight: 700; background: var(--bg-muted); }
    .pill button { border: 0; background: none; color: var(--text-muted); width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; } .pill button:hover { background: color-mix(in srgb, var(--danger-base) 15%, transparent); color: var(--danger-base); }
    .xbtn { border: 0; background: none; color: var(--text-muted); width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; cursor: pointer; } .xbtn:hover { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); }
    .addbtn { margin: 4px 0; }
    .addf { display: flex; flex-direction: column; gap: 8px; padding: 10px 0; }
    .addb { display: flex; gap: 6px; align-items: center; }
    .warn { display: flex; gap: 6px; align-items: flex-start; color: var(--warning-base); margin: 0; font-weight: 600; }
    .secpick { display: flex; flex-wrap: wrap; gap: 6px; }
    .sp { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border-color); font-size: 13px; font-weight: 700; cursor: pointer; }
    .sp.on { border-color: var(--brand); background: var(--brand-soft); color: var(--brand); } .sp input { accent-color: var(--brand); }
    .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0; } .facts div { padding: 10px 12px; border-radius: 12px; background: var(--bg-muted); min-width: 0; }
    .facts dt { font-size: 12px; color: var(--text-muted); font-weight: 650; } .facts dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }

    @media (max-width: 700px) {
      .top-act .btn-ghost { display: none; }
      .filt span:not(.dotn) { display: none; }
      .seg { display: none; }
      .grid { grid-template-columns: 1fr; }
      .facts { grid-template-columns: 1fr; }
    }
  `],
})
export class TeacherListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private structure = inject(SchoolStructureService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly o = this.structure.overview;
  readonly roleChips = [
    { v: '' as Role, label: 'All', icon: 'users' }, { v: 'class_teacher' as Role, label: 'Class teachers', icon: 'star' },
    { v: 'subject_only' as Role, label: 'Subject teachers', icon: 'book' }, { v: 'unassigned' as Role, label: 'No classes yet', icon: 'info' },
  ];
  readonly rows = signal<any[]>([]);
  readonly total = signal(0);
  readonly facetsFull = signal<any>(null);
  readonly year = signal('');
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly q = signal('');
  readonly role = signal<Role>('');
  readonly dept = signal('');
  readonly subject = signal('');
  readonly klass = signal('');
  readonly sort = signal('name');
  readonly status = signal('active');
  readonly page = signal(1);
  readonly view = signal<'cards' | 'list'>((localStorage.getItem('teachers.view') as any) || 'cards');
  readonly showFilters = signal(false);
  readonly cur = signal<any>(null);
  readonly adding = signal<'' | 'ct' | 'sub'>('');
  readonly fClass = signal(''); readonly fSection = signal(''); readonly fSubject = signal(''); readonly fSecs = signal<string[]>([]);
  readonly busy = signal(false);
  canEdit = false;
  private timer: any;

  readonly limit = computed(() => (this.view() === 'cards' ? 24 : 50));
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly facets = computed(() => this.facetsFull() || { all: 0, class_teacher: 0, subject_only: 0, unassigned: 0 });
  readonly activeFilters = computed(() => [this.dept(), this.subject(), this.klass(), this.sort() !== 'name' ? 1 : '', this.status() !== 'active' ? 1 : ''].filter(Boolean).length);
  readonly replacing = computed(() => { const s = this.fClass() ? this.structure.section(this.fClass(), this.fSection()) : null; const t = s?.classTeacher; return t && t._id !== this.cur()?._id ? t.name : ''; });
  readonly subjectReplaces = computed(() => {
    if (!this.fSubject() || !this.fClass()) return [];
    const c = this.structure.classById(this.fClass()); if (!c) return [];
    const out: string[] = [];
    for (const sec of this.fSecs()) {
      const r = c.sections.find(s => s.name === sec)?.subjects.find(x => x.subject._id === this.fSubject());
      if (r?.teacher && r.teacher._id !== this.cur()?._id) out.push(`Replaces ${r.teacher.name} in ${c.name}${sec ? ' ' + sec : ''}.`);
    }
    return out;
  });

  ngOnInit(): void {
    this.canEdit = this.auth.hasPermission('class:update');
    if (window.innerWidth < 700) this.view.set('cards');
    this.structure.load().subscribe();
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('q')) this.q.set(qp.get('q')!);
    this.load(qp.get('open') || '');
  }

  count(v: Role): number { const f: any = this.facets(); return v ? f[v] || 0 : f.all || 0; }
  min(a: number, b: number) { return Math.min(a, b); }

  load(openId = ''): void {
    this.loading.set(true); this.failed.set(false);
    const [sortBy, sortOrder] = this.sort().split(':');
    const p: any = { page: this.page(), limit: this.limit(), sortBy, status: this.status() };
    if (sortOrder) p.sortOrder = sortOrder;
    if (this.q().trim()) p.search = this.q().trim();
    if (this.role()) p.role = this.role();
    if (this.dept()) p.department = this.dept();
    if (this.subject()) p.subjectId = this.subject();
    if (this.klass()) p.classId = this.klass();
    this.structure.teachers(p).subscribe({
      next: (d: any) => {
        this.rows.set(d?.data || []); this.total.set(d?.total || 0); this.facetsFull.set(d?.facets || null); this.year.set(d?.academicYear?.name || '');
        this.loading.set(false);
        const c = this.cur(); if (c) { const fresh = (d?.data || []).find((x: any) => x._id === c._id); if (fresh) this.cur.set(fresh); }
        if (openId) { const t = (d?.data || []).find((x: any) => x._id === openId); if (t) this.open(t); else this.structure.teachers({ search: '', limit: 200 }).subscribe((all: any) => { const x = (all?.data || []).find((y: any) => y._id === openId); if (x) this.open(x); }); }
      },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }

  onSearch(v: string): void { this.q.set(v); clearTimeout(this.timer); this.timer = setTimeout(() => { this.page.set(1); this.load(); }, 280); }
  setRole(r: Role): void { this.role.set(r); this.page.set(1); this.load(); }
  set(k: 'dept' | 'subject' | 'klass' | 'sort' | 'status', v: string): void { (this as any)[k].set(v); this.page.set(1); this.load(); }
  clearFilters(): void { this.dept.set(''); this.subject.set(''); this.klass.set(''); this.sort.set('name'); this.status.set('active'); this.page.set(1); this.load(); }
  resetAll(): void { this.q.set(''); this.role.set(''); this.clearFilters(); }
  setView(v: 'cards' | 'list'): void { this.view.set(v); localStorage.setItem('teachers.view', v); this.page.set(1); this.load(); }
  go(p: number): void { this.page.set(p); this.load(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

  line(t: any): string { return [t.designation || 'Teacher', t.department].filter(Boolean).join(' · '); }
  ctText(t: any): string { return t.classTeacherOf.map((c: any) => `${c.className}${c.section ? ' ' + c.section : ''}`).join(', '); }
  wa(phone: string): string { return 'https://wa.me/' + (phone || '').replace(/\D/g, ''); }

  /** Subject → list of "Class 4 A" labels (one per section). */
  subjectGroups(t: any): { id: string; name: string; code: string; secs: string[]; items: { key: string; label: string; classId: string; section: string }[] }[] {
    const m = new Map<string, any>();
    for (const x of t.teaches || []) {
      const g = m.get(x.subject._id) || { id: x.subject._id, name: x.subject.name, code: x.subject.code, secs: [], items: [] };
      for (const s of x.sections) {
        const label = `${this.short(x.class.name)}${s ? s : ''}`;
        g.secs.push(label);
        g.items.push({ key: `${x.class._id}|${s}`, label: `${x.class.name}${s ? ' ' + s : ''}`, classId: x.class._id, section: s });
      }
      m.set(x.subject._id, g);
    }
    return [...m.values()];
  }
  /** "Class 4" → "4", "LKG" → "LKG " */
  private short(n: string): string { const d = n.match(/\d+/); return d ? d[0] : n + ' '; }
  sectionsOf(t: any): { key: string; label: string; classId: string; section: string; students: number }[] {
    const m = new Map<string, any>();
    for (const c of t.classTeacherOf || []) m.set(`${c.classId}|${c.section}`, { key: `${c.classId}|${c.section}`, label: `${c.className}${c.section ? ' ' + c.section : ''}`, classId: c.classId, section: c.section, students: c.students });
    for (const x of t.teaches || []) for (const s of x.sections) {
      const k = `${x.class._id}|${s}`;
      if (!m.has(k)) m.set(k, { key: k, label: `${x.class.name}${s ? ' ' + s : ''}`, classId: x.class._id, section: s, students: this.structure.section(x.class._id, s)?.students ?? 0 });
    }
    return [...m.values()];
  }

  sectionsFor(classId: string): string[] { const c = this.structure.classById(classId); return c ? c.sections.map(s => s.name) : []; }
  firstSection(classId: string): string { return this.sectionsFor(classId)[0] || ''; }
  toggleSec(s: string): void { this.fSecs.update(a => a.includes(s) ? a.filter(x => x !== s) : [...a, s]); }

  open(t: any): void {
    this.cur.set(t); this.adding.set('');
    this.router.navigate([], { queryParams: { open: t._id }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  close(): void { this.cur.set(null); this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true }); }
  startAdd(k: 'ct' | 'sub'): void { this.adding.set(k); this.fClass.set(''); this.fSection.set(''); this.fSubject.set(''); this.fSecs.set([]); }

  private after(msg: string): void {
    this.busy.set(false); this.adding.set(''); this.toast.success(msg);
    this.structure.load(true).subscribe(); this.load();
  }
  private fail = (e: any) => { this.busy.set(false); this.toast.error(e?.error?.message || 'Could not save'); };

  makeClassTeacher(t: any): void {
    const c = this.structure.classById(this.fClass()); if (!c) return;
    this.busy.set(true);
    this.structure.setClassTeacher(c._id, this.fSection() || '_', t._id).subscribe({ next: () => this.after(`${t.firstName} is now class teacher of ${c.name}${this.fSection() ? ' ' + this.fSection() : ''}`), error: this.fail });
  }
  async removeClassTeacher(t: any, c: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `${t.name} will stop being class teacher of ${c.className}${c.section ? ' ' + c.section : ''}. Continue?` }))) return;
    this.busy.set(true);
    this.structure.setClassTeacher(c.classId, c.section || '_', null).subscribe({ next: () => this.after('Class teacher removed'), error: this.fail });
  }
  addSubject(t: any): void {
    const secs = this.fSecs().length ? this.fSecs() : [''];
    this.busy.set(true);
    concat(...secs.map(s => this.structure.setSubjectTeacher(this.fClass(), s || '_', this.fSubject(), t._id))).pipe(toArray()).subscribe({
      next: () => this.after(`${this.o()?.subjects.find(x => x._id === this.fSubject())?.name || 'Subject'} added`), error: this.fail,
    });
  }
  removeSubject(t: any, subjectId: string, p: { classId: string; section: string; label: string }): void {
    this.busy.set(true);
    this.structure.setSubjectTeacher(p.classId, p.section || '_', subjectId, null).subscribe({ next: () => this.after(`Removed from ${p.label}`), error: this.fail });
  }
}
