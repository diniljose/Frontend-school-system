import { ChangeDetectionStrategy, Component, ElementRef, HostListener, Input, computed, inject, signal } from '@angular/core';
import { IconComponent } from './icon.component';
import { PersonAvatarComponent } from './person-avatar.component';

export interface StackPerson { name: string; photo?: string | null; note?: string; }
export interface StackGroup {
  /** e.g. "Teaches this class", "Family", "School office" */
  label: string;
  icon?: string;
  people?: StackPerson[];
  /** people we only count (e.g. 3 office staff), shown as one round "count" bubble */
  count?: number;
  countLabel?: string;
  tone?: 'brand' | 'warn' | 'muted';
}

/**
 * "Who can see this": overlapping avatars with a +N bubble.
 * Click (or Enter) opens a small card listing everyone, grouped, with why they have access.
 * On phones the card opens as a bottom sheet.
 */
@Component({
  selector: 'app-people-stack',
  standalone: true,
  imports: [IconComponent, PersonAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="stack" [class.empty]="!total()" (click)="toggle($event)" [attr.aria-expanded]="open()" [attr.aria-label]="aria()">
      @if (total()) {
        <span class="avs">
          @for (p of shown(); track $index) { <app-person-avatar [name]="p.name" [photo]="p.photo" [size]="size" [ring]="true" /> }
          @if (more() > 0) { <span class="more" [style.width.px]="size" [style.height.px]="size">+{{ more() }}</span> }
        </span>
      } @else {
        <span class="none"><app-icon name="alert" [size]="13" /> {{ emptyText }}</span>
      }
      @if (label) { <span class="lbl">{{ label }}</span> }
    </button>

    @if (open()) {
      <div class="scrim" (click)="close()"></div>
      <div class="pop" role="dialog" [attr.aria-label]="title" [style.top.px]="pos().top" [style.left.px]="pos().left" (click)="$event.stopPropagation()">
        <header><app-icon name="eye" [size]="15" /><b>{{ title }}</b><button type="button" class="x" (click)="close()" aria-label="Close"><app-icon name="x" [size]="15" /></button></header>
        <div class="body">
          @for (g of groups; track g.label) {
            @if ((g.people?.length || 0) + (g.count || 0) > 0) {
              <section>
                <h4 [class]="g.tone || ''">@if (g.icon) { <app-icon [name]="g.icon" [size]="13" /> } {{ g.label }}</h4>
                @for (p of g.people || []; track $index) {
                  <div class="row"><app-person-avatar [name]="p.name" [photo]="p.photo" [size]="30" /><div><b>{{ p.name }}</b>@if (p.note) { <small>{{ p.note }}</small> }</div></div>
                }
                @if (g.count) {
                  <div class="row"><span class="cnt">{{ g.count }}</span><div><b>{{ g.countLabel || 'people' }}</b></div></div>
                }
              </section>
            }
          }
          @if (!total()) { <p class="hint">Nobody is linked yet.</p> }
          @if (footnote) { <p class="foot"><app-icon name="info" [size]="13" /> {{ footnote }}</p> }
        </div>
      </div>
    }
  `,
  styles: [`
    :host { display: inline-flex; position: relative; max-width: 100%; }
    .stack { display: inline-flex; align-items: center; gap: 8px; padding: 3px 8px 3px 3px; margin: -3px 0; border: 0; border-radius: 999px; background: transparent; cursor: pointer; color: var(--text-secondary); font: inherit; max-width: 100%; }
    .stack:hover { background: color-mix(in srgb, var(--brand) 8%, transparent); }
    .stack:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .avs { display: inline-flex; align-items: center; }
    .avs > * + * { margin-left: -8px; }
    .more { display: inline-grid; place-items: center; border-radius: 50%; margin-left: -8px; font-size: 11px; font-weight: 800; color: var(--text-secondary); background: var(--bg-muted); box-shadow: 0 0 0 2px var(--bg-surface-solid, #fff); }
    .lbl { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .none { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 650; color: var(--warning-base); padding: 3px 4px; }
    .scrim { position: fixed; inset: 0; z-index: 1090; }
    .pop { position: fixed; z-index: 1100; width: 300px; max-height: min(420px, 70vh); display: flex; flex-direction: column; border-radius: 16px; overflow: hidden;
      background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: 0 24px 60px -20px rgba(0,0,0,.35); animation: pop .16s ease-out; text-align: left; }
    @keyframes pop { from { opacity: 0; transform: translateY(-4px) scale(.98); } }
    header { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--border-light); color: var(--brand); }
    header b { flex: 1; color: var(--text-primary); font-size: 14px; }
    .x { border: 0; background: none; color: var(--text-muted); cursor: pointer; padding: 4px; border-radius: 8px; display: grid; } .x:hover { background: var(--bg-muted); }
    .body { overflow: auto; padding: 6px 14px 12px; }
    section { padding: 8px 0; } section + section { border-top: 1px dashed var(--border-light); }
    h4 { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-size: 12px; font-weight: 750; color: var(--text-muted); }
    h4.brand { color: var(--brand); } h4.warn { color: var(--warning-base); }
    .row { display: flex; align-items: center; gap: 10px; padding: 5px 0; }
    .row b { display: block; font-size: 13.5px; font-weight: 650; color: var(--text-primary); } .row small { display: block; font-size: 12px; color: var(--text-muted); }
    .cnt { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 800; background: var(--bg-muted); color: var(--text-secondary); flex-shrink: 0; }
    .hint { color: var(--text-muted); font-size: 13px; margin: 8px 0; }
    .foot { display: flex; gap: 6px; align-items: flex-start; color: var(--text-muted); font-size: 12px; margin: 8px 0 0; padding-top: 8px; border-top: 1px solid var(--border-light); }
    @media (max-width: 640px) {
      .scrim { background: rgba(0,0,0,.35); }
      .pop { left: 0 !important; right: 0; top: auto !important; bottom: 0; width: auto; max-height: 75vh; border-radius: 20px 20px 0 0; animation: sheet .2s ease-out; }
      @keyframes sheet { from { transform: translateY(30%); opacity: 0; } }
    }
  `],
})
export class PeopleStackComponent {
  private el = inject(ElementRef<HTMLElement>);
  @Input() groups: StackGroup[] = [];
  @Input() max = 4;
  @Input() size = 26;
  @Input() title = 'Who can see this';
  @Input() label = '';
  @Input() emptyText = 'Nobody yet';
  @Input() footnote = '';

  readonly open = signal(false);
  readonly pos = signal({ top: 0, left: 0 });

  private everyone(): StackPerson[] { return this.groups.flatMap(g => g.people || []); }
  total(): number { return this.everyone().length + this.groups.reduce((s, g) => s + (g.count || 0), 0); }
  shown(): StackPerson[] { return this.everyone().slice(0, this.max); }
  more(): number { return this.total() - this.shown().length; }
  aria(): string { const n = this.total(); return n ? `${n} ${n === 1 ? 'person' : 'people'} — ${this.title}. Show who.` : `${this.emptyText}. ${this.title}.`; }

  toggle(e: Event): void {
    e.stopPropagation();
    if (this.open()) { this.close(); return; }
    const r = (this.el.nativeElement as HTMLElement).getBoundingClientRect();
    const w = 300, h = 420, m = 8;
    let left = Math.min(Math.max(m, r.left), window.innerWidth - w - m);
    let top = r.bottom + 6;
    if (top + h > window.innerHeight && r.top - h - 6 > m) top = r.top - Math.min(h, window.innerHeight * .7) - 6;
    this.pos.set({ top: Math.max(m, top), left });
    this.open.set(true);
  }
  close(): void { this.open.set(false); }

  @HostListener('document:keydown.escape') onEsc() { this.close(); }
  @HostListener('window:scroll') onScroll() { if (this.open() && window.innerWidth > 640) this.close(); }
}
