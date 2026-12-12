import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TuitionService } from '../../core/services/tuition.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PublicShellComponent } from '../public/public-shell.component';
import { MODE, StarsComponent, UNIT, cover, initials, money } from './learn-ui';

/** One course: what you learn, the tutor, real ratings, and one-click enrol. */
@Component({
  selector: 'app-learn-course',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, PublicShellComponent, StarsComponent],
  template: `
    <app-public-shell [learnArea]="true">
      <div class="wrap">
        @if (c(); as C) {
          <a routerLink="/learn" class="back"><app-icon name="chevron-left" [size]="16" /> All courses</a>
          <div class="layout">
            <article>
              <div class="cv" [style.background]="cover(C.subject)">
                <span class="pill">{{ MODE[C.mode] }}{{ C.city ? ' · ' + C.city : '' }}</span>
                <span class="subj">{{ C.subject }}{{ C.level ? ' · ' + C.level : '' }}</span>
                <h1>{{ C.title }}</h1>
                <div class="hr">
                  @if (C.ratingCount) { <span class="rt"><app-stars [value]="C.ratingAvg" /> <b>{{ C.ratingAvg }}</b> ({{ C.ratingCount }} review{{ C.ratingCount === 1 ? '' : 's' }})</span> } @else { <span class="rt">No reviews yet</span> }
                  <span>· {{ C.enrolledCount }} student{{ C.enrolledCount === 1 ? '' : 's' }}</span>
                </div>
              </div>
              @if (C.own) { <div class="own"><app-icon name="info" [size]="15" /> This is your course{{ C.status !== 'published' ? ' (draft — only you can see it)' : '' }}. <a routerLink="/learn/me">Edit in your tutor desk</a></div> }

              @if (C.outcomes?.length) {
                <section class="box"><h2>What you'll learn</h2><ul class="out">@for (o of C.outcomes; track o) { <li><app-icon name="check-circle" [size]="16" /> {{ o }}</li> }</ul></section>
              }
              @if (C.description) { <section class="box"><h2>About this course</h2><p class="desc">{{ C.description }}</p></section> }

              <section class="box">
                <h2>Your tutor</h2>
                <a class="tutor" [routerLink]="['/learn/tutor', C.tutor._id]">
                  <span class="av">{{ initials(C.tutor.name) }}</span>
                  <span class="tm"><strong>{{ C.tutor.name }}</strong><small>{{ C.tutor.headline }}</small>
                    <em>@if (C.tutor.ratingCount) { ★ {{ C.tutor.ratingAvg }} · } {{ C.tutor.experienceYears || 0 }} yrs teaching · {{ C.tutor.studentsCount || 0 }} students</em></span>
                  <app-icon name="chevron-right" [size]="18" />
                </a>
              </section>

              <section class="box" id="reviews">
                <h2>Ratings & reviews</h2>
                @if (C.ratingCount) {
                  <div class="rsum">
                    <div class="big"><strong>{{ C.ratingAvg }}</strong><app-stars [value]="C.ratingAvg" /><small>{{ C.ratingCount }} review{{ C.ratingCount === 1 ? '' : 's' }}</small></div>
                    <div class="bars">@for (r of [5,4,3,2,1]; track r) { <div class="bar"><span>{{ r }}★</span><i><b [style.width.%]="pct(C.breakdown[r])"></b></i><em>{{ C.breakdown[r] }}</em></div> }</div>
                  </div>
                }
                @if (canReview()) {
                  <div class="write">
                    <strong>{{ C.mine?.review ? 'Your review' : 'Rate this course' }}</strong>
                    <app-stars [pick]="true" [size]="26" [value]="myRating()" (valueChange)="myRating.set($event)" />
                    <textarea class="form-input" rows="3" maxlength="2000" [(ngModel)]="myComment" placeholder="What was good? What could be better? (helps other learners)"></textarea>
                    <button class="btn btn-primary btn-sm" (click)="saveReview()" [disabled]="!myRating() || busy()">{{ C.mine?.review ? 'Update review' : 'Post review' }}</button>
                  </div>
                } @else if (t.signedIn() && !t.isTutor() && !C.own) {
                  <p class="muted"><app-icon name="info" [size]="14" /> You can rate this course once the tutor accepts you.</p>
                }
                @for (r of C.reviews; track r._id) {
                  <div class="rv">
                    <div class="rh"><span class="av s">{{ initials(r.learnerName) }}</span><strong>{{ r.learnerName }}</strong><app-stars [value]="r.rating" /><small>{{ r.createdAt | date:'d MMM y' }}</small></div>
                    @if (r.comment) { <p>{{ r.comment }}</p> }
                    @if (r.tutorReply) { <div class="reply"><strong>Tutor replied:</strong> {{ r.tutorReply }}</div> }
                  </div>
                } @empty { <p class="muted">No reviews yet. Students who join can rate it.</p> }
              </section>
            </article>

            <aside class="buy">
              <div class="price">{{ money(C.price, C.currency) }}@if (C.price) { <small>/ {{ UNIT[C.priceUnit] }}</small> }</div>
              <ul class="facts">
                @if (C.schedule) { <li><app-icon name="clock" [size]="15" /> {{ C.schedule }}</li> }
                @if (C.startDate) { <li><app-icon name="calendar" [size]="15" /> Starts {{ C.startDate | date:'d MMM y' }}</li> }
                @if (C.durationWeeks) { <li><app-icon name="calendar-range" [size]="15" /> {{ C.durationWeeks }} weeks</li> }
                <li><app-icon name="users" [size]="15" /> {{ C.seatsLeft === null ? 'Open seats' : C.seatsLeft + ' seat' + (C.seatsLeft === 1 ? '' : 's') + ' left' }}</li>
                <li><app-icon name="globe" [size]="15" /> {{ MODE[C.mode] }}</li>
              </ul>
              @switch (state()) {
                @case ('own') { <a class="btn btn-secondary btn-block" routerLink="/learn/me">Manage course</a> }
                @case ('tutor') { <p class="muted center">Sign in as a student or parent to join.</p> }
                @case ('active') { <div class="state ok"><app-icon name="check-circle" [size]="18" /> You're enrolled</div><a class="btn btn-secondary btn-block" routerLink="/learn/me">My learning</a> }
                @case ('completed') { <div class="state ok"><app-icon name="check-circle" [size]="18" /> Completed</div> }
                @case ('requested') { <div class="state wait"><app-icon name="clock" [size]="18" /> Request sent — the tutor will reply soon</div><a class="btn btn-ghost btn-block" routerLink="/learn/me">See my requests</a> }
                @case ('full') { <div class="state off">This course is full.</div> }
                @default {
                  @if (asking()) {
                    @if (t.account()?.learnerType === 'parent') { <label class="fld">Child's name<input class="form-input" [(ngModel)]="childName" maxlength="80" /></label> }
                    <label class="fld">Message to the tutor (optional)<textarea class="form-input" rows="3" maxlength="1000" [(ngModel)]="message" placeholder="e.g. Preferred timing, current level…"></textarea></label>
                    <button class="btn btn-primary btn-block" (click)="enroll()" [disabled]="busy()"><app-icon name="send" [size]="16" /> Send request</button>
                    <button class="btn btn-ghost btn-block" (click)="asking.set(false)">Cancel</button>
                  } @else {
                    <button class="btn btn-primary btn-block btn-lg" (click)="startEnroll()"><app-icon name="user-plus" [size]="18" /> {{ t.signedIn() ? 'Join this course' : 'Sign up to join' }}</button>
                    <small class="muted center">The tutor confirms your seat. No payment here.</small>
                  }
                }
              }
            </aside>
          </div>
        } @else if (notFound()) {
          <div class="nf"><app-icon name="search" [size]="30" /><h2>Course not found</h2><p>It may have been removed.</p><a class="btn btn-primary" routerLink="/learn">Browse courses</a></div>
        } @else { <div class="nf"><div class="loader-sm"></div></div> }
      </div>
    </app-public-shell>
  `,
  styles: [`
    .wrap { max-width: 1160px; margin: 0 auto; padding: 18px 22px; }
    .back { display: inline-flex; align-items: center; gap: 4px; color: var(--text-muted); text-decoration: none; font-weight: 600; font-size: 13.5px; margin-bottom: 12px; }
    .layout { display: grid; grid-template-columns: 1fr 340px; gap: 22px; align-items: start; }
    .cv { border-radius: 24px; padding: 26px; color: #fff; display: flex; flex-direction: column; gap: 8px; min-height: 210px; justify-content: flex-end; position: relative; }
    .pill { position: absolute; top: 18px; left: 20px; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; background: rgb(255 255 255 / .22); backdrop-filter: blur(6px); }
    .subj { font-weight: 700; opacity: .92; } .cv h1 { margin: 0; font-size: clamp(24px, 3.4vw, 34px); letter-spacing: -.03em; line-height: 1.15; text-shadow: 0 1px 14px rgb(0 0 0 / .18); }
    .hr { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 14px; } .rt { display: inline-flex; gap: 6px; align-items: center; }
    .own { margin-top: 12px; display: flex; gap: 8px; align-items: center; padding: 10px 14px; border-radius: 14px; background: var(--brand-softer); color: var(--text-secondary); font-size: 13.5px; } .own a { color: var(--brand); font-weight: 700; }
    .box { margin-top: 18px; padding: 20px; border-radius: 20px; background: var(--bg-surface); border: 1px solid var(--border-color); }
    .box h2 { font-size: 17px; margin: 0 0 12px; }
    .out { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; } .out li { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; } .out app-icon { color: var(--brand); flex-shrink: 0; margin-top: 1px; }
    .desc { white-space: pre-line; line-height: 1.65; color: var(--text-secondary); margin: 0; }
    .tutor { display: flex; align-items: center; gap: 14px; text-decoration: none; color: inherit; padding: 6px; border-radius: 14px; } .tutor:hover { background: var(--bg-muted); }
    .av { width: 54px; height: 54px; border-radius: 18px; display: grid; place-items: center; font-weight: 800; font-size: 18px; color: var(--on-brand); background: linear-gradient(135deg, var(--brand), var(--brand-2)); flex-shrink: 0; }
    .av.s { width: 30px; height: 30px; border-radius: 10px; font-size: 11px; }
    .tm { flex: 1; display: flex; flex-direction: column; } .tm small { color: var(--text-secondary); } .tm em { font-style: normal; color: var(--text-muted); font-size: 12.5px; }
    .rsum { display: flex; gap: 24px; align-items: center; margin-bottom: 14px; flex-wrap: wrap; }
    .big { display: flex; flex-direction: column; align-items: center; gap: 2px; } .big strong { font-size: 40px; font-family: var(--font-heading); line-height: 1; } .big small { color: var(--text-muted); font-size: 12px; }
    .bars { flex: 1; min-width: 200px; display: flex; flex-direction: column; gap: 4px; }
    .bar { display: grid; grid-template-columns: 28px 1fr 24px; gap: 8px; align-items: center; font-size: 12px; color: var(--text-muted); }
    .bar i { height: 7px; border-radius: 7px; background: var(--bg-muted); overflow: hidden; } .bar b { display: block; height: 100%; background: #f5b301; border-radius: 7px; }
    .write { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; padding: 14px; border-radius: 16px; background: var(--brand-softer); margin-bottom: 14px; } .write textarea { width: 100%; }
    .rv { padding: 12px 0; border-top: 1px solid var(--border-light); }
    .rh { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } .rh small { color: var(--text-muted); margin-left: auto; font-size: 12px; }
    .rv p { margin: 8px 0 0; color: var(--text-secondary); line-height: 1.55; white-space: pre-line; }
    .reply { margin-top: 8px; padding: 8px 12px; border-left: 3px solid var(--brand); background: var(--bg-muted); border-radius: 0 10px 10px 0; font-size: 13px; color: var(--text-secondary); }
    .muted { color: var(--text-muted); font-size: 13px; display: flex; gap: 6px; align-items: center; } .center { justify-content: center; text-align: center; display: block; margin-top: 8px; }
    .buy { position: sticky; top: 84px; padding: 22px; border-radius: 22px; background: var(--bg-surface-solid); border: 1px solid var(--border-color); box-shadow: var(--shadow-lg); }
    .price { font-size: 32px; font-weight: 850; font-family: var(--font-heading); letter-spacing: -.02em; } .price small { font-size: 14px; color: var(--text-muted); font-weight: 500; }
    .facts { list-style: none; padding: 0; margin: 12px 0 16px; display: flex; flex-direction: column; gap: 8px; font-size: 14px; color: var(--text-secondary); }
    .facts li { display: flex; gap: 8px; align-items: center; } .facts app-icon { color: var(--brand); }
    .btn-block { width: 100%; justify-content: center; margin-top: 6px; } .btn-lg { padding: 12px; font-size: 15px; }
    .fld { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 650; color: var(--text-secondary); margin-bottom: 8px; }
    .state { display: flex; gap: 8px; align-items: center; padding: 12px; border-radius: 14px; font-weight: 700; font-size: 14px; }
    .state.ok { background: color-mix(in srgb, var(--success-base) 12%, transparent); color: var(--success-base); }
    .state.wait { background: color-mix(in srgb, var(--warning-base) 14%, transparent); color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); }
    .state.off { background: var(--bg-muted); color: var(--text-muted); }
    .nf { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 80px 0; color: var(--text-muted); } .nf h2 { color: var(--text-primary); margin: 0; }
    @media (max-width: 900px) { .layout { grid-template-columns: 1fr; } .buy { position: static; order: -1; } .out { grid-template-columns: 1fr; } }
  `],
})
export class LearnCourseComponent implements OnInit {
  readonly t = inject(TuitionService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly MODE = MODE; readonly UNIT = UNIT; readonly cover = cover; readonly initials = initials; readonly money = money;

  readonly c = signal<any>(null);
  readonly notFound = signal(false);
  readonly busy = signal(false);
  readonly asking = signal(false);
  readonly myRating = signal(0);
  myComment = '';
  message = '';
  childName = '';

  readonly state = computed(() => {
    const c = this.c(); if (!c) return '';
    if (c.own) return 'own';
    if (this.t.isTutor()) return 'tutor';
    const e = c.mine?.enrollment;
    if (e && ['active', 'completed', 'requested'].includes(e.status)) return e.status;
    if (c.seatsLeft === 0) return 'full';
    return 'open';
  });
  readonly canReview = computed(() => ['active', 'completed'].includes(this.c()?.mine?.enrollment?.status));

  ngOnInit(): void { this.route.paramMap.subscribe(() => this.load()); }

  load(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.t.get<any>(`/tuition/public/courses/${id}`).subscribe({
      next: c => {
        this.c.set(c);
        this.myRating.set(c.mine?.review?.rating || 0); this.myComment = c.mine?.review?.comment || '';
        this.childName = this.t.account()?.childName || '';
        if (this.route.snapshot.queryParamMap.get('enroll') === '1' && this.state() === 'open' && this.t.signedIn()) this.asking.set(true);
      },
      error: () => this.notFound.set(true),
    });
  }

  startEnroll(): void {
    if (!this.t.signedIn()) {
      this.router.navigate(['/learn/join'], { queryParams: { next: `/learn/course/${this.c()._id}?enroll=1` } });
      return;
    }
    this.asking.set(true);
  }

  enroll(): void {
    this.busy.set(true);
    this.t.post(`/tuition/courses/${this.c()._id}/enroll`, { message: this.message.trim() || undefined, childName: this.childName.trim() || undefined }).subscribe({
      next: () => { this.busy.set(false); this.asking.set(false); this.toast.success('Request sent', 'The tutor will confirm your seat.'); this.load(); },
      error: e => { this.busy.set(false); this.toast.error('Could not join', this.msg(e)); this.load(); },
    });
  }

  saveReview(): void {
    this.busy.set(true);
    this.t.post(`/tuition/courses/${this.c()._id}/review`, { rating: this.myRating(), comment: this.myComment.trim() }).subscribe({
      next: () => { this.busy.set(false); this.toast.success('Thanks for your review!'); this.load(); },
      error: e => { this.busy.set(false); this.toast.error('Could not save', this.msg(e)); },
    });
  }

  pct(n: number): number { const c = this.c()?.ratingCount || 0; return c ? Math.round((n / c) * 100) : 0; }
  private msg(e: any): string { const m = e?.error?.message; return Array.isArray(m) ? m.join(', ') : m || 'Please try again'; }
}
