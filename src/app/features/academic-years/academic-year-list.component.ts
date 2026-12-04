import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AcademicYear } from '../../core/models';

interface AcademicYearForm {
  name: string;
  startYear: number;
  endYear: number;
  startMonth: string;
  startDay: string;
  endMonth: string;
  endDay: string;
  isCurrent: boolean;
}

@Component({
  selector: 'app-academic-year-list',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ 'nav.academic_years' | translate }}</h1>
        <p class="page-subtitle">Create and manage the academic years used throughout your school.</p>
      </div>
      <button *appHasPermission="'academic-year:create'" class="btn btn-primary" type="button" (click)="openCreateForm()">
        + Add Academic Year
      </button>
    </div>

    <div class="year-summary">
      <div class="card summary-card">
        <span class="summary-label">Academic years</span>
        <strong class="summary-value">{{ years().length }}</strong>
      </div>
      <div class="card summary-card current-summary">
        <span class="summary-label">Current academic year</span>
        <label class="sr-only" for="current-year">Choose the current academic year</label>
        <select
          id="current-year"
          class="form-select"
          [ngModel]="selectedCurrentYearId()"
          (ngModelChange)="setCurrentYear($event)"
          [disabled]="loading() || changingCurrentYear() || years().length === 0"
          name="currentYear"
        >
          <option value="" disabled>Select an academic year</option>
          @for (year of years(); track year._id) {
            <option [value]="year._id">{{ year.name }}</option>
          }
        </select>
      </div>
    </div>

    @if (showForm()) {
      <section class="card form-card animate-in" aria-labelledby="year-form-title">
        <div class="form-heading">
          <div>
            <h2 id="year-form-title">{{ editId() ? 'Edit academic year' : 'Add academic year' }}</h2>
            <p>Choose a start year. The end year defaults to the next year, and you can adjust it.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" aria-label="Close form" (click)="cancelForm()">✕</button>
        </div>

        <form #yearForm="ngForm" (ngSubmit)="onSubmit()">
          <div class="form-group">
            <label for="year-start">Start year *</label>
            <select id="year-start" class="form-select" [(ngModel)]="form.startYear" name="startYear" required (ngModelChange)="onStartYearChange($event)">
              @for (year of startYearOptions(); track year) {
                <option [ngValue]="year">{{ year }}</option>
              }
            </select>
          </div>

          <div class="grid grid-2">
            <div class="form-group">
              <label for="year-end">End year *</label>
              <select id="year-end" class="form-select" [(ngModel)]="form.endYear" name="endYear" required (ngModelChange)="onEndYearChange($event)">
                @for (year of yearOptions(); track year) {
                  <option [ngValue]="year">{{ year }}</option>
                }
              </select>
            </div>
            <div class="form-group">
              <label>Academic year label</label>
              <input class="form-input" [value]="form.name" readonly />
            </div>
          </div>

          <div class="date-refinement">
            <h3>Optional start date</h3>
            <p class="form-hint">Leave month and day blank to use January 1.</p>
            <div class="grid grid-2">
              <div class="form-group">
                <label for="start-month">Start month</label>
                <select id="start-month" class="form-select" [(ngModel)]="form.startMonth" name="startMonth">
                  <option value="">January (default)</option>
                  @for (month of monthOptions; track month.value) {
                    <option [value]="month.value">{{ month.label }}</option>
                  }
                </select>
              </div>
              <div class="form-group">
                <label for="start-day">Start day</label>
                <input id="start-day" class="form-input" type="number" min="1" max="31" [(ngModel)]="form.startDay" name="startDay" placeholder="1 (default)" />
              </div>
            </div>
          </div>

          <div class="date-refinement">
            <h3>Optional end date</h3>
            <p class="form-hint">Leave month and day blank to use January 1.</p>
            <div class="grid grid-2">
              <div class="form-group">
                <label for="end-month">End month</label>
                <select id="end-month" class="form-select" [(ngModel)]="form.endMonth" name="endMonth">
                  <option value="">January (default)</option>
                  @for (month of monthOptions; track month.value) {
                    <option [value]="month.value">{{ month.label }}</option>
                  }
                </select>
              </div>
              <div class="form-group">
                <label for="end-day">End day</label>
                <input id="end-day" class="form-input" type="number" min="1" max="31" [(ngModel)]="form.endDay" name="endDay" placeholder="1 (default)" />
              </div>
            </div>
          </div>

          <label class="checkbox-label">
            <input type="checkbox" [(ngModel)]="form.isCurrent" name="isCurrent" />
            Set as the current academic year
          </label>

          <div class="form-actions">
            <button type="button" class="btn btn-secondary" (click)="cancelForm()">Cancel</button>
            <button
              *appHasPermission="editId() ? 'academic-year:update' : 'academic-year:create'"
              type="submit"
              class="btn btn-primary"
              [disabled]="yearForm.invalid || saving()"
            >
              {{ saving() ? 'Saving…' : editId() ? 'Save changes' : 'Create academic year' }}
            </button>
          </div>
        </form>
      </section>
    }

    <section class="card years-card" aria-label="Academic years">
      @if (loading()) {
        <div class="loading-state" role="status">Loading academic years…</div>
      } @else if (loadError()) {
        <div class="empty-state">
          <h2>Could not load academic years</h2>
          <p>{{ loadError() }}</p>
          <button class="btn btn-secondary" type="button" (click)="load()">Try again</button>
        </div>
      } @else if (years().length === 0) {
        <div class="empty-state">
          <div class="empty-icon">📅</div>
          <h2>No academic years yet</h2>
          <p>Create an academic year once. It will then be available in the year dropdowns across the app.</p>
          <button *appHasPermission="'academic-year:create'" class="btn btn-primary" type="button" (click)="openCreateForm()">+ Add Academic Year</button>
        </div>
      } @else {
        <div class="list-heading">
          <div>
            <h2>Academic years</h2>
            <p>{{ years().length }} saved {{ years().length === 1 ? 'year' : 'years' }}</p>
          </div>
        </div>
        <div class="year-list">
          @for (year of years(); track year._id) {
            <article class="year-row" [class.is-current]="year.isCurrent">
              <div class="year-icon" aria-hidden="true">📅</div>
              <div class="year-details">
                <div class="year-title">
                  <h3>{{ year.name }}</h3>
                  @if (year.isCurrent) {
                    <span class="badge badge-success">Current</span>
                  }
                </div>
                <p>{{ year.startDate | date:'mediumDate' }} <span aria-hidden="true">—</span> {{ year.endDate | date:'mediumDate' }}</p>
              </div>
              <div class="year-actions">
                <button *appHasPermission="'academic-year:update'" class="btn btn-ghost btn-sm" type="button" (click)="edit(year)">Edit</button>
                <button
                  class="btn btn-ghost btn-sm delete-button"
                  type="button"
                  *appHasPermission="'academic-year:delete'"
                  (click)="delete(year)"
                  [disabled]="deletingId() === year._id"
                >
                  {{ deletingId() === year._id ? 'Deleting…' : 'Delete' }}
                </button>
              </div>
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .page-subtitle { color: var(--text-secondary); font-size: var(--text-sm); margin-top: 4px; }
    .year-summary { display: grid; grid-template-columns: minmax(180px, 0.7fr) minmax(280px, 1.3fr); gap: var(--space-4); margin-bottom: var(--space-4); }
    .summary-card { display: flex; flex-direction: column; justify-content: center; gap: var(--space-2); min-height: 104px; }
    .summary-label { color: var(--text-secondary); font-size: var(--text-sm); }
    .summary-value { color: var(--text-primary); font-size: var(--text-2xl); }
    .current-summary .form-select { max-width: 360px; }
    .form-card { max-width: 760px; margin-bottom: var(--space-6); }
    .form-heading, .list-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-5); }
    .form-heading h2, .list-heading h2 { font-size: var(--text-lg); }
    .form-heading p, .list-heading p { color: var(--text-secondary); font-size: var(--text-sm); margin-top: var(--space-1); }
    .form-hint { display: block; color: var(--text-secondary); font-size: var(--text-xs); margin-top: var(--space-2); }
    .date-refinement { margin: var(--space-4) 0; padding: var(--space-4); border: 1px solid var(--border); border-radius: var(--radius-md); }
    .date-refinement h3 { font-size: var(--text-sm); margin-bottom: var(--space-1); }
    .checkbox-label { display: flex; align-items: center; gap: var(--space-2); cursor: pointer; margin-top: var(--space-3); }
    .form-actions { display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-6); }
    .years-card { min-height: 180px; }
    .year-list { display: flex; flex-direction: column; }
    .year-row { display: flex; align-items: center; gap: var(--space-4); padding: var(--space-4) 0; border-top: 1px solid var(--border); }
    .year-row:first-child { border-top: 0; }
    .year-row.is-current { background: rgba(99,102,241,0.035); }
    .year-icon { display: grid; place-items: center; width: 44px; height: 44px; flex: 0 0 44px; border-radius: var(--radius-lg); background: var(--surface-secondary); }
    .year-details { min-width: 0; flex: 1; }
    .year-title { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2); }
    .year-title h3 { font-size: var(--text-base); }
    .year-details p { color: var(--text-secondary); font-size: var(--text-sm); margin-top: var(--space-1); }
    .year-actions { display: flex; gap: var(--space-1); }
    .delete-button { color: var(--danger); }
    .empty-state, .loading-state { padding: var(--space-10) var(--space-4); text-align: center; color: var(--text-secondary); }
    .empty-state h2 { color: var(--text-primary); margin: var(--space-3) 0 var(--space-2); }
    .empty-state p { margin: 0 auto var(--space-4); max-width: 460px; }
    .empty-icon { font-size: 2rem; }
    .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
    @media (max-width: 640px) {
      .year-summary { grid-template-columns: 1fr; }
      .year-row { align-items: flex-start; flex-wrap: wrap; }
      .year-actions { width: 100%; justify-content: flex-end; }
    }
  `],
})
export class AcademicYearListComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly changingCurrentYear = signal(false);
  readonly deletingId = signal<string | null>(null);
  readonly loadError = signal('');
  readonly years = signal<AcademicYear[]>([]);
  readonly yearOptions = computed(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: currentYear - 1899 + 11 }, (_, index) => 1900 + index);
  });
  readonly startYearOptions = computed(() => this.yearOptions().slice(0, -1));
  readonly monthOptions = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: new Date(2000, index, 1).toLocaleString(undefined, { month: 'long' }),
  }));
  readonly showForm = signal(false);
  readonly editId = signal<string | null>(null);
  readonly selectedCurrentYearId = signal('');
  form: AcademicYearForm = this.emptyForm();

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.get<any>('/academic-years', { page: 1, limit: 100 }).subscribe({
      next: (res) => {
        const responseData = res?.data;
        const data = responseData?.data ?? responseData?.items ?? responseData ?? [];
        const years = Array.isArray(data) ? data as AcademicYear[] : [];
        this.years.set(years);
        this.selectedCurrentYearId.set(years.find((year) => year.isCurrent)?._id ?? '');
        this.loading.set(false);
      },
      error: (err) => {
        this.loadError.set(this.getErrorMessage(err, 'Failed to load academic years'));
        this.loading.set(false);
      },
    });
  }

  openCreateForm(): void {
    this.form = this.emptyForm();
    this.editId.set(null);
    this.showForm.set(true);
  }

  edit(year: AcademicYear): void {
    const startDate = new Date(year.startDate);
    const endDate = new Date(year.endDate);
    this.form = {
      name: year.name,
      startYear: startDate.getUTCFullYear(),
      endYear: endDate.getUTCFullYear(),
      startMonth: startDate.getUTCMonth() === 0 ? '' : String(startDate.getUTCMonth() + 1),
      startDay: startDate.getUTCDate() === 1 ? '' : String(startDate.getUTCDate()),
      endMonth: endDate.getUTCMonth() === 0 ? '' : String(endDate.getUTCMonth() + 1),
      endDay: endDate.getUTCDate() === 1 ? '' : String(endDate.getUTCDate()),
      isCurrent: year.isCurrent,
    };
    this.editId.set(year._id);
    this.showForm.set(true);
  }

  onStartYearChange(year: number): void {
    this.form.endYear = Number(year) + 1;
    this.form.name = this.formatAcademicYearLabel(this.form.startYear, this.form.endYear);
  }

  onEndYearChange(year: number): void {
    this.form.name = this.formatAcademicYearLabel(this.form.startYear, Number(year));
  }

  private formatAcademicYearLabel(startYear: number, endYear: number): string {
    return `${startYear}-${String(endYear).slice(-2)}`;
  }

  cancelForm(): void {
    this.form = this.emptyForm();
    this.editId.set(null);
    this.showForm.set(false);
  }

  onSubmit(): void {
    const startDate = this.buildDate(this.form.startYear, this.form.startMonth, this.form.startDay);
    const endDate = this.buildDate(this.form.endYear, this.form.endMonth, this.form.endDay);
    if (!startDate || !endDate) {
      this.toast.error('Enter a valid month and day for each date');
      return;
    }
    if (new Date(startDate) >= new Date(endDate)) {
      this.toast.error('End date must be after start date');
      return;
    }

    const payload = {
      name: this.form.name,
      startDate,
      endDate,
      isCurrent: this.form.isCurrent,
    };
    const id = this.editId();
    const request = id
      ? this.api.patch(`/academic-years/${id}`, payload)
      : this.api.post('/academic-years', payload);

    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.toast.success(id ? 'Academic year updated' : 'Academic year created');
        this.saving.set(false);
        this.cancelForm();
        this.load();
      },
      error: (err) => {
        this.toast.error(this.getErrorMessage(err, 'Could not save academic year'));
        this.saving.set(false);
      },
    });
  }

  setCurrentYear(id: string): void {
    if (!id || id === this.selectedCurrentYearId()) return;

    this.changingCurrentYear.set(true);
    this.api.post(`/academic-years/${id}/set-current`).subscribe({
      next: () => {
        this.years.update((years) =>
          years.map((year) => ({ ...year, isCurrent: year._id === id })),
        );
        this.selectedCurrentYearId.set(id);
        this.changingCurrentYear.set(false);
        this.toast.success('Current academic year updated');
      },
      error: (err) => {
        this.selectedCurrentYearId.set(
          this.years().find((year) => year.isCurrent)?._id ?? '',
        );
        this.changingCurrentYear.set(false);
        this.toast.error(this.getErrorMessage(err, 'Could not change current academic year'));
      },
    });
  }

  delete(year: AcademicYear): void {
    if (!confirm(`Delete academic year "${year.name}"? This cannot be undone.`)) return;

    this.deletingId.set(year._id);
    this.api.delete(`/academic-years/${year._id}`).subscribe({
      next: () => {
        this.toast.success('Academic year deleted');
        this.deletingId.set(null);
        this.load();
      },
      error: (err) => {
        this.toast.error(this.getErrorMessage(err, 'Could not delete academic year'));
        this.deletingId.set(null);
      },
    });
  }

  private emptyForm(): AcademicYearForm {
    const startYear = new Date().getFullYear();
    return {
      name: this.formatAcademicYearLabel(startYear, startYear + 1),
      startYear,
      endYear: startYear + 1,
      startMonth: '',
      startDay: '',
      endMonth: '',
      endDay: '',
      isCurrent: false,
    };
  }

  private buildDate(year: number, monthValue: string, dayValue: string): string | null {
    const month = monthValue ? Number(monthValue) : 1;
    const day = dayValue ? Number(dayValue) : 1;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day) ||
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }
    return date.toISOString().slice(0, 10);
  }

  private getErrorMessage(error: any, fallback: string): string {
    const message = error?.error?.message || error?.message;
    return Array.isArray(message) ? message.join(', ') : message || fallback;
  }
}
