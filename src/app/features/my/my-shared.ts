/** Styles shared by the student pages (header, cards, empty states, child picker). */
export const MY_STYLES = `
  :host { display: block; }
  .mhead { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
  .mhead h1 { margin: 0; font-size: 26px; letter-spacing: -0.01em; }
  .mhead p { margin: 4px 0 0; color: var(--text-secondary); font-size: 14.5px; }
  .kid { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--text-secondary); }
  .kid select { min-width: 180px; }
  .card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 18px; }
  .muted { color: var(--text-muted); }
  .empty { text-align: center; padding: 48px 20px; color: var(--text-secondary); }
  .empty .ei { display: inline-grid; place-items: center; width: 52px; height: 52px; border-radius: 16px; background: var(--bg-secondary); color: var(--text-muted); margin-bottom: 12px; }
  .empty b { display: block; color: var(--text-primary); font-size: 16px; margin-bottom: 4px; }
  .av { display: grid; place-items: center; flex-shrink: 0; width: 40px; height: 40px; border-radius: 50%; background: color-mix(in srgb, var(--primary) 14%, var(--bg-surface)); color: var(--primary); font-weight: 700; font-size: 14px; overflow: hidden; }
  .av img { width: 100%; height: 100%; object-fit: cover; }
  .sk { height: 84px; border-radius: var(--radius-lg); background: linear-gradient(90deg, var(--bg-secondary), color-mix(in srgb, var(--bg-secondary) 60%, var(--bg-surface)), var(--bg-secondary)); background-size: 200% 100%; animation: sk 1.2s linear infinite; }
  @keyframes sk { to { background-position: -200% 0; } }
  @media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
`;
