import { Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../../shared/components/icon.component';
import { ToastService } from '../../core/services/toast.service';
import { TestImgDirective, TestMediaService } from './test-media';
import { PaperItem, QType, TYPES, blanks, nextOptionId, problemOf } from './tests.models';

/** One question on a paper. Edits change the item in place and emit `changed` (the builder saves). */
@Component({
  selector: 'app-question-card',
  standalone: true,
  imports: [FormsModule, IconComponent, TestImgDirective],
  template: `
    <article class="qc" [class.open]="open" [class.has-problem]="!!problem()" (focusin)="open = true">
      <header class="qh">
        <span class="drag" cdkDragHandle title="Drag to move" aria-hidden="true"><app-icon name="drag" [size]="16" /></span>
        <span class="num">Q{{ number }}</span>
        <select class="form-select type" [ngModel]="item.body.type" (ngModelChange)="setType($event)" [disabled]="locked" [attr.aria-label]="'Question ' + number + ' type'">
          @for (t of types; track t.value) { <option [value]="t.value">{{ t.label }}</option> }
        </select>
        <span class="sp"></span>
        <label class="mk">
          <input type="number" min="0" max="1000" step="0.5" class="form-input" [(ngModel)]="item.marks" (ngModelChange)="emit()" [disabled]="locked" [attr.aria-label]="'Marks for question ' + number" />
          <span>{{ item.marks === 1 ? 'mark' : 'marks' }}</span>
        </label>
      </header>

      <div class="qtext">
        <textarea #qtext class="form-input" rows="2" [(ngModel)]="item.body.text" (ngModelChange)="emit()" [disabled]="locked"
          [placeholder]="placeholder()" [attr.aria-label]="'Question ' + number"></textarea>
        @if (item.body.type === 'fill_blank' && !locked) {
          <button type="button" class="btn btn-ghost btn-sm" (click)="insertBlank()" title="Put a blank where the cursor is"><app-icon name="plus" [size]="14" /> Blank</button>
        }
      </div>

      @if (item.body.image) {
        <figure class="pic">
          <img [appTestImg]="item.body.image" alt="Question picture" />
          @if (!locked) { <button type="button" class="btn btn-ghost btn-sm" (click)="item.body.image = null; emit()"><app-icon name="x" [size]="14" /> Remove picture</button> }
        </figure>
      }

      <!-- answers -->
      @switch (item.body.type) {
        @case ('mcq') {
          <div class="opts" role="group" [attr.aria-label]="'Options for question ' + number">
            @for (o of item.body.options; track o.id; let i = $index) {
              <div class="opt" [class.right]="o.correct">
                <button type="button" class="mark" [class.on]="o.correct" (click)="toggleRight(i)" [disabled]="locked"
                  [attr.aria-pressed]="!!o.correct" [attr.aria-label]="(o.correct ? 'Right answer: ' : 'Mark as right answer: ') + (o.text || 'option ' + (i + 1))">
                  @if (o.correct) { <app-icon name="check" [size]="14" /> } @else { {{ letter(i) }} }
                </button>
                <input class="form-input" [(ngModel)]="o.text" (ngModelChange)="emit()" [disabled]="locked" [placeholder]="'Option ' + letter(i)" (keydown.enter)="addOption($event)" />
                @if (o.image) { <img class="oimg" [appTestImg]="o.image" alt="" /> }
                @if (!locked) {
                  <label class="ic" title="Add a picture to this option"><app-icon name="image" [size]="15" /><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" (change)="upload($event, i)" hidden /></label>
                  @if ((item.body.options?.length || 0) > 2) { <button type="button" class="ic" (click)="removeOption(i)" [attr.aria-label]="'Remove option ' + letter(i)"><app-icon name="x" [size]="15" /></button> }
                }
              </div>
            }
            @if (!locked) {
              <div class="optbar">
                @if ((item.body.options?.length || 0) < 8) { <button type="button" class="btn btn-ghost btn-sm" (click)="addOption()"><app-icon name="plus" [size]="14" /> Add option</button> }
                <label class="chk"><input type="checkbox" [(ngModel)]="item.body.multi" (ngModelChange)="emit()" /> More than one right answer</label>
                @if (item.body.multi) { <label class="chk"><input type="checkbox" [(ngModel)]="item.partial" (ngModelChange)="emit()" /> Part marks for each right pick</label> }
              </div>
            }
          </div>
        }
        @case ('true_false') {
          <div class="tf" role="radiogroup" [attr.aria-label]="'Answer for question ' + number">
            <button type="button" [class.on]="item.body.answerBool === true" (click)="item.body.answerBool = true; emit()" [disabled]="locked" role="radio" [attr.aria-checked]="item.body.answerBool === true">True</button>
            <button type="button" [class.on]="item.body.answerBool === false" (click)="item.body.answerBool = false; emit()" [disabled]="locked" role="radio" [attr.aria-checked]="item.body.answerBool === false">False</button>
            <span class="hint">Tap the right answer</span>
          </div>
        }
        @case ('fill_blank') {
          <div class="acc">
            @for (b of blankList(); track $index; let i = $index) {
              <label>Answer{{ blankList().length > 1 ? ' for blank ' + (i + 1) : '' }}
                <input class="form-input" [ngModel]="accepted(i)" (ngModelChange)="setAccepted(i, $event)" [disabled]="locked" placeholder="e.g. 100 (or 100|hundred)" />
              </label>
            }
            <span class="hint">Spelling of capitals and spaces does not matter. Separate other accepted answers with |</span>
          </div>
        }
        @case ('short') {
          <div class="acc">
            <label>Accepted answers (optional)
              <input class="form-input" [(ngModel)]="shortRaw" (ngModelChange)="setList($event)" [disabled]="locked" placeholder="e.g. Pacific | Pacific Ocean" />
            </label>
            <label>Marking guide for the teacher
              <input class="form-input" [(ngModel)]="item.body.guide" (ngModelChange)="emit()" [disabled]="locked" placeholder="What a good answer has" />
            </label>
            <span class="hint">An answer that matches is marked right at once; others wait for you to mark.</span>
          </div>
        }
        @case ('long') {
          <div class="acc two">
            <label>Marking guide for the teacher
              <textarea class="form-input" rows="2" [(ngModel)]="item.body.guide" (ngModelChange)="emit()" [disabled]="locked" placeholder="Points a full answer covers"></textarea>
            </label>
            <label class="w">About how many words
              <input type="number" min="0" class="form-input" [(ngModel)]="item.body.words" (ngModelChange)="emit()" [disabled]="locked" />
            </label>
          </div>
        }
      }

      <footer class="qf">
        @if (problem(); as p) { <span class="warn"><app-icon name="alert" [size]="14" /> {{ p }}</span> }
        <span class="sp"></span>
        @if (!locked) {
          @if (!item.body.image) {
            <label class="btn btn-ghost btn-sm"><app-icon name="image" [size]="14" /> Picture<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" (change)="upload($event)" hidden /></label>
          }
          <button type="button" class="btn btn-ghost btn-sm" (click)="toBank.emit()" title="Keep this question for later papers"><app-icon name="book" [size]="14" /> Save to bank</button>
          <button type="button" class="btn btn-ghost btn-sm" (click)="duplicate.emit()"><app-icon name="copy" [size]="14" /> Copy</button>
          <button type="button" class="btn btn-ghost btn-sm" (click)="move.emit(-1)" [disabled]="first" aria-label="Move up"><app-icon name="chevron-down" [size]="14" class="up" /></button>
          <button type="button" class="btn btn-ghost btn-sm" (click)="move.emit(1)" [disabled]="last" aria-label="Move down"><app-icon name="chevron-down" [size]="14" /></button>
          <button type="button" class="btn btn-ghost btn-sm danger" (click)="remove.emit()" [attr.aria-label]="'Delete question ' + number"><app-icon name="trash" [size]="14" /></button>
        }
      </footer>
    </article>
  `,
  styles: [`
    .qc { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 14px 16px 10px; transition: border-color .15s, box-shadow .15s; }
    .qc.open, .qc:focus-within { border-color: color-mix(in srgb, var(--primary) 45%, var(--border)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 10%, transparent); }
    .qc.has-problem { border-left: 3px solid var(--warning-base); }
    .qh { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
    .drag { cursor: grab; color: var(--text-muted); display: grid; padding: 4px; border-radius: 6px; } .drag:hover { background: var(--bg-secondary); }
    .num { font-weight: 700; font-size: 14px; min-width: 30px; }
    .type { width: auto; min-width: 170px; height: 34px; font-size: 13.5px; }
    .sp { flex: 1; }
    .mk { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary); }
    .mk input { width: 72px; height: 34px; text-align: right; }
    .qtext { display: flex; gap: 8px; align-items: flex-start; }
    .qtext textarea { flex: 1; font-size: 15px; line-height: 1.45; resize: vertical; min-height: 52px; }
    .pic { margin: 10px 0 0; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
    .pic img { max-width: min(100%, 420px); max-height: 260px; border-radius: 8px; border: 1px solid var(--border); object-fit: contain; background: var(--bg-secondary); }
    .opts { margin-top: 12px; display: flex; flex-direction: column; gap: 7px; }
    .opt { display: flex; align-items: center; gap: 8px; }
    .opt input.form-input { flex: 1; height: 38px; }
    .opt.right input.form-input { border-color: color-mix(in srgb, var(--success-base) 55%, var(--border)); background: color-mix(in srgb, var(--success-base) 5%, var(--bg-surface)); }
    .mark { width: 32px; height: 32px; flex-shrink: 0; border-radius: 50%; border: 1.5px solid var(--border-strong, var(--border)); background: var(--bg-surface); color: var(--text-secondary);
      font-weight: 700; font-size: 13px; display: grid; place-items: center; cursor: pointer; text-transform: uppercase; }
    .mark:hover:not(:disabled) { border-color: var(--success-base); color: var(--success-base); }
    .mark.on { background: var(--success-base); border-color: var(--success-base); color: #fff; }
    .oimg { width: 44px; height: 44px; object-fit: cover; border-radius: 6px; border: 1px solid var(--border); }
    .ic { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; border: 0; background: none; color: var(--text-muted); cursor: pointer; }
    .ic:hover { background: var(--bg-secondary); color: var(--text-primary); }
    .optbar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; margin-top: 2px; }
    .chk { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary); cursor: pointer; }
    .tf { display: flex; gap: 8px; align-items: center; margin-top: 12px; flex-wrap: wrap; }
    .tf button { min-width: 96px; height: 38px; border-radius: 10px; border: 1.5px solid var(--border); background: var(--bg-surface); font-weight: 600; cursor: pointer; color: var(--text-primary); }
    .tf button.on { background: var(--success-base); border-color: var(--success-base); color: #fff; }
    .hint { font-size: 12.5px; color: var(--text-muted); }
    .acc { margin-top: 12px; display: grid; gap: 8px; }
    .acc.two { grid-template-columns: 1fr 150px; align-items: start; }
    .acc label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); }
    .qf { display: flex; align-items: center; gap: 2px; margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--border); flex-wrap: wrap; }
    .warn { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--warning-base); font-weight: 600; }
    .qf .btn { color: var(--text-secondary); } .qf .danger:hover { color: var(--danger-base); }
    :host ::ng-deep .up svg { transform: rotate(180deg); }
    @media (max-width: 640px) { .acc.two { grid-template-columns: 1fr; } .type { min-width: 0; flex: 1; } }
  `],
})
export class QuestionCardComponent implements OnInit {
  @Input({ required: true }) item!: PaperItem;
  @Input() number = 1;
  @Input() locked = false;
  @Input() first = false;
  @Input() last = false;
  @Output() changed = new EventEmitter<void>();
  @Output() remove = new EventEmitter<void>();
  @Output() duplicate = new EventEmitter<void>();
  @Output() toBank = new EventEmitter<void>();
  @Output() move = new EventEmitter<number>();
  @ViewChild('qtext') qtext?: ElementRef<HTMLTextAreaElement>;
  private media = inject(TestMediaService);
  private toast = inject(ToastService);
  types = TYPES;
  open = false;
  /** what the teacher typed for accepted short answers (kept as typed so the cursor does not jump) */
  shortRaw = '';
  ngOnInit(): void { this.shortRaw = (this.item.body.accepted || []).join(' | '); }

  problem() { return problemOf(this.item); }
  emit() { this.changed.emit(); }
  letter(i: number) { return String.fromCharCode(97 + i); }
  placeholder() {
    return ({ mcq: 'Type the question', true_false: 'Type a statement, e.g. "The sun rises in the east."', fill_blank: 'Type the sentence and put ___ for the blank', short: 'Type the question', long: 'Type the question or topic for the answer' } as any)[this.item.body.type];
  }

  setType(t: QType) {
    const b = this.item.body;
    b.type = t;
    if (t === 'mcq' && !(b.options || []).length) b.options = ['a', 'b', 'c', 'd'].map(id => ({ id, text: '', correct: false }));
    if (t === 'fill_blank' && !(b.accepted || []).length) b.accepted = [''];
    if (t === 'long' && !b.words) b.words = 100;
    this.emit();
  }

  toggleRight(i: number) {
    const opts = this.item.body.options || [];
    if (this.item.body.multi) opts[i].correct = !opts[i].correct;
    else opts.forEach((o, j) => (o.correct = j === i ? !o.correct : false));
    this.emit();
  }
  addOption(ev?: Event) {
    ev?.preventDefault();
    const opts = (this.item.body.options = this.item.body.options || []);
    if (opts.length >= 8) return;
    opts.push({ id: nextOptionId(opts), text: '', correct: false });
    this.emit();
    setTimeout(() => {
      const inputs = (this.qtext?.nativeElement.closest('.qc') as HTMLElement)?.querySelectorAll<HTMLInputElement>('.opt input.form-input');
      inputs?.[inputs.length - 1]?.focus();
    });
  }
  removeOption(i: number) { this.item.body.options!.splice(i, 1); this.emit(); }

  insertBlank() {
    const el = this.qtext?.nativeElement; const t = this.item.body.text || '';
    const at = el ? el.selectionStart ?? t.length : t.length;
    this.item.body.text = `${t.slice(0, at)}${t.slice(0, at) && !/\s$/.test(t.slice(0, at)) ? ' ' : ''}___${t.slice(at) && !/^\s/.test(t.slice(at)) ? ' ' : ''}${t.slice(at)}`;
    this.emit();
    setTimeout(() => el?.focus());
  }
  blankList() { return Array.from({ length: Math.max(1, blanks(this.item.body.text)) }); }
  accepted(i: number) { return (this.item.body.accepted || [])[i] || ''; }
  setAccepted(i: number, v: string) { const a = (this.item.body.accepted = [...(this.item.body.accepted || [])]); a[i] = v; this.emit(); }
  setList(v: string) { this.item.body.accepted = String(v || '').split('|').map(x => x.trim()).filter(Boolean); this.emit(); }

  async upload(ev: Event, optionIndex?: number) {
    const input = ev.target as HTMLInputElement; const f = input.files?.[0]; input.value = '';
    if (!f) return;
    try {
      const id = await this.media.upload(f);
      if (optionIndex === undefined) this.item.body.image = id; else this.item.body.options![optionIndex].image = id;
      this.emit();
    } catch (e: any) { if (!e?.shownByApp) this.toast.error(e?.error?.message || e?.message || 'Could not add the picture'); }
  }
}
