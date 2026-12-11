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
