import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { TranslateModule } from '@ngx-translate/core';
import { Router, RouterLink } from '@angular/router';
import { ViewingYearService } from '../../core/services/viewing-year.service';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AcademicYear } from '../../core/models';

import { IconComponent } from '../../shared/components/icon.component';
import { ConfirmService } from '../../core/services/confirm.service';
interface AcademicYearForm {
  name: string;
  startYear: number;
  endYear: number;
  datePrecision: 'year' | 'month' | 'day';
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

@Component({
  selector: 'app-academic-year-list',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, CdkTrapFocus, TranslateModule, HasPermissionDirective, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ 'nav.academic_years' | translate }}</h1>
        <p class="page-subtitle">Create and manage the academic years used throughout your school.</p>
      </div>
      <button *appHasPermission="'academic-year:create'" class="btn btn-primary" type="button" (click)="openCreateForm()">
        <app-icon name="plus" [size]="16" [stroke]="2.25" /> Add Academic Year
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
        <small class="cur-hint">The year the school is in now: attendance, exams and fees go into it and every screen opens on it.
          Making a later year current moves every student who has a class booked in it. To only look at another year, use the year switch at the top.</small>
      </div>
    </div>

    @if (guide(); as G) {
      <section class="card guide" aria-label="Getting ready for next year">
        <header>
          <div>
            <h2>{{ G.to ? 'Getting ready for ' + G.to.name : 'Plan the next school year' }}</h2>
            <p>{{ G.to ? 'Do these before ' + G.to.name + ' begins. Students stay in their ' + G.from?.name + ' classes until the last step.' : 'At the end of ' + (G.from?.name || 'this year') + ', create next year and move every class up.' }}</p>
          </div>
        </header>
        @if (endingNote(); as note) { <div class="ending-note" role="status"><app-icon name="calendar" [size]="15" /> {{ note }}</div> }
        <ol class="steps">
          <li [class.done]="!!G.to">
            <span class="dot">@if (G.to) { <app-icon name="check" [size]="14" [stroke]="3" /> } @else { 1 }</span>
            <div class="sx"><b>Create the next year</b><small>{{ G.to ? G.to.name + ' exists.' : 'Add the year after ' + (G.from?.name || 'this one') + '.' }}</small></div>
            @if (!G.to) { <button *appHasPermission="'academic-year:create'" type="button" class="btn btn-primary btn-sm" (click)="openCreateForm()">Add next year</button> }
          </li>
          <li [class.done]="!!G.to && G.totals?.waiting === 0" [class.off]="!G.to">
            <span class="dot">@if (G.to && G.totals?.waiting === 0) { <app-icon name="check" [size]="14" [stroke]="3" /> } @else { 2 }</span>
            <div class="sx"><b>Move classes up</b>
              <small>@if (G.to && G.totals) { {{ G.totals.sectionsDone }} of {{ G.totals.sections }} sections decided: promoted, kept back or graduating. } @else { Promote each class, keep some students back, graduate the last class. }</small></div>
            @if (G.to) { <a class="btn btn-ghost btn-sm" routerLink="/promotions">Open Promotions</a> }
          </li>
          <li [class.done]="!!G.to && G.totals?.notPlacedNext === 0" [class.off]="!G.to">
            <span class="dot">@if (G.to && G.totals?.notPlacedNext === 0) { <app-icon name="check" [size]="14" [stroke]="3" /> } @else { 3 }</span>
            <div class="sx"><b>Place everyone else</b>
              <small>@if (G.to && G.totals) { @if (G.totals.notPlacedNext) { {{ G.totals.notPlacedNext | number }} active student{{ G.totals.notPlacedNext === 1 ? ' has' : 's have' }} no class for {{ G.to.name }} yet: new admissions, or classes not moved up. } @else { Every active student has a class for {{ G.to.name }}. } } @else { New admissions for next year get a class here. }</small></div>
            @if (G.to && G.totals?.notPlacedNext) { <button type="button" class="btn btn-ghost btn-sm" (click)="seeNotPlaced(G.to)">See who</button> }
          </li>
          <li [class.off]="!G.to">
            <span class="dot">4</span>
            <div class="sx"><b>Start {{ G.to?.name || 'the new year' }}</b><small>On its first day, make it the current year. Everyone moves into their booked class and graduates leave the class lists.</small></div>
            @if (G.to) { <button *appHasPermission="'academic-year:update'" type="button" class="btn btn-secondary btn-sm" [disabled]="changingCurrentYear()" (click)="setCurrentYear(G.to._id)">Make {{ G.to.name }} current</button> }
          </li>
        </ol>
      </section>
    }

