import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { CurrencyService } from '../../core/services/currency.service';
import { IconComponent } from '../../shared/components/icon.component';
import { ReasonPickerComponent } from '../../shared/components/reason-picker.component';
import { FeeActivityService } from '../../core/services/fee-activity.service';

export type AdjKind = 'waiver' | 'discount' | 'extra';

export interface FeeAdjustment {
  _id: string;
  student: any;
  academicYear: string;
  kind: AdjKind;
  valueType: 'percent' | 'amount';
  value: number;
  feeHeads: string[];
  label: string;
  repeat: 'every' | 'once';
  startDate: string;
  endDate?: string;
  isActive: boolean;
  usedOnFee?: string;
  note?: string;
}

const REASONS: Record<AdjKind, string[]> = {
  waiver: ['Staff child', 'Free seat (RTE)', 'Financial help', 'Orphan support', 'Management quota'],
  discount: ['Sibling discount', 'Staff child', 'Scholarship', 'Merit', 'Financial help', 'Early payment'],
  extra: ['Hostel', 'Lunch', 'Extra classes', 'Activity club', 'Late admission', 'Damage / loss'],
};

const KINDS: { key: AdjKind; title: string; sub: string; icon: string }[] = [
  { key: 'discount', title: 'Discount', sub: 'Pays less: % or a fixed amount off', icon: 'tag' },
  { key: 'waiver', title: 'Full waiver', sub: 'Pays nothing for the chosen fees', icon: 'shield' },
  { key: 'extra', title: 'Extra charge', sub: 'Pays more: hostel, lunch, etc.', icon: 'plus-circle' },
];

interface Pickable { _id: string; name: string; admissionNumber?: string; section?: string }

/**
 * One form for every "special fee" case:
 *  - one student (from the student page)          → [student] set
 *  - many students / a whole class (Fees page)     → picker shown
 *  - editing an existing rule                      → [editing] set
 */
