import { Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { CommandPaletteService } from '../../core/services/command-palette.service';
import { QUICK_ACTIONS, QuickAction } from '../../core/constants/quick-actions';
import { IconComponent } from './icon.component';

/**
 * Dashboard hero: greeting, today, and the school's one-click action dock.
 * Actions come from Branding Studio → Quick actions and are filtered by the
 * signed-in person's permissions, so every role sees only what they can do.
 */
@Component({
  selector: 'app-command-center',
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent],
  template: `
    <section class="cc au-rise">
      <div class="cc-glow" aria-hidden="true"></div>
      <div class="cc-top">
        <div class="cc-hello">
          <span class="cc-date"><app-icon name="calendar" [size]="14" /> {{ today }}</span>
          <h1>{{ greeting }}, <span class="text-gradient">{{ firstName() }}</span></h1>
          <p>{{ subtitle() || theme.effective().tagline }}</p>
        </div>
        <button class="cc-ask" (click)="palette.open()">
          <app-icon name="sparkles" [size]="18" />
          <span>What do you want to do?</span>
          <kbd>Ctrl K</kbd>
        </button>
      </div>

      @if (actions().length) {
        <div class="cc-dock au-stagger" role="list" aria-label="Quick actions">
          @for (a of actions(); track a.id) {
            <a class="cc-act" [ngClass]="'tone-' + a.tone" [routerLink]="a.route" role="listitem">
              <span class="cc-ico"><app-icon [name]="a.icon" [size]="22" /></span>
              <span class="cc-txt"><strong>{{ a.label }}</strong><small>{{ a.hint }}</small></span>
              <app-icon name="arrow-up-right" [size]="16" class="cc-arrow" />
            </a>
          }
          @if (auth.hasPermission('settings:update')) {
            <a class="cc-act cc-edit" routerLink="/settings/branding" [queryParams]="{ tab: 'actions' }" title="Choose which actions appear here">
              <span class="cc-ico"><app-icon name="edit" [size]="18" /></span>
              <span class="cc-txt"><strong>Customize</strong><small>Pick your shortcuts</small></span>
            </a>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .cc {
      position: relative; overflow: hidden; isolation: isolate;
      padding: clamp(18px, 2.4vw, 30px); margin-bottom: var(--space-6);
      border-radius: var(--radius-2xl); border: 1px solid var(--glass-border);
      background:
        radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, var(--brand) 16%, transparent), transparent 55%),
        radial-gradient(90% 120% at 100% 100%, color-mix(in srgb, var(--brand-2) 14%, transparent), transparent 55%),
        var(--bg-surface);
      backdrop-filter: blur(var(--glass-blur)); -webkit-backdrop-filter: blur(var(--glass-blur));
      box-shadow: var(--shadow-md), var(--glass-highlight);
    }
    .cc-glow {
      position: absolute; z-index: -1; width: 420px; height: 420px; right: -120px; top: -220px; border-radius: 50%;
      background: conic-gradient(from 180deg, var(--brand), var(--brand-2), var(--brand));
      filter: blur(80px); opacity: .22; animation: drift 14s ease-in-out infinite alternate;
    }
    @keyframes drift { to { transform: translate(-60px, 40px) rotate(40deg); } }
    .cc-top { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; flex-wrap: wrap; }
    .cc-date {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 99px;
      font-size: 12px; font-weight: 600; color: var(--brand-700); background: var(--brand-soft);
    }
    :host-context(.dark) .cc-date { color: color-mix(in srgb, var(--brand) 65%, white); }
    h1 { font-size: clamp(1.5rem, 1.1rem + 1.4vw, 2.25rem); font-weight: 800; margin: 12px 0 6px; line-height: 1.1; }
    p { color: var(--text-secondary); margin: 0; font-size: 15px; }
    .cc-ask {
      display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 10px 0 16px; min-width: min(340px, 100%);
      border-radius: 99px; border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-muted);
      font-size: 14px; cursor: pointer; box-shadow: var(--shadow-sm); transition: all var(--transition-fast);
    }
    .cc-ask app-icon { color: var(--brand); }
    .cc-ask span { flex: 1; text-align: left; }
    .cc-ask:hover { border-color: var(--brand); box-shadow: 0 0 0 4px var(--brand-ring); color: var(--text-secondary); }

    .cc-dock { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; margin-top: 22px; }
    .cc-act {
      position: relative; display: flex; align-items: center; gap: 12px; padding: 12px 14px; min-height: 68px;
      border-radius: var(--radius-lg); text-decoration: none; color: var(--text-primary);
      background: color-mix(in srgb, var(--bg-surface-solid) 70%, transparent); border: 1px solid var(--border-color);
      transition: transform var(--transition-base) var(--ease-spring), box-shadow var(--transition-base), border-color var(--transition-base);
    }
    .cc-act:hover { transform: translateY(-3px); border-color: color-mix(in srgb, var(--tone) 45%, transparent); box-shadow: 0 14px 28px -14px color-mix(in srgb, var(--tone) 70%, transparent); color: var(--text-primary); }
    .cc-ico {
      width: 44px; height: 44px; border-radius: 13px; display: grid; place-items: center; flex-shrink: 0;
      color: var(--tone); background: color-mix(in srgb, var(--tone) 13%, transparent);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 22%, transparent);
    }
    .cc-act:hover .cc-ico { background: var(--tone); color: #fff; }
    .cc-txt { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
    .cc-txt strong { font-size: 14px; font-weight: 700; }
    .cc-txt small { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cc-arrow { position: absolute; top: 10px; right: 10px; color: var(--text-muted); opacity: 0; transition: opacity var(--transition-fast); }
    .cc-act:hover .cc-arrow { opacity: 1; color: var(--tone); }
    .cc-edit { --tone: var(--text-muted); border-style: dashed; background: transparent; }
    @media (max-width: 640px) {
      .cc-dock { grid-template-columns: 1fr 1fr; }
      .cc-txt small { display: none; }
      .cc-act { min-height: 60px; padding: 10px; }
      .cc-ico { width: 38px; height: 38px; }
      .cc-ask { min-width: 100%; }
    }
  `],
})
export class CommandCenterComponent {
  auth = inject(AuthService);
  theme = inject(ThemeService);
  palette = inject(CommandPaletteService);
  readonly subtitle = input<string>('');

  readonly today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  readonly greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  })();

  readonly firstName = computed(() => this.auth.user()?.firstName || this.auth.userName().split(' ')[0] || 'there');

  readonly actions = computed<QuickAction[]>(() => {
    const allowed = (a?: QuickAction): a is QuickAction =>
      !!a && a.permission.split('|').some(x => this.auth.hasPermission(x)) && this.theme.isModuleVisible(a.route);
    const chosen = this.theme.effective().quickActions.map(id => QUICK_ACTIONS.find(a => a.id === id)).filter(allowed);
    // Roles that can't use the school's picks still get something useful.
    return chosen.length ? chosen.slice(0, 8) : QUICK_ACTIONS.filter(allowed).slice(0, 6);
  });
}
