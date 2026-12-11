import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { IllustrationKind, illustrationRegistry } from '../illustrations/illustration-registry';

@Component({
  selector: 'app-illustration',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (src && !imageFailed) {
      <img
        class="illustration-image"
        [src]="src"
        [alt]="alt"
        [width]="size"
        [height]="size"
        [attr.loading]="loading"
        decoding="async"
        (error)="imageFailed = true"
      />
    } @else {
      <span class="illustration-fallback" [attr.role]="alt ? 'img' : null" [attr.aria-label]="alt || null">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10.5h8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
        </svg>
      </span>
    }
  `,
  styles: [`
    :host {
      display: inline-flex;
      flex: 0 0 auto;
      align-items: center;
      justify-content: center;
      width: var(--illustration-size, 40px);
      height: var(--illustration-size, 40px);
      vertical-align: middle;
    }
    .illustration-image { display: block; width: 100%; height: 100%; object-fit: contain; }
    .illustration-fallback { display: grid; width: 100%; height: 100%; place-items: center; color: var(--color-primary); }
    .illustration-fallback svg { display: block; width: 72%; height: 72%; }
  `]
})
export class AppIllustrationComponent implements OnChanges {
  @Input() kind: IllustrationKind = 'glyph';
  @Input() name = '';
  @Input() size = 40;
  @Input() alt = '';
  @Input() className = '';
  @Input() loading: 'lazy' | 'eager' = 'lazy';

  imageFailed = false;

  get src(): string | undefined {
    return illustrationRegistry[this.kind][this.name];
  }

  ngOnChanges(_changes: SimpleChanges): void {
    this.imageFailed = false;
  }
}