@Component({
  selector: 'app-fee-adjustment-form',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, ReasonPickerComponent],
  template: `
    <div class="fa-backdrop" (click)="close()">
      <div class="fa" role="dialog" [attr.aria-label]="title()" (click)="$event.stopPropagation()">
        <header class="fa-head">
          <div>
            <h2>{{ title() }}</h2>
            <p>{{ editing ? 'Changes apply to unpaid bills too.' : 'Set once: it is applied to every new bill automatically.' }}</p>
          </div>
          <button class="close-btn" (click)="close()" aria-label="Close"><app-icon name="x" [size]="18" /></button>
        </header>

        <div class="fa-body">
          <!-- 1. What -->
          <label class="lbl">What do you want to give?</label>
          <div class="kinds">
            @for (k of kinds; track k.key) {
              <button [class]="'kind k-' + k.key + (kind() === k.key ? ' on' : '')" (click)="setKind(k.key)">
                <app-icon [name]="k.icon" [size]="20" />
                <strong>{{ k.title }}</strong><small>{{ k.sub }}</small>
              </button>
            }
          </div>

          @if (kind() !== 'waiver') {
            <div class="row">
              <div class="val">
                <label class="lbl">{{ kind() === 'extra' ? 'Charge' : 'Discount' }}</label>
                <div class="val-input">
                  <input class="form-input" type="number" min="0" [max]="valueType() === 'percent' && kind() === 'discount' ? 100 : null"
                    [ngModel]="value()" (ngModelChange)="value.set(+$event)" placeholder="0" aria-label="Value" />
                  <div class="seg">
                    <button [class.active]="valueType() === 'percent'" (click)="valueType.set('percent')">%</button>
                    <button [class.active]="valueType() === 'amount'" (click)="valueType.set('amount')">{{ symbol() }}</button>
                  </div>
                </div>
                @if (kind() === 'discount' && valueType() === 'percent') {
                  <div class="quick">@for (p of [5, 10, 25, 50]; track p) { <button class="chip" [class.active]="value() === p" (click)="value.set(p)">{{ p }}%</button> }</div>
                }
              </div>
            </div>
          }

          <!-- 2. Reason -->
          <label class="lbl">Reason <span class="opt">(shown on the bill and receipt)</span></label>
          <app-reason-picker [kind]="kind()" [defaults]="reasons()" [value]="label()" (valueChange)="label.set($event)" [max]="80" />

          <!-- 3. Which fees -->
          <label class="lbl">On which fees?</label>
          <div class="quick">
            <button class="chip" [class.active]="!heads().size" (click)="clearHeads()"><app-icon name="check-circle" [size]="13" /> All fees</button>
            @for (h of headOptions(); track h) {
              <button class="chip" [class.active]="heads().has(h)" (click)="toggleHead(h)">{{ h }}</button>
            }
          </div>

          <!-- 4. When -->
          <div class="row three">
            <div>
              <label class="lbl">From</label>
              <select class="form-select" [ngModel]="from()" (ngModelChange)="from.set($event)">
                @for (m of months(); track m.value) { <option [value]="m.value">{{ m.label }}</option> }
              </select>
            </div>
            <div>
              <label class="lbl">Until</label>
              <select class="form-select" [ngModel]="until()" (ngModelChange)="until.set($event)" [disabled]="repeat() === 'once'">
                <option value="">End of school year</option>
                @for (m of monthsAfterFrom(); track m.value) { <option [value]="m.endValue">{{ m.label }}</option> }
              </select>
            </div>
            <div>
              <label class="lbl">How often</label>
              <div class="seg wide">
                <button [class.active]="repeat() === 'every'" (click)="repeat.set('every')">Every bill</button>
                <button [class.active]="repeat() === 'once'" (click)="repeat.set('once')">Next bill only</button>
              </div>
            </div>
          </div>

          <!-- 5. Students -->
          @if (!student && !editing) {
            <div class="lbl-row">
              <label class="lbl">Students</label>
              <span class="count">{{ picked().size }} selected</span>
            </div>
            <div class="row">
              <select class="form-select" [ngModel]="classId()" (ngModelChange)="pickClass($event)" aria-label="Class">
                <option value="">Choose a class…</option>
                @for (c of classes; track c._id) { <option [value]="c._id">{{ c.name }}</option> }
              </select>
              <input class="form-input" [ngModel]="search()" (ngModelChange)="search.set($event)" placeholder="Search name or admission no." [disabled]="!classId()" />
            </div>
            @if (classId()) {
              <div class="pick-tools">
                <button class="chip" (click)="selectAllShown()"><app-icon name="check-circle" [size]="13" /> Select all {{ filtered().length }}</button>
                @if (picked().size) { <button class="chip ghost" (click)="clearPicked()">Clear</button> }
              </div>
              <div class="pick-list">
                @if (loadingStudents()) { <div class="muted pad">Loading students…</div> }
                @for (s of filtered(); track s._id) {
                  <label class="pick" [class.on]="picked().has(s._id)">
                    <input type="checkbox" [checked]="picked().has(s._id)" (change)="togglePick(s)" />
                    <span class="nm">{{ s.name }}</span>
                    <span class="muted">{{ s.admissionNumber }}{{ s.section ? ' · ' + s.section : '' }}</span>
                  </label>
                } @empty { @if (!loadingStudents()) { <div class="muted pad">No students found</div> } }
              </div>
            }
            @if (pickedOtherClasses()) { <small class="muted">Includes {{ pickedOtherClasses() }} {{ pickedOtherClasses() === 1 ? 'student' : 'students' }} picked from other classes.</small> }
          }

          <div class="summary">
            <app-icon name="info" [size]="16" />
            <span>{{ summaryText() }}</span>
          </div>
        </div>

        <footer class="fa-foot">
          <label class="mini"><input type="checkbox" [(ngModel)]="applyToUnpaid" /> Also update unpaid bills</label>
          <div class="nav">
            @if (whyNot()) { <span class="why-not">{{ whyNot() }}</span> }
            <button class="btn btn-ghost" (click)="close()">Cancel</button>
            <button class="btn btn-primary" (click)="save()" [disabled]="saving() || !valid()">
              @if (saving()) { <span class="spinner-sm"></span> Saving… } @else { <app-icon name="check" [size]="16" /> {{ saveLabel() }} }
            </button>
          </div>
        </footer>
      </div>
    </div>
  `,
  styles: [`
    .why-not { color: var(--warning-base, #b45309); font-size: 12.5px; font-weight: 600; margin-right: 6px; }
    .fa-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px;
      background: color-mix(in srgb, #041014 55%, transparent); backdrop-filter: blur(6px); animation: au-fade .15s both; }
    .fa { width: min(720px, 100%); max-height: min(92vh, 940px); display: flex; flex-direction: column; overflow: hidden;
      background: var(--bg-surface-solid); border: 1px solid var(--border-color); border-radius: var(--radius-2xl); box-shadow: var(--shadow-xl); animation: au-pop .2s both; }
    .fa-head { display: flex; justify-content: space-between; gap: 12px; padding: 20px 24px 12px; border-bottom: 1px solid var(--border-light); }
    .fa-head h2 { margin: 0; font-size: 19px; font-weight: 800; }
    .fa-head p { margin: 2px 0 0; color: var(--text-muted); font-size: 13px; }
    .fa-body { flex: 1; overflow-y: auto; padding: 14px 24px 18px; display: flex; flex-direction: column; gap: 8px; }
    .fa-body > * { flex-shrink: 0; }
    .lbl { display: block; font-size: 12.5px; font-weight: 700; color: var(--text-secondary); margin: 8px 0 2px; }
    .opt { font-weight: 500; color: var(--text-muted); }
    .lbl-row { display: flex; justify-content: space-between; align-items: baseline; }
    .count, .muted { font-size: 12px; color: var(--text-muted); }
    .pad { padding: 10px; }
    .kinds { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .kind { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding: 12px; text-align: left; cursor: pointer;
      border-radius: var(--radius-lg); border: 1.5px solid var(--border-color); background: var(--bg-input); color: var(--text-secondary); }
    .kind strong { color: var(--text-primary); font-size: 14px; margin-top: 4px; } .kind small { font-size: 11.5px; color: var(--text-muted); }
    .kind.on { border-color: var(--brand); background: var(--brand-softer); box-shadow: 0 0 0 3px var(--brand-ring); color: var(--brand); }
    .kind.k-extra.on { border-color: var(--warning-base); background: color-mix(in srgb, var(--warning-base) 9%, transparent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--warning-base) 22%, transparent); color: var(--warning-base); }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .row.three { grid-template-columns: 1fr 1fr 1.1fr; }
    .val { grid-column: 1 / -1; }
    .val-input { display: flex; gap: 8px; max-width: 320px; }
    .val-input input { flex: 1; font-size: 18px; font-weight: 700; }
    .seg { display: inline-flex; border: 1px solid var(--border-color); border-radius: var(--radius-md); overflow: hidden; background: var(--bg-input); }
    .seg button { border: 0; background: none; padding: 0 14px; min-height: var(--control-h, 40px); cursor: pointer; font-weight: 700; color: var(--text-muted); }
    .seg button.active { background: var(--brand); color: var(--on-brand); }
    .seg.wide { display: flex; } .seg.wide button { flex: 1; padding: 0 8px; font-size: 12.5px; }
    .quick { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0; }
    .chip.ghost { border-style: dashed; }
    .pick-tools { display: flex; gap: 6px; }
    .pick-list { max-height: 220px; overflow: auto; border: 1px solid var(--border-color); border-radius: var(--radius-md); }
    .pick { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-bottom: 1px solid var(--border-light); cursor: pointer; font-size: 13.5px; }
    .pick:last-child { border-bottom: 0; }
    .pick.on { background: var(--brand-softer); }
    .pick .nm { flex: 1; font-weight: 600; }
    .summary { display: flex; gap: 8px; align-items: flex-start; margin-top: 8px; padding: 12px 14px; border-radius: var(--radius-lg); font-size: 13.5px;
      background: var(--bg-muted); border: 1px solid var(--border-light); color: var(--text-secondary); }
    .summary app-icon { color: var(--brand); margin-top: 1px; }
    .fa-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 24px; border-top: 1px solid var(--border-light);
      background: color-mix(in srgb, var(--bg-muted) 60%, transparent); }
    .mini { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; color: var(--text-secondary); }
    .nav { display: flex; gap: 8px; }
    @media (max-width: 640px) {
      .kinds, .row, .row.three { grid-template-columns: 1fr; }
      .fa-foot { flex-direction: column; align-items: stretch; } .nav { justify-content: flex-end; }
    }
  `],
})
export class FeeAdjustmentFormComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private activity = inject(FeeActivityService);
  private currency = inject(CurrencyService);

  /** One student (from the student page) */
  @Input() student: { _id: string; name: string } | null = null;
  /** Existing rule to edit */
  @Input() editing: FeeAdjustment | null = null;
  @Input() academicYearId = '';
  @Input() academicYears: any[] = [];
  @Input() classes: any[] = [];
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<{ created?: number; billsUpdated: number }>();

  readonly kinds = KINDS;

  readonly kind = signal<AdjKind>('discount');
  readonly valueType = signal<'percent' | 'amount'>('percent');
  readonly value = signal<number>(10);
  readonly label = signal('');
  readonly heads = signal<Set<string>>(new Set());
  readonly headOptions = signal<string[]>(['Tuition', 'Exam', 'Transport']);
  readonly from = signal('');
  readonly until = signal('');
  readonly repeat = signal<'every' | 'once'>('every');
  readonly saving = signal(false);
  applyToUnpaid = true;

  // student picker
  readonly classId = signal('');
  readonly search = signal('');
  readonly classStudents = signal<Pickable[]>([]);
  readonly picked = signal<Map<string, Pickable>>(new Map());
  readonly loadingStudents = signal(false);


  symbol(): string { return this.currency.currencySymbol(); }
  readonly reasons = computed(() => REASONS[this.kind()]);
  readonly title = computed(() => this.editing
    ? 'Edit special fee'
    : this.student ? `Special fee for ${this.student.name}` : 'Discount, waiver or extra charge');

  private year = computed(() => this.academicYears.find(y => y._id === (this.editing?.academicYear || this.academicYearId))
    || this.academicYears.find(y => y.isCurrent) || this.academicYears[0]);

  readonly months = computed(() => {
    const y = this.year();
    const now = new Date();
    const start = y?.startDate ? new Date(y.startDate) : new Date(now.getFullYear(), 0, 1);
    const end = y?.endDate ? new Date(y.endDate) : new Date(start.getFullYear(), start.getMonth() + 11, 28);
    const out: { value: string; endValue: string; label: string }[] = [];
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= end && out.length < 24; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      out.push({ value: this.ymd(d), endValue: this.ymd(last), label: d.toLocaleString(undefined, { month: 'long', year: 'numeric' }) });
    }
    return out;
  });
  readonly monthsAfterFrom = computed(() => this.months().filter(m => m.value >= this.from()));

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const list = this.classStudents();
    return q ? list.filter(s => s.name.toLowerCase().includes(q) || (s.admissionNumber || '').toLowerCase().includes(q)) : list;
  });
  readonly pickedOtherClasses = computed(() => {
    const here = new Set(this.classStudents().map(s => s._id));
    return [...this.picked().keys()].filter(id => !here.has(id)).length;
  });

  private ymd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  ngOnInit(): void {
    const e = this.editing;
    if (e) {
      this.kind.set(e.kind);
      this.valueType.set(e.valueType || 'percent');
      this.value.set(e.value);
      this.label.set(e.label);
      this.heads.set(new Set(e.feeHeads || []));
      this.repeat.set(e.repeat || 'every');
      this.from.set(this.ymd(new Date(new Date(e.startDate).getFullYear(), new Date(e.startDate).getMonth(), 1)));
      this.until.set(e.endDate ? this.ymd(new Date(e.endDate)) : '');
    } else {
      this.label.set(REASONS.discount[0]);
      const now = new Date();
      const current = this.ymd(new Date(now.getFullYear(), now.getMonth(), 1));
      const months = this.months();
      this.from.set(months.find(m => m.value === current)?.value || months[0]?.value || current);
    }
    this.loadHeads();
  }

  private loadHeads(): void {
    this.api.get<any>('/fees/structures', { limit: 100 }).subscribe({
      next: (res: any) => {
        const list = res?.data?.data || res?.data || res || [];
        const names = new Set<string>();
        (Array.isArray(list) ? list : []).forEach((s: any) => (s.components || []).forEach((c: any) => c?.name && names.add(String(c.name).trim())));
        (this.editing?.feeHeads || []).forEach(h => names.add(h));
        if (names.size) this.headOptions.set([...names].sort());
      },
    });
  }

  setKind(k: AdjKind): void {
    const prev = this.kind();
    this.kind.set(k);
    if (REASONS[prev].includes(this.label()) || !this.label()) this.label.set(REASONS[k][0]);
    if (k === 'extra') { this.valueType.set('amount'); if (this.value() === 10) this.value.set(0); }
    if (k === 'discount' && prev !== 'discount') { this.valueType.set('percent'); this.value.set(10); }
  }
  clearHeads(): void { this.heads.set(new Set()); }
  clearPicked(): void { this.picked.set(new Map()); }
  toggleHead(h: string): void { const s = new Set(this.heads()); s.has(h) ? s.delete(h) : s.add(h); this.heads.set(s); }

  pickClass(id: string): void {
    this.classId.set(id);
    this.search.set('');
    this.classStudents.set([]);
    if (!id) return;
    this.loadingStudents.set(true);
    // the server sends at most 500 students a page: read every page of a big class
    const all: any[] = [];
    const page = (n: number) => this.api.get<any>('/students', { classId: id, status: 'active', limit: 500, page: n }).subscribe({
      next: (res: any) => {
        if (this.classId() !== id) return;   // another class was picked meanwhile
        const d = res?.data ?? res; const list = d?.data || d?.items || (Array.isArray(d) ? d : []);
        all.push(...(Array.isArray(list) ? list : []));
        const pages = Number(d?.totalPages || d?.pages || 1);
        if (n < pages) { page(n + 1); return; }
        this.classStudents.set(all.map((s: any) => ({
          _id: s._id, name: `${s.firstName || ''} ${s.lastName || ''}`.trim(),
          admissionNumber: s.admissionNumber, section: s.currentSection || s.section,
        })).sort((a: Pickable, b: Pickable) => a.name.localeCompare(b.name)));
        this.loadingStudents.set(false);
      },
      error: () => this.loadingStudents.set(false),
    });
    page(1);
  }
  togglePick(s: Pickable): void { const m = new Map(this.picked()); m.has(s._id) ? m.delete(s._id) : m.set(s._id, s); this.picked.set(m); }
  selectAllShown(): void { const m = new Map(this.picked()); this.filtered().forEach(s => m.set(s._id, s)); this.picked.set(m); }

  private studentCount(): number { return this.editing ? 1 : this.student ? 1 : this.picked().size; }

  valid(): boolean {
    if (!this.label().trim()) return false;
    if (this.kind() !== 'waiver') {
      const v = Number(this.value());
      if (!(v > 0)) return false;
      if (this.kind() === 'discount' && this.valueType() === 'percent' && v > 100) return false;
    }
    return this.studentCount() > 0;
  }

  /** what is still missing before Save works, in plain words ('' when ready) */
  whyNot(): string {
    if (!this.label().trim()) return 'Pick or write a reason';
    if (this.kind() !== 'waiver') {
      const v = Number(this.value());
      if (!(v > 0)) return 'Enter an amount above 0';
      if (this.kind() === 'discount' && this.valueType() === 'percent' && v > 100) return 'A discount can be at most 100% (use Full waiver for nothing to pay)';
    }
    if (this.studentCount() <= 0) return 'Pick at least one student';
    return '';
  }

  summaryText(): string {
    const fees = this.heads().size ? [...this.heads()].join(', ') : 'all fees';
    const v = this.valueType() === 'percent' ? `${this.value() || 0}%` : this.currency.format(Number(this.value()) || 0);
    const what = this.kind() === 'waiver' ? `Nothing to pay for ${fees}`
      : this.kind() === 'discount' ? `${v} off ${fees}` : `${v} extra${this.valueType() === 'percent' ? ` of ${fees}` : ''}`;
    const fromLabel = this.months().find(m => m.value === this.from())?.label || '';
    const when = this.repeat() === 'once' ? `on the next bill from ${fromLabel}`
      : `on every bill from ${fromLabel}${this.until() ? ' until ' + (this.months().find(m => m.endValue === this.until())?.label || '') : ' until the end of the school year'}`;
    const n = this.studentCount();
    const who = this.editing ? '' : this.student ? '' : n ? ` · ${n} student${n > 1 ? 's' : ''}` : ' · choose students below';
    return `${what}, ${when}${who}.`;
  }

  saveLabel(): string {
    if (this.editing) return 'Save changes';
    const n = this.studentCount();
    return n > 1 ? `Save for ${n} students` : 'Save';
  }

  save(): void {
    if (!this.valid()) return;
    const body: any = {
      kind: this.kind(),
      valueType: this.valueType(),
      value: this.kind() === 'waiver' ? 100 : Number(this.value()),
      label: this.label().trim(),
      feeHeads: [...this.heads()],
      repeat: this.repeat(),
      startDate: new Date(this.from() + 'T00:00:00').toISOString(),
      endDate: this.repeat() === 'once' || !this.until() ? null : new Date(this.until() + 'T23:59:59').toISOString(),
      applyToUnpaid: this.applyToUnpaid,
    };
    this.saving.set(true);
    const req = this.editing
      ? this.api.patch<any>(`/fee-adjustments/${this.editing._id}`, body)
      : this.api.post<any>('/fee-adjustments', {
          ...body,
          academicYear: this.year()?._id,
          studentIds: this.student ? [this.student._id] : [...this.picked().keys()],
        });
    req.subscribe({
      next: (res: any) => {
        this.saving.set(false);
        const d = res?.data ?? res ?? {};
        const bills = Number(d.billsUpdated) || 0;
        const who = d.created > 1 ? `${d.created} students` : '';
        this.activity.done(this.editing ? 'Special fee updated' : `Saved${who ? ' for ' + who : ''}`,
          bills ? `${bills} unpaid bill(s) updated` : 'It will apply to new bills automatically', d);
        this.saved.emit({ created: d.created, billsUpdated: bills });
        this.closed.emit();
      },
      error: (err) => {
        this.saving.set(false);
        const m = err?.error?.message;
        this.toast.error('Could not save', Array.isArray(m) ? m.join(', ') : m || 'Please try again');
      },
    });
  }

  close(): void { if (!this.saving()) this.closed.emit(); }
}
