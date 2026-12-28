import { Injectable, inject } from '@angular/core';
import { ThemeService } from './theme.service';

export interface PrintMeta { label: string; value: string | number | null | undefined; }
export interface PrintStat { label: string; value: string | number; tone?: 'brand' | 'success' | 'warning' | 'danger'; }
export interface PrintDocument {
  title: string;
  subtitle?: string;
  meta?: PrintMeta[];
  stats?: PrintStat[];
  /** Simple table: header labels + rows of cell values */
  columns?: string[];
  rows?: (string | number | null | undefined)[][];
  /** Optional per-cell CSS class, e.g. to colour attendance status */
  cellClass?: (rowIndex: number, colIndex: number, value: any) => string;
  /** Extra trusted HTML appended after the table */
  extraHtml?: string;
  /** leave out the signature lines (e.g. on a question paper) */
  noSignatures?: boolean;
}

/**
 * Builds a print-ready, school-branded document from the current Branding Studio
 * settings and opens the print dialog (users can "Save as PDF" there).
 *
 * Every report export in the app should go through this service so the school's
 * logo, colours, fonts, letterhead, signatures, footer, watermark and paper size
 * are applied consistently.
 */
@Injectable({ providedIn: 'root' })
export class BrandedPrintService {
  private theme = inject(ThemeService);

