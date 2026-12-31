import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { CurrencyService } from '../../core/services/currency.service';
import {
  AcademicYear, ClassModel, FeeStructure, FeeComponentDef, FeeComponentPricingType, FeeComponentApplicability,
} from '../../core/models';
import { LateFeeEditorComponent, LateFeeRule, lateRuleFrom } from './late-fee-editor.component';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';

type Step = 1 | 2 | 3 | 4;
type Cycle = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';

interface Row extends FeeComponentDef { key: number; }

const COMMON_HEADS: { name: string; icon: string; busOnly?: boolean }[] = [
  { name: 'Tuition', icon: 'book' }, { name: 'Admission', icon: 'user-plus' }, { name: 'Exam', icon: 'exam' },
  { name: 'Lab', icon: 'sparkles' }, { name: 'Library', icon: 'book' }, { name: 'Computer', icon: 'monitor' },
  { name: 'Sports', icon: 'target' }, { name: 'Activity', icon: 'star' }, { name: 'Development', icon: 'trending' },
  { name: 'Books', icon: 'book' }, { name: 'Uniform', icon: 'package' }, { name: 'Transport', icon: 'bus', busOnly: true },
];

const TEMPLATES: { key: string; label: string; hint: string; rows: { name: string; amount: number; busOnly?: boolean; optional?: boolean }[] }[] = [
  { key: 'tuition', label: 'Tuition only', hint: '1 fee head', rows: [{ name: 'Tuition', amount: 0 }] },
  { key: 'standard', label: 'Standard', hint: 'Tuition, Exam, Library', rows: [{ name: 'Tuition', amount: 0 }, { name: 'Exam', amount: 0 }, { name: 'Library', amount: 0 }] },
  { key: 'complete', label: 'Complete', hint: '6 heads + bus', rows: [
    { name: 'Tuition', amount: 0 }, { name: 'Exam', amount: 0 }, { name: 'Lab', amount: 0 }, { name: 'Library', amount: 0 },
    { name: 'Sports', amount: 0, optional: true }, { name: 'Transport', amount: 0, busOnly: true }] },
];

const CYCLES: { key: Cycle; label: string; per: string; perYear: number; hint: string; unit: string }[] = [
  { key: 'monthly', label: 'Monthly', per: 'per month', perYear: 12, hint: '12 payments a year', unit: 'month' },
  { key: 'quarterly', label: 'Quarterly', per: 'per quarter', perYear: 4, hint: '4 payments a year', unit: 'quarter' },
  { key: 'half_yearly', label: 'Half-yearly', per: 'per half-year', perYear: 2, hint: '2 payments a year', unit: 'half-year' },
  { key: 'yearly', label: 'Yearly', per: 'per year', perYear: 1, hint: '1 payment a year', unit: 'year' },
];

/** Grade of a class from its grade number or its name ("Class 7", "Grade 10", "LKG"). */
export function gradeOf(c: ClassModel): number | null {
  if (typeof c.grade === 'number' && !isNaN(c.grade)) return c.grade;
  const n = String(c.name || '');
  if (/nursery|pre[\s-]?k|play/i.test(n)) return -2;
  if (/\blkg\b|\bkg\s*1\b|junior\s*kg/i.test(n)) return -1;
  if (/\bukg\b|\bkg\s*2\b|senior\s*kg|\bkg\b/i.test(n)) return 0;
  const m = n.match(/(\d{1,2})/);
  return m ? Number(m[1]) : null;
}

const GROUPS: { key: string; label: string; test: (g: number) => boolean }[] = [
  { key: 'pre', label: 'Pre-primary', test: g => g <= 0 },
  { key: 'primary', label: 'Primary (1–5)', test: g => g >= 1 && g <= 5 },
  { key: 'middle', label: 'Middle (6–8)', test: g => g >= 6 && g <= 8 },
  { key: 'secondary', label: 'Secondary (9–10)', test: g => g >= 9 && g <= 10 },
  { key: 'senior', label: 'Senior (11–12)', test: g => g >= 11 },
];

/**
 * Three simple steps: Who pays → What they pay → When they pay.
 * Creates the plan for every chosen class in one request (/fee-setup/structures)
 * and can generate the students' fees immediately.
 */
