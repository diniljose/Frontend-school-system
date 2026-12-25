import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { passwordOk } from '../../shared/utils/passwords';

/** First sign-in with a password the school gave: they pick their own before going on. */
@Component({
  selector: 'app-choose-password',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <main class="wrap">
      <form class="card panel" (ngSubmit)="save()" autocomplete="off">
        <span class="mark"><app-icon name="shield" [size]="24" /></span>
        <h1>Choose your own password</h1>
        <p class="lead">Hi {{ auth.user()?.firstName || 'there' }}. Your school gave you a starting password. Pick one only you know, then you’re in.</p>

        <label class="fl" for="cp-old">Password you were given</label>
        <input id="cp-old" class="form-input" [type]="show() ? 'text' : 'password'" [(ngModel)]="old" name="old" autocomplete="current-password" required />

        <label class="fl" for="cp-new">New password</label>
        <div class="pwrow">
          <input id="cp-new" class="form-input" [type]="show() ? 'text' : 'password'" [(ngModel)]="pw" name="pw" autocomplete="new-password" required />
          <button type="button" class="btn btn-ghost btn-sm" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Hide passwords' : 'Show passwords'"><app-icon [name]="show() ? 'eye-off' : 'eye'" [size]="16" /></button>
        </div>
        <ul class="rules" aria-live="polite">
          <li [class.ok]="pw.length >= 8"><app-icon [name]="pw.length >= 8 ? 'check' : 'circle'" [size]="14" /> At least 8 characters</li>
          <li [class.ok]="hasLetterAndNumber()"><app-icon [name]="hasLetterAndNumber() ? 'check' : 'circle'" [size]="14" /> A letter and a number</li>
          <li [class.ok]="!!pw && pw !== old"><app-icon [name]="!!pw && pw !== old ? 'check' : 'circle'" [size]="14" /> Different from the one you were given</li>
        </ul>

        <label class="fl" for="cp-again">Type it again</label>
        <input id="cp-again" class="form-input" [type]="show() ? 'text' : 'password'" [(ngModel)]="again" name="again" autocomplete="new-password" required />
        @if (again && again !== pw) { <p class="warn"><app-icon name="info" [size]="14" /> The two new passwords are not the same.</p> }

        <button type="submit" class="btn btn-primary go" [disabled]="busy() || !ready()">
          {{ busy() ? 'Saving…' : 'Save and continue' }}
        </button>
        <button type="button" class="link" (click)="auth.logout()">Sign out</button>
      </form>
    </main>
  `,
  styles: [`
    .wrap { min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px; background: var(--bg-body); }
    .panel { width: min(440px, 100%); padding: 28px; display: flex; flex-direction: column; gap: 6px; }
    .mark { width: 48px; height: 48px; border-radius: 14px; display: grid; place-items: center; color: var(--brand); background: color-mix(in srgb, var(--brand) 12%, transparent); margin-bottom: 6px; }
    h1 { margin: 0; font-size: 22px; letter-spacing: -.01em; }
    .lead { margin: 2px 0 14px; color: var(--text-secondary); font-size: 14.5px; line-height: 1.5; }
    .fl { font-size: 13px; font-weight: 600; color: var(--text-secondary); margin-top: 8px; }
    .pwrow { display: flex; gap: 6px; } .pwrow .form-input { flex: 1; min-width: 0; }
    .rules { list-style: none; margin: 6px 0 2px; padding: 0; display: flex; flex-direction: column; gap: 3px; font-size: 13px; color: var(--text-muted); }
    .rules li { display: flex; gap: 6px; align-items: center; } .rules li.ok { color: var(--success-base); }
    .warn { display: flex; gap: 6px; align-items: center; color: var(--warning-base); font-size: 13px; margin: 4px 0 0; }
    .go { margin-top: 16px; justify-content: center; }
    .link { background: none; border: 0; color: var(--text-muted); cursor: pointer; padding: 8px; font-size: 13.5px; align-self: center; }
    .link:hover { color: var(--text-primary); }
  `]
})
export class ChoosePasswordComponent {
  readonly auth = inject(AuthService);
  private toast = inject(ToastService);
  private router = inject(Router);

  old = '';
  pw = '';
  again = '';
  show = signal(false);
  busy = signal(false);

  hasLetterAndNumber(): boolean { return /[A-Za-z]/.test(this.pw) && /\d/.test(this.pw); }
  ready(): boolean { return !!this.old && passwordOk(this.pw) && this.pw !== this.old && this.pw === this.again; }

  save(): void {
    if (!this.ready()) return;
    this.busy.set(true);
    this.auth.changePassword(this.old, this.pw).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success('Password saved', 'Use it next time you sign in.');
        this.router.navigateByUrl(this.auth.defaultRoute());
      },
      error: (e) => {
        this.busy.set(false);
        const m = e?.error?.message;
        this.toast.error('Password not changed', Array.isArray(m) ? m[0] : m || 'Please try again.');
      },
    });
  }
}
