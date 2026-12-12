import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { TuitionService } from '../../core/services/tuition.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PublicShellComponent } from '../public/public-shell.component';
import { MODE, StarsComponent, UNIT, cover, initials, money } from './learn-ui';

/** Find courses and tutors: search, subject chips, simple filters. */
@Component({
  selector: 'app-learn-browse',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, PublicShellComponent, StarsComponent],
  template: `
    <app-public-shell [learnArea]="true">
      <section class="top">
        <div class="wrap">
          <h1>Find the right tutor</h1>
          <p>Courses by real tutors. Ratings only from students who joined.</p>
          <div class="sbar">
            <app-icon name="search" [size]="20" />
            <input [(ngModel)]="q" (ngModelChange)="search$.next()" (keyup.enter)="load(1)" placeholder="Try “Grade 10 maths”, “spoken English”, “physics”…" aria-label="Search" />
            <button class="btn btn-primary" (click)="load(1)">Search</button>
          </div>
          @if (subjects().length) {
            <div class="subs">
              <button class="chip" [class.active]="!subject()" (click)="subject.set(''); load(1)">All</button>
              @for (s of subjects(); track s.subject) { <button class="chip" [class.active]="subject() === s.subject" (click)="subject.set(s.subject); load(1)">{{ s.subject }}</button> }
            </div>
          }
        </div>
      </section>

      <div class="wrap body">
        <div class="tabs">
          <button [class.on]="tab() === 'courses'" (click)="tab.set('courses'); load(1)"><app-icon name="book-open" [size]="15" /> Courses</button>
          <button [class.on]="tab() === 'tutors'" (click)="tab.set('tutors'); load(1)"><app-icon name="teacher" [size]="15" /> Tutors</button>
          <span class="sp"></span>
          @if (tab() === 'courses') {
            <select class="form-select f" [ngModel]="mode()" (ngModelChange)="mode.set($event); load(1)" aria-label="How"><option value="">Online or in person</option><option value="online">Online</option><option value="in_person">In person</option></select>
            <select class="form-select f" [ngModel]="maxPrice()" (ngModelChange)="maxPrice.set($event); load(1)" aria-label="Price"><option value="">Any price</option><option value="0">Free</option><option value="25">Up to 25</option><option value="50">Up to 50</option><option value="100">Up to 100</option></select>
            <select class="form-select f" [ngModel]="minRating()" (ngModelChange)="minRating.set($event); load(1)" aria-label="Rating"><option value="">Any rating</option><option value="4">4★ and up</option><option value="4.5">4.5★ and up</option></select>
          }
          <select class="form-select f" [ngModel]="sort()" (ngModelChange)="sort.set($event); load(1)" aria-label="Sort">
            @if (tab() === 'courses') { <option value="best">Best match</option><option value="rating">Top rated</option><option value="popular">Most students</option><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option> }
            @else { <option value="best">Top rated</option><option value="students">Most students</option><option value="newest">Newest</option> }
          </select>
        </div>

        @if (loading()) {
          <div class="grid">@for (i of [1,2,3,4,5,6]; track i) { <div class="skeleton sk"></div> }</div>
        } @else if (tab() === 'courses') {
          <p class="count">{{ total() }} course{{ total() === 1 ? '' : 's' }}{{ subject() ? ' in ' + subject() : '' }}</p>
          <div class="grid">
            @for (k of items(); track k._id) {
              <a class="course" [routerLink]="['/learn/course', k._id]">
                <div class="cv" [style.background]="cover(k.subject)">
                  <span class="mode">{{ MODE[k.mode] }}</span>
                  <strong>{{ k.subject }}</strong>@if (k.level) { <em>{{ k.level }}</em> }
                </div>
                <div class="cb">
                  <h3>{{ k.title }}</h3>
                  <div class="tut"><span class="av">{{ initials(k.tutor?.name) }}</span>{{ k.tutor?.name }}</div>
                  <div class="meta">
                    @if (k.ratingCount) { <span class="rt"><app-stars [value]="k.ratingAvg" /> {{ k.ratingAvg }} <i>({{ k.ratingCount }})</i></span> } @else { <span class="new">New</span> }
                    <strong>{{ money(k.price, k.currency) }}@if (k.price) { <small>/{{ UNIT[k.priceUnit] }}</small> }</strong>
                  </div>
                  @if (k.seats && k.enrolledCount >= k.seats) { <span class="full">Full</span> }
                </div>
              </a>
            } @empty {
              <div class="empty"><app-icon name="search" [size]="30" /><strong>No courses found</strong><span>Try another word or clear the filters.</span><button class="btn btn-secondary btn-sm" (click)="reset()">Clear filters</button></div>
            }
          </div>
        } @else {
          <p class="count">{{ total() }} tutor{{ total() === 1 ? '' : 's' }}</p>
          <div class="grid">
            @for (t of items(); track t._id) {
              <a class="tutor" [routerLink]="['/learn/tutor', t._id]">
                <span class="big-av">{{ initials(t.name) }}</span>
                <h3>{{ t.name }}</h3>
                <p>{{ t.headline || (t.subjects || []).join(', ') }}</p>
                <div class="tags">@for (s of (t.subjects || []).slice(0, 4); track s) { <span>{{ s }}</span> }</div>
                <div class="meta">
                  @if (t.ratingCount) { <span class="rt"><app-stars [value]="t.ratingAvg" /> {{ t.ratingAvg }} <i>({{ t.ratingCount }})</i></span> } @else { <span class="new">New tutor</span> }
                  <span class="mut">{{ t.courses }} course{{ t.courses === 1 ? '' : 's' }} · {{ t.studentsCount }} students</span>
                </div>
              </a>
            } @empty { <div class="empty"><app-icon name="teacher" [size]="30" /><strong>No tutors found</strong></div> }
          </div>
        }
        @if (pages() > 1) {
          <div class="pager"><button class="btn btn-secondary btn-sm" [disabled]="page() === 1" (click)="load(page() - 1)">Previous</button><span>{{ page() }} / {{ pages() }}</span><button class="btn btn-secondary btn-sm" [disabled]="page() === pages()" (click)="load(page() + 1)">Next</button></div>
        }

        <div class="teach">
          <div><h3>Do you teach?</h3><p>List your courses, get students, build your rating.</p></div>
          <a class="btn btn-primary" routerLink="/learn/join" [queryParams]="{ as: 'tutor' }"><app-icon name="teacher" [size]="16" /> Become a tutor</a>
        </div>
      </div>
    </app-public-shell>
  `,
  styles: [`
    .wrap { max-width: 1200px; margin: 0 auto; padding: 0 22px; }
    .top { padding: 34px 0 26px; background: radial-gradient(ellipse at 70% 0%, color-mix(in srgb, var(--brand-2) 16%, transparent), transparent 60%), radial-gradient(ellipse at 10% 20%, var(--brand-softer), transparent 55%); }
    h1 { font-size: clamp(28px, 4vw, 44px); letter-spacing: -.035em; margin: 0 0 6px; } .top p { color: var(--text-secondary); margin: 0 0 18px; }
    .sbar { display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 16px; border-radius: 18px; background: var(--bg-surface-solid); border: 1px solid var(--border-color); box-shadow: var(--shadow-lg); max-width: 760px; color: var(--text-muted); }
    .sbar input { flex: 1; border: 0; outline: 0; background: none; font-size: 16px; color: var(--text-primary); min-width: 0; }
    .subs { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 16px; }
    .body { padding-top: 20px; }
    .tabs { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .tabs > button { display: inline-flex; gap: 6px; align-items: center; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-surface); font-weight: 700; cursor: pointer; color: var(--text-secondary); }
    .tabs > button.on { background: var(--brand); color: var(--on-brand); border-color: var(--brand); }
    .sp { flex: 1; } .f { width: auto; height: 36px; font-size: 13px; }
    .count { color: var(--text-muted); font-size: 13px; margin: 14px 0 10px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
    .sk { height: 260px; border-radius: 20px; }
    .course { display: flex; flex-direction: column; border-radius: 20px; overflow: hidden; background: var(--bg-surface); border: 1px solid var(--border-color); text-decoration: none; color: inherit; transition: transform .2s, box-shadow .2s; position: relative; }
    .course:hover, .tutor:hover { transform: translateY(-3px); box-shadow: var(--shadow-lg); }
    .cv { height: 120px; padding: 14px; display: flex; flex-direction: column; justify-content: flex-end; color: #fff; position: relative; }
    .cv strong { font-size: 20px; text-shadow: 0 1px 10px rgb(0 0 0 / .2); } .cv em { font-style: normal; font-size: 12.5px; opacity: .92; }
    .mode { position: absolute; top: 12px; left: 12px; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: rgb(255 255 255 / .22); backdrop-filter: blur(6px); }
    .cb { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 8px; flex: 1; }
    .cb h3 { margin: 0; font-size: 15px; line-height: 1.35; }
    .tut { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--text-secondary); }
    .av { width: 24px; height: 24px; border-radius: 8px; display: grid; place-items: center; font-size: 10.5px; font-weight: 800; background: var(--brand-soft); color: var(--brand); }
    .meta { margin-top: auto; display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; flex-wrap: wrap; }
    .rt { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; } .rt i { color: var(--text-muted); font-weight: 400; font-style: normal; }
    .new { font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); }
    .meta strong { font-size: 15px; } .meta strong small { font-weight: 500; color: var(--text-muted); font-size: 11.5px; }
    .full { position: absolute; top: 12px; right: 12px; font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px; background: var(--danger-base); color: #fff; }
    .tutor { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; padding: 22px 16px 16px; border-radius: 20px; background: var(--bg-surface); border: 1px solid var(--border-color); text-decoration: none; color: inherit; transition: transform .2s, box-shadow .2s; }
    .big-av { width: 64px; height: 64px; border-radius: 22px; display: grid; place-items: center; font-weight: 800; font-size: 22px; color: var(--on-brand); background: linear-gradient(135deg, var(--brand), var(--brand-2)); }
    .tutor h3 { margin: 6px 0 0; font-size: 16px; } .tutor p { margin: 0; color: var(--text-secondary); font-size: 13px; min-height: 36px; }
    .tags { display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; } .tags span { font-size: 11.5px; padding: 2px 8px; border-radius: 999px; background: var(--bg-muted); }
    .tutor .meta { width: 100%; justify-content: center; flex-direction: column; gap: 2px; } .mut { color: var(--text-muted); font-size: 12px; }
    .empty { grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 50px 16px; color: var(--text-muted); text-align: center; }
    .empty strong { color: var(--text-primary); }
    .pager { display: flex; justify-content: center; align-items: center; gap: 12px; margin: 20px 0; font-size: 13px; }
    .teach { margin-top: 36px; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; padding: 22px 26px; border-radius: 22px; background: linear-gradient(120deg, var(--brand-softer), color-mix(in srgb, var(--brand-2) 10%, transparent)); border: 1px solid var(--border-light); }
    .teach h3 { margin: 0; } .teach p { margin: 2px 0 0; color: var(--text-secondary); }
  `],
})
export class LearnBrowseComponent implements OnInit {
  private t = inject(TuitionService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly MODE = MODE; readonly UNIT = UNIT; readonly cover = cover; readonly initials = initials; readonly money = money;

  q = '';
  readonly tab = signal<'courses' | 'tutors'>('courses');
  readonly subject = signal('');
  readonly mode = signal('');
  readonly maxPrice = signal('');
  readonly minRating = signal('');
  readonly sort = signal('best');
  readonly items = signal<any[]>([]);
  readonly subjects = signal<{ subject: string; count: number }[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly loading = signal(true);
  readonly search$ = new Subject<void>();

  ngOnInit(): void {
    const p = this.route.snapshot.queryParamMap;
    this.q = p.get('q') || '';
    this.subject.set(p.get('subject') || '');
    if (p.get('tab') === 'tutors') this.tab.set('tutors');
    this.search$.pipe(debounceTime(350)).subscribe(() => this.load(1));
    this.load(1);
  }

  load(page: number): void {
    this.loading.set(true);
    const q: any = { page, limit: 12, sort: this.sort() };
    if (this.q.trim()) q.q = this.q.trim();
    if (this.subject()) q.subject = this.subject();
    if (this.tab() === 'courses') {
      if (this.mode()) q.mode = this.mode();
      if (this.maxPrice() !== '') q.maxPrice = this.maxPrice();
      if (this.minRating()) q.minRating = this.minRating();
    } else if (q.sort !== 'students' && q.sort !== 'newest') q.sort = 'rating';
    this.router.navigate([], { queryParams: { q: this.q.trim() || null, subject: this.subject() || null, tab: this.tab() === 'tutors' ? 'tutors' : null }, replaceUrl: true });
    this.t.get<any>(this.tab() === 'courses' ? '/tuition/public/courses' : '/tuition/public/tutors', q).subscribe({
      next: r => {
        this.items.set(r.data || []); this.total.set(r.total || 0); this.page.set(page); this.pages.set(r.totalPages || 1);
        if (r.subjects) this.subjects.set(r.subjects);
        this.loading.set(false);
      },
      error: () => { this.items.set([]); this.loading.set(false); },
    });
  }

  reset(): void { this.q = ''; this.subject.set(''); this.mode.set(''); this.maxPrice.set(''); this.minRating.set(''); this.sort.set('best'); this.load(1); }
}
