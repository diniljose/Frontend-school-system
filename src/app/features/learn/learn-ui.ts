import { Component, EventEmitter, Input, Output } from '@angular/core';

/** Shared bits for tuition pages. */
export function money(v: number, cur = 'USD'): string {
  if (!v) return 'Free';
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD', maximumFractionDigits: v % 1 ? 2 : 0 }).format(v); }
  catch { return `${cur} ${v}`; }
}
export const UNIT: Record<string, string> = { month: 'month', course: 'course', hour: 'hour', session: 'session' };
export const MODE: Record<string, string> = { online: 'Online', in_person: 'In person', both: 'Online & in person' };

/** A soft gradient per subject, in the school's theme colours. */
export function cover(subject: string): string {
  let h = 0; for (const ch of subject || '') h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `linear-gradient(135deg, color-mix(in srgb, var(--brand) 85%, #000 0%), hsl(${h} 65% 52%))`;
}
export function initials(n: string): string { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase(); }

/** Star rating: shows a value, or lets you pick one. */
@Component({
  selector: 'app-stars',
  standalone: true,
  template: `
    <span class="st" [class.big]="size > 16" [attr.aria-label]="(value || 0) + ' out of 5'" role="img">
      @for (i of [1,2,3,4,5]; track i) {
        @if (pick) {
          <button type="button" (click)="valueChange.emit(i)" (mouseenter)="hover = i" (mouseleave)="hover = 0" [attr.aria-label]="i + ' stars'"
            [class.on]="i <= (hover || value)">★</button>
        } @else {
          <i [class.on]="i <= round(value)">★</i>
        }
      }
    </span>
  `,
  styles: [`
    .st { display: inline-flex; gap: 1px; font-size: 14px; line-height: 1; }
    .st.big { font-size: 26px; gap: 4px; }
    i, button { font-style: normal; color: color-mix(in srgb, var(--text-muted) 40%, transparent); }
    i.on, button.on { color: #f5b301; }
    button { border: 0; background: none; padding: 0 1px; cursor: pointer; font-size: inherit; transition: transform .1s; }
    button:hover { transform: scale(1.15); }
  `],
})
export class StarsComponent {
  @Input() value = 0;
  @Input() size = 14;
  @Input() pick = false;
  @Output() valueChange = new EventEmitter<number>();
  hover = 0;
  round(v: number) { return Math.round(v || 0); }
}
