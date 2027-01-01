import { Injectable, NgZone, inject } from '@angular/core';

/**
 * When a dropdown asks the user to "Select / Choose / Pick" something and there is only one real answer,
 * pick it for them. It is done once per dropdown, so if the person clears it, it stays cleared.
 * Filters ("All …", "Any …") and optional fields ("No teacher yet", "None", "optional") are left alone.
 * A dropdown can opt out with the attribute data-no-autopick.
 */
@Injectable({ providedIn: 'root' })
export class AutoPickService {
  private zone = inject(NgZone);
  private started = false;
  private readonly done = new WeakSet<HTMLSelectElement>();
  private queued = false;

  start(): void {
    if (this.started || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    this.started = true;
    this.zone.runOutsideAngular(() => {
      const obs = new MutationObserver(() => this.schedule());
      obs.observe(document.body, { childList: true, subtree: true });
      this.schedule();
    });
  }

  private schedule(): void {
    if (this.queued) return;
    this.queued = true;
    setTimeout(() => { this.queued = false; this.scan(); }, 120);
  }

  private scan(): void {
    document.querySelectorAll('select').forEach((sel) => this.consider(sel as HTMLSelectElement));
  }

  private consider(sel: HTMLSelectElement): void {
    if (this.done.has(sel) || sel.disabled || sel.multiple || sel.hasAttribute('data-no-autopick')) return;
    const opts = Array.from(sel.options);
    if (!opts.length) return;
    const placeholder = opts.find((o) => o.value === '');
    const real = opts.filter((o) => o.value !== '' && !o.disabled);
    if (real.length !== 1) return;                 // nothing to decide, or a real choice to make
    if (sel.value !== '') { this.done.add(sel); return; } // already has an answer
    const ph = (placeholder?.text || '').trim().toLowerCase();
    const asks = /^(select|choose|pick)\b/.test(ph);
    const neutral = /\b(all|any|none|no |optional|later|not )/.test(ph) || /^no\b/.test(ph);
    if (!placeholder || !asks || neutral) return;
    this.done.add(sel);
    this.zone.run(() => {
      sel.value = real[0].value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      sel.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
}