    @if (showForm()) {
      <div class="modal-backdrop" role="presentation" (click)="onBackdropClick($event)">
        <section
          class="year-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="year-form-title"
          tabindex="-1"
          cdkTrapFocus
          [cdkTrapFocusAutoCapture]="true"
          (click)="$event.stopPropagation()"
        >
          <div class="dialog-heading">
            <div>
              <h2 id="year-form-title">{{ editId() ? 'Edit academic year' : 'Add academic year' }}</h2>
              <p>Choose when your academic year begins.</p>
            </div>
            <button type="button" class="close-button" aria-label="Close" (click)="cancelForm()">×</button>
          </div>

          <form #yearForm="ngForm" (ngSubmit)="onSubmit()">
            <div class="form-group start-year-field">
              <label for="year-start">Starting year</label>
              <input
                id="year-start"
                class="form-input year-select"
                type="number"
                min="1900"
                step="1"
                [max]="startYearMax()"
                [(ngModel)]="form.startYear"
                name="startYear"
                required
                cdkFocusInitial
                (ngModelChange)="onStartYearChange($event)"
              />
            </div>

            <div class="year-preview" aria-live="polite">
              <span class="preview-label">Academic year</span>
              <div class="preview-value">
                <strong>{{ form.name }}</strong>
                <button type="button" class="text-button" (click)="toggleLabelEditing()">
                  {{ labelEditing() ? 'Done' : 'Edit label' }}
                </button>
              </div>
              @if (labelEditing()) {
                <label class="sr-only" for="custom-year-label">Academic year label</label>
                <input
                  id="custom-year-label"
                  class="form-input label-input"
                  [(ngModel)]="form.name"
                  name="customYearLabel"
                  maxlength="80"
                  required
                  (ngModelChange)="onLabelChange()"
                />
              }
            </div>

            <div class="dates-disclosure">
              <button
                type="button"
                class="disclosure-button"
                [attr.aria-expanded]="datesExpanded()"
                [attr.aria-controls]="datesExpanded() ? 'academic-dates-options' : null"
                (click)="toggleAcademicDates()"
              >
                <span aria-hidden="true">{{ datesExpanded() ? '−' : '+' }}</span>
                {{ datesExpanded() ? 'Academic dates' : 'Add academic dates' }}
              </button>
              @if (datesExpanded()) {
                <div id="academic-dates-options" class="date-options">
                  <fieldset class="precision-picker">
                    <legend>Date detail</legend>
                    <div class="precision-options">
                      <label>
                        <input type="radio" name="datePrecision" [(ngModel)]="form.datePrecision" value="year" (ngModelChange)="onPrecisionChange()" />
                        <span>Year only</span>
                      </label>
                      <label>
                        <input type="radio" name="datePrecision" [(ngModel)]="form.datePrecision" value="month" (ngModelChange)="onPrecisionChange()" />
                        <span>Months</span>
                      </label>
                      <label>
                        <input type="radio" name="datePrecision" [(ngModel)]="form.datePrecision" value="day" (ngModelChange)="onPrecisionChange()" />
                        <span>Exact dates</span>
                      </label>
                    </div>
                  </fieldset>
                  @if (form.datePrecision === 'year') {
                    <div class="form-group ending-year-field">
                      <label for="year-end">Ending year</label>
                      <input
                        id="year-end"
                        class="form-input"
                        type="number"
                        step="1"
                        [min]="form.startYear"
                        [max]="endYearMax()"
                        [(ngModel)]="form.endYear"
                        name="endYear"
                        required
                        (ngModelChange)="onEndYearChange($event)"
                      />
                    </div>
                  }
                  @if (form.datePrecision !== 'year') {
                    <div class="date-range">
                      <div class="form-group">
                        <label for="range-start">From</label>
                        <input
                          id="range-start"
                          class="form-input"
                          [type]="form.datePrecision === 'month' ? 'month' : 'date'"
                          [(ngModel)]="form.startDate"
                          name="startDate"
                          [attr.aria-describedby]="dateError() ? 'date-range-error' : null"
                          (ngModelChange)="onDateRangeChange('start')"
                        />
                      </div>
                      <span class="range-separator" aria-hidden="true">to</span>
                      <div class="form-group">
                        <label for="range-end">To</label>
                        <input
                          id="range-end"
                          class="form-input"
                          [type]="form.datePrecision === 'month' ? 'month' : 'date'"
                          [(ngModel)]="form.endDate"
                          name="endDate"
                          [attr.aria-describedby]="dateError() ? 'date-range-error' : null"
                          (ngModelChange)="onDateRangeChange('end')"
                        />
                      </div>
                    </div>
                    @if (dateError()) {
                      <p id="date-range-error" class="validation-message" role="alert">{{ dateError() }}</p>
                    }
                  }
                </div>
              }
            </div>
            @if (yearError()) {
              <p class="validation-message" role="alert">{{ yearError() }}</p>
            }

            <label class="checkbox-label">
              <input type="checkbox" [(ngModel)]="form.isCurrent" name="isCurrent" />
              Set as current academic year
            </label>

            <div class="dialog-actions">
              <button
                *appHasPermission="editId() ? 'academic-year:update' : 'academic-year:create'"
                type="submit"
                class="btn btn-primary create-button"
                [disabled]="yearForm.invalid || saving() || !!dateError() || !!yearError()"
              >
                {{ saving() ? 'Saving…' : editId() ? 'Save changes' : 'Create academic year' }}
              </button>
            </div>
          </form>
        </section>
      </div>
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
          <div class="empty-icon"><app-icon name="calendar" [size]="34" /></div>
          <h2>No academic years yet</h2>
          <p>Create an academic year once. It will then be available in the year dropdowns across the app.</p>
          <button *appHasPermission="'academic-year:create'" class="btn btn-primary" type="button" (click)="openCreateForm()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add Academic Year</button>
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
              <div class="year-icon" aria-hidden="true"><app-icon name="calendar" [size]="20" /></div>
              <div class="year-details">
                <div class="year-title">
                  <h3>{{ year.name }}</h3>
                  @if (year.isCurrent) {
                    <span class="badge badge-success">Current</span>
                  } @else if (stageOf(year._id) === 'next') {
                    <span class="badge stage-next">Next</span>
                  } @else if (stageOf(year._id) === 'past') {
                    <span class="badge stage-past">Past</span>
                  }
                </div>
                <p>{{ getDateRangeLabel(year) }} · {{ studentsOf(year._id) | number }} student{{ studentsOf(year._id) === 1 ? '' : 's' }}{{ stageOf(year._id) === 'next' ? ' booked so far' : stageOf(year._id) === 'past' ? ' that year' : ' in class' }}</p>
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
    .ending-note { display: flex; align-items: center; gap: 8px; margin: 4px 0 12px; padding: 9px 12px; border-radius: 10px; background: color-mix(in srgb, var(--warning-base) 12%, transparent); color: var(--text-primary); font-size: 13px; font-weight: 600; }
    .guide { margin-bottom: var(--space-4); }
    .guide h2 { margin: 0; font-size: 18px; } .guide header p { margin: 4px 0 0; color: var(--text-muted); font-size: 14px; }
    .steps { list-style: none; margin: 16px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .steps li { display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--border-light); flex-wrap: wrap; }
    .steps li.done { background: color-mix(in srgb, var(--success-base) 7%, transparent); border-color: color-mix(in srgb, var(--success-base) 25%, var(--border-light)); }
    .steps li.off { opacity: .6; }
    .dot { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 13px; background: var(--bg-muted); color: var(--text-secondary); flex-shrink: 0; }
    .done .dot { background: var(--success-base); color: #fff; }
    .sx { flex: 1; min-width: 220px; } .sx b { display: block; font-size: 14.5px; } .sx small { color: var(--text-muted); font-size: 13px; }
    .stage-next { background: var(--brand-soft); color: var(--brand); } .stage-past { background: var(--bg-muted); color: var(--text-muted); }
    .cur-hint { display: block; margin-top: 8px; font-size: 12.5px; line-height: 1.45; color: var(--text-muted); max-width: 520px; }
    .page-subtitle { color: var(--text-secondary); font-size: var(--text-sm); margin-top: 4px; }
    .year-summary { display: grid; grid-template-columns: minmax(180px, 0.7fr) minmax(280px, 1.3fr); gap: var(--space-4); margin-bottom: var(--space-4); }
    .summary-card { display: flex; flex-direction: column; justify-content: center; gap: var(--space-2); min-height: 104px; }
    .summary-label { color: var(--text-secondary); font-size: var(--text-sm); }
    .summary-value { color: var(--text-primary); font-size: var(--text-2xl); }
    .current-summary .form-select { max-width: 360px; }
    .list-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-5); }
    .list-heading h2 { font-size: var(--text-lg); }
    .list-heading p { color: var(--text-secondary); font-size: var(--text-sm); margin-top: var(--space-1); }
    .modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: var(--space-4); background: rgba(15, 23, 42, .48); animation: backdrop-in 160ms ease-out; }
    .year-dialog { width: min(100%, 480px); max-height: min(90vh, 760px); overflow-y: auto; padding: clamp(20px, 5vw, 32px); border: 1px solid var(--border); border-radius: var(--radius-xl, 20px); background: var(--surface, #fff); color: var(--text-primary); box-shadow: 0 24px 70px rgba(15, 23, 42, .2); animation: dialog-in 180ms ease-out; }
    .dialog-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-6); }
    .dialog-heading h2 { font-size: var(--text-xl, 1.25rem); }
    .dialog-heading p { margin-top: var(--space-1); color: var(--text-secondary); font-size: var(--text-sm); }
    .close-button { display: grid; place-items: center; width: 36px; height: 36px; flex: 0 0 36px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--text-secondary); font-size: 1.5rem; cursor: pointer; }
    .close-button:hover { background: var(--surface-secondary); color: var(--text-primary); }
    .close-button:focus-visible, .text-button:focus-visible, .disclosure-button:focus-visible, .precision-options label:focus-within { outline: 2px solid var(--primary); outline-offset: 2px; }
    .start-year-field label, .date-options legend { display: block; margin-bottom: var(--space-2); color: var(--text-secondary); font-size: var(--text-sm); font-weight: 500; }
    .year-select { width: 100%; min-height: 56px; padding-inline: var(--space-4); border-radius: var(--radius-lg); font-size: var(--text-lg); font-weight: 600; }
    .year-preview { margin-top: var(--space-5); padding-bottom: var(--space-5); border-bottom: 1px solid var(--border); }
    .preview-label { color: var(--text-secondary); font-size: var(--text-sm); }
    .preview-value { display: flex; align-items: baseline; gap: var(--space-3); margin-top: var(--space-1); }
    .preview-value strong { font-size: var(--text-lg); }
    .text-button { padding: 2px 0; border: 0; background: none; color: var(--primary); font: inherit; font-size: var(--text-sm); cursor: pointer; }
    .label-input { margin-top: var(--space-3); }
    .dates-disclosure { padding: var(--space-4) 0; border-bottom: 1px solid var(--border); }
    .disclosure-button { display: flex; align-items: center; gap: var(--space-2); padding: 4px 0; border: 0; background: none; color: var(--primary); font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; }
    .disclosure-button span { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--surface-secondary); font-size: var(--text-base); }
    .date-options { padding-top: var(--space-4); animation: disclosure-in 160ms ease-out; }
    .precision-picker { min-width: 0; margin: 0 0 var(--space-4); padding: 0; border: 0; }
    .precision-options { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .precision-options label { position: relative; cursor: pointer; }
    .precision-options input { position: absolute; opacity: 0; }
    .precision-options span { display: block; padding: 8px 12px; border: 1px solid var(--border); border-radius: 999px; color: var(--text-secondary); font-size: var(--text-sm); }
    .precision-options input:checked + span { border-color: var(--primary); background: color-mix(in srgb, var(--primary) 9%, transparent); color: var(--primary); font-weight: 600; }
    .precision-options input:focus-visible + span { outline: 2px solid var(--primary); outline-offset: 2px; }
    .date-range { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: end; gap: var(--space-3); }
    .date-range .form-group { min-width: 0; margin: 0; }
    .ending-year-field { max-width: 220px; }
    .date-range label { display: block; margin-bottom: var(--space-2); color: var(--text-secondary); font-size: var(--text-sm); }
    .date-range input { width: 100%; min-height: 44px; }
    .range-separator { padding-bottom: 13px; color: var(--text-secondary); font-size: var(--text-sm); }
    .validation-message { margin-top: var(--space-2); color: var(--danger); font-size: var(--text-sm); }
    .checkbox-label { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-5); cursor: pointer; }
    .checkbox-label input { width: 18px; height: 18px; accent-color: var(--primary); }
    .dialog-actions { margin-top: var(--space-6); }
    .create-button { width: 100%; min-height: 48px; }
    @keyframes backdrop-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes dialog-in { from { opacity: 0; transform: translateY(8px) scale(.99); } to { opacity: 1; transform: translateY(0) scale(1); } }
    @keyframes disclosure-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
    @media (prefers-reduced-motion: reduce) { .modal-backdrop, .year-dialog, .date-options { animation: none; } }
    .years-card { min-height: 180px; }
    .year-list { display: flex; flex-direction: column; }
    .year-row { display: flex; align-items: center; gap: var(--space-4); padding: var(--space-4) 0; border-top: 1px solid var(--border); }
    .year-row:first-child { border-top: 0; }
    .year-row.is-current { background: color-mix(in srgb, var(--brand) 4%, transparent); }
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
      .modal-backdrop { align-items: end; padding: 0; }
      .year-dialog { width: 100%; max-height: 92vh; border-radius: var(--radius-xl, 20px) var(--radius-xl, 20px) 0 0; }
      .date-range { grid-template-columns: 1fr; gap: var(--space-2); }
      .range-separator { display: none; }
    }
  `],
})
export class AcademicYearListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private viewYear = inject(ViewingYearService);
  private router = inject(Router);
  /** Year-end progress (current → next) and each year's stage and student count */
  readonly guide = signal<any>(null);
  private readonly stats = signal<Map<string, any>>(new Map());
  stageOf(id: string): string { return this.stats().get(id)?.stage || ''; }
  studentsOf(id: string): number { return this.stats().get(id)?.students || 0; }
  loadGuide(): void {
    this.api.get<any>('/year-end/overview').subscribe({
      next: (r: any) => {
        const d = r?.data ?? r;
        this.guide.set(d?.from ? d : null);
        this.stats.set(new Map((d?.years || []).map((y: any) => [String(y._id), y])));
      },
      error: () => this.guide.set(null),
    });
  }
  seeNotPlaced(to: any): void {
    this.viewYear.set(String(to._id));
    this.router.navigate(['/students'], { queryParams: { noClass: 'yes' } });
  }
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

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
  readonly startYearMax = computed(() => this.startYearOptions()[this.startYearOptions().length - 1]);
  readonly endYearMax = computed(() => this.yearOptions()[this.yearOptions().length - 1]);
  readonly showForm = signal(false);
  readonly datesExpanded = signal(false);
  readonly labelEditing = signal(false);
  readonly dateError = signal('');
  readonly yearError = signal('');
  readonly editId = signal<string | null>(null);
  readonly selectedCurrentYearId = signal('');
  form: AcademicYearForm = this.emptyForm();
  private endYearOverridden = false;
  private labelOverridden = false;
  private datePatternApplied = false;

  ngOnInit(): void {
    this.load();
    this.loadGuide();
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
    this.followLatestYear();
    this.resetFormState();
    this.endYearOverridden = this.form.endYear !== this.form.startYear + 1;
    this.editId.set(null);
    this.showForm.set(true);
  }

  edit(year: AcademicYear): void {
    const precision = this.inferDatePrecision(year);
    const startYear = this.yearFromValue(year.startDate) ?? this.yearFromName(year.name, false) ?? new Date().getFullYear();
    const endYear = this.yearFromValue(year.endDate) ?? this.yearFromName(year.name, true) ?? startYear + 1;
    this.form = {
      name: year.name,
      startYear,
      endYear,
      datePrecision: precision,
      startDate: precision === 'year'
        ? this.toDateInputValue(year.startDate)
        : this.normalizeDatePrecision(year.startDate, precision),
      endDate: precision === 'year'
        ? this.toDateInputValue(year.endDate)
        : this.normalizeDatePrecision(year.endDate, precision),
      isCurrent: year.isCurrent,
    };
    this.resetFormState();
    this.labelOverridden = this.normalizeAcademicYearLabel(year.name)
      !== this.normalizeAcademicYearLabel(this.formatAcademicYearLabel(startYear, endYear));
    this.endYearOverridden = endYear !== startYear + 1;
    this.datesExpanded.set(precision !== 'year');
    this.editId.set(year._id);
    this.showForm.set(true);
  }

  onStartYearChange(year: number): void {
    if (!Number.isInteger(year)) {
      this.validateYearRange();
      return;
    }
    const startYear = Number(year);
    if (!this.endYearOverridden) {
      this.form.endYear = startYear + 1;
      if (this.form.endDate) this.form.endDate = this.replaceDateYear(this.form.endDate, this.form.endYear);
    }
    if (this.form.startDate) this.form.startDate = this.replaceDateYear(this.form.startDate, startYear);
    this.updateGeneratedLabel();
    this.validateYearRange();
    this.validateDateRange();
  }

  onEndYearChange(year: number): void {
    if (!Number.isInteger(year)) {
      this.validateYearRange();
      return;
    }
    this.form.endYear = Number(year);
    this.endYearOverridden = true;
    if (this.form.endDate) this.form.endDate = this.replaceDateYear(this.form.endDate, this.form.endYear);
    this.updateGeneratedLabel();
    this.validateYearRange();
    this.validateDateRange();
  }

  onDateRangeChange(side: 'start' | 'end'): void {
    const value = side === 'start' ? this.form.startDate : this.form.endDate;
    const year = this.yearFromValue(value);
    if (year !== null) {
      if (side === 'start') {
        this.form.startYear = year;
        if (!this.endYearOverridden && !this.form.endDate) this.form.endYear = year + 1;
      } else {
        this.form.endYear = year;
        this.endYearOverridden = true;
      }
      this.updateGeneratedLabel();
    }
    this.validateYearRange();
    this.validateDateRange();
  }

  onPrecisionChange(): void {
    this.form.startDate = '';
    this.form.endDate = '';
    this.validateDateRange();
  }

  toggleAcademicDates(): void {
    const expanded = !this.datesExpanded();
    this.datesExpanded.set(expanded);
    if (expanded && !this.datePatternApplied && !this.form.startDate && !this.form.endDate) {
      this.applyCalendarPattern(this.latestAcademicYear());
    }
    this.datePatternApplied = true;
  }

  toggleLabelEditing(): void {
    this.labelEditing.update((editing) => !editing);
  }

  onLabelChange(): void {
    this.labelOverridden = true;
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.showForm()) this.cancelForm();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.cancelForm();
  }

  /** a short heads-up when the current year is about to end (or has ended) */
  endingNote(): string {
    const cur = this.years().find((y) => y.isCurrent);
    if (!cur?.endDate) return '';
    // saved with years only: the real last day is not known, so say nothing rather than guess
    if (this.inferDatePrecision(cur) === 'year') return '';
    const end = new Date(cur.endDate); const today = new Date();
    const d = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
    const days = Math.round((Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) - d(today)) / 86400000);
    const when = end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    if (days > 30) return '';
    if (days > 1) return `${cur.name} ends in ${days} days (${when}).`;
    if (days === 1) return `${cur.name} ends tomorrow (${when}).`;
    if (days === 0) return `${cur.name} ends today (${when}).`;
    return `${cur.name} ended on ${when}. Create the next year and move classes up when you are ready.`;
  }

  getDateRangeLabel(year: AcademicYear): string {
    const startYear = this.yearFromValue(year.startDate) ?? this.yearFromName(year.name, false);
    const endYear = this.yearFromValue(year.endDate) ?? this.yearFromName(year.name, true);
    const precision = year.datePrecision ?? this.inferDatePrecision(year);
    if (precision === 'year' || (!year.startDate && !year.endDate)) {
      return startYear && endYear ? `${startYear}–${endYear}` : year.name;
    }
    const start = this.formatDateValue(year.startDate, precision);
    const end = this.formatDateValue(year.endDate, precision);
    return start && end ? `${start} — ${end}` : year.name;
  }

  private formatAcademicYearLabel(startYear: number, endYear: number): string {
    if (startYear === endYear) return String(startYear);
    return `${startYear}–${String(endYear).slice(-2)}`;
  }

  private updateGeneratedLabel(): void {
    if (!this.labelOverridden) {
      this.form.name = this.formatAcademicYearLabel(this.form.startYear, this.form.endYear);
    }
  }

  cancelForm(): void {
    this.form = this.emptyForm();
    this.resetFormState();
    this.editId.set(null);
    this.showForm.set(false);
  }

  onSubmit(): void {
    this.validateYearRange();
    if (this.yearError()) {
      this.toast.error(this.yearError());
      return;
    }
    this.validateDateRange();
    if (this.dateError()) {
      return;
    }

    const hasDates = !!this.form.startDate && !!this.form.endDate;
    const payload: { name: string; isCurrent: boolean; startDate?: string; endDate?: string } = {
      name: this.form.name,
      isCurrent: this.form.isCurrent,
    };
    if (hasDates) {
      payload.startDate = this.serializeAcademicDate(this.form.startDate, this.form.datePrecision, false);
      payload.endDate = this.serializeAcademicDate(this.form.endDate, this.form.datePrecision, true);
    }
    const id = this.editId();
    const request = id
      ? this.api.patch(`/academic-years/${id}`, payload)
      : hasDates
        ? this.api.post('/academic-years', payload)
        : this.api.post('/academic-years/quick-create', {
          name: this.form.name,
          isCurrent: this.form.isCurrent,
          startYear: this.form.startYear,
          endYear: this.form.endYear,
        });

    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.toast.success(id ? 'Academic year updated' : 'Academic year created');
        this.saving.set(false);
        this.cancelForm();
        this.load();
        this.viewYear.load(true); this.loadGuide();
      },
      error: (err) => {
        this.toast.error(this.getErrorMessage(err, 'Could not save academic year'));
        this.saving.set(false);
      },
    });
  }

  async setCurrentYear(id: string): Promise<void> {
    if (!id || id === this.selectedCurrentYearId()) return;
    const target = this.years().find(y => y._id === id);
    const cur = this.years().find(y => y.isCurrent);
    const G = this.guide();
    const later = target && cur && new Date(target.startDate as any) > new Date(cur.startDate as any);
    let text = `Make ${target?.name} the current year?\n\nAttendance, exams and fees will go into ${target?.name}, and every screen opens on it.`;
    if (later && G?.to?._id === id && G.totals) {
      text += `\n\n${G.totals.placedNext} students move into their ${target?.name} classes now.`;
      if (G.totals.notPlacedNext) text += `\n${G.totals.notPlacedNext} active students have no class in ${target?.name} yet; they will show under “Not placed”.`;
      if (G.totals.waiting) text += `\n${G.totals.waiting} students in ${cur?.name} still have no promotion decision.`;
    } else if (!later && cur) {
      text += `\n\nThis goes back to an earlier year: students return to the classes they had in ${target?.name}.`;
    }
    if (!(await this.confirmBox.ask({ title: text }))) { this.selectedCurrentYearId.set(cur?._id ?? ''); return; }

    this.changingCurrentYear.set(true);
    this.api.post(`/academic-years/${id}/set-current`).subscribe({
      next: () => {
        this.years.update((years) =>
          years.map((year) => ({ ...year, isCurrent: year._id === id })),
        );
        this.selectedCurrentYearId.set(id);
        this.changingCurrentYear.set(false);
        this.viewYear.currentChanged();
        const name = this.years().find(y => y._id === id)?.name || 'The new year';
        this.toast.success(`${name} is now the current year`, 'Students with a class booked in it have moved across.');
        this.loadGuide();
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

  async delete(year: AcademicYear): Promise<void> {
    if (!(await this.confirmBox.ask({ title: `Delete academic year "${year.name}"? This cannot be undone.`, danger: true, confirm: 'Delete' }))) return;

    this.deletingId.set(year._id);
    this.api.delete(`/academic-years/${year._id}`).subscribe({
      next: () => {
        this.toast.success('Academic year deleted');
        this.deletingId.set(null);
        this.load();
        this.viewYear.load(true); this.loadGuide();
      },
      error: (err) => {
        this.toast.error(this.getErrorMessage(err, 'Could not delete academic year'));
        this.deletingId.set(null);
      },
    });
  }

  private emptyForm(): AcademicYearForm {
    const currentYear = new Date().getFullYear();
    const suggestedYear = this.suggestedStartYear();
    const startYear = Math.min(Math.max(suggestedYear, 1900), currentYear + 9);
    const configuredRange = this.configuredYearRange();
    const endYear = configuredRange?.startYear === startYear && configuredRange.endYear >= startYear
      ? configuredRange.endYear
      : startYear + 1;
    return {
      name: this.formatAcademicYearLabel(startYear, endYear),
      startYear,
      endYear,
      datePrecision: 'year',
      startDate: '',
      endDate: '',
      isCurrent: false,
    };
  }

  private validateDateRange(): void {
    const start = this.form.startDate;
    const end = this.form.endDate;
    if (this.form.datePrecision === 'year' || (!start && !end)) {
      this.dateError.set('');
      return;
    }
    if (!start || !end) {
      this.dateError.set('Choose both the start and end of the academic dates, or leave both blank.');
      return;
    }
    if (!this.isValidDateValue(start, this.form.datePrecision) || !this.isValidDateValue(end, this.form.datePrecision)) {
      this.dateError.set('Enter valid academic dates.');
      return;
    }
    if (start > end) {
      this.dateError.set('The start of the academic dates must not be after the end.');
      return;
    }
    this.dateError.set('');
  }

  private isValidDateValue(value: string, precision: 'month' | 'day'): boolean {
    const pattern = precision === 'month' ? /^(\d{4})-(\d{2})$/ : /^(\d{4})-(\d{2})-(\d{2})$/;
    const match = value.match(pattern);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) return false;
    if (precision === 'month') return true;
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  private toDateInputValue(value: string | null | undefined): string {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
  }

  private serializeAcademicDate(
    value: string,
    precision: 'year' | 'month' | 'day',
    isEnd: boolean,
  ): string {
    if (precision === 'month') {
      const [year, month] = value.split('-').map(Number);
      const day = isEnd ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 1;
      return new Date(Date.UTC(year, month - 1, day)).toISOString();
    }
    return new Date(`${value}T00:00:00.000Z`).toISOString();
  }

  private resetFormState(): void {
    this.datesExpanded.set(false);
    this.labelEditing.set(false);
    this.dateError.set('');
    this.yearError.set('');
    this.endYearOverridden = false;
    this.labelOverridden = false;
    this.datePatternApplied = false;
  }

  private validateYearRange(): void {
    const startMax = this.startYearMax();
    const endMax = this.endYearMax();
    if (!Number.isInteger(this.form.startYear) || this.form.startYear < 1900 || this.form.startYear > startMax) {
      this.yearError.set('Choose a valid starting year.');
    } else if (!Number.isInteger(this.form.endYear) || this.form.endYear < this.form.startYear) {
      this.yearError.set('Ending year cannot be earlier than starting year.');
    } else if (this.form.datePrecision === 'year' && this.form.endYear !== this.form.startYear + 1) {
      this.yearError.set('An academic year must cover two consecutive calendar years.');
    } else if (this.form.endYear > endMax) {
      this.yearError.set('Choose a valid ending year.');
    } else {
      this.yearError.set('');
    }
  }

  private normalizeAcademicYearLabel(label: string): string {
    return label.trim().replace(/[–—]/g, '-');
  }
  private suggestedStartYear(): number {
    // the next year starts one year after the latest year started (March 2026 → March 2027)
    const latest = this.latestAcademicYear();
    if (latest) {
      const start = this.yearFromValue(latest.startDate) ?? this.yearFromName(latest.name, false);
      if (start) return start + 1;
    }
    const configuredRange = this.configuredYearRange();
    if (configuredRange) return configuredRange.startYear;
    return new Date().getFullYear();
  }

  /** the year that started last */
  private latestAcademicYear(): AcademicYear | undefined {
    const key = (y: AcademicYear) => (y.startDate || '').slice(0, 10) || String(this.yearFromName(y.name, false) ?? 0);
    return [...this.years()].sort((a, b) => key(b).localeCompare(key(a)))[0];
  }

  /** same months and days as the latest year, one year later */
  private followLatestYear(): void {
    const prev = this.latestAcademicYear();
    if (!prev) { this.applyCalendarPattern(undefined); return; }
    const ps = this.yearFromValue(prev.startDate) ?? this.yearFromName(prev.name, false);
    const pe = this.yearFromValue(prev.endDate) ?? this.yearFromName(prev.name, true);
    if (!ps || !pe) return;
    this.form.startYear = ps + 1;
    this.form.endYear = pe + 1;
    this.form.name = this.formatAcademicYearLabel(this.form.startYear, this.form.endYear);
    const precision = this.inferDatePrecision(prev);
    this.form.datePrecision = precision;
    if (precision === 'year') { this.form.startDate = ''; this.form.endDate = ''; return; }
    this.form.startDate = this.shiftOneYear(prev.startDate, precision);
    this.form.endDate = this.shiftOneYear(prev.endDate, precision);
    this.validateDateRange();
  }

  private shiftOneYear(value: string | null | undefined, precision: 'month' | 'day'): string {
    const m = String(value || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
    if (!m) return '';
    const y = Number(m[1]) + 1;
    if (precision === 'month') return `${y}-${m[2]}`;
    // a month-end stays a month-end (28 Feb 2027 → 29 Feb 2028), so no day falls between two years
    const last = new Date(Date.UTC(y, Number(m[2]), 0)).getUTCDate();
    const oldLast = new Date(Date.UTC(y - 1, Number(m[2]), 0)).getUTCDate();
    const day = Number(m[3] || '1');
    const d = day === oldLast ? last : Math.min(day, last);
    return `${y}-${m[2]}-${String(d).padStart(2, '0')}`;
  }

  private applyCalendarPattern(previous?: AcademicYear): void {
    // the school's own last year comes first: same months, moved to the new years
    if (previous && this.inferDatePrecision(previous) !== 'year') {
      const precision = this.inferDatePrecision(previous) as 'month' | 'day';
      this.form.datePrecision = precision;
      this.form.startDate = this.patternDate(previous.startDate, this.form.startYear, precision);
      this.form.endDate = this.patternDate(previous.endDate, this.form.endYear, precision);
      this.validateDateRange();
      return;
    }
    const configured = this.auth.school()?.settings;
    const configuredStartMonth = configured?.academicYearStart;
    const configuredEndMonth = configured?.academicYearEnd;
    if (
      Number.isInteger(configuredStartMonth) &&
      Number.isInteger(configuredEndMonth) &&
      configuredStartMonth! >= 1 && configuredStartMonth! <= 12 &&
      configuredEndMonth! >= 1 && configuredEndMonth! <= 12
    ) {
      this.form.datePrecision = 'month';
      this.form.startDate = `${this.form.startYear}-${String(configuredStartMonth).padStart(2, '0')}`;
      this.form.endDate = `${this.form.endYear}-${String(configuredEndMonth).padStart(2, '0')}`;
      this.validateDateRange();
      return;
    }
    if (!previous) return;
    const precision = this.inferDatePrecision(previous);
    if (precision === 'year') return;
    this.form.datePrecision = precision;
    this.form.startDate = this.patternDate(previous.startDate, this.form.startYear, precision);
    this.form.endDate = this.patternDate(previous.endDate, this.form.endYear, precision);
    this.validateDateRange();
  }

  private inferDatePrecision(year: AcademicYear): 'year' | 'month' | 'day' {
    if (year.datePrecision) return year.datePrecision;
    const start = year.startDate ?? '';
    const end = year.endDate ?? '';
    if (/^\d{4}$/.test(start) && /^\d{4}$/.test(end)) return 'year';
    if (/^\d{4}-\d{2}$/.test(start) && /^\d{4}-\d{2}$/.test(end)) return 'month';
    const startDate = start.match(/^\d{4}-(\d{2})-(\d{2})/);
    const endDate = end.match(/^\d{4}-(\d{2})-(\d{2})/);
    if (!startDate || !endDate) return 'year';
    if (startDate[1] === '01' && endDate[1] === '01' && startDate[2] === '01' && endDate[2] === '01') return 'year';
    if (startDate[2] === '01' && endDate[2] === '01') return 'month';
    const endYear = Number(end.match(/^\d{4}/)?.[0]);
    const endMonth = Number(endDate[1]);
    const lastDayOfEndMonth = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();
    if (startDate[2] === '01' && Number(endDate[2]) === lastDayOfEndMonth) return 'month';
    return 'day';
  }

  private normalizeDatePrecision(value: string | null | undefined, precision: 'year' | 'month' | 'day'): string {
    if (!value || precision === 'year') return '';
    const match = value.match(/^\d{4}(?:-\d{2})?(?:-\d{2})?/);
    if (!match) return '';
    if (precision === 'month') return /^\d{4}-\d{2}$/.test(match[0]) ? match[0] : match[0].slice(0, 7);
    return /^\d{4}-\d{2}-\d{2}$/.test(match[0]) ? match[0] : '';
  }

  private patternDate(value: string | null | undefined, year: number, precision: 'month' | 'day'): string {
    if (!value) return '';
    const match = value.match(/^\d{4}(-\d{2})(-\d{2})?/);
    if (!match?.[1]) return '';
    return precision === 'month' ? `${year}${match[1]}` : match[2] ? `${year}${match[1]}${match[2]}` : '';
  }

  private replaceDateYear(value: string, year: number): string {
    return value.replace(/^\d{4}/, String(year));
  }

  private yearFromValue(value: string | null | undefined): number | null {
    const match = value?.match(/^(\d{4})(?:-\d{2})?(?:-\d{2})?/);
    return match ? Number(match[1]) : null;
  }

  private configuredYearRange(): { startYear: number; endYear: number } | null {
    const school = this.auth.school();
    const startYear = school?.settings?.academicYearStart ?? school?.academicYearStart;
    const endYear = school?.settings?.academicYearEnd ?? school?.academicYearEnd;
    const maximumYear = new Date().getFullYear() + 10;
    if (!Number.isInteger(startYear) || startYear! < 1900 || startYear! > maximumYear) return null;
    const configuredEnd = Number.isInteger(endYear) && endYear! >= startYear! && endYear! <= maximumYear
      ? endYear!
      : startYear! + 1;
    return { startYear: startYear!, endYear: configuredEnd };
  }

  private yearFromName(name: string, end: boolean): number | null {
    const match = name.match(/(\d{4})\D+(\d{2}|\d{4})$/);
    if (!match) return null;
    const startYear = Number(match[1]);
    if (!end) return startYear;
    let endYear = Number(match[2]);
    if (match[2].length === 2) {
      endYear += Math.floor(startYear / 100) * 100;
      if (endYear < startYear) endYear += 100;
    }
    return endYear;
  }

  private formatDateValue(value: string | null | undefined, precision: 'year' | 'month' | 'day'): string {
    if (!value) return '';
    if (precision === 'year') return value.slice(0, 4);
    const datePart = value.match(/^\d{4}-\d{2}(?:-\d{2})?/)?.[0] ?? value;
    const dateValue = precision === 'month'
      ? `${datePart.slice(0, 7)}-01T00:00:00Z`
      : `${datePart.slice(0, 10)}T00:00:00Z`;
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(undefined, precision === 'month'
      ? { month: 'long', year: 'numeric', timeZone: 'UTC' }
      : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
    ).format(date);
  }

  private getErrorMessage(error: any, fallback: string): string {
    const message = error?.error?.message || error?.message;
    return Array.isArray(message) ? message.join(', ') : message || fallback;
  }
}
