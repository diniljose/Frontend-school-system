import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { PersonAvatarComponent } from '../../shared/components/person-avatar.component';
import { SidePanelComponent } from '../../shared/components/side-panel.component';
import { AREA_GROUPS, AccessArea, accessAreas, accessHeadline } from '../../shared/utils/access-summary';

import { ConfirmService } from '../../core/services/confirm.service';
type Cat = '' | 'management' | 'teaching' | 'office' | 'support' | 'nologin';
interface StaffRole { code: string; name: string; description: string; permissions: string[]; teaching: boolean; people: number }

const CAT_META: Record<string, { label: string; icon: string; hint: string }> = {
  management: { label: 'Management', icon: 'shield', hint: 'Principal, vice principal, directors, administrators' },
  teaching: { label: 'Teachers', icon: 'teacher', hint: 'Managed on the Teachers screen' },
  office: { label: 'Office', icon: 'wallet', hint: 'Front office, accounts, admissions, library, IT' },
  support: { label: 'Support', icon: 'bus', hint: 'Drivers, security, housekeeping, kitchen, maintenance' },
};
const JOB_IDEAS: Record<string, string[]> = {
  management: ['Principal', 'Vice principal', 'Director', 'Administrator', 'Academic coordinator', 'Head of office'],
  office: ['Receptionist', 'Accountant', 'Cashier', 'Admissions officer', 'Office assistant', 'Librarian', 'IT support', 'Counsellor', 'Nurse'],
  support: ['Bus driver', 'Bus attendant', 'Security guard', 'Housekeeping', 'Cook', 'Gardener', 'Electrician', 'Peon'],
};

/**
 * Everyone who works at the school, not only teachers: management, office and support staff.
 * For each person you can see what their job is and, in plain words, what they can do in the app.
 */
