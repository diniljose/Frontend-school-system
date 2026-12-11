import { Component, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { NAV_GROUPS } from '../../core/constants';
import { QUICK_ACTIONS, QuickAction } from '../../core/constants/quick-actions';
import {
  SchoolBranding, BRAND_PRESETS, BrandPreset, FONT_OPTIONS, mergeBranding, DEFAULT_BRANDING,
} from '../../core/theme/branding.model';
import { IconComponent } from '../../shared/components/icon.component';
import { ReportShellComponent } from '../../shared/components/report-shell.component';

type Tab = 'looks' | 'identity' | 'colors' | 'layout' | 'actions' | 'modules' | 'reports';

const PROTECTED_MODULES = new Set(['dashboard', 'settings']);

@Component({
  selector: 'app-branding-studio',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, ReportShellComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>Branding Studio</h1>
        <p>Make the portal look and work the way your school wants. Changes preview live across the whole app.</p>
      </div>
      <div class="header-actions">
        <button class="btn btn-ghost" (click)="restoreDefaults()" title="Back to the original look">
          <app-icon name="rotate-ccw" [size]="16" /> Defaults
        </button>
      </div>
    </div>

    <div class="studio">
      <!-- Tabs -->
      <nav class="tabs-v" aria-label="Studio sections">
        @for (t of tabs; track t.key) {
          <button [class.active]="tab() === t.key" (click)="tab.set(t.key)">
            <span class="tv-ico"><app-icon [name]="t.icon" [size]="18" /></span>
            <span class="tv-txt"><strong>{{ t.label }}</strong><small>{{ t.hint }}</small></span>
          </button>
        }
      </nav>

      <!-- Panel -->
      <section class="panel card au-rise" [attr.data-tab]="tab()">
        @switch (tab()) {

          @case ('looks') {
            <h3>One-click looks</h3>
            <p class="muted">Start from a designed theme, then fine-tune anything.</p>
            <div class="presets">
              @for (p of presets; track p.key) {
                <button class="preset" [class.active]="d().preset === p.key" (click)="applyPreset(p)">
                  <span class="swatch" [style.background]="swatch(p)">
                    <span class="sw-card"><i [style.background]="p.values.primary"></i><i [style.background]="p.values.accent"></i></span>
                  </span>
                  <span class="p-name">{{ p.name }} @if (d().preset === p.key) { <app-icon name="check-circle" [size]="16" /> }</span>
                  <span class="p-desc">{{ p.description }}</span>
                </button>
              }
            </div>
          }

          @case ('identity') {
            <h3>School identity</h3>
            <div class="row-2">
              <div class="form-group">
                <label>Display name</label>
                <input class="form-input" [ngModel]="d().displayName" (ngModelChange)="set('displayName', $event)" placeholder="Shown in the sidebar, reports and browser tab" maxlength="80" />
              </div>
              <div class="form-group">
                <label>Tagline</label>
                <input class="form-input" [ngModel]="d().tagline" (ngModelChange)="set('tagline', $event)" placeholder="e.g. Learn · Lead · Inspire" maxlength="120" />
              </div>
            </div>
            <div class="logo-row">
              <div class="logo-box" [class.has]="d().logoUrl">
                @if (d().logoUrl) { <img [src]="d().logoUrl" alt="Logo preview" /> } @else { <app-icon name="image" [size]="28" /> }
              </div>
              <div class="logo-actions">
                <strong>School logo</strong>
                <small>PNG, JPG, SVG or WebP. We resize it automatically. Used in the sidebar, reports and as the browser icon.</small>
                <div class="btns">
                  <label class="btn btn-secondary btn-sm"><app-icon name="upload" [size]="15" /> Upload logo
                    <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" (change)="onLogo($event)" hidden />
                  </label>
                  @if (d().logoUrl) { <button class="btn btn-ghost btn-sm" (click)="set('logoUrl', '')"><app-icon name="trash" [size]="15" /> Remove</button> }
                </div>
              </div>
            </div>
            <div class="form-group">
              <label>Login page welcome</label>
              <input class="form-input" [ngModel]="d().loginWelcome" (ngModelChange)="set('loginWelcome', $event)" maxlength="80" />
            </div>
            @if (loginLink()) {
              <div class="tip">
                <app-icon name="globe" [size]="18" />
                <div><strong>Your school's own login page</strong><small>Share this link so staff, parents and students see your brand before they sign in.</small>
                  <code>{{ loginLink() }}</code></div>
                <button class="btn btn-secondary btn-sm" (click)="copy(loginLink())"><app-icon name="copy" [size]="15" /> Copy</button>
              </div>
            }
          }

          @case ('colors') {
            <h3>Colours</h3>
            <div class="row-2">
              <div class="color-field">
                <label>Primary colour</label>
                <div class="cf"><input type="color" [ngModel]="d().primary" (ngModelChange)="set('primary', $event)" /><input class="form-input mono" [ngModel]="d().primary" (ngModelChange)="setHex('primary', $event)" maxlength="7" /></div>
              </div>
              <div class="color-field">
                <label>Accent colour</label>
                <div class="cf"><input type="color" [ngModel]="d().accent" (ngModelChange)="set('accent', $event)" /><input class="form-input mono" [ngModel]="d().accent" (ngModelChange)="setHex('accent', $event)" maxlength="7" /></div>
              </div>
            </div>
            <div class="quick-swatches">
              @for (c of swatches; track c[0]) {
                <button class="qs" [style.background]="'linear-gradient(135deg,' + c[0] + ' 50%,' + c[1] + ' 50%)'" (click)="set('primary', c[0]); set('accent', c[1])" [title]="c[0] + ' / ' + c[1]"></button>
              }
            </div>
            @if (contrastWarning()) {
              <div class="warn"><app-icon name="alert" [size]="16" /> This primary colour is very light; text on buttons will switch to dark automatically.</div>
            }
            <details class="adv">
              <summary>Status colours</summary>
              <div class="row-3">
                @for (k of statusKeys; track k.key) {
                  <div class="color-field"><label>{{ k.label }}</label>
                    <div class="cf"><input type="color" [ngModel]="$any(d())[k.key]" (ngModelChange)="set(k.key, $event)" /><input class="form-input mono" [ngModel]="$any(d())[k.key]" (ngModelChange)="setHex(k.key, $event)" maxlength="7" /></div>
                  </div>
                }
              </div>
            </details>

            <h3 class="mt">Light & dark</h3>
            <div class="line">
              <div><strong>Default appearance</strong><small>What everyone sees first</small></div>
              <div class="seg">
                <button [class.active]="d().mode === 'light'" (click)="set('mode', 'light')"><app-icon name="sun" [size]="14" />Light</button>
                <button [class.active]="d().mode === 'dark'" (click)="set('mode', 'dark')"><app-icon name="moon" [size]="14" />Dark</button>
                <button [class.active]="d().mode === 'system'" (click)="set('mode', 'system')"><app-icon name="monitor" [size]="14" />Auto</button>
              </div>
            </div>
            <div class="line">
              <div><strong>Let people switch</strong><small>Show the light/dark toggle to everyone</small></div>
              <label class="switch"><input class="switch-input" type="checkbox" [ngModel]="d().allowUserMode" (ngModelChange)="set('allowUserMode', $event)" /><span></span></label>
            </div>

            <h3 class="mt">Typography</h3>
            <div class="row-2">
              <div class="form-group"><label>Body font</label>
                <select class="form-select" [ngModel]="d().fontFamily" (ngModelChange)="set('fontFamily', $event)">
                  @for (f of fonts; track f) { <option [value]="f">{{ f }}</option> }
                </select>
              </div>
              <div class="form-group"><label>Heading font</label>
                <select class="form-select" [ngModel]="d().headingFont" (ngModelChange)="set('headingFont', $event)">
                  @for (f of fonts; track f) { <option [value]="f">{{ f }}</option> }
                </select>
              </div>
            </div>
            <div class="font-sample" [style.fontFamily]="d().fontFamily">
              <strong [style.fontFamily]="d().headingFont">The quick brown fox — 12,480 students</strong>
              <span>Attendance today is 94.2%. Fees collected this term: 81.5%.</span>
            </div>
            <div class="line">
              <div><strong>Text size</strong><small>{{ d().fontScale }}% — larger is easier to read</small></div>
              <input type="range" min="90" max="115" step="5" [ngModel]="d().fontScale" (ngModelChange)="set('fontScale', +$event)" class="range" />
            </div>
          }

          @case ('layout') {
            <h3>Shape & spacing</h3>
            <div class="line">
              <div><strong>Corners</strong><small>From crisp to friendly</small></div>
              <div class="seg">
                @for (r of radii; track r) { <button [class.active]="d().radius === r" (click)="set('radius', r)">{{ r | titlecase }}</button> }
              </div>
            </div>
            <div class="line">
              <div><strong>Density</strong><small>Compact fits more rows on screen</small></div>
              <div class="seg">
                @for (r of densities; track r) { <button [class.active]="d().density === r" (click)="set('density', r)">{{ r | titlecase }}</button> }
              </div>
            </div>
            <div class="line">
              <div><strong>Glass effect</strong><small>{{ d().glass }}% translucency & blur</small></div>
              <input type="range" min="0" max="100" step="5" [ngModel]="d().glass" (ngModelChange)="set('glass', +$event)" class="range" />
            </div>
            <div class="line">
              <div><strong>Animations</strong><small>Turn off for slower devices</small></div>
              <label class="switch"><input class="switch-input" type="checkbox" [ngModel]="d().animations" (ngModelChange)="set('animations', $event)" /><span></span></label>
            </div>

            <h3 class="mt">Background</h3>
            <div class="tiles">
              @for (b of backgrounds; track b.key) {
                <button class="tile" [class.active]="d().background === b.key" (click)="set('background', b.key)">
                  <span class="tile-art bg-{{ b.key }}"></span><strong>{{ b.label }}</strong>
                </button>
              }
            </div>

            <h3 class="mt">Navigation</h3>
            <div class="tiles">
              @for (s of sidebars; track s.key) {
                <button class="tile" [class.active]="d().sidebarStyle === s.key" (click)="set('sidebarStyle', s.key)">
                  <span class="tile-art sb-{{ s.key }}"><i></i></span><strong>{{ s.label }}</strong>
                </button>
              }
            </div>
            <div class="line">
              <div><strong>Start with a slim sidebar</strong><small>Icons only, more room for content</small></div>
              <label class="switch"><input class="switch-input" type="checkbox" [ngModel]="d().navLayout === 'rail'" (ngModelChange)="set('navLayout', $event ? 'rail' : 'sidebar')" /><span></span></label>
            </div>
            <div class="line">
              <div><strong>Rows per page</strong><small>Default for long lists</small></div>
              <div class="seg">
                @for (n of pageSizes; track n) { <button [class.active]="d().defaultPageSize === n" (click)="set('defaultPageSize', n)">{{ n }}</button> }
              </div>
            </div>
          }

          @case ('actions') {
            <h3>Quick actions</h3>
            <p class="muted">These appear as one-click buttons on everyone's dashboard. People only see the ones their role allows. Pick up to 12 and set the order.</p>
            <div class="qa-list">
              @for (a of chosenActions(); track a.id; let i = $index; let last = $last) {
                <div class="qa chosen" [ngClass]="'tone-' + a.tone">
                  <span class="qa-ico tone-chip"><app-icon [name]="a.icon" [size]="18" /></span>
                  <span class="qa-txt"><strong>{{ a.label }}</strong><small>{{ a.hint }}</small></span>
                  <button class="btn btn-ghost btn-sm btn-icon" [disabled]="i === 0" (click)="moveAction(i, -1)" aria-label="Move up"><app-icon name="chevron-down" [size]="16" style="transform: rotate(180deg)" /></button>
                  <button class="btn btn-ghost btn-sm btn-icon" [disabled]="last" (click)="moveAction(i, 1)" aria-label="Move down"><app-icon name="chevron-down" [size]="16" /></button>
                  <button class="btn btn-ghost btn-sm btn-icon" (click)="toggleAction(a.id)" [disabled]="chosenActions().length === 1" aria-label="Remove"><app-icon name="x" [size]="16" /></button>
                </div>
              }
            </div>
            <div class="sub">Available</div>
            <div class="qa-grid">
              @for (a of availableActions(); track a.id) {
                <button class="qa add" [ngClass]="'tone-' + a.tone" (click)="toggleAction(a.id)" [disabled]="d().quickActions.length >= 12">
                  <span class="qa-ico tone-chip"><app-icon [name]="a.icon" [size]="18" /></span>
                  <span class="qa-txt"><strong>{{ a.label }}</strong><small>{{ a.hint }}</small></span>
                  <app-icon name="plus" [size]="16" />
                </button>
              }
            </div>
          }

          @case ('modules') {
            <h3>Modules</h3>
            <p class="muted">Hide features your school doesn't use. They disappear from menus, search and quick actions for everyone. Permissions still apply to what stays visible.</p>
            @for (g of moduleGroups; track g.id) {
              <div class="mod-group">
                <div class="sub">{{ g.label }}</div>
                @for (m of g.items; track m.key) {
                  <div class="line">
                    <div class="mod"><app-icon [name]="m.icon" [size]="18" /><strong>{{ m.label }}</strong></div>
                    <label class="switch"><input class="switch-input" type="checkbox" [ngModel]="!isHidden(m.key)" (ngModelChange)="toggleModule(m.key)" /><span></span></label>
                  </div>
                }
              </div>
            }
          }

          @case ('reports') {
            <h3>Reports & printing</h3>
            <div class="line">
              <div><strong>Letterhead style</strong><small>Top of every printed document</small></div>
              <div class="seg">
                <button [class.active]="d().report.headerStyle === 'band'" (click)="setReport('headerStyle', 'band')">Colour band</button>
                <button [class.active]="d().report.headerStyle === 'classic'" (click)="setReport('headerStyle', 'classic')">Classic</button>
                <button [class.active]="d().report.headerStyle === 'minimal'" (click)="setReport('headerStyle', 'minimal')">Minimal</button>
              </div>
            </div>
            <div class="line"><div><strong>Show logo</strong></div><label class="switch"><input class="switch-input" type="checkbox" [ngModel]="d().report.showLogo" (ngModelChange)="setReport('showLogo', $event)" /><span></span></label></div>
            <div class="line"><div><strong>Watermark</strong><small>Faint logo behind content</small></div><label class="switch"><input class="switch-input" type="checkbox" [ngModel]="d().report.watermark" (ngModelChange)="setReport('watermark', $event)" /><span></span></label></div>
            <div class="line"><div><strong>Print date & time</strong></div><label class="switch"><input class="switch-input" type="checkbox" [ngModel]="d().report.showGeneratedOn" (ngModelChange)="setReport('showGeneratedOn', $event)" /><span></span></label></div>
            <div class="line">
              <div><strong>Paper</strong></div>
              <div class="seg"><button [class.active]="d().report.paper === 'A4'" (click)="setReport('paper', 'A4')">A4</button><button [class.active]="d().report.paper === 'Letter'" (click)="setReport('paper', 'Letter')">Letter</button></div>
            </div>
            <div class="form-group">
              <label>Signature lines (up to 4)</label>
              <div class="chips">
                @for (s of d().report.signatures; track s; let i = $index) {
                  <span class="chip active">{{ s }} <button (click)="removeSignature(i)" aria-label="Remove"><app-icon name="x" [size]="13" /></button></span>
                }
                @if (d().report.signatures.length < 4) {
                  <input class="form-input sig-input" #sig placeholder="Add, e.g. Principal" (keydown.enter)="addSignature(sig.value); sig.value=''" maxlength="40" />
                }
              </div>
            </div>
            <div class="form-group">
              <label>Footer note</label>
              <input class="form-input" [ngModel]="d().report.footerText" (ngModelChange)="setReport('footerText', $event)" maxlength="240" />
            </div>
            <div class="sub">Preview</div>
            <app-report-shell title="Report Card" subtitle="Term 1 · 2026-27" [toolbar]="false" [compact]="true"
              [meta]="[{label:'Student', value:'Omar Haddad'}, {label:'Class', value:'Grade 8 · B'}, {label:'Roll no.', value: 14}]">
              <table><thead><tr><th>Subject</th><th>Marks</th><th>Grade</th></tr></thead>
                <tbody><tr><td>Mathematics</td><td>92 / 100</td><td>A+</td></tr><tr><td>Science</td><td>88 / 100</td><td>A</td></tr><tr><td>English</td><td>81 / 100</td><td>A</td></tr></tbody></table>
            </app-report-shell>
          }
        }
      </section>

      <!-- Live preview -->
      <aside class="preview no-print" aria-label="Live preview">
        <div class="pv-label"><span class="dot"></span> Live preview</div>
        <div class="pv-app">
          <div class="pv-side">
            <div class="pv-brand"><span class="pv-mark">@if (d().logoUrl) { <img [src]="d().logoUrl" alt="" /> } @else { {{ initials() }} }</span>
              <span><strong>{{ d().displayName || theme.schoolName() }}</strong><small>{{ d().tagline }}</small></span></div>
            <span class="pv-nav active"><app-icon name="dashboard" [size]="14" />Dashboard</span>
            <span class="pv-nav"><app-icon name="students" [size]="14" />Students</span>
            <span class="pv-nav"><app-icon name="attendance" [size]="14" />Attendance</span>
            <span class="pv-nav"><app-icon name="fees" [size]="14" />Fees</span>
          </div>
          <div class="pv-main">
            <div class="pv-card stat"><small>Students</small><strong>12,480</strong><span class="badge badge-success">+4.1%</span></div>
            <div class="pv-card stat"><small>Attendance</small><strong>94.2%</strong><span class="badge badge-info">Today</span></div>
            <div class="pv-card wide">
              <div class="pv-row"><strong>Omar Haddad</strong><span class="badge badge-success">Present</span></div>
              <div class="pv-row"><strong>Lina Farah</strong><span class="badge badge-warning">Late</span></div>
              <div class="pv-btns"><button class="btn btn-primary btn-sm">Save</button><button class="btn btn-secondary btn-sm">Cancel</button></div>
            </div>
          </div>
        </div>
        <p class="pv-note">The whole app is already showing your changes. Save to apply them for everyone at your school.</p>
      </aside>
    </div>

    <!-- Sticky save bar -->
    @if (dirty()) {
      <div class="savebar glass au-rise no-print" role="region" aria-label="Unsaved changes">
        <span><app-icon name="info" [size]="17" /> You have unsaved changes</span>
        <div>
          <button class="btn btn-ghost" (click)="discard()">Discard</button>
          <button class="btn btn-primary" (click)="save()" [disabled]="theme.saving()">
            <app-icon name="save" [size]="16" /> {{ theme.saving() ? 'Saving…' : 'Save for everyone' }}
          </button>
        </div>
      </div>
    }
  `,
  styles: [`
    :host { display: block; padding-bottom: 90px; }
    .studio { display: grid; grid-template-columns: 240px minmax(0, 1fr) 320px; gap: 20px; align-items: start; }
    .tabs-v { display: flex; flex-direction: column; gap: 4px; position: sticky; top: calc(var(--header-height) + 16px); }
    .tabs-v button {
      display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: var(--radius-md); border: 1px solid transparent;
      background: none; text-align: left; color: var(--text-secondary); cursor: pointer; transition: all var(--transition-fast);
    }
    .tabs-v button:hover { background: var(--bg-surface-hover); }
    .tabs-v button.active { background: var(--bg-surface); border-color: var(--border-color); box-shadow: var(--shadow-sm); color: var(--text-primary); }
    .tv-ico { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; background: var(--bg-muted); flex-shrink: 0; }
    .tabs-v button.active .tv-ico { background: var(--brand-soft); color: var(--brand); }
    .tv-txt { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
    .tv-txt strong { font-size: 13.5px; }
    .tv-txt small { font-size: 11.5px; color: var(--text-muted); }

    .panel { padding: 24px; min-height: 480px; }
    .panel h3 { font-size: 16px; font-weight: 800; margin: 0 0 4px; }
    .panel h3.mt { margin-top: 26px; }
    .muted { color: var(--text-muted); font-size: 13.5px; margin: 0 0 16px; }
    .sub { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); margin: 20px 0 8px; }
    .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 14px 0; }
    .row-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 12px; }
    .line { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 0; border-bottom: 1px solid var(--border-light); }
    .line > div:first-child { display: flex; flex-direction: column; min-width: 0; }
    .line strong { font-size: 14px; }
    .line small { font-size: 12px; color: var(--text-muted); }
    .range { width: 200px; accent-color: var(--brand); }

    .presets { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; }
    .preset {
      display: flex; flex-direction: column; gap: 4px; padding: 8px 8px 12px; text-align: left; cursor: pointer;
      border-radius: var(--radius-lg); border: 1.5px solid var(--border-color); background: var(--bg-input);
      transition: all var(--transition-base) var(--ease-out);
    }
    .preset:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); }
    .preset.active { border-color: var(--brand); box-shadow: 0 0 0 4px var(--brand-ring); }
    .swatch { height: 86px; border-radius: calc(var(--radius-lg) - 4px); position: relative; overflow: hidden; margin-bottom: 6px; }
    .sw-card { position: absolute; left: 12px; bottom: 12px; display: flex; gap: 6px; padding: 6px; border-radius: 10px; background: rgb(255 255 255 / .8); backdrop-filter: blur(6px); }
    .sw-card i { width: 22px; height: 14px; border-radius: 4px; display: block; }
    .p-name { display: flex; align-items: center; justify-content: space-between; font-weight: 700; font-size: 14px; color: var(--text-primary); padding: 0 4px; }
    .p-name app-icon { color: var(--brand); }
    .p-desc { font-size: 12px; color: var(--text-muted); padding: 0 4px; }

    .logo-row { display: flex; gap: 16px; align-items: center; padding: 14px; margin: 6px 0 14px; border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); }
    .logo-box { width: 84px; height: 84px; border-radius: 18px; display: grid; place-items: center; background: var(--bg-muted); color: var(--text-muted); overflow: hidden; flex-shrink: 0; }
    .logo-box.has { background: #fff; box-shadow: var(--shadow-sm); }
    .logo-box img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .logo-actions { display: flex; flex-direction: column; gap: 4px; }
    .logo-actions small { color: var(--text-muted); font-size: 12px; }
    .btns { display: flex; gap: 8px; margin-top: 6px; }
    .btns label { cursor: pointer; }
    .tip { display: flex; gap: 12px; align-items: flex-start; padding: 14px; border-radius: var(--radius-lg); background: var(--brand-softer); border: 1px solid color-mix(in srgb, var(--brand) 18%, transparent); color: var(--brand); margin-top: 12px; }
    .tip div { flex: 1; display: flex; flex-direction: column; gap: 2px; color: var(--text-primary); min-width: 0; }
    .tip small { color: var(--text-muted); }
    .tip code { font-size: 12px; margin-top: 6px; padding: 6px 8px; border-radius: 6px; background: var(--bg-input); border: 1px solid var(--border-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .color-field label { font-size: 12px; font-weight: 600; color: var(--text-secondary); display: block; margin-bottom: 6px; }
    .cf { display: flex; gap: 8px; }
    .cf input[type=color] { width: var(--control-h); height: var(--control-h); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 3px; background: var(--bg-input); cursor: pointer; }
    .mono { font-family: var(--font-mono); text-transform: uppercase; }
    .quick-swatches { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 8px; }
    .qs { width: 30px; height: 30px; border-radius: 50%; border: 2px solid var(--bg-surface-solid); box-shadow: 0 0 0 1px var(--border-color); cursor: pointer; transition: transform var(--transition-fast); }
    .qs:hover { transform: scale(1.12); }
    .warn { display: flex; align-items: center; gap: 8px; font-size: 12.5px; padding: 8px 10px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--warning-base) 12%, transparent); color: color-mix(in srgb, var(--warning-base) 70%, var(--text-primary)); }
    .adv { margin-top: 12px; }
    .adv summary { cursor: pointer; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
    .font-sample { padding: 14px; border-radius: var(--radius-lg); background: var(--bg-muted); display: flex; flex-direction: column; gap: 4px; }
    .font-sample strong { font-size: 18px; }
    .font-sample span { color: var(--text-secondary); font-size: 14px; }

    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 10px; margin-top: 10px; }
    .tile { display: flex; flex-direction: column; gap: 8px; padding: 8px 8px 10px; border-radius: var(--radius-lg); border: 1.5px solid var(--border-color); background: var(--bg-input); cursor: pointer; font-size: 13px; color: var(--text-primary); }
    .tile.active { border-color: var(--brand); box-shadow: 0 0 0 4px var(--brand-ring); }
    .tile-art { height: 62px; border-radius: calc(var(--radius-lg) - 4px); background: var(--bg-body); position: relative; overflow: hidden; border: 1px solid var(--border-light); }
    .bg-aurora { background: radial-gradient(80% 90% at 100% 0, color-mix(in srgb, var(--brand) 40%, transparent), transparent 60%), radial-gradient(70% 80% at 0 100%, color-mix(in srgb, var(--brand-2) 35%, transparent), transparent 60%), var(--bg-body); }
    .bg-mesh { background: radial-gradient(at 10% 10%, color-mix(in srgb, var(--brand) 40%, transparent), transparent 50%), radial-gradient(at 90% 20%, color-mix(in srgb, var(--brand-2) 35%, transparent), transparent 45%), radial-gradient(at 60% 100%, color-mix(in srgb, var(--brand) 35%, transparent), transparent 50%), var(--bg-body); }
    .bg-grid { background-image: linear-gradient(color-mix(in srgb, var(--brand) 22%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--brand) 22%, transparent) 1px, transparent 1px); background-size: 12px 12px; }
    .bg-plain { background: var(--bg-body); }
    .tile-art i { position: absolute; left: 0; top: 0; bottom: 0; width: 34%; }
    .sb-glass i { background: color-mix(in srgb, var(--bg-surface-solid) 60%, transparent); backdrop-filter: blur(4px); border-right: 1px solid var(--border-color); }
    .sb-glass { background: radial-gradient(at 0 0, color-mix(in srgb, var(--brand) 35%, transparent), transparent 70%), var(--bg-body); }
    .sb-solid i { background: var(--bg-surface-solid); border-right: 1px solid var(--border-color); }
    .sb-brand i { background: linear-gradient(180deg, var(--brand-700), var(--brand)); }

    .qa-list { display: flex; flex-direction: column; gap: 6px; }
    .qa-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
    .qa { display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 10px; border-radius: var(--radius-md); border: 1px solid var(--border-color); background: var(--bg-input); text-align: left; color: var(--text-primary); }
    .qa.chosen { box-shadow: var(--shadow-xs); }
    .qa.add { cursor: pointer; border-style: dashed; }
    .qa.add:hover:not(:disabled) { border-color: var(--brand); border-style: solid; }
    .qa.add > app-icon { color: var(--text-muted); margin-left: auto; }
    .qa-ico { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; flex-shrink: 0; }
    .qa-txt { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
    .qa-txt strong { font-size: 13.5px; }
    .qa-txt small { font-size: 11.5px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .mod { display: flex !important; flex-direction: row !important; align-items: center; gap: 10px; color: var(--text-secondary); }
    .mod strong { color: var(--text-primary); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .chip button { border: 0; background: none; color: inherit; display: grid; place-items: center; padding: 0; cursor: pointer; }
    .sig-input { width: 200px; height: 30px; border-radius: 99px; }

    .preview { position: sticky; top: calc(var(--header-height) + 16px); }
    .pv-label { display: flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); margin-bottom: 10px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--success-base); animation: au-pulse 2s infinite; }
    .pv-app { display: grid; grid-template-columns: 110px 1fr; height: 300px; border-radius: var(--radius-xl); overflow: hidden; border: 1px solid var(--border-color); box-shadow: var(--shadow-lg); background: var(--bg-body); position: relative; }
    .pv-app::before { content: ''; position: absolute; inset: 0; background: radial-gradient(70% 60% at 100% 0, color-mix(in srgb, var(--brand) 18%, transparent), transparent 60%), radial-gradient(60% 50% at 0 100%, color-mix(in srgb, var(--brand-2) 12%, transparent), transparent 60%); }
    .pv-side { position: relative; padding: 10px 8px; display: flex; flex-direction: column; gap: 4px; background: var(--bg-sidebar); border-right: 1px solid var(--border-color); backdrop-filter: blur(var(--glass-blur)); }
    :host-context([data-sidebar='brand']) .pv-side { background: linear-gradient(180deg, var(--brand-700), color-mix(in srgb, var(--brand) 55%, #041014)); color: #fff; --text-primary: #fff; --text-secondary: rgb(255 255 255 / .75); --text-muted: rgb(255 255 255 / .6); }
    :host-context([data-sidebar='solid']) .pv-side { background: var(--bg-surface-solid); }
    .pv-brand { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; min-width: 0; }
    .pv-brand > span:last-child { display: flex; flex-direction: column; min-width: 0; line-height: 1.1; }
    .pv-brand strong { font-size: 9.5px; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pv-brand small { font-size: 7.5px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pv-mark { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; flex-shrink: 0; overflow: hidden; background: var(--grad-brand-accent); color: var(--on-brand); font-size: 8px; font-weight: 800; }
    .pv-mark img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
    .pv-nav { display: flex; align-items: center; gap: 6px; font-size: 9.5px; font-weight: 600; padding: 5px 6px; border-radius: var(--radius-xs); color: var(--text-secondary); }
    .pv-nav.active { background: var(--brand-soft); color: var(--text-primary); }
    .pv-nav.active app-icon { color: var(--brand); }
    .pv-main { position: relative; padding: 10px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-content: start; }
    .pv-card { background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 8px; display: flex; flex-direction: column; gap: 3px; box-shadow: var(--shadow-sm); backdrop-filter: blur(var(--glass-blur)); }
    .pv-card small { font-size: 8.5px; color: var(--text-muted); }
    .pv-card strong { font-size: 15px; font-family: var(--font-heading); }
    .pv-card .badge { font-size: 8px; padding: 1px 6px; width: fit-content; }
    .pv-card.wide { grid-column: 1 / -1; gap: 6px; }
    .pv-row { display: flex; justify-content: space-between; align-items: center; font-size: 10px; padding: 3px 0; border-bottom: 1px solid var(--border-light); }
    .pv-row strong { font-size: 10px; }
    .pv-btns { display: flex; gap: 6px; margin-top: 4px; }
    .pv-btns .btn { height: 24px; font-size: 10px; padding: 0 10px; }
    .pv-note { font-size: 12px; color: var(--text-muted); margin-top: 10px; line-height: 1.5; }

    .savebar {
      position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 45; width: min(640px, calc(100vw - 32px));
      display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 10px 10px 18px; border-radius: 99px;
    }
    .savebar > span { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14px; }
    .savebar > div { display: flex; gap: 6px; }
    .savebar .btn { border-radius: 99px; }

    @media (max-width: 1280px) { .studio { grid-template-columns: 220px minmax(0, 1fr); } .preview { display: none; } }
    @media (max-width: 860px) {
      .studio { grid-template-columns: 1fr; }
      .tabs-v { position: static; flex-direction: row; overflow-x: auto; padding-bottom: 4px; }
      .tabs-v button { flex-shrink: 0; }
      .tv-txt small { display: none; }
      .row-2, .row-3 { grid-template-columns: 1fr; }
      .line { flex-wrap: wrap; }
      .savebar { bottom: 90px; border-radius: var(--radius-xl); }
      .savebar > span { display: none; }
      .savebar > div { width: 100%; justify-content: flex-end; }
    }
  `],
})
export class BrandingStudioComponent implements OnInit, OnDestroy {
  theme = inject(ThemeService);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);

  readonly tabs: { key: Tab; label: string; hint: string; icon: string }[] = [
    { key: 'looks', label: 'Looks', hint: 'One-click themes', icon: 'sparkles' },
    { key: 'identity', label: 'Identity', hint: 'Name, logo, login', icon: 'school' },
    { key: 'colors', label: 'Colours & type', hint: 'Palette, fonts, mode', icon: 'palette' },
    { key: 'layout', label: 'Layout', hint: 'Shape, density, glass', icon: 'layout' },
    { key: 'actions', label: 'Quick actions', hint: 'Dashboard shortcuts', icon: 'zap' },
    { key: 'modules', label: 'Modules', hint: 'Show or hide features', icon: 'layers' },
    { key: 'reports', label: 'Reports', hint: 'Letterhead & print', icon: 'printer' },
  ];
  readonly tab = signal<Tab>('looks');

  readonly presets = BRAND_PRESETS;
  readonly fonts = FONT_OPTIONS;
  readonly radii = ['sharp', 'soft', 'round'] as const;
  readonly densities = ['compact', 'comfortable', 'spacious'] as const;
  readonly pageSizes = [10, 25, 50, 100];
  readonly statusKeys = [
    { key: 'success', label: 'Success' }, { key: 'warning', label: 'Warning' }, { key: 'danger', label: 'Danger' },
  ] as const;
  readonly backgrounds = [
    { key: 'aurora', label: 'Aurora' }, { key: 'mesh', label: 'Mesh' }, { key: 'grid', label: 'Blueprint' }, { key: 'plain', label: 'Plain' },
  ] as const;
  readonly sidebars = [
    { key: 'glass', label: 'Glass' }, { key: 'solid', label: 'Solid' }, { key: 'brand', label: 'Brand colour' },
  ] as const;
  readonly swatches: [string, string][] = [
    ['#0faaa1', '#f28b5b'], ['#3b6cf6', '#22d3ee'], ['#7c4dff', '#ff7ab6'], ['#10a36b', '#f5b83d'],
    ['#ef6a4c', '#ffb547'], ['#1f4e79', '#b8860b'], ['#0f766e', '#a3e635'], ['#be185d', '#fbbf24'], ['#475569', '#0ea5e9'],
  ];

  /** Working copy — every change here previews instantly across the app. */
  readonly d = signal<SchoolBranding>(mergeBranding(this.theme.branding()));
  readonly dirty = computed(() => JSON.stringify(this.strip(this.d())) !== JSON.stringify(this.strip(this.theme.branding())));
  readonly initials = computed(() => (this.d().displayName || this.theme.schoolName()).split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase());
  readonly contrastWarning = computed(() => this.theme.readableOn(this.d().primary) !== '#ffffff');
  readonly loginLink = computed(() => {
    const code = this.theme.branding().school?.code || (this.auth.school() as any)?.schoolCode || (this.auth.school() as any)?.code;
    return code ? `${location.origin}${document.baseURI.replace(location.origin, '').replace(/\/$/, '')}/auth/login?school=${encodeURIComponent(code)}` : '';
  });

  readonly chosenActions = computed(() => this.d().quickActions.map(id => QUICK_ACTIONS.find(a => a.id === id)).filter((a): a is QuickAction => !!a));
  readonly availableActions = computed(() => QUICK_ACTIONS.filter(a => !this.d().quickActions.includes(a.id)));

  readonly moduleGroups = NAV_GROUPS
    .filter(g => g.id !== 'platform')
    .map(g => ({
      id: g.id, label: g.label,
      items: g.items
        .map(i => ({ key: i.route.replace(/^\//, '').split('/')[0], label: i.label, icon: i.icon }))
        .filter((m, idx, arr) => !PROTECTED_MODULES.has(m.key) && arr.findIndex(x => x.key === m.key) === idx),
    }))
    .filter(g => g.items.length);

  /** Until the person edits something, keep the working copy in sync with the server. */
  private touched = false;

  constructor() {
    effect(() => {
      const saved = this.theme.branding();
      if (!this.touched) untracked(() => this.d.set(mergeBranding(saved)));
    });
  }

  ngOnInit(): void {
    const t = this.route.snapshot.queryParamMap.get('tab') as Tab | null;
    if (t && this.tabs.some(x => x.key === t)) this.tab.set(t);
    this.theme.loadFromServer();
  }

  ngOnDestroy(): void { this.theme.endPreview(); }

  // ───── editing helpers ─────
  set<K extends keyof SchoolBranding>(key: K, value: SchoolBranding[K]): void {
    this.touched = true;
    this.d.update(b => ({ ...b, [key]: value, ...(this.isVisualKey(key) ? { preset: 'custom' } : {}) }));
    this.theme.preview(this.d());
  }
  setHex(key: keyof SchoolBranding, value: string): void {
    const v = (value || '').trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) this.set(key as any, v.toLowerCase() as any);
  }
  setReport<K extends keyof SchoolBranding['report']>(key: K, value: SchoolBranding['report'][K]): void {
    this.touched = true;
    this.d.update(b => ({ ...b, report: { ...b.report, [key]: value } }));
    this.theme.preview(this.d());
  }
  applyPreset(p: BrandPreset): void {
    this.touched = true;
    this.d.set(this.theme.applyPresetTo(this.d(), p));
    this.theme.preview(this.d());
  }
  swatch(p: BrandPreset): string {
    const a = p.values.primary, b = p.values.accent;
    const dark = p.values.mode === 'dark';
    return `radial-gradient(90% 120% at 100% 0, ${b}cc, transparent 55%), radial-gradient(90% 120% at 0 100%, ${a}, transparent 70%), ${dark ? '#0b1a22' : '#eef4f5'}`;
  }

  toggleAction(id: string): void {
    const cur = this.d().quickActions;
    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id].slice(0, 12);
    if (!next.length) return;
    this.set('quickActions', next);
  }
  moveAction(i: number, dir: -1 | 1): void {
    const arr = [...this.d().quickActions];
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    this.set('quickActions', arr);
  }

  isHidden(key: string): boolean { return this.d().hiddenModules.includes(key); }
  toggleModule(key: string): void {
    const cur = this.d().hiddenModules;
    this.set('hiddenModules', cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key]);
  }

  addSignature(v: string): void {
    const s = v.trim();
    if (!s || this.d().report.signatures.includes(s)) return;
    this.setReport('signatures', [...this.d().report.signatures, s].slice(0, 4));
  }
  removeSignature(i: number): void {
    this.setReport('signatures', this.d().report.signatures.filter((_, idx) => idx !== i));
  }

  async onLogo(e: Event): Promise<void> {
    const file = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { this.toast.error('Logo too large', 'Please choose an image under 5 MB'); return; }
    try {
      const url = await this.resizeImage(file, 320);
      this.set('logoUrl', url);
      this.set('faviconUrl', await this.resizeImage(file, 64));
    } catch {
      this.toast.error('Could not read image', 'Try a PNG or JPG file');
    }
  }

  /** Downscale on the client so the stored logo stays small (~20-60 KB). */
  private resizeImage(file: File, max: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        if (file.type === 'image/svg+xml') { resolve(String(reader.result)); return; }
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
          const ctx = c.getContext('2d')!;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png'));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  copy(text: string): void {
    navigator.clipboard?.writeText(text).then(() => this.toast.success('Link copied'));
  }

  // ───── persistence ─────
  save(): void {
    this.theme.save(this.d()).subscribe({
      next: (saved) => { this.touched = false; this.d.set(mergeBranding(saved)); this.toast.success('Branding saved', 'Everyone at your school now sees the new look'); },
      error: (err) => this.toast.error('Could not save', err?.error?.message?.toString?.() || 'Please try again'),
    });
  }
  discard(): void {
    this.touched = false;
    this.d.set(mergeBranding(this.theme.branding()));
    this.theme.endPreview();
  }
  restoreDefaults(): void {
    const keep = { displayName: this.d().displayName, logoUrl: this.d().logoUrl, faviconUrl: this.d().faviconUrl, tagline: this.d().tagline, school: this.d().school };
    this.touched = true;
    this.d.set(mergeBranding(DEFAULT_BRANDING, keep));
    this.theme.preview(this.d());
    this.toast.info('Default look restored', 'Save to apply it for everyone');
  }

  private isVisualKey(key: keyof SchoolBranding): boolean {
    return ['primary', 'accent', 'fontFamily', 'headingFont', 'radius', 'glass', 'background', 'sidebarStyle'].includes(key as string);
  }
  private strip(b: SchoolBranding): Partial<SchoolBranding> {
    const { school, version, ...rest } = b as any;
    return rest;
  }
}
