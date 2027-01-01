import { Component, inject, signal, computed, HostListener, OnInit } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { CommandPaletteService } from '../../core/services/command-palette.service';
import { BusFeatureService } from '../../core/services/bus-feature.service';
import { NAV_GROUPS, PLATFORM_NAV_GROUPS, NavGroup, MenuItem } from '../../core/constants';
import { ViewingYearService } from '../../core/services/viewing-year.service';
import { PlatformPlanService } from '../../core/services/platform-plan.service';
import { UserRole } from '../../core/models';
import { QUICK_ACTIONS, QuickAction } from '../../core/constants/quick-actions';
import { IconComponent } from '../components/icon.component';
import { NotificationInboxService, InboxItem } from '../../core/services/notification-inbox.service';

const ALL_ROUTES = [...NAV_GROUPS, ...PLATFORM_NAV_GROUPS].flatMap(g => g.items.map(i => i.route));

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CommonModule, TranslateModule, IconComponent],
  template: `
    <!-- ═════════════ SIDEBAR ═════════════ -->
    <aside class="sb" [class.rail]="rail()" [class.open]="mobileOpen()" aria-label="Main navigation">
      <div class="sb-brand">
        <a class="brand" routerLink="/dashboard" (click)="mobileOpen.set(false)" [title]="theme.schoolName()">
          <span class="brand-mark">
            @if (brand().logoUrl) {
              <img [src]="brand().logoUrl" alt="" />
            } @else {
              {{ initials(theme.schoolName()) }}
            }
          </span>
          @if (!rail()) {
            <span class="brand-text">
              <strong>{{ theme.schoolName() }}</strong>
              <small>{{ brand().tagline }}</small>
            </span>
          }
        </a>
        <button class="icon-btn sb-collapse" (click)="toggleRail()" [attr.aria-label]="rail() ? 'Expand sidebar' : 'Collapse sidebar'">
          <app-icon [name]="rail() ? 'chevron-right' : 'chevrons-left'" [size]="16" />
        </button>
      </div>

      @if (!rail()) {
        <button class="sb-search" (click)="palette.open()">
          <app-icon name="search" [size]="16" />
          <span>Search anything</span>
          <kbd>Ctrl K</kbd>
        </button>
      }

      <nav class="sb-nav">
        @for (group of groups(); track group.id) {
          <div class="grp" [class.expanded]="rail() || isExpanded(group.id)">
            @if (!rail()) {
              <button class="grp-head" (click)="toggleGroup(group.id)" [attr.aria-expanded]="isExpanded(group.id)">
                <span>{{ group.translationKey | translate }}</span>
                <app-icon name="chevron-down" [size]="14" class="grp-chev" />
              </button>
            } @else {
              <span class="grp-sep"></span>
            }
            <div class="grp-items">
              @for (item of group.items; track item.route) {
                <a class="nav" [routerLink]="item.route" routerLinkActive #rla="routerLinkActive" [class.active]="rla.isActive || isAlsoActive(item)"
                   [routerLinkActiveOptions]="{ exact: isExactRoute(item.route) }"
                   (click)="mobileOpen.set(false)" [attr.title]="rail() ? (item.translationKey | translate) : null">
                  <span class="nav-ico"><app-icon [name]="item.icon" [size]="19" /></span>
                  @if (!rail()) { <span class="nav-label">{{ item.translationKey | translate }}</span> }
                  @if (item.badge && !rail()) { <span class="nav-badge">{{ item.badge }}</span> }
                </a>
              }
            </div>
          </div>
        }
      </nav>

      <div class="sb-foot">
        <button class="me" (click)="menu.set(menu() === 'side-user' ? null : 'side-user'); $event.stopPropagation()">
          <span class="me-avatar">{{ initials(auth.userName()) }}</span>
          @if (!rail()) {
            <span class="me-text">
              <strong>{{ auth.userName() }}</strong>
              <small>{{ roleLabel() }}</small>
            </span>
            <app-icon name="more" [size]="16" />
          }
        </button>
        @if (menu() === 'side-user') {
          <div class="pop pop-up" (click)="$event.stopPropagation()">
            <ng-container *ngTemplateOutlet="userMenu" />
          </div>
        }
      </div>
    </aside>

    @if (mobileOpen()) { <div class="scrim" (click)="mobileOpen.set(false)"></div> }

    <!-- ═════════════ MAIN ═════════════ -->
    <div class="shell" [class.rail]="rail()">
      <header class="top">
        <div class="top-left">
          <button class="icon-btn only-mobile" (click)="mobileOpen.set(true)" aria-label="Open menu">
            <app-icon name="menu" />
          </button>
          <div class="crumbs">
            @if (currentGroup(); as g) {
              <span class="crumb-group">{{ g.translationKey | translate }}</span>
              <app-icon name="chevron-right" [size]="14" />
            }
            <span class="crumb-page">{{ currentPageKey() | translate }}</span>
          </div>
        </div>

        <div class="top-right">
          <button class="top-search" (click)="palette.open()" aria-label="Search">
            <app-icon name="search" [size]="17" />
            <span>Search students, staff, pages…</span>
            <kbd>Ctrl K</kbd>
          </button>

          @if (!isPlatform() && year.years().length) {
            <div class="drop">
              <button class="year-chip" [class.other]="year.other()" (click)="toggleMenu('year', $event)" aria-haspopup="menu" [attr.aria-label]="'Academic year ' + (year.viewing()?.name || '') + ', change'" title="Academic year shown on the screens">
                <app-icon name="calendar" [size]="15" /><span>{{ year.viewing()?.name }}</span><app-icon name="chevron-down" [size]="14" />
              </button>
              @if (menu() === 'year') {
                <div class="pop pop-sm pop-year" role="menu" (click)="$event.stopPropagation()">
                  <div class="pop-title">Show the school in</div>
                  @for (y of year.years(); track y._id) {
                    <button class="pop-item" role="menuitemradio" [attr.aria-checked]="y._id === year.id()" [class.active]="y._id === year.id()" (click)="pickYear(y._id)">
                      {{ y.name }} @if (y.isCurrent) { <span class="yr-now">current</span> }
                      @if (y._id === year.id()) { <app-icon name="check" [size]="16" class="ml-auto" /> }
                    </button>
                  }
                  @if (auth.hasPermission('academic-year:view')) { <a class="pop-item muted-link" routerLink="/academic-years" (click)="menu.set(null)"><app-icon name="settings" [size]="15" /> Manage academic years</a> }
                </div>
              }
            </div>
          }

          @if (createActions().length) {
            <div class="drop">
              <button class="btn btn-primary btn-sm create-btn" (click)="toggleMenu('create', $event)" aria-haspopup="menu">
                <app-icon name="plus" [size]="16" [stroke]="2.25" /><span class="hide-sm">Create</span>
              </button>
              @if (menu() === 'create') {
                <div class="pop pop-create" role="menu" (click)="$event.stopPropagation()">
                  <div class="pop-title">Create new</div>
                  <div class="create-grid">
                    @for (a of createActions(); track a.id) {
                      <a class="create-item" [ngClass]="'tone-' + a.tone" [routerLink]="a.route" (click)="menu.set(null)" role="menuitem">
                        <span class="ci-ico tone-chip"><app-icon [name]="a.icon" [size]="18" /></span>
                        <span class="ci-text"><strong>{{ a.label }}</strong><small>{{ a.hint }}</small></span>
                      </a>
                    }
                  </div>
                </div>
              }
            </div>
          }

          @if (brand().allowUserMode) {
            <button class="icon-btn" (click)="theme.toggleDark()" [attr.aria-label]="theme.isDark() ? 'Light mode' : 'Dark mode'" [title]="theme.isDark() ? 'Light mode' : 'Dark mode'">
              <app-icon [name]="theme.isDark() ? 'sun' : 'moon'" />
            </button>
          }

          <div class="drop hide-sm">
            <button class="icon-btn" (click)="toggleMenu('lang', $event)" aria-label="Language" title="Language">
              <app-icon name="globe" />
            </button>
            @if (menu() === 'lang') {
              <div class="pop pop-sm" (click)="$event.stopPropagation()">
                @for (l of languages; track l.code) {
                  <button class="pop-item" [class.active]="currentLang() === l.code" (click)="switchLang(l.code)">
                    <span class="flag">{{ l.code.toUpperCase() }}</span>{{ l.name }}
                    @if (currentLang() === l.code) { <app-icon name="check" [size]="16" class="ml-auto" /> }
                  </button>
                }
              </div>
            }
          </div>

          @if (plan.trialDaysLeft() !== null && plan.trialDaysLeft() !== undefined) {
            <a class="trial-chip" routerLink="/settings/plan" [title]="'Free trial ends in ' + plan.trialDaysLeft() + ' days'"><app-icon name="sparkles" [size]="14" /> Trial · {{ plan.trialDaysLeft() }}d left</a>
          }
          @if (plan.myPlan()?.status === 'trial_ended') {
            <a class="trial-chip late" routerLink="/settings/plan"><app-icon name="clock" [size]="14" /> Trial ended</a>
          }
          @if (plan.myPlan()?.status === 'past_due') {
            <a class="trial-chip late" routerLink="/settings/plan"><app-icon name="alert" [size]="14" /> Payment late</a>
          }
          @if (!isPlatform() && auth.hasPermission('notification:view') && plan.routeAllowed('/notifications')) {
            <div class="drop">
              <button class="icon-btn bell" (click)="openBell($event)" [attr.aria-label]="inbox.unread() ? inbox.unread() + ' unread notifications' : 'Notifications'" title="Notifications">
                <app-icon name="bell" />
                @if (inbox.unread()) { <span class="bell-badge">{{ inbox.unread() > 99 ? '99+' : inbox.unread() }}</span> }
              </button>
              @if (menu() === 'bell') {
                <div class="pop pop-bell" (click)="$event.stopPropagation()">
                  <div class="bell-head">
                    <strong>Notifications</strong>
                    @if (inbox.unread()) { <button class="bell-link" (click)="bellMarkAll()">Mark all read</button> }
                  </div>
                  <div class="bell-list">
                    @for (n of bellItems(); track n._id) {
                      <button class="bell-item" [class.unread]="!n.isRead" (click)="bellOpen(n)">
                        <span class="bell-dot"></span>
                        <span class="bell-txt"><strong>{{ n.title }}</strong><small>{{ n.message }}</small><em>{{ n.senderName || 'School' }} · {{ n.sentAt | date:'d MMM, h:mm a' }}</em></span>
                      </button>
                    } @empty {
                      <div class="bell-empty"><app-icon name="bell" [size]="22" />{{ bellLoading() ? 'Loading…' : 'No messages yet' }}</div>
                    }
                  </div>
                  <a class="bell-all" routerLink="/notifications" (click)="menu.set(null)">See all messages <app-icon name="arrow-right" [size]="14" /></a>
                </div>
              }
            </div>
          }

          <div class="drop">
            <button class="avatar-btn" (click)="toggleMenu('user', $event)" aria-label="Account menu">
              {{ initials(auth.userName()) }}
            </button>
            @if (menu() === 'user') {
              <div class="pop pop-user" (click)="$event.stopPropagation()">
                <ng-container *ngTemplateOutlet="userMenu" />
              </div>
            }
          </div>
        </div>
      </header>

      <main class="main-content" id="main-content">
        @if (!isPlatform() && year.other()) {
          <div class="year-banner" role="status">
            <app-icon name="calendar" [size]="17" />
            @if (year.past()) {
              <span>You’re looking back at <b>{{ year.viewing()?.name }}</b>, a past year. Classes and students show who was in each class then; nothing here changes today’s classes.</span>
            } @else {
              <span>You’re looking ahead at <b>{{ year.viewing()?.name }}</b>, which hasn’t started. Classes show students already booked for it; they move in when it becomes the current year.</span>
            }
            <button type="button" class="btn btn-sm btn-primary" (click)="pickYear('')">Back to {{ year.current()?.name }}</button>
          </div>
        }
        <router-outlet />
      </main>
    </div>

    <!-- ═════════════ MOBILE BOTTOM BAR ═════════════ -->
    <nav class="bottom-bar" aria-label="Quick navigation">
      <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{exact: true}">
        <app-icon name="home" /><span>Home</span>
      </a>
      @for (a of bottomActions(); track a.id) {
        <a [routerLink]="a.route" routerLinkActive="active"><app-icon [name]="a.icon" /><span>{{ a.label.split(' ')[0] }}</span></a>
      }
      <button (click)="palette.open()"><app-icon name="search" /><span>Search</span></button>
      <button (click)="mobileOpen.set(true)"><app-icon name="menu" /><span>Menu</span></button>
    </nav>

    <ng-template #userMenu>
      <div class="um-head">
        <span class="me-avatar lg">{{ initials(auth.userName()) }}</span>
        <div><strong>{{ auth.userName() }}</strong><small>{{ auth.user()?.email }}</small></div>
      </div>
      <div class="pop-div"></div>
      @if (auth.hasPermission('settings:view')) {
        <a class="pop-item" routerLink="/settings" (click)="menu.set(null)"><app-icon name="user" [size]="17" />My profile & settings</a>
      }
      @if (auth.hasPermission('settings:update')) {
        <a class="pop-item" routerLink="/settings/branding" (click)="menu.set(null)"><app-icon name="palette" [size]="17" />Branding studio</a>
      }
      <button class="pop-item" (click)="palette.open(); menu.set(null)"><app-icon name="keyboard" [size]="17" />Shortcuts & search <kbd class="ml-auto">Ctrl K</kbd></button>
      <div class="pop-div"></div>
      <button class="pop-item danger" (click)="auth.logout()"><app-icon name="logout" [size]="17" />Sign out</button>
    </ng-template>
  `,
  styles: [`
    :host { display: block; min-height: 100dvh; }

    /* ─────────── Sidebar ─────────── */
    .sb {
      position: fixed; inset: 0 auto 0 0; z-index: var(--z-sidebar, 40);
      width: var(--sidebar-width); display: flex; flex-direction: column;
      padding: 14px 12px; gap: 10px;
      background: var(--bg-sidebar);
      backdrop-filter: blur(var(--glass-blur)) saturate(160%);
      -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(160%);
      border-right: 1px solid var(--border-color);
      transition: width var(--transition-base), transform var(--transition-base);
    }
    .sb.rail { width: var(--sidebar-collapsed-width); padding-inline: 10px; }
    :host-context([data-sidebar='solid']) .sb { background: var(--bg-surface-solid); backdrop-filter: none; }
    :host-context([data-sidebar='brand']) .sb {
      background: linear-gradient(180deg, var(--brand-700), color-mix(in srgb, var(--brand) 55%, #041014));
      border-right-color: transparent; color: #fff;
      --text-primary: #fff; --text-secondary: rgb(255 255 255 / .78); --text-muted: rgb(255 255 255 / .55);
      --border-color: rgb(255 255 255 / .12); --bg-surface-hover: rgb(255 255 255 / .08); --bg-muted: rgb(255 255 255 / .08);
    }
    :host-context([data-sidebar='brand']) .nav.active { background: rgb(255 255 255 / .16); color: #fff; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .18); }
    :host-context([data-sidebar='brand']) .nav.active .nav-ico { color: #fff; }

    .sb-brand { display: flex; align-items: center; gap: 8px; padding: 2px 2px 6px; min-height: 48px; }
    .brand { display: flex; align-items: center; gap: 11px; min-width: 0; flex: 1; color: inherit; text-decoration: none; }
    .brand-mark {
      width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; display: grid; place-items: center; overflow: hidden;
      background: var(--grad-brand-accent); color: var(--on-brand); font-weight: 800; font-size: 15px; letter-spacing: -.02em;
      box-shadow: var(--shadow-glow), inset 0 1px 0 rgb(255 255 255 / .35);
    }
    .brand-mark img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
    .brand-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
    .brand-text strong { font-family: var(--font-heading); font-size: 15px; font-weight: 800; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .brand-text small { font-size: 11px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sb.rail .sb-brand { flex-direction: column; gap: 10px; }
    .sb.rail .brand { flex: none; }

    .icon-btn {
      width: 38px; height: 38px; border-radius: var(--radius-md); display: inline-grid; place-items: center; flex-shrink: 0;
      border: 1px solid transparent; background: transparent; color: var(--text-secondary); cursor: pointer;
      transition: all var(--transition-fast); text-decoration: none;
    }
    .icon-btn:hover { background: var(--bg-surface-hover); color: var(--text-primary); border-color: var(--border-color); }
    .sb-collapse { width: 30px; height: 30px; color: var(--text-muted); }

    .sb-search {
      display: flex; align-items: center; gap: 9px; height: 38px; padding: 0 10px; width: 100%;
      border-radius: var(--radius-md); border: 1px solid var(--border-color); background: var(--bg-muted);
      color: var(--text-muted); font-size: 13px; cursor: pointer; transition: all var(--transition-fast);
    }
    .sb-search span { flex: 1; text-align: left; }
    .sb-search:hover { border-color: var(--brand); color: var(--text-secondary); }

    .sb-nav { flex: 1; overflow-y: auto; overflow-x: hidden; margin: 0 -6px; padding: 0 6px; }
    .grp { margin-bottom: 4px; }
    .grp-head {
      width: 100%; display: flex; align-items: center; justify-content: space-between; border: 0; background: none;
      padding: 10px 10px 6px; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .09em;
      color: var(--text-muted); cursor: pointer;
    }
    .grp-head:hover { color: var(--text-secondary); }
    .grp-chev { transition: transform var(--transition-base); transform: rotate(-90deg); }
    .grp.expanded .grp-chev { transform: none; }
    .grp-items { display: flex; flex-direction: column; gap: 2px; }
    .grp:not(.expanded) .grp-items { display: none; }
    .grp-sep { display: block; height: 1px; margin: 8px 10px; background: var(--border-color); }

    .nav {
      position: relative; display: flex; align-items: center; gap: 11px; height: 40px; padding: 0 10px;
      border-radius: var(--radius-md); color: var(--text-secondary); font-size: 13.5px; font-weight: 550;
      text-decoration: none; transition: background var(--transition-fast), color var(--transition-fast);
    }
    .nav:hover { background: var(--bg-surface-hover); color: var(--text-primary); }
    .nav-ico { display: grid; place-items: center; color: var(--text-muted); transition: color var(--transition-fast); }
    .nav:hover .nav-ico { color: var(--brand); }
    .nav.active {
      background: linear-gradient(90deg, var(--brand-soft), var(--brand-softer));
      color: var(--text-primary); font-weight: 650;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--brand) 18%, transparent);
    }
    .nav.active::before {
      content: ''; position: absolute; left: -6px; top: 9px; bottom: 9px; width: 3px; border-radius: 0 3px 3px 0;
      background: var(--grad-brand-accent);
    }
    .nav.active .nav-ico { color: var(--brand); }
    .nav-label { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nav-badge { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 99px; background: var(--brand-2); color: var(--on-brand-2); }
    .sb.rail .nav { justify-content: center; padding: 0; width: 46px; height: 44px; margin: 0 auto; }
    .sb.rail .nav.active::before { left: -10px; }

    .sb-foot { position: relative; padding-top: 8px; border-top: 1px solid var(--border-color); }
    .me {
      width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px; border-radius: var(--radius-md);
      background: none; border: 1px solid transparent; color: var(--text-secondary); cursor: pointer; text-align: left;
    }
    .me:hover { background: var(--bg-surface-hover); border-color: var(--border-color); }
    .sb.rail .me { justify-content: center; padding: 6px 0; }
    .me-avatar {
      width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center;
      background: var(--grad-brand); color: var(--on-brand); font-weight: 700; font-size: 12.5px;
      box-shadow: 0 0 0 2px var(--bg-surface-solid), 0 0 0 3.5px color-mix(in srgb, var(--brand) 35%, transparent);
    }
    .me-avatar.lg { width: 42px; height: 42px; font-size: 15px; }
    .me-text { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
    .me-text strong { font-size: 13px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .me-text small { font-size: 11px; color: var(--text-muted); }

    /* ─────────── Popovers ─────────── */
    .drop { position: relative; }
    .pop {
      position: absolute; z-index: 60; min-width: 240px; padding: 6px;
      background: var(--bg-elevated); border: 1px solid var(--border-color); border-radius: var(--radius-lg);
      box-shadow: var(--shadow-xl); backdrop-filter: blur(var(--glass-blur)); -webkit-backdrop-filter: blur(var(--glass-blur));
      animation: au-pop .16s var(--ease-out) both; transform-origin: top right;
      color: var(--text-primary);
    }
    :host-context(:root:not(.dark)) .pop { background: rgb(255 255 255 / .97); }
    .pop-up { bottom: calc(100% + 8px); left: 0; right: 0; transform-origin: bottom left; }
    .pop-user, .pop-sm, .pop-create { top: calc(100% + 8px); right: 0; }
    .year-chip { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 10px 0 12px; border-radius: 999px; border: 1px solid var(--border-light); background: var(--bg-surface-solid); color: var(--text-secondary); font: inherit; font-size: 13px; font-weight: 750; cursor: pointer; white-space: nowrap; }
    .year-chip:hover { border-color: var(--brand); color: var(--brand); }
    .year-chip.other { background: color-mix(in srgb, var(--warning-base) 14%, var(--bg-surface-solid)); border-color: color-mix(in srgb, var(--warning-base) 45%, transparent); color: var(--text-primary); }
    .pop-year { min-width: 220px; } .yr-now { font-size: 11px; font-weight: 800; padding: 1px 7px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); }
    .muted-link { border-top: 1px solid var(--border-light); margin-top: 4px; border-radius: 0 !important; }
    .year-banner { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 14px; margin-bottom: 16px; border-radius: 14px; font-size: 14px;
      background: color-mix(in srgb, var(--warning-base) 11%, var(--bg-surface-solid)); border: 1px solid color-mix(in srgb, var(--warning-base) 35%, var(--border-light)); color: var(--text-primary); }
    .year-banner app-icon { color: var(--warning-base); flex-shrink: 0; } .year-banner span { flex: 1; min-width: 200px; }
    @media (max-width: 560px) { .year-chip span { max-width: 64px; overflow: hidden; text-overflow: ellipsis; } .year-chip { padding: 0 8px; } }
    .trial-chip { display: inline-flex; align-items: center; gap: 5px; padding: 6px 11px; border-radius: 999px; font-size: 12px; font-weight: 750; text-decoration: none; white-space: nowrap; background: var(--brand-soft); color: var(--brand); }
    .trial-chip.late { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); }
    @media (max-width: 700px) { .trial-chip { display: none; } }
    .bell { position: relative; }
    .bell-badge { position: absolute; top: 3px; right: 2px; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 9px; background: var(--danger-base); color: #fff; font-size: 10px; font-weight: 800; display: grid; place-items: center; border: 2px solid var(--bg-surface-solid); line-height: 1; }
    .pop-bell { top: calc(100% + 8px); right: -40px; width: min(380px, 92vw); padding: 0; overflow: hidden; }
    .bell-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px 8px; }
    .bell-link { border: 0; background: none; color: var(--brand); font-weight: 700; font-size: 12px; cursor: pointer; }
    .bell-list { max-height: 380px; overflow-y: auto; }
    .bell-item { width: 100%; display: flex; gap: 10px; padding: 10px 14px; border: 0; border-top: 1px solid var(--border-light); background: none; cursor: pointer; text-align: left; color: inherit; }
    .bell-item:hover { background: var(--bg-surface-hover); }
    .bell-item.unread { background: var(--brand-softer); }
    .bell-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; flex-shrink: 0; background: transparent; }
    .bell-item.unread .bell-dot { background: var(--brand); }
    .bell-txt { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .bell-txt strong { font-size: 13.5px; } .bell-item.unread strong { font-weight: 800; }
    .bell-txt small { font-size: 12.5px; color: var(--text-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .bell-txt em { font-style: normal; font-size: 11px; color: var(--text-muted); }
    .bell-empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 26px; color: var(--text-muted); font-size: 13px; border-top: 1px solid var(--border-light); }
    .bell-all { display: flex; justify-content: center; align-items: center; gap: 6px; padding: 11px; border-top: 1px solid var(--border-light); color: var(--brand); font-weight: 700; font-size: 13px; text-decoration: none; }
    .bell-all:hover { background: var(--bg-surface-hover); }
    .pop-sm { min-width: 180px; }
    .pop-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: var(--text-muted); padding: 8px 10px 6px; }
    .pop-item {
      width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: var(--radius-sm);
      border: 0; background: none; color: var(--text-secondary); font-size: 13.5px; font-weight: 550; text-decoration: none; cursor: pointer; text-align: left;
    }
    .pop-item:hover { background: var(--bg-surface-hover); color: var(--text-primary); }
    .pop-item.active { color: var(--brand); }
    .pop-item.danger:hover { background: color-mix(in srgb, var(--danger-base) 10%, transparent); color: var(--danger-base); }
    .pop-div { height: 1px; margin: 6px 4px; background: var(--border-light); }
    .ml-auto { margin-left: auto; }
    .flag { font-size: 10px; font-weight: 800; width: 26px; height: 18px; display: inline-grid; place-items: center; border-radius: 4px; background: var(--bg-muted); color: var(--text-muted); }
    .um-head { display: flex; align-items: center; gap: 10px; padding: 8px 10px; }
    .um-head div { display: flex; flex-direction: column; min-width: 0; }
    .um-head strong { font-size: 14px; }
    .um-head small { font-size: 12px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; }

    .pop-create { width: min(520px, calc(100vw - 24px)); }
    .create-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
    .create-item {
      display: flex; align-items: center; gap: 11px; padding: 10px; border-radius: var(--radius-md);
      text-decoration: none; color: var(--text-primary); transition: background var(--transition-fast);
    }
    .create-item:hover { background: var(--bg-surface-hover); }
    .ci-ico { width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; flex-shrink: 0; }
    .ci-text { display: flex; flex-direction: column; line-height: 1.3; min-width: 0; }
    .ci-text strong { font-size: 13.5px; }
    .ci-text small { font-size: 11.5px; color: var(--text-muted); }

    /* ─────────── Shell & top bar ─────────── */
    .shell { margin-left: var(--sidebar-width); min-height: 100dvh; display: flex; flex-direction: column; transition: margin-left var(--transition-base); }
    .shell.rail { margin-left: var(--sidebar-collapsed-width); }
    .top {
      position: sticky; top: 0; z-index: var(--z-header, 30); height: var(--header-height);
      display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 clamp(14px, 2.2vw, 28px);
      background: color-mix(in srgb, var(--bg-body) 72%, transparent);
      backdrop-filter: blur(16px) saturate(160%); -webkit-backdrop-filter: blur(16px) saturate(160%);
      border-bottom: 1px solid var(--border-light);
    }
    .top-left, .top-right { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .crumbs { display: flex; align-items: center; gap: 6px; color: var(--text-muted); min-width: 0; font-size: 13.5px; }
    .crumb-group { font-weight: 550; white-space: nowrap; }
    .crumb-page { color: var(--text-primary); font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: var(--font-heading); }
    .top-search {
      display: flex; align-items: center; gap: 10px; height: 40px; width: clamp(200px, 26vw, 380px); padding: 0 8px 0 12px;
      border-radius: var(--radius-full); border: 1px solid var(--border-color); background: var(--bg-input);
      color: var(--text-muted); font-size: 13px; cursor: pointer; box-shadow: var(--shadow-xs); transition: all var(--transition-fast);
    }
    .top-search span { flex: 1; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .top-search:hover { border-color: var(--brand); box-shadow: 0 0 0 4px var(--brand-ring); }
    .create-btn { border-radius: var(--radius-full); padding-inline: 14px 16px; }
    .avatar-btn {
      width: 38px; height: 38px; border-radius: 50%; border: 0; cursor: pointer; font-weight: 700; font-size: 13px;
      background: var(--grad-brand); color: var(--on-brand);
      box-shadow: 0 0 0 2px var(--bg-body), 0 0 0 3.5px color-mix(in srgb, var(--brand) 40%, transparent);
    }
    .main-content { flex: 1; width: 100%; max-width: 1600px; margin: 0 auto; padding: clamp(16px, 2.4vw, 32px); padding-bottom: 48px; }

    .scrim { position: fixed; inset: 0; z-index: 39; background: rgb(4 16 20 / .45); backdrop-filter: blur(3px); animation: au-fade .2s both; }
    .only-mobile { display: none; }
    .bottom-bar { display: none; }

    @media (max-width: 1024px) {
      .sb { transform: translateX(-102%); width: min(300px, 86vw) !important; box-shadow: var(--shadow-xl); }
      .sb.open { transform: none; }
      .sb.rail .brand-text, .sb.rail .nav-label { display: initial; }
      .sb-collapse { display: none; }
      .shell, .shell.rail { margin-left: 0; }
      .only-mobile { display: inline-grid; }
      .top-search { width: 40px; padding: 0; justify-content: center; }
      .top-search span, .top-search kbd { display: none; }
    }
    @media (max-width: 720px) {
      .hide-sm { display: none !important; }
      .crumb-group, .crumbs app-icon { display: none; }
      .main-content { padding-bottom: 96px; }
      .create-grid { grid-template-columns: 1fr; }
      .bottom-bar {
        display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; position: fixed; left: 10px; right: 10px;
        bottom: calc(10px + env(safe-area-inset-bottom)); z-index: 35; height: 64px; padding: 6px;
        border-radius: 22px; background: var(--glass-bg); border: 1px solid var(--glass-border);
        backdrop-filter: blur(20px) saturate(170%); -webkit-backdrop-filter: blur(20px) saturate(170%);
        box-shadow: var(--shadow-xl);
      }
      .bottom-bar a, .bottom-bar button {
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
        border: 0; background: none; border-radius: 16px; color: var(--text-muted); font-size: 10.5px; font-weight: 650; text-decoration: none;
      }
      .bottom-bar .active { color: var(--brand); background: var(--brand-soft); }
    }
    @media print { .sb, .top, .bottom-bar { display: none !important; } .shell { margin: 0 !important; } .main-content { padding: 0; max-width: none; } }
  `],
})
export class MainLayoutComponent implements OnInit {
  auth = inject(AuthService);
  readonly inbox = inject(NotificationInboxService);
  readonly bellItems = signal<InboxItem[]>([]);
  readonly bellLoading = signal(false);
  theme = inject(ThemeService);
  palette = inject(CommandPaletteService);
  private router = inject(Router);
  private translate = inject(TranslateService);

