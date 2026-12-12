import { Component, ElementRef, EventEmitter, Input, OnChanges, OnInit, Output, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeeActivityService, ReasonKind } from '../../core/services/fee-activity.service';
import { IconComponent } from './icon.component';

/**
 * Reason chips: the usual reasons + every reason this school has typed before.
 * "+ New reason" opens a small box; what you type becomes a chip straight away
 * and is remembered for next time once it is saved on a bill.
 */
@Component({
  selector: 'app-reason-picker',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <div class="rp">
      @for (r of list(); track r) {
        <button type="button" class="chip" [class.active]="value === r" (click)="choose(r)">
          @if (value === r) { <app-icon name="check" [size]="12" [stroke]="3" /> } {{ r }}
        </button>
      }
      @if (!adding()) {
        <button type="button" class="chip add" (click)="startAdd()"><app-icon name="plus" [size]="13" [stroke]="2.5" /> New reason</button>
      }
    </div>
    @if (adding()) {
      <div class="rp-new">
        <input #box class="form-input" [(ngModel)]="draft" [attr.maxlength]="max" placeholder="Type the reason, e.g. Sports quota"
          aria-label="New reason" (keydown.enter)="$event.preventDefault(); addDraft()" (keydown.escape)="adding.set(false)" />
        <button type="button" class="btn btn-primary btn-sm" [disabled]="!draft.trim()" (click)="addDraft()">Use</button>
        <button type="button" class="btn btn-ghost btn-sm" (click)="adding.set(false)">Cancel</button>
      </div>
    }
  `,
  styles: [`
    .rp { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { display: inline-flex; align-items: center; gap: 4px; }
    .chip.add { border-style: dashed; color: var(--brand); border-color: color-mix(in srgb, var(--brand) 45%, transparent); background: transparent; font-weight: 700; }
    .chip.add:hover { background: var(--brand-softer); }
    .rp-new { display: flex; gap: 6px; margin-top: 8px; align-items: center; animation: au-pop .15s both; }
    .rp-new input { flex: 1; min-width: 0; }
  `],
})
export class ReasonPickerComponent implements OnInit, OnChanges {
  private activity = inject(FeeActivityService);

  /** Which list of past reasons to add (discount, fine, …). */
  @Input() kind: ReasonKind = 'discount';
  @Input() defaults: string[] = [];
  @Input() value = '';
  @Input() max = 80;
  @Output() valueChange = new EventEmitter<string>();
  @ViewChild('box') box?: ElementRef<HTMLInputElement>;

  readonly list = signal<string[]>([]);
  readonly adding = signal(false);
  draft = '';
  private used: Partial<Record<ReasonKind, string[]>> = {};

  ngOnInit(): void {
    this.rebuild();
    this.activity.reasons().subscribe({ next: r => { this.used = r || {}; this.rebuild(); }, error: () => {} });
  }

  ngOnChanges(): void { this.rebuild(); }

  private rebuild(): void {
    const merged = FeeActivityService.merge(this.defaults, this.used[this.kind]);
    // a reason that is selected but not in the list (e.g. editing an old rule) still shows
    if (this.value?.trim() && !merged.some(r => r.toLowerCase() === this.value.trim().toLowerCase())) merged.push(this.value.trim());
    this.list.set(merged.slice(0, 14));
  }

  choose(r: string): void { this.value = r; this.valueChange.emit(r); }

  startAdd(): void {
    this.draft = '';
    this.adding.set(true);
    setTimeout(() => this.box?.nativeElement.focus());
  }

  addDraft(): void {
    const r = this.draft.trim().replace(/\s+/g, ' ').slice(0, this.max);
    if (!r) return;
    this.adding.set(false);
    this.choose(r);
    this.rebuild();
  }
}
