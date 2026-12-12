import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TuitionService } from '../../core/services/tuition.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PublicShellComponent } from '../public/public-shell.component';
import { MODE, StarsComponent, UNIT, cover, initials, money } from './learn-ui';

/** A tutor's public profile: about, courses, reviews. */
@Component({
  selector: 'app-learn-tutor',
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent, PublicShellComponent, StarsComponent],
  template: `
    <app-public-shell [learnArea]="true">
      <div class="wrap">
        @if (p(); as P) {
          <a routerLink="/learn" [queryParams]="{ tab: 'tutors' }" class="back"><app-icon name="chevron-left" [size]="16" /> All tutors</a>
          <header class="hero">
            <span class="av">{{ initials(P.name) }}</span>
            <div class="hi">
              <h1>{{ P.name }}</h1>
              @if (P.headline) { <p class="hl">{{ P.headline }}</p> }
              <div class="facts">
                @if (P.ratingCount) { <span><app-stars [value]="P.ratingAvg" /> <b>{{ P.ratingAvg }}</b> ({{ P.ratingCount }})</span> }
                <span><app-icon name="users" [size]="14" /> {{ P.studentsCount || 0 }} students</span>
                <span><app-icon name="trending-up" [size]="14" /> {{ P.experienceYears || 0 }} yrs teaching</span>
                @if (P.mode) { <span><app-icon name="globe" [size]="14" /> {{ MODE[P.mode] }}</span> }
                @if (P.city) { <span><app-icon name="map" [size]="14" /> {{ P.city }}</span> }
                @if (P.languages?.length) { <span><app-icon name="type" [size]="14" /> {{ P.languages.join(', ') }}</span> }
              </div>
              <div class="tags">@for (s of P.subjects || []; track s) { <span>{{ s }}</span> } @for (l of P.levels || []; track l) { <span class="lv">{{ l }}</span> }</div>
            </div>
          </header>
          @if (P.bio) { <section class="box"><h2>About</h2><p class="bio">{{ P.bio }}</p></section> }
          <section class="box">
            <h2>Courses ({{ P.courses.length }})</h2>
            <div class="grid">
              @for (k of P.courses; track k._id) {
                <a class="course" [routerLink]="['/learn/course', k._id]">
                  <div class="cv" [style.background]="cover(k.subject)"><strong>{{ k.subject }}</strong>@if (k.level) { <em>{{ k.level }}</em> }</div>
                  <h3>{{ k.title }}</h3>
                  <div class="meta">@if (k.ratingCount) { <span><app-stars [value]="k.ratingAvg" /> {{ k.ratingAvg }}</span> } @else { <span class="new">New</span> }<strong>{{ money(k.price, k.currency) }}@if (k.price) { <small>/{{ UNIT[k.priceUnit] }}</small> }</strong></div>
                </a>
              } @empty { <p class="muted">No courses listed right now.</p> }
            </div>
          </section>
          <section class="box">
            <h2>What students say</h2>
            @for (r of P.reviews; track r._id) {
              <div class="rv"><div class="rh"><strong>{{ r.learnerName }}</strong><app-stars [value]="r.rating" /><small>on {{ r.course?.title }}</small></div>@if (r.comment) { <p>{{ r.comment }}</p> }@if (r.tutorReply) { <div class="reply"><strong>Reply:</strong> {{ r.tutorReply }}</div> }</div>
            } @empty { <p class="muted">No reviews yet.</p> }
          </section>
        } @else if (nf()) {
          <div class="nf"><h2>Tutor not found</h2><a class="btn btn-primary" routerLink="/learn">Browse tutors</a></div>
        } @else { <div class="nf"><div class="loader-sm"></div></div> }
      </div>
    </app-public-shell>
  `,
  styles: [`
    .wrap { max-width: 1000px; margin: 0 auto; padding: 18px 22px; }
    .back { display: inline-flex; align-items: center; gap: 4px; color: var(--text-muted); text-decoration: none; font-weight: 600; font-size: 13.5px; margin-bottom: 12px; }
    .hero { display: flex; gap: 22px; align-items: center; padding: 26px; border-radius: 26px; background: linear-gradient(135deg, var(--brand-softer), color-mix(in srgb, var(--brand-2) 10%, transparent)); border: 1px solid var(--border-light); flex-wrap: wrap; }
    .av { width: 96px; height: 96px; border-radius: 30px; display: grid; place-items: center; font-size: 32px; font-weight: 850; color: var(--on-brand); background: linear-gradient(135deg, var(--brand), var(--brand-2)); box-shadow: 0 14px 30px color-mix(in srgb, var(--brand) 30%, transparent); }
    .hi { flex: 1; min-width: 240px; } h1 { margin: 0; font-size: 30px; letter-spacing: -.03em; } .hl { margin: 4px 0 10px; color: var(--text-secondary); }
    .facts { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 13.5px; color: var(--text-secondary); } .facts span { display: inline-flex; align-items: center; gap: 5px; } .facts app-icon { color: var(--brand); }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; } .tags span { padding: 3px 10px; border-radius: 999px; background: var(--bg-surface-solid); font-size: 12.5px; font-weight: 650; border: 1px solid var(--border-light); } .tags .lv { color: var(--text-muted); }
    .box { margin-top: 18px; padding: 20px; border-radius: 20px; background: var(--bg-surface); border: 1px solid var(--border-color); } .box h2 { font-size: 17px; margin: 0 0 12px; }
    .bio { white-space: pre-line; line-height: 1.65; color: var(--text-secondary); margin: 0; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
    .course { display: flex; flex-direction: column; gap: 6px; padding: 8px 8px 12px; border-radius: 18px; border: 1px solid var(--border-light); text-decoration: none; color: inherit; } .course:hover { box-shadow: var(--shadow-md); }
    .cv { height: 86px; border-radius: 12px; color: #fff; padding: 10px; display: flex; flex-direction: column; justify-content: flex-end; } .cv em { font-style: normal; font-size: 12px; opacity: .9; }
    .course h3 { margin: 0 4px; font-size: 14px; } .meta { display: flex; justify-content: space-between; align-items: center; margin: 0 4px; font-size: 13px; } .meta small { color: var(--text-muted); font-weight: 400; }
    .new { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); }
    .rv { padding: 12px 0; border-top: 1px solid var(--border-light); } .rh { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; } .rh small { color: var(--text-muted); }
    .rv p { margin: 6px 0 0; color: var(--text-secondary); } .reply { margin-top: 8px; padding: 8px 12px; border-left: 3px solid var(--brand); background: var(--bg-muted); border-radius: 0 10px 10px 0; font-size: 13px; }
    .muted { color: var(--text-muted); font-size: 13px; }
    .nf { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 80px 0; }
  `],
})
export class LearnTutorComponent implements OnInit {
  private t = inject(TuitionService);
  private route = inject(ActivatedRoute);
  readonly MODE = MODE; readonly UNIT = UNIT; readonly cover = cover; readonly initials = initials; readonly money = money;
  readonly p = signal<any>(null);
  readonly nf = signal(false);
  ngOnInit(): void {
    this.t.get<any>(`/tuition/public/tutors/${this.route.snapshot.paramMap.get('id')}`).subscribe({ next: p => this.p.set(p), error: () => this.nf.set(true) });
  }
}
