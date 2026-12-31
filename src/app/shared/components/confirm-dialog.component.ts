import { Component, HostListener, effect, inject, ElementRef, viewChild } from '@angular/core';
import { ConfirmService } from '../../core/services/confirm.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [IconComponent],
  template: `
    @if (svc.current(); as c) {
      <div class="cd-back" (click)="svc.answer(false)"></div>
      <div class="cd" role="alertdialog" aria-modal="true" [attr.aria-labelledby]="'cd-t'" [attr.aria-describedby]="c.message ? 'cd-m' : null">
        <div class="cd-ico" [class.danger]="c.danger"><app-icon [name]="c.danger ? 'trash' : 'info'" [size]="20" /></div>
        <h2 id="cd-t">{{ c.title }}</h2>
        @if (c.message) { <p id="cd-m">{{ c.message }}</p> }
        <div class="cd-btns">
          <button type="button" class="btn btn-secondary" (click)="svc.answer(false)">{{ c.cancel || 'Cancel' }}</button>
          <button #ok type="button" class="btn" [class.btn-danger]="c.danger" [class.btn-primary]="!c.danger" (click)="svc.answer(true)">{{ c.confirm || 'Continue' }}</button>
        </div>
      </div>
    }
  `,
  styles: [`
    .cd-back { position: fixed; inset: 0; background: rgba(0,0,0,.45); backdrop-filter: blur(3px); z-index: calc(var(--z-toast) - 1); animation: fadeIn .15s ease-out; }
    .cd { position: fixed; z-index: var(--z-toast); left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(420px, calc(100vw - 32px));
      background: var(--bg-card, var(--bg-surface, #fff)); color: var(--text-primary); border: 1px solid var(--border-light); border-radius: 18px;
      padding: 22px 22px 18px; box-shadow: 0 24px 60px rgba(0,0,0,.25); animation: fadeIn .15s ease-out; }
    .cd-ico { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); margin-bottom: 12px; }
    .cd-ico.danger { background: color-mix(in srgb, var(--danger-base, #dc2626) 12%, transparent); color: var(--danger-base, #dc2626); }
    h2 { margin: 0 0 6px; font-size: 17px; line-height: 1.35; }
    p { margin: 0; color: var(--text-secondary); font-size: 14px; line-height: 1.5; white-space: pre-line; }
    .cd-btns { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; flex-wrap: wrap; }
  `],
})
export class ConfirmDialogComponent {
  readonly svc = inject(ConfirmService);
  private ok = viewChild<ElementRef<HTMLButtonElement>>('ok');
  constructor() {
    // focus the main button when the box opens, so Enter confirms and Escape cancels
    effect(() => { if (this.svc.current()) setTimeout(() => this.ok()?.nativeElement.focus(), 0); });
  }
  @HostListener('document:keydown.escape') esc() { if (this.svc.current()) this.svc.answer(false); }
}