@Component({
  selector: 'app-fee-plan-wizard',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, SchoolCurrencyPipe, LateFeeEditorComponent],
  template: `
    <div class="wz-backdrop" (click)="close()">
      <div class="wz" role="dialog" aria-label="Create fee plan" (click)="$event.stopPropagation()">
        <header class="wz-head">
          <div>
            <h2>{{ step() === 4 ? 'Fee plans ready' : 'New fee plan' }}</h2>
            <p>{{ step() === 4 ? 'Here is what happened' : 'Choose classes, enter the fees, save. Everything can be changed later.' }}</p>
          </div>
          <button class="close-btn" (click)="close()" aria-label="Close"><app-icon name="x" [size]="18" /></button>
        </header>

        <div class="wz-body">
          @if (step() < 4) {
            <h3 class="sec"><span>1</span> Which classes?</h3>
            <div class="field-row">
              <label class="lbl">Academic year</label>
              <select class="form-select" [ngModel]="academicYear" (ngModelChange)="academicYear = $event">
                @for (y of academicYears; track y._id) { <option [value]="y._id">{{ y.name }}{{ y.isCurrent ? ' (current)' : '' }}</option> }
              </select>
            </div>

            <div class="lbl-row">
              <label class="lbl">Classes</label>
              <span class="count">{{ selectedIds().size }} of {{ classes.length }} selected</span>
            </div>
            <div class="quick">
              <button class="chip" [class.active]="allSelected()" (click)="toggleAll()">
                <app-icon [name]="allSelected() ? 'check-circle' : 'grid'" [size]="14" /> {{ allSelected() ? 'All selected' : 'Select all' }}
              </button>
              @for (g of availableGroups(); track g.key) {
                <button class="chip" [class.active]="groupState(g.key) === 'all'" (click)="toggleGroup(g.key)">{{ g.label }} <em>{{ groupCount(g.key) }}</em></button>
              }
              @if (classesWithoutPlan().length && classesWithoutPlan().length < classes.length) {
                <button class="chip" (click)="selectWithoutPlan()"><app-icon name="plus" [size]="14" /> Only classes without a plan <em>{{ classesWithoutPlan().length }}</em></button>
              }
              @if (selectedIds().size) { <button class="chip ghost" (click)="clearSelection()">Clear</button> }
            </div>
            <div class="class-grid">
              @for (c of sortedClasses(); track c._id) {
                <button class="cls" [class.on]="selectedIds().has(c._id)" (click)="toggleClass(c._id)" [attr.aria-pressed]="selectedIds().has(c._id)">
                  <span class="tick"><app-icon name="check" [size]="12" [stroke]="3" /></span>
                  <strong>{{ c.name }}</strong>
                  @if (hasPlan(c._id)) { <small class="has">Has a plan</small> } @else { <small>{{ studentsHint(c) }}</small> }
                </button>
              }
            </div>
            @if (selectedWithPlan().length) {
              <div class="notice">
                <app-icon name="info" [size]="16" />
                <span>{{ selectedWithPlan().length }} selected class(es) already have a plan for this year.</span>
                <div class="seg">
                  <button [class.active]="ifExists === 'skip'" (click)="ifExists = 'skip'">Keep theirs</button>
                  <button [class.active]="ifExists === 'replace'" (click)="ifExists = 'replace'">Replace with this</button>
                </div>
              </div>
            }

            <h3 class="sec"><span>2</span> How often do parents pay?</h3>
            <div class="cycles">
              @for (c of cycles; track c.key) {
                <button class="cycle" [class.on]="cycle() === c.key" (click)="cycle.set(c.key)">
                  <strong>{{ c.label }}</strong><small>{{ c.hint }}</small>
                  @if (basicTotal() > 0) {
                    <span class="cy-amt">{{ basicTotal() | schoolCurrency:'symbol':'1.0-0' }} <em>{{ c.per }}</em></span>
                    <span class="cy-year">= {{ basicTotal() * c.perYear | schoolCurrency:'symbol':'1.0-0' }} a year</span>
                  }
                </button>
              }
            </div>
            <p class="hint"><app-icon name="info" [size]="14" /> In the next step, enter what parents pay {{ cycleMeta().per }}.</p>

            <h3 class="sec"><span>3</span> What do they pay {{ cycleMeta().per }}?</h3>
            <div class="lbl-row"><label class="lbl">Start from</label></div>
            <div class="templates">
              @for (t of templates; track t.key) {
                <button class="tpl" (click)="useTemplate(t.key)"><strong>{{ t.label }}</strong><small>{{ t.hint }}</small></button>
              }
              @if (structures.length) {
                <select class="form-select tpl-copy" (change)="copyFrom($any($event.target).value); $any($event.target).value = ''">
                  <option value="">Copy an existing plan…</option>
                  @for (s of structures; track s._id) { <option [value]="s._id">{{ s.name }}</option> }
                </select>
              }
            </div>

            <div class="lbl-row"><label class="lbl">Fee heads</label><span class="count per-note">Enter each amount {{ cycleMeta().per }}</span></div>
            <div class="rows">
              @for (r of rows(); track r.key; let i = $index) {
                <div class="frow" [class.bus]="r.appliesTo === 'transport_users' || r.pricingType === 'distance_tiered'">
                  <input class="form-input name" [(ngModel)]="r.name" placeholder="Fee name, e.g. Tuition" list="fee-heads" [attr.aria-label]="'Fee name ' + (i + 1)" />
                  @if (r.pricingType !== 'distance_tiered') {
                    <div class="money"><span>{{ symbol() }}</span>
                      <input class="form-input" type="number" min="0" step="1" [(ngModel)]="r.amount" (ngModelChange)="touch()" placeholder="0" [attr.aria-label]="'Amount for ' + r.name" />
                    </div>
                  } @else {
                    <span class="by-distance">By distance · {{ r.distanceTiers?.length }} range(s)</span>
                  }
                  <div class="frow-opts">
                    <label class="mini" title="Only students who use the school bus pay this">
                      <input type="checkbox" [checked]="r.appliesTo === 'transport_users' || r.pricingType === 'distance_tiered'" (change)="toggleBus(r, $any($event.target).checked)" /> Bus students only
                    </label>
                    <label class="mini" title="Parents can choose to skip this fee">
                      <input type="checkbox" [(ngModel)]="r.isOptional" /> Optional
                    </label>
                    <button class="icon-del" (click)="removeRow(i)" [disabled]="rows().length === 1" aria-label="Remove"><app-icon name="trash" [size]="15" /></button>
                  </div>
                  @if (r.appliesTo === 'transport_users' || r.pricingType === 'distance_tiered') {
                    <div class="dist">
                      <label class="mini"><input type="checkbox" [checked]="r.pricingType === 'distance_tiered'" (change)="toggleDistance(r, $any($event.target).checked)" /> Charge by distance from school</label>
                      @if (r.pricingType === 'distance_tiered') {
                        @for (t of r.distanceTiers; track $index; let ti = $index; let last = $last) {
                          <div class="tier">
                            <span>{{ ti === 0 ? '0' : (r.distanceTiers![ti - 1].maxDistanceKm ?? '') }} – </span>
                            @if (!last) {
                              <input class="form-input km" type="number" min="0.1" step="0.5" [(ngModel)]="t.maxDistanceKm" /> km
                            } @else { <span class="any">any distance</span> }
                            <div class="money sm"><span>{{ symbol() }}</span><input class="form-input" type="number" min="0" [(ngModel)]="t.amount" (ngModelChange)="touch()" /></div>
                            @if (r.distanceTiers!.length > 1) { <button class="icon-del" (click)="removeTier(r, ti)" aria-label="Remove range"><app-icon name="x" [size]="13" /></button> }
                          </div>
                        }
                        <button class="link" (click)="addTier(r)"><app-icon name="plus" [size]="13" /> Add distance range</button>
                      }
                    </div>
                  }
                </div>
              }
            </div>
            <datalist id="fee-heads">@for (h of heads; track h.name) { <option [value]="h.name"></option> }</datalist>
            <div class="quick add">
              @for (h of unusedHeads(); track h.name) {
                <button class="chip" (click)="addRow(h.name, h.busOnly)"><app-icon name="plus" [size]="13" /> {{ h.name }}</button>
              }
              <button class="chip" (click)="addRow('')"><app-icon name="edit" [size]="13" /> Custom fee</button>
            </div>

            @if (selectedIds().size > 1 && fixedRows().length) {
              <div class="per-class">
                <label class="switch-line">
                  <label class="switch"><input class="switch-input" type="checkbox" [(ngModel)]="perClass" (ngModelChange)="onPerClass()" /><span></span></label>
                  <span><strong>Different amounts for some classes</strong><small>Same fee heads, adjust the numbers per class</small></span>
                </label>
                @if (perClass) {
                  <div class="matrix-wrap">
                    <table class="matrix">
                      <thead><tr><th>Class</th>@for (r of fixedRows(); track r.key) { <th>{{ r.name || 'Fee' }}</th> }<th>Total</th></tr></thead>
                      <tbody>
                        @for (c of selectedClasses(); track c._id; let ci = $index) {
                          <tr>
                            <td>{{ c.name }}</td>
                            @for (r of fixedRows(); track r.key) {
                              <td><input type="number" min="0" class="form-input" [ngModel]="cell(c._id, r)" (ngModelChange)="setCell(c._id, r, $event)" /></td>
                            }
                            <td class="tot">{{ classTotal(c._id) | schoolCurrency:'symbol':'1.0-0' }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <div class="matrix-tools">
                    <button class="link" (click)="resetMatrix()"><app-icon name="rotate-ccw" [size]="13" /> Reset to the amounts above</button>
                    <span class="step-inc">Increase each higher class by
                      <span class="money sm"><span>{{ symbol() }}</span><input class="form-input" type="number" min="0" [(ngModel)]="stepIncrease" /></span>
                      <button class="btn btn-secondary btn-sm" (click)="applyStep()">Apply to first fee</button>
                    </span>
                  </div>
                }
              </div>
            }

            <h3 class="sec"><span>4</span> When is it due?</h3>
            <label class="lbl">Due on day</label>
            <div class="quick">
              @for (d of [1, 5, 10, 15]; track d) { <button class="chip" [class.active]="dueDay === d" (click)="dueDay = d">{{ d }}{{ suffix(d) }} of the {{ cycle() === 'monthly' ? 'month' : 'period' }}</button> }
              <input class="form-input day" type="number" min="1" max="28" [(ngModel)]="dueDay" aria-label="Custom due day" />
            </div>

            <div class="auto-bill">
              <app-icon name="zap" [size]="18" />
              <div>
                <strong>Students are charged automatically</strong>
                <small>{{ autoBillText() }}</small>
              </div>
            </div>

            <details class="adv">
              <summary><app-icon name="settings" [size]="14" /> More options <span class="opt">late fee, earlier months, plan name</span>@if (lateRule.lateFeePenalty > 0) { <span class="opt on">late fee on</span> }</summary>
              <div class="two">
                <div class="late-wide">
                  <app-late-fee-editor [rule]="lateRule" (ruleChange)="lateRule = $event" [sample]="lateSample()" />
                </div>
                <div>
                  <label class="lbl">Starting mid-year?</label>
                  <label class="mini past"><input type="checkbox" [(ngModel)]="billPast" /> Also charge the earlier {{ cycleMeta().unit }}s of this school year</label>
                </div>
                <div><label class="lbl">Plan name</label><input class="form-input" [(ngModel)]="nameTemplate" />
                  <small class="sub">{{ '{' }}class{{ '}' }} and {{ '{' }}year{{ '}' }} are filled in, e.g. “{{ previewName() }}”</small></div>
                <div><label class="lbl">Note</label><input class="form-input" [(ngModel)]="description" placeholder="Shown to staff only" /></div>
              </div>
            </details>
          }

          <!-- STEP 4: RESULT -->
          @if (step() === 4 && result(); as r) {
            <div class="result">
              <div class="res-kpis">
                <div class="ok"><strong>{{ r.created }}</strong><small>created</small></div>
                @if (r.updated) { <div><strong>{{ r.updated }}</strong><small>updated</small></div> }
                @if (r.skipped) { <div><strong>{{ r.skipped }}</strong><small>kept as before</small></div> }
                @if (r.feesGenerated) { <div class="ok"><strong>{{ r.feesGenerated | number }}</strong><small>student fees added</small></div> }
                @if (r.failed) { <div class="bad"><strong>{{ r.failed }}</strong><small>failed</small></div> }
              </div>
              <ul class="res-list">
                @for (x of r.results; track x.classId) {
                  <li [class]="x.action">
                    <app-icon [name]="x.action === 'failed' ? 'alert' : x.action === 'skipped' ? 'minus' : 'check-circle'" [size]="16" />
                    <strong>{{ x.className }}</strong>
                    <span>{{ actionLabel(x.action) }}@if (x.generated !== undefined) { · {{ x.generated }} student fees added }@if (x.reason) { · {{ x.reason }} }</span>
                  </li>
                }
              </ul>
            </div>
          }
        </div>

        <footer class="wz-foot">
          @if (step() < 4) {
            <div class="sum">
              <strong>{{ selectedIds().size }}</strong> {{ selectedIds().size === 1 ? 'class' : 'classes' }} · <strong>{{ basicTotal() | schoolCurrency:'symbol':'1.0-0' }}</strong> {{ cycleMeta().per }}
              @if (busTotal()) { <span class="muted">+ bus {{ busTotal() | schoolCurrency:'symbol':'1.0-0' }}</span> }
            </div>
            <div class="nav">
              @if (missingText()) { <span class="missing">{{ missingText() }}</span> }
              <button class="btn btn-primary" (click)="submit()" [disabled]="saving() || !canSave()">
                @if (saving()) { <span class="spinner-sm"></span> Saving… } @else { <app-icon name="check" [size]="16" /> {{ submitLabel() }} }
              </button>
            </div>
          } @else {
            <button class="btn btn-secondary" (click)="wantDiscount.emit(); done()"><app-icon name="tag" [size]="15" /> Discount for some students</button>
            <button class="btn btn-primary" (click)="done()">Done</button>
          }
        </footer>
      </div>
    </div>
  `,
  styles: [`
    .wz-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px;
      background: color-mix(in srgb, #041014 55%, transparent); backdrop-filter: blur(6px); animation: au-fade .15s both; }
    .wz { width: min(920px, 100%); max-height: min(92vh, 960px); display: flex; flex-direction: column; overflow: hidden;
      background: var(--bg-surface-solid); border: 1px solid var(--border-color); border-radius: var(--radius-2xl); box-shadow: var(--shadow-xl); animation: au-pop .2s both; }
    .wz-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 20px 24px 10px; }
    .wz-head h2 { margin: 0; font-size: 20px; font-weight: 800; }
    .wz-head p { margin: 2px 0 0; color: var(--text-muted); font-size: 13.5px; }
    .wz-steps { list-style: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 0; padding: 6px 24px 14px; border-bottom: 1px solid var(--border-light); }
    .wz-steps li { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-md); cursor: pointer; color: var(--text-muted); }
    .wz-steps li.on { background: var(--brand-soft); color: var(--text-primary); }
    .wz-steps li span:last-child { display: flex; flex-direction: column; line-height: 1.2; }
    .wz-steps strong { font-size: 13.5px; } .wz-steps small { font-size: 11.5px; color: var(--text-muted); }
    .dot { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0; font-weight: 700; font-size: 12px; background: var(--bg-muted); border: 1px solid var(--border-color); }
    .wz-steps li.on .dot { background: var(--brand); color: var(--on-brand); border-color: var(--brand); }
    .wz-steps li.done .dot { background: var(--success-base); color: #fff; border-color: var(--success-base); }
    .sec { display: flex; align-items: center; gap: 10px; margin: 14px 0 2px; font-size: 15px; font-weight: 800; }
    .sec:first-child { margin-top: 0; }
    .sec span { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; background: var(--brand); color: var(--on-brand); }
    .sec + * { margin-top: 0; }
    .missing { font-size: 12.5px; color: var(--warning-base); font-weight: 600; align-self: center; }
    .adv { margin-top: 12px; padding: 10px 14px; border-radius: var(--radius-lg); border: 1px solid var(--border-light); }
    .adv summary { display: flex; align-items: center; gap: 6px; }
    .adv[open] summary { margin-bottom: 8px; }
    .wz-body { flex: 1; overflow-y: auto; padding: 18px 24px 22px; display: flex; flex-direction: column; gap: 10px; }
    .lbl { display: block; font-size: 12.5px; font-weight: 700; color: var(--text-secondary); margin: 6px 0 6px; }
    .opt { font-weight: 500; color: var(--text-muted); }
    .lbl-row { display: flex; justify-content: space-between; align-items: baseline; margin-top: 6px; }
    .count.per-note { color: var(--brand); font-weight: 700; } .count { font-size: 12px; color: var(--text-muted); }
    .field-row { max-width: 320px; }
    .quick { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .quick.add { margin-top: 2px; }
    .chip em { font-style: normal; opacity: .65; margin-left: 2px; }
    .chip.ghost { border-style: dashed; }
    .class-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 8px; margin-top: 6px; }
    .cls { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 12px; border-radius: var(--radius-lg);
      border: 1.5px solid var(--border-color); background: var(--bg-input); cursor: pointer; text-align: left; color: var(--text-primary); transition: all var(--transition-fast); }
    .cls:hover { border-color: var(--brand); }
    .cls.on { border-color: var(--brand); background: var(--brand-softer); box-shadow: 0 0 0 3px var(--brand-ring); }
    .cls strong { font-size: 14px; }
    .cls small { font-size: 11px; color: var(--text-muted); }
    .cls small.has { color: color-mix(in srgb, var(--warning-base) 80%, var(--text-primary)); font-weight: 600; }
    .tick { position: absolute; top: 8px; right: 8px; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center;
      border: 1.5px solid var(--border-strong); color: transparent; }
    .cls.on .tick { background: var(--brand); border-color: var(--brand); color: var(--on-brand); }
    .notice { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border-radius: var(--radius-md); font-size: 13px;
      background: color-mix(in srgb, var(--warning-base) 10%, transparent); border: 1px solid color-mix(in srgb, var(--warning-base) 28%, transparent); }
    .notice span { flex: 1; min-width: 200px; }
    .templates { display: flex; flex-wrap: wrap; gap: 8px; }
    .tpl { display: flex; flex-direction: column; align-items: flex-start; padding: 9px 14px; border-radius: var(--radius-md); border: 1px solid var(--border-color); background: var(--bg-input); cursor: pointer; color: var(--text-primary); }
    .tpl:hover { border-color: var(--brand); }
    .tpl small { font-size: 11.5px; color: var(--text-muted); }
    .tpl-copy { width: auto; min-width: 200px; }
    .rows { display: flex; flex-direction: column; gap: 8px; }
    .frow { display: grid; grid-template-columns: minmax(160px, 1fr) 160px auto; gap: 8px; align-items: center; padding: 10px; border-radius: var(--radius-md); border: 1px solid var(--border-light); background: var(--bg-muted); }
    .frow.bus { border-color: color-mix(in srgb, var(--brand-2) 35%, transparent); }
    .money { display: flex; align-items: center; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-input); overflow: hidden; }
    .money > span { padding: 0 8px 0 10px; color: var(--text-muted); font-weight: 600; }
    .money input { border: 0 !important; box-shadow: none !important; padding-left: 2px; background: transparent; min-width: 0; }
    .money.sm { display: inline-flex; width: 120px; }
    .money.sm input { height: var(--control-h-sm); }
    .by-distance { font-size: 13px; font-weight: 600; color: var(--brand-2); }
    .frow-opts { display: flex; gap: 10px; align-items: center; justify-content: flex-end; flex-wrap: wrap; }
    .mini { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; cursor: pointer; }
    .icon-del { width: 30px; height: 30px; border-radius: var(--radius-sm); border: 1px solid transparent; background: none; color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
    .icon-del:hover:not(:disabled) { color: var(--danger-base); background: color-mix(in srgb, var(--danger-base) 10%, transparent); }
    .icon-del:disabled { opacity: .3; cursor: default; }
    .dist { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 6px; padding-top: 4px; }
    .tier { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-secondary); flex-wrap: wrap; }
    .km { width: 80px; height: var(--control-h-sm); }
    .any { color: var(--text-muted); width: 104px; }
    .link { border: 0; background: none; color: var(--brand); font-weight: 600; font-size: 12.5px; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; padding: 2px 0; width: fit-content; }
    .per-class { margin-top: 8px; padding: 12px; border-radius: var(--radius-lg); border: 1px dashed var(--border-strong); }
    .switch-line { display: flex; gap: 12px; align-items: center; cursor: pointer; }
    .switch-line > span { display: flex; flex-direction: column; }
    .switch-line small { color: var(--text-muted); font-size: 12px; }
    .matrix-wrap { overflow: auto; max-height: 320px; margin-top: 12px; border: 1px solid var(--border-color); border-radius: var(--radius-md); }
    .matrix { width: 100%; border-collapse: collapse; font-size: 13px; }
    .matrix th { position: sticky; top: 0; background: var(--bg-muted); text-align: left; padding: 8px; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--text-muted); }
    .matrix td { padding: 4px 8px; border-top: 1px solid var(--border-light); white-space: nowrap; }
    .matrix input { height: 32px; width: 110px; }
    .matrix .tot { font-weight: 700; font-variant-numeric: tabular-nums; }
    .matrix-tools { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 8px; }
    .step-inc { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--text-secondary); flex-wrap: wrap; }
    .cycles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .cycle { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 12px; border-radius: var(--radius-lg); border: 1.5px solid var(--border-color); background: var(--bg-input); cursor: pointer; text-align: left; color: var(--text-primary); }
    .cycle.on { border-color: var(--brand); background: var(--brand-softer); box-shadow: 0 0 0 3px var(--brand-ring); }
    .cycle small { font-size: 11.5px; color: var(--text-muted); }
    .cy-amt { margin-top: 8px; font-size: 16px; font-weight: 800; font-family: var(--font-heading); }
    .cy-amt em { font-style: normal; font-size: 11px; font-weight: 500; color: var(--text-muted); }
    .cy-year { font-size: 11.5px; color: var(--text-muted); }
    .hint { display: flex; gap: 6px; align-items: center; font-size: 12.5px; color: var(--text-muted); margin: 4px 0 0; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .two .late-wide { grid-column: 1 / -1; padding-bottom: 6px; border-bottom: 1px solid var(--border-color); }
    summary .opt.on { color: var(--brand); font-weight: 600; }
    .day { width: 70px; height: 30px; }
    .day.inline { display: inline-block; width: 56px; height: 28px; margin: 0 4px; }
    .sub { display: block; margin-top: 6px; font-size: 12px; color: var(--text-muted); }
    .auto-bill { display: flex; gap: 12px; align-items: flex-start; margin-top: 10px; padding: 14px; border-radius: var(--radius-lg);
      background: var(--brand-softer); border: 1px solid color-mix(in srgb, var(--brand) 25%, transparent); }
    .auto-bill > app-icon { color: var(--brand); margin-top: 2px; }
    .auto-bill > div { display: flex; flex-direction: column; gap: 3px; }
    .auto-bill strong { font-size: 14px; } .auto-bill small { color: var(--text-secondary); font-size: 12.5px; }
    .auto-bill .past { margin-top: 6px; white-space: normal; }
    .gen { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .gen-opt { display: flex; gap: 10px; align-items: flex-start; padding: 12px; border-radius: var(--radius-lg); border: 1.5px solid var(--border-color); background: var(--bg-input); cursor: pointer; text-align: left; color: var(--text-secondary); }
    .gen-opt span { display: flex; flex-direction: column; } .gen-opt strong { color: var(--text-primary); font-size: 13.5px; } .gen-opt small { font-size: 11.5px; color: var(--text-muted); }
    .gen-opt.on { border-color: var(--brand); background: var(--brand-softer); color: var(--brand); box-shadow: 0 0 0 3px var(--brand-ring); }
    .adv summary { cursor: pointer; font-size: 13px; font-weight: 600; color: var(--text-secondary); margin-top: 8px; }
    .wz-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 24px; border-top: 1px solid var(--border-light); background: color-mix(in srgb, var(--bg-muted) 60%, transparent); }
    .sum { font-size: 13.5px; color: var(--text-secondary); }
    .sum strong { color: var(--text-primary); }
    .muted { color: var(--text-muted); margin-left: 6px; }
    .nav { display: flex; gap: 8px; }
    .result { display: flex; flex-direction: column; gap: 14px; }
    .res-kpis { display: flex; flex-wrap: wrap; gap: 10px; }
    .res-kpis div { padding: 12px 16px; border-radius: var(--radius-lg); background: var(--bg-muted); border: 1px solid var(--border-light); min-width: 110px; }
    .res-kpis strong { display: block; font-size: 24px; font-family: var(--font-heading); }
    .res-kpis small { color: var(--text-muted); font-size: 12px; }
    .res-kpis .ok strong { color: var(--success-base); } .res-kpis .bad strong { color: var(--danger-base); }
    .res-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; max-height: 320px; overflow: auto; }
    .res-list li { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-sm); font-size: 13.5px; background: var(--bg-muted); }
    .res-list li span { color: var(--text-muted); }
    .res-list li.created app-icon, .res-list li.updated app-icon { color: var(--success-base); }
    .res-list li.failed app-icon { color: var(--danger-base); }
    @media (max-width: 760px) {
      .wz-steps small { display: none; }
      .frow { grid-template-columns: 1fr 120px; }
      .frow-opts { grid-column: 1 / -1; justify-content: flex-start; }
      .cycles, .gen { grid-template-columns: 1fr 1fr; }
      .two { grid-template-columns: 1fr; }
      .wz-foot { flex-direction: column; align-items: stretch; }
      .nav { justify-content: flex-end; }
    }
  `],
})
export class FeePlanWizardComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private currency = inject(CurrencyService);

  @Input() classes: ClassModel[] = [];
  @Input() academicYears: AcademicYear[] = [];
  @Input() structures: FeeStructure[] = [];
  /** Optional: start from an existing plan ("Copy to other classes") */
  @Input() prefill: FeeStructure | null = null;
  /** Optional: classes to pre-select (e.g. classes without a plan) */
  @Input() preselect: string[] = [];
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<void>();
  /** "Some students pay differently" → open Discounts & extras */
  @Output() wantDiscount = new EventEmitter<void>();

  readonly stepsMeta = [
    { n: 1 as Step, title: 'Classes', sub: 'Who pays' },
    { n: 2 as Step, title: 'Fees', sub: 'What they pay' },
    { n: 3 as Step, title: 'Schedule', sub: 'When they pay' },
  ];
  readonly templates = TEMPLATES;
  readonly heads = COMMON_HEADS;
  readonly cycles = CYCLES;

  readonly step = signal<Step>(1);
  readonly selectedIds = signal<Set<string>>(new Set());
  readonly rows = signal<Row[]>([]);
  readonly cycle = signal<Cycle>('monthly');
  readonly saving = signal(false);
  readonly result = signal<any>(null);
  /** bumps to recompute totals after in-place edits */
  private tick = signal(0);
  private keySeq = 1;

  private yearSig = signal('');
  get academicYear(): string { return this.yearSig(); }
  set academicYear(v: string) { this.yearSig.set(v || ''); }
  ifExists: 'skip' | 'replace' = 'skip';
  dueDay = 10;
  /** the plan's late fee (all of it saved on the plan) */
  lateRule: LateFeeRule = lateRuleFrom(null);
  billPast = false;
  nameTemplate = '{class} fees {year}';
  description = '';
  perClass = false;
  stepIncrease = 0;
  /** classId -> rowKey -> amount */
  private matrix = signal<Record<string, Record<number, number>>>({});

  ngOnInit(): void {
    const current = this.academicYears.find(y => y.isCurrent) || this.academicYears[0];
    this.academicYear = (this.prefill?.academicYear as any)?._id || (this.prefill?.academicYear as string) || current?._id || '';
    if (this.preselect?.length) this.selectedIds.set(new Set(this.preselect));
    if (this.prefill) {
      this.loadComponents(this.prefill.components);
      this.cycle.set((this.prefill.billingCycle as Cycle) || 'monthly');
      this.dueDay = this.prefill.dueDays?.[0] || 10;
      this.lateRule = lateRuleFrom(this.prefill);
    } else {
      this.useTemplate('standard');
    }
  }

  // ───────── helpers ─────────
  symbol(): string { return this.currency.currencySymbol(); }
  touch(): void { this.tick.update(v => v + 1); }
  suffix(d: number): string { return d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th'; }
  readonly cycleMeta = computed(() => CYCLES.find(c => c.key === this.cycle())!);

  readonly sortedClasses = computed(() =>
    [...this.classes].sort((a, b) => (gradeOf(a) ?? 99) - (gradeOf(b) ?? 99) || a.name.localeCompare(b.name, undefined, { numeric: true })));
  readonly selectedClasses = computed(() => this.sortedClasses().filter(c => this.selectedIds().has(c._id)));
  readonly allSelected = computed(() => this.classes.length > 0 && this.selectedIds().size === this.classes.length);

  private planClassIds = computed(() => {
    this.yearSig();
    const set = new Set<string>();
    for (const s of this.structures) {
      const ay = (s.academicYear as any)?._id || s.academicYear;
      if (ay !== this.academicYear || !s.isActive || s.section) continue;
      set.add((s.class as any)?._id || (s.class as string));
    }
    return set;
  });
  hasPlan(id: string): boolean { return this.planClassIds().has(id); }
  readonly classesWithoutPlan = computed(() => this.classes.filter(c => !this.planClassIds().has(c._id)));
  readonly selectedWithPlan = computed(() => this.selectedClasses().filter(c => this.planClassIds().has(c._id)));
  studentsHint(c: ClassModel): string {
    const n = c.sections?.length || 0;
    return n ? `${n} section${n > 1 ? 's' : ''}` : 'Whole class';
  }

  readonly availableGroups = computed(() => GROUPS.filter(g => this.classes.some(c => { const gr = gradeOf(c); return gr !== null && g.test(gr); })));
  private groupIds(key: string): string[] {
    const g = GROUPS.find(x => x.key === key)!;
    return this.classes.filter(c => { const gr = gradeOf(c); return gr !== null && g.test(gr); }).map(c => c._id);
  }
  groupCount(key: string): number { return this.groupIds(key).length; }
  groupState(key: string): 'all' | 'some' | 'none' {
    const ids = this.groupIds(key); const sel = this.selectedIds();
    const n = ids.filter(id => sel.has(id)).length;
    return n === 0 ? 'none' : n === ids.length ? 'all' : 'some';
  }
  toggleGroup(key: string): void {
    const ids = this.groupIds(key); const s = new Set(this.selectedIds());
    const all = this.groupState(key) === 'all';
    ids.forEach(id => (all ? s.delete(id) : s.add(id)));
    this.selectedIds.set(s);
  }
  clearSelection(): void { this.selectedIds.set(new Set()); }
  toggleAll(): void { this.selectedIds.set(this.allSelected() ? new Set() : new Set(this.classes.map(c => c._id))); }
  selectWithoutPlan(): void { this.selectedIds.set(new Set(this.classesWithoutPlan().map(c => c._id))); }
  toggleClass(id: string): void { const s = new Set(this.selectedIds()); s.has(id) ? s.delete(id) : s.add(id); this.selectedIds.set(s); }

  // ───────── fee rows ─────────
  private newRow(name: string, amount = 0, busOnly = false, optional = false): Row {
    return { key: this.keySeq++, name, amount, isOptional: optional, pricingType: FeeComponentPricingType.FIXED,
      appliesTo: busOnly ? FeeComponentApplicability.TRANSPORT_USERS : FeeComponentApplicability.ALL_STUDENTS };
  }
  useTemplate(key: string): void {
    const t = TEMPLATES.find(x => x.key === key)!;
    const prev = new Map(this.rows().map(r => [r.name.toLowerCase(), r.amount]));
    this.rows.set(t.rows.map(r => this.newRow(r.name, prev.get(r.name.toLowerCase()) || r.amount, r.busOnly, r.optional)));
    this.resetMatrix(); this.touch();
  }
  copyFrom(id: string): void {
    const s = this.structures.find(x => x._id === id);
    if (!s) return;
    this.loadComponents(s.components);
    this.cycle.set((s.billingCycle as Cycle) || this.cycle());
    this.toast.info(`Copied fee heads from “${s.name}”`);
  }
  private loadComponents(components: FeeComponentDef[]): void {
    this.rows.set((components || []).map(c => ({
      ...JSON.parse(JSON.stringify(c)), key: this.keySeq++,
      amount: c.amount ?? 0,
      pricingType: c.pricingType || FeeComponentPricingType.FIXED,
      appliesTo: c.appliesTo || FeeComponentApplicability.ALL_STUDENTS,
    })));
    if (!this.rows().length) this.rows.set([this.newRow('Tuition')]);
    this.resetMatrix(); this.touch();
  }
  readonly unusedHeads = computed(() => {
    this.tick();
    const used = new Set(this.rows().map(r => r.name.trim().toLowerCase()));
    return COMMON_HEADS.filter(h => !used.has(h.name.toLowerCase()));
  });
  addRow(name: string, busOnly = false): void { this.rows.update(r => [...r, this.newRow(name, 0, busOnly)]); this.touch(); }
  removeRow(i: number): void { this.rows.update(r => r.filter((_, idx) => idx !== i)); this.touch(); }
  toggleBus(r: Row, on: boolean): void {
    r.appliesTo = on ? FeeComponentApplicability.TRANSPORT_USERS : FeeComponentApplicability.ALL_STUDENTS;
    if (!on) { r.pricingType = FeeComponentPricingType.FIXED; r.distanceTiers = undefined; }
    this.touch();
  }
  toggleDistance(r: Row, on: boolean): void {
    r.pricingType = on ? FeeComponentPricingType.DISTANCE_TIERED : FeeComponentPricingType.FIXED;
    r.appliesTo = FeeComponentApplicability.TRANSPORT_USERS;
    r.distanceTiers = on ? [{ maxDistanceKm: 3, amount: r.amount || 0 }, { maxDistanceKm: 8, amount: Math.round((r.amount || 0) * 1.4) }, { maxDistanceKm: null, amount: Math.round((r.amount || 0) * 1.8) }] : undefined;
    this.touch();
  }
  addTier(r: Row): void {
    const tiers = r.distanceTiers || [];
    const lastFixed = tiers.length > 1 ? Number(tiers[tiers.length - 2].maxDistanceKm) || 0 : 0;
    tiers.splice(tiers.length - 1, 0, { maxDistanceKm: lastFixed + 5, amount: tiers[tiers.length - 1]?.amount || 0 });
    r.distanceTiers = [...tiers]; this.touch();
  }
  removeTier(r: Row, i: number): void {
    const tiers = [...(r.distanceTiers || [])]; tiers.splice(i, 1);
    if (tiers.length) tiers[tiers.length - 1].maxDistanceKm = null;
    r.distanceTiers = tiers; this.touch();
  }

  readonly fixedRows = computed(() => { this.tick(); return this.rows().filter(r => r.pricingType !== 'distance_tiered' && r.appliesTo !== 'transport_users'); });
  /** the example bill in the late fee preview: this plan's own amount when it is known */
  lateSample(): number { return Math.round(this.basicTotal()) || 1000; }
  readonly basicTotal = computed(() => { this.tick(); return this.rows().filter(r => r.appliesTo !== 'transport_users' && r.pricingType !== 'distance_tiered' && !r.isOptional).reduce((t, r) => t + (Number(r.amount) || 0), 0); });
  readonly busTotal = computed(() => {
    this.tick();
    return this.rows().filter(r => r.appliesTo === 'transport_users' || r.pricingType === 'distance_tiered')
      .reduce((t, r) => t + (r.pricingType === 'distance_tiered' ? Math.min(...(r.distanceTiers || [{ amount: 0 }]).map(x => Number(x.amount) || 0)) : Number(r.amount) || 0), 0);
  });

  // ───────── per-class matrix ─────────
  onPerClass(): void { if (this.perClass) this.resetMatrix(); }
  resetMatrix(): void { this.matrix.set({}); this.touch(); }
  cell(classId: string, r: Row): number {
    this.tick();
    return this.matrix()[classId]?.[r.key] ?? (Number(r.amount) || 0);
  }
  setCell(classId: string, r: Row, v: any): void {
    const m = { ...this.matrix() };
    m[classId] = { ...(m[classId] || {}), [r.key]: Math.max(0, Number(v) || 0) };
    this.matrix.set(m); this.touch();
  }
  classTotal(classId: string): number {
    return this.fixedRows().filter(r => !r.isOptional).reduce((t, r) => t + this.cell(classId, r), 0);
  }
  applyStep(): void {
    const first = this.fixedRows()[0];
    if (!first) return;
    const base = Number(first.amount) || 0;
    this.selectedClasses().forEach((c, i) => this.setCell(c._id, first, base + i * (Number(this.stepIncrease) || 0)));
  }

  // ───────── validation ─────────
  canSave(): boolean { return this.check(1) && this.check(2) && this.check(3); }
  missingText(): string {
    if (!this.academicYear || !this.selectedIds().size) return 'Choose at least one class';
    if (!this.rows().length || this.rows().some(r => !r.name.trim())) return 'Give every fee a name';
    if (this.rows().some(r => r.pricingType !== 'distance_tiered' && Number(r.amount) < 0)) return 'Amounts cannot be below 0';
    if (!this.rows().some(r => (Number(r.amount) || 0) > 0 || r.pricingType === 'distance_tiered')) return 'Enter at least one amount';
    if (!(this.dueDay >= 1 && this.dueDay <= 28)) return 'Due day must be 1–28';
    return '';
  }
  canNext(): boolean { return this.check(this.step()); }
  private check(n: number): boolean {
    switch (n) {
      case 1: return !!this.academicYear && this.selectedIds().size > 0;
      case 2: return this.rows().length > 0 && this.rows().every(r => r.name.trim() &&
        (r.pricingType === 'distance_tiered' ? (r.distanceTiers || []).length > 0 : Number(r.amount) >= 0)) &&
        this.rows().some(r => (Number(r.amount) || 0) > 0 || r.pricingType === 'distance_tiered');
      default: return this.dueDay >= 1 && this.dueDay <= 28;
    }
  }
  next(): void {
    if (!this.canNext()) {
      this.toast.warning(this.step() === 1 ? 'Choose at least one class' : 'Give every fee a name and enter at least one amount');
      return;
    }
    this.step.set((this.step() + 1) as Step);
  }
  goTo(n: number): void {
    if (n < this.step() || (n === this.step() + 1 && this.canNext())) this.step.set(n as Step);
  }

  autoBillText(): string {
    const unit = this.cycleMeta().unit;
    if (this.cycle() === 'yearly') return 'Each student gets this year\'s fee as soon as you save. New students who join later get it too.';
    return `Each student gets this ${unit}'s fee as soon as you save. Every new ${unit} is added on its own, and new students who join later are included.`;
  }
  previewName(): string {
    const y = this.academicYears.find(a => a._id === this.academicYear)?.name || '';
    const c = this.selectedClasses()[0]?.name || 'Class 1';
    const t = this.nameTemplate || '{class} fees {year}';
    return t.replace(/\{class\}/gi, c).replace(/\{year\}/gi, y);
  }
  submitLabel(): string {
    const n = this.selectedIds().size;
    return n > 1 ? `Save fee plan for ${n} classes` : 'Save fee plan';
  }
  actionLabel(a: string): string {
    return ({ created: 'Plan created', updated: 'Plan replaced', skipped: 'Kept existing plan', failed: 'Failed' } as any)[a] || a;
  }

  submit(): void {
    if (!this.canSave()) return;
    const components = this.rows().map(({ key, ...c }) => ({
      name: c.name.trim(),
      amount: c.pricingType === 'distance_tiered' ? undefined : Number(c.amount) || 0,
      isOptional: !!c.isOptional,
      pricingType: c.pricingType || 'fixed',
      appliesTo: c.appliesTo || 'all_students',
      ...(c.pricingType === 'distance_tiered' ? {
        distanceTiers: (c.distanceTiers || []).map((t, i, arr) => ({ maxDistanceKm: i === arr.length - 1 ? null : Number(t.maxDistanceKm) || null, amount: Number(t.amount) || 0 })),
      } : {}),
    }));
    const ids = [...this.selectedIds()];
    const payload: any = {
      academicYear: this.academicYear,
      ...(this.allSelected() ? { allClasses: true } : { classIds: ids }),
      name: this.nameTemplate,
      billingCycle: this.cycle(),
      components,
      dueDay: Number(this.dueDay) || 10,
      lateFeePenalty: Number(this.lateRule.lateFeePenalty) || 0,
      lateFeeType: this.lateRule.lateFeeType,
      lateFeeRepeat: this.lateRule.lateFeeRepeat,
      lateFeeMax: Number(this.lateRule.lateFeeMax) || 0,
      gracePeriodDays: Number(this.lateRule.gracePeriodDays) || 0,
      description: this.description || undefined,
      ifExists: this.ifExists,
      generate: 'auto',
      billPast: this.billPast,
    };
    if (this.perClass) {
      payload.classOverrides = ids.map(classId => ({
        classId,
        amounts: Object.fromEntries(this.fixedRows().map(r => [r.name.trim(), this.cell(classId, r)])),
      }));
    }
    this.saving.set(true);
    this.api.post<any>('/fee-setup/structures', payload).subscribe({
      next: (res: any) => {
        this.saving.set(false);
        const data = res?.data ?? res;
        this.result.set(data);
        this.step.set(4);
        this.saved.emit();
      },
      error: (err) => {
        this.saving.set(false);
        const m = err?.error?.message;
        this.toast.error('Could not save the fee plan', Array.isArray(m) ? m.join(', ') : m || 'Please try again');
      },
    });
  }

  close(): void { if (!this.saving()) this.closed.emit(); }
  done(): void { this.closed.emit(); }
}

