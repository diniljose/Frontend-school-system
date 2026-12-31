import { Component, EventEmitter, Input, OnChanges, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from './icon.component';
import { makePassword, passwordOk } from '../utils/passwords';

import { ConfirmService } from '../../core/services/confirm.service';
interface Login { userId: string; email: string; isActive: boolean; lastLogin?: string | null; mustChangePassword: boolean }

/**
 * App access for one student or parent: give it, reset the password, pause it.
 * After giving or resetting, shows the sign-in details once so the school can hand them over.
 */
@Component({
  selector: 'app-family-login',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="fl-box">
      @if (loading()) {
        <p class="muted small">Checking app access…</p>
      } @else if (handover()) {
        <div class="hand" role="status">
          <div class="hand-h"><app-icon name="check-circle" [size]="18" /><b>{{ name || 'They' }} can sign in now</b></div>
          <p class="small">Give these details to {{ kind === 'parent' ? 'the parent' : 'the student' }}. The password is shown only now.</p>
          <dl>
            @if (schoolCode()) { <dt>School code</dt><dd><code>{{ schoolCode() }}</code></dd> }
            <dt>Email</dt><dd><code>{{ handover()!.email }}</code></dd>
            <dt>Password</dt><dd><code class="pw">{{ handover()!.password }}</code></dd>
          </dl>
          <p class="muted small">They choose their own password the first time they sign in, on the website or the phone app.</p>
          <div class="row">
            <button type="button" class="btn btn-secondary btn-sm" (click)="copy(handover()!)"><app-icon name="copy" [size]="15" /> {{ copied() ? 'Copied' : 'Copy details' }}</button>
            <button type="button" class="btn btn-primary btn-sm" (click)="handover.set(null)">Done</button>
          </div>
        </div>
      } @else if (login()) {
        <div class="item">
          <span class="ib" [class.off]="!login()!.isActive"><app-icon [name]="login()!.isActive ? 'smartphone' : 'pause'" [size]="16" /></span>
          <div class="it">
            <b>Signs in as {{ login()!.email }}</b>
            <small>{{ status(login()!) }}</small>
          </div>
        </div>
        @if (canEdit) {
          @if (mode() === 'reset') {
            <div class="form">
              <label class="lbl" [for]="'flp-' + personId">New starting password</label>
              <div class="pwrow">
                <input class="form-input" [id]="'flp-' + personId" [type]="show() ? 'text' : 'password'" [(ngModel)]="password" autocomplete="new-password" />
                <button type="button" class="btn btn-ghost btn-sm" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Hide password' : 'Show password'"><app-icon [name]="show() ? 'eye-off' : 'eye'" [size]="15" /></button>
                <button type="button" class="btn btn-secondary btn-sm" (click)="generate()">Make one</button>
              </div>
              @if (password && !ok(password)) { <p class="warn small"><app-icon name="info" [size]="13" /> At least 8 characters with a letter and a number.</p> }
              <div class="row">
                <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !ok(password)" (click)="reset()">Save new password</button>
                <button type="button" class="link" (click)="mode.set('')">Cancel</button>
              </div>
            </div>
          } @else {
            <div class="row">
              <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy()" (click)="startReset()"><app-icon name="refresh" [size]="15" /> Reset password</button>
              <button type="button" class="btn btn-ghost btn-sm" [disabled]="busy()" (click)="setActive(!login()!.isActive)"><app-icon [name]="login()!.isActive ? 'pause' : 'play'" [size]="15" /> {{ login()!.isActive ? 'Pause access' : 'Turn access back on' }}</button>
            </div>
          }
        }
      } @else {
        @if (mode() === 'give') {
          <div class="form">
            <label class="lbl" [for]="'fle-' + personId">Email to sign in with</label>
            <input class="form-input" [id]="'fle-' + personId" type="email" [(ngModel)]="email" autocomplete="off" placeholder="name@example.com" />
            <label class="lbl" [for]="'flp-' + personId">Starting password</label>
            <div class="pwrow">
              <input class="form-input" [id]="'flp-' + personId" [type]="show() ? 'text' : 'password'" [(ngModel)]="password" autocomplete="new-password" />
              <button type="button" class="btn btn-ghost btn-sm" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Hide password' : 'Show password'"><app-icon [name]="show() ? 'eye-off' : 'eye'" [size]="15" /></button>
              <button type="button" class="btn btn-secondary btn-sm" (click)="generate()">Make one</button>
            </div>
            @if (password && !ok(password)) { <p class="warn small"><app-icon name="info" [size]="13" /> At least 8 characters with a letter and a number.</p> }
            <p class="muted small">{{ kind === 'parent' ? 'They' : name || 'They' }} will choose their own password the first time they sign in.</p>
            <div class="row">
              <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !emailOk() || !ok(password)" (click)="give()"><app-icon name="user-plus" [size]="15" /> Give access</button>
              <button type="button" class="link" (click)="mode.set('')">Cancel</button>
            </div>
          </div>
        } @else {
          <p class="muted small">No app login yet. With one, {{ kind === 'parent' ? 'the parent sees their children’s' : (name || 'the student') + ' sees their' }} attendance, timetable, results and fees.</p>
          @if (canEdit) { <button type="button" class="btn btn-secondary btn-sm" (click)="startGive()"><app-icon name="user-plus" [size]="15" /> Give app access</button> }
        }
      }
    </div>
  `,
  styles: [`
    .fl-box { display: flex; flex-direction: column; gap: 10px; }
    .muted { color: var(--text-muted); } .small { font-size: 13px; margin: 0; }
    .warn { color: var(--warning-base); display: flex; gap: 6px; align-items: center; }
    .item { display: flex; gap: 10px; align-items: center; }
    .ib { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: color-mix(in srgb, var(--brand) 12%, transparent); color: var(--brand); flex: none; }
    .ib.off { background: var(--bg-muted); color: var(--text-muted); }
    .it { flex: 1; min-width: 0; } .it b { display: block; font-size: 14px; overflow-wrap: anywhere; } .it small { color: var(--text-muted); font-size: 12.5px; }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .form { display: flex; flex-direction: column; gap: 6px; }
    .lbl { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); }
    .pwrow { display: flex; gap: 6px; } .pwrow .form-input { flex: 1; min-width: 0; }
    .link { background: none; border: 0; color: var(--brand); font-weight: 600; cursor: pointer; padding: 4px; font-size: 13px; }
    .hand { border: 1px solid color-mix(in srgb, var(--success-base) 40%, var(--border-light)); border-radius: 14px; padding: 12px 14px; background: color-mix(in srgb, var(--success-base) 7%, transparent); display: flex; flex-direction: column; gap: 8px; }
    .hand-h { display: flex; gap: 8px; align-items: center; color: var(--success-base); } .hand-h b { color: var(--text-primary); }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; font-size: 13px; }
    dt { color: var(--text-muted); } dd { margin: 0; overflow-wrap: anywhere; }
    code { font-family: inherit; font-weight: 700; } .pw { letter-spacing: .04em; font-size: 15px; }
  `]
})
export class FamilyLoginComponent implements OnChanges {
  private readonly confirmBox = inject(ConfirmService);
  @Input({ required: true }) kind: 'student' | 'parent' = 'student';
  @Input({ required: true }) personId = '';
  @Input() name = '';
  @Input() canEdit = false;
  /** sign-in details just created elsewhere (e.g. the add form), to show once */
  @Input() initialHandover: { email: string; password: string } | null = null;
  /** after access is given, reset or paused */
  @Output() changed = new EventEmitter<void>();

  private api = inject(ApiService);
  private toast = inject(ToastService);
  private auth = inject(AuthService);

  loading = signal(true);
  busy = signal(false);
  login = signal<Login | null>(null);
  mode = signal<'' | 'give' | 'reset'>('');
  show = signal(false);
  copied = signal(false);
  handover = signal<{ email: string; password: string } | null>(null);
  schoolCode = computed(() => (this.auth.school() as any)?.code || '');
  suggested = '';
  email = '';
  password = '';

  ok = passwordOk;
  emailOk() { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((this.email || '').trim()); }

  ngOnChanges(): void { this.mode.set(''); this.handover.set(this.initialHandover); this.copied.set(false); this.load(); }

  load(): void {
    if (!this.personId) return;
    this.loading.set(true);
    this.api.get<any>(`/app-access/${this.kind}/${this.personId}`).subscribe({
      next: (r) => { const d: any = r?.data ?? r; this.login.set(d?.login || null); this.suggested = d?.suggestedEmail || ''; this.loading.set(false); },
      error: () => { this.login.set(null); this.loading.set(false); },
    });
  }

  status(L: Login): string {
    if (!L.isActive) return 'Paused: cannot sign in';
    const seen = L.lastLogin ? `last signed in ${new Date(L.lastLogin).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : 'has not signed in yet';
    return L.mustChangePassword ? `Can sign in · ${seen} · will choose their own password` : `Can sign in · ${seen}`;
  }

  generate(): void { this.password = makePassword(); this.show.set(true); }
  startGive(): void { this.email = this.suggested; this.password = ''; this.show.set(false); this.mode.set('give'); }
  startReset(): void { this.password = ''; this.show.set(false); this.mode.set('reset'); }

  give(): void { this.save({ email: this.email.trim(), password: this.password }, true); }
  reset(): void { this.save({ password: this.password }, true); }
  async setActive(on: boolean): Promise<void> {
    if (!on && !(await this.confirmBox.ask({ title: `Pause app access for ${this.name || 'this person'}? They won’t be able to sign in until you turn it back on.`, danger: true }))) return;
    this.save({ isActive: on }, false, on ? 'Access turned back on' : 'Access paused');
  }

  private save(body: any, showHandover: boolean, done?: string): void {
    this.busy.set(true);
    const pw = body.password;
    this.api.put<any>(`/app-access/${this.kind}/${this.personId}`, body).subscribe({
      next: (r) => {
        const d: any = r?.data ?? r;
        this.busy.set(false); this.mode.set(''); this.login.set(d?.login || null);
        if (showHandover && pw && d?.login) { this.copied.set(false); this.handover.set({ email: d.login.email, password: pw }); }
        else this.toast.success(done || 'Saved');
        this.password = '';
        this.changed.emit();
      },
      error: (e) => { this.busy.set(false); const m = e?.error?.message; this.toast.error('Access not changed', Array.isArray(m) ? m[0] : m || 'Please try again.'); },
    });
  }

  copy(h: { email: string; password: string }): void {
    const text = [this.schoolCode() ? `School code: ${this.schoolCode()}` : '', `Email: ${h.email}`, `Password: ${h.password}`].filter(Boolean).join('\n');
    navigator.clipboard?.writeText(text).then(() => this.copied.set(true), () => this.toast.error('Could not copy', 'Select the details and copy them by hand.'));
  }
}