@Component({
  selector: 'app-staff-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HasPermissionDirective, IconComponent, PersonAvatarComponent, SidePanelComponent],
  template: `
    <div class="page">
      <header class="top">
        <div>
          <h1>Staff</h1>
          <p class="sum">{{ facets().all }} {{ status() === 'inactive' ? 'former' : '' }} {{ facets().all === 1 ? 'person' : 'people' }} work here: management, teachers, office and support</p>
        </div>
        <div class="top-act">
          <a *appHasPermission="'role:view'" routerLink="/roles" class="btn btn-ghost"><app-icon name="shield" [size]="16" /> Roles and access</a>
          <button *appHasPermission="'user:create'" type="button" class="btn btn-primary" (click)="startAdd()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add staff</button>
        </div>
      </header>

      <div class="chips" role="tablist" aria-label="Show">
        @for (c of chips; track c.v) {
          <button type="button" role="tab" [class.on]="cat() === c.v" [attr.aria-selected]="cat() === c.v" (click)="setCat(c.v)">
            <app-icon [name]="c.icon" [size]="15" /> {{ c.label }} <span class="n">{{ count(c.v) }}</span>
          </button>
        }
      </div>

      <div class="bar">
        <label class="search">
          <app-icon name="search" [size]="17" />
          <input type="search" [ngModel]="q()" (ngModelChange)="onSearch($event)" placeholder="Search name, job, phone" aria-label="Search staff" />
        </label>
        <select class="form-select st" [ngModel]="status()" (ngModelChange)="status.set($event); page.set(1); load()" aria-label="Status">
          <option value="active">Working now</option><option value="inactive">Left</option><option value="all">Everyone</option>
        </select>
        <div class="seg" role="group" aria-label="View">
          <button type="button" [class.on]="view() === 'cards'" (click)="setView('cards')" aria-label="Cards"><app-icon name="grid" [size]="16" /></button>
          <button type="button" [class.on]="view() === 'list'" (click)="setView('list')" aria-label="List"><app-icon name="list" [size]="16" /></button>
        </div>
      </div>

      @if (cat() === 'teaching') {
        <div class="note"><app-icon name="info" [size]="16" /><span>Teachers’ classes and subjects are set on the <a routerLink="/teachers">Teachers</a> screen. Tap a teacher to go there.</span></div>
      }

      @if (loading() && !rows().length) {
        <div class="grid">@for (i of [1, 2, 3, 4, 5, 6]; track i) { <div class="card sk"></div> }</div>
      } @else if (failed()) {
        <div class="empty"><app-icon name="alert" [size]="30" /><h3>Staff didn’t load</h3><p>Check your connection and try again.</p><button class="btn btn-primary" (click)="load()">Try again</button></div>
      } @else if (!rows().length) {
        <div class="empty">
          <app-icon name="users" [size]="34" />
          @if (q() || cat()) { <h3>Nobody matches</h3><p>Try another name or pick “All”.</p><button class="btn btn-ghost" (click)="resetAll()">Show everyone</button> }
          @else { <h3>No staff added yet</h3><p>Add your office and support staff. App access is optional.</p><button *appHasPermission="'user:create'" class="btn btn-primary" (click)="startAdd()"><app-icon name="plus" [size]="16" /> Add staff</button> }
        </div>
      } @else if (view() === 'cards') {
        <div class="grid" [class.dim]="loading()">
          @for (p of rows(); track p.kind + p._id) {
            <article class="card" tabindex="0" (click)="open(p)" (keydown.enter)="open(p)" [attr.aria-label]="p.name">
              <div class="th">
                <app-person-avatar [name]="p.name" [photo]="p.photo" [size]="48" [dot]="p.isActive ? '' : 'off'" />
                <div class="tn"><h3>{{ p.name }}</h3><small>{{ job(p) }}</small></div>
                <span class="cat" [attr.data-c]="p.category" [title]="catLabel(p.category)"><app-icon [name]="catIcon(p.category)" [size]="14" /></span>
              </div>
              @if (p.login) {
                <div class="role" [class.paused]="!p.login.isActive"><app-icon name="shield" [size]="13" /> {{ p.login.roleName }} @if (!p.login.isActive) { <em>· paused</em> }</div>
                <div class="can">
                  <span class="cl">Can use</span>
                  @for (a of headline(p).shown; track a.key) { <span class="ar" [title]="a.label + ': ' + a.words" [attr.aria-label]="a.label + ': ' + a.words"><app-icon [name]="a.icon" [size]="14" /> {{ a.label }}</span> }
                  @if (headline(p).more) { <span class="ar m">+{{ headline(p).more }}</span> }
                  @if (!headline(p).shown.length) { <span class="muted small">Only their own dashboard</span> }
                </div>
              } @else {
                <div class="role none"><app-icon name="user" [size]="13" /> No app login @if (p.kind === 'teacher') { <em>· set up on Teachers</em> }</div>
                <p class="muted small nl">{{ p.kind === 'teacher' ? (p.isClassTeacher ? 'Class teacher' : 'Teacher') : 'Listed for records and contact only.' }}</p>
              }
              <footer class="tf">
                <span class="muted small">{{ p.department || catLabel(p.category) }}</span>
                <span class="contact" (click)="$event.stopPropagation()">
                  @if (p.phone) { <a [href]="'tel:' + p.phone" class="cbtn" [attr.aria-label]="'Call ' + p.name" title="Call"><app-icon name="phone" [size]="15" /></a> }
                  @if (p.email) { <a [href]="'mailto:' + p.email" class="cbtn" [attr.aria-label]="'Email ' + p.name" title="Email"><app-icon name="mail" [size]="15" /></a> }
                </span>
              </footer>
            </article>
          }
        </div>
      } @else {
        <div class="table-wrap" [class.dim]="loading()">
          <table class="tbl">
            <thead><tr><th>Name</th><th>Group</th><th>App access</th><th>Can use</th><th>Contact</th></tr></thead>
            <tbody>
              @for (p of rows(); track p.kind + p._id) {
                <tr (click)="open(p)" tabindex="0" (keydown.enter)="open(p)">
                  <td><div class="pc"><app-person-avatar [name]="p.name" [photo]="p.photo" [size]="34" [dot]="p.isActive ? '' : 'off'" /><div><b>{{ p.name }}</b><small>{{ job(p) }}</small></div></div></td>
                  <td><span class="cat sm" [attr.data-c]="p.category"><app-icon [name]="catIcon(p.category)" [size]="13" /></span> {{ catLabel(p.category) }}</td>
                  <td>@if (p.login) { <span class="role sm" [class.paused]="!p.login.isActive">{{ p.login.roleName }}@if (!p.login.isActive) { <em> · paused</em> }</span> } @else { <span class="muted">No login</span> }</td>
                  <td class="w-c">@if (p.login) { <span class="ics">@for (a of headline(p, 6).shown; track a.key) { <span class="ic" [title]="a.label + ': ' + a.words"><app-icon [name]="a.icon" [size]="14" /></span> } @if (headline(p, 6).more) { <small class="muted">+{{ headline(p, 6).more }}</small> }</span> } @else { <span class="muted">—</span> }</td>
                  <td (click)="$event.stopPropagation()"><span class="contact">
                    @if (p.phone) { <a [href]="'tel:' + p.phone" class="cbtn" [attr.aria-label]="'Call ' + p.name"><app-icon name="phone" [size]="15" /></a> }
                    @if (p.email) { <a [href]="'mailto:' + p.email" class="cbtn" [attr.aria-label]="'Email ' + p.name"><app-icon name="mail" [size]="15" /></a> }
                  </span></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (total() > limit) {
        <nav class="pager" aria-label="Pages">
          <span>{{ (page() - 1) * limit + 1 }}–{{ min(page() * limit, total()) }} of {{ total() }}</span>
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="page() <= 1" (click)="go(page() - 1)" aria-label="Previous page"><app-icon name="chevron-left" [size]="16" /></button>
          <button type="button" class="btn btn-ghost btn-sm" [disabled]="page() >= pages()" (click)="go(page() + 1)" aria-label="Next page"><app-icon name="chevron-right" [size]="16" /></button>
        </nav>
      }
    </div>

    <!-- one person -->
    <app-side-panel [open]="!!cur()" (closed)="close()" width="540px">
      @if (cur(); as P) {
        <div panel-head class="ph">
          <app-person-avatar [name]="P.name" [photo]="P.photo" [size]="56" [dot]="P.isActive ? 'ok' : 'off'" />
          <div><h2>{{ P.name }}</h2><p>{{ job(P) }} · {{ catLabel(P.category) }}</p></div>
        </div>
      }
      @if (cur(); as P) {
        <div class="contacts">
          @if (P.phone) { <a class="btn btn-secondary btn-sm" [href]="'tel:' + P.phone"><app-icon name="phone" [size]="15" /> Call</a>
            <a class="btn btn-secondary btn-sm" [href]="wa(P.phone)" target="_blank" rel="noopener"><app-icon name="send" [size]="15" /> WhatsApp</a> }
          @if (P.email) { <a class="btn btn-secondary btn-sm" [href]="'mailto:' + P.email"><app-icon name="mail" [size]="15" /> Email</a> }
          @if (!P.phone && !P.email) { <span class="muted small">No phone or email saved.</span> }
        </div>
        @if (!P.isActive) { <div class="note warnb"><app-icon name="info" [size]="16" /><span>Marked as no longer working here.</span></div> }

        <h4 class="sub">App access</h4>
        <div class="box">
          @if (P.login; as L) {
            <div class="item"><span class="ib"><app-icon name="shield" [size]="16" /></span>
              <div class="it"><b>Signs in as {{ L.email }}</b><small>{{ L.isActive ? 'Can sign in' : 'Paused, cannot sign in' }}@if (L.lastLogin) { · last seen {{ L.lastLogin | date:'d MMM, h:mm a' }} }</small></div>
            </div>
            @if (canUpdate) {
              <div class="addf">
                <label class="fl"><span>Role</span>
                  <select class="form-select" [ngModel]="L.roleCode" (ngModelChange)="changeRole(P, $event)" [disabled]="busy() || isMe(P)" aria-label="Role">
                    @for (r of pickRoles(L.roleCode); track r.code) { <option [value]="r.code">{{ r.name }}</option> }
                  </select></label>
                @if (isMe(P)) { <p class="muted small">This is you. Someone else must change your access.</p> }
                <div class="addb">
                  @if (!isMe(P)) { <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy()" (click)="setActive(P, !L.isActive)"><app-icon [name]="L.isActive ? 'x' : 'check'" [size]="15" /> {{ L.isActive ? 'Pause access' : 'Turn access back on' }}</button> }
                  @if (pwOpen()) {
                    <input class="form-input" type="password" [(ngModel)]="newPw" placeholder="New password" aria-label="New password" autocomplete="new-password" />
                    <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !pwOk(newPw)" (click)="resetPw(P)">Save</button>
                  } @else { <button type="button" class="link" (click)="pwOpen.set(true)">Set a new password</button> }
                </div>
                @if (pwOpen() && newPw && !pwOk(newPw)) { <p class="warn small"><app-icon name="info" [size]="13" /> At least 8 characters with a letter and a number.</p> }
              </div>
            }
          } @else if (P.kind === 'teacher') {
            <p class="muted small pad">Teachers get app access from the Teachers screen.</p>
          } @else if (canUpdate && P.kind === 'staff') {
            @if (giving()) {
              <div class="addf">
                <label class="fl"><span>Email to sign in with</span><input class="form-input" type="email" [(ngModel)]="g.email" autocomplete="off" /></label>
                <label class="fl"><span>Password</span><input class="form-input" type="password" [(ngModel)]="g.password" autocomplete="new-password" /></label>
                @if (g.password && !pwOk(g.password)) { <p class="warn small"><app-icon name="info" [size]="13" /> At least 8 characters with a letter and a number.</p> }
                <label class="fl"><span>Role</span><select class="form-select" [(ngModel)]="g.roleCode"><option value="">Pick a role…</option>@for (r of pickRoles(''); track r.code) { <option [value]="r.code">{{ r.name }}</option> }</select></label>
                @if (g.roleCode) { <p class="muted small">{{ roleWords(g.roleCode) }}</p> }
                <div class="addb"><button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !g.email || !pwOk(g.password) || !g.roleCode" (click)="giveAccess(P)">Give access</button><button type="button" class="link" (click)="giving.set(false)">Cancel</button></div>
              </div>
            } @else {
              <p class="muted small pad">No app login. That’s fine for staff who don’t need the app.</p>
              <button type="button" class="btn btn-ghost btn-sm addbtn" (click)="startGive(P)"><app-icon name="user-plus" [size]="15" /> Give app access</button>
            }
          } @else { <p class="muted small pad">No app login.</p> }
        </div>

        @if (P.login) {
          <h4 class="sub">What {{ P.firstName || P.name }} can do</h4>
          <div class="areas">
            @for (grp of grouped(P.login.permissions); track grp.name) {
              <div class="ag"><small>{{ grp.name }}</small>
                @for (a of grp.items; track a.key) {
                  <div class="arow"><span class="ai"><app-icon [name]="a.icon" [size]="15" /></span><b>{{ a.label }}</b><span class="lv" [attr.data-l]="a.level">{{ a.words }}</span></div>
                }
              </div>
            } @empty { <p class="muted small">Only their own dashboard.</p> }
            <p class="muted small">This comes from the “{{ P.login.roleName }}” role. @if (canRoles) { <a routerLink="/roles">Change what this role can do</a> }</p>
          </div>
        }

        @if (P.kind === 'staff') {
          <h4 class="sub">Details</h4>
          @if (canUpdate) {
            <div class="form">
              <label class="fl"><span>First name</span><input class="form-input" [(ngModel)]="e.firstName" /></label>
              <label class="fl"><span>Last name</span><input class="form-input" [(ngModel)]="e.lastName" /></label>
              <label class="fl"><span>Group</span><select class="form-select" [(ngModel)]="e.category">@for (c of staffCats; track c) { <option [value]="c">{{ catLabel(c) }}</option> }</select></label>
              <label class="fl"><span>Job</span><input class="form-input" [(ngModel)]="e.designation" [attr.list]="'jobs-' + e.category" /></label>
              <label class="fl"><span>Department</span><input class="form-input" [(ngModel)]="e.department" /></label>
              <label class="fl"><span>Joined on</span><input class="form-input" type="date" [(ngModel)]="e.joiningDate" /></label>
              <label class="fl"><span>Phone</span><input class="form-input" type="tel" [(ngModel)]="e.phone" /></label>
              <label class="fl"><span>Email</span><input class="form-input" type="email" [(ngModel)]="e.email" /></label>
              <label class="fl wide"><span>Notes</span><textarea class="form-input" rows="2" [(ngModel)]="e.notes"></textarea></label>
            </div>
          } @else {
            <dl class="facts">
              <div><dt>Job</dt><dd>{{ P.designation || '—' }}</dd></div><div><dt>Department</dt><dd>{{ P.department || '—' }}</dd></div>
              <div><dt>Phone</dt><dd>{{ P.phone || '—' }}</dd></div><div><dt>Email</dt><dd>{{ P.email || '—' }}</dd></div>
              <div><dt>Joined</dt><dd>{{ P.joiningDate ? (P.joiningDate | date:'d MMM y') : '—' }}</dd></div>
            </dl>
          }
        } @else if (P.kind === 'account') {
          <div class="note"><app-icon name="info" [size]="16" /><span>This person has an app account but no staff details yet. Edit their name and phone on the <a routerLink="/users">Users</a> screen.</span></div>
        }
      }
      <div panel-foot>
        @if (cur(); as P) {
          @if (P.kind === 'staff' && canUpdate) {
            <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !e.firstName?.trim()" (click)="saveDetails(P)"><app-icon name="check" [size]="15" /> Save details</button>
            @if (P.isActive) { <button type="button" class="btn btn-ghost btn-sm danger" [disabled]="busy()" (click)="markLeft(P)">No longer works here</button> }
            @else { <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy()" (click)="markBack(P)">Working here again</button> }
          }
          @if (P.kind === 'teacher') { <a class="btn btn-primary btn-sm" [routerLink]="['/teachers']" [queryParams]="{ open: P._id }"><app-icon name="teacher" [size]="15" /> Open in Teachers</a> }
        }
      </div>
    </app-side-panel>

    <!-- add staff -->
    <app-side-panel [open]="adding()" (closed)="adding.set(false)" title="Add staff" subtitle="Office, management or support. App access is optional." width="540px">
      @if (adding()) {
        <h4 class="sub">Which group?</h4>
        <div class="cats" role="radiogroup" aria-label="Group">
          @for (c of staffCats; track c) {
            <label class="copt" [class.on]="n.category === c"><input type="radio" name="ncat" [value]="c" [(ngModel)]="n.category" />
              <span class="cat" [attr.data-c]="c"><app-icon [name]="catIcon(c)" [size]="16" /></span>
              <span><b>{{ catLabel(c) }}</b><small>{{ catHint(c) }}</small></span>
            </label>
          }
        </div>
        <div class="form">
          <label class="fl"><span>First name *</span><input class="form-input" [(ngModel)]="n.firstName" autocomplete="off" /></label>
          <label class="fl"><span>Last name</span><input class="form-input" [(ngModel)]="n.lastName" autocomplete="off" /></label>
          <label class="fl"><span>Job</span><input class="form-input" [(ngModel)]="n.designation" [attr.list]="'jobs-' + n.category" placeholder="e.g. {{ jobIdeas(n.category)[0] }}" /></label>
          <label class="fl"><span>Department</span><input class="form-input" [(ngModel)]="n.department" /></label>
          <label class="fl"><span>Phone</span><input class="form-input" type="tel" [(ngModel)]="n.phone" /></label>
          <label class="fl"><span>Email</span><input class="form-input" type="email" [(ngModel)]="n.email" /></label>
          <label class="fl"><span>Joined on</span><input class="form-input" type="date" [(ngModel)]="n.joiningDate" /></label>
        </div>
        <div class="jobs">@for (j of jobIdeas(n.category); track j) { <button type="button" class="jchip" [class.on]="n.designation === j" (click)="n.designation = j">{{ j }}</button> }</div>

        <label class="tog"><input type="checkbox" [(ngModel)]="n.withLogin" /> <span><b>Give app access</b><small>They can sign in and use the parts their role allows.</small></span></label>
        @if (n.withLogin) {
          <div class="form">
            <label class="fl"><span>Email to sign in with *</span><input class="form-input" type="email" [(ngModel)]="n.loginEmail" [placeholder]="n.email || ''" autocomplete="off" /></label>
            <label class="fl"><span>Password *</span><input class="form-input" type="password" [(ngModel)]="n.password" autocomplete="new-password" /></label>
            <label class="fl wide"><span>Role *</span><select class="form-select" [(ngModel)]="n.roleCode"><option value="">Pick a role…</option>@for (r of pickRoles(''); track r.code) { <option [value]="r.code">{{ r.name }}</option> }</select></label>
          </div>
          @if (n.password && !pwOk(n.password)) { <p class="warn small"><app-icon name="info" [size]="13" /> At least 8 characters with a letter and a number.</p> }
          @if (n.roleCode) {
            <div class="areas mini">@for (a of areasOf(n.roleCode); track a.key) { <span class="ar" [title]="a.words"><app-icon [name]="a.icon" [size]="14" /> {{ a.label }}</span> } @empty { <span class="muted small">This role can only see its own dashboard.</span> }</div>
          }
        }
      }
      <div panel-foot>
        <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !canSaveNew()" (click)="saveNew()"><app-icon name="check" [size]="15" /> Add {{ n.firstName || 'staff' }}</button>
        <button type="button" class="btn btn-ghost btn-sm" (click)="adding.set(false)">Cancel</button>
      </div>
    </app-side-panel>

    @for (c of staffCats; track c) { <datalist [id]="'jobs-' + c">@for (j of jobIdeas(c); track j) { <option [value]="j"></option> }</datalist> }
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
    .search { flex: 1; display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 14px; border: 1px solid var(--border-color); background: var(--bg-surface-solid); color: var(--text-muted); min-width: 0; }
    .search:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent); }
    .search input { flex: 1; border: 0; outline: 0; background: transparent; font: inherit; font-size: 15px; color: var(--text-primary); min-width: 0; }
    .st { height: 46px; width: auto; min-width: 140px; }
    .seg { display: inline-flex; padding: 4px; border-radius: 12px; background: var(--bg-muted); gap: 2px; }
    .seg button { display: inline-grid; place-items: center; border: 0; background: none; width: 38px; height: 36px; border-radius: 9px; color: var(--text-muted); cursor: pointer; }
    .seg button.on { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    .note { display: flex; gap: 10px; align-items: flex-start; padding: 11px 14px; border-radius: 14px; background: color-mix(in srgb, var(--brand) 6%, transparent); border: 1px solid color-mix(in srgb, var(--brand) 20%, var(--border-light)); color: var(--text-secondary); font-size: 13.5px; margin-bottom: 12px; }
    .note app-icon { color: var(--brand); flex-shrink: 0; margin-top: 1px; } .note a { color: var(--brand); font-weight: 700; }
    .note.warnb { background: color-mix(in srgb, var(--warning-base) 8%, transparent); border-color: color-mix(in srgb, var(--warning-base) 30%, var(--border-light)); } .note.warnb app-icon { color: var(--warning-base); }
    .link { border: 0; background: none; color: var(--brand); font: inherit; font-size: 13.5px; font-weight: 700; cursor: pointer; padding: 8px; }

    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; transition: opacity .2s; }
    .dim { opacity: .55; pointer-events: none; }
    .card { display: flex; flex-direction: column; gap: 10px; padding: 16px; border-radius: 20px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: var(--shadow-sm); cursor: pointer; transition: border-color .2s, box-shadow .2s; min-width: 0; }
    .card:hover { border-color: color-mix(in srgb, var(--brand) 40%, var(--border-light)); } .card:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .card.sk { height: 190px; cursor: default; animation: pulse 1.2s ease-in-out infinite alternate; } @keyframes pulse { to { opacity: .5; } }
    .th { display: flex; align-items: center; gap: 12px; } .tn { min-width: 0; flex: 1; } .tn h3 { margin: 0; font-size: 16.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tn small { display: block; color: var(--text-muted); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cat { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; flex-shrink: 0; background: var(--bg-muted); color: var(--text-secondary); }
    .cat.sm { width: 24px; height: 24px; border-radius: 7px; display: inline-grid; vertical-align: middle; margin-right: 4px; }
    .cat[data-c="management"] { background: var(--brand-soft); color: var(--brand); }
    .cat[data-c="office"] { background: var(--bg-muted); color: var(--text-secondary); }
    .cat[data-c="support"] { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .cat[data-c="teaching"] { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--warning-base); }
    .role { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 700; color: var(--brand); background: var(--brand-soft); max-width: 100%; }
    .role em { font-style: normal; color: var(--warning-base); } .role.paused { background: var(--bg-muted); color: var(--text-secondary); }
    .role.none { background: var(--bg-muted); color: var(--text-muted); } .role.none em { color: var(--text-muted); font-weight: 600; }
    .role.sm { padding: 3px 9px; white-space: nowrap; }
    .can { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; } .cl { font-size: 12px; color: var(--text-muted); font-weight: 650; margin-right: 2px; }
    .ar { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 8px; font-size: 12px; font-weight: 650; background: var(--bg-muted); color: var(--text-secondary); white-space: nowrap; } .ar.m { background: none; }
    .nl { margin: 0; }
    .tf { margin-top: auto; display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 10px; border-top: 1px solid var(--border-light); min-height: 43px; }
    .tf > .muted { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .contact { display: inline-flex; gap: 4px; flex-shrink: 0; }
    .cbtn { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: var(--text-muted); border: 1px solid var(--border-light); } .cbtn:hover { color: var(--brand); border-color: var(--brand); }
    .table-wrap { overflow: auto; border-radius: 18px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); }
    .tbl { width: 100%; border-collapse: collapse; font-size: 14px; }
    .tbl th { text-align: left; font-size: 12px; font-weight: 700; color: var(--text-muted); padding: 12px 14px; background: var(--bg-surface); border-bottom: 1px solid var(--border-light); white-space: nowrap; }
    .tbl td { padding: 10px 14px; border-bottom: 1px solid var(--border-light); vertical-align: middle; white-space: nowrap; }
    .tbl tbody tr { cursor: pointer; } .tbl tbody tr:hover { background: color-mix(in srgb, var(--brand) 5%, transparent); }
    .pc { display: flex; align-items: center; gap: 10px; min-width: 200px; } .pc > div { min-width: 0; } .pc b { display: block; } .pc small { color: var(--text-muted); font-size: 12.5px; }
    .w-c { min-width: 150px; } .ics { display: inline-flex; gap: 4px; align-items: center; }
    .ic { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; background: var(--bg-muted); color: var(--text-secondary); }
    .muted { color: var(--text-muted); } .small { font-size: 13px; } .pad { padding: 6px 2px; margin: 0; }
    .pager { display: flex; justify-content: flex-end; align-items: center; gap: 8px; color: var(--text-muted); font-size: 13.5px; }
    .empty { text-align: center; padding: 60px 20px; color: var(--text-muted); border-radius: 20px; border: 1px dashed var(--border-color); }
    .empty h3 { color: var(--text-primary); margin: 12px 0 4px; } .empty p { margin: 0 0 16px; }

    .ph { display: flex; align-items: center; gap: 14px; min-width: 0; } .ph > div { min-width: 0; } .ph h2 { margin: 0; font-size: 20px; overflow-wrap: anywhere; } .ph p { margin: 2px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .contacts { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .sub { margin: 4px 0 8px; font-size: 13px; color: var(--text-muted); font-weight: 700; }
    .box { border: 1px solid var(--border-light); border-radius: 14px; padding: 6px 12px; margin-bottom: 16px; }
    .item { display: flex; align-items: center; gap: 12px; padding: 8px 0; }
    .ib { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); flex-shrink: 0; }
    .it { flex: 1; min-width: 0; } .it b { display: block; font-size: 14px; overflow-wrap: anywhere; } .it small { color: var(--text-muted); font-size: 12.5px; }
    .addbtn { margin: 4px 0 8px; }
    .addf { display: flex; flex-direction: column; gap: 8px; padding: 8px 0 10px; }
    .addb { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; } .addb .form-input { width: auto; flex: 1; min-width: 150px; }
    .fl { display: flex; flex-direction: column; gap: 5px; min-width: 0; } .fl > span { font-size: 12.5px; font-weight: 650; color: var(--text-muted); }
    .warn { display: flex; gap: 6px; align-items: flex-start; color: var(--warning-base); margin: 0; font-weight: 600; }
    .areas { display: flex; flex-direction: column; gap: 12px; margin-bottom: 16px; } .areas p { margin: 0; } .areas a { color: var(--brand); font-weight: 700; }
    .areas.mini { flex-direction: row; flex-wrap: wrap; gap: 5px; margin: 8px 0 0; }
    .ag { border: 1px solid var(--border-light); border-radius: 14px; padding: 8px 12px; } .ag > small { display: block; font-size: 12px; font-weight: 700; color: var(--text-muted); margin-bottom: 2px; }
    .arow { display: flex; align-items: center; gap: 10px; padding: 6px 0; } .arow + .arow { border-top: 1px solid var(--border-light); }
    .ai { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; background: var(--bg-muted); color: var(--text-secondary); flex-shrink: 0; }
    .arow b { flex: 1; font-size: 13.5px; min-width: 0; }
    .lv { font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); text-align: right; }
    .lv[data-l="change"] { background: var(--brand-soft); color: var(--brand); }
    .lv[data-l="full"] { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: var(--warning-base); }
    .form { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; } .form .wide { grid-column: 1 / -1; }
    .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 0; } .facts div { padding: 10px 12px; border-radius: 12px; background: var(--bg-muted); min-width: 0; }
    .facts dt { font-size: 12px; color: var(--text-muted); font-weight: 650; } .facts dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
    .cats { display: grid; gap: 8px; margin-bottom: 14px; }
    .copt { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--border-light); cursor: pointer; }
    .copt input { position: absolute; opacity: 0; pointer-events: none; }
    .copt.on { border-color: var(--brand); background: color-mix(in srgb, var(--brand) 5%, transparent); box-shadow: 0 0 0 1px var(--brand); }
    .copt:focus-within { outline: 2px solid var(--brand); outline-offset: 2px; }
    .copt b { display: block; font-size: 14px; } .copt small { color: var(--text-muted); font-size: 12.5px; }
    .jobs { display: flex; flex-wrap: wrap; gap: 6px; margin: -2px 0 14px; }
    .jchip { border: 1px solid var(--border-light); background: var(--bg-surface-solid); border-radius: 999px; padding: 5px 11px; font: inherit; font-size: 12.5px; font-weight: 650; color: var(--text-secondary); cursor: pointer; }
    .jchip.on, .jchip:hover { border-color: var(--brand); color: var(--brand); }
    .tog { display: flex; gap: 10px; align-items: flex-start; padding: 12px; border-radius: 14px; background: var(--bg-muted); margin-bottom: 12px; cursor: pointer; }
    .tog input { margin-top: 3px; accent-color: var(--brand); width: 17px; height: 17px; } .tog b { display: block; font-size: 14px; } .tog small { color: var(--text-muted); font-size: 12.5px; }
    .danger { color: var(--danger-base); }

    @media (max-width: 760px) {
      .top-act .btn-ghost { display: none; }
      .seg { display: none; }
      .st { min-width: 0; width: 118px; }
      .grid { grid-template-columns: 1fr; }
      .form, .facts { grid-template-columns: 1fr; }
    }
  `],
})
export class StaffListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly chips: { v: Cat; label: string; icon: string }[] = [
    { v: '', label: 'All', icon: 'users' }, { v: 'management', label: 'Management', icon: 'shield' }, { v: 'teaching', label: 'Teachers', icon: 'teacher' },
    { v: 'office', label: 'Office', icon: 'wallet' }, { v: 'support', label: 'Support', icon: 'bus' }, { v: 'nologin', label: 'No app login', icon: 'user' },
  ];
  readonly staffCats = ['management', 'office', 'support'];
  readonly limit = 30;
  readonly rows = signal<any[]>([]);
  readonly total = signal(0);
  readonly facetsRaw = signal<any>(null);
  readonly roles = signal<StaffRole[]>([]);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly q = signal('');
  readonly cat = signal<Cat>('');
  readonly status = signal('active');
  readonly page = signal(1);
  readonly view = signal<'cards' | 'list'>((localStorage.getItem('staff.view') as any) || 'cards');
  readonly cur = signal<any>(null);
  readonly adding = signal(false);
  readonly giving = signal(false);
  readonly pwOpen = signal(false);
  readonly busy = signal(false);
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit)));
  readonly facets = computed(() => this.facetsRaw() || { all: 0, management: 0, teaching: 0, office: 0, support: 0, noLogin: 0 });
  canUpdate = false; canRoles = false;
  e: any = {}; n: any = {}; g: any = {}; newPw = '';
  private timer: any;
  private headCache = new WeakMap<any, any>();

  ngOnInit(): void {
    this.canUpdate = this.auth.hasPermission('user:update');
    this.canRoles = this.auth.hasPermission('role:update');
    if (window.innerWidth < 760) this.view.set('cards');
    const qp = this.route.snapshot.queryParamMap;
    const c = qp.get('group') as Cat; if (c && this.chips.some(x => x.v === c)) this.cat.set(c);
    this.api.get<any>('/staff/roles').subscribe({ next: (r: any) => this.roles.set(r?.data?.data || r?.data || []), error: () => {} });
    this.load(qp.get('open') || '');
  }

  load(openId = ''): void {
    this.loading.set(true); this.failed.set(false);
    const c = this.cat();
    this.api.get<any>('/staff', {
      search: this.q().trim() || undefined, status: this.status(), page: this.page(), limit: this.limit,
      category: c && c !== 'nologin' ? c : undefined, login: c === 'nologin' ? 'no' : undefined,
    }).subscribe({
      next: (r: any) => {
        const d = r?.data || {};
        this.rows.set(d.data || []); this.total.set(d.total || 0); this.facetsRaw.set(d.facets || null); this.loading.set(false);
        if (openId) { const p = (d.data || []).find((x: any) => x._id === openId); if (p) this.open(p); }
        const cur = this.cur(); if (cur) { const fresh = (d.data || []).find((x: any) => x._id === cur._id && x.kind === cur.kind); if (fresh) this.cur.set(fresh); }
      },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }

  count(v: Cat): number { const f = this.facets(); return v === '' ? f.all : v === 'nologin' ? f.noLogin : f[v] || 0; }
  setCat(v: Cat): void { this.cat.set(v); this.page.set(1); this.load(); }
  setView(v: 'cards' | 'list'): void { this.view.set(v); try { localStorage.setItem('staff.view', v); } catch {} }
  onSearch(v: string): void { this.q.set(v); clearTimeout(this.timer); this.timer = setTimeout(() => { this.page.set(1); this.load(); }, 300); }
  resetAll(): void { this.q.set(''); this.cat.set(''); this.status.set('active'); this.page.set(1); this.load(); }
  go(p: number): void { this.page.set(p); this.load(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  min(a: number, b: number) { return Math.min(a, b); }

  catLabel(c: string) { return CAT_META[c]?.label || c; }
  catIcon(c: string) { return CAT_META[c]?.icon || 'user'; }
  catHint(c: string) { return CAT_META[c]?.hint || ''; }
  jobIdeas(c: string) { return JOB_IDEAS[c] || []; }
  job(p: any) { return p.designation || this.catLabel(p.category); }
  wa(phone: string) { return 'https://wa.me/' + String(phone).replace(/\D/g, ''); }
  pwOk(p: string) { return !!p && p.length >= 8 && p.length <= 64 && /[A-Za-z]/.test(p) && /\d/.test(p); }
  isMe(p: any) { const u: any = this.auth.user(); const id = String(u?._id || u?.id || ''); return !!p.login && !!id && p.login.userId === id; }

  headline(p: any, max = 4) {
    const key = p.login; if (!key) return { shown: [], more: 0 };
    const k = max + ':' + (key.permissions || []).length;
    let c = this.headCache.get(key); if (!c || c.k !== k) { c = { k, v: accessHeadline(key.permissions, max) }; this.headCache.set(key, c); }
    return c.v;
  }
  grouped(perms: string[]): { name: string; items: AccessArea[] }[] {
    const all = accessAreas(perms);
    return AREA_GROUPS.map(name => ({ name, items: all.filter(a => a.group === name) })).filter(g => g.items.length);
  }
  /** Roles a staff member can be given. Teaching roles are set on the Teachers screen; keep the current one so the picker shows it. */
  pickRoles(current: string): StaffRole[] { return this.roles().filter(r => !r.teaching || r.code === current); }
  areasOf(code: string) { return accessAreas(this.roles().find(r => r.code === code)?.permissions || []); }
  roleWords(code: string) { const a = this.areasOf(code).map(x => x.label); return a.length ? 'Can use: ' + a.slice(0, 6).join(', ') + (a.length > 6 ? ` and ${a.length - 6} more` : '') : 'Only their own dashboard.'; }

  open(p: any): void {
    if (p.kind === 'teacher') { this.router.navigate(['/teachers'], { queryParams: { open: p._id } }); return; }
    this.cur.set(p); this.giving.set(false); this.pwOpen.set(false); this.newPw = '';
    this.e = { firstName: p.firstName, lastName: p.lastName, category: p.category, designation: p.designation || '', department: p.department || '', phone: p.phone || '', email: p.email || '', notes: p.notes || '', joiningDate: p.joiningDate ? String(p.joiningDate).slice(0, 10) : '' };
    this.router.navigate([], { queryParams: { open: p._id }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  close(): void { this.cur.set(null); this.router.navigate([], { queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true }); }

  private err(e: any, title: string) { const m = e?.error?.message; this.toast.error(title, Array.isArray(m) ? m[0] : m || 'Please try again.'); this.busy.set(false); }
  private loginCall(p: any, body: any, done: string) {
    this.busy.set(true);
    this.api.put<any>(`/staff/${p.kind}/${p.kind === 'account' ? p.login.userId : p._id}/login`, body).subscribe({
      next: () => { this.busy.set(false); this.toast.success(done); this.pwOpen.set(false); this.newPw = ''; this.giving.set(false); this.load(); },
      error: (e) => { this.err(e, 'Access not changed'); this.load(); },
    });
  }
  changeRole(p: any, code: string) { if (code && code !== p.login.roleCode) this.loginCall(p, { roleCode: code }, `${p.firstName || p.name} is now ${this.roles().find(r => r.code === code)?.name || code}`); }
  setActive(p: any, on: boolean) { this.loginCall(p, { isActive: on }, on ? 'Access turned back on' : 'Access paused'); }
  resetPw(p: any) { this.loginCall(p, { password: this.newPw }, 'New password saved'); }
  startGive(p: any) { this.g = { email: p.email || '', password: '', roleCode: '' }; this.giving.set(true); }
  giveAccess(p: any) { this.loginCall(p, { email: this.g.email.trim(), password: this.g.password, roleCode: this.g.roleCode }, `${p.firstName || p.name} can now sign in`); }

  saveDetails(p: any) {
    this.busy.set(true);
    const b: any = { ...this.e, firstName: this.e.firstName.trim() };
    if (!b.email) delete b.email;
    this.api.patch<any>(`/staff/${p._id}`, b).subscribe({ next: () => { this.busy.set(false); this.toast.success('Details saved'); this.load(); }, error: (e) => this.err(e, 'Details not saved') });
  }
  async markLeft(p: any) {
    if (!(await this.confirmBox.ask({ title: `Mark ${p.name} as no longer working here?${p.login ? ' Their app access will stop too.' : ''}`, danger: true }))) return;
    this.busy.set(true);
    this.api.patch<any>(`/staff/${p._id}`, { isActive: false }).subscribe({ next: () => { this.busy.set(false); this.toast.success(`${p.name} moved to “Left”`); this.close(); this.load(); }, error: (e) => this.err(e, 'Not changed') });
  }
  markBack(p: any) {
    this.busy.set(true);
    this.api.patch<any>(`/staff/${p._id}`, { isActive: true }).subscribe({ next: () => { this.busy.set(false); this.toast.success(`${p.name} is back on the staff list`); this.load(); }, error: (e) => this.err(e, 'Not changed') });
  }

  startAdd() { this.n = { category: this.cat() && this.staffCats.includes(this.cat()) ? this.cat() : 'office', firstName: '', lastName: '', designation: '', department: '', phone: '', email: '', joiningDate: '', withLogin: false, loginEmail: '', password: '', roleCode: '' }; this.adding.set(true); }
  canSaveNew() { const n = this.n; return !!n.firstName?.trim() && (!n.withLogin || (!!(n.loginEmail || n.email) && this.pwOk(n.password) && !!n.roleCode)); }
  saveNew() {
    const n = this.n; this.busy.set(true);
    const b: any = { firstName: n.firstName.trim(), lastName: n.lastName.trim() || undefined, category: n.category, designation: n.designation || undefined, department: n.department || undefined, phone: n.phone || undefined, email: n.email || undefined, joiningDate: n.joiningDate || undefined };
    if (n.withLogin) b.login = { email: (n.loginEmail || n.email).trim(), password: n.password, roleCode: n.roleCode };
    this.api.post<any>('/staff', b).subscribe({
      next: (r: any) => { this.busy.set(false); this.adding.set(false); this.toast.success(`${b.firstName} added`, n.withLogin ? 'They can sign in now.' : undefined); this.load(r?.data?._id || ''); },
      error: (e) => this.err(e, 'Not added'),
    });
  }
}
