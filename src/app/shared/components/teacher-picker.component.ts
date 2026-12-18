import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { SchoolStructureService } from '../../core/services/school-structure.service';
import { IconComponent } from './icon.component';
import { PersonAvatarComponent } from './person-avatar.component';

export interface PickedTeacher { _id: string; name: string; photo?: string; }

/**
 * Search-as-you-type teacher chooser. Shows what each teacher already does, so the right person
 * is easy to spot even in a big school. With [preferSubjectId] people who already teach that subject come first.
 */
@Component({
  selector: 'app-teacher-picker',
  standalone: true,
  imports: [FormsModule, IconComponent, PersonAvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tp" [class.open]="open()">
      <div class="field">
        <app-icon name="search" [size]="15" />
        <input #inp type="text" [placeholder]="placeholder" [ngModel]="q()" (ngModelChange)="type($event)" (focus)="show()" (keydown)="key($event)"
          role="combobox" [attr.aria-expanded]="open()" aria-autocomplete="list" [attr.aria-label]="placeholder" autocomplete="off" />
        @if (busy()) { <span class="spin" aria-hidden="true"></span> }
      </div>
      @if (open()) {
        <div class="list" role="listbox">
          @if (clearable) {
            <button type="button" class="opt none" role="option" (mousedown)="choose(null, $event)"><span class="nob"><app-icon name="x" [size]="14" /></span><div><b>{{ clearLabel }}</b></div></button>
          }
          @for (g of groups(); track g.label) {
            @if (g.items.length) {
              @if (g.label) { <div class="gl">{{ g.label }}</div> }
              @for (t of g.items; track t._id; let i = $index) {
                <button type="button" class="opt" role="option" [class.act]="t._id === activeId()" [class.cur]="t._id === currentId" (mousedown)="choose(t, $event)">
                  <app-person-avatar [name]="t.name" [photo]="t.photo" [size]="30" />
                  <div><b>{{ t.name }} @if (t._id === currentId) { <em>now</em> }</b><small>{{ load(t) }}</small></div>
                </button>
              }
            }
          }
          @if (!busy() && !count()) { <p class="empty">No teacher matches “{{ q() }}”.</p> }
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; position: relative; }
    .field { display: flex; align-items: center; gap: 8px; padding: 0 12px; height: 42px; border-radius: 12px; border: 1px solid var(--border-color); background: var(--bg-surface-solid); color: var(--text-muted); }
    .field:focus-within { border-color: var(--brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 18%, transparent); }
    input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; color: var(--text-primary); font-size: 14px; }
    .spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--border-color); border-top-color: var(--brand); animation: s .7s linear infinite; } @keyframes s { to { transform: rotate(360deg); } }
    .list { position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 50; max-height: 320px; overflow: auto; padding: 6px; border-radius: 14px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: 0 20px 50px -18px rgba(0,0,0,.35); }
    .gl { padding: 8px 10px 4px; font-size: 11.5px; font-weight: 750; color: var(--text-muted); }
    .opt { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; border-radius: 10px; background: none; text-align: left; cursor: pointer; font: inherit; color: var(--text-primary); }
    .opt:hover, .opt.act { background: color-mix(in srgb, var(--brand) 9%, transparent); }
    .opt b { display: block; font-size: 13.5px; font-weight: 650; } .opt small { display: block; font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    .opt > div { min-width: 0; flex: 1; }
    .opt em { font-style: normal; font-size: 11px; font-weight: 750; color: var(--brand); background: var(--brand-soft); padding: 1px 7px; border-radius: 999px; margin-left: 4px; }
    .nob { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--bg-muted); color: var(--text-muted); }
    .none b { color: var(--text-secondary); }
    .empty { margin: 10px; color: var(--text-muted); font-size: 13px; }
  `],
})
export class TeacherPickerComponent implements OnDestroy {
  private api = inject(SchoolStructureService);
  private el = inject(ElementRef<HTMLElement>);
  @Input() placeholder = 'Search teachers by name';
  @Input() preferSubjectId = '';
  @Input() preferLabel = 'Already teach this subject';
  @Input() currentId = '';
  @Input() clearable = false;
  @Input() clearLabel = 'Nobody';
  @Input() autofocus = false;
  @Output() picked = new EventEmitter<PickedTeacher | null>();

  readonly q = signal('');
  readonly open = signal(false);
  readonly busy = signal(false);
  readonly groups = signal<{ label: string; items: any[] }[]>([]);
  readonly activeId = signal('');
  private timer: any;

  ngAfterViewInit(): void { if (this.autofocus) setTimeout(() => (this.el.nativeElement as HTMLElement).querySelector('input')?.focus(), 50); }
  ngOnDestroy(): void { clearTimeout(this.timer); }

  count(): number { return this.groups().reduce((s, g) => s + g.items.length, 0); }
  load(t: any): string {
    const parts: string[] = [];
    if (t.classTeacherOf?.length) parts.push('Class teacher · ' + t.classTeacherOf.map((c: any) => `${c.className}${c.section ? ' ' + c.section : ''}`).join(', '));
    const subs = new Map<string, number>();
    for (const x of t.teaches || []) subs.set(x.subject.name, (subs.get(x.subject.name) || 0) + (x.sections?.length || 1));
    for (const [n, c] of subs) parts.push(`${n} · ${c} section${c === 1 ? '' : 's'}`);
    return parts.join('  ·  ') || [t.designation, t.department].filter(Boolean).join(' · ') || 'No classes yet';
  }

  show(): void { this.open.set(true); if (!this.groups().length) this.fetch(); }
  type(v: string): void { this.q.set(v); this.open.set(true); clearTimeout(this.timer); this.timer = setTimeout(() => this.fetch(), 220); }

  private fetch(): void {
    const search = this.q().trim();
    this.busy.set(true);
    const prefer$ = this.preferSubjectId && !search ? this.api.teachers({ subjectId: this.preferSubjectId, limit: 6 }) : of(null);
    forkJoin([prefer$, this.api.teachers({ search: search || undefined, limit: 12 })]).subscribe({
      next: ([pref, all]: any[]) => {
        const p = pref?.data || [];
        const ids = new Set(p.map((x: any) => x._id));
        const rest = (all?.data || []).filter((x: any) => !ids.has(x._id));
        this.groups.set(p.length ? [{ label: this.preferLabel, items: p }, { label: 'Everyone else', items: rest }] : [{ label: '', items: rest }]);
        this.activeId.set((p[0] || rest[0])?._id || '');
        this.busy.set(false);
      },
      error: () => this.busy.set(false),
    });
  }

  key(e: KeyboardEvent): void {
    const flat = this.groups().flatMap(g => g.items);
    const i = flat.findIndex(x => x._id === this.activeId());
    if (e.key === 'ArrowDown') { e.preventDefault(); this.open.set(true); this.activeId.set(flat[Math.min(flat.length - 1, i + 1)]?._id || ''); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.activeId.set(flat[Math.max(0, i - 1)]?._id || ''); }
    else if (e.key === 'Enter') { e.preventDefault(); const t = flat[i]; if (t) this.choose(t); }
    else if (e.key === 'Escape') { if (this.open()) { e.stopPropagation(); this.open.set(false); } }
  }

  choose(t: any | null, e?: Event): void {
    e?.preventDefault();
    this.open.set(false);
    this.picked.emit(t ? { _id: t._id, name: t.name, photo: t.photo } : null);
  }

  @HostListener('document:mousedown', ['$event']) outside(e: Event) {
    if (this.open() && !(this.el.nativeElement as HTMLElement).contains(e.target as Node)) this.open.set(false);
  }
}
