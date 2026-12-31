import { FeeActivityService } from '../../core/services/fee-activity.service';
import { Component, inject, OnInit, signal, ChangeDetectorRef, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import {
  FeeStructure,
  BillingCycle,
  SplitOption,
  FeeComponentDef,
  FeeComponentApplicability,
  FeeComponentPricingType,
  FeeDistanceTier,
  ClassModel,
  AcademicYear,
} from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { LateFeeEditorComponent, LateFeeRule, lateRuleFrom } from './late-fee-editor.component';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';
import { FeePlanWizardComponent, FeeQuickToolsComponent } from './fee-plan-wizard.component';
interface FeeStructurePreview {
  totalStudents: number;
  transportUsers: number;
  missingDistanceCount: number;
  components: {
    name: string;
    pricingType: FeeComponentPricingType;
    eligibleStudents: number;
    tiers: { label: string; amount: number; studentCount: number }[];
  }[];
}

@Component({
  selector: 'app-fee-structure',
  standalone: true,
  imports: [IconComponent, SchoolCurrencyPipe, FeePlanWizardComponent, LateFeeEditorComponent, FeeQuickToolsComponent, CommonModule, FormsModule, RouterLink, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header" [class.embedded-bar]="embedded">
      @if (!embedded) {
      <div>
        <h1>Fee Plans</h1>
        <p>Set fees once for many classes. Students are charged automatically.</p>
      </div>
      } @else {
        <p class="embedded-hint">One plan per class tells the system what to charge. Bills are created for every student automatically.</p>
      }
      <div class="header-actions">
        <button *appHasPermission="'fee:create'" class="btn btn-secondary" (click)="copyOpen.set(true)" [disabled]="!allStructures().length">
          <app-icon name="copy" [size]="16" /> Copy to new year
        </button>
        <button *appHasPermission="'fee:create'" class="btn btn-primary" (click)="openWizard()">
          <app-icon name="plus" [size]="16" [stroke]="2.25" /> New fee plan
        </button>
      </div>
    </div>

    @if (!loading() && classesList.length && structures().length && classesWithoutPlan().length) {
      <div class="gap-banner">
        <app-icon name="info" [size]="18" />
        <span><strong>{{ classesWithoutPlan().length }} {{ classesWithoutPlan().length === 1 ? 'class has' : 'classes have' }}</strong> no fee plan for {{ currentYearName() }}: {{ classesWithoutPlanNames() }}</span>
        <button *appHasPermission="'fee:create'" class="btn btn-primary btn-sm" (click)="openWizard(null, true)">Set up now</button>
      </div>
    }

    <!-- Filters -->
    <div class="card filter-card">
      <div class="filters">
        <select class="form-select" [(ngModel)]="filterAcademicYear" (change)="refilter()">
          <option value="">All Academic Years</option>
          @for (ay of academicYearsList; track $index) {
            <option [value]="ay._id">{{ ay.name }}</option>
          }
        </select>
        <select class="form-select" [(ngModel)]="filterClass" (change)="refilter()">
          <option value="">All Classes</option>
          @for (cls of classesList; track $index) {
            <option [value]="cls._id">{{ cls.name }}</option>
          }
        </select>
      </div>
    </div>

    <!-- Fee Structures List -->
    <div class="card">
      @if (loading()) {
        @for (i of [1,2,3]; track i) { <div class="skeleton" style="height:80px;margin-bottom:12px"></div> }
      } @else {
        @if (structures().length === 0) {
          <div class="empty-state">
            <div class="empty-icon"><app-icon name="attendance" [size]="34" /></div>
            <h3>No fee plans yet</h3>
            <p>Create one plan for all your classes in about a minute.</p>
            <button *appHasPermission="'fee:create'" class="btn btn-primary" (click)="openWizard()"><app-icon name="plus" [size]="16" /> Create your first fee plan</button>
          </div>
        } @else {
          <div class="structure-grid">
            @for (structure of structures(); track structure._id) {
              <div class="structure-card" [class.inactive]="!structure.isActive">
                <div class="structure-header">
                  <h3>{{ structure.name }}</h3>
                  <span class="badge" [class.badge-success]="structure.isActive" [class.badge-secondary]="!structure.isActive">
                    {{ structure.isActive ? 'Charging automatically' : 'Paused' }}
                  </span>
                </div>
                <div class="structure-meta">
                  <span><app-icon name="classes" [size]="14" /> {{ getClassName(structure.class) }}{{ structure.section ? ' - ' + structure.section : '' }}</span>
                  <span><app-icon name="calendar" [size]="14" /> {{ getAcademicYearName(structure.academicYear) }}</span>
                </div>
                <div class="structure-details">
                  <div class="detail-row">
                    <span class="label">Billing Cycle:</span>
                    <span class="value">{{ formatBillingCycle(structure.billingCycle) }}</span>
                  </div>
                  @if (structure.billingCycle === 'yearly' && structure.splitOption !== 'no_split') {
                    <div class="detail-row">
                      <span class="label">Split Into:</span>
                      <span class="value">{{ formatSplitOption(structure.splitOption) }}</span>
                    </div>
                  }
                  <div class="detail-row">
                    <span class="label">{{ hasVariablePricing(structure.components) ? 'Starting total:' : 'Total Amount:' }}</span>
                    <span class="value amount">{{ structure.totalAmount | schoolCurrency:'symbol':'1.0-0' }}</span>
                  </div>
                </div>
                <div class="components-preview">
                  <strong>Components:</strong>
                  <ul>
                    @for (comp of structure.components.slice(0, 3); track comp.name) {
                      <li>
                        {{ comp.name }}:
                        @if (comp.pricingType === 'distance_tiered') {
                          distance-based (from {{ getComponentStartingAmount(comp) | schoolCurrency:'symbol':'1.0-0' }})
                        } @else {
                          {{ comp.amount | schoolCurrency:'symbol':'1.0-0' }}
                          @if (comp.appliesTo === 'transport_users') { · bus students }
                        }
                      </li>
                    }
                    @if (structure.components.length > 3) {
                      <li class="more">+{{ structure.components.length - 3 }} more</li>
                    }
                  </ul>
                </div>
                <div class="structure-actions">
                  <button *appHasPermission="'fee:update'" class="btn btn-ghost btn-sm" (click)="editStructure(structure)"><app-icon name="edit" [size]="15" /> Edit</button>
                  <button *appHasPermission="'fee:update'" class="btn btn-ghost btn-sm" (click)="togglePause(structure)" [title]="structure.isActive ? 'Stop adding new fees from this plan' : 'Start adding fees again'">
                    <app-icon [name]="structure.isActive ? 'pause' : 'play'" [size]="15" /> {{ structure.isActive ? 'Pause' : 'Resume' }}
                  </button>
                  <button *appHasPermission="'fee:create'" class="btn btn-ghost btn-sm" (click)="openWizard(structure)" title="Use the same fees for other classes"><app-icon name="copy" [size]="15" /> Copy to classes</button>

                </div>
              </div>
            }
          </div>
        }
      }
    </div>

    @if (wizardOpen()) {
      <app-fee-plan-wizard [classes]="classesList" [academicYears]="academicYearsList" [structures]="allStructures()"
        [prefill]="wizardPrefill()" [preselect]="wizardPreselect()" (wantDiscount)="goDiscounts()" (closed)="wizardOpen.set(false)" (saved)="load()" />
    }
    @if (copyOpen()) {
      <app-fee-quick-tools [academicYears]="academicYearsList" [structures]="allStructures()"
        (closed)="copyOpen.set(false)" (done)="load()" />
    }

    <!-- Create/Edit Modal (detailed editing) -->
    @if (showModal()) {
      <div class="modal-backdrop" (click)="closeModal()">
        <div class="modal-content card modal-lg" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2>{{ editingStructure() ? 'Edit' : 'Create' }} Fee Structure</h2>
            <button class="close-btn" (click)="closeModal()">×</button>
          </div>
          
          <!-- Prerequisites Check -->
          @if (academicYearsError() || classesError()) {
            <div class="error-panel">
              <strong>Could not load fee data</strong>
              @if (academicYearsError()) {
                <p>Academic Years: {{ academicYearsError() }}</p>
              }
              @if (classesError()) {
                <p>Classes: {{ classesError() }}</p>
              }
              <button type="button" class="btn btn-secondary btn-sm" (click)="reloadDropdownData()">
                <app-icon name="refresh" [size]="16" /> Retry
              </button>
            </div>
          } @else if (academicYearsList.length === 0 || classesList.length === 0) {
            <div class="prereq-warning">
              <strong>Setup needed first</strong>
              <p>Before creating a fee structure, you need to set up:</p>
              <ul>
                @if (academicYearsList.length === 0 && !loadingAcademicYears()) {
                  <li>
                    <a *appHasPermission="'academic-year:view'" routerLink="/academic-years" (click)="closeModal()">Create Academic Year</a> -
                    No academic years found in your school
                  </li>
                }
                @if (classesList.length === 0 && !loadingClasses()) {
                  <li>
                    <a *appHasPermission="'class:create'" routerLink="/classes/new" (click)="closeModal()">Create Classes</a> -
                    No classes found in your school
                  </li>
                }
              </ul>
              @if (loadingAcademicYears() || loadingClasses()) {
                <p class="loading-msg">Loading data...</p>
              }
              @if (!loadingAcademicYears() && !loadingClasses()) {
                <button type="button" class="btn btn-secondary btn-sm" (click)="reloadDropdownData()">
                  <app-icon name="refresh" [size]="16" /> Refresh Data
                </button>
              }
            </div>
          }
          
          <form (ngSubmit)="saveStructure()">
            <div class="form-grid">
              <div class="form-group">
                <label>Name *</label>
                <input type="text" class="form-input" [(ngModel)]="form.name" name="name" 
                       placeholder="e.g., Standard Fee 2025-26" required />
              </div>
              
              <div class="form-group">
                <label>Academic Year *</label>
                <select class="form-select" [(ngModel)]="form.academicYear" name="academicYear" required [disabled]="!!editingStructure()">
                  <option value="">Select Academic Year</option>
                  <ng-container *ngFor="let ay of academicYearsList">
                    <option [value]="ay._id">{{ ay.name }}</option>
                  </ng-container>
                </select>
              </div>
              
              <div class="form-group">
                <label>Class *</label>
                <select class="form-select" [(ngModel)]="form.class" name="class" required (change)="onClassChange()" [disabled]="!!editingStructure()">
                  <option value="">Select Class</option>
                  <ng-container *ngFor="let cls of classesList">
                    <option [value]="cls._id">{{ cls.name }}</option>
                  </ng-container>
                </select>
              </div>
              
              <div class="form-group">
                <label>Section (Optional)</label>
                <select class="form-select" [(ngModel)]="form.section" name="section" [disabled]="!!editingStructure()">
                  <option value="">All Sections</option>
                  <option *ngFor="let sec of sectionsList" [value]="sec">{{ sec }}</option>
                </select>
              </div>
              @if (editingStructure()) {
                <p class="component-help">Academic year, class, and section cannot be changed after creation.</p>
              }
              
              <div class="form-group">
                <label>Billing Cycle *</label>
                <select class="form-select" [(ngModel)]="form.billingCycle" name="billingCycle" required>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly (Every 3 months)</option>
                  <option value="half_yearly">Half Yearly (Every 6 months)</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              
              @if (form.billingCycle === 'yearly') {
                <div class="form-group">
                  <label>Split Payment Option</label>
                  <select class="form-select" [(ngModel)]="form.splitOption" name="splitOption">
                    <option value="no_split">No Split (Full Payment)</option>
                    <option value="monthly">Monthly (12 payments)</option>
                    <option value="quarterly">Quarterly (4 payments)</option>
                    <option value="half_yearly">Half Yearly (2 payments)</option>
                  </select>
                </div>
              }
              
              <div class="form-group">
                <label>Due Day of Month</label>
                <input type="number" class="form-input" [(ngModel)]="form.dueDay" name="dueDay" 
                       min="1" max="28" placeholder="10" />
              </div>
              
              <div class="form-group late-group">
                <app-late-fee-editor [rule]="lateRule" (ruleChange)="lateRule = $event" [sample]="sampleBill()" />
              </div>
            </div>
            
            <!-- Fee Components -->
            <div class="components-section">
              <div class="section-header">
                <h3>Fee Components</h3>
              </div>
              <div class="component-quick-add">
                <button *appHasPermission="editingStructure() ? 'fee:update' : 'fee:create'" type="button" class="btn btn-secondary btn-sm" (click)="addComponent()"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add fee component</button>
                <button *appHasPermission="editingStructure() ? 'fee:update' : 'fee:create'" type="button" class="btn btn-secondary btn-sm" (click)="addBusComponent()"><app-icon name="bus" [size]="16" /> Add school bus fee</button>
              </div>
              <p class="component-help">Add regular fees such as tuition or lab fees. Bus charges are calculated from each enrolled student's distance.</p>

              @for (comp of form.components; let componentIndex = $index; track componentIndex) {
                <div class="component-card">
                  <div class="component-heading">
                    <input type="text" class="form-input" [(ngModel)]="comp.name" [name]="'compName'+componentIndex"
                           placeholder="Component name (e.g., Tuition Fee)" required />
                    @if (comp.pricingType === 'distance_tiered') {
                      <span class="component-type bus-type">School bus</span>
                    } @else {
                      <span class="component-type">Fixed fee</span>
                    }
                    <button *appHasPermission="editingStructure() ? 'fee:update' : 'fee:create'" type="button" class="btn-icon danger"
                            (click)="removeComponent(componentIndex)" [disabled]="form.components.length === 1" aria-label="Remove component"><app-icon name="trash" [size]="15" /></button>
                  </div>
                  <div class="component-config">
                    @if (comp.pricingType === 'distance_tiered') {
                      <div class="distance-pricing">
                        <div class="distance-pricing-heading">
                          <div>
                            <strong>Distance-based bus charge</strong>
                            <span>Only students enrolled on a bus route are charged. Add their distance during bus enrollment.</span>
                          </div>
                          <button *appHasPermission="editingStructure() ? 'fee:update' : 'fee:create'" type="button" class="btn btn-ghost btn-sm" (click)="onPricingTypeChange(comp, FeeComponentPricingType.FIXED)">Use a fixed amount</button>
                        </div>
                        @for (tier of comp.distanceTiers; let tierIndex = $index; track tierIndex) {
                          <div class="distance-tier-row">
                            <span class="tier-range">{{ getDistanceTierLabel(comp.distanceTiers, tierIndex) }}</span>
                            @if (tier.maxDistanceKm !== null) {
                              <label class="tier-limit">
                                Up to
                                <input type="number" class="form-input" [(ngModel)]="tier.maxDistanceKm"
                                       [name]="'maxDistance'+componentIndex+'_'+tierIndex" min="0.1" step="0.1" required />
                                km
                              </label>
                            } @else {
                              <span class="tier-unlimited">Any further distance</span>
                            }
                            <label class="tier-amount">
                              <span>Charge per billing period</span>
                              <input type="number" class="form-input" [(ngModel)]="tier.amount"
                                     [name]="'tierAmount'+componentIndex+'_'+tierIndex" min="0" step="0.01" required />
                            </label>
                            <button *appHasPermission="editingStructure() ? 'fee:update' : 'fee:create'" type="button"
                                    class="btn-icon danger" (click)="removeDistanceTier(comp, tierIndex)"
                                    [disabled]="comp.distanceTiers.length === 1" aria-label="Remove distance band">×</button>
                          </div>
                        }
                        <button *appHasPermission="editingStructure() ? 'fee:update' : 'fee:create'" type="button"
                                class="btn btn-ghost btn-sm" (click)="addDistanceTier(comp)"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add distance range</button>
                      </div>
                    } @else {
                      <div class="fixed-pricing-row">
                        <label class="form-group">
                          <span>Amount</span>
                          <input type="number" class="form-input amount-input" [(ngModel)]="comp.amount"
                                 [name]="'compAmount'+componentIndex" min="0" step="0.01" required />
                        </label>
                        <label class="form-group">
                          <span>Who is charged?</span>
                          <select class="form-select" [(ngModel)]="comp.appliesTo" [name]="'appliesTo'+componentIndex">
                            <option value="all_students">All students in this class</option>
                            <option value="transport_users">Students enrolled on a bus route</option>
                          </select>
                        </label>
                      </div>
                      <button type="button" class="btn btn-ghost btn-sm distance-option"
                              (click)="onPricingTypeChange(comp, FeeComponentPricingType.DISTANCE_TIERED)">
                        Set this up as a distance-based bus fee
                      </button>
                    }
                    <label class="checkbox-label">
                      <input type="checkbox" [(ngModel)]="comp.isOptional" [name]="'compOptional'+componentIndex" />
                      Optional component
                    </label>
                  </div>
                </div>
              }
              
              <div class="total-row">
                <span>{{ hasVariablePricing(form.components) ? 'Starting total:' : 'Total Amount:' }}</span>
                <strong>{{ calculateTotal() | schoolCurrency:'symbol':'1.0-0' }}</strong>
              </div>
              @if (hasVariablePricing(form.components)) {
                <small class="total-note">The final amount includes each bus student's enrolled distance band.</small>
              }
            </div>
            
            <div class="form-group">
              <label>Description</label>
              <textarea class="form-input" [(ngModel)]="form.description" name="description" 
                        placeholder="Optional description" rows="2"></textarea>
            </div>
            
            <div class="form-actions">
              <button type="button" class="btn btn-secondary" (click)="closeModal()">Cancel</button>
              <button *appHasPermission="editingStructure() ? 'fee:update' : 'fee:create'" type="submit" class="btn btn-primary" [disabled]="saving()">
                @if (saving()) { <span class="spinner"></span> }
                {{ editingStructure() ? 'Update' : 'Create' }} Structure
              </button>
            </div>
          </form>
        </div>
      </div>
    }

  `,
  styles: [`
    .embedded-bar { align-items: center; margin-bottom: var(--space-4); }
    .embedded-hint { margin: 0; color: var(--text-muted); font-size: 13.5px; max-width: 560px; }
    .gap-banner { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 14px; margin-bottom: var(--space-4); border-radius: var(--radius-lg);
      background: color-mix(in srgb, var(--warning-base) 10%, transparent); border: 1px solid color-mix(in srgb, var(--warning-base) 30%, transparent); color: var(--text-primary); }
    .gap-banner app-icon { color: var(--warning-base); }
    .gap-banner span { flex: 1; min-width: 220px; font-size: 13.5px; }
    .structure-meta span { display: inline-flex; align-items: center; gap: 5px; }
    .structure-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .filter-card { padding: var(--space-4); margin-bottom: var(--space-4); }
    .filters { display: flex; gap: var(--space-4); flex-wrap: wrap; }
    .filters select { flex: 1 1 200px; min-width: 0; }
    
    .empty-state { text-align: center; padding: var(--space-12); }
    .empty-icon { font-size: 4rem; margin-bottom: var(--space-4); }
    .empty-state h3 { margin-bottom: var(--space-2); }
    .empty-state p { color: var(--text-secondary); margin-bottom: var(--space-4); }
    
    .structure-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(350px, 1fr)); gap: var(--space-4); }
    .structure-card { border: 1px solid var(--border-color); border-radius: var(--radius-lg); padding: var(--space-4); }
    .structure-card.inactive { opacity: 0.7; }
    .structure-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-3); }
    .structure-header h3 { margin: 0; font-size: var(--text-lg); }
    .structure-meta { display: flex; gap: var(--space-4); font-size: var(--text-sm); color: var(--text-secondary); margin-bottom: var(--space-3); }
    .structure-details { background: var(--bg-surface); border-radius: var(--radius-md); padding: var(--space-3); margin-bottom: var(--space-3); }
    .detail-row { display: flex; justify-content: space-between; margin-bottom: var(--space-1); }
    .detail-row .label { color: var(--text-secondary); }
    .detail-row .amount { font-weight: 600; color: var(--color-primary); }
    .components-preview { font-size: var(--text-sm); margin-bottom: var(--space-3); }
    .components-preview ul { margin: var(--space-2) 0 0 var(--space-4); padding: 0; }
    .components-preview li { margin-bottom: 2px; }
    .components-preview .more { color: var(--text-secondary); }
    .structure-actions { display: flex; gap: var(--space-2); }
    
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; overflow-y: auto; padding: var(--space-4); }
    .modal-content { width: 100%; max-width: 600px; max-height: 90vh; overflow-y: auto; }
    .modal-lg { max-width: 800px; }
    .modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-4); padding-bottom: var(--space-3); border-bottom: 1px solid var(--border-color); }
    .modal-header h2 { margin: 0; }
    .close-btn { background: none; border: none; font-size: 1.5rem; cursor: pointer; color: var(--text-secondary); }
    
    .prereq-warning { background: #fff3cd; border: 1px solid #ffc107; border-radius: var(--radius-md); padding: var(--space-4); margin-bottom: var(--space-4); }
    .prereq-warning strong { color: #856404; }
    .prereq-warning p { margin: var(--space-2) 0; color: #856404; }
    .prereq-warning ul { margin: var(--space-2) 0 0 var(--space-4); padding: 0; }
    .prereq-warning li { margin-bottom: var(--space-2); color: #856404; }
    .prereq-warning a { color: var(--color-primary); font-weight: 600; text-decoration: underline; }
    .prereq-warning .loading-msg { font-style: italic; }
    
    .error-panel { background: #f8d7da; border: 1px solid #f5c6cb; border-radius: var(--radius-md); padding: var(--space-4); margin-bottom: var(--space-4); }
    .error-panel strong { color: #721c24; }
    .error-panel p { margin: var(--space-2) 0; color: #721c24; }
    
    .form-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-4); margin-bottom: var(--space-4); }
    @media (max-width: 600px) { .form-grid { grid-template-columns: 1fr; } }
    
    .components-section { background: var(--bg-surface); border-radius: var(--radius-lg); padding: var(--space-4); margin-bottom: var(--space-4); }
    .section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-3); }
    .section-header h3 { margin: 0; }
    .component-quick-add { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-2); }
    .component-help { margin: 0 0 var(--space-4); color: var(--text-secondary); font-size: var(--text-sm); }
    .component-card { padding: var(--space-4); margin-bottom: var(--space-3); border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-primary); }
    .component-heading { display: flex; align-items: center; gap: var(--space-2); }
    .component-heading input { flex: 1; font-weight: 600; }
    .component-type { flex: 0 0 auto; padding: 4px 8px; border-radius: 999px; background: var(--bg-surface); color: var(--text-secondary); font-size: var(--text-xs); }
    .component-type.bus-type { background: #e0f2fe; color: #075985; }
    .component-config { display: grid; gap: var(--space-3); margin-top: var(--space-3); }
    .component-config .form-group { margin: 0; }
    .component-config .form-group > span { display: block; margin-bottom: var(--space-1); font-size: var(--text-sm); color: var(--text-secondary); }
    .fixed-pricing-row { display: grid; grid-template-columns: minmax(120px, 1fr) minmax(180px, 2fr); gap: var(--space-3); }
    .amount-input { flex: 1 !important; max-width: 120px; }
    .checkbox-label { display: flex; align-items: center; gap: var(--space-1); font-size: var(--text-sm); white-space: nowrap; }
    .distance-pricing { padding: var(--space-3); border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-surface); }
    .distance-pricing-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-3); }
    .distance-pricing-heading > div { display: grid; gap: var(--space-1); }
    .distance-pricing-heading span, .total-note { color: var(--text-secondary); font-size: var(--text-sm); }
    .distance-option { justify-self: start; }
    .distance-tier-row { display: grid; grid-template-columns: minmax(100px, 1fr) minmax(150px, 1fr) minmax(100px, 1fr) auto; align-items: center; gap: var(--space-2); margin-bottom: var(--space-2); }
    .tier-range { font-size: var(--text-sm); font-weight: 600; }
    .tier-limit { display: flex; align-items: center; gap: var(--space-1); white-space: nowrap; font-size: var(--text-sm); }
    .tier-limit input, .tier-amount input { width: 100%; min-width: 70px; }
    .tier-amount { display: grid; gap: var(--space-1); font-size: var(--text-xs); color: var(--text-secondary); }
    .tier-unlimited { color: var(--text-secondary); font-size: var(--text-sm); }
    .btn-icon { background: none; border: none; cursor: pointer; font-size: 1rem; padding: var(--space-2); border-radius: var(--radius-md); }
    .btn-icon.danger:hover { background: rgba(239,68,68,0.1); }
    .btn-icon:disabled { opacity: 0.5; cursor: not-allowed; }
    .total-row { display: flex; justify-content: flex-end; gap: var(--space-3); padding-top: var(--space-3); border-top: 1px solid var(--border-color); font-size: var(--text-lg); }
    .total-note { display: block; margin-top: var(--space-2); text-align: right; }
    
    .form-actions { display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-4); }
    
    .generate-info { background: var(--bg-surface); border-radius: var(--radius-md); padding: var(--space-3); margin-bottom: var(--space-4); }
    .generate-info p { margin: var(--space-1) 0; }
    .generation-preview { display: grid; gap: var(--space-2); margin-top: var(--space-3); padding-top: var(--space-3); border-top: 1px solid var(--border-color); font-size: var(--text-sm); }
    .preview-component { display: grid; gap: var(--space-1); padding-left: var(--space-3); }
    .preview-component small { color: var(--text-secondary); }
    .preview-warning { padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); background: #fff3cd; color: #856404; }
    .preview-error { color: var(--color-danger, #b91c1c); }
    
    .checkbox-group { margin-bottom: var(--space-4); }
    .checkbox-group .checkbox-label { display: flex; align-items: center; gap: var(--space-2); cursor: pointer; }
    .checkbox-group input[type="checkbox"] { width: 18px; height: 18px; cursor: pointer; }
    .checkbox-group .help-text { margin: var(--space-2) 0 0 26px; font-size: var(--text-sm); color: var(--text-secondary); }
    
    .spinner { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; border-radius: 50%; animation: spin 0.6s linear infinite; display: inline-block; }
    @media (max-width: 600px) {
      .fixed-pricing-row { grid-template-columns: 1fr; }
      .distance-tier-row { grid-template-columns: 1fr 1fr; }
      .tier-range { grid-column: 1 / -1; }
      .component-heading { flex-wrap: wrap; }
      .component-heading input { min-width: 0; flex-basis: calc(100% - 48px); }
      .distance-pricing-heading { flex-direction: column; }
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  `]
})
export class FeeStructureComponent implements OnInit {
  private hubRouter = inject(Router);
  goDiscounts(): void { this.hubRouter.navigate(['/fees'], { queryParams: { tab: 'discounts', new: '1' } }); }
  @Input() embedded = false;
  /** Open the "new fee plan" form as soon as the page loads */
  @Input() openNew = false;
  /** a plan's id to open for editing as soon as the plans have loaded */
  @Input() set openPlan(id: string | null) { this.pendingPlan = id; this.maybeOpenPlan(); }
  private pendingPlan: string | null = null;
  private maybeOpenPlan(): void {
    if (!this.pendingPlan) return;
    const plan = this.allStructures().find(s => s._id === this.pendingPlan);
    if (!plan) return;
    this.pendingPlan = null;
    this.editStructure(plan);
    // take the plan out of the address so a refresh doesn't open it again
    this.hubRouter.navigate([], { queryParams: { plan: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  readonly FeeComponentPricingType = FeeComponentPricingType;
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private activity = inject(FeeActivityService);
  private undoWatch = this.activity.watchUndo(() => this.load());
  private cdr = inject(ChangeDetectorRef);

  loading = signal(true);
  saving = signal(false);
  generating = signal(false);
  loadingAcademicYears = signal(false);
  loadingClasses = signal(false);
  academicYearsError = signal<string | null>(null);
  classesError = signal<string | null>(null);
  
  structures = signal<FeeStructure[]>([]);
  readonly wizardOpen = signal(false);
  readonly wizardPrefill = signal<FeeStructure | null>(null);
  readonly copyOpen = signal(false);
  /** Every plan of every year (the visible list is filtered) */
  readonly allStructures = signal<FeeStructure[]>([]);
  private idOf(v: any): string { return v?._id || v || ''; }
  applyFilters(list: FeeStructure[] = this.allStructures()): FeeStructure[] {
    return list.filter(s =>
      (!this.filterAcademicYear || this.idOf(s.academicYear) === this.filterAcademicYear) &&
      (!this.filterClass || this.idOf(s.class) === this.filterClass));
  }
  refilter(): void { this.structures.set(this.applyFilters()); }
  readonly wizardPreselect = signal<string[]>([]);
  
  // Using plain arrays instead of signals for dropdown data
  academicYearsList: AcademicYear[] = [];
  classesList: ClassModel[] = [];
  sectionsList: string[] = [];
  
  filterAcademicYear = '';
  filterClass = '';
  
  showModal = signal(false);
  editingStructure = signal<FeeStructure | null>(null);
  
  form: any = this.getEmptyForm();
  
  showGenerateModal = signal(false);
  selectedStructure = signal<FeeStructure | null>(null);
  previewLoading = signal(false);
  previewError = signal<string | null>(null);
  structurePreview = signal<FeeStructurePreview | null>(null);
  generateForm = { periodType: 'monthly', periodNumber: 1, year: new Date().getFullYear(), remarks: '', generateAllPeriods: true };
  periodOptions = signal<{value: number, label: string}[]>([]);
  currentYear = new Date().getFullYear();

  ngOnInit(): void {
    this.loadInitialData();
  }

  /** After classes / years load, honour [openNew] */
  private maybeOpenNew(): void {
    if (this.openNew && !this.wizardOpen() && this.academicYearsList.length) { this.openNew = false; this.openWizard(); }
  }

  private loadInitialData(): void {
    // Load academic years
    this.loadingAcademicYears.set(true);
    this.academicYearsError.set(null);
    this.api.get<any>('/academic-years').subscribe({
      next: (res) => {
        let data = res?.data?.items || res?.data?.data || res?.data || [];
        if (!Array.isArray(data)) {
          data = [];
        }
        this.academicYearsList = [...data];
        if (!this.filterAcademicYear) {
          this.filterAcademicYear = (data.find((y: any) => y.isCurrent) || data[0])?._id || '';
          this.refilter();
        }
        this.loadingAcademicYears.set(false);
        this.cdr.detectChanges();
        this.maybeOpenNew();
      },
      error: (err) => {
        this.academicYearsError.set(err?.error?.message || err?.message || 'Failed to load academic years');
        this.toast.error('Failed to load academic years');
        this.loadingAcademicYears.set(false);
      },
    });
    
    // Load classes
    this.loadingClasses.set(true);
    this.classesError.set(null);
    this.api.get<any>('/classes', { limit: 100 }).subscribe({
      next: (res) => {
        let data = res?.data?.items || res?.data?.data || res?.data || [];
        if (!Array.isArray(data)) {
          data = [];
        }
        this.classesList = [...data];
        this.loadingClasses.set(false);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.classesError.set(err?.error?.message || err?.message || 'Failed to load classes');
        this.toast.error('Failed to load classes');
        this.loadingClasses.set(false);
      },
    });
    
    this.load();
  }

  reloadDropdownData(): void {
    this.loadInitialData();
  }

  load(): void {
    this.loading.set(true);
    // Plans are one per class and year, so load them all and filter here;
    // "copy to new year" and the plan form need every year's plans.
    this.api.get<any>('/fees/structures', {}).subscribe({
      next: (res) => {
        let data = res?.data?.items || res?.data?.data || res?.data || [];
        if (!Array.isArray(data)) {
          data = [];
        }
        this.allStructures.set(data);
        this.maybeOpenPlan();
        this.structures.set(this.applyFilters(data));
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  getEmptyForm(): any {
    return {
      name: '',
      academicYear: '',
      class: '',
      section: '',
      billingCycle: 'quarterly',
      splitOption: 'no_split',
      dueDay: 10,
      lateFeePenalty: 0,
      components: [{
        name: 'Tuition Fee',
        amount: 0,
        isOptional: false,
        pricingType: FeeComponentPricingType.FIXED,
        appliesTo: FeeComponentApplicability.ALL_STUDENTS,
      }],
      description: '',
    };
  }

  /** Paused plans stop adding new fees; fees already added are not touched. */
  togglePause(structure: FeeStructure): void {
    const next = !structure.isActive;
    this.api.patch(`/fees/structures/${structure._id}`, { isActive: next }).subscribe({
      next: (res: any) => {
        this.structures.update(list => list.map(s => s._id === structure._id ? { ...s, isActive: next } : s));
        this.allStructures.update(list => list.map(s => s._id === structure._id ? { ...s, isActive: next } : s));
        this.activity.done(next ? 'Plan resumed' : 'Plan paused', next ? 'Students will be charged automatically' : 'No new fees will be added', res?.data ?? res);
      },
      error: (err) => this.toast.error(err?.error?.message || 'Could not update the plan'),
    });
  }

  /** Opens the simple 3-step wizard. Pass a plan to copy its fees to other classes. */
  openWizard(prefill: FeeStructure | null = null, onlyMissing = false): void {
    this.wizardPrefill.set(prefill);
    this.wizardPreselect.set(onlyMissing ? this.classesWithoutPlan().map(c => c._id) : []);
    this.wizardOpen.set(true);
  }

  currentYearId(): string {
    return (this.academicYearsList.find((y: any) => y.isCurrent) || this.academicYearsList[0])?._id || '';
  }
  currentYearName(): string {
    return (this.academicYearsList.find((y: any) => y._id === this.currentYearId()) as any)?.name || 'this year';
  }
  classesWithoutPlan(): ClassModel[] {
    const year = this.currentYearId();
    const covered = new Set(this.allStructures()
      .filter(s => s.isActive && ((s.academicYear as any)?._id || s.academicYear) === year)
      .map(s => (s.class as any)?._id || s.class));
    return this.classesList.filter((c: ClassModel) => !covered.has(c._id));
  }
  classesWithoutPlanNames(): string {
    const names = this.classesWithoutPlan().map(c => c.name);
    return names.length > 5 ? names.slice(0, 5).join(', ') + ` +${names.length - 5} more` : names.join(', ');
  }

  /** the plan's late fee, edited with the late fee editor */
  lateRule: LateFeeRule = lateRuleFrom(null);
  sampleBill(): number { return Math.round(this.calculateTotal()) || 1000; }

  openCreateModal(): void {
    this.form = this.getEmptyForm();
    this.lateRule = lateRuleFrom(null);
    this.editingStructure.set(null);
    this.showModal.set(true);
    setTimeout(() => this.cdr.detectChanges(), 0);
  }

  editStructure(structure: FeeStructure): void {
    this.editingStructure.set(structure);
    this.lateRule = lateRuleFrom(structure);
    this.form = {
      name: structure.name,
      academicYear: typeof structure.academicYear === 'object' ? structure.academicYear._id : structure.academicYear,
      class: typeof structure.class === 'object' ? structure.class._id : structure.class,
      section: structure.section || '',
      billingCycle: structure.billingCycle,
      splitOption: structure.splitOption || 'no_split',
      dueDay: structure.dueDays?.[0] || 10,
      lateFeePenalty: structure.lateFeePenalty || 0,
      components: structure.components.map(component => ({
        ...component,
        pricingType: component.pricingType || FeeComponentPricingType.FIXED,
        appliesTo: component.appliesTo || FeeComponentApplicability.ALL_STUDENTS,
        distanceTiers: (component.distanceTiers || []).map(tier => ({ ...tier })),
      })),
      description: structure.description || '',
    };
    this.onClassChange();
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
    this.editingStructure.set(null);
  }

  onClassChange(): void {
    const cls = this.classesList.find(c => c._id === this.form.class);
    if (cls && (cls as any).sections) {
      this.sectionsList = (cls as any).sections.map((s: any) => s.name || s);
    } else {
      this.sectionsList = [];
    }
  }

  addComponent(): void {
    this.form.components.push({
      name: '',
      amount: 0,
      isOptional: false,
      pricingType: FeeComponentPricingType.FIXED,
      appliesTo: FeeComponentApplicability.ALL_STUDENTS,
    });
  }

  addBusComponent(): void {
    this.form.components.push({
      name: 'School Bus Fee',
      amount: 0,
      isOptional: false,
      pricingType: FeeComponentPricingType.DISTANCE_TIERED,
      appliesTo: FeeComponentApplicability.TRANSPORT_USERS,
      distanceTiers: [
        { maxDistanceKm: 5, amount: 0 },
        { maxDistanceKm: 10, amount: 0 },
        { maxDistanceKm: null, amount: 0 },
      ],
    });
  }

  onPricingTypeChange(component: FeeComponentDef, pricingType: FeeComponentPricingType): void {
    if (pricingType === FeeComponentPricingType.DISTANCE_TIERED) {
      component.appliesTo = FeeComponentApplicability.TRANSPORT_USERS;
      if (!component.distanceTiers?.length) {
        component.distanceTiers = [
          { maxDistanceKm: 5, amount: 0 },
          { maxDistanceKm: 10, amount: 0 },
          { maxDistanceKm: null, amount: 0 },
        ];
      }
    } else {
      component.appliesTo = FeeComponentApplicability.ALL_STUDENTS;
    }
  }

  addDistanceTier(component: FeeComponentDef): void {
    component.distanceTiers ||= [];
    const finalTier = component.distanceTiers[component.distanceTiers.length - 1];
    if (finalTier && finalTier.maxDistanceKm == null) {
      const previousTier = component.distanceTiers.length > 1
        ? component.distanceTiers[component.distanceTiers.length - 2]
        : null;
      finalTier.maxDistanceKm = (previousTier?.maxDistanceKm || 0) + 5;
    }
    component.distanceTiers.push({ maxDistanceKm: null, amount: 0 });
  }

  removeDistanceTier(component: FeeComponentDef, index: number): void {
    component.distanceTiers?.splice(index, 1);
    if (!component.distanceTiers?.length) {
      component.distanceTiers = [{ maxDistanceKm: null, amount: 0 }];
    } else if (component.distanceTiers[component.distanceTiers.length - 1].maxDistanceKm != null) {
      component.distanceTiers.push({ maxDistanceKm: null, amount: 0 });
    }
  }

  getDistanceTierLabel(tiers: FeeDistanceTier[] = [], index: number): string {
    const tier = tiers[index];
    if (!tier) return '';
    const previousMax = index > 0 ? tiers[index - 1].maxDistanceKm : null;
    if (tier.maxDistanceKm == null) {
      return previousMax == null ? 'All distances' : `Over ${previousMax} km`;
    }
    return previousMax == null
      ? `0-${tier.maxDistanceKm} km`
      : `Over ${previousMax}-${tier.maxDistanceKm} km`;
  }

  hasVariablePricing(components: FeeComponentDef[] = []): boolean {
    return components.some(component => component.pricingType === FeeComponentPricingType.DISTANCE_TIERED);
  }

  hasPersonalizedComponents(components: FeeComponentDef[] = []): boolean {
    return components.some(component =>
      component.pricingType === FeeComponentPricingType.DISTANCE_TIERED ||
      component.appliesTo === FeeComponentApplicability.TRANSPORT_USERS,
    );
  }

  getComponentStartingAmount(component: FeeComponentDef): number {
    if (component.pricingType !== FeeComponentPricingType.DISTANCE_TIERED) return component.amount || 0;
    return component.distanceTiers?.length
      ? Math.min(...component.distanceTiers.map(tier => tier.amount || 0))
      : 0;
  }

  removeComponent(index: number): void {
    if (this.form.components.length > 1) {
      this.form.components.splice(index, 1);
    }
  }

  calculateTotal(): number {
    return this.form.components.reduce(
      (sum: number, component: FeeComponentDef) => sum + this.getComponentStartingAmount(component),
      0,
    );
  }

  saveStructure(): void {
    if (!this.form.name || !this.form.academicYear || !this.form.class) {
      this.toast.error('Please fill all required fields');
      return;
    }

    const componentError = this.getComponentValidationError();
    if (componentError) {
      this.toast.error(componentError);
      return;
    }
    
    this.saving.set(true);
    const payload = {
      name: this.form.name,
      academicYear: this.form.academicYear,
      class: this.form.class,
      section: this.form.section || undefined,
      billingCycle: this.form.billingCycle,
      splitOption: this.form.billingCycle === 'yearly' ? this.form.splitOption : 'no_split',
      dueDays: [this.form.dueDay || 10],
      lateFeePenalty: Number(this.lateRule.lateFeePenalty) || 0,
      lateFeeType: this.lateRule.lateFeeType,
      lateFeeRepeat: this.lateRule.lateFeeRepeat,
      lateFeeMax: Number(this.lateRule.lateFeeMax) || 0,
      gracePeriodDays: Number(this.lateRule.gracePeriodDays) || 0,
      components: this.form.components.map((component: FeeComponentDef) => {
        const pricingType = component.pricingType || FeeComponentPricingType.FIXED;
        return {
          ...component,
          amount: pricingType === FeeComponentPricingType.DISTANCE_TIERED ? 0 : Number(component.amount || 0),
          pricingType,
          appliesTo: pricingType === FeeComponentPricingType.DISTANCE_TIERED
            ? FeeComponentApplicability.TRANSPORT_USERS
            : component.appliesTo || FeeComponentApplicability.ALL_STUDENTS,
          distanceTiers: pricingType === FeeComponentPricingType.DISTANCE_TIERED
            ? (component.distanceTiers || []).map(tier => ({
                maxDistanceKm: tier.maxDistanceKm == null ? null : Number(tier.maxDistanceKm),
                amount: Number(tier.amount || 0),
              }))
            : [],
        };
      }),
      description: this.form.description,
    };
    
    const structure = this.editingStructure();
    const request = structure
      ? this.api.patch(`/fees/structures/${structure._id}`, {
          name: payload.name,
          billingCycle: payload.billingCycle,
          splitOption: payload.splitOption,
          dueDays: payload.dueDays,
          lateFeePenalty: payload.lateFeePenalty,
          lateFeeType: payload.lateFeeType,
          lateFeeRepeat: payload.lateFeeRepeat,
          lateFeeMax: payload.lateFeeMax,
          gracePeriodDays: payload.gracePeriodDays,
          components: payload.components,
          description: payload.description,
        })
      : this.api.post('/fees/structures', payload);
    
    request.subscribe({
      next: (res: any) => {
        const d = res?.data ?? res ?? {};
        const changed = (Number(d.billsUpdated) || 0) + (Number(d.billsRemoved) || 0);
        this.activity.done(this.editingStructure() ? 'Fee plan updated' : 'Fee plan created',
          changed ? `${changed} unpaid bill(s) updated to match` : undefined, d);
        this.closeModal();
        this.saving.set(false);
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.error?.message || 'Failed to save structure');
      },
    });
  }

  private getComponentValidationError(): string | null {
    for (const component of this.form.components as FeeComponentDef[]) {
      if (!component.name?.trim()) return 'Give every fee component a name.';

      if (component.pricingType !== FeeComponentPricingType.DISTANCE_TIERED) {
        if (!Number.isFinite(Number(component.amount)) || Number(component.amount) < 0) {
          return `Enter a valid amount for ${component.name}.`;
        }
        continue;
      }

      const tiers = component.distanceTiers || [];
      if (tiers.length === 0 || tiers[tiers.length - 1].maxDistanceKm != null) {
        return `Add an open-ended last distance band for ${component.name}.`;
      }
      let previousMax = 0;
      for (let index = 0; index < tiers.length; index++) {
        const tier = tiers[index];
        if (!Number.isFinite(Number(tier.amount)) || Number(tier.amount) < 0) {
          return `Enter a valid amount for every ${component.name} distance band.`;
        }
        if (tier.maxDistanceKm != null) {
          if (!Number.isFinite(Number(tier.maxDistanceKm)) || Number(tier.maxDistanceKm) <= previousMax) {
            return `Distance limits for ${component.name} must increase in order.`;
          }
          previousMax = Number(tier.maxDistanceKm);
        }
      }
    }
    return null;
  }

  openGenerateModal(structure: FeeStructure): void {
    this.selectedStructure.set(structure);
    this.generateForm = { 
      periodType: structure.billingCycle === 'yearly' ? 'yearly' : structure.billingCycle, 
      periodNumber: 1, 
      year: this.currentYear, 
      remarks: '',
      generateAllPeriods: true,
    };
    this.updatePeriodOptions();
    this.structurePreview.set(null);
    this.previewError.set(null);
    this.showGenerateModal.set(true);
    if (this.hasPersonalizedComponents(structure.components || [])) {
      this.previewLoading.set(true);
      this.api.get<FeeStructurePreview>(`/fees/structures/${structure._id}/preview`).subscribe({
        next: (res) => {
          const preview = (res as any)?.data?.data || (res as any)?.data || res;
          this.structurePreview.set(preview as FeeStructurePreview);
          this.previewLoading.set(false);
        },
        error: (err) => {
          this.previewError.set(err?.error?.message || 'Could not load the student preview.');
          this.previewLoading.set(false);
        },
      });
    }
  }

  closeGenerateModal(): void {
    this.showGenerateModal.set(false);
    this.selectedStructure.set(null);
    this.structurePreview.set(null);
    this.previewError.set(null);
  }

  updatePeriodOptions(): void {
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    
    switch (this.generateForm.periodType) {
      case 'monthly':
        this.periodOptions.set(months.map((m, i) => ({ value: i + 1, label: m })));
        break;
      case 'quarterly':
        this.periodOptions.set([
          { value: 1, label: 'Q1 (Jan-Mar)' },
          { value: 2, label: 'Q2 (Apr-Jun)' },
          { value: 3, label: 'Q3 (Jul-Sep)' },
          { value: 4, label: 'Q4 (Oct-Dec)' },
        ]);
        break;
      case 'half_yearly':
        this.periodOptions.set([
          { value: 1, label: 'H1 (Jan-Jun)' },
          { value: 2, label: 'H2 (Jul-Dec)' },
        ]);
        break;
      case 'yearly':
        this.periodOptions.set([{ value: 1, label: 'Full Year' }]);
        break;
    }
    this.generateForm.periodNumber = 1;
  }

  generateFees(): void {
    const structure = this.selectedStructure();
    if (!structure) return;
    
    this.generating.set(true);
    const payload: any = {
      feeStructureId: structure._id,
      periodType: this.generateForm.periodType,
      year: this.generateForm.year,
      remarks: this.generateForm.remarks,
      generateAllPeriods: this.generateForm.generateAllPeriods,
    };
    if (!this.generateForm.generateAllPeriods) {
      payload.periodNumber = this.generateForm.periodNumber;
    }

    this.api.post('/fees/generate-from-structure', payload).subscribe({
      next: (res: any) => {
        this.generating.set(false);
        const data = res.data || res;
        const created = data.totalSuccess ?? data.success ?? 0;
        const failed = data.failed || 0;
        const skipped = data.skipped || 0;
        if (failed || skipped) {
          this.toast.warning(`Generated ${created} fees. ${failed} need attention; ${skipped} had no applicable components.`);
        } else {
          this.toast.success(`Generated ${created} fees successfully.`);
        }
        this.closeGenerateModal();
      },
      error: (err) => {
        this.generating.set(false);
        this.toast.error(err?.error?.message || 'Failed to generate fees');
      },
    });
  }

  getGenerateAllDescription(): string {
    if (!this.generateForm.generateAllPeriods) {
      const selectedPeriod = this.periodOptions().find(
        (period) => period.value === Number(this.generateForm.periodNumber),
      );
      return `Will generate fees for ${selectedPeriod?.label || 'the selected period'} ${this.generateForm.year}`;
    }

    switch (this.generateForm.periodType) {
      case 'monthly': return `Will generate 12 monthly fee records (Jan-Dec ${this.generateForm.year})`;
      case 'quarterly': return `Will generate 4 quarterly fee records (Q1-Q4 ${this.generateForm.year})`;
      case 'half_yearly': return `Will generate 2 half-yearly fee records (H1, H2 ${this.generateForm.year})`;
      case 'yearly': return `Will generate 1 yearly fee record for ${this.generateForm.year}`;
      default: return '';
    }
  }

  getPeriodsCount(): number {
    switch (this.generateForm.periodType) {
      case 'monthly': return 12;
      case 'quarterly': return 4;
      case 'half_yearly': return 2;
      case 'yearly': return 1;
      default: return 1;
    }
  }

  getClassName(cls: string | ClassModel): string {
    if (typeof cls === 'object') return cls.name;
    const found = this.classesList.find(c => c._id === cls);
    return found?.name || cls;
  }

  getAcademicYearName(ay: string | AcademicYear): string {
    if (typeof ay === 'object') return ay.name;
    const found = this.academicYearsList.find(a => a._id === ay);
    return found?.name || ay;
  }

  formatBillingCycle(cycle: string): string {
    switch (cycle) {
      case 'monthly': return 'Monthly';
      case 'quarterly': return 'Quarterly (3 months)';
      case 'half_yearly': return 'Half Yearly (6 months)';
      case 'yearly': return 'Yearly';
      default: return cycle;
    }
  }

  formatSplitOption(option?: string): string {
    switch (option) {
      case 'monthly': return '12 Monthly Payments';
      case 'quarterly': return '4 Quarterly Payments';
      case 'half_yearly': return '2 Half-Yearly Payments';
      default: return 'Full Payment';
    }
  }
}
