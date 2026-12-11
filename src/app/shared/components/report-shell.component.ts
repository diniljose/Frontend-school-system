import { Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ThemeService } from '../../core/services/theme.service';
import { IconComponent } from './icon.component';

export interface ReportMeta { label: string; value: string | number | null | undefined; }

/**
 * Branded, print-ready document frame used by every report:
 *
 *   <app-report-shell title="Report Card" subtitle="Term 1 · 2026-27" [meta]="[{label:'Student', value: name}]">
 *     ...report body...
 *   </app-report-shell>
 *
 * Letterhead style, logo, signatures, footer, watermark and paper size all come
 * from Branding Studio → Reports, so each school gets its own official look.
 */
@Component({
  selector: 'app-report-shell',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    @if (toolbar()) {
      <div class="rs-toolbar no-print">
        <span class="rs-hint"><app-icon name="info" [size]="15" /> Prints on {{ cfg().paper }} · set your letterhead in Branding Studio</span>
        <button class="btn btn-primary" (click)="print()"><app-icon name="printer" [size]="17" /> Print / Save PDF</button>
      </div>
    }
    <article class="rs" [attr.data-style]="cfg().headerStyle" [class.compact]="compact()">
      @if (cfg().watermark) {
        <div class="rs-watermark" aria-hidden="true">
          @if (brand().logoUrl) { <img [src]="brand().logoUrl" alt="" /> } @else { <span>{{ schoolName() }}</span> }
        </div>
      }

      <header class="rs-head">
        <div class="rs-id">
          @if (cfg().showLogo) {
            <div class="rs-logo">
              @if (brand().logoUrl) { <img [src]="brand().logoUrl" alt="School logo" /> } @else { {{ initials() }} }
            </div>
          }
          <div class="rs-school">
            <h2>{{ schoolName() }}</h2>
            @if (address()) { <p>{{ address() }}</p> }
            @if (contact()) { <p class="rs-contact">{{ contact() }}</p> }
          </div>
        </div>
        <div class="rs-title">
          <h1>{{ title() }}</h1>
          @if (subtitle()) { <p>{{ subtitle() }}</p> }
        </div>
      </header>

      @if (meta().length) {
        <dl class="rs-meta">
          @for (m of meta(); track m.label) {
            <div><dt>{{ m.label }}</dt><dd>{{ m.value ?? '—' }}</dd></div>
          }
        </dl>
      }

      <section class="rs-body"><ng-content /></section>

      @if (cfg().signatures.length) {
        <div class="rs-signs">
          @for (s of cfg().signatures; track s) {
            <div class="rs-sign"><span class="line"></span><span>{{ s }}</span></div>
          }
        </div>
      }

      <footer class="rs-foot">
        <span>{{ cfg().footerText }}</span>
        @if (cfg().showGeneratedOn) { <span>Generated {{ generatedOn }}</span> }
      </footer>
    </article>
  `,
  styles: [`
    :host { display: block; }
    .rs-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
    .rs-hint { display: inline-flex; align-items: center; gap: 6px; color: var(--text-muted); font-size: 13px; }
    .rs {
      --ink: #102328; --muted: #5d7177; --rule: #dbe3e5;
      position: relative; overflow: hidden; isolation: isolate;
      background: #fff; color: var(--ink); border-radius: var(--radius-lg);
      box-shadow: var(--shadow-lg); border: 1px solid var(--border-color);
      padding: 0 0 22px; font-size: 13.5px; max-width: 900px; margin: 0 auto;
    }
    .rs.compact { font-size: 11px; box-shadow: var(--shadow-sm); }
    .rs-watermark { position: absolute; inset: 0; z-index: -1; display: grid; place-items: center; pointer-events: none; opacity: .06; }
    .rs-watermark img { width: 55%; filter: grayscale(1); }
    .rs-watermark span { font-size: 64px; font-weight: 800; transform: rotate(-24deg); color: var(--brand); white-space: nowrap; }

    .rs-head { display: flex; justify-content: space-between; align-items: center; gap: 20px; padding: 22px 28px; }
    .rs-id { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .rs-logo {
      width: 58px; height: 58px; border-radius: 14px; flex-shrink: 0; display: grid; place-items: center; overflow: hidden;
      background: var(--grad-brand-accent); color: var(--on-brand); font-weight: 800; font-size: 20px;
    }
    .rs-logo img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
    .rs-school h2 { margin: 0; font-size: 1.35em; font-weight: 800; letter-spacing: -.02em; color: inherit; -webkit-text-fill-color: currentColor; background: none; }
    .rs-school p { margin: 2px 0 0; color: var(--muted); font-size: .88em; }
    .rs-title { text-align: right; }
    .rs-title h1 { margin: 0; font-size: 1.15em; font-weight: 800; text-transform: uppercase; letter-spacing: .1em; color: var(--brand-700); -webkit-text-fill-color: currentColor; background: none; }
    .rs-title p { margin: 3px 0 0; color: var(--muted); font-size: .9em; }

    /* Header styles */
    .rs[data-style='band'] .rs-head { background: var(--grad-brand); color: var(--on-brand); }
    .rs[data-style='band'] .rs-school p, .rs[data-style='band'] .rs-title p { color: color-mix(in srgb, var(--on-brand) 80%, transparent); }
    .rs[data-style='band'] .rs-title h1 { color: var(--on-brand); }
    .rs[data-style='band'] .rs-logo { background: rgb(255 255 255 / .18); box-shadow: inset 0 0 0 1px rgb(255 255 255 / .3); }
    .rs[data-style='classic'] .rs-head { flex-direction: column; text-align: center; border-bottom: 3px double var(--brand); margin: 0 28px; padding-inline: 0; }
    .rs[data-style='classic'] .rs-id { flex-direction: column; }
    .rs[data-style='classic'] .rs-title { text-align: center; }
    .rs[data-style='minimal'] .rs-head { border-bottom: 1px solid var(--rule); margin: 0 28px; padding-inline: 0; }
    .rs[data-style='minimal'] .rs-head::after { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 4px; background: var(--grad-brand-accent); }

    .rs-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0; margin: 18px 28px 0; border: 1px solid var(--rule); border-radius: 10px; overflow: hidden; }
    .rs-meta div { padding: 9px 12px; border-right: 1px solid var(--rule); border-bottom: 1px solid var(--rule); margin-bottom: -1px; }
    .rs-meta dt { font-size: .72em; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); font-weight: 700; }
    .rs-meta dd { margin: 2px 0 0; font-weight: 700; }
    .rs-body { padding: 18px 28px 0; }
    .rs-body ::ng-deep table { width: 100%; border-collapse: collapse; }
    .rs-body ::ng-deep th { background: color-mix(in srgb, var(--brand) 9%, #fff); color: var(--brand-700); text-align: left; font-size: .78em; text-transform: uppercase; letter-spacing: .06em; padding: 8px 10px; border-bottom: 2px solid color-mix(in srgb, var(--brand) 35%, #fff); }
    .rs-body ::ng-deep td { padding: 8px 10px; border-bottom: 1px solid var(--rule); color: var(--ink); }
    .rs-body ::ng-deep tr:nth-child(even) td { background: #fafcfc; }

    .rs-signs { display: flex; justify-content: space-around; gap: 24px; padding: 46px 28px 0; }
    .rs-sign { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 140px; color: var(--muted); font-size: .88em; font-weight: 600; }
    .rs-sign .line { width: 100%; height: 1px; background: var(--ink); opacity: .5; }
    .rs-foot { display: flex; justify-content: space-between; gap: 12px; margin: 26px 28px 0; padding-top: 10px; border-top: 1px solid var(--rule); color: var(--muted); font-size: .78em; }

    @media (max-width: 640px) {
      .rs-head { flex-direction: column; align-items: flex-start; }
      .rs-title { text-align: left; }
      .rs-signs { flex-wrap: wrap; }
    }
    @media print {
      .rs { box-shadow: none; border: 0; border-radius: 0; max-width: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  `],
})
export class ReportShellComponent {
  private theme = inject(ThemeService);
  readonly title = input<string>('Report');
  readonly subtitle = input<string>('');
  readonly meta = input<ReportMeta[]>([]);
  readonly toolbar = input<boolean>(true);
  readonly compact = input<boolean>(false);

  readonly brand = this.theme.effective;
  readonly cfg = computed(() => this.brand().report);
  readonly schoolName = this.theme.schoolName;
  readonly address = computed(() => this.brand().school?.address || '');
  readonly contact = computed(() => [this.brand().school?.phone, this.brand().school?.email].filter(Boolean).join('  ·  '));
  readonly initials = computed(() => this.schoolName().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase());
  readonly generatedOn = new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  print(): void {
    const paper = this.cfg().paper === 'Letter' ? 'letter' : 'A4';
    const style = document.createElement('style');
    style.id = 'rs-page-size';
    style.textContent = `@page { size: ${paper}; margin: 12mm; }`;
    document.getElementById('rs-page-size')?.remove();
    document.head.appendChild(style);
    window.print();
  }
}
