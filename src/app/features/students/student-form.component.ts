import { Component, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Student, ClassModel, AcademicYear } from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { IconComponent } from '../../shared/components/icon.component';
import { AuthService } from '../../core/services/auth.service';
import { makePassword, passwordOk } from '../../shared/utils/passwords';
import { clearDraft, hasTyped, loadDraft, saveDraft } from '../../shared/utils/form-draft';

const DRAFT = 'student.new';
@Component({
  selector: 'app-student-form',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterLink, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ isEdit() ? 'Edit Student' : 'Add New Student' }}</h1>
        <p>{{ isEdit() ? 'Update student information' : 'Register a new student and enroll in a class' }}</p>
      </div>
      <a routerLink="/students" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
    </div>

    @if (restored()) {
      <div class="restored" role="status">
        <app-icon name="info" [size]="16" />
        <span>We kept what you typed before.@if (withLogin) { Type the starting password again. }</span>
        <button type="button" class="link" (click)="startOver()">Start over</button>
      </div>
    }

    <form (ngSubmit)="onSubmit()" class="form-card card">
      <h3 class="section-title" style="margin-top:0;border-top:none;padding-top:0">Personal Information</h3>
      <div class="grid grid-3">
        <div class="form-group">
          <label>First Name *</label>
          <input type="text" class="form-input" [class.invalid]="tried() && err('firstName')" [(ngModel)]="student.firstName" name="firstName" required maxlength="100" autocomplete="off" />
          @if (tried() && err('firstName')) { <small class="field-error" role="alert">{{ err('firstName') }}</small> }
        </div>
        <div class="form-group">
          <label>Last Name *</label>
          <input type="text" class="form-input" [class.invalid]="tried() && err('lastName')" [(ngModel)]="student.lastName" name="lastName" required maxlength="100" autocomplete="off" />
          @if (tried() && err('lastName')) { <small class="field-error" role="alert">{{ err('lastName') }}</small> }
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" class="form-input" [class.invalid]="tried() && err('email')" [ngModel]="student.email" (ngModelChange)="onEmail($event)" name="email" />
          @if (tried() && err('email')) { <small class="field-error" role="alert">{{ err('email') }}</small> }
        </div>
      </div>

      <div class="grid grid-3">
        <div class="form-group">
          <label>Date of Birth</label>
          <input type="date" class="form-input" [class.invalid]="err('dateOfBirth')" [(ngModel)]="student.dateOfBirth" name="dob" [max]="maxDob" min="1950-01-01" />
          @if (err('dateOfBirth')) { <small class="field-error" role="alert">{{ err('dateOfBirth') }}</small> }
          @else if (ageText()) { <small class="hint">{{ ageText() }}</small> }
        </div>
        <div class="form-group">
          <label>Gender</label>
          <select class="form-select" [(ngModel)]="student.gender" name="gender">
            <option value="">Select</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div class="form-group">
          <label>Phone</label>
          <input type="tel" class="form-input" [class.invalid]="err('phone')" [(ngModel)]="student.phone" name="phone" inputmode="tel" maxlength="20" placeholder="e.g. 98765 43210" />
          @if (err('phone')) { <small class="field-error" role="alert">{{ err('phone') }}</small> }
        </div>
      </div>

      <h3 class="section-title">Guardian Information</h3>
      <div class="grid grid-3">
        <div class="form-group">
          <label>Guardian Name</label>
          <input type="text" class="form-input" [(ngModel)]="student.guardianName" name="guardianName" />
        </div>
        <div class="form-group">
          <label>Guardian Relation</label>
          <select class="form-select" [(ngModel)]="student.guardianRelation" name="guardianRelation">
            <option value="">Select</option>
            <option value="father">Father</option>
            <option value="mother">Mother</option>
            <option value="guardian">Guardian</option>
          </select>
        </div>
        <div class="form-group">
          <label>Guardian Phone</label>
          <input type="tel" class="form-input" [class.invalid]="err('guardianPhone')" [(ngModel)]="student.guardianPhone" name="guardianPhone" inputmode="tel" maxlength="20" placeholder="e.g. 98765 43210" />
          @if (err('guardianPhone')) { <small class="field-error" role="alert">{{ err('guardianPhone') }}</small> }
        </div>
      </div>

      <h3 class="section-title">Academic Information</h3>
      <div class="grid grid-3">
        <div class="form-group">
          <label>Admission Number</label>
          <input type="text" class="form-input" [(ngModel)]="student.admissionNumber" name="admissionNumber" placeholder="Auto-generated if empty" />
        </div>
        <div class="form-group">
          <label>Admission Date</label>
          <input type="date" class="form-input" [(ngModel)]="student.admissionDate" name="admissionDate" />
        </div>
        <div class="form-group">
          <label>Academic Year {{ isEdit() ? '' : '*' }}</label>
          <select class="form-select" [(ngModel)]="selectedAcademicYear" name="academicYear" (change)="onAcademicYearChange()" [required]="!isEdit()">
            <option value="">Select Academic Year</option>
            @for (ay of academicYears(); track ay._id) {
              <option [value]="ay._id">{{ ay.name }} {{ ay.isCurrent ? '(Current)' : '' }}</option>
            }
          </select>
        </div>
      </div>
      <div class="grid grid-3">
        <div class="form-group">
          <label>Class {{ isEdit() ? '' : '*' }}</label>
          <select class="form-select" [(ngModel)]="selectedClass" name="class" (change)="onClassChange()" [required]="!isEdit()">
            <option value="">Select Class</option>
            @for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
          </select>
        </div>
        <div class="form-group">
          <label>Section {{ !isEdit() && classHasSections() ? '*' : classHasSections() ? '' : '(no sections)' }}</label>
          <select class="form-select" [(ngModel)]="selectedSection" name="section" [disabled]="!classHasSections()" [required]="!isEdit() && classHasSections()">
            @if (classHasSections()) {
              <option value="">Select Section</option>
              @for (s of availableSections(); track s) { <option [value]="s">{{ s }}</option> }
            } @else {
              <option value="">Not needed</option>
            }
          </select>
        </div>
        <div class="form-group">
          <label>Roll Number</label>
          <input type="text" class="form-input" [(ngModel)]="student.rollNumber" name="rollNumber" placeholder="Auto-generated" />
        </div>
      </div>
      @if (!isEdit()) {
        <div class="enrollment-hint">
          <span class="hint-icon"><app-icon name="info" [size]="18" /></span>
          Selecting class and academic year will automatically create an enrollment record. Section is optional for classes without sections.
        </div>
      }

      @if (!isEdit()) {
        <h3 class="section-title">App login</h3>
        <label class="tog">
          <input type="checkbox" [(ngModel)]="withLogin" name="withLogin" (ngModelChange)="onLoginToggle()" />
          <span><b>Let {{ student.firstName || 'this student' }} sign in to the app</b><small>They see their own attendance, timetable, results and fees. You can also do this later from their profile.</small></span>
        </label>
        @if (withLogin) {
          <div class="grid grid-2 login-grid">
            <div class="form-group">
              <label for="loginEmail">Email to sign in with *</label>
              <input id="loginEmail" type="email" class="form-input" [ngModel]="loginEmail" (ngModelChange)="loginEmail = $event; loginEmailEdited = true" name="loginEmail" placeholder="name@example.com" autocomplete="off" />
              @if (!loginEmail) { <small class="hint">Type an email here or in Personal Information above.</small> }
              @else if (!loginEmailEdited && loginEmail === student.email) { <small class="hint">Same as the student’s email above. Change it if they sign in with another one.</small> }
            </div>
            <div class="form-group">
              <label for="loginPw">Starting password *</label>
              <div class="pwrow">
                <input id="loginPw" class="form-input" [type]="showPw() ? 'text' : 'password'" [(ngModel)]="loginPassword" name="loginPassword" autocomplete="new-password" />
                <button type="button" class="btn btn-ghost btn-sm" (click)="showPw.set(!showPw())" [attr.aria-label]="showPw() ? 'Hide password' : 'Show password'"><app-icon [name]="showPw() ? 'eye-off' : 'eye'" [size]="15" /></button>
                <button type="button" class="btn btn-secondary btn-sm" (click)="makePw()">Make one</button>
              </div>
              @if (loginPassword && !pwOk(loginPassword)) { <small class="hint warn">At least 8 characters with a letter and a number.</small> }
              @else { <small class="hint">They choose their own password when they first sign in.</small> }
            </div>
          </div>
        }
      }

      <div class="transport-hint">
        <app-icon name="bus" [size]="16" />
        <span>@if (isEdit()) { Bus route and pickup stop are set in Transport. } @else { Save the student first, then give them a bus route in Transport. What you typed here is kept if you look now. }</span>
        <a *appHasPermission="'transport:view'" routerLink="/transport">Open Transport</a>
      </div>

      <div class="form-actions">
        <a routerLink="/students" class="btn btn-secondary" (click)="discardDraft()">Cancel</a>
        <button *appHasPermission="isEdit() ? 'student:update' : 'student:create'" type="submit" class="btn btn-primary" [disabled]="saving()">
          @if (saving()) { <span class="spinner"></span> }
          {{ isEdit() ? 'Update Student' : 'Create Student' }}
        </button>
      </div>
    </form>

    @if (handover(); as H) {
      <div class="modal-backdrop">
        <div class="modal-card card" role="dialog" aria-modal="true" aria-labelledby="ho-title">
          <h3 id="ho-title"><app-icon name="check-circle" [size]="20" /> {{ H.name }} is added and can sign in</h3>
          <p class="muted">Give these details to {{ H.name }}. The password is shown only now.</p>
          <dl>
            @if (schoolCode()) { <dt>School code</dt><dd><code>{{ schoolCode() }}</code></dd> }
            <dt>Email</dt><dd><code>{{ H.email }}</code></dd>
            <dt>Password</dt><dd><code class="pw">{{ H.password }}</code></dd>
          </dl>
          <p class="muted small">They choose their own password the first time they sign in, on the website or the phone app.</p>
          <div class="form-actions" style="margin-top:12px;padding-top:12px">
            <button type="button" class="btn btn-secondary" (click)="copyHandover(H)"><app-icon name="copy" [size]="16" /> {{ copied() ? 'Copied' : 'Copy details' }}</button>
            <button type="button" class="btn btn-primary" (click)="finish()">Done</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .form-card { max-width: 900px; }
    .section-title { font-size: var(--text-lg); font-weight: 600; margin-top: var(--space-6); margin-bottom: var(--space-4); padding-top: var(--space-4); border-top: 1px solid var(--border); }
    .form-actions { display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-6); padding-top: var(--space-4); border-top: 1px solid var(--border); }
    .enrollment-hint { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-3) var(--space-4); background: #dbeafe; border-radius: var(--radius-md); font-size: var(--text-sm); color: #1e40af; margin-top: var(--space-2); }
    .transport-hint { margin-top: var(--space-5); display: flex; align-items: center; gap: var(--space-2); padding: var(--space-3) var(--space-4); border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-surface); color: var(--text-secondary); font-size: var(--text-sm); }
    .transport-hint a { margin-left: auto; color: var(--primary); font-weight: 600; white-space: nowrap; }
    .hint-icon { font-size: 16px; }
    .spinner { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; border-radius: 50%; animation: spin 0.6s linear infinite; display: inline-block; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .tog { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border: 1px solid var(--border); border-radius: 12px; cursor: pointer; }
    .tog input { margin-top: 3px; width: 18px; height: 18px; accent-color: var(--brand); }
    .tog b { display: block; font-size: 14px; } .tog small { color: var(--text-muted); font-size: 13px; }
    .login-grid { margin-top: var(--space-3); }
    .restored { display: flex; align-items: center; gap: 10px; max-width: 900px; margin-bottom: 12px; padding: 10px 14px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--primary) 8%, var(--bg-surface)); border: 1px solid color-mix(in srgb, var(--primary) 25%, var(--border)); font-size: 14px; }
    .restored .link { margin-left: auto; background: none; border: 0; color: var(--primary); font-weight: 600; cursor: pointer; padding: 0; }
    .pwrow { display: flex; gap: 6px; } .pwrow .form-input { flex: 1; min-width: 0; }
    .hint { display: block; margin-top: 4px; color: var(--text-muted); font-size: 12.5px; } .hint.warn { color: var(--warning-base); }
    .modal-backdrop { position: fixed; inset: 0; background: color-mix(in srgb, var(--text-primary) 45%, transparent); display: grid; place-items: center; z-index: 1000; padding: 16px; }
    .modal-card { width: min(460px, 100%); padding: 22px; }
    .modal-card h3 { display: flex; gap: 8px; align-items: center; margin: 0 0 8px; font-size: 17px; } .modal-card h3 app-icon { color: var(--success-base); }
    .muted { color: var(--text-muted); margin: 0 0 10px; } .small { font-size: 13px; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; margin: 0 0 10px; padding: 12px 14px; border-radius: 12px; background: var(--bg-secondary); font-size: 14px; }
    dt { color: var(--text-muted); } dd { margin: 0; overflow-wrap: anywhere; } code { font-family: inherit; font-weight: 700; } .pw { letter-spacing: .04em; font-size: 16px; }
  `]
})
export class StudentFormComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(AuthService);

  isEdit = signal(false);
  saving = signal(false);
  classes = signal<ClassModel[]>([]);
  academicYears = signal<AcademicYear[]>([]);
  availableSections = signal<string[]>([]);
  student: any = {};
  selectedAcademicYear = '';
  selectedClass = '';
  selectedSection = '';
  withLogin = false;
  loginEmail = '';
  loginEmailEdited = false;
  loginPassword = '';
  restored = signal(false);
  private saved = false;

  /** The sign-in email follows the student's email until someone types a different one. */
  onEmail(v: string): void {
    this.student.email = v;
    if (!this.loginEmailEdited) this.loginEmail = v || '';
  }
  onLoginToggle(): void {
    if (this.withLogin && (!this.loginEmail || !this.loginEmailEdited)) { this.loginEmail = this.student.email || ''; this.loginEmailEdited = false; }
  }

  /** Leaving before saving (for example to look at Transport) keeps what was typed, but never the password. */
  /** also when the tab reloads or closes */
  @HostListener('window:pagehide') onPageHide(): void { this.ngOnDestroy(); }
  ngOnDestroy(): void {
    if (this.isEdit() || this.saved) return;
    const s = this.student;
    if (hasTyped([s.firstName, s.lastName, s.email, s.phone, s.dateOfBirth, s.guardianName, s.guardianPhone, s.admissionNumber, s.rollNumber, s.address])) {
      saveDraft(DRAFT, { student: s, cls: this.selectedClass, section: this.selectedSection, year: this.selectedAcademicYear,
        withLogin: this.withLogin, loginEmail: this.loginEmail, loginEmailEdited: this.loginEmailEdited });
    } else clearDraft(DRAFT);
  }
  discardDraft(): void { this.saved = true; clearDraft(DRAFT); }
  startOver(): void {
    clearDraft(DRAFT); this.student = {}; this.selectedClass = ''; this.selectedSection = ''; this.availableSections.set([]);
    this.withLogin = false; this.loginEmail = ''; this.loginEmailEdited = false; this.loginPassword = '';
    const cur = this.academicYears().find((y: any) => y.isCurrent); this.selectedAcademicYear = cur?._id || '';
    this.restored.set(false);
  }
  private restoreDraft(): void {
    const d = loadDraft<any>(DRAFT);
    if (!d?.student) return;
    this.student = { ...d.student };
    this.selectedClass = d.cls || ''; this.selectedSection = d.section || ''; this.selectedAcademicYear = d.year || '';
    this.withLogin = !!d.withLogin; this.loginEmail = d.loginEmail || ''; this.loginEmailEdited = !!d.loginEmailEdited;
    this.restored.set(true);
  }
  showPw = signal(false);
  copied = signal(false);
  handover = signal<{ name: string; email: string; password: string } | null>(null);
  schoolCode = () => (this.auth.school() as any)?.code || '';
  pwOk = passwordOk;
  makePw(): void { this.loginPassword = makePassword(); this.showPw.set(true); }
  finish(): void { this.handover.set(null); this.router.navigate(['/students']); }
  copyHandover(h: { email: string; password: string }): void {
    const text = [this.schoolCode() ? `School code: ${this.schoolCode()}` : '', `Email: ${h.email}`, `Password: ${h.password}`].filter(Boolean).join('\n');
    navigator.clipboard?.writeText(text).then(() => this.copied.set(true), () => this.toast.error('Could not copy', 'Select the details and copy them by hand.'));
  }

  classHasSections(): boolean { return this.availableSections().length > 0; }

  ngOnInit(): void {
    this.loadClasses();
    this.loadAcademicYears();
    const id = this.route.snapshot.params['id'];
    if (id) {
      this.isEdit.set(true);
      this.api.get<Student>(`/students/${id}`).subscribe({
        next: (s) => {
          const data: any = s.data || s;
          this.student = {
            firstName: data.firstName || '',
            lastName: data.lastName || '',
            email: data.email || data.contact?.email || '',
            phone: data.phone || data.contact?.phone || '',
            dateOfBirth: data.dateOfBirth ? String(data.dateOfBirth).substring(0, 10) : '',
            gender: data.gender || '',
            guardianName: data.guardianName || '',
            guardianRelation: data.guardianRelation || '',
            guardianPhone: data.guardianPhone || '',
            admissionNumber: data.admissionNumber || '',
            admissionDate: data.admissionDate ? String(data.admissionDate).substring(0, 10) : '',
            rollNumber: data.rollNumber || '',
            address: data.address || '',
            _id: data._id,
          };
          this.selectedClass = typeof data.currentClass === 'object' ? data.currentClass?._id : (data.currentClass || '');
          this.selectedSection = data.currentSection || '';
          this.selectedAcademicYear = typeof data.currentAcademicYear === 'object' ? data.currentAcademicYear?._id : (data.currentAcademicYear || '');
          if (this.selectedClass) {
            setTimeout(() => this.onClassChange(), 300);
          }
        },
        error: () => this.toast.error('Failed to load student'),
      });
    } else {
      this.restoreDraft();
    }
  }

  loadClasses(): void {
    this.api.get<any>('/classes', { limit: 100 }).subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        this.classes.set(Array.isArray(data) ? data : []);
        if (this.restored() && this.selectedClass) { const keep = this.selectedSection; this.onClassChange(); if (keep && this.availableSections().includes(keep)) this.selectedSection = keep; }
      }
    });
  }

  loadAcademicYears(): void {
    this.api.get<any>('/academic-years').subscribe({
      next: (res) => {
        const data = res.data?.data || res.data?.items || res.data || [];
        const years = Array.isArray(data) ? data : [];
        this.academicYears.set(years);
        if (!this.isEdit() && !this.selectedAcademicYear) {
          const current = years.find((y: any) => y.isCurrent);
          if (current) this.selectedAcademicYear = current._id;
        }
      }
    });
  }

  onAcademicYearChange(): void {}

  onClassChange(): void {
    const cls = this.classes().find(c => c._id === this.selectedClass);
    this.availableSections.set(cls?.sections?.map((s: any) => s.name) || []);
    if (this.availableSections().length > 0 && !this.availableSections().includes(this.selectedSection)) {
      this.selectedSection = this.availableSections()[0];
    } else if (this.availableSections().length === 0) {
      this.selectedSection = '';
    }
  }

  /** pressed Save at least once: from then on empty required fields show their message */
  tried = signal(false);
  /** a 2-year-old is the youngest a school takes */
  readonly maxDob = (() => { const d = new Date(); d.setFullYear(d.getFullYear() - 2); return d.toISOString().slice(0, 10); })();
  /** the problem with one field, in plain words ('' when fine). Typed values are checked as you go; empty required ones after Save. */
  err(f: string): string {
    const s: any = this.student; const v = String(s[f] ?? '').trim();
    const phone = (x: string) => x && (!/^\+?[\d\s\-().]*$/.test(x) || !/^(\D*\d){6,15}\D*$/.test(x)) ? 'Use 6 to 15 digits (spaces, + - ( ) are fine).' : '';
    switch (f) {
      case 'firstName': case 'lastName': return !v ? `${f === 'firstName' ? 'First' : 'Last'} name is needed.` : v.length < 2 ? 'At least 2 letters.' : '';
      case 'email': return v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'Enter a full email, like name@school.com.' : '';
      case 'phone': case 'guardianPhone': return phone(v);
      case 'dateOfBirth': {
        if (!v) return '';
        const d = new Date(v); if (isNaN(+d)) return 'Enter a real date.';
        if (d > new Date()) return 'This date is in the future.';
        if (v > this.maxDob) return 'A student must be at least 2 years old.';
        if (d.getFullYear() < 1950) return 'Check the year.';
        return '';
      }
    }
    return '';
  }
  /** "11 years old" under the date of birth, so a typo in the year is easy to spot */
  ageText(): string {
    const v = this.student?.dateOfBirth; if (!v) return '';
    const d = new Date(v); if (isNaN(+d)) return '';
    const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
    return a >= 0 ? `${a} year${a === 1 ? '' : 's'} old` : '';
  }

  onSubmit(): void {
    this.tried.set(true);
    const bad = ['firstName', 'lastName', 'email', 'dateOfBirth', 'phone', 'guardianPhone'].map(f => this.err(f)).filter(Boolean);
    if (bad.length) {
      this.toast.warning('Please check the form', bad.length === 1 ? bad[0] : `${bad.length} fields need attention. They are marked in red.`);
      setTimeout(() => (document.querySelector('.form-input.invalid') as HTMLElement | null)?.focus(), 0);
      return;
    }
    if (!this.isEdit()) {
      if (!this.selectedClass || !this.selectedAcademicYear) {
        this.toast.error('Select both an academic year and class before creating the student.');
        return;
      }
      if (this.classHasSections() && !this.selectedSection) {
        this.toast.error('Select a section for the selected class.');
        return;
      }
    }

    const signInEmail = (this.loginEmail || this.student.email || '').trim();
    if (!this.isEdit() && this.withLogin) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signInEmail)) { this.toast.error('Add an email to sign in with', 'Or untick "Let this student sign in".'); return; }
      if (!passwordOk(this.loginPassword)) { this.toast.error('Starting password is too weak', 'Use at least 8 characters with a letter and a number, or press Make one.'); return; }
    }

    this.saving.set(true);

    // Build clean payload with only DTO-valid fields
    const payload: any = {
      firstName: this.student.firstName,
      lastName: this.student.lastName,
    };
    const contact: Record<string, string> = {};
    if (this.student.email) contact['email'] = this.student.email;
    if (this.student.phone) contact['phone'] = this.student.phone;
    if (Object.keys(contact).length > 0) payload.contact = contact;
    if (this.student.dateOfBirth) payload.dateOfBirth = this.student.dateOfBirth;
    if (this.student.gender) payload.gender = this.student.gender;
    if (this.student.guardianName) payload.guardianName = this.student.guardianName;
    if (this.student.guardianRelation) payload.guardianRelation = this.student.guardianRelation;
    if (this.student.guardianPhone) payload.guardianPhone = this.student.guardianPhone;
    if (this.student.admissionNumber) payload.admissionNumber = this.student.admissionNumber;
    if (this.student.admissionDate) payload.admissionDate = this.student.admissionDate;
    if (this.student.rollNumber) payload.rollNumber = this.student.rollNumber;
    if (this.student.address) payload.address = typeof this.student.address === 'string' ? { street: this.student.address } : this.student.address;
    // Class, section and year go with the student; the year record is created by the server
    if (this.selectedClass) payload.currentClass = this.selectedClass;
    if (this.selectedSection) payload.currentSection = this.selectedSection;
    if (this.selectedAcademicYear) payload.currentAcademicYear = this.selectedAcademicYear;
    if (!this.isEdit() && this.withLogin) payload.login = { email: signInEmail, password: this.loginPassword };

    const obs = this.isEdit()
      ? this.api.patch(`/students/${this.student._id}`, payload)
      : this.api.post('/students', payload);

    obs.subscribe({
      next: () => {
        this.saving.set(false);
        if (!this.isEdit()) { this.saved = true; clearDraft(DRAFT); }
        if (!this.isEdit() && this.withLogin) {
          this.copied.set(false);
          this.handover.set({ name: this.student.firstName || 'The student', email: signInEmail.toLowerCase(), password: this.loginPassword });
          return;
        }
        this.toast.success(this.isEdit() ? 'Student updated' : 'Student added');
        this.router.navigate(['/students']);
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.error?.message?.join?.(', ') || err?.error?.message || 'Failed to save student');
      }
    });
  }
}
