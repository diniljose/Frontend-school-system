/** Look & helpers shared by the platform admin screens. */
export const PA_STYLES = `
  :host { display: block; }
  .pg-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
  .pg-head h1 { margin: 0; font-size: 26px; letter-spacing: -.03em; } .pg-head p { margin: 4px 0 0; color: var(--text-muted); }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 18px; }
  .kpi { padding: 16px; border-radius: 18px; background: var(--bg-surface); border: 1px solid var(--border-color); text-decoration: none; color: inherit; display: flex; flex-direction: column; gap: 4px; }
  a.kpi:hover { border-color: var(--brand); }
  .kpi small { font-size: 11px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--text-muted); }
  .kpi strong { font-size: 26px; font-family: var(--font-heading); letter-spacing: -.02em; }
  .kpi em { font-style: normal; font-size: 12.5px; color: var(--text-muted); }
  .kpi.hot { border-color: var(--brand); background: var(--brand-softer); } .kpi.bad strong { color: var(--danger-base); }
  .panel { padding: 0; overflow: hidden; border-radius: 18px; margin-bottom: 16px; }
  .panel-h { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--border-light); flex-wrap: wrap; }
  .panel-h h3 { margin: 0; font-size: 15px; display: inline-flex; gap: 8px; align-items: center; } .panel-h h3 app-icon { color: var(--brand); }
  .pad { padding: 16px; }
  .tbl-wrap { overflow-x: auto; }
  .tbl { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  .tbl th { text-align: left; font-size: 11px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: var(--text-muted); padding: 9px 14px; background: var(--bg-muted); white-space: nowrap; }
  .tbl td { padding: 11px 14px; border-top: 1px solid var(--border-light); vertical-align: middle; }
  .tbl tr.click { cursor: pointer; } .tbl tr.click:hover td { background: var(--brand-softer); }
  .tbl .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tbl small { display: block; color: var(--text-muted); font-size: 12px; }
  .tag { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 750; background: var(--bg-muted); color: var(--text-secondary); white-space: nowrap; }
  .tag.trial { background: var(--brand-soft); color: var(--brand); }
  .tag.trial_ended { background: color-mix(in srgb, var(--warning-base) 18%, transparent); color: var(--text-primary); }
  .tag.active, .tag.paid, .tag.approved { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
  .tag.pending, .tag.pending_approval, .tag.due { background: color-mix(in srgb, var(--warning-base) 16%, transparent); color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); }
  .tag.past_due, .tag.overdue, .tag.suspended, .tag.rejected { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); }
  .tag.void, .tag.cancelled { text-decoration: line-through; }
  .bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .search { display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-muted); min-width: 240px; }
  .search input { flex: 1; border: 0; outline: 0; background: none; color: var(--text-primary); font-size: 13.5px; }
  .seg { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--bg-muted); flex-wrap: wrap; }
  .seg button { border: 0; background: none; padding: 7px 12px; border-radius: 9px; font-weight: 700; font-size: 13px; color: var(--text-secondary); cursor: pointer; display: inline-flex; gap: 6px; align-items: center; }
  .seg button.on { background: var(--bg-surface-solid); color: var(--brand); box-shadow: var(--shadow-sm); }
  .seg em { font-style: normal; font-size: 11px; min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--danger-base); color: #fff; }
  .empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 40px 16px; color: var(--text-muted); text-align: center; }
  .empty strong { color: var(--text-primary); }
  .fld { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; min-width: 0; } .fld > span { font-size: 12.5px; font-weight: 700; color: var(--text-secondary); } .fld em { font-style: normal; font-weight: 400; color: var(--text-muted); }
  .g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .g3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .sw { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border-light); cursor: pointer; margin-bottom: 8px; font-size: 13.5px; }
  .sw input { accent-color: var(--brand); width: 18px; height: 18px; } .sw b { display: block; } .sw small { color: var(--text-muted); }
  .modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; }
  .mdl { max-width: 720px !important; width: 100%; padding: 0 !important; display: flex; flex-direction: column; max-height: 92vh !important; overflow: hidden !important; }
  .mdl > header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; padding: 16px 20px; border-bottom: 1px solid var(--border-light); }
  .mdl > header h2 { margin: 0; font-size: 18px; } .mdl > header small { color: var(--text-muted); }
  .mdl-body { padding: 16px 20px; overflow-y: auto; }
  .mdl > footer { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px; border-top: 1px solid var(--border-light); flex-wrap: wrap; }
  .modchips { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 6px; }
  .mc { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--border-light); font-size: 13px; cursor: pointer; }
  .mc.on { background: var(--brand-softer); border-color: color-mix(in srgb, var(--brand) 40%, transparent); } .mc input { accent-color: var(--brand); } .mc small { margin-left: auto; color: var(--text-muted); }
  .quote { padding: 12px 14px; border-radius: 14px; background: var(--bg-muted); font-size: 13px; }
  .quote li { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; } .quote ul { list-style: none; margin: 0 0 6px; padding: 0; }
  .quote .tot { display: flex; justify-content: space-between; border-top: 1px dashed var(--border-color); padding-top: 6px; font-weight: 800; font-size: 15px; }
  .danger { color: var(--danger-base); }
  .muted { color: var(--text-muted); font-size: 13px; }
  .pager { display: flex; justify-content: center; align-items: center; gap: 12px; padding: 12px; font-size: 13px; }
  @media (max-width: 700px) { .g2, .g3 { grid-template-columns: 1fr; } }
`;

export function fmtMoney(v: number, cur = 'USD'): string {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD', maximumFractionDigits: v % 1 ? 2 : 0 }).format(v || 0); }
  catch { return `${cur} ${v}`; }
}
export const PLAN_STATUS: Record<string, string> = { pending: 'Waiting approval', trial: 'Free trial', trial_ended: 'Trial ended', active: 'Active', past_due: 'Payment late', suspended: 'Suspended', cancelled: 'Cancelled', pending_approval: 'Waiting approval', rejected: 'Rejected' };
export function errMsg(e: any): string { const m = e?.error?.message; return Array.isArray(m) ? m.join(', ') : m || 'Please try again'; }

/** Lists come back wrapped by ApiService ({ data: { data: [...] } }); this always gives the array. */
export function asList<T = any>(r: any): T[] {
  const x = r?.data ?? r;
  return Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : [];
}
