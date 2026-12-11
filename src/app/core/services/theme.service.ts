import { Injectable, signal, effect, computed, inject } from '@angular/core';
import { Observable, tap, map, catchError, of } from 'rxjs';
import { THEME_PRESETS } from '../constants';
import { ApiService } from './api.service';
import {
  SchoolBranding, ThemeMode, DEFAULT_BRANDING, BRAND_PRESETS, BrandPreset, mergeBranding,
} from '../theme/branding.model';

export type { ThemeMode } from '../theme/branding.model';

export interface ThemePreset {
  name: string;
  key: string;
  primary: string;
  accent: string;
}

const LS_BRANDING = 'schoolBranding';
const LS_MODE = 'themeMode';
const LS_USER_PALETTE = 'userPalette';
const SYSTEM_FONTS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

/**
 * ThemeService — the single place where a school's branding becomes pixels.
 *
 * - `branding()`   : the saved school configuration (server, cached locally for instant paint)
 * - `draft`        : an in-progress configuration from the Branding Studio (live preview)
 * - `effective()`  : what is applied right now (draft ?? branding + personal overrides)
 *
 * Everything is expressed as CSS custom properties and `data-*` attributes on <html>,
 * so every component — old and new — follows automatically.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private api = inject(ApiService);
  private mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  private loadedFonts = new Set<string>();

  readonly branding = signal<SchoolBranding>(this.loadCachedBranding());
  readonly draft = signal<SchoolBranding | null>(null);
  readonly mode = signal<ThemeMode>(this.loadMode());
  readonly isDark = signal<boolean>(false);
  readonly saving = signal(false);

  /** Legacy palette picker support (personal colour override). */
  readonly presets = THEME_PRESETS;
  readonly brandPresets = BRAND_PRESETS;
  readonly preset = signal<ThemePreset>(this.loadPreset());
  private userPalette = signal<{ primary: string; accent: string } | null>(this.loadUserPalette());

  readonly effective = computed<SchoolBranding>(() => {
    const d = this.draft();
    if (d) return d;
    const b = this.branding();
    const p = this.userPalette();
    return p ? { ...b, primary: p.primary, accent: p.accent } : b;
  });

  readonly schoolName = computed(() => this.effective().displayName || this.effective().school?.name || 'School Portal');
  readonly hiddenModules = computed(() => new Set(this.effective().hiddenModules || []));

  constructor() {
    this.mediaQuery.addEventListener('change', () => this.apply());
    effect(() => {
      // Track every input that changes the look.
      this.effective();
      this.mode();
      this.apply();
    });
  }

  // ───────────────────────── Mode (light / dark) ─────────────────────────
  setMode(mode: ThemeMode): void {
    this.mode.set(mode);
    localStorage.setItem(LS_MODE, mode);
  }

  toggleDark(): void {
    this.setMode(this.isDark() ? 'light' : 'dark');
  }

  /** Personal palette (kept for backwards compatibility with older screens). */
  setPreset(preset: ThemePreset): void {
    this.preset.set(preset);
    localStorage.setItem('themePreset', preset.key);
    const palette = { primary: preset.primary, accent: preset.accent };
    this.userPalette.set(palette);
    localStorage.setItem(LS_USER_PALETTE, JSON.stringify(palette));
  }

  clearPersonalPalette(): void {
    this.userPalette.set(null);
    localStorage.removeItem(LS_USER_PALETTE);
  }

  // ───────────────────────── Server sync ─────────────────────────
  /** Load the signed-in user's school branding. Safe to call repeatedly. */
  loadFromServer(): void {
    this.api.get<SchoolBranding>('/branding').subscribe({
      next: (res: any) => {
        const data = res?.data ?? res;
        if (data && typeof data === 'object') this.setBranding(data);
      },
      error: () => { /* keep cached / default branding */ },
    });
  }

  /** Pre-login branding by school code (e.g. /auth/login?school=GVS). */
  loadPublic(code: string): Observable<SchoolBranding | null> {
    return this.api.get<any>(`/branding/public/${encodeURIComponent(code)}`).pipe(
      map((res: any) => res?.data ?? res),
      tap((data) => data && this.setBranding({ ...data, school: { name: data.name, code: data.code } }, false)),
      catchError(() => of(null)),
    );
  }

  save(changes: Partial<SchoolBranding>): Observable<SchoolBranding> {
    const payload: any = { ...changes };
    delete payload.school;
    delete payload.version;
    this.saving.set(true);
    return this.api.put<SchoolBranding>('/branding', payload).pipe(
      map((res: any) => (res?.data ?? res) as SchoolBranding),
      tap({
        next: (data) => {
          this.setBranding(data);
          this.draft.set(null);
          this.clearPersonalPalette();
          this.saving.set(false);
        },
        error: () => this.saving.set(false),
      }),
    );
  }

  resetToDefaults(): Observable<SchoolBranding> {
    return this.api.delete<SchoolBranding>('/branding').pipe(
      map((res: any) => (res?.data ?? res) as SchoolBranding),
      tap((data) => { this.setBranding(data); this.draft.set(null); }),
    );
  }

  setBranding(data: Partial<SchoolBranding>, cache = true): void {
    const merged = mergeBranding(data);
    this.branding.set(merged);
    // A school default mode applies unless the person picked their own.
    if (!merged.allowUserMode || !localStorage.getItem(LS_MODE)) this.mode.set(merged.mode);
    if (cache) {
      try { localStorage.setItem(LS_BRANDING, JSON.stringify(merged)); } catch { /* quota (large logo) */ }
    }
  }

  // ───────────────────────── Live preview (Branding Studio) ─────────────────────────
  preview(b: SchoolBranding): void { this.draft.set(mergeBranding(b)); }
  endPreview(): void { this.draft.set(null); }
  applyPresetTo(base: SchoolBranding, preset: BrandPreset): SchoolBranding {
    return mergeBranding(base, preset.values, { preset: preset.key });
  }

  isModuleVisible(route: string): boolean {
    const hidden = this.hiddenModules();
    if (!hidden.size) return true;
    return !hidden.has(route.replace(/^\//, '').split('/')[0]);
  }

  // ───────────────────────── Apply to DOM ─────────────────────────
  private apply(): void {
    const b = this.effective();
    // Studio preview shows the school's mode; otherwise the person's own choice
    // wins when the school allows it.
    const effectiveMode: ThemeMode = this.draft() ? b.mode : (b.allowUserMode ? this.mode() : b.mode);
    const dark = effectiveMode === 'dark' || (effectiveMode === 'system' && this.mediaQuery.matches);
    this.isDark.set(dark);

    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.dataset['theme'] = b.preset || 'custom';
    root.dataset['radius'] = b.radius;
    root.dataset['density'] = b.density;
    root.dataset['bg'] = b.background;
    root.dataset['sidebar'] = b.sidebarStyle;
    root.dataset['nav'] = b.navLayout;
    root.dataset['motion'] = b.animations ? 'on' : 'off';

    const set = (k: string, v: string) => root.style.setProperty(k, v);
    set('--brand', b.primary);
    set('--brand-2', b.accent);
    set('--on-brand', this.readableOn(b.primary));
    set('--on-brand-2', this.readableOn(b.accent));
    set('--success-base', b.success);
    set('--warning-base', b.warning);
    set('--danger-base', b.danger);
    // Legacy tokens used by existing components
    set('--color-primary', b.primary);
    set('--primary', b.primary);
    set('--color-accent', b.accent);
    set('--accent', b.accent);
    set('--color-success', b.success);
    set('--color-warning', b.warning);
    set('--color-danger', b.danger);
    set('--gradient-primary', `linear-gradient(135deg, ${b.primary} 0%, color-mix(in srgb, ${b.primary} 70%, #000) 100%)`);
    set('--gradient-accent', `linear-gradient(135deg, ${b.accent} 0%, color-mix(in srgb, ${b.accent} 75%, #000) 100%)`);

    const glass = Math.max(0, Math.min(100, Number(b.glass) || 0)) / 100;
    set('--glass-strength', String(glass));
    set('--glass-blur', `${Math.round(4 + glass * 22)}px`);
    set('--font-scale', String((Number(b.fontScale) || 100) / 100));

    this.ensureFont(b.fontFamily);
    this.ensureFont(b.headingFont);
    set('--font-sans', `"${b.fontFamily}", ${SYSTEM_FONTS}`);
    set('--font-heading', `"${b.headingFont || b.fontFamily}", ${SYSTEM_FONTS}`);

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0b1f26' : b.primary);
    if (b.faviconUrl || b.logoUrl) this.setFavicon(b.faviconUrl || b.logoUrl);
    if (!this.draft()) document.title = this.schoolName();
  }

  private ensureFont(family: string): void {
    if (!family || this.loadedFonts.has(family)) return;
    this.loadedFonts.add(family);
    const id = 'font-' + family.replace(/\s+/g, '-').toLowerCase();
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;500;600;700;800&display=swap`;
    document.head.appendChild(link);
  }

  private setFavicon(src: string): void {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    if (link.href !== src) link.href = src;
  }

  /** Pick black or white text for best contrast on a hex colour. */
  readableOn(hex: string): string {
    const h = (hex || '#000').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0');
    const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.42 ? '#0b1a1f' : '#ffffff';
  }

  // ───────────────────────── Storage ─────────────────────────
  private loadCachedBranding(): SchoolBranding {
    try {
      const raw = localStorage.getItem(LS_BRANDING);
      return raw ? mergeBranding(JSON.parse(raw)) : mergeBranding(DEFAULT_BRANDING);
    } catch {
      return mergeBranding(DEFAULT_BRANDING);
    }
  }

  private loadMode(): ThemeMode {
    return (localStorage.getItem(LS_MODE) as ThemeMode) || this.loadCachedBranding().mode || 'system';
  }

  private loadPreset(): ThemePreset {
    const key = localStorage.getItem('themePreset') || 'ocean';
    return THEME_PRESETS.find(p => p.key === key) || THEME_PRESETS[0];
  }

  private loadUserPalette(): { primary: string; accent: string } | null {
    try {
      const raw = localStorage.getItem(LS_USER_PALETTE);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}
