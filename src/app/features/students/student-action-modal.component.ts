import { Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon.component';

export interface StudentActionOption {
  action: string; label: string; description?: string; icon?: string;
  requiresClass?: boolean; requiresAcademicYear?: boolean; applicableStatuses: string[];
}

const DANGER = ['fail', 'withdraw', 'suspend', 'reject', 'transfer_out'];

/** One form for every student action (promote, change section, transfer out…), for one student or many. */
@Component({
  selector: 'app-student-action-modal',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    @if (action) {
      <div class="am-scrim" (click)="closed.emit()"></div>
      <div class="am" role="dialog" aria-modal="true" [attr.aria-label]="action.label">
        <header>
          <div><h2>{{ action.label }}</h2>@if (action.description) { <p>{{ action.description }}</p> }</div>
          <button type="button" class="x" (click)="closed.emit()" aria-label="Close"><app-icon name="x" [size]="18" /></button>
        </header>
        <div class="body">
          <div class="who"><app-icon [name]="ids.length > 1 ? 'users' : 'user'" [size]="16" /> {{ ids.length > 1 ? ids.length + ' students' : (studentName || '1 student') }}</div>

          @if (action.requiresClass) {
            <label class="f"><span>Class *</span>
              <select class="form-select" [(ngModel)]="d.toClassId" (ngModelChange)="d.toSection = ''"><option value="">Choose a class</option>@for (c of classes; track c._id) { <option [value]="c._id">{{ c.name }}</option> }</select></label>
            @if (sections().length) {
              <label class="f"><span>Section</span>
                <select class="form-select" [(ngModel)]="d.toSection"><option value="">Choose a section</option>@for (s of sections(); track s) { <option [value]="s">{{ s }}</option> }</select></label>
            }
          }
          @if (action.requiresAcademicYear) {
            <label class="f"><span>Academic year *</span>
              <select class="form-select" [(ngModel)]="d.toAcademicYearId"><option value="">Choose a year</option>@for (y of years; track y._id) { <option [value]="y._id">{{ y.name }}{{ y.isCurrent ? ' (current)' : '' }}</option> }</select></label>
          }
          @if (ids.length === 1 && is(['promote', 'pass', 'fail', 'retain', 'graduate'])) {
            <div class="two">
              <label class="f"><span>Percentage</span><input class="form-input" type="number" min="0" max="100" [(ngModel)]="d.percentage" placeholder="e.g. 75" /></label>
              <label class="f"><span>Rank</span><input class="form-input" type="number" min="1" [(ngModel)]="d.rank" placeholder="e.g. 5" /></label>
            </div>
          }
          @if (ids.length === 1 && action.action === 'transfer_out') {
            <label class="f"><span>New school</span><input class="form-input" [(ngModel)]="d.toSchoolName" placeholder="Name of the school" /></label>
            <label class="f"><span>Transfer certificate number</span><input class="form-input" [(ngModel)]="d.transferCertificateNumber" /></label>
          }
          @if (is(['transfer_out', 'withdraw', 'suspend', 'reject'])) {
            <label class="f"><span>Reason{{ is(['withdraw', 'suspend']) ? ' *' : ' (optional)' }}</span><input class="form-input" [(ngModel)]="d.reason" placeholder="Why is this happening?" maxlength="200" /></label>
          }
          <label class="f"><span>Note (optional)</span><textarea class="form-input" rows="2" [(ngModel)]="d.remarks"></textarea></label>
        </div>
        <footer>
          <button type="button" class="btn btn-secondary" (click)="closed.emit()">Cancel</button>
          <button type="button" class="btn" [class.btn-danger]="danger()" [class.btn-primary]="!danger()" [disabled]="saving() || !valid()" (click)="run()">
            {{ saving() ? 'Saving…' : action.label + (ids.length > 1 ? ' (' + ids.length + ')' : '') }}
          </button>
        </footer>
      </div>
    }
  `,
  styles: [`
    .am-scrim { position: fixed; inset: 0; z-index: 1200; background: rgba(4,20,19,.4); }
    .am { position: fixed; z-index: 1201; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(480px, calc(100vw - 24px)); max-height: calc(100dvh - 40px); display: flex; flex-direction: column;
      border-radius: 20px; background: var(--bg-surface-solid); border: 1px solid var(--border-light); box-shadow: 0 30px 80px -20px rgba(0,0,0,.45); }
    header { display: flex; gap: 12px; align-items: flex-start; padding: 18px 18px 12px 20px; border-bottom: 1px solid var(--border-light); }
    header div { flex: 1; } h2 { margin: 0; font-size: 18px; } header p { margin: 3px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .x { border: 0; background: var(--bg-muted); width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; cursor: pointer; color: var(--text-secondary); }
    .body { padding: 16px 20px; overflow: auto; display: flex; flex-direction: column; gap: 12px; }
    .who { display: inline-flex; align-items: center; gap: 8px; align-self: flex-start; padding: 7px 12px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); font-weight: 700; font-size: 13.5px; }
    .f { display: flex; flex-direction: column; gap: 5px; } .f span { font-size: 13px; font-weight: 650; color: var(--text-secondary); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    footer { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 20px; border-top: 1px solid var(--border-light); }
    @media (max-width: 640px) { .am { top: auto; bottom: 0; transform: translateX(-50%); width: 100%; border-radius: 20px 20px 0 0; } }
  `],
})
export class StudentActionModalComponent implements OnChanges {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  @Input() action: StudentActionOption | null = null;
  @Input() ids: string[] = [];
  @Input() studentName = '';
  @Input() classes: { _id: string; name: string; sections: { name: string }[] }[] = [];
  @Input() years: any[] = [];
  @Input() currentYearId = '';
  @Output() done = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();
  readonly saving = signal(false);
  d: any = {};

  ngOnChanges(): void { if (this.action) this.d = { toAcademicYearId: this.currentYearId, toClassId: '', toSection: '' }; }
  is(a: string[]): boolean { return !!this.action && a.includes(this.action.action); }
  danger(): boolean { return this.is(DANGER); }
  sections(): string[] { return (this.classes.find(c => c._id === this.d.toClassId)?.sections || []).map(s => s.name).filter(Boolean); }
  valid(): boolean {
    return !(this.action?.requiresClass && !this.d.toClassId)
      && !(this.action?.requiresClass && this.sections().length && !this.d.toSection)
      && !(this.action?.requiresAcademicYear && !this.d.toAcademicYearId)
      && !(this.is(['withdraw', 'suspend']) && !String(this.d.reason || '').trim());
  }

  run(): void {
    if (!this.action || !this.valid()) return;
    const body: any = { action: this.action.action };
    const bulkKeys = ['toClassId', 'toSection', 'toAcademicYearId', 'reason', 'remarks'];
    for (const [k, v] of Object.entries(this.d)) if (v !== '' && v !== null && v !== undefined && (this.ids.length === 1 || bulkKeys.includes(k))) body[k] = v;
    this.saving.set(true);
    const req = this.ids.length > 1 ? this.api.post<any>('/students/bulk/action', { studentIds: this.ids, ...body }) : this.api.post<any>(`/students/${this.ids[0]}/action`, body);
    req.subscribe({
      next: (r: any) => {
        this.saving.set(false);
        const d = r?.data?.data || r?.data || {};
        if (this.ids.length > 1) {
          const why = d.errors?.[0]?.error;
          if (d.failed && !d.success) this.toast.error(`None of the ${d.failed} students could be changed`, why);
          else if (d.failed) this.toast.warning(`${d.success} students updated, ${d.failed} not changed`, why ? `For example: ${why}` : '');
          else this.toast.success(`${d.success ?? this.ids.length} students updated`);
        }
        else this.toast.success(r?.message || `${this.action!.label}: done`);
        this.done.emit();
      },
      error: (e) => { this.saving.set(false); this.toast.error(e?.error?.message || 'That didn’t work'); },
    });
  }
}
