import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, ViewportScroller } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { CatalogPlan, PlatformPlanService, PublicCatalog } from '../../core/services/platform-plan.service';
import { IconComponent } from '../../shared/components/icon.component';
import { PublicShellComponent } from './public-shell.component';
import { HomeHeroComponent } from './home-hero.component';
import { HomeExplodeComponent } from './home-explode.component';
import { HomeDayComponent } from './home-day.component';

/**
 * Public home page — one school day, told in pictures:
 * school updates → the app opens up → the day on a phone → who it's for → products → prices → questions → evening.
 * Texts, trial days, plans, prices, FAQ and products come from the platform owner's settings.
 */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent, PublicShellComponent, HomeHeroComponent, HomeExplodeComponent, HomeDayComponent],
  template: `
    <app-public-shell [landing]="true">
      @if (c(); as C) {
        <app-home-hero id="school" [title]="C.home.heroTitle" [subtitle]="C.home.heroSubtitle"
          [badge]="C.home.heroBadge" [trialDays]="C.trialDays || 14" [brand]="C.brandName" />

        <div id="inside" tabindex="-1"><app-home-explode [currency]="C.currency" /></div>

        <app-home-day [currency]="C.currency" [brand]="C.brandName" />

        <!-- people -->
        <section class="wrap people" id="people">
          <h2 class="h" data-reveal>Everyone at school<br />gets their own app.</h2>
          <div class="ppl">
            @for (p of people; track p.who; let i = $index) {
              <article class="pp" data-reveal [style.--d]="i * 90 + 'ms'" [style.--tone]="p.tone">
                <div class="av" [attr.data-k]="p.k" aria-hidden="true"><i class="body"></i><i class="head"></i><i class="hair"></i>@if (p.k === 'principal') { <i class="specs"></i> }</div>
                <span class="sees">{{ p.sees }}</span>
                <h3>{{ p.who }}</h3>
                <p>{{ p.line }}</p>
              </article>
            }
          </div>
        </section>

        <!-- products -->
        @if (showTuition()) {
          <section class="wrap prods" id="products">
            <h2 class="h" data-reveal>Two products.<br />One place to learn.</h2>
            <div class="pg">
              <a class="pd school" routerLink="/signup" data-reveal>
                <div class="pd-art" aria-hidden="true">
                  <svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMax meet">
                    <rect x="0" y="180" width="400" height="40" fill="#0b4a45" />
                    <rect x="90" y="96" width="220" height="88" rx="6" fill="#eaf7f4" />
                    <rect x="84" y="88" width="232" height="12" rx="5" fill="#14bdb3" />
                    <rect x="160" y="48" width="80" height="136" rx="6" fill="#ffffff" />
                    <path d="M152 54 L200 18 L248 54 Z" fill="#14bdb3" />
                    <circle cx="200" cy="74" r="11" fill="#fff" stroke="#0a827c" stroke-width="3" />
                    @for (x of [104, 130, 256, 282]; track x) { <rect [attr.x]="x" y="112" width="18" height="22" rx="3" class="lw" /> <rect [attr.x]="x" y="146" width="18" height="22" rx="3" class="lw" /> }
                    <path d="M186 184 L186 150 Q 200 136 214 150 L214 184 Z" fill="#f28b5b" />
                    <circle cx="56" cy="160" r="26" fill="#22b07d" /><circle cx="352" cy="156" r="30" fill="#22b07d" /><circle cx="336" cy="170" r="18" fill="#5cc99b" />
                  </svg>
                </div>
                <div class="pd-body">
                  <h3>{{ product('school')?.name || 'School Management' }}</h3>
                  <p>{{ product('school')?.tagline }}</p>
                  <span class="go">Start a free trial</span>
                </div>
              </a>
              <a class="pd tuition" routerLink="/learn" data-reveal style="--d:120ms">
                <div class="pd-art img"><img src="assets/school-portal-login-hero.png" alt="" loading="lazy" /></div>
                <div class="pd-body">
                  <h3>{{ product('tuition')?.name || 'Tuition Marketplace' }}</h3>
                  <p>{{ product('tuition')?.tagline }}</p>
                  <span class="go">Find a tutor</span>
                </div>
              </a>
            </div>

            @if (h()?.courses?.length) {
              <div class="fan" data-reveal>
                <div class="fan-copy">
                  <h3>Real tutors, rated by real students.</h3>
                  <p>Only students who joined a course can rate it.</p>
                  <div class="fan-btns">
                    <a class="b-dark" routerLink="/learn"><app-icon name="search" [size]="16" /> Browse courses</a>
                    <a class="b-line" routerLink="/learn/join" [queryParams]="{ as: 'tutor' }"><app-icon name="teacher" [size]="16" /> Teach with us</a>
                  </div>
                </div>
                <div class="cards">
                  @for (k of h()!.courses.slice(0, 3); track k._id; let i = $index) {
                    <a class="cc" [routerLink]="['/learn/course', k._id]" [style.--i]="i - 1" [style.background]="cover(k.subject)">
                      <span class="cc-mode">{{ k.mode === 'both' ? 'Online & in person' : k.mode === 'offline' ? 'In person' : 'Online' }}</span>
                      <b class="cc-sub">{{ k.subject }}</b>
                      <div class="cc-foot">
                        <strong>{{ k.title }}</strong>
                        <span class="stars">@for (s of [1, 2, 3, 4, 5]; track s) { <i [class.on]="s <= Math.round(k.ratingAvg || 0)">★</i> } <small>{{ k.ratingAvg ? (k.ratingAvg | number:'1.1-1') : 'New' }}</small></span>
                      </div>
                    </a>
                  }
                </div>
              </div>
            }
          </section>
        }

        <!-- pricing -->
        @if (C.home.showPricing) {
          <section class="wrap pricing" id="pricing">
            <div class="free" data-reveal>
              <span class="fsun" aria-hidden="true"></span>
              <div class="free-big"><strong>{{ C.trialDays || 14 }}</strong><span>days<br />free</span></div>
              <div class="free-copy">
                <h2>Try everything. Pay nothing.</h2>
                <p>No card, no billing details. If you love it, we set you up with just what you need.</p>
              </div>
              <a class="b-sun" routerLink="/signup"><app-icon name="rocket" [size]="18" /> Start free</a>
            </div>

            @if (C.plans.length) {
              <div class="ph" data-reveal>
                <h2 class="h">After the trial,<br />simple prices.</h2>
                <div class="cyc" role="group" aria-label="Billing period">
                  <button [class.on]="cycle() === 'monthly'" (click)="cycle.set('monthly')">Monthly</button>
                  <button [class.on]="cycle() === 'yearly'" (click)="cycle.set('yearly')">Yearly @if (C.yearlyDiscountPercent) { <em>save {{ C.yearlyDiscountPercent }}%</em> }</button>
                </div>
              </div>
              <div class="plans">
                @for (p of C.plans; track p.key; let i = $index) {
                  <div class="plan" [class.hl]="p.highlight" data-reveal [style.--d]="i * 90 + 'ms'">
                    @if (p.highlight) { <span class="pop">Most schools pick this</span> }
                    <h3>{{ p.name }}</h3>
                    <p class="tg">{{ p.tagline }}</p>
                    <div class="price">{{ money(cycle() === 'yearly' ? p.yearlyPrice : p.monthlyPrice) }}<small>/{{ cycle() === 'yearly' ? 'year' : 'month' }}</small></div>
                    <div class="mods">
                      @for (m of planModules(p); track m.key) { <span class="mi" [attr.data-tip]="m.name" [attr.aria-label]="m.name"><app-icon [name]="m.icon || 'layers'" [size]="17" /></span> }
                    </div>
                    <small class="cnt">{{ planModules(p).length }} tools{{ p.maxStudents ? ', up to ' + p.maxStudents + ' students' : ', any school size' }}</small>
                    <a class="pbtn" routerLink="/signup" [queryParams]="{ plan: p.key }">Try it free first</a>
                  </div>
                }
              </div>
              <p class="note" data-reveal>Need something different? We can make a plan just for your school.</p>
            }
          </section>
        }

        <!-- questions -->
        @if (C.home.faq.length) {
          <section class="wrap faq" id="faq">
            <h2 class="h" data-reveal>Questions people ask us.</h2>
            <div class="qs">
              @for (f of C.home.faq; track f.q; let i = $index) {
                <div class="qa" [class.open]="openFaq() === i" data-reveal>
                  <button (click)="openFaq.set(openFaq() === i ? -1 : i)" [attr.aria-expanded]="openFaq() === i"><span>{{ f.q }}</span><i><app-icon name="plus" [size]="18" /></i></button>
                  <div class="ans"><p>{{ f.a }}</p></div>
                </div>
              }
            </div>
          </section>
        }

        <!-- evening -->
        <section class="wrap end">
          <div class="night" data-reveal>
            <div class="end-copy">
              <h2>Tomorrow morning,<br />your school runs itself.</h2>
              <p>Set up in a day. Free for {{ C.trialDays || 14 }} days.</p>
              <div class="end-btns">
                <a class="b-sun" routerLink="/signup"><app-icon name="rocket" [size]="18" /> Start your free trial</a>
                @if (C.home.contactEmail) { <a class="b-glass" [href]="'mailto:' + C.home.contactEmail"><app-icon name="mail" [size]="18" /> Talk to us</a> }
              </div>
            </div>
            <div class="windows" aria-hidden="true">
              @for (w of windows; track $index) { <i [style.animation-delay.s]="w"></i> }
            </div>
          </div>
        </section>
      } @else if (failed()) {
        <div class="wrap fail"><app-icon name="alert" [size]="28" /><p>This page didn't load. Check your connection and try again.</p><button class="b-dark" (click)="load()">Try again</button></div>
      } @else {
        <div class="wrap loading"><div class="sk h"></div><div class="sk"></div><div class="sk s"></div></div>
      }
    </app-public-shell>
  `,
  styleUrls: ['./home.component.scss'],
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  private plans = inject(PlatformPlanService);
  private api = inject(ApiService);
  private scroller = inject(ViewportScroller);
  private router = inject(Router);
  private el = inject(ElementRef<HTMLElement>);
  private zone = inject(NgZone);
  private io?: IntersectionObserver;
  private mo?: MutationObserver;

  readonly Math = Math;
  readonly c = signal<PublicCatalog | null>(null);
  readonly h = signal<any>(null);
  readonly failed = signal(false);
  readonly cycle = signal<'monthly' | 'yearly'>('monthly');
  readonly openFaq = signal(0);

  readonly people = [
    { k: 'principal', who: 'Principals', line: 'The whole school on one screen — who is here, what is paid, what is next.', sees: 'Fees on track ✓', tone: '#0faaa1' },
    { k: 'teacher', who: 'Teachers', line: 'Attendance and marks from the phone. More time for teaching.', sees: 'Marks saved', tone: '#8a5cf6' },
    { k: 'parent', who: 'Parents', line: 'Notices, fees and results arrive on their phone — no more lost notes.', sees: 'New notice 📣', tone: '#f28b5b' },
    { k: 'student', who: 'Students', line: 'Timetable, homework and results, always in their pocket.', sees: 'A+ in Maths', tone: '#22b07d' },
  ];
  readonly windows = Array.from({ length: 24 }, (_, i) => ((i * 7) % 11) * 0.45);

  readonly showTuition = computed(() => !!this.c()?.tuitionEnabled && this.c()!.home.showTuition !== false);

  ngOnInit(): void { this.load(); }

  ngAfterViewInit(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    this.zone.runOutsideAngular(() => {
      this.io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); this.io!.unobserve(e.target); } }), { threshold: 0.12 });
      const scan = () => (this.el.nativeElement as HTMLElement).querySelectorAll('[data-reveal]:not(.in):not([data-watch])').forEach(n => { n.setAttribute('data-watch', ''); this.io!.observe(n); });
      this.mo = new MutationObserver(() => scan());
      this.mo.observe(this.el.nativeElement, { childList: true, subtree: true });
      scan();
    });
  }

  ngOnDestroy(): void { this.io?.disconnect(); this.mo?.disconnect(); }

  load(): void {
    this.failed.set(false);
    this.plans.catalog(true).subscribe({
      next: c => {
        this.c.set(c);
        if (c.tuitionEnabled) this.api.get<any>('/tuition/public/highlights').subscribe({ next: (r: any) => this.h.set(r?.data ?? r), error: () => {} });
        const frag = this.router.parseUrl(this.router.url).fragment;
        if (frag) setTimeout(() => this.scroller.scrollToAnchor(frag), 250);
      },
      error: () => this.failed.set(true),
    });
  }

  product(key: string) { return this.c()?.products.find(p => p.key === key); }
  planModules(p: CatalogPlan) { return (this.c()?.modules || []).filter(m => p.modules.includes(m.key)); }

  money(v: number, cur?: string): string {
    const c = cur || this.c()?.currency || 'USD';
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: c, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v || 0); }
    catch { return `${c} ${Math.round(v || 0)}`; }
  }
  cover(subject: string): string {
    let h = 0; for (const ch of subject || '') h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `linear-gradient(150deg, hsl(${h} 62% 46%), hsl(${(h + 40) % 360} 70% 58%))`;
  }
}
