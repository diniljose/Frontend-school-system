import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges, inject } from '@angular/core';
import { IconComponent } from './icon.component';

/**
 * Details panel that slides in from the right (desktop / tablet) or up from the bottom (phone),
 * so people can look at one record without losing their place in a long list.
 * Content: [panel-head] for the header area, default slot for the body, [panel-foot] for sticky actions.
 */
@Component({
  selector: 'app-side-panel',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open) {
      <div class="sp-scrim" (click)="closed.emit()"></div>
      <aside class="sp" role="dialog" aria-modal="true" [attr.aria-label]="title" [style.--w]="width" tabindex="-1">
        <div class="sp-grab" aria-hidden="true"></div>
        <header class="sp-head">
          <div class="sp-title">
            <ng-content select="[panel-head]" />
            @if (title) { <h2>{{ title }}</h2> }
            @if (subtitle) { <p>{{ subtitle }}</p> }
          </div>
          <button type="button" class="sp-x" (click)="closed.emit()" aria-label="Close panel"><app-icon name="x" [size]="18" /></button>
        </header>
        <div class="sp-body"><ng-content /></div>
        <footer class="sp-foot"><ng-content select="[panel-foot]" /></footer>
      </aside>
    }
  `,
  styles: [`
    .sp-scrim { position: fixed; inset: 0; z-index: 1000; background: rgba(4, 20, 19, .28); backdrop-filter: blur(2px); animation: fade .2s ease-out; }
    @keyframes fade { from { opacity: 0; } }
    .sp { position: fixed; z-index: 1001; top: 10px; right: 10px; bottom: 10px; width: min(var(--w, 520px), calc(100vw - 20px)); display: flex; flex-direction: column; outline: none;
      border-radius: 22px; overflow: hidden; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: 0 30px 80px -24px rgba(0,0,0,.4);
      animation: slide .26s cubic-bezier(.2,.8,.2,1); }
    @keyframes slide { from { transform: translateX(40px); opacity: 0; } }
    .sp-grab { display: none; }
    .sp-head { display: flex; align-items: flex-start; gap: 12px; padding: 18px 18px 14px 22px; border-bottom: 1px solid var(--border-light); }
    .sp-title { flex: 1; min-width: 0; }
    .sp-title h2 { margin: 0; font-size: 20px; letter-spacing: -.01em; } .sp-title p { margin: 3px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .sp-x { border: 0; background: var(--bg-muted); color: var(--text-secondary); width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; cursor: pointer; flex-shrink: 0; }
    .sp-x:hover { color: var(--text-primary); } .sp-x:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
    .sp-body { flex: 1; overflow: auto; padding: 16px 22px 22px; overscroll-behavior: contain; }
    .sp-foot:empty { display: none; }
    .sp-foot { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 18px; border-top: 1px solid var(--border-light); background: var(--bg-surface); }
    @media (max-width: 640px) {
      .sp { top: auto; left: 0; right: 0; bottom: 0; width: 100%; height: 92dvh; border-radius: 22px 22px 0 0; animation: up .28s cubic-bezier(.2,.8,.2,1); }
      @keyframes up { from { transform: translateY(30%); opacity: 0; } }
      .sp-grab { display: block; width: 42px; height: 5px; border-radius: 3px; background: var(--border-color); margin: 8px auto 0; }
      .sp-head { padding: 10px 14px 12px 18px; } .sp-body { padding: 14px 16px 20px; }
    }
    @media (prefers-reduced-motion: reduce) { .sp, .sp-scrim { animation: none; } }
  `],
})
export class SidePanelComponent implements OnChanges, OnDestroy {
  private el = inject(ElementRef<HTMLElement>);
  @Input() open = false;
  @Input() title = '';
  @Input() subtitle = '';
  @Input() width = '520px';
  @Output() closed = new EventEmitter<void>();
  private lastFocus: HTMLElement | null = null;

  ngOnChanges(ch: SimpleChanges): void {
    if (!ch['open']) return;
    if (this.open) {
      this.lastFocus = document.activeElement as HTMLElement;
      document.body.style.overflow = 'hidden';
      setTimeout(() => (this.el.nativeElement as HTMLElement).querySelector<HTMLElement>('.sp')?.focus(), 30);
    } else this.release();
  }
  ngOnDestroy(): void { this.release(); }
  private release(): void { document.body.style.overflow = ''; this.lastFocus?.focus?.(); this.lastFocus = null; }

  @HostListener('document:keydown.escape') onEsc() { if (this.open) this.closed.emit(); }
}
