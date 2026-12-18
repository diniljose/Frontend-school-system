import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** Stable colour for a name, so the same person always looks the same everywhere. */
export function hueOf(name: string): number {
  let h = 0;
  for (const ch of name || '') h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}
export function initialsOf(name: string): string {
  const p = (name || '').trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
}

/** Round avatar: photo when there is one, coloured initials otherwise. */
@Component({
  selector: 'app-person-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (photo) { <img [src]="photo" [alt]="name" loading="lazy" /> }
    @else { <span aria-hidden="true">{{ initials() }}</span> }
    @if (dot) { <i class="dot" [class]="'dot ' + dot"></i> }
  `,
  host: {
    '[style.--h]': 'hue()', '[style.--sz.px]': 'size', '[attr.title]': 'tip ? name : null', '[class.ring]': 'ring',
    'role': 'img', '[attr.aria-label]': 'name',
  },
  styles: [`
    :host { --sz: 36px; position: relative; flex-shrink: 0; width: var(--sz); height: var(--sz); border-radius: 50%; display: inline-grid; place-items: center;
      font-weight: 750; font-size: calc(var(--sz) * .38); letter-spacing: .01em; line-height: 1;
      background: hsl(var(--h) 72% 90%); color: hsl(var(--h) 52% 28%); }
    :host-context(.dark) { background: hsl(var(--h) 32% 26%); color: hsl(var(--h) 70% 86%); }
    :host(.ring) { box-shadow: 0 0 0 2px var(--bg-surface-solid, #fff); }
    img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
    .dot { position: absolute; right: -1px; bottom: -1px; width: 28%; height: 28%; min-width: 8px; min-height: 8px; border-radius: 50%; border: 2px solid var(--bg-surface-solid, #fff); background: var(--text-muted); }
    .dot.ok { background: var(--success-base); } .dot.warn { background: var(--warning-base); } .dot.bad { background: var(--danger-base); }
  `],
})
export class PersonAvatarComponent {
  @Input() name = '';
  @Input() photo?: string | null;
  @Input() size = 36;
  @Input() ring = false;
  @Input() tip = false;
  /** small status dot: ok | warn | bad | off */
  @Input() dot: '' | 'ok' | 'warn' | 'bad' | 'off' = '';
  hue() { return hueOf(this.name); }
  initials() { return initialsOf(this.name); }
}
