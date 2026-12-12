import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { PlatformPlanService, PublicCatalog } from '../../core/services/platform-plan.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PublicShellComponent } from './public-shell.component';

/**
 * School sign-up = a free trial. No plan, no billing, no card:
 * the school gets every feature for the trial days the owner set.
 * After the trial the owner decides (extend / choose a plan) from the platform area.
 */
@Component({
  selector: 'app-signup',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, PublicShellComponent],
  template: `
    <app-public-shell>
      <div class="wrap">
        @if (done(); as D) {
          <div class="done card">
            <div class="burst"><span class="ok"><app-icon [name]="D.pendingApproval ? 'clock' : 'check-circle'" [size]="36" /></span></div>
            <h1>{{ D.pendingApproval ? 'Thanks! We got your request.' : 'Your school is ready 🎉' }}</h1>
            <p>{{ D.message }}</p>
            <div class="code">School code <strong>{{ D.school.code }}</strong> <small>(you'll use it to sign in)</small></div>
            @if (D.pendingApproval) {
              <div class="next">
                <div><span>1</span><b>We check your details</b><small>Usually within a day</small></div>
                <div><span>2</span><b>Your {{ days() }}-day trial starts</b><small>Every feature unlocked</small></div>
                <div><span>3</span><b>Sign in</b><small>{{ f.email }}</small></div>
              </div>
              <a class="btn btn-secondary" routerLink="/">Back to home</a>
            } @else {
              <a class="btn btn-primary btn-lg" routerLink="/auth/login" [queryParams]="{ school: D.school.code }"><app-icon name="arrow-right" [size]="18" /> Sign in now</a>
            }
          </div>
        } @else {
          <div class="grid">
            <!-- visual side -->
            <aside class="gift">
              <div class="gift-in">
                <span class="tag"><app-icon name="sparkles" [size]="14" /> Free trial</span>
                <div class="big"><strong>{{ days() }}</strong><span>days<br/>free</span></div>
                <p>Everything unlocked. No card. No billing details.</p>
                <div class="tiles">
                  @for (t of tiles; track t.n; let i = $index) {
                    <div class="tile" [style.animation-delay.ms]="i * 70"><span class="ti"><app-icon [name]="t.i" [size]="20" /></span><span>{{ t.n }}</span></div>
                  }
                </div>
                <div class="after"><app-icon name="shield" [size]="16" /> After the trial your data stays safe. Keep going only if you love it.</div>
              </div>
            </aside>

            <!-- form -->
            <div class="card form">
              <h1>Start your free trial</h1>
              <p class="lead">Takes one minute.</p>

              <div class="sec"><span class="n">1</span> Your school</div>
              <label class="fld"><span>School name *</span><input class="form-input" name="schoolName" [(ngModel)]="f.schoolName" maxlength="100" placeholder="e.g. Green Valley Public School" autocomplete="organization" /></label>
              <div class="two">
                <label class="fld"><span>City / address</span><input class="form-input" name="schoolAddress" [(ngModel)]="f.schoolAddress" maxlength="300" placeholder="Street, city" /></label>
                <label class="fld"><span>School phone</span><input class="form-input" name="schoolPhone" [(ngModel)]="f.schoolPhone" maxlength="30" placeholder="+91 …" /></label>
              </div>

              <div class="sec"><span class="n">2</span> You (the admin)</div>
              <div class="two">
                <label class="fld"><span>First name *</span><input class="form-input" name="firstName" [(ngModel)]="f.firstName" maxlength="50" autocomplete="given-name" /></label>
                <label class="fld"><span>Last name *</span><input class="form-input" name="lastName" [(ngModel)]="f.lastName" maxlength="50" autocomplete="family-name" /></label>
              </div>
              <label class="fld"><span>Email (you'll sign in with this) *</span><input class="form-input" name="email" type="email" [(ngModel)]="f.email" autocomplete="email" /></label>
              <label class="fld"><span>Password *</span>
                <div class="pw"><input class="form-input" name="password" [type]="showPw() ? 'text' : 'password'" [(ngModel)]="f.password" maxlength="50" autocomplete="new-password" />
                  <button type="button" (click)="showPw.set(!showPw())" [attr.aria-label]="showPw() ? 'Hide password' : 'Show password'"><app-icon [name]="showPw() ? 'eye-off' : 'eye'" [size]="16" /></button></div>
              </label>
              <ul class="rules">
                @for (r of pwRules(); track r.t) { <li [class.ok]="r.ok"><app-icon [name]="r.ok ? 'check' : 'minus'" [size]="12" [stroke]="3" /> {{ r.t }}</li> }
              </ul>

              @if (error()) { <div class="err"><app-icon name="alert" [size]="15" /> {{ error() }}</div> }
              <button class="btn btn-primary btn-lg go" (click)="submit()" [disabled]="!ok() || busy()">
                <app-icon name="rocket" [size]="18" /> {{ busy() ? 'Creating…' : 'Start my ' + days() + '-day free trial' }}
              </button>
              <p class="small">Already have a school? <a routerLink="/auth/login">Sign in</a></p>
            </div>
          </div>
        }
      </div>
    </app-public-shell>
  `,
  styles: [`
    .wrap { max-width: 1120px; margin: 0 auto; padding: 26px 22px 30px; }
    .grid { display: grid; grid-template-columns: 1fr 1.1fr; gap: 22px; align-items: stretch; }
    .card { padding: 28px; border-radius: 26px; }
    .gift { position: relative; border-radius: 26px; overflow: hidden; color: #fff;
      background: radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, var(--brand-2) 85%, #fff 0%) 0%, transparent 60%), linear-gradient(150deg, var(--brand) 0%, color-mix(in srgb, var(--brand) 55%, #062b2b) 100%); }
    .gift::after { content: ''; position: absolute; inset: 0; background-image: radial-gradient(rgba(255,255,255,.14) 1px, transparent 1px); background-size: 22px 22px; pointer-events: none; }
    .gift-in { position: relative; z-index: 1; padding: 30px; display: flex; flex-direction: column; gap: 16px; height: 100%; box-sizing: border-box; }
    .tag { align-self: flex-start; display: inline-flex; gap: 6px; align-items: center; padding: 6px 12px; border-radius: 999px; background: rgba(255,255,255,.18); font-weight: 700; font-size: 13px; backdrop-filter: blur(6px); }
    .big { display: flex; align-items: center; gap: 12px; } .big strong { font-size: 96px; line-height: .9; font-family: var(--font-display); font-weight: 800; letter-spacing: -.04em; color: #ffc857; }
    .big span { font-size: 22px; font-weight: 700; line-height: 1.1; opacity: .95; }
    .gift p { margin: 0; font-size: 17px; opacity: .92; }
    .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 6px; }
    .tile { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px 8px; border-radius: 18px; background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.22); font-size: 12.5px; font-weight: 700; text-align: center;
      backdrop-filter: blur(8px); animation: pop .5s cubic-bezier(.2,.9,.3,1.3) both; }
    .ti { width: 42px; height: 42px; border-radius: 13px; display: grid; place-items: center; background: rgba(255,255,255,.95); color: var(--brand); box-shadow: 0 8px 16px -8px rgba(0,0,0,.35); }
    @keyframes pop { from { opacity: 0; transform: translateY(14px) scale(.9); } to { opacity: 1; transform: none; } }
    .after { margin-top: auto; display: flex; gap: 8px; align-items: center; font-size: 13.5px; padding: 12px 14px; border-radius: 14px; background: rgba(0,0,0,.16); }
    .form h1 { font-family: var(--font-display); font-weight: 720; font-size: clamp(28px, 3.4vw, 38px); letter-spacing: -.02em; margin: 0; } .lead { color: var(--text-muted); margin: 4px 0 18px; }
    .sec { display: flex; align-items: center; gap: 8px; font-weight: 800; margin: 14px 0 10px; color: var(--text-primary); }
    .sec .n { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); font-size: 12.5px; }
    .fld { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; } .fld span { font-size: 13px; font-weight: 650; color: var(--text-secondary); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .pw { position: relative; } .pw input { padding-right: 42px; width: 100%; box-sizing: border-box; } .pw button { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: 0; background: none; color: var(--text-muted); cursor: pointer; padding: 6px; }
    .rules { list-style: none; padding: 0; margin: -4px 0 12px; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: var(--text-muted); }
    .rules li { display: inline-flex; gap: 4px; align-items: center; } .rules li.ok { color: var(--success-base); }
    .err { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, var(--danger-base) 10%, transparent); color: var(--danger-base); font-size: 13.5px; font-weight: 600; margin: 8px 0; }
    .go { width: 100%; justify-content: center; margin-top: 6px; }
    .btn-lg { padding: 14px 22px; font-size: 15.5px; }
    .small { color: var(--text-muted); font-size: 13px; margin: 14px 0 0; text-align: center; } .small a { color: var(--brand); font-weight: 700; }
    .done { max-width: 640px; margin: 30px auto; text-align: center; padding: 40px 32px; }
    .burst { display: grid; place-items: center; }
    .done .ok { width: 78px; height: 78px; border-radius: 50%; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); box-shadow: 0 0 0 10px var(--brand-softer); animation: pop .6s both; }
    .done h1 { font-family: var(--font-display); font-size: 30px; margin: 18px 0 8px; } .done p { color: var(--text-secondary); }
    .code { display: inline-flex; gap: 8px; align-items: baseline; padding: 10px 16px; border-radius: 12px; background: var(--bg-muted); margin: 8px 0 18px; } .code strong { font-family: var(--font-mono, monospace); font-size: 18px; color: var(--brand); } .code small { color: var(--text-muted); }
    .next { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 0 0 22px; }
    .next div { display: flex; flex-direction: column; gap: 4px; align-items: center; padding: 14px 10px; border-radius: 16px; background: var(--bg-muted); }
    .next span { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; background: var(--brand); color: var(--on-brand); font-weight: 800; font-size: 13px; }
    .next b { font-size: 13.5px; } .next small { color: var(--text-muted); font-size: 12px; word-break: break-all; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } .gift-in { padding: 22px; } .big strong { font-size: 72px; } .two, .next { grid-template-columns: 1fr; } }
  `],
})
export class SignupComponent implements OnInit {
  private api = inject(ApiService);
  private plans = inject(PlatformPlanService);
  private route = inject(ActivatedRoute);