  readonly rail = signal<boolean>(localStorage.getItem('sidebarRail') === '1' || this.theme.branding().navLayout === 'rail');
  readonly mobileOpen = signal(false);
  readonly menu = signal<string | null>(null);
  readonly year = inject(ViewingYearService);
  readonly currentLang = signal(localStorage.getItem('lang') || 'en');
  readonly url = signal(this.router.url);
  private expanded = signal<Set<string>>(this.loadExpanded());

  readonly languages = [
    { code: 'en', name: 'English' }, { code: 'es', name: 'Español' }, { code: 'fr', name: 'Français' },
  ];

  readonly brand = this.theme.effective;

  /** Groups with only the items this person may see and the school hasn't hidden. */
  readonly isPlatform = computed(() => this.auth.userRole() === UserRole.PLATFORM_ADMIN);
  readonly plan = inject(PlatformPlanService);
  /** bus attendance menu items only show when the school switched it on */
  readonly bus = inject(BusFeatureService);

  readonly groups = computed<NavGroup[]>(() => {
    this.theme.hiddenModules();
    if (this.isPlatform()) return PLATFORM_NAV_GROUPS;
    this.plan.enabled();
    const busOn = this.bus.enabled();
    return NAV_GROUPS
      .filter(g => !g.permission || this.auth.canViewMenuItem(g.permission))
      .map(g => ({ ...g, items: g.items.filter(i => (i.anyPermission ? i.anyPermission.some(x => this.auth.canViewMenuItem(x)) : this.auth.canViewMenuItem(i.permission)) && this.theme.isModuleVisible(i.route) && this.plan.routeAllowed(i.route) && (i.feature !== 'bus' || busOn)) }))
      .filter(g => g.items.length > 0);
  });