  print(doc: PrintDocument): void {
    const html = this.build(doc);
    const w = window.open('', '_blank');
    if (!w) {
      alert('Please allow pop-ups for this site to print or save the report as PDF.');
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    // Wait for fonts and the logo so the first print isn't missing them.
    const go = () => setTimeout(() => { w.focus(); w.print(); }, 250);
    if (w.document.readyState === 'complete') go(); else w.addEventListener('load', go, { once: true });
  }

  build(doc: PrintDocument): string {
    const b = this.theme.effective();
    const r = b.report;
    const e = (v: any) => this.esc(v);
    const school = b.displayName || b.school?.name || 'School';
    const address = b.school?.address || '';
    const contact = [b.school?.phone, b.school?.email, b.school?.website].filter(Boolean).join('  ·  ');
    const initials = school.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const onBrand = this.theme.readableOn(b.primary);
    const paper = r.paper === 'Letter' ? 'letter' : 'A4';
    const fonts = [...new Set([b.fontFamily, b.headingFont])]
      .map(f => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;600;700;800`).join('&');

    const logo = r.showLogo
      ? `<div class="logo">${b.logoUrl ? `<img src="${e(b.logoUrl)}" alt="">` : e(initials)}</div>`
      : '';

    const meta = (doc.meta || []).length
      ? `<dl class="meta">${doc.meta!.map(m => `<div><dt>${e(m.label)}</dt><dd>${e(m.value ?? '—')}</dd></div>`).join('')}</dl>` : '';

    const stats = (doc.stats || []).length
      ? `<div class="stats">${doc.stats!.map(s => `<div class="stat ${s.tone || 'brand'}"><small>${e(s.label)}</small><strong>${e(s.value)}</strong></div>`).join('')}</div>` : '';

    const table = doc.columns?.length
      ? `<table><thead><tr>${doc.columns.map(c => `<th>${e(c)}</th>`).join('')}</tr></thead><tbody>${
          (doc.rows || []).map((row, ri) => `<tr>${row.map((v, ci) =>
            `<td class="${doc.cellClass ? e(doc.cellClass(ri, ci, v)) : ''}">${v === null || v === undefined || v === '' ? '—' : e(v)}</td>`).join('')}</tr>`).join('')
        }</tbody></table>
        <p class="count">${(doc.rows || []).length.toLocaleString()} record(s)</p>` : '';

    const signs = r.signatures.length && !doc.noSignatures
      ? `<div class="signs">${r.signatures.map(s => `<div class="sign"><span class="line"></span>${e(s)}</div>`).join('')}</div>` : '';

    const watermark = r.watermark
      ? `<div class="wm">${b.logoUrl ? `<img src="${e(b.logoUrl)}" alt="">` : `<span>${e(school)}</span>`}</div>` : '';

    return `<!doctype html><html><head><meta charset="utf-8"><title>${e(doc.title)} — ${e(school)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts}&display=swap">
<style>
  @page { size: ${paper}; margin: 12mm; }
  :root { --brand: ${b.primary}; --accent: ${b.accent}; --on-brand: ${onBrand}; --ink: #102328; --muted: #5d7177; --rule: #dbe3e5;
          --brand-soft: color-mix(in srgb, var(--brand) 9%, #fff); --brand-dark: color-mix(in srgb, var(--brand) 72%, #000); }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: "${e(b.fontFamily)}", -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: var(--ink); font-size: 12.5px; }
  h1, h2 { font-family: "${e(b.headingFont || b.fontFamily)}", "${e(b.fontFamily)}", Arial, sans-serif; margin: 0; }
  .doc { position: relative; max-width: 960px; margin: 0 auto; }
  .wm { position: fixed; inset: 0; display: grid; place-items: center; opacity: .06; pointer-events: none; z-index: 0; }
  .wm img { width: 55%; filter: grayscale(1); } .wm span { font-size: 64px; font-weight: 800; transform: rotate(-24deg); color: var(--brand); }
  .head { position: relative; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: 20px; padding: 18px 22px; }
  .id { display: flex; align-items: center; gap: 14px; }
  .logo { width: 56px; height: 56px; border-radius: 14px; display: grid; place-items: center; overflow: hidden; font-weight: 800; font-size: 20px;
          background: linear-gradient(135deg, var(--brand), var(--accent)); color: var(--on-brand); flex-shrink: 0; }
  .logo img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
  .school h2 { font-size: 20px; font-weight: 800; letter-spacing: -.02em; }
  .school p { margin: 2px 0 0; font-size: 11.5px; color: var(--muted); }
  .title { text-align: right; }
  .title h1 { font-size: 15px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: var(--brand-dark); }
  .title p { margin: 3px 0 0; color: var(--muted); font-size: 11.5px; }
  .band .head { background: linear-gradient(135deg, var(--brand), var(--brand-dark)); color: var(--on-brand); border-radius: 12px; }
  .band .school p, .band .title p { color: color-mix(in srgb, var(--on-brand) 80%, transparent); }
  .band .title h1 { color: var(--on-brand); }
  .band .logo { background: rgb(255 255 255 / .18); }
  .classic .head { flex-direction: column; text-align: center; border-bottom: 3px double var(--brand); }
  .classic .id { flex-direction: column; } .classic .title { text-align: center; }
  .minimal .head { border-top: 4px solid var(--brand); border-bottom: 1px solid var(--rule); }
  .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); margin: 16px 0 0; border: 1px solid var(--rule); border-radius: 10px; overflow: hidden; }
  .meta div { padding: 8px 12px; border-right: 1px solid var(--rule); }
  .meta dt { font-size: 9.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); font-weight: 700; }
  .meta dd { margin: 2px 0 0; font-weight: 700; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin-top: 14px; }
  .stat { padding: 10px 12px; border-radius: 10px; border: 1px solid var(--rule); background: var(--brand-soft); }
  .stat small { display: block; font-size: 9.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); font-weight: 700; }
  .stat strong { font-size: 18px; } .stat.success strong { color: #15803d; } .stat.danger strong { color: #b91c1c; } .stat.warning strong { color: #b45309; } .stat.brand strong { color: var(--brand-dark); }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; position: relative; z-index: 1; }
  th { background: var(--brand-soft); color: var(--brand-dark); text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; padding: 8px 10px;
       border-bottom: 2px solid color-mix(in srgb, var(--brand) 35%, #fff); }
  td { padding: 7px 10px; border-bottom: 1px solid var(--rule); }
  tr:nth-child(even) td { background: #fafcfc; }
  thead { display: table-header-group; } tr { page-break-inside: avoid; }
  td.present { color: #15803d; font-weight: 700; } td.absent { color: #b91c1c; font-weight: 700; } td.late { color: #b45309; font-weight: 700; }
  .count { color: var(--muted); font-size: 11px; margin: 8px 0 0; text-align: right; }
  .signs { display: flex; justify-content: space-around; gap: 24px; padding-top: 50px; page-break-inside: avoid; }
  .sign { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 140px; color: var(--muted); font-weight: 600; font-size: 11.5px; }
  .sign .line { width: 100%; height: 1px; background: var(--ink); opacity: .5; }
  .foot { display: flex; justify-content: space-between; margin-top: 24px; padding-top: 8px; border-top: 1px solid var(--rule); color: var(--muted); font-size: 10px; }
</style></head>
<body><div class="doc ${e(r.headerStyle)}">
  ${watermark}
  <header class="head">
    <div class="id">${logo}<div class="school"><h2>${e(school)}</h2>${address ? `<p>${e(address)}</p>` : ''}${contact ? `<p>${e(contact)}</p>` : ''}</div></div>
    <div class="title"><h1>${e(doc.title)}</h1>${doc.subtitle ? `<p>${e(doc.subtitle)}</p>` : ''}</div>
  </header>
  ${meta}${stats}${table}${doc.extraHtml || ''}${signs}
  <footer class="foot"><span>${e(r.footerText)}</span>${r.showGeneratedOn ? `<span>Generated ${e(new Date().toLocaleString())}</span>` : ''}</footer>
</div></body></html>`;
  }

  /** Branded CSV: school name + report title on top, properly quoted values, Excel-friendly UTF-8. */
  downloadCsv(title: string, columns: string[], rows: any[][], fileName: string): void {
    const school = this.theme.schoolName();
    const q = (v: any) => {
      const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      q(school), q(title), q(`Generated ${new Date().toLocaleString()}`), '',
      columns.map(q).join(','),
      ...rows.map(r => r.map(q).join(',')),
    ];
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  private esc(v: any): string {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  }
}
