import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TuitionService } from '../../core/services/tuition.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PublicShellComponent } from '../public/public-shell.component';

type Who = 'student' | 'parent' | 'tutor';

/** Join the marketplace (student, parent or tutor) or sign in. */
@Component({
  selector: 'app-learn-auth',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, PublicShellComponent],
  template: `
    <app-public-shell [learnArea]="true">
      <div class="wrap">
        <div class="card box">
          <div class="tabs">
            <a [class.on]="mode() === 'join'" routerLink="/learn/join" [queryParamsHandling]="'preserve'">Join</a>
            <a [class.on]="mode() === 'login'" routerLink="/learn/login" [queryParamsHandling]="'preserve'">Sign in</a>
          </div>

          @if (mode() === 'login') {
            <h1>Welcome back</h1>
            <p class="sub">Sign in to your tuition account.</p>
            <form (ngSubmit)="login()">
              <label class="fld"><span>Email</span><input class="form-input" type="email" name="email" [(ngModel)]="f.email" autocomplete="email" required /></label>
              <label class="fld"><span>Password</span><input class="form-input" type="password" name="pw" [(ngModel)]="f.password" autocomplete="current-password" required /></label>
              @if (err()) { <div class="err"><app-icon name="alert" [size]="15" /> {{ err() }}</div> }
              <button class="btn btn-primary btn-block" [disabled]="busy() || !f.email || !f.password">{{ busy() ? 'Signing in…' : 'Sign in' }}</button>
            </form>
            <p class="alt">New here? <a routerLink="/learn/join" [queryParamsHandling]="'preserve'">Create an account</a></p>
            <p class="alt small">School staff or parents of a school? <a routerLink="/auth/login">Use the school sign-in</a></p>
          } @else {
            <h1>Join {{ who() === 'tutor' ? 'as a tutor' : 'and start learning' }}</h1>
            <div class="who">
              <button [class.on]="who() === 'student'" (click)="who.set('student')"><app-icon name="students" [size]="20" /><strong>Student</strong><small>I want to learn</small></button>
              <button [class.on]="who() === 'parent'" (click)="who.set('parent')"><app-icon name="parents" [size]="20" /><strong>Parent</strong><small>For my child</small></button>
              <button [class.on]="who() === 'tutor'" (click)="who.set('tutor')"><app-icon name="teacher" [size]="20" /><strong>Tutor</strong><small>I want to teach</small></button>
            </div>
            <form (ngSubmit)="join()">
              <div class="two">
                <label class="fld"><span>Your name *</span><input class="form-input" name="name" [(ngModel)]="f.name" maxlength="80" autocomplete="name" /></label>
                <label class="fld"><span>City</span><input class="form-input" name="city" [(ngModel)]="f.city" maxlength="60" /></label>
              </div>
              <label class="fld"><span>Email *</span><input class="form-input" type="email" name="email" [(ngModel)]="f.email" autocomplete="email" /></label>
              <label class="fld"><span>Password * <em>(8+ characters with a letter and a number)</em></span><input class="form-input" type="password" name="pw" [(ngModel)]="f.password" autocomplete="new-password" /></label>
              @if (who() === 'parent') {
                <div class="two">
                  <label class="fld"><span>Child's name</span><input class="form-input" name="child" [(ngModel)]="f.childName" maxlength="80" /></label>
                  <label class="fld"><span>Child's class / grade</span><input class="form-input" name="grade" [(ngModel)]="f.grade" maxlength="40" placeholder="e.g. Grade 8" /></label>
                </div>
              }
              @if (who() === 'student') { <label class="fld"><span>Class / grade</span><input class="form-input" name="grade" [(ngModel)]="f.grade" maxlength="40" placeholder="e.g. Grade 10, College" /></label> }
              @if (who() === 'tutor') {
                <label class="fld"><span>Subjects you teach * <em>(comma separated)</em></span><input class="form-input" name="subjects" [(ngModel)]="f.subjects" placeholder="Maths, Physics" /></label>
                <label class="fld"><span>One line about you</span><input class="form-input" name="headline" [(ngModel)]="f.headline" maxlength="120" placeholder="e.g. M.Sc. Maths, 8 years helping board students" /></label>
                <div class="two">
                  <label class="fld"><span>Levels <em>(comma separated)</em></span><input class="form-input" name="levels" [(ngModel)]="f.levels" placeholder="Grade 8–10, College" /></label>
                  <label class="fld"><span>Years teaching</span><input class="form-input" type="number" min="0" max="70" name="exp" [(ngModel)]="f.experienceYears" /></label>
                </div>
                <label class="fld"><span>How do you teach?</span>
                  <select class="form-select" name="mode" [(ngModel)]="f.mode"><option value="online">Online</option><option value="in_person">In person</option><option value="both">Both</option></select>
                </label>
                <p class="note"><app-icon name="shield" [size]="14" /> Our team checks new tutor profiles before your courses go live.</p>
              }
              @if (err()) { <div class="err"><app-icon name="alert" [size]="15" /> {{ err() }}</div> }
              <button class="btn btn-primary btn-block" [disabled]="busy() || !canJoin()">{{ busy() ? 'Creating account…' : 'Create account' }}</button>
            </form>
            <p class="alt">Already have an account? <a routerLink="/learn/login" [queryParamsHandling]="'preserve'">Sign in</a></p>
          }
        </div>
      </div>
    </app-public-shell>
  `,
  styles: [`
    .wrap { max-width: 560px; margin: 0 auto; padding: 26px 22px; }
    .box { padding: 26px; border-radius: 24px; }
    .tabs { display: flex; gap: 4px; padding: 4px; border-radius: 999px; background: var(--bg-muted); margin-bottom: 18px; }
    .tabs a { flex: 1; text-align: center; padding: 8px; border-radius: 999px; text-decoration: none; font-weight: 700; color: var(--text-secondary); }
    .tabs a.on { background: var(--bg-surface-solid); color: var(--text-primary); box-shadow: var(--shadow-sm); }
    h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: -.03em; } .sub { margin: 0 0 16px; color: var(--text-secondary); }
    .who { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 14px 0 16px; }
    .who button { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 14px 8px; border-radius: 16px; border: 1.5px solid var(--border-color); background: var(--bg-surface); cursor: pointer; color: inherit; }
    .who button.on { border-color: var(--brand); background: var(--brand-softer); } .who app-icon { color: var(--brand); } .who small { color: var(--text-muted); font-size: 11.5px; }
    .fld { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; } .fld span { font-size: 13px; font-weight: 650; color: var(--text-secondary); } .fld em { font-style: normal; font-weight: 400; color: var(--text-muted); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .note { display: flex; gap: 6px; align-items: center; color: var(--text-muted); font-size: 12.5px; margin: 0 0 12px; }
    .err { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, var(--danger-base) 10%, transparent); color: var(--danger-base); font-size: 13.5px; font-weight: 600; margin-bottom: 12px; }
    .btn-block { width: 100%; justify-content: center; padding: 11px; }
    .alt { text-align: center; margin: 14px 0 0; color: var(--text-secondary); font-size: 14px; } .alt a { color: var(--brand); font-weight: 700; } .small { font-size: 12.5px; color: var(--text-muted); margin-top: 6px; }
    @media (max-width: 520px) { .two { grid-template-columns: 1fr; } }
  `],
})
export class LearnAuthComponent implements OnInit {
  private t = inject(TuitionService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly mode = signal<'join' | 'login'>('join');
  readonly who = signal<Who>('student');
  readonly busy = signal(false);
  readonly err = signal('');
  f: any = { name: '', email: '', password: '', city: '', childName: '', grade: '', subjects: '', levels: '', headline: '', experienceYears: null, mode: 'online' };

  ngOnInit(): void {
    this.route.url.subscribe(u => { this.mode.set(u[u.length - 1]?.path === 'login' ? 'login' : 'join'); this.err.set(''); });
    const as = this.route.snapshot.queryParamMap.get('as');
    if (as === 'tutor' || as === 'parent' || as === 'student') this.who.set(as);
    if (this.t.signedIn()) this.go();
  }

  canJoin(): boolean {
    const ok = this.f.name.trim().length >= 2 && /\S+@\S+\.\S+/.test(this.f.email) && this.f.password.length >= 8;
    return ok && (this.who() !== 'tutor' || this.list(this.f.subjects).length > 0);
  }

  private list(s: string): string[] { return String(s || '').split(',').map(x => x.trim()).filter(Boolean); }

  join(): void {
    if (!this.canJoin()) return;
    const tutor = this.who() === 'tutor';
    const body: any = { role: tutor ? 'tutor' : 'learner', name: this.f.name.trim(), email: this.f.email.trim(), password: this.f.password };
    if (this.f.city.trim()) body.city = this.f.city.trim();
    if (tutor) {
      body.subjects = this.list(this.f.subjects); body.levels = this.list(this.f.levels); body.mode = this.f.mode;
      if (this.f.headline.trim()) body.headline = this.f.headline.trim();
      if (this.f.experienceYears !== null && this.f.experienceYears !== '') body.experienceYears = Number(this.f.experienceYears);
    } else {
      body.learnerType = this.who();
      if (this.f.grade.trim()) body.grade = this.f.grade.trim();
      if (this.who() === 'parent' && this.f.childName.trim()) body.childName = this.f.childName.trim();
    }
    this.run(this.t.register(body));
  }

  login(): void { this.run(this.t.login(this.f.email.trim(), this.f.password)); }

  private run(obs: any): void {
    this.busy.set(true); this.err.set('');
    obs.subscribe({
      next: () => { this.busy.set(false); this.go(); },
      error: (e: any) => { this.busy.set(false); const m = e?.error?.message; this.err.set(Array.isArray(m) ? m.join('. ') : m || 'Something went wrong. Please try again.'); },
    });
  }

  private go(): void {
    const next = this.route.snapshot.queryParamMap.get('next');
    this.router.navigateByUrl(next && next.startsWith('/learn') ? next : '/learn/me');
  }
}