  readonly c = signal<PublicCatalog | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly done = signal<any>(null);
  readonly showPw = signal(false);
  /** A plan the visitor clicked on the home page — only a hint for the owner, nothing to pay now. */
  private interestedIn: string | null = null;

  readonly tiles = [
    { n: 'Attendance', i: 'check-circle' }, { n: 'Fees', i: 'wallet' }, { n: 'Exams', i: 'book-open' },
    { n: 'Messages', i: 'bell' }, { n: 'Timetable', i: 'calendar' }, { n: 'Transport', i: 'bus' },
  ];

  f = { schoolName: '', schoolAddress: '', schoolPhone: '', firstName: '', lastName: '', email: '', password: '' };

  days(): number { return this.c()?.trialDays || 14; }

  ngOnInit(): void {
    this.interestedIn = this.route.snapshot.queryParamMap.get('plan');
    this.plans.catalog().subscribe(c => {
      this.c.set(c);
      if (this.interestedIn && !c.plans.some(p => p.key === this.interestedIn)) this.interestedIn = null;
    });
  }

  pwRules() {
    const p = this.f.password;
    return [
      { t: '8+ characters', ok: p.length >= 8 }, { t: 'Upper & lower case', ok: /[a-z]/.test(p) && /[A-Z]/.test(p) },
      { t: 'A number', ok: /\d/.test(p) }, { t: 'A symbol (@$!%*?&)', ok: /[@$!%*?&]/.test(p) && /^[A-Za-z\d@$!%*?&]+$/.test(p) },
    ];
  }

  ok(): boolean {
    return this.f.schoolName.trim().length >= 3 && this.f.firstName.trim().length >= 2 && this.f.lastName.trim().length >= 2
      && /\S+@\S+\.\S+/.test(this.f.email) && this.pwRules().every(r => r.ok);
  }

  submit(): void {
    if (!this.ok() || this.busy()) return;
    this.busy.set(true); this.error.set('');
    const body: any = {
      firstName: this.f.firstName.trim(), lastName: this.f.lastName.trim(), email: this.f.email.trim(), password: this.f.password,
      schoolName: this.f.schoolName.trim(),
    };
    if (this.interestedIn) body.planKey = this.interestedIn;
    for (const k of ['schoolAddress', 'schoolPhone'] as const) if (this.f[k].trim()) body[k] = this.f[k].trim();
    this.api.post<any>('/auth/register-school', body).subscribe({
      next: (r: any) => { this.busy.set(false); this.done.set(r?.data ?? r); window.scrollTo({ top: 0 }); },
      error: (e) => {
        this.busy.set(false);
        const m = e?.error?.message;
        this.error.set(Array.isArray(m) ? m.join('. ') : m || 'Something went wrong. Please try again.');
      },
    });
  }
}
