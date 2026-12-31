import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TuitionService } from '../../core/services/tuition.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PublicShellComponent } from '../public/public-shell.component';
import { MODE, StarsComponent, UNIT, cover, initials, money } from './learn-ui';

import { ConfirmService } from '../../core/services/confirm.service';
type Tab = 'courses' | 'requests' | 'reviews' | 'profile' | 'learning';

const EMPTY_COURSE = { title: '', subject: '', level: '', description: '', outcomes: '', tags: '', mode: 'online', city: '', price: 0, priceUnit: 'month', schedule: '', startDate: '', durationWeeks: null as number | null, seats: 0, status: 'published' };

/** Tutor desk (courses, requests, reviews) or a learner's courses. */
@Component({
  selector: 'app-learn-me',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, PublicShellComponent, StarsComponent],
  template: `
    <app-public-shell [learnArea]="true">
      <div class="wrap">
        @if (me(); as M) {
          <header class="hd">
            <span class="av">{{ initials(M.name) }}</span>
            <div class="hi"><h1>{{ tutor() ? 'Tutor desk' : 'My learning' }}</h1><p>Hi {{ M.name.split(' ')[0] }} · {{ M.email }}</p></div>
            <button class="btn btn-ghost btn-sm" (click)="t.logout()"><app-icon name="logout" [size]="15" /> Sign out</button>
          </header>

          @if (tutor() && M.status === 'pending') { <div class="banner wait"><app-icon name="clock" [size]="18" /><div><strong>Your profile is being checked.</strong> You can prepare courses as drafts now; you can publish them once approved.</div></div> }
          @if (tutor() && M.status === 'rejected') { <div class="banner bad"><app-icon name="alert" [size]="18" /><div><strong>Your tutor profile was not approved.</strong> {{ M.rejectionReason }}</div></div> }

          <div class="stats">
            @if (tutor()) {
              <div><strong>{{ M.stats?.courses || 0 }}</strong><small>courses</small></div>
              <div [class.hot]="M.stats?.requests"><strong>{{ M.stats?.requests || 0 }}</strong><small>new requests</small></div>
              <div><strong>{{ M.stats?.students || 0 }}</strong><small>students</small></div>
              <div><strong>{{ M.ratingCount ? M.ratingAvg : '—' }}</strong><small>{{ M.ratingCount || 0 }} reviews</small></div>
            } @else {
              <div><strong>{{ M.stats?.active || 0 }}</strong><small>courses joined</small></div>
              <div><strong>{{ M.stats?.requested || 0 }}</strong><small>waiting for tutor</small></div>
            }
          </div>

          <nav class="tabs">
            @if (tutor()) {
              <button [class.on]="tab() === 'courses'" (click)="go('courses')"><app-icon name="book-open" [size]="15" /> My courses</button>
              <button [class.on]="tab() === 'requests'" (click)="go('requests')"><app-icon name="users" [size]="15" /> Students @if (M.stats?.requests) { <em>{{ M.stats.requests }}</em> }</button>
              <button [class.on]="tab() === 'reviews'" (click)="go('reviews')"><app-icon name="star" [size]="15" /> Reviews</button>
            } @else {
              <button [class.on]="tab() === 'learning'" (click)="go('learning')"><app-icon name="book-open" [size]="15" /> My courses</button>
            }
            <button [class.on]="tab() === 'profile'" (click)="go('profile')"><app-icon name="user" [size]="15" /> Profile</button>
          </nav>

          @switch (tab()) {
            <!-- ── tutor: courses ── -->
            @case ('courses') {
              <div class="bar"><button class="btn btn-primary" (click)="edit(null)"><app-icon name="plus" [size]="16" /> New course</button></div>
              <div class="list">
                @for (k of courses(); track k._id) {
                  <div class="row">
                    <span class="sw" [style.background]="cover(k.subject)">{{ k.subject[0] }}</span>
                    <div class="rm">
                      <strong>{{ k.title }}</strong>
                      <small>{{ k.subject }}{{ k.level ? ' · ' + k.level : '' }} · {{ money(k.price, k.currency) }}{{ k.price ? '/' + UNIT[k.priceUnit] : '' }} · {{ k.enrolledCount }}{{ k.seats ? '/' + k.seats : '' }} students</small>
                    </div>
                    @if (k.hiddenByAdmin) { <span class="st off">Hidden by admin</span> }
                    @else if (k.status === 'published') { <span class="st on">Live</span> } @else { <span class="st">Draft</span> }
                    @if (k.requests) { <button class="st hot" (click)="go('requests')">{{ k.requests }} request{{ k.requests === 1 ? '' : 's' }}</button> }
                    @if (k.ratingCount) { <span class="rt"><app-stars [value]="k.ratingAvg" /> {{ k.ratingAvg }}</span> }
                    <div class="acts">
                      <a class="ib" [routerLink]="['/learn/course', k._id]" title="View"><app-icon name="eye" [size]="16" /></a>
                      <button class="ib" (click)="edit(k)" title="Edit"><app-icon name="edit" [size]="16" /></button>
                      <button class="ib" (click)="remove(k)" title="Delete"><app-icon name="trash" [size]="16" /></button>
                    </div>
                  </div>
                } @empty { <div class="empty"><app-icon name="book-open" [size]="28" /><strong>No courses yet</strong><span>Create your first course. It takes a minute.</span><button class="btn btn-primary btn-sm" (click)="edit(null)">New course</button></div> }
              </div>
            }
            <!-- ── tutor: requests & students ── -->
            @case ('requests') {
              <div class="chips flt">
                @for (s of [{k:'requested',l:'New requests'},{k:'active',l:'Current students'},{k:'completed',l:'Completed'},{k:'',l:'All'}]; track s.k) {
                  <button class="chip" [class.active]="enrFilter() === s.k" (click)="enrFilter.set(s.k); loadEnrollments()">{{ s.l }}</button>
                }
              </div>
              <div class="list">
                @for (e of enrollments(); track e._id) {
                  <div class="row">
                    <span class="av s">{{ initials(e.learner?.name) }}</span>
                    <div class="rm">
                      <strong>{{ e.learner?.name }}{{ e.childName ? ' (for ' + e.childName + ')' : '' }}</strong>
                      <small>{{ e.course?.title }} · {{ e.learner?.email }}{{ e.learner?.phone ? ' · ' + e.learner.phone : '' }}{{ e.learner?.grade ? ' · ' + e.learner.grade : '' }}</small>
                      @if (e.message) { <p class="msg">“{{ e.message }}”</p> }
                    </div>
                    <span class="st" [class.hot]="e.status === 'requested'" [class.on]="e.status === 'active'">{{ statusWord(e.status) }}</span>
                    <div class="acts">
                      @if (e.status === 'requested') {
                        <button class="btn btn-primary btn-sm" (click)="decide(e, 'accept')"><app-icon name="check" [size]="14" /> Accept</button>
                        <button class="btn btn-ghost btn-sm" (click)="decide(e, 'decline')">Decline</button>
                      }
                      @if (e.status === 'active') {
                        <button class="btn btn-secondary btn-sm" (click)="decide(e, 'complete')">Mark completed</button>
                        <button class="btn btn-ghost btn-sm" (click)="decide(e, 'remove')">Remove</button>
                      }
                    </div>
                  </div>
                } @empty { <div class="empty"><app-icon name="users" [size]="28" /><strong>Nothing here</strong><span>{{ enrFilter() === 'requested' ? 'New join requests will appear here.' : 'No students in this list.' }}</span></div> }
              </div>
            }
            <!-- ── tutor: reviews ── -->
            @case ('reviews') {
              <div class="list">
                @for (r of reviews(); track r._id) {
                  <div class="rv">
                    <div class="rh"><strong>{{ r.learnerName }}</strong><app-stars [value]="r.rating" /><small>{{ r.course?.title }} · {{ r.createdAt | date:'d MMM y' }}</small>@if (r.hidden) { <span class="st off">Hidden by admin</span> }</div>
                    @if (r.comment) { <p>{{ r.comment }}</p> }
                    <div class="reply-box">
                      <input class="form-input" [(ngModel)]="replies[r._id]" maxlength="1000" placeholder="Write a short public reply…" />
                      <button class="btn btn-secondary btn-sm" (click)="reply(r)" [disabled]="!replies[r._id]?.trim()">{{ r.tutorReply ? 'Update reply' : 'Reply' }}</button>
                    </div>
                  </div>
                } @empty { <div class="empty"><app-icon name="star" [size]="28" /><strong>No reviews yet</strong><span>Students can rate a course after you accept them.</span></div> }
              </div>
            }
            <!-- ── learner: my courses ── -->
            @case ('learning') {
              <div class="list">
                @for (e of myEnrollments(); track e._id) {
                  <div class="row">
                    <span class="sw" [style.background]="cover(e.course?.subject)">{{ (e.course?.subject || '?')[0] }}</span>
                    <div class="rm">
                      <a [routerLink]="['/learn/course', e.course?._id]"><strong>{{ e.course?.title }}</strong></a>
                      <small>with {{ e.course?.tutor?.name }} · {{ money(e.course?.price, e.course?.currency) }}{{ e.course?.price ? '/' + UNIT[e.course.priceUnit] : '' }}{{ e.course?.schedule ? ' · ' + e.course.schedule : '' }}{{ e.childName ? ' · for ' + e.childName : '' }}</small>
                    </div>
                    <span class="st" [class.on]="e.status === 'active'" [class.hot]="e.status === 'requested'" [class.off]="e.status === 'declined'">{{ statusWord(e.status) }}</span>
                    <div class="acts">
                      @if (e.canReview) { <a class="btn btn-secondary btn-sm" [routerLink]="['/learn/course', e.course?._id]" fragment="reviews"><app-icon name="star" [size]="14" /> {{ e.reviewed ? 'Edit rating' : 'Rate' }}</a> }
                      @if (e.status === 'requested' || e.status === 'active') { <button class="btn btn-ghost btn-sm" (click)="cancel(e)">{{ e.status === 'requested' ? 'Withdraw' : 'Leave' }}</button> }
                    </div>
                  </div>
                } @empty { <div class="empty"><app-icon name="search" [size]="28" /><strong>No courses yet</strong><span>Find a course and send a join request.</span><a class="btn btn-primary btn-sm" routerLink="/learn">Browse courses</a></div> }
              </div>
            }
            <!-- ── profile ── -->
            @case ('profile') {
              <div class="card prof">
                <div class="two">
                  <label class="fld"><span>Name</span><input class="form-input" [(ngModel)]="p.name" maxlength="80" /></label>
                  <label class="fld"><span>Phone</span><input class="form-input" [(ngModel)]="p.phone" maxlength="30" /></label>
                </div>
                <label class="fld"><span>City</span><input class="form-input" [(ngModel)]="p.city" maxlength="60" /></label>
                @if (tutor()) {
                  <label class="fld"><span>One line about you</span><input class="form-input" [(ngModel)]="p.headline" maxlength="120" /></label>
                  <label class="fld"><span>About you</span><textarea class="form-input" rows="5" [(ngModel)]="p.bio" maxlength="3000" placeholder="Your background, how you teach, results your students got…"></textarea></label>
                  <div class="two">
                    <label class="fld"><span>Subjects (comma separated)</span><input class="form-input" [(ngModel)]="p.subjects" /></label>
                    <label class="fld"><span>Levels (comma separated)</span><input class="form-input" [(ngModel)]="p.levels" /></label>
                  </div>
                  <div class="three">
                    <label class="fld"><span>Languages</span><input class="form-input" [(ngModel)]="p.languages" placeholder="English, Hindi" /></label>
                    <label class="fld"><span>Years teaching</span><input class="form-input" type="number" min="0" max="70" [(ngModel)]="p.experienceYears" /></label>
                    <label class="fld"><span>Teaching mode</span><select class="form-select" [(ngModel)]="p.mode"><option value="online">Online</option><option value="in_person">In person</option><option value="both">Both</option></select></label>
                  </div>
                } @else {
                  <div class="three">
                    <label class="fld"><span>I am a</span><select class="form-select" [(ngModel)]="p.learnerType"><option value="student">Student</option><option value="parent">Parent</option></select></label>
                    @if (p.learnerType === 'parent') { <label class="fld"><span>Child's name</span><input class="form-input" [(ngModel)]="p.childName" maxlength="80" /></label> }
                    <label class="fld"><span>Class / grade</span><input class="form-input" [(ngModel)]="p.grade" maxlength="40" /></label>
                  </div>
                }
                <button class="btn btn-primary" (click)="saveProfile()" [disabled]="busy()">Save profile</button>
                @if (tutor() && M.status === 'approved') { <a class="btn btn-ghost" [routerLink]="['/learn/tutor', M._id]">See my public page</a> }
              </div>
            }
          }
        } @else { <div class="empty"><div class="loader-sm"></div></div> }
      </div>

      <!-- course editor -->
      @if (editing()) {
        <div class="modal-backdrop" (click)="editing.set(null)">
          <div class="modal-content ce" (click)="$event.stopPropagation()" role="dialog" aria-label="Course">
            <header><h2>{{ editing()._id ? 'Edit course' : 'New course' }}</h2><button class="close-btn" (click)="editing.set(null)" aria-label="Close"><app-icon name="x" [size]="18" /></button></header>
            <div class="ce-body">
              <label class="fld"><span>Course title *</span><input class="form-input" [(ngModel)]="cf.title" maxlength="120" placeholder="e.g. Grade 10 Maths — board exam ready" /></label>
              <div class="two">
                <label class="fld"><span>Subject *</span><input class="form-input" [(ngModel)]="cf.subject" maxlength="60" list="subj" /><datalist id="subj">@for (s of me()?.subjects || []; track s) { <option [value]="s"></option> }</datalist></label>
                <label class="fld"><span>Level</span><input class="form-input" [(ngModel)]="cf.level" maxlength="60" placeholder="Grade 10, Beginner…" /></label>
              </div>
              <label class="fld"><span>Description</span><textarea class="form-input" rows="4" [(ngModel)]="cf.description" maxlength="5000"></textarea></label>
              <label class="fld"><span>What students will learn <em>(one per line)</em></span><textarea class="form-input" rows="3" [(ngModel)]="cf.outcomes"></textarea></label>
              <div class="three">
                <label class="fld"><span>Price</span><input class="form-input" type="number" min="0" [(ngModel)]="cf.price" /></label>
                <label class="fld"><span>Per</span><select class="form-select" [(ngModel)]="cf.priceUnit"><option value="month">month</option><option value="course">course</option><option value="hour">hour</option><option value="session">session</option></select></label>
                <label class="fld"><span>Seats <em>(0 = no limit)</em></span><input class="form-input" type="number" min="0" [(ngModel)]="cf.seats" /></label>
              </div>
              <div class="three">
                <label class="fld"><span>Mode</span><select class="form-select" [(ngModel)]="cf.mode"><option value="online">Online</option><option value="in_person">In person</option><option value="both">Both</option></select></label>
                <label class="fld"><span>Starts</span><input class="form-input" type="date" [(ngModel)]="cf.startDate" /></label>
                <label class="fld"><span>Weeks</span><input class="form-input" type="number" min="0" [(ngModel)]="cf.durationWeeks" /></label>
              </div>
              <div class="two">
                <label class="fld"><span>Schedule</span><input class="form-input" [(ngModel)]="cf.schedule" maxlength="200" placeholder="Mon & Thu, 6–7 pm" /></label>
                @if (cf.mode !== 'online') { <label class="fld"><span>City / area</span><input class="form-input" [(ngModel)]="cf.city" maxlength="60" /></label> }
              </div>
              <label class="fld"><span>Tags <em>(comma separated, help people find it)</em></span><input class="form-input" [(ngModel)]="cf.tags" placeholder="CBSE, algebra, exam prep" /></label>
              <div class="pub">
                <label><input type="radio" name="st" value="published" [(ngModel)]="cf.status" [disabled]="me()?.status !== 'approved'" /> Publish now</label>
                <label><input type="radio" name="st" value="draft" [(ngModel)]="cf.status" /> Save as draft</label>
                @if (me()?.status !== 'approved') { <small>You can publish after your profile is approved.</small> }
              </div>
            </div>
            <footer><button class="btn btn-ghost" (click)="editing.set(null)">Cancel</button><button class="btn btn-primary" (click)="saveCourse()" [disabled]="busy() || cf.title.trim().length < 4 || cf.subject.trim().length < 2">{{ busy() ? 'Saving…' : 'Save course' }}</button></footer>
          </div>
        </div>
      }
    </app-public-shell>
  `,
  styles: [`
    .wrap { max-width: 1000px; margin: 0 auto; padding: 20px 22px; }
    .hd { display: flex; align-items: center; gap: 14px; }
    .av { width: 54px; height: 54px; border-radius: 18px; display: grid; place-items: center; font-weight: 850; font-size: 18px; color: var(--on-brand); background: linear-gradient(135deg, var(--brand), var(--brand-2)); flex-shrink: 0; }
    .av.s { width: 36px; height: 36px; border-radius: 12px; font-size: 12px; }
    .hi { flex: 1; } .hi h1 { margin: 0; font-size: 26px; letter-spacing: -.03em; } .hi p { margin: 0; color: var(--text-muted); font-size: 13.5px; }
    .banner { display: flex; gap: 10px; align-items: flex-start; margin-top: 16px; padding: 14px 16px; border-radius: 16px; font-size: 14px; }
    .banner.wait { background: color-mix(in srgb, var(--warning-base) 12%, transparent); } .banner.wait app-icon { color: var(--warning-base); }
    .banner.bad { background: color-mix(in srgb, var(--danger-base) 10%, transparent); } .banner.bad app-icon { color: var(--danger-base); }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-top: 16px; }
    .stats div { padding: 14px 16px; border-radius: 18px; background: var(--bg-surface); border: 1px solid var(--border-color); }
    .stats div.hot { border-color: var(--brand); background: var(--brand-softer); }
    .stats strong { display: block; font-size: 24px; font-family: var(--font-heading); } .stats small { color: var(--text-muted); }
    .tabs { display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: var(--bg-muted); margin: 18px 0 12px; overflow-x: auto; }
    .tabs button { display: inline-flex; gap: 6px; align-items: center; padding: 8px 14px; border: 0; border-radius: 10px; background: none; font-weight: 700; color: var(--text-secondary); cursor: pointer; white-space: nowrap; }
    .tabs button.on { background: var(--bg-surface-solid); color: var(--brand); box-shadow: var(--shadow-sm); }
    .tabs em { font-style: normal; font-size: 11px; padding: 1px 6px; border-radius: 9px; background: var(--danger-base); color: #fff; }
    .bar { display: flex; justify-content: flex-end; margin-bottom: 10px; } .flt { margin-bottom: 10px; display: flex; gap: 6px; flex-wrap: wrap; }
    .list { display: flex; flex-direction: column; gap: 8px; }
    .row { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; background: var(--bg-surface); border: 1px solid var(--border-color); flex-wrap: wrap; }
    .sw { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; color: #fff; font-weight: 800; flex-shrink: 0; }
    .rm { flex: 1; min-width: 200px; } .rm strong { display: block; } .rm a { color: inherit; text-decoration: none; } .rm a:hover strong { color: var(--brand); }
    .rm small { color: var(--text-muted); font-size: 12.5px; } .msg { margin: 4px 0 0; font-size: 13px; color: var(--text-secondary); font-style: italic; }
    .st { font-size: 11.5px; font-weight: 750; padding: 3px 9px; border-radius: 999px; background: var(--bg-muted); color: var(--text-secondary); border: 0; white-space: nowrap; }
    .st.on { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .st.hot { background: var(--brand); color: var(--on-brand); cursor: pointer; }
    .st.off { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); }
    .rt { display: inline-flex; gap: 4px; align-items: center; font-size: 13px; font-weight: 700; }
    .acts { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
    .ib { width: 34px; height: 34px; border-radius: 10px; border: 0; background: none; color: var(--text-muted); cursor: pointer; display: grid; place-items: center; }
    .ib:hover { background: var(--bg-muted); color: var(--brand); }
    .rv { padding: 14px 16px; border-radius: 16px; background: var(--bg-surface); border: 1px solid var(--border-color); }
    .rh { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; } .rh small { color: var(--text-muted); }
    .rv p { margin: 6px 0 0; color: var(--text-secondary); }
    .reply-box { display: flex; gap: 8px; margin-top: 10px; } .reply-box input { flex: 1; }
    .empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 40px 16px; color: var(--text-muted); text-align: center; border-radius: 18px; border: 1px dashed var(--border-color); }
    .empty strong { color: var(--text-primary); }
    .prof { padding: 20px; border-radius: 20px; display: flex; flex-direction: column; } .prof .btn { align-self: flex-start; margin-top: 6px; }
    .fld { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; } .fld span { font-size: 13px; font-weight: 650; color: var(--text-secondary); } .fld em { font-style: normal; font-weight: 400; color: var(--text-muted); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .ce { max-width: 680px !important; width: 100%; padding: 0 !important; display: flex; flex-direction: column; max-height: 92vh !important; overflow: hidden !important; }
    .ce header, .ce footer { display: flex; align-items: center; gap: 8px; padding: 14px 20px; } .ce header { justify-content: space-between; border-bottom: 1px solid var(--border-light); } .ce h2 { margin: 0; font-size: 18px; }
    .ce footer { justify-content: flex-end; border-top: 1px solid var(--border-light); }
    .ce-body { padding: 16px 20px; overflow-y: auto; }
    .pub { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; font-size: 14px; font-weight: 600; } .pub small { color: var(--text-muted); font-weight: 400; } .pub input { accent-color: var(--brand); }
    @media (max-width: 600px) { .two, .three { grid-template-columns: 1fr; } }
  `],
})
export class LearnMeComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  readonly t = inject(TuitionService);
  private toast = inject(ToastService);
  private router = inject(Router);
  readonly MODE = MODE; readonly UNIT = UNIT; readonly cover = cover; readonly initials = initials; readonly money = money;

  readonly me = signal<any>(null);
  readonly tutor = computed(() => this.me()?.role === 'tutor');
  readonly tab = signal<Tab>('courses');
  readonly courses = signal<any[]>([]);
  readonly enrollments = signal<any[]>([]);
  readonly enrFilter = signal('requested');
  readonly reviews = signal<any[]>([]);
  readonly myEnrollments = signal<any[]>([]);
  readonly editing = signal<any>(null);
  readonly busy = signal(false);
  replies: Record<string, string> = {};
  cf: any = { ...EMPTY_COURSE };
  p: any = {};

  ngOnInit(): void {
    if (!this.t.signedIn()) { this.router.navigate(['/learn/login'], { queryParams: { next: '/learn/me' } }); return; }
    this.refresh(true);
  }

  refresh(first = false): void {
    this.t.refresh().subscribe({
      next: m => {
        this.me.set(m);
        if (first) {
          this.tab.set(m.role === 'tutor' ? (m.stats?.requests ? 'requests' : 'courses') : 'learning');
          this.go(this.tab());
        }
        const list = (a?: string[]) => (a || []).join(', ');
        this.p = { name: m.name, phone: m.phone || '', city: m.city || '', headline: m.headline || '', bio: m.bio || '', subjects: list(m.subjects), levels: list(m.levels), languages: list(m.languages), experienceYears: m.experienceYears ?? 0, mode: m.mode || 'online', learnerType: m.learnerType || 'student', childName: m.childName || '', grade: m.grade || '' };
      },
      error: () => this.router.navigate(['/learn/login'], { queryParams: { next: '/learn/me' } }),
    });
  }

  go(t: Tab): void {
    this.tab.set(t);
    if (t === 'courses') this.t.list<any>('/tuition/tutor/courses').subscribe(r => this.courses.set(r));
    if (t === 'requests') this.loadEnrollments();
    if (t === 'reviews') this.t.list<any>('/tuition/tutor/reviews').subscribe(r => { this.reviews.set(r); for (const x of r) this.replies[x._id] = x.tutorReply || ''; });
    if (t === 'learning') this.t.list<any>('/tuition/learner/enrollments').subscribe(r => this.myEnrollments.set(r));
  }

  loadEnrollments(): void {
    this.t.list<any>('/tuition/tutor/enrollments', this.enrFilter() ? { status: this.enrFilter() } : {}).subscribe(r => this.enrollments.set(r));
  }

  edit(k: any): void {
    const list = (a?: string[], sep = ', ') => (a || []).join(sep);
    this.cf = k
      ? { ...EMPTY_COURSE, ...k, outcomes: list(k.outcomes, '\n'), tags: list(k.tags), startDate: k.startDate ? String(k.startDate).slice(0, 10) : '' }
      : { ...EMPTY_COURSE, subject: this.me()?.subjects?.[0] || '', status: this.me()?.status === 'approved' ? 'published' : 'draft' };
    this.editing.set(k || {});
  }

  saveCourse(): void {
    const c = this.cf;
    const body: any = {
      title: c.title.trim(), subject: c.subject.trim(), level: c.level?.trim() || '', description: c.description?.trim() || '',
      outcomes: String(c.outcomes || '').split('\n').map((x: string) => x.trim()).filter(Boolean),
      tags: String(c.tags || '').split(',').map((x: string) => x.trim()).filter(Boolean),
      mode: c.mode, city: c.city?.trim() || '', price: Number(c.price) || 0, priceUnit: c.priceUnit, schedule: c.schedule?.trim() || '',
      seats: Number(c.seats) || 0, status: c.status,
    };
    if (c.startDate) body.startDate = new Date(c.startDate + 'T00:00:00').toISOString();
    if (c.durationWeeks) body.durationWeeks = Number(c.durationWeeks);
    const id = this.editing()?._id;
    this.busy.set(true);
    (id ? this.t.patch(`/tuition/tutor/courses/${id}`, body) : this.t.post('/tuition/tutor/courses', body)).subscribe({
      next: () => { this.busy.set(false); this.editing.set(null); this.toast.success(body.status === 'published' ? 'Course is live' : 'Saved as draft'); this.go('courses'); this.refresh(); },
      error: e => { this.busy.set(false); this.toast.error('Could not save', this.msg(e)); },
    });
  }

  async remove(k: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Delete “${k.title}”?`, danger: true, confirm: 'Delete' }))) return;
    this.t.del<any>(`/tuition/tutor/courses/${k._id}`).subscribe({
      next: r => { this.toast.success(r?.unpublished ? 'Unpublished' : 'Deleted', r?.message); this.go('courses'); this.refresh(); },
      error: e => this.toast.error('Could not delete', this.msg(e)),
    });
  }

  async decide(e: any, action: string): Promise<void> {
    if ((action === 'decline' || action === 'remove') && !(await this.confirmBox.ask({ title: action === 'decline' ? 'Decline this request?' : 'Remove this student from the course?', danger: true }))) return;
    this.t.post(`/tuition/tutor/enrollments/${e._id}/${action}`).subscribe({
      next: () => { this.toast.success({ accept: 'Accepted', decline: 'Declined', complete: 'Marked completed', remove: 'Removed' }[action] || 'Done'); this.loadEnrollments(); this.refresh(); },
      error: x => this.toast.error('Could not update', this.msg(x)),
    });
  }

  reply(r: any): void {
    this.t.post(`/tuition/tutor/reviews/${r._id}/reply`, { reply: this.replies[r._id].trim() }).subscribe({
      next: () => { this.toast.success('Reply posted'); this.go('reviews'); },
      error: e => this.toast.error('Could not reply', this.msg(e)),
    });
  }

  async cancel(e: any): Promise<void> {
    if (!(await this.confirmBox.ask({ title: e.status === 'requested' ? 'Withdraw your request?' : 'Leave this course?', danger: true }))) return;
    this.t.post(`/tuition/learner/enrollments/${e._id}/cancel`).subscribe({
      next: () => { this.toast.success('Done'); this.go('learning'); this.refresh(); },
      error: x => this.toast.error('Could not update', this.msg(x)),
    });
  }

  saveProfile(): void {
    const list = (s: string) => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
    const p = this.p;
    const body: any = { name: p.name.trim(), phone: p.phone.trim(), city: p.city.trim() };
    if (this.tutor()) Object.assign(body, { headline: p.headline.trim(), bio: p.bio.trim(), subjects: list(p.subjects), levels: list(p.levels), languages: list(p.languages), experienceYears: Number(p.experienceYears) || 0, mode: p.mode });
    else Object.assign(body, { learnerType: p.learnerType, childName: p.childName.trim(), grade: p.grade.trim() });
    this.busy.set(true);
    this.t.updateProfile(body).subscribe({
      next: () => { this.busy.set(false); this.toast.success('Profile saved'); this.refresh(); },
      error: e => { this.busy.set(false); this.toast.error('Could not save', this.msg(e)); },
    });
  }

  statusWord(s: string): string { return ({ requested: 'Waiting', active: 'Enrolled', declined: 'Declined', cancelled: 'Left', completed: 'Completed' } as any)[s] || s; }
  private msg(e: any): string { const m = e?.error?.message; return Array.isArray(m) ? m.join(', ') : m || 'Please try again'; }
}
