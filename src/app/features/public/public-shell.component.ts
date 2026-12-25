import { Component, HostListener, Input, NgZone, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { PlatformPlanService, PublicCatalog } from '../../core/services/platform-plan.service';
import { TuitionService } from '../../core/services/tuition.service';
import { IconComponent } from '../../shared/components/icon.component';

/**
 * Header and footer for every public page (home, sign-up, tuition).
 * Products come from the platform settings, so new products appear here
 * without code changes to each page.
 */
@Component({
  selector: 'app-public-shell',
  host: { '[class.landing]': 'landing' },
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, IconComponent],
  template: `
    <div class="ps">
      <header class="ps-nav" [class.scrolled]="scrolled()">
        <div class="ps-in">
          <a routerLink="/" class="brand" aria-label="Home">
            @if (landing) {
              <img src="assets/landing/educore.svg" width="38" height="36" alt="" />
            } @else {
              <span class="logo">{{ (c()?.brandName || 'E')[0] }}</span>
            }
            <span class="bn">{{ c()?.brandName || 'EduCore' }}</span>
          </a>
          <nav class="links" [class.open]="menu()">
            <div class="dd">
              <button class="lk" (click)="prod.set(!prod()); $event.stopPropagation()">Products <app-icon name="chevron-down" [size]="14" /></button>
              @if (prod()) {
                <div class="dd-pop" (click)="$event.stopPropagation()">
                  @for (p of c()?.products || []; track p.key) {
                    <a class="dd-item" [routerLink]="p.key === 'tuition' ? '/learn' : '/'" [fragment]="p.key === 'school' ? 'school' : undefined" (click)="close()">
                      <span class="dd-ic" [class.t]="p.key === 'tuition'"><app-icon [name]="p.key === 'tuition' ? 'book-open' : 'school'" [size]="18" /></span>
                      <span><strong>{{ p.name }}</strong><small>{{ p.tagline }}</small></span>
                    </a>
                  }
                </div>
              }
            </div>
            @if (landing) {
              <a class="lk" href="#tools" (click)="close()">Features</a>
              <a class="lk people-link" href="#day" (click)="close()">School day</a>
            } @else {
              <a class="lk" routerLink="/" fragment="pricing" (click)="close()">Pricing</a>
            }
            @if (c()?.tuitionEnabled !== false) { <a class="lk" routerLink="/learn" routerLinkActive="on" (click)="close()">Find a tutor</a> }
            @if (landing) {
              @if (c()?.home?.showPricing) { <a class="lk" href="#pricing" (click)="close()">Pricing</a> }
              @if (c()?.home?.faq?.length) { <a class="lk" href="#faq" (click)="close()">FAQ</a> }
            } @else {
              <a class="lk" routerLink="/" fragment="faq" (click)="close()">FAQ</a>
            }
            <span class="sp"></span>
            <button class="lk icon" (click)="theme.toggleDark()" [attr.aria-label]="'Switch theme'"><app-icon [name]="theme.isDark() ? 'sun' : 'moon'" [size]="17" /></button>
            @if (tuition.signedIn() && learnArea) {
              <a class="lk" routerLink="/learn/me" (click)="close()"><app-icon name="user" [size]="15" /> {{ tuition.isTutor() ? 'Tutor desk' : 'My learning' }}</a>
            }
            @if (auth.isAuthenticated()) {
              <a class="btn btn-primary btn-sm" [routerLink]="auth.defaultRoute()" (click)="close()">Open dashboard <app-icon name="arrow-right" [size]="14" /></a>
            } @else {
              <a class="lk" routerLink="/auth/login" (click)="close()">Sign in</a>
              @if (!landing) {
                <a class="btn btn-primary btn-sm cta" routerLink="/signup" (click)="close()"><app-icon name="rocket" [size]="14" /> Start free trial</a>
              }
            }
          </nav>
          @if (landing && !auth.isAuthenticated()) {
            <a class="get-started" routerLink="/signup" (click)="close()">Get started <span aria-hidden="true">↗</span></a>
          }
          <button class="burger" (click)="menu.set(!menu())" aria-label="Menu"><app-icon [name]="menu() ? 'x' : 'menu'" [size]="22" /></button>
        </div>
      </header>

      <main><ng-content /></main>

      <footer class="ps-foot">
        <div class="ps-in cols">
          <div class="fb">
            <a routerLink="/" class="brand"><span class="logo">{{ (c()?.brandName || 'E')[0] }}</span><span class="bn">{{ c()?.brandName || 'EduCore' }}</span></a>
            <p>{{ c()?.tagline }}</p>
            @if (c()?.home?.contactEmail) { <a class="fl" [href]="'mailto:' + c()!.home.contactEmail"><app-icon name="mail" [size]="14" /> {{ c()!.home.contactEmail }}</a> }
            @if (c()?.home?.contactPhone) { <a class="fl" [href]="'tel:' + c()!.home.contactPhone"><app-icon name="phone" [size]="14" /> {{ c()!.home.contactPhone }}</a> }
          </div>
          <div>
            <h4>Products</h4>
            @for (p of c()?.products || []; track p.key) { <a class="fl" [routerLink]="p.key === 'tuition' ? '/learn' : '/'" [fragment]="p.key === 'school' ? 'school' : undefined">{{ p.name }}</a> }
          </div>
          <div>
            <h4>Schools</h4>
            <a class="fl" routerLink="/signup">Start a free trial</a>
            <a class="fl" routerLink="/" fragment="pricing">Plans & pricing</a>
            <a class="fl" routerLink="/auth/login">Sign in</a>
          </div>
          @if (c()?.tuitionEnabled !== false) {
            <div>
              <h4>Tuition</h4>
              <a class="fl" routerLink="/learn">Browse courses</a>
              <a class="fl" routerLink="/learn/join" [queryParams]="{ as: 'tutor' }">Teach with us</a>
              <a class="fl" routerLink="/learn/login">Learner sign in</a>
            </div>
          }
        </div>
        <div class="ps-in legal">© {{ year }} {{ c()?.brandName || 'EduCore' }}. {{ c()?.home?.footerText }}</div>
      </footer>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .ps { min-height: 100vh; display: flex; flex-direction: column; background: var(--bg-app, var(--bg-surface)); color: var(--text-primary); }
    .ps-in { max-width: 1200px; margin: 0 auto; padding: 0 22px; }
    .ps-nav { position: sticky; top: 0; z-index: 50; transition: all .2s; border-bottom: 1px solid transparent; }
    .ps-nav.scrolled { background: color-mix(in srgb, var(--bg-surface-solid) 82%, transparent); backdrop-filter: blur(16px) saturate(160%); -webkit-backdrop-filter: blur(16px) saturate(160%); border-bottom-color: var(--border-light); }
    .ps-nav .ps-in { display: flex; align-items: center; gap: 18px; height: 68px; }
    .brand { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--text-primary); }
    .logo { width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; font-weight: 900; font-size: 18px; color: var(--on-brand); background: linear-gradient(135deg, var(--brand), var(--brand-2)); box-shadow: 0 6px 18px color-mix(in srgb, var(--brand) 35%, transparent); }
    .bn { font-family: var(--font-display); font-weight: 760; font-size: 20px; letter-spacing: -.01em; }
    .links { flex: 1; display: flex; align-items: center; gap: 4px; }
    .sp { flex: 1; }
    .lk { display: inline-flex; align-items: center; gap: 5px; padding: 8px 12px; border-radius: 10px; border: 0; background: none; color: var(--text-secondary); font-weight: 650; font-size: 14px; text-decoration: none; cursor: pointer; }
    .lk:hover, .lk.on { color: var(--text-primary); background: var(--bg-muted); }
    .lk.icon { padding: 8px; }
    .cta { box-shadow: 0 6px 18px color-mix(in srgb, var(--brand) 30%, transparent); }
    .dd { position: relative; }
    .dd-pop { position: absolute; top: calc(100% + 8px); left: 0; width: 330px; padding: 8px; border-radius: 16px; background: var(--bg-elevated, var(--bg-surface-solid)); border: 1px solid var(--border-color); box-shadow: var(--shadow-xl); animation: au-pop .15s both; }
    .dd-item { display: flex; gap: 12px; padding: 10px; border-radius: 12px; text-decoration: none; color: inherit; }
    .dd-item:hover { background: var(--bg-muted); }
    .dd-item strong { display: block; font-size: 14px; } .dd-item small { color: var(--text-muted); font-size: 12.5px; }
    .dd-ic { width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); flex-shrink: 0; }
    .dd-ic.t { background: color-mix(in srgb, var(--brand-2) 16%, transparent); color: var(--brand-2); }
    .burger { display: none; margin-left: auto; border: 0; background: none; color: var(--text-primary); cursor: pointer; }
    /* The home header sits over the hero. Sign-up and tuition keep the default shell. */
    :host(.landing) { --home-bar: 69px; --home-gutter: max(6.6vw, (100vw - 1390px) / 2); }
    :host(.landing) .ps-nav { margin-bottom: calc(-1 * var(--home-bar)); font-family: var(--font-display); }
    :host(.landing) .ps-nav .ps-in { max-width: none; padding-inline: var(--home-gutter); }
    :host(.landing) .ps-nav .brand { gap: 9px; }
    :host(.landing) .ps-nav .bn { font-size: 29px; letter-spacing: -.04em; }
    :host(.landing) .ps-nav .lk { font: 540 15px/1.5 var(--font-display); color: var(--text-primary); }
    :host(.landing) .ps-nav .lk:hover { color: #245bff; }
    .get-started {
      display: inline-flex; align-items: center; gap: 8px; margin-left: auto; white-space: nowrap;
      color: var(--text-primary); border: 1px solid color-mix(in srgb, currentColor 45%, transparent);
      border-radius: 30px; padding: 10px 20px; font: 620 15px/1.4 var(--font-display); text-decoration: none;
    }
    .get-started:hover { background: #124bff; border-color: #124bff; color: white; }
    @media (min-width: 901px) {
      :host(.landing) .links::before { content: ''; flex: 1; }
      :host(.landing) .lk { white-space: nowrap; }
    }
    @media (max-width: 1250px) { :host(.landing) { --home-gutter: 5vw; } }
    @media (min-width: 901px) and (max-width: 1190px) {
      :host(.landing) .ps-nav .lk { padding-inline: 7px; font-size: 14px; }
      .people-link { display: none; }
    }
    @media (max-width: 1000px) {
      :host(.landing) .ps-nav .bn { font-size: 23px; }
      :host(.landing) .ps-nav .ps-in { gap: 12px; }
      .get-started { font-size: 13px; padding: 9px 15px; }
    }
    @media (max-width: 900px) {
      .get-started + .burger { margin-left: 0; }
      :host(.landing) .brand { min-width: 0; }
      :host(.landing) .bn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    }
    @media (max-width: 365px) {
      :host(.landing) .ps-nav .brand { gap: 4px; }
      :host(.landing) .ps-nav .bn { font-size: 20px; }
      .get-started { padding: 8px 10px; gap: 5px; }
    }
    main { flex: 1; }
    .ps-foot { margin-top: 40px; border-top: 1px solid var(--border-light); padding: 44px 0 26px; background: color-mix(in srgb, var(--bg-muted) 40%, transparent); }
    .cols { display: grid; grid-template-columns: 1.4fr repeat(3, 1fr); gap: 28px; }
    .fb p { color: var(--text-muted); font-size: 14px; margin: 10px 0; max-width: 320px; }
    h4 { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); margin: 6px 0 10px; }
    .fl { display: flex; align-items: center; gap: 6px; color: var(--text-secondary); text-decoration: none; font-size: 14px; padding: 4px 0; }
    .fl:hover { color: var(--brand); }
    .legal { margin-top: 28px; padding-top: 16px; border-top: 1px solid var(--border-light); font-size: 12.5px; color: var(--text-muted); }
    @media (max-width: 900px) {
      .burger { display: block; }
      .links { display: none; position: absolute; top: 68px; left: 0; right: 0; flex-direction: column; align-items: stretch; padding: 12px 18px 18px; background: var(--bg-surface-solid); border-bottom: 1px solid var(--border-color); box-shadow: var(--shadow-lg); }
      .links.open { display: flex; }
      .sp { display: none; }
      .dd-pop { position: static; width: auto; box-shadow: none; }
      .cols { grid-template-columns: 1fr 1fr; }
    }
  `],
})
export class PublicShellComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly tuition = inject(TuitionService);
  private plans = inject(PlatformPlanService);
  private zone = inject(NgZone);

  /** Show the tuition account link (tuition pages). */
  @Input() learnArea = false;
  @Input() landing = false;

  readonly c = signal<PublicCatalog | null>(null);
  readonly scrolled = signal(false);
  readonly menu = signal(false);
  readonly prod = signal(false);
  readonly year = new Date().getFullYear();

  ngOnInit(): void {
    this.plans.catalog().subscribe({ next: c => { this.c.set(c); if (c?.brandName) document.title = c.brandName; }, error: () => {} });
    // scrolling must not run change detection for the whole page on every event: only the header's own flag changes
    this.zone.runOutsideAngular(() => addEventListener('scroll', this.onScroll, { passive: true }));
    this.onScroll();
  }

  ngOnDestroy(): void { removeEventListener('scroll', this.onScroll); }

  private readonly onScroll = (): void => {
    const s = window.scrollY > 8;
    if (s !== this.scrolled()) this.zone.run(() => this.scrolled.set(s));
  };
  @HostListener('document:click') onDoc(): void { this.prod.set(false); }
  close(): void { this.menu.set(false); this.prod.set(false); }
}
