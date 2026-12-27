import { Injectable, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MENU_ITEMS } from '../constants';
import { QUICK_ACTIONS } from '../constants/quick-actions';
import { AuthService } from './auth.service';
import { ThemeService } from './theme.service';

export interface CommandItem {
  id: string;
  label: string;
  icon: string;
  category: string;
  hint?: string;
  action: () => void;
  keywords?: string[];
}

@Injectable({ providedIn: 'root' })
export class CommandPaletteService {
  private router = inject(Router);
  private auth = inject(AuthService);
  private theme = inject(ThemeService);

  readonly isOpen = signal(false);

  open(): void { this.isOpen.set(true); }
  close(): void { this.isOpen.set(false); }
  toggle(): void { this.isOpen.update(v => !v); }

  private go(route: string): void {
    this.router.navigateByUrl(route);
    this.close();
  }

  getCommands(): CommandItem[] {
    const commands: CommandItem[] = [];
    const visible = (route: string) => this.theme.isModuleVisible(route);

    // School-chosen quick actions first, then the rest
    const order = this.theme.effective().quickActions;
    const actions = [...QUICK_ACTIONS].sort((a, b) => {
      const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    for (const a of actions) {
      if (!a.permission.split('|').some((x: string) => this.auth.hasPermission(x)) || !visible(a.route)) continue;
      commands.push({
        id: `qa-${a.id}`, label: a.label, hint: a.hint, icon: a.icon, category: 'Quick actions',
        action: () => this.go(a.route), keywords: [a.id.replace(/-/g, ' '), a.hint.toLowerCase()],
      });
    }

    for (const item of MENU_ITEMS) {
      if (!this.auth.canViewMenuItem(item.permission) || !visible(item.route)) continue;
      commands.push({
        id: `nav-${item.route}`, label: item.label, hint: 'Open page', icon: item.icon, category: 'Pages',
        action: () => this.go(item.route), keywords: [item.label.toLowerCase(), 'go', 'open'],
      });
    }

    commands.push(
      { id: 'pref-dark', label: this.theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode', icon: this.theme.isDark() ? 'sun' : 'moon', category: 'Preferences', action: () => { this.theme.toggleDark(); this.close(); }, keywords: ['dark', 'light', 'theme', 'mode'] },
      { id: 'acc-logout', label: 'Sign out', icon: 'logout', category: 'Account', action: () => { this.close(); this.auth.logout(); }, keywords: ['logout', 'exit'] },
    );
    if (this.auth.hasPermission('settings:view')) {
      commands.push({ id: 'acc-profile', label: 'My profile & settings', icon: 'user', category: 'Account', action: () => this.go('/settings'), keywords: ['profile', 'password', 'account'] });
    }
    return commands;
  }

  search(query: string): CommandItem[] {
    const all = this.getCommands();
    const q = query.trim().toLowerCase();
    if (!q) return all.filter(c => c.category !== 'Pages').concat(all.filter(c => c.category === 'Pages').slice(0, 6));
    const words = q.split(/\s+/);
    return all
      .map(cmd => {
        const hay = `${cmd.label} ${cmd.category} ${(cmd.keywords || []).join(' ')}`.toLowerCase();
        if (!words.every(w => hay.includes(w))) return null;
        const score = cmd.label.toLowerCase().startsWith(q) ? 0 : cmd.label.toLowerCase().includes(q) ? 1 : 2;
        return { cmd, score };
      })
      .filter((x): x is { cmd: CommandItem; score: number } => !!x)
      .sort((a, b) => a.score - b.score)
      .map(x => x.cmd);
  }
}