  private allowed = (a: QuickAction) => !this.isPlatform() && a.permission.split('|').some(x => this.auth.hasPermission(x)) && this.theme.isModuleVisible(a.route) && this.plan.routeAllowed(a.route);
  readonly createActions = computed(() => QUICK_ACTIONS.filter(a => a.creates && this.allowed(a)));
  readonly bottomActions = computed(() => {
    const chosen = this.brand().quickActions
      .map(id => QUICK_ACTIONS.find(a => a.id === id))
      .filter((a): a is QuickAction => !!a && this.allowed(a));
    return chosen.slice(0, 2);
  });

  private currentItem = computed<{ group: NavGroup; item: MenuItem } | null>(() => {
    const url = this.url().split('?')[0];
    let best: { group: NavGroup; item: MenuItem } | null = null;
    for (const group of this.isPlatform() ? PLATFORM_NAV_GROUPS : NAV_GROUPS) {
      for (const item of group.items) {
        if (url === item.route || url.startsWith(item.route + '/') || item.alsoActive?.some(r => url === r || url.startsWith(r + '/'))) {
          if (!best || item.route.length > best.item.route.length) best = { group, item };
        }
      }
    }
    return best;
  });
  readonly currentGroup = computed(() => this.currentItem()?.group ?? null);
  readonly currentPageKey = computed(() => this.currentItem()?.item.translationKey ?? 'nav.dashboard');
  readonly roleLabel = computed(() => (this.auth.userRole() || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()));

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.url.set(this.router.url);
      this.menu.set(null);
      this.expandActiveGroup();
      this.checkModule();
    });
    this.expandActiveGroup();
  }

  ngOnInit(): void {
    this.theme.loadFromServer();
    if (this.isPlatform()) { this.plan.clear(); return; }
    this.year.load();
    this.bus.load(true);
    this.plan.ensureLoaded().subscribe(() => {
      this.checkModule();
      // the bell only polls when messages are part of the school's plan
      if (this.auth.hasPermission('notification:view') && this.plan.has('notifications')) this.inbox.start();
    });
  }

  /** A school that opens a screen its plan doesn't include goes to "Plan & billing". */
  private checkModule(): void {
    if (this.isPlatform()) return;
    const url = this.router.url.split('?')[0].split('#')[0];
    if (!this.plan.routeAllowed(url)) {
      this.router.navigate(['/settings/plan'], { queryParams: { locked: this.plan.moduleForRoute(url) } });
    }
  }

  /** Show the school in another academic year (or back to the current one); pages that follow the year reload. */
  pickYear(id: string): void {
    this.menu.set(null);
    this.year.set(id);
  }

  @HostListener('document:click')
  closeMenus(): void { this.menu.set(null); }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.menu.set(null); this.mobileOpen.set(false); }

  openBell(e: Event): void {
    this.toggleMenu('bell', e);
    if (this.menu() !== 'bell') return;
    this.bellLoading.set(true);
    this.inbox.list({ limit: 8 }).subscribe({ next: r => { this.bellItems.set(r.data); this.bellLoading.set(false); }, error: () => this.bellLoading.set(false) });
  }

  bellOpen(n: InboxItem): void {
    if (!n.isRead) { this.inbox.markRead(n._id); this.bellItems.update(l => l.map(x => (x._id === n._id ? { ...x, isRead: true } : x))); }
    this.menu.set(null);
    this.router.navigate(['/notifications']);
  }

  bellMarkAll(): void {
    this.inbox.markAllRead().subscribe(() => this.bellItems.update(l => l.map(x => ({ ...x, isRead: true }))));
  }

  toggleMenu(name: string, e: Event): void {
    e.stopPropagation();
    this.menu.set(this.menu() === name ? null : name);
  }

  toggleRail(): void {
    this.rail.update(v => !v);
    localStorage.setItem('sidebarRail', this.rail() ? '1' : '0');
  }

  isExpanded(id: string): boolean { return this.expanded().has(id); }
  toggleGroup(id: string): void {
    const s = new Set(this.expanded());
    s.has(id) ? s.delete(id) : s.add(id);
    this.expanded.set(s);
    localStorage.setItem('expandedNavGroups', JSON.stringify([...s]));
  }

  /** A route is matched exactly when another menu route lives under it. */
  isAlsoActive(item: MenuItem): boolean {
    const url = this.url().split('?')[0];
    return !!item.alsoActive?.some(r => url === r || url.startsWith(r + '/'));
  }

  isExactRoute(route: string): boolean {
    return route === '/dashboard' || ALL_ROUTES.some(r => r !== route && r.startsWith(route + '/'));
  }

  switchLang(lang: string): void {
    this.translate.use(lang);
    localStorage.setItem('lang', lang);
    this.currentLang.set(lang);
    this.menu.set(null);
  }

  initials(name: string): string {
    return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  }

  private expandActiveGroup(): void {
    const g = this.currentGroup();
    if (g && !this.expanded().has(g.id)) {
      const s = new Set(this.expanded());
      s.add(g.id);
      this.expanded.set(s);
    }
  }

  private loadExpanded(): Set<string> {
    try {
      const saved = JSON.parse(localStorage.getItem('expandedNavGroups') || 'null');
      if (Array.isArray(saved) && saved.length) return new Set(saved);
    } catch { /* ignore */ }
    // Default: everything open — nothing hidden from first-time users.
    return new Set(NAV_GROUPS.map(g => g.id));
  }
}
