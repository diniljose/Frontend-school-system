import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { ApiService } from '../../core/services/api.service';
import { THEME_PRESETS } from '../../core/constants';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { BusFeatureService } from '../../core/services/bus-feature.service';

import { IconComponent } from '../../shared/components/icon.component';
@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [IconComponent, RouterLink, CommonModule, FormsModule, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ 'nav.settings' | translate }}</h1><p>Manage your account and preferences</p></div>
    </div>

    <div class="settings-layout">
      <div class="settings-nav">
        @for (tab of tabs; track tab.key) {
          <button class="settings-nav-item" [class.active]="activeTab() === tab.key" (click)="activeTab.set(tab.key)">
            <app-icon [name]="tab.icon" [size]="17" /> {{ tab.label }}
          </button>
        }
      </div>

      <div class="settings-content">
        @switch (activeTab()) {
          @case ('bus') {
            <div class="card animate-in">
              <h3><app-icon name="bus" [size]="18" class="h-ico" /> School bus attendance</h3>
              <p class="muted-note">Bus staff tap each child who gets on the bus, morning and evening. Families see it in their app,
                can say "I'll take them myself today", and are told when a child was not on the bus.</p>
              <div class="bus-switch">
                <label class="switch"><input type="checkbox" class="switch-input" id="bus-on" [(ngModel)]="bus.enabled" /><span></span></label>
                <label for="bus-on"><b>Use bus attendance</b><small class="muted-note">{{ bus.enabled ? 'On: staff can mark buses and families see it.' : 'Off: nobody sees it and no reminders are sent.' }}</small></label>
              </div>
              <div class="grid grid-2">
                <div class="form-group"><label for="bus-am">Morning bus time</label><input id="bus-am" type="time" class="form-input" [(ngModel)]="bus.morning" /></div>
                <div class="form-group"><label for="bus-pm">Evening bus time</label><input id="bus-pm" type="time" class="form-input" [(ngModel)]="bus.evening" /></div>
              </div>
              <small class="muted-note">If a bus is not marked an hour after its time, it shows on the dashboard and the people who mark buses get one reminder.
                To let someone mark the bus, give them the <b>Bus attendant</b> role in Staff (or add "Bus attendance" to their role).</small>
              <div class="bus-save"><button class="btn btn-primary" (click)="saveBus()" [disabled]="savingBus() || !busChanged() || !bus.morning || !bus.evening || bus.evening <= bus.morning">{{ savingBus() ? 'Saving…' : busChanged() ? 'Save' : 'No changes to save' }}</button></div>
              @if (bus.morning && bus.evening && bus.evening <= bus.morning) { <small class="field-error">The evening bus time must be later than the morning one.</small> }
            </div>
          }
          @case ('profile') {
            <div class="card animate-in">
              <h3><app-icon name="user" [size]="18" class="h-ico" /> Profile Settings</h3>
              <div class="profile-section">
                <div class="avatar-edit">
                  <div class="avatar-lg">{{ auth.userName().charAt(0) }}</div>
                </div>
                <div class="grid grid-2">
                  <div class="form-group"><label>First Name</label><input type="text" class="form-input" [(ngModel)]="profile.firstName" maxlength="50" /></div>
                  <div class="form-group"><label>Last Name</label><input type="text" class="form-input" [(ngModel)]="profile.lastName" maxlength="50" /></div>
                </div>
                <div class="form-group"><label>Sign-in email</label><input type="email" class="form-input" [value]="profile.email || ''" readonly aria-describedby="email-note" /><small id="email-note" class="muted-note">You sign in with this email, so it can't be changed here.</small></div>
                <div class="form-group"><label>Phone</label><input type="tel" class="form-input" [class.invalid]="profile.phone && !phoneOk(profile.phone)" [(ngModel)]="profile.phone" placeholder="e.g. 98765 43210" />@if (profile.phone && !phoneOk(profile.phone)) { <small class="field-error">Use 6 to 15 digits; spaces, + - ( ) are fine.</small> }</div>
                <button class="btn btn-primary" (click)="saveProfile()" [disabled]="savingProfile() || !profileChanged() || !(profile.firstName || '').trim() || (profile.phone && !phoneOk(profile.phone))">{{ savingProfile() ? 'Saving…' : profileChanged() ? 'Save changes' : 'No changes to save' }}</button>
              </div>
            </div>
          }
          @case ('security') {
            <div class="card animate-in">
              <h3><app-icon name="shield" [size]="18" class="h-ico" /> Security</h3>
              <form (ngSubmit)="changePassword()">
                <div class="form-group"><label>Current Password</label><input type="password" class="form-input" [(ngModel)]="passwords.current" name="current" required /></div>
                <div class="form-group"><label>New Password</label><input type="password" class="form-input" [(ngModel)]="passwords.newPassword" name="new" required minlength="8" /></div>
                <div class="form-group"><label>Confirm New Password</label><input type="password" class="form-input" [(ngModel)]="passwords.confirm" name="confirm" required /></div>
                <button type="submit" class="btn btn-primary" [disabled]="passwords.newPassword !== passwords.confirm">Update Password</button>
              </form>
            </div>
          }
          @case ('appearance') {
            <div class="card animate-in">
              <h3><app-icon name="palette" [size]="18" class="h-ico" /> Appearance</h3>
              @if (auth.hasPermission('settings:update')) {
                <a class="studio-cta" routerLink="/settings/branding">
                  <span class="cta-art"></span>
                  <span class="cta-text"><strong>Open Branding Studio</strong><small>Logo, colours, fonts, layout, quick actions, modules and report letterhead for your whole school.</small></span>
                  <app-icon name="arrow-right" [size]="18" />
                </a>
              }
              @if (themeService.effective().allowUserMode) {
                <div class="setting-item">
                  <div><h4>My theme</h4><p>Only changes how the portal looks for you</p></div>
                  <div class="seg">
                    <button [class.active]="themeService.mode() === 'light'" (click)="themeService.setMode('light')"><app-icon name="sun" [size]="14" /> Light</button>
                    <button [class.active]="themeService.mode() === 'dark'" (click)="themeService.setMode('dark')"><app-icon name="moon" [size]="14" /> Dark</button>
                    <button [class.active]="themeService.mode() === 'system'" (click)="themeService.setMode('system')"><app-icon name="monitor" [size]="14" /> Auto</button>
                  </div>
                </div>
              } @else {
                <p class="muted-note">Your school has set a fixed appearance.</p>
              }
            </div>
          }
        }
      </div>
    </div>
  `,
  styles: [`
    .bus-switch { display: flex; align-items: center; gap: 12px; margin: 14px 0 16px; }
    .bus-switch > label:last-child { cursor: pointer; } .bus-switch b { display: block; } .bus-switch small { display: block; }
    .bus-save { margin-top: 14px; }

    .muted-note { display: block; font-size: 12px; color: var(--text-muted); margin-top: 4px; }
    .studio-cta { display: flex; align-items: center; gap: 14px; padding: 14px; margin-bottom: 8px; border-radius: var(--radius-lg); text-decoration: none; color: var(--text-primary); border: 1px solid color-mix(in srgb, var(--brand) 25%, transparent); background: var(--brand-softer); transition: all var(--transition-base); }
    .studio-cta:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); color: var(--text-primary); }
    .cta-art { width: 52px; height: 52px; border-radius: 14px; flex-shrink: 0; background: conic-gradient(from 200deg, var(--brand), var(--brand-2), var(--brand)); box-shadow: var(--shadow-glow); }
    .cta-text { flex: 1; display: flex; flex-direction: column; gap: 2px; }
    .cta-text small { color: var(--text-muted); font-size: 12.5px; }
    .muted-note { color: var(--text-muted); font-size: 13px; }
    .settings-layout { display: grid; grid-template-columns: 240px 1fr; gap: var(--space-6); }
    @media (max-width: 768px) { .settings-layout { grid-template-columns: 1fr; } }
    .settings-nav { display: flex; flex-direction: column; gap: var(--space-1); }
    .settings-nav-item { display: flex; align-items: center; gap: 10px;
      padding: var(--space-3) var(--space-4); text-align: left; border-radius: var(--radius-md);
      background: none; border: none; cursor: pointer; font-size: var(--text-sm); font-weight: 500;
      color: var(--text-secondary); transition: var(--transition-fast);
    }
    .settings-nav-item:hover { background: var(--surface-hover); color: var(--text-primary); }
    .settings-nav-item.active { background: var(--surface-hover); color: var(--primary); font-weight: 600; }
    .settings-content h3 { margin-bottom: var(--space-6); }
    .profile-section { display: flex; flex-direction: column; gap: var(--space-4); }
    .avatar-edit { display: flex; align-items: center; gap: var(--space-4); }
    .avatar-lg {
      width: 80px; height: 80px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
      background: var(--primary); color: white; font-size: var(--text-2xl); font-weight: 700;
    }
    .setting-item {
      display: flex; justify-content: space-between; align-items: center; padding: var(--space-4) 0;
      border-bottom: 1px solid var(--border);
    }
    .setting-item:last-of-type { border-bottom: none; }
    .setting-item h4 { font-size: var(--text-sm); margin-bottom: 2px; }
    .setting-item p { font-size: var(--text-xs); color: var(--text-tertiary); }
    .theme-toggle-group { display: flex; gap: var(--space-1); }
    .theme-btn {
      padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); border: 1px solid var(--border);
      background: var(--surface); cursor: pointer; font-size: var(--text-sm); transition: var(--transition-fast);
    }
    .theme-btn.active { background: var(--primary); color: white; border-color: var(--primary); }
    .preset-grid { display: flex; gap: var(--space-2); }
    .preset-btn {
      width: 32px; height: 32px; border-radius: 50%; border: 2px solid transparent; cursor: pointer;
      transition: var(--transition-fast);
    }
    .preset-btn.active { border-color: var(--text-primary); box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--primary); }
    .toggle { position: relative; display: inline-block; width: 44px; height: 24px; }
    .toggle input { opacity: 0; width: 0; height: 0; }
    .toggle-slider {
      position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0;
      background: var(--border); border-radius: 12px; transition: 0.3s;
    }
    .toggle-slider:before {
      content: ''; position: absolute; height: 18px; width: 18px; left: 3px; bottom: 3px;
      background: white; border-radius: 50%; transition: 0.3s;
    }
    .toggle input:checked + .toggle-slider { background: var(--primary); }
    .toggle input:checked + .toggle-slider:before { transform: translateX(20px); }
  `]
})
export class SettingsComponent {
  auth = inject(AuthService);
  themeService = inject(ThemeService);
  private api = inject(ApiService);
  private toast = inject(ToastService);

  activeTab = signal('profile');
  presets = THEME_PRESETS;

  tabs = [
    { key: 'profile', icon: 'user', label: 'Profile' },
    { key: 'security', icon: 'shield', label: 'Security' },
    { key: 'appearance', icon: 'palette', label: 'Appearance' },
    // the school's own switch for bus attendance (only for people who can change school settings)
    ...(this.auth.hasPermission('settings:update') && !this.auth.isFamily() ? [{ key: 'bus', icon: 'bus', label: 'School bus' }] : []),
  ];

  private busFeature = inject(BusFeatureService);
  private route = inject(ActivatedRoute);
  bus = { enabled: false, morning: '07:30', evening: '15:30' };
  private loadedBus = { ...this.bus };
  readonly savingBus = signal(false);
  busChanged(): boolean { return JSON.stringify(this.bus) !== JSON.stringify(this.loadedBus); }
  saveBus(): void {
    this.savingBus.set(true);
    this.api.put<any>('/bus-attendance/settings', this.bus).subscribe({
      next: (r) => { this.savingBus.set(false); const d = r?.data ?? r; this.bus = { enabled: d.enabled, morning: d.morning, evening: d.evening }; this.loadedBus = { ...this.bus }; this.busFeature.set(d); this.toast.success(d.enabled ? 'Bus attendance is on' : 'Bus attendance is off'); },
      error: (e) => { this.savingBus.set(false); const m = e?.error?.message; this.toast.error('Not saved', Array.isArray(m) ? m[0] : m || 'Please try again.'); },
    });
  }

  profile: any = {};
  private loadedProfile: any = {};
  readonly savingProfile = signal(false);
  phoneOk(p: string) { return /^\+?[\d\s\-().]*$/.test(p || '') && String(p || '').replace(/\D/g, '').length >= 6 && String(p || '').replace(/\D/g, '').length <= 15; }
  profileChanged(): boolean { return ['firstName', 'lastName', 'phone'].some((k) => (this.profile[k] || '').trim() !== (this.loadedProfile[k] || '').trim()); }

  ngOnInit(): void {
    // start from what is saved, then refresh from the server
    const u: any = this.auth.user() || {};
    this.setProfile(u);
    this.api.get<any>('auth/profile').subscribe({ next: (r) => this.setProfile(r?.data ?? r), error: () => {} });
    const want = this.route.snapshot.queryParamMap.get('tab');
    if (want && this.tabs.some(t => t.key === want)) this.activeTab.set(want);
    if (this.tabs.some(t => t.key === 'bus')) {
      this.api.get<any>('/bus-attendance/settings').subscribe({ next: (r) => { const d = r?.data ?? r; this.bus = { enabled: d.enabled === true, morning: d.morning, evening: d.evening }; this.loadedBus = { ...this.bus }; }, error: () => {} });
    }
  }
  private setProfile(u: any): void {
    this.profile = { firstName: u?.firstName || '', lastName: u?.lastName || '', email: u?.email || '', phone: u?.phone || '' };
    this.loadedProfile = { ...this.profile };
  }
  passwords = { current: '', newPassword: '', confirm: '' };

  saveProfile(): void {
    const body = { firstName: (this.profile.firstName || '').trim(), lastName: (this.profile.lastName || '').trim(), phone: (this.profile.phone || '').trim() };
    this.savingProfile.set(true);
    this.api.patch('/users/profile', body).subscribe({
      next: () => { this.savingProfile.set(false); this.loadedProfile = { ...this.profile, ...body }; this.auth.patchUser(body as any); this.toast.success('Profile saved'); },
      error: (e) => { this.savingProfile.set(false); const m = e?.error?.message; this.toast.error('Profile not saved', Array.isArray(m) ? m[0] : m || 'Please try again.'); },
    });
  }

  changePassword(): void {
    if (this.passwords.newPassword !== this.passwords.confirm) return;
    this.auth.changePassword(this.passwords.current, this.passwords.newPassword).subscribe({
      next: () => { this.toast.success('Password changed'); this.passwords = { current: '', newPassword: '', confirm: '' }; },
      error: (e) => { const m = e?.error?.message; this.toast.error('Password not changed', Array.isArray(m) ? m[0] : m || 'Please try again.'); },
    });
  }

}
