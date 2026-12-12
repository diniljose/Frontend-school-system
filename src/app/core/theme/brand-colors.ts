/**
 * Read the school's live brand colours for places that can't use CSS variables
 * (e.g. Chart.js canvases). Values follow Branding Studio automatically.
 */
export function cssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
export const brandColor = () => cssVar('--brand', '#0faaa1');
export const accentColor = () => cssVar('--brand-2', '#f28b5b');
/** Brand colour with transparency, e.g. brandAlpha(0.15) for chart fills. */
export function brandAlpha(alpha: number, color = brandColor()): string {
  const h = color.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
  return isNaN(r) ? color : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function toRgb(color: string): [number, number, number] | null {
  const c = (color || '').trim();
  const m = c.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (m) return [+m[1], +m[2], +m[3]];
  const h = c.replace('#', '');
  const full = h.length === 3 ? h.split('').map(x => x + x).join('') : h.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

/** Mix two colours: t = 0 → a, t = 1 → b. Returns #rrggbb. */
export function mixColor(a: string, b: string, t: number): string {
  const x = toRgb(a), y = toRgb(b);
  if (!x || !y) return a;
  const v = x.map((n, i) => Math.round(n + (y[i] - n) * t));
  return '#' + v.map(n => n.toString(16).padStart(2, '0')).join('');
}

/** Card background, used as the gap colour between chart slices. */
export const surfaceColor = () => cssVar('--bg-surface-solid', document?.documentElement.classList.contains('dark') ? '#0f1b1f' : '#ffffff');

/**
 * Chart colours that belong to the school's theme: shades of the brand colour and
 * the accent colour (and blends of both), instead of a random rainbow.
 */
export function themePalette(n: number): string[] {
  const brand = brandColor(), accent = accentColor();
  const dark = document?.documentElement.classList.contains('dark');
  const light = dark ? '#0b1416' : '#ffffff';   // "lighter" means towards the background
  const deep = dark ? '#ffffff' : '#0b1416';
  const base = [
    brand,
    accent,
    mixColor(brand, accent, 0.5),
    mixColor(brand, light, 0.42),
    mixColor(accent, light, 0.4),
    mixColor(brand, deep, 0.3),
    mixColor(accent, deep, 0.25),
    mixColor(mixColor(brand, accent, 0.5), light, 0.45),
    mixColor(brand, light, 0.66),
    mixColor(accent, light, 0.62),
  ];
  return Array.from({ length: Math.max(n, 1) }, (_, i) => base[i % base.length]);
}

/** Meaning colours, softened to sit nicely next to the brand colours. */
export function toneColors() {
  const brand = brandColor(), accent = accentColor();
  const danger = cssVar('--danger-base', '#e5484d');
  const warning = cssVar('--warning-base', '#f59e0b');
  return {
    good: brand,
    waiting: mixColor(brand, surfaceColor(), 0.62),
    late: mixColor(danger, accent, 0.3),
    warn: mixColor(warning, accent, 0.35),
  };
}
