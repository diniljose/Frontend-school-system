/**
 * School branding & experience model.
 *
 * Mirrors the backend `DEFAULT_BRANDING` (nestjs: modules/branding/branding.defaults.ts).
 * Every visual decision in the app is driven by these values through CSS
 * custom properties, so a school can restyle the whole product without code.
 */
export type ThemeMode = 'light' | 'dark' | 'system';
export type RadiusStyle = 'sharp' | 'soft' | 'round';
export type Density = 'compact' | 'comfortable' | 'spacious';
export type BackgroundStyle = 'aurora' | 'mesh' | 'grid' | 'plain';
export type SidebarStyle = 'glass' | 'solid' | 'brand';
export type NavLayout = 'sidebar' | 'rail';

export interface ReportBranding {
  showLogo: boolean;
  headerStyle: 'band' | 'classic' | 'minimal';
  footerText: string;
  signatures: string[];
  watermark: boolean;
  showGeneratedOn: boolean;
  paper: 'A4' | 'Letter';
}

export interface SchoolIdentity {
  id?: string;
  name: string;
  code?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
}

export interface SchoolBranding {
  version: number;
  preset: string;
  displayName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  loginHeroUrl: string;
  loginWelcome: string;
  primary: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
  mode: ThemeMode;
  allowUserMode: boolean;
  fontFamily: string;
  headingFont: string;
  fontScale: number;
  radius: RadiusStyle;
  density: Density;
  glass: number;
  background: BackgroundStyle;
  sidebarStyle: SidebarStyle;
  navLayout: NavLayout;
  animations: boolean;
  quickActions: string[];
  hiddenModules: string[];
  defaultPageSize: number;
  report: ReportBranding;
  school?: SchoolIdentity | null;
}

export const DEFAULT_BRANDING: SchoolBranding = {
  version: 1,
  preset: 'aurora',
  displayName: '',
  tagline: 'Smart school, simply managed',
  logoUrl: '',
  faviconUrl: '',
  loginHeroUrl: '',
  loginWelcome: 'Welcome back',
  primary: '#0faaa1',
  accent: '#f28b5b',
  success: '#16a34a',
  warning: '#f59e0b',
  danger: '#e5484d',
  mode: 'system',
  allowUserMode: true,
  fontFamily: 'Plus Jakarta Sans',
  headingFont: 'Plus Jakarta Sans',
  fontScale: 100,
  radius: 'soft',
  density: 'comfortable',
  glass: 60,
  background: 'aurora',
  sidebarStyle: 'glass',
  navLayout: 'sidebar',
  animations: true,
  quickActions: ['add-student', 'mark-attendance', 'collect-fee', 'enter-results', 'send-notice', 'add-event'],
  hiddenModules: [],
  defaultPageSize: 25,
  report: {
    showLogo: true,
    headerStyle: 'band',
    footerText: 'This is a computer generated document.',
    signatures: ['Class Teacher', 'Principal'],
    watermark: false,
    showGeneratedOn: true,
    paper: 'A4',
  },
};

export interface BrandPreset {
  key: string;
  name: string;
  description: string;
  values: Partial<SchoolBranding>;
}

/** One-click looks. Each only sets visual fields; identity stays untouched. */
export const BRAND_PRESETS: BrandPreset[] = [
  {
    key: 'aurora', name: 'Aurora Teal', description: 'Teal glass with coral highlights',
    values: { primary: '#0faaa1', accent: '#f28b5b', fontFamily: 'Plus Jakarta Sans', headingFont: 'Plus Jakarta Sans', radius: 'soft', glass: 60, background: 'aurora', sidebarStyle: 'glass' },
  },
  {
    key: 'sapphire', name: 'Midnight Sapphire', description: 'Deep blue, calm and corporate',
    values: { primary: '#3b6cf6', accent: '#22d3ee', fontFamily: 'Inter', headingFont: 'Inter', radius: 'soft', glass: 45, background: 'mesh', sidebarStyle: 'solid', mode: 'dark' },
  },
  {
    key: 'plum', name: 'Royal Plum', description: 'Elegant violet for premium campuses',
    values: { primary: '#7c4dff', accent: '#ff7ab6', fontFamily: 'Manrope', headingFont: 'Manrope', radius: 'round', glass: 70, background: 'aurora', sidebarStyle: 'glass' },
  },
  {
    key: 'emerald', name: 'Emerald Campus', description: 'Fresh green, nature inspired',
    values: { primary: '#10a36b', accent: '#f5b83d', fontFamily: 'Outfit', headingFont: 'Outfit', radius: 'soft', glass: 40, background: 'grid', sidebarStyle: 'solid' },
  },
  {
    key: 'sunrise', name: 'Sunrise Coral', description: 'Warm, friendly, energetic',
    values: { primary: '#ef6a4c', accent: '#ffb547', fontFamily: 'Nunito', headingFont: 'Nunito', radius: 'round', glass: 50, background: 'aurora', sidebarStyle: 'brand' },
  },
  {
    key: 'ivy', name: 'Ivy Heritage', description: 'Classic serif for traditional schools',
    values: { primary: '#1f4e79', accent: '#b8860b', fontFamily: 'Source Sans 3', headingFont: 'Merriweather', radius: 'sharp', glass: 15, background: 'plain', sidebarStyle: 'brand', mode: 'light' },
  },
  {
    key: 'graphite', name: 'Graphite Pro', description: 'Monochrome, distraction-free',
    values: { primary: '#475569', accent: '#0ea5e9', fontFamily: 'Inter', headingFont: 'Inter', radius: 'sharp', glass: 20, background: 'plain', sidebarStyle: 'solid' },
  },
  {
    key: 'kids', name: 'Little Stars', description: 'Bright and playful for primary schools',
    values: { primary: '#ff5c8a', accent: '#3ec5ff', fontFamily: 'Nunito', headingFont: 'Baloo 2', radius: 'round', glass: 55, background: 'mesh', sidebarStyle: 'glass', mode: 'light' },
  },
];

export const FONT_OPTIONS = [
  'Plus Jakarta Sans', 'Inter', 'Manrope', 'Outfit', 'Poppins', 'Nunito',
  'DM Sans', 'Source Sans 3', 'Lexend', 'Merriweather', 'Playfair Display', 'Baloo 2', 'Noto Sans Arabic',
];

/** Merge a (possibly partial) server/local payload over defaults. */
export function mergeBranding(...parts: Array<Partial<SchoolBranding> | null | undefined>): SchoolBranding {
  let out: SchoolBranding = { ...DEFAULT_BRANDING, report: { ...DEFAULT_BRANDING.report } };
  for (const p of parts) {
    if (!p) continue;
    out = {
      ...out,
      ...p,
      report: { ...out.report, ...(p.report || {}) },
      quickActions: Array.isArray(p.quickActions) && p.quickActions.length ? [...p.quickActions] : out.quickActions,
      hiddenModules: Array.isArray(p.hiddenModules) ? [...p.hiddenModules] : out.hiddenModules,
    };
  }
  return out;
}
