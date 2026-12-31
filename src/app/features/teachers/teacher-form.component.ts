import { Component, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { SchoolStructureService, SClass } from '../../core/services/school-structure.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { makePassword, passwordOk } from '../../shared/utils/passwords';
import { clearDraft, hasTyped, loadDraft, saveDraft } from '../../shared/utils/form-draft';

import { ConfirmService } from '../../core/services/confirm.service';
interface RoleOpt { code: string; name: string; description: string; teaching: boolean }
interface Options { roles: RoleOpt[]; designations: string[]; qualifications: string[]; age: { min: number; max: number } }
interface Login { userId: string; email: string; isActive: boolean; lastLogin: string | null; mustChangePassword: boolean }

const DRAFT = 'teacher.new';
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADD = '__add__';

@Component({
  selector: 'app-teacher-form',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterLink, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ isEdit() ? 'Edit Teacher' : 'Add New Teacher' }}</h1></div>
      <a routerLink="/teachers" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
    </div>

    @if (restored()) {
      <div class="restored" role="status">
        <app-icon name="info" [size]="16" />
        <span>We kept what you typed before.@if (withLogin) { Type the starting password again. }</span>
        <button type="button" class="link" (click)="startOver()">Start over</button>
      </div>
    }

    <form (ngSubmit)="onSubmit()" class="form-card card" novalidate>
      <h3 class="section-title first">Personal information</h3>
      <div class="grid grid-3">
        <div class="form-group"><label for="t-fn">First name *</label><input id="t-fn" type="text" class="form-input" [(ngModel)]="teacher.firstName" name="fn" required /></div>
        <div class="form-group"><label for="t-ln">Last name *</label><input id="t-ln" type="text" class="form-input" [(ngModel)]="teacher.lastName" name="ln" required /></div>
        <div class="form-group"><label for="t-em">Email *</label><input id="t-em" type="email" class="form-input" [ngModel]="teacher.email" (ngModelChange)="onEmail($event)" name="email" required /></div>
      </div>
      <div class="grid grid-3">
        <div class="form-group"><label for="t-eid">Employee ID</label><input id="t-eid" type="text" class="form-input" [(ngModel)]="teacher.employeeId" name="eid" placeholder="Made for you if empty" /></div>
        <div class="form-group"><label for="t-ph">Phone</label><input id="t-ph" type="tel" class="form-input" [class.bad]="!!phoneError()" [(ngModel)]="teacher.phone" name="phone" inputmode="tel" maxlength="20" placeholder="e.g. 98765 43210" />
          @if (phoneError(); as e) { <small class="hint err">{{ e }}</small> }</div>
        <div class="form-group">
          <label for="t-g">Gender</label>
          <select id="t-g" class="form-select" [(ngModel)]="teacher.gender" name="gender">
            <option value="">Select</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
          </select>
        </div>
      </div>
      <div class="grid grid-3">
        <div class="form-group">
          <label for="t-dob">Date of birth</label>
          <input id="t-dob" type="date" class="form-input" [class.bad]="!!dobError()" [(ngModel)]="teacher.dateOfBirth" name="dob" [min]="dobMin" [max]="dobMax" (ngModelChange)="checkDates()" />
          @if (dobError(); as e) { <small class="hint err">{{ e }}</small> } @else { <small class="hint">Must be {{ age.min }} to {{ age.max }} years old.</small> }
        </div>
        <div class="form-group">
          <label for="t-jd">Joining date</label>
          <input id="t-jd" type="date" class="form-input" [class.bad]="!!joinError()" [(ngModel)]="teacher.joiningDate" name="jd" [max]="joinMax" (ngModelChange)="checkDates()" />
          @if (joinError(); as e) { <small class="hint err">{{ e }}</small> }
        </div>
        <div class="form-group">
          <label for="t-des">Designation</label>
          @if (addingDesig()) {
            <div class="addrow">
              <input id="t-des" class="form-input" [(ngModel)]="newDesig" name="newDesig" placeholder="e.g. Music Teacher" (keydown.enter)="$event.preventDefault(); addOption('designation')" />
              <button type="button" class="btn btn-primary btn-sm" [disabled]="busyAdd()" (click)="addOption('designation')">Add</button>
              <button type="button" class="btn btn-ghost btn-sm" (click)="addingDesig.set(false)" aria-label="Cancel"><app-icon name="x" [size]="15" /></button>
            </div>
          } @else {
            <select id="t-des" class="form-select" [ngModel]="teacher.designation" (ngModelChange)="pickDesignation($event)" name="desig">
              <option value="">Select</option>
              @for (d of opts()?.designations || []; track d) { <option [value]="d">{{ d }}</option> }
              <option [value]="ADD">+ Add another…</option>
            </select>
          }
        </div>
      </div>

      <h3 class="section-title">Role at school</h3>
      <p class="lead">Pick everything this teacher does. They can do what each role allows.</p>
      <div class="roles" role="group" aria-label="Roles">
        @for (r of opts()?.roles || []; track r.code) {
          <label class="role" [class.on]="hasRole(r.code)">
            <input type="checkbox" [checked]="hasRole(r.code)" (change)="toggleRole(r.code)" [name]="'role-' + r.code" />
            <span><b>{{ r.name }}</b>@if (r.description) { <small>{{ r.description }}</small> }</span>
          </label>
        } @empty { <p class="muted small">Loading roles…</p> }
      </div>
      @if (roleError()) { <small class="hint err">Pick at least one role.</small> }
      @if (rolesGuessed()) { <small class="hint info"><app-icon name="info" [size]="13" /> Ticked from what {{ teacher.firstName || 'this teacher' }} already does. Check them and press Update teacher to keep them.</small> }
      @if (hasRole('class_teacher') || myClasses().length) {
        <div class="assign">
          <div class="ah"><app-icon name="star" [size]="15" /><b>Class teacher of</b></div>
          @for (c of myClasses(); track c.classId + c.section) {
            <div class="arow">
              <div class="at"><b>{{ c.label }}</b><small>{{ c.students }} {{ c.students === 1 ? 'student' : 'students' }}</small></div>
              @if (canAssign) { <button type="button" class="xbtn" [disabled]="busyCt()" (click)="removeClass(c)" [attr.aria-label]="'Stop being class teacher of ' + c.label"><app-icon name="x" [size]="15" /></button> }
            </div>
          } @empty {
            @if (!isEdit() && ctPick.classId) {
              <div class="arow pending"><div class="at"><b>{{ pickLabel() }}</b><small>Set when you save</small></div>
                <button type="button" class="xbtn" (click)="ctPick = { classId: '', section: '' }" aria-label="Don’t assign this class"><app-icon name="x" [size]="15" /></button></div>
            } @else { <p class="muted small none">Not class teacher of any class yet.</p> }
          }
          @if (!hasRole('class_teacher') && myClasses().length) { <p class="hint warn">Tick Class Teacher above, or remove the class here.</p> }
          @if (canAssign && hasRole('class_teacher') && (isEdit() || !ctPick.classId)) {
            <div class="addct">
              <select class="form-select" [ngModel]="ctClass" (ngModelChange)="ctClass = $event; ctSection = firstSection($event)" name="ctClass" aria-label="Class">
                <option value="">{{ myClasses().length ? 'Add another class…' : 'Choose a class…' }}</option>
                @for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
              </select>
              @if (sectionsFor(ctClass).length > 1 || sectionsFor(ctClass)[0]) {
                <select class="form-select" [(ngModel)]="ctSection" name="ctSection" aria-label="Section">@for (x of sectionsFor(ctClass); track x) { <option [value]="x">Section {{ x }}</option> }</select>
              }
              <button type="button" class="btn btn-secondary btn-sm" [disabled]="!ctClass || busyCt()" (click)="addClass()"><app-icon name="plus" [size]="15" /> {{ isEdit() ? 'Make class teacher' : 'Choose' }}</button>
            </div>
            @if (replacing(); as r) { <p class="hint warn">{{ r }} is class teacher there now. This will replace them.</p> }
          }
        </div>
      }
      @if (isEdit() && (hasRole('subject_teacher') || mySubjects().length)) {
        <div class="assign">
          <div class="ah"><app-icon name="book" [size]="15" /><b>Teaches</b></div>
          @for (g of mySubjects(); track g.name) {
            <div class="arow"><div class="at"><b>{{ g.name }}</b><small>{{ g.where.join(', ') }}</small></div></div>
          } @empty { <p class="muted small none">No subjects yet.</p> }
          <a class="link sm" [routerLink]="['/teachers']" [queryParams]="{ open: teacherIdValue }">Add or change subjects on the Teachers screen</a>
        </div>
      }

      <div class="form-group qual">
        <label for="t-q">Qualifications</label>
        <div class="chips">
          @for (q of teacher.degrees; track q) { <span class="chip">{{ q }}<button type="button" (click)="removeDegree(q)" [attr.aria-label]="'Remove ' + q"><app-icon name="x" [size]="12" /></button></span> }
          @if (addingQual()) {
            <span class="addrow inline">
              <input id="t-q" class="form-input" [(ngModel)]="newQual" name="newQual" placeholder="e.g. Diploma in Music" (keydown.enter)="$event.preventDefault(); addOption('qualification')" />
              <button type="button" class="btn btn-primary btn-sm" [disabled]="busyAdd()" (click)="addOption('qualification')">Add</button>
              <button type="button" class="btn btn-ghost btn-sm" (click)="addingQual.set(false)" aria-label="Cancel"><app-icon name="x" [size]="15" /></button>
            </span>
          } @else {
            <select id="t-q" class="form-select pick" [ngModel]="''" (ngModelChange)="pickDegree($event)" name="pickQual">
              <option value="">{{ teacher.degrees.length ? 'Add another…' : 'Select' }}</option>
              @for (q of freeDegrees(); track q) { <option [value]="q">{{ q }}</option> }
              <option [value]="ADD">+ Not in the list? Add new…</option>
            </select>
          }
        </div>
      </div>
      <div class="form-group">
        <label for="t-ad">Address</label>
        <input id="t-ad" type="text" class="form-input" [(ngModel)]="teacher.address" name="addr" />
      </div>

      <h3 class="section-title">App login</h3>
      @if (!isEdit()) {
        <label class="tog">
          <input type="checkbox" [(ngModel)]="withLogin" name="withLogin" (ngModelChange)="onLoginToggle()" />
          <span><b>Let {{ teacher.firstName || 'this teacher' }} sign in to the app</b><small>They see their classes, timetable and students, and can take attendance. You can also do this later.</small></span>
        </label>
        @if (withLogin) { <ng-container *ngTemplateOutlet="loginFields" /> }
      } @else {
        @if (login(); as L) {
          <div class="acc">
            <span class="ib" [class.off]="!L.isActive"><app-icon name="user" [size]="16" /></span>
            <div class="it"><b>Signs in as {{ L.email }}</b><small>{{ L.isActive ? 'Can sign in' : 'Paused, cannot sign in' }}@if (L.lastLogin) { · last seen {{ L.lastLogin | date:'d MMM, h:mm a' }} } @else { · has not signed in yet }</small></div>
            <div class="acts">
              <button type="button" class="btn btn-secondary btn-sm" (click)="resetting.set(!resetting()); loginPassword = ''">Reset password</button>
              <button type="button" class="btn btn-ghost btn-sm" [disabled]="busyLogin()" (click)="setActive(!L.isActive)">{{ L.isActive ? 'Pause access' : 'Let them sign in again' }}</button>
            </div>
          </div>
          @if (resetting()) {
            <div class="grid grid-2 login-grid">
              <ng-container *ngTemplateOutlet="pwField" />
              <div class="form-group end"><button type="button" class="btn btn-primary" [disabled]="busyLogin()" (click)="resetPassword(L)">Save new password</button></div>
            </div>
          }
        } @else if (loginLoaded()) {
          <label class="tog">
            <input type="checkbox" [(ngModel)]="withLogin" name="withLogin" (ngModelChange)="onLoginToggle()" />
            <span><b>Let {{ teacher.firstName || 'this teacher' }} sign in to the app</b><small>They don’t have app access yet.</small></span>
          </label>
          @if (withLogin) {
            <ng-container *ngTemplateOutlet="loginFields" />
            <div class="form-actions tight"><button type="button" class="btn btn-primary" [disabled]="busyLogin()" (click)="giveAccess()"><app-icon name="user-plus" [size]="16" /> Give app access</button></div>
          }
        }
      }

      <ng-template #loginFields>
        <div class="grid grid-2 login-grid">
          <div class="form-group">
            <label for="t-le">Email to sign in with *</label>
            <input id="t-le" type="email" class="form-input" [ngModel]="loginEmail" (ngModelChange)="loginEmail = $event; loginEmailEdited = true" name="loginEmail" autocomplete="off" placeholder="name@example.com" />
            @if (!loginEmailEdited && loginEmail) { <small class="hint">Same as the email above. Change it if they sign in with another one.</small> }
          </div>
          <ng-container *ngTemplateOutlet="pwField" />
        </div>
      </ng-template>
      <ng-template #pwField>
        <div class="form-group">
          <label for="t-pw">{{ login() ? 'New password *' : 'Starting password *' }}</label>
          <div class="pwrow">
            <input id="t-pw" class="form-input" [type]="showPw() ? 'text' : 'password'" [(ngModel)]="loginPassword" name="loginPassword" autocomplete="new-password" />
            <button type="button" class="btn btn-ghost btn-sm" (click)="showPw.set(!showPw())" [attr.aria-label]="showPw() ? 'Hide password' : 'Show password'"><app-icon [name]="showPw() ? 'eye-off' : 'eye'" [size]="15" /></button>
            <button type="button" class="btn btn-secondary btn-sm" (click)="makePw()">Make one</button>
          </div>
          @if (loginPassword && !pwOk(loginPassword)) { <small class="hint warn">At least 8 characters with a letter and a number.</small> }
          @else { <small class="hint">They choose their own password when they first sign in.</small> }
        </div>
      </ng-template>

      <div class="form-actions">
        @if (isEdit()) { <button *appHasPermission="'teacher:delete'" type="button" class="btn btn-ghost text-danger fa-left" (click)="removeTeacher()" [disabled]="saving()"><app-icon name="trash" [size]="15" /> Delete teacher</button> }
        <a routerLink="/teachers" class="btn btn-secondary" (click)="discardDraft()">Cancel</a>
        <button *appHasPermission="isEdit() ? 'teacher:update' : 'teacher:create'" type="submit" class="btn btn-primary" [disabled]="saving()">
          @if (saving()) { <span class="spinner"></span> } {{ isEdit() ? 'Update teacher' : 'Create teacher' }}
        </button>
      </div>
    </form>

    @if (handover(); as H) {
      <div class="modal-backdrop">
        <div class="modal-card card" role="dialog" aria-modal="true" aria-labelledby="tho-title">
          <h3 id="tho-title"><app-icon name="check-circle" [size]="20" /> {{ H.name }} {{ H.isNew ? 'is added and' : '' }} can sign in</h3>
          <p class="muted">Give these details to {{ H.name }}. The password is shown only now.</p>
          <dl>
            @if (schoolCode()) { <dt>School code</dt><dd><code>{{ schoolCode() }}</code></dd> }
            <dt>Email</dt><dd><code>{{ H.email }}</code></dd>
            <dt>Password</dt><dd><code class="pw">{{ H.password }}</code></dd>
          </dl>
          <p class="muted small">They choose their own password the first time they sign in, on the website or the phone app.</p>
          <div class="form-actions" style="margin-top:12px;padding-top:12px">
            <button type="button" class="btn btn-secondary" (click)="copyHandover(H)"><app-icon name="copy" [size]="16" /> {{ copied() ? 'Copied' : 'Copy details' }}</button>
            <button type="button" class="btn btn-primary" (click)="finishHandover(H)">Done</button>
          </div>
        </div>
      </div>
    }

  `,
  styles: [`
    .form-card { max-width: 900px; }
    .section-title { font-size: var(--text-lg); font-weight: 600; margin-top: var(--space-6); margin-bottom: var(--space-3); padding-top: var(--space-4); border-top: 1px solid var(--border); }
    .section-title.first { margin-top: 0; border-top: none; padding-top: 0; }
    .lead { margin: -4px 0 12px; color: var(--text-secondary); font-size: 14px; }
    .form-actions { display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-6); padding-top: var(--space-4); border-top: 1px solid var(--border); }
    .form-actions.tight { margin-top: 0; padding-top: 0; border-top: none; }
    .hint.info { display: flex; align-items: center; gap: 6px; color: var(--primary); margin-top: 8px; }
    .hint { display: block; margin-top: 4px; color: var(--text-muted); font-size: 12.5px; } .hint.warn { color: var(--warning-base); } .hint.err { color: var(--danger-base); }
    .form-input.bad { border-color: var(--danger-base); }
    .muted { color: var(--text-muted); } .small { font-size: 13px; }
    .roles { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; }
    .role { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-md); cursor: pointer; background: var(--bg-surface); transition: border-color .15s, background .15s; }
    .role input { margin-top: 3px; accent-color: var(--primary); }
    .role b { display: block; font-size: 14px; } .role small { display: block; color: var(--text-muted); font-size: 12.5px; margin-top: 2px; line-height: 1.35; }
    .role.on { border-color: var(--primary); background: color-mix(in srgb, var(--primary) 6%, var(--bg-surface)); }
    .role:focus-within { outline: 2px solid color-mix(in srgb, var(--primary) 45%, transparent); outline-offset: 1px; }
    .assign { margin-top: 12px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--bg-secondary); }
    .assign + .assign { margin-top: 10px; }
    .ah { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--text-secondary); margin-bottom: 8px; } .ah app-icon { color: var(--primary); }
    .arow { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; background: var(--bg-surface); border: 1px solid var(--border); margin-bottom: 6px; }
    .arow.pending { border-style: dashed; }
    .at { flex: 1; min-width: 0; } .at b { display: block; font-size: 14px; } .at small { color: var(--text-muted); font-size: 12.5px; }
    .xbtn { display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 8px; background: transparent; color: var(--text-muted); cursor: pointer; }
    .xbtn:hover { background: var(--bg-secondary); color: var(--danger-base); }
    .none { margin: 2px 0 8px; }
    .addct { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 4px; } .addct .form-select { width: auto; min-width: 170px; }
    .link.sm { font-size: 13px; display: inline-block; margin-top: 2px; }
    .qual { margin-top: var(--space-5); margin-bottom: var(--space-4); }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 8px 6px 12px; border-radius: 999px; background: color-mix(in srgb, var(--primary) 10%, var(--bg-surface)); color: var(--text-primary); font-size: 13.5px; font-weight: 500; }
    .chip button { display: grid; place-items: center; width: 20px; height: 20px; border: 0; border-radius: 50%; background: transparent; color: var(--text-muted); cursor: pointer; }
    .chip button:hover { background: var(--bg-secondary); color: var(--text-primary); }
    .pick { width: auto; min-width: 200px; }
    .addrow { display: flex; gap: 6px; align-items: center; } .addrow .form-input { flex: 1; min-width: 0; } .addrow.inline { min-width: 320px; }
    .tog { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-md); cursor: pointer; }
    .tog input { margin-top: 3px; accent-color: var(--primary); } .tog b { display: block; } .tog small { display: block; color: var(--text-muted); font-size: 13px; margin-top: 2px; }
    .login-grid { margin-top: var(--space-3); }
    .pwrow { display: flex; gap: 6px; } .pwrow .form-input { flex: 1; min-width: 0; }
    .end { display: flex; align-items: flex-start; padding-top: 24px; }
    .acc { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-md); flex-wrap: wrap; }
    .acc .ib { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .acc .ib.off { background: var(--bg-secondary); color: var(--text-muted); }
    .acc .it b { display: block; font-size: 14px; } .acc .it small { color: var(--text-muted); font-size: 12.5px; }
    .acc .acts { margin-left: auto; display: flex; gap: 6px; }
    .restored { display: flex; align-items: center; gap: 10px; max-width: 900px; margin-bottom: 12px; padding: 10px 14px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--primary) 8%, var(--bg-surface)); border: 1px solid color-mix(in srgb, var(--primary) 25%, var(--border)); font-size: 14px; }
    .restored .link { margin-left: auto; }
    .link { background: none; border: 0; color: var(--primary); font-weight: 600; cursor: pointer; padding: 0; }
    .modal-backdrop { position: fixed; inset: 0; background: color-mix(in srgb, var(--text-primary) 45%, transparent); display: grid; place-items: center; z-index: 1000; padding: 16px; }
    .modal-card { width: min(460px, 100%); padding: 22px; }
    .modal-card h3 { display: flex; gap: 8px; align-items: center; margin: 0 0 8px; font-size: 17px; } .modal-card h3 app-icon { color: var(--success-base); }
    .modal-card .muted { margin: 0 0 10px; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; margin: 0 0 10px; padding: 12px 14px; border-radius: 12px; background: var(--bg-secondary); font-size: 14px; }
    dt { color: var(--text-muted); } dd { margin: 0; overflow-wrap: anywhere; } code { font-family: inherit; font-weight: 700; } .pw { letter-spacing: .04em; font-size: 16px; }
    @media (max-width: 640px) { .acc .acts { margin-left: 0; width: 100%; } .addrow.inline { min-width: 0; width: 100%; } }
  `]
})
export class TeacherFormComponent implements OnInit, OnDestroy {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(AuthService);
  readonly ADD = ADD;

  isEdit = signal(false);
  saving = signal(false);
  opts = signal<Options | null>(null);
  restored = signal(false);
  dobError = signal('');
  /** empty is fine; otherwise 6 to 15 digits with only spaces and + - ( ) around them (same rule as the server) */
  phoneError(): string {
    const x = String(this.teacher?.phone || '').trim();
    return x && (!/^\+?[\d\s\-().]*$/.test(x) || !/^(\D*\d){6,15}\D*$/.test(x)) ? 'Use 6 to 15 digits (spaces, + - ( ) are fine).' : '';
  }
  joinError = signal('');
  roleError = signal(false);
  addingDesig = signal(false);
  addingQual = signal(false);
  busyAdd = signal(false);
  newDesig = '';
  newQual = '';

  teacher: any = this.blank();
  roles: string[] = [];

  // app login
  withLogin = false;
  loginEmail = '';
  loginEmailEdited = false;
  loginPassword = '';
  showPw = signal(false);
  login = signal<Login | null>(null);
  loginLoaded = signal(false);
  resetting = signal(false);
  busyLogin = signal(false);
  copied = signal(false);
  handover = signal<{ name: string; email: string; password: string; isNew: boolean } | null>(null);
  pwOk = passwordOk;
  schoolCode = () => (this.auth.school() as any)?.code || '';

  age = { min: 18, max: 80 };
  dobMin = ''; dobMax = ''; joinMax = '';

  private teacherId = '';
  private saved = false;

  // ── classes they look after / subjects they teach (from the school's class list) ──
  private structure = inject(SchoolStructureService);
  canAssign = this.auth.hasPermission('class:update');
  busyCt = signal(false);
  ctClass = ''; ctSection = '';
  /** new teacher: the class chosen before saving, set right after the teacher is created */
  ctPick: { classId: string; section: string } = { classId: '', section: '' };
  get teacherIdValue() { return this.teacherId; }
  /** Removes a teacher added by mistake; anyone who has taught here is switched off and kept (the server decides and says so). */
  async removeTeacher(): Promise<void> {
    const name = `${this.teacher.firstName || ''} ${this.teacher.lastName || ''}`.trim() || 'this teacher';
    if (!(await this.confirmBox.ask({ title: `Delete ${name}?`, message: 'If they were added by mistake they are removed with their app login. If they already have classes, subjects, a timetable or registers, they are switched off instead so old records stay correct.', confirm: 'Delete', danger: true }))) return;
    this.saving.set(true);
    this.api.delete<any>(`/teachers/${this.teacherId}`).subscribe({
      next: (r: any) => { const d = r?.data ?? r; this.toast.success(d?.deleted ? 'Teacher removed' : 'Teacher switched off', d?.deleted ? d?.message : 'They had classes or records here, so they are kept but can no longer sign in.'); this.router.navigate(['/teachers']); },
      error: (e) => { this.saving.set(false); this.toast.error('Could not delete', e?.error?.message || 'Please try again.'); },
    });
  }
  classes(): SClass[] { return this.structure.overview()?.classes || []; }
  sectionsFor(classId: string): string[] { const c = this.structure.classById(classId); return c ? c.sections.map(x => x.name) : []; }
  firstSection(classId: string): string { return this.sectionsFor(classId)[0] || ''; }
  private label(c: SClass | undefined, section: string) { return c ? `${c.name}${section ? ' · Section ' + section : ''}` : ''; }
  pickLabel() { return this.label(this.structure.classById(this.ctPick.classId), this.ctPick.section); }
  myClasses() {
    if (!this.teacherId) return [];
    const out: { classId: string; section: string; label: string; students: number }[] = [];
    for (const c of this.classes()) for (const x of c.sections) if (x.classTeacher?._id === this.teacherId) out.push({ classId: c._id, section: x.name, label: this.label(c, x.name), students: x.students });
    return out;
  }
  mySubjects() {
    if (!this.teacherId) return [];
    const m = new Map<string, string[]>();
    for (const c of this.classes()) for (const x of c.sections) for (const r of x.subjects) if (r.teacher?._id === this.teacherId) {
      const k = r.subject.name; m.set(k, [...(m.get(k) || []), `${c.name}${x.name ? ' ' + x.name : ''}`]);
    }
    return [...m.entries()].map(([name, where]) => ({ name, where }));
  }
  replacing(): string {
    if (!this.ctClass) return '';
    const s = this.structure.section(this.ctClass, this.ctSection);
    return s?.classTeacher && s.classTeacher._id !== this.teacherId ? s.classTeacher.name : '';
  }
  addClass() {
    const c = this.structure.classById(this.ctClass); if (!c) return;
    if (!this.isEdit()) { this.ctPick = { classId: c._id, section: this.ctSection }; this.ctClass = ''; this.ctSection = ''; return; }
    this.busyCt.set(true);
    this.structure.setClassTeacher(c._id, this.ctSection || '_', this.teacherId).subscribe({
      next: () => { this.toast.success(`Now class teacher of ${this.label(c, this.ctSection)}`); this.ctClass = ''; this.ctSection = ''; this.reloadStructure(); },
      error: (e) => { this.busyCt.set(false); if (!e?.shownByApp) this.toast.error(this.msg(e, 'Could not assign the class')); },
    });
  }
  async removeClass(x: { classId: string; section: string; label: string }) {
    if (!(await this.confirmBox.ask({ title: `${this.teacher.firstName || 'This teacher'} will stop being class teacher of ${x.label}. Continue?` }))) return;
    this.busyCt.set(true);
    this.structure.setClassTeacher(x.classId, x.section || '_', null).subscribe({
      next: () => { this.toast.success('Class teacher removed'); this.reloadStructure(); },
      error: (e) => { this.busyCt.set(false); if (!e?.shownByApp) this.toast.error(this.msg(e, 'Could not remove')); },
    });
  }
  private reloadStructure() { this.structure.load(true).subscribe(() => this.busyCt.set(false)); }

  private blank() { return { firstName: '', lastName: '', email: '', employeeId: '', phone: '', gender: '', dateOfBirth: '', joiningDate: '', designation: '', degrees: [] as string[], address: '' }; }

  ngOnInit(): void {
    this.setDateLimits();
    this.structure.load(true).subscribe(() => this.fillMissingRoles('structure'));
    this.api.get<any>('/teachers/options').subscribe({
      next: (res) => {
        const o: Options = res?.data ?? res;
        if (o?.age) { this.age = o.age; this.setDateLimits(); }
        this.opts.set(o);
        if (!this.isEdit() && !this.roles.length && o?.roles?.some(r => r.code === 'subject_teacher')) this.roles = ['subject_teacher'];
      },
      error: () => this.opts.set({ roles: [], designations: [], qualifications: [], age: this.age }),
    });
    const id = this.route.snapshot.params['id'];
    if (id) {
      this.isEdit.set(true);
      this.teacherId = id;
      this.api.get(`/teachers/${id}`).subscribe({
        next: (res: any) => {
          const t = res.data || res;
          const addr = typeof t.address === 'string' ? t.address : [t.address?.street, t.address?.city].filter(Boolean).join(', ');
          this.teacher = {
            firstName: t.firstName || '', lastName: t.lastName || '', email: t.email || '', employeeId: t.employeeId || '',
            phone: t.phone || '', gender: t.gender || '',
            dateOfBirth: t.dateOfBirth ? String(t.dateOfBirth).substring(0, 10) : '',
            joiningDate: t.joiningDate ? String(t.joiningDate).substring(0, 10) : '',
            designation: t.designation || '',
            degrees: (t.qualifications || []).map((q: any) => q?.degree).filter((d: string) => d && d !== 'N/A'),
            address: addr || '',
          };
          this.roles = t.roleCodes?.length ? [...t.roleCodes] : (t.roleCode || t.role?.code ? [t.roleCode || t.role?.code] : []);
          this.loginEmail = this.teacher.email;
          this.fillMissingRoles('teacher');
        },
        error: () => this.toast.error('Could not load this teacher'),
      });
      this.loadLogin();
    } else {
      const d = loadDraft<any>(DRAFT);
      if (d?.teacher) {
        this.teacher = { ...this.blank(), ...d.teacher };
        this.roles = Array.isArray(d.roles) ? d.roles : [];
        this.withLogin = !!d.withLogin;
        this.loginEmail = d.loginEmail || '';
        this.loginEmailEdited = !!d.loginEmailEdited;
        if (d.ctPick?.classId) this.ctPick = d.ctPick;
        this.restored.set(true);
        this.checkDates();
      }
    }
  }

  /** Leaving the page before saving keeps what was typed (not the password), so coming back continues from there. */
  /** also when the tab reloads or closes */
  @HostListener('window:pagehide') onPageHide(): void { this.ngOnDestroy(); }
  ngOnDestroy(): void {
    if (this.isEdit() || this.saved) return;
    const t = this.teacher;
    if (hasTyped([t.firstName, t.lastName, t.email, t.phone, t.employeeId, t.dateOfBirth, t.joiningDate, t.designation, t.degrees, t.address])) {
      saveDraft(DRAFT, { teacher: t, roles: this.roles, withLogin: this.withLogin, loginEmail: this.loginEmail, loginEmailEdited: this.loginEmailEdited, ctPick: this.ctPick });
    } else clearDraft(DRAFT);
  }
  discardDraft(): void { this.saved = true; clearDraft(DRAFT); }
  startOver(): void {
    clearDraft(DRAFT); this.teacher = this.blank(); this.roles = this.opts()?.roles?.some(r => r.code === 'subject_teacher') ? ['subject_teacher'] : [];
    this.withLogin = false; this.loginEmail = ''; this.loginEmailEdited = false; this.loginPassword = '';
    this.ctPick = { classId: '', section: '' };
    this.restored.set(false); this.dobError.set(''); this.joinError.set('');
  }

  // ── dates ──
  private iso(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  private yearsAgo(n: number) { const d = new Date(); d.setFullYear(d.getFullYear() - n); return d; }
  private setDateLimits() {
    this.dobMax = this.iso(this.yearsAgo(this.age.min));
    this.dobMin = this.iso(this.yearsAgo(this.age.max));
    const j = new Date(); j.setFullYear(j.getFullYear() + 1); this.joinMax = this.iso(j);
  }
  private ageOn(b: Date, on: Date) { let a = on.getFullYear() - b.getFullYear(); if (on.getMonth() < b.getMonth() || (on.getMonth() === b.getMonth() && on.getDate() < b.getDate())) a--; return a; }
  /** Same rules as the server, shown as soon as a date is picked. */
  checkDates(): boolean {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const b = this.teacher.dateOfBirth ? new Date(this.teacher.dateOfBirth + 'T00:00:00') : null;
    const j = this.teacher.joiningDate ? new Date(this.teacher.joiningDate + 'T00:00:00') : null;
    let de = '', je = '';
    if (b && isNaN(+b)) de = 'That is not a real date.';
    else if (b && b > now) de = 'Date of birth can’t be in the future.';
    else if (b && this.ageOn(b, now) < this.age.min) de = `A teacher must be at least ${this.age.min} years old.`;
    else if (b && this.ageOn(b, now) > this.age.max) de = `That makes them older than ${this.age.max}. Check the year.`;
    if (j && isNaN(+j)) je = 'That is not a real date.';
    else if (j && j > new Date(this.joinMax + 'T00:00:00')) je = 'Can’t be more than a year from today.';
    else if (j && b && !de && this.ageOn(b, j) < this.age.min) je = `They would be under ${this.age.min} on this date.`;
    this.dobError.set(de); this.joinError.set(je);
    return !de && !je;
  }

  // ── roles ──
  hasRole(code: string) { return this.roles.includes(code); }
  rolesGuessed = signal(false);
  private got = { teacher: false, login: false, structure: false };
  private loginRoles: string[] = [];
  /**
   * Teachers saved before roles were kept on the teacher have none stored.
   * Fill them from their sign-in, or else from the classes and subjects they already have.
   */
  private fillMissingRoles(part: 'teacher' | 'login' | 'structure') {
    this.got[part] = true;
    if (!this.isEdit() || this.roles.length || !this.got.teacher || !this.got.login || !this.got.structure) return;
    const known = new Set((this.opts()?.roles || []).map(r => r.code));
    let guess = this.loginRoles.filter(r => !known.size || known.has(r));
    if (!guess.length) {
      if (this.myClasses().length) guess.push('class_teacher');
      if (this.mySubjects().length) guess.push('subject_teacher');
    }
    if (guess.length) { this.roles = guess; this.rolesGuessed.set(true); }
  }
  toggleRole(code: string) {
    this.rolesGuessed.set(false);
    this.roles = this.hasRole(code) ? this.roles.filter(r => r !== code) : [...this.roles, code];
    if (this.roles.length) this.roleError.set(false);
  }

  // ── designation & qualifications ──
  pickDesignation(v: string) {
    if (v === ADD) { this.newDesig = ''; this.addingDesig.set(true); setTimeout(() => document.getElementById('t-des')?.focus()); return; }
    this.teacher.designation = v;
  }
  freeDegrees(): string[] { const have = new Set(this.teacher.degrees.map((d: string) => d.toLowerCase())); return (this.opts()?.qualifications || []).filter(q => !have.has(q.toLowerCase())); }
  pickDegree(v: string) {
    if (!v) return;
    if (v === ADD) { this.newQual = ''; this.addingQual.set(true); setTimeout(() => document.getElementById('t-q')?.focus()); return; }
    if (!this.teacher.degrees.includes(v)) this.teacher.degrees = [...this.teacher.degrees, v];
  }
  removeDegree(q: string) { this.teacher.degrees = this.teacher.degrees.filter((d: string) => d !== q); }
  /** Saves a new qualification or designation to the school's list, then picks it. */
  addOption(kind: 'qualification' | 'designation') {
    const name = (kind === 'qualification' ? this.newQual : this.newDesig).replace(/\s+/g, ' ').trim();
    if (name.length < 2) { this.toast.error('Type at least 2 letters'); return; }
    this.busyAdd.set(true);
    this.api.post<any>('/teachers/options', { kind, name }).subscribe({
      next: (res) => {
        this.busyAdd.set(false);
        const value: string = (res?.data ?? res)?.value || name;
        const o = this.opts();
        if (o) {
          const key = kind === 'qualification' ? 'qualifications' : 'designations';
          if (!o[key].some(x => x.toLowerCase() === value.toLowerCase())) this.opts.set({ ...o, [key]: [...o[key], value] });
        }
        if (kind === 'qualification') { this.pickDegree(value); this.addingQual.set(false); }
        else { this.teacher.designation = value; this.addingDesig.set(false); }
      },
      error: (err) => { this.busyAdd.set(false); if (!err?.shownByApp) this.toast.error(this.msg(err, 'Could not add it')); },
    });
  }

  // ── app login ──
  onEmail(v: string) {
    this.teacher.email = v;
    if (!this.loginEmailEdited) this.loginEmail = v;
  }
  onLoginToggle() {
    if (this.withLogin && (!this.loginEmail || !this.loginEmailEdited)) { this.loginEmail = this.teacher.email; this.loginEmailEdited = false; }
  }
  makePw(): void { this.loginPassword = makePassword(); this.showPw.set(true); }
  private loadLogin() {
    this.api.get<any>(`/teachers/${this.teacherId}/login`).subscribe({
      next: (res) => { const d = res?.data ?? res; this.login.set(d?.login || null); if (!this.loginEmail && d?.suggestedEmail) this.loginEmail = d.suggestedEmail; this.loginRoles = d?.roles || []; this.loginLoaded.set(true); this.fillMissingRoles('login'); },
      error: () => { this.loginLoaded.set(true); this.fillMissingRoles('login'); },
    });
  }
  private loginOk(): boolean {
    if (!EMAIL_RX.test((this.loginEmail || '').trim())) { this.toast.error('Add an email to sign in with', 'Or untick “Let them sign in”.'); return false; }
    if (!passwordOk(this.loginPassword)) { this.toast.error('Starting password is too weak', 'Use at least 8 characters with a letter and a number, or press Make one.'); return false; }
    return true;
  }
  giveAccess() {
    if (!this.loginOk()) return;
    const email = this.loginEmail.trim().toLowerCase(), password = this.loginPassword;
    this.busyLogin.set(true);
    this.api.put<any>(`/teachers/${this.teacherId}/login`, { email, password }).subscribe({
      next: (res) => {
        this.busyLogin.set(false); this.withLogin = false; this.loginPassword = '';
        this.login.set((res?.data ?? res)?.login || null);
        this.copied.set(false); this.handover.set({ name: this.teacher.firstName || 'The teacher', email, password, isNew: false });
      },
      error: (err) => { this.busyLogin.set(false); if (!err?.shownByApp) this.toast.error(this.msg(err, 'Could not give app access')); },
    });
  }
  resetPassword(L: Login) {
    if (!passwordOk(this.loginPassword)) { this.toast.error('Password is too weak', 'Use at least 8 characters with a letter and a number, or press Make one.'); return; }
    const password = this.loginPassword;
    this.busyLogin.set(true);
    this.api.put<any>(`/teachers/${this.teacherId}/login`, { password }).subscribe({
      next: () => { this.busyLogin.set(false); this.resetting.set(false); this.loginPassword = ''; this.copied.set(false); this.handover.set({ name: this.teacher.firstName || 'The teacher', email: L.email, password, isNew: false }); },
      error: (err) => { this.busyLogin.set(false); if (!err?.shownByApp) this.toast.error(this.msg(err, 'Could not change the password')); },
    });
  }
  setActive(on: boolean) {
    this.busyLogin.set(true);
    this.api.put<any>(`/teachers/${this.teacherId}/login`, { isActive: on }).subscribe({
      next: (res) => { this.busyLogin.set(false); this.login.set((res?.data ?? res)?.login || null); this.toast.success(on ? 'They can sign in again' : 'Access paused'); },
      error: (err) => { this.busyLogin.set(false); if (!err?.shownByApp) this.toast.error(this.msg(err, 'Could not change access')); },
    });
  }
  copyHandover(h: { email: string; password: string }): void {
    const text = [this.schoolCode() ? `School code: ${this.schoolCode()}` : '', `Email: ${h.email}`, `Password: ${h.password}`].filter(Boolean).join('\n');
    navigator.clipboard?.writeText(text).then(() => this.copied.set(true), () => this.toast.error('Could not copy', 'Select the details and copy them by hand.'));
  }
  finishHandover(h: { isNew: boolean }) { this.handover.set(null); if (h.isNew) this.router.navigate(['/teachers']); }

  private msg(err: any, fallback: string) { const m = err?.error?.message; return Array.isArray(m) ? m.join(', ') : (m || fallback); }

  // ── save ──
  onSubmit(): void {
    const t = this.teacher;
    if (!t.firstName?.trim() || !t.lastName?.trim()) { this.toast.error('Add the first and last name'); return; }
    if (!EMAIL_RX.test((t.email || '').trim())) { this.toast.error('Add a valid email'); return; }
    if (!this.checkDates()) { this.toast.error('Check the dates', this.dobError() || this.joinError()); return; }
    if (this.phoneError()) { this.toast.error('Check the phone number', this.phoneError()); return; }
    if (!this.roles.length) { this.roleError.set(true); this.toast.error('Pick at least one role'); return; }
    const newLogin = !this.isEdit() && this.withLogin;
    if (newLogin && !this.loginOk()) return;

    const payload: any = { firstName: t.firstName.trim(), lastName: t.lastName.trim(), email: t.email.trim().toLowerCase(), roleCodes: this.roles, degrees: t.degrees };
    for (const k of ['employeeId', 'phone', 'gender', 'dateOfBirth', 'joiningDate', 'designation', 'address'] as const) {
      const v = typeof t[k] === 'string' ? t[k].trim() : t[k];
      if (v) payload[k] = v; else if (this.isEdit() && (k === 'dateOfBirth' || k === 'joiningDate' || k === 'designation')) payload[k] = undefined;
    }
    if (newLogin) payload.login = { email: this.loginEmail.trim().toLowerCase(), password: this.loginPassword };

    this.saving.set(true);
    const obs = this.isEdit() ? this.api.patch(`/teachers/${this.teacherId}`, payload) : this.api.post('/teachers', payload);
    const pick = !this.isEdit() && this.hasRole('class_teacher') && this.ctPick.classId ? { ...this.ctPick } : null;
    obs.subscribe({
      next: (res: any) => {
        this.saving.set(false);
        if (!this.isEdit()) { this.saved = true; clearDraft(DRAFT); }
        const newId = (res?.data ?? res)?._id;
        if (pick && newId) {
          this.structure.setClassTeacher(pick.classId, pick.section || '_', String(newId)).subscribe({
            next: () => this.structure.load(true).subscribe(),
            error: () => this.toast.error('Teacher saved, but the class could not be assigned', 'Assign it from the Teachers screen.'),
          });
        }
        if (newLogin) { this.copied.set(false); this.handover.set({ name: t.firstName || 'The teacher', email: payload.login.email, password: payload.login.password, isNew: true }); return; }
        this.toast.success(this.isEdit() ? 'Teacher updated' : 'Teacher added');
        this.router.navigate(['/teachers']);
      },
      error: (err) => { this.saving.set(false); if (!err?.shownByApp) this.toast.error(this.msg(err, 'Could not save')); },
    });
  }
}