/**
 * One-click helper on the Fee Plans page:
 *  - "Copy last year"    → POST /fee-setup/copy-year
 */
@Component({
  selector: 'app-fee-quick-tools',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="wz-backdrop" (click)="closed.emit()">
      <div class="qt" role="dialog" (click)="$event.stopPropagation()">
        <header>
          <h2>Copy fee plans to a new year</h2>
          <button class="close-btn" (click)="closed.emit()" aria-label="Close"><app-icon name="x" [size]="18" /></button>
        </header>

          <p class="lead">Start a new year in one click. Every active plan is copied with your price change, and students are charged automatically when that year begins.</p>
          <div class="two">
            <div><label class="lbl">From</label><select class="form-select" [(ngModel)]="fromYear">@for (y of academicYears; track y._id) { <option [value]="y._id">{{ y.name }}</option> }</select></div>
            <div><label class="lbl">To</label><select class="form-select" [(ngModel)]="year">@for (y of academicYears; track y._id) { <option [value]="y._id">{{ y.name }}</option> }</select></div>
          </div>
          <label class="lbl">Price change</label>
          <div class="chips">
            @for (p of [0, 5, 8, 10]; track p) { <button class="chip" [class.active]="pct === p" (click)="pct = p">{{ p === 0 ? 'Same' : '+' + p + '%' }}</button> }
            <input class="form-input pct" type="number" [(ngModel)]="pct" min="-50" max="200" aria-label="Custom percent" /> %
          </div>
          <label class="lbl">Round new amounts to</label>
          <div class="chips">@for (r of [1, 10, 50, 100]; track r) { <button class="chip" [class.active]="roundTo === r" (click)="roundTo = r">{{ r === 1 ? 'Exact' : 'nearest ' + r }}</button> }</div>
          <label class="mini"><input type="checkbox" [(ngModel)]="replace" /> Replace plans that already exist in the new year</label>
          <p class="meta">{{ plansFor(fromYear) }} plan(s) will be copied · e.g. 2,000 becomes {{ example() | number:'1.0-0' }}</p>

        <footer>
          <button class="btn btn-ghost" (click)="closed.emit()">Cancel</button>
          <button class="btn btn-primary" (click)="run()" [disabled]="busy() || !year || !fromYear || fromYear === year">
            @if (busy()) { <span class="spinner-sm"></span> Working… } @else { <app-icon name="copy" [size]="16" /> Copy plans }
          </button>
        </footer>
      </div>
    </div>
  `,
  styles: [`
    .wz-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; background: color-mix(in srgb, #041014 55%, transparent); backdrop-filter: blur(6px); }
    .qt { width: min(520px, 100%); background: var(--bg-surface-solid); border: 1px solid var(--border-color); border-radius: var(--radius-2xl); box-shadow: var(--shadow-xl); padding: 20px 22px; display: flex; flex-direction: column; gap: 8px; animation: au-pop .18s both; }
    header { display: flex; justify-content: space-between; align-items: center; }
    h2 { margin: 0; font-size: 19px; font-weight: 800; }
    .lead { margin: 0 0 4px; color: var(--text-muted); font-size: 13.5px; }
    .lbl { font-size: 12.5px; font-weight: 700; color: var(--text-secondary); margin-top: 6px; }
    .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .opts button { display: flex; gap: 10px; align-items: flex-start; text-align: left; padding: 12px; border-radius: var(--radius-lg); border: 1.5px solid var(--border-color); background: var(--bg-input); color: var(--text-secondary); cursor: pointer; }
    .opts button span { display: flex; flex-direction: column; } .opts strong { color: var(--text-primary); } .opts small { font-size: 11.5px; color: var(--text-muted); }
    .opts button.on { border-color: var(--brand); background: var(--brand-softer); color: var(--brand); box-shadow: 0 0 0 3px var(--brand-ring); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .pct { width: 76px; height: 30px; }
    .mini { display: flex; gap: 6px; align-items: center; font-size: 13px; color: var(--text-secondary); margin-top: 6px; }
    .meta { font-size: 12.5px; color: var(--text-muted); margin: 6px 0 0; }
    footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
  `],
})
export class FeeQuickToolsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  @Input() academicYears: AcademicYear[] = [];
  @Input() structures: FeeStructure[] = [];
  @Output() closed = new EventEmitter<void>();
  @Output() done = new EventEmitter<void>();

  readonly busy = signal(false);
  year = '';
  fromYear = '';
  pct = 5;
  roundTo = 10;
  replace = false;

  ngOnInit(): void {
    const sorted = [...this.academicYears].sort((a, b) => String(a.startDate || a.name).localeCompare(String(b.startDate || b.name)));
    const current = this.academicYears.find(y => y.isCurrent) || sorted[sorted.length - 1];
    this.year = current?._id || '';
    {
      const idx = sorted.findIndex(y => y._id === this.year);
      const withPlans = sorted.filter(y => this.plansFor(y._id) > 0 && y._id !== this.year);
      this.fromYear = (idx > 0 ? sorted[idx - 1]._id : withPlans[withPlans.length - 1]?._id) || '';
      if (this.fromYear === this.year) this.fromYear = '';
    }
  }

  plansFor(yearId: string): number {
    return this.structures.filter(s => ((s.academicYear as any)?._id || s.academicYear) === yearId && s.isActive).length;
  }
  example(): number {
    const raw = 2000 * (1 + (Number(this.pct) || 0) / 100);
    return Math.round(raw / this.roundTo) * this.roundTo;
  }

  run(): void {
    this.busy.set(true);
    const req = this.api.post<any>('/fee-setup/copy-year', { fromAcademicYear: this.fromYear, toAcademicYear: this.year, increasePercent: Number(this.pct) || 0, roundTo: this.roundTo, ifExists: this.replace ? 'replace' : 'skip' });
    req.subscribe({
      next: (res: any) => {
        this.busy.set(false);
        const d = res?.data ?? res;
        this.toast.success(`Copied ${d.created} plan(s) to ${d.to}`, [d.updated && `${d.updated} replaced`, d.skipped && `${d.skipped} already existed`].filter(Boolean).join(' · '));
        this.done.emit();
        this.closed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        const m = err?.error?.message;
        this.toast.error('Something went wrong', Array.isArray(m) ? m.join(', ') : m || 'Please try again');
      },
    });
  }
}
