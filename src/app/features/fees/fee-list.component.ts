import { ClassContextService } from '../../core/services/class-context.service';
import { FeeActivityService } from '../../core/services/fee-activity.service';
import { CurrencyService } from '../../core/services/currency.service';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';
import { Component, EventEmitter, Input, Output, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { Fee, FeeStatus, ClassModel, UserRole } from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { IconComponent } from '../../shared/components/icon.component';
import { BillChangeComponent, BillChangeMode } from './bill-change.component';
@Component({
  selector: 'app-fee-list',
  standalone: true,
  imports: [SchoolCurrencyPipe, IconComponent, BillChangeComponent, CommonModule, FormsModule, RouterLink, TranslateModule, HasPermissionDirective],
  template: `
    @if (!embedded) {
    <div class="page-header">
      <div>
        <h1>{{ isStudentView() ? 'My Fees' : ('nav.fees' | translate) }}</h1>
        <p>{{ isStudentView() ? 'View and track your fee payments' : 'Manage student fees and payments' }}</p>
      </div>
      @if (!isStudentView()) {
        <div class="header-actions">
          <a routerLink="/fees/structures" class="btn btn-secondary"><app-icon name="attendance" [size]="16" /> Fee Plans</a>
          <a routerLink="/fees/adjustments" class="btn btn-secondary"><app-icon name="tag" [size]="16" /> Discounts & waivers</a>
          <a routerLink="/fees/analytics" class="btn btn-secondary"><app-icon name="results" [size]="16" /> Analytics</a>
        </div>
      }
    </div>
    }

    <!-- Summary Cards -->
    <div class="summary-grid">
      <div class="summary-card">
        <div class="summary-icon pending"><app-icon name="clock" [size]="18" /></div>
        <div class="summary-info">
          <span class="summary-value">{{ summary().pending | schoolCurrency }}</span>
          <span class="summary-label">Pending</span>
        </div>
      </div>
      <div class="summary-card">
        <div class="summary-icon collected"><app-icon name="check" [size]="18" /></div>
        <div class="summary-info">
          <span class="summary-value">{{ summary().collected | schoolCurrency }}</span>
          <span class="summary-label">{{ isStudentView() ? 'Paid' : 'Collected' }}</span>
        </div>
      </div>
      <div class="summary-card">
        <div class="summary-icon overdue">!</div>
        <div class="summary-info">
          <span class="summary-value">{{ summary().overdue | schoolCurrency }}</span>
          <span class="summary-label">Overdue</span>
        </div>
      </div>
      <div class="summary-card">
        <div class="summary-icon total" [style.font-size.px]="currency.currencySymbol().length > 1 ? 13 : null">{{ currency.currencySymbol() }}</div>
        <div class="summary-info">
          <span class="summary-value">{{ summary().total | schoolCurrency }}</span>
          <span class="summary-label">{{ isStudentView() ? 'Total Fees' : 'Total Expected' }}</span>
        </div>
      </div>
    </div>

    <div class="card">
      @if (!isStudentView()) {
        <div class="table-toolbar">
          <select class="form-select filter-select" [(ngModel)]="filterClass" (change)="onClassChange(); load()">
            <option value="">All Classes</option>
            @for (cls of classes(); track cls._id) {
            <option [value]="cls._id">{{ cls.name }}</option>
          }
        </select>
        <select class="form-select filter-select" [(ngModel)]="filterSection" (change)="load()">
          <option value="">All Sections</option>
          @for (sec of sections(); track sec) {
            <option [value]="sec">{{ sec }}</option>
          }
        </select>
        <select class="form-select filter-select" [(ngModel)]="filterStatus" (change)="load()">
          <option value="">All Status</option>
          <option value="late">Late (past due)</option>
          <option value="pending">Pending</option>
          <option value="partial">Partial</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
          <option value="waived">Waived</option>
        </select>
        <select class="form-select filter-select plan-select" [(ngModel)]="filterPlan" (change)="currentPage.set(1); load()" aria-label="Fee plan">
          <option value="">All fee plans</option>
          @for (pl of plans(); track pl._id) { <option [value]="pl._id">{{ pl.name }}</option> }
          <option value="none">Not from a plan (single bills)</option>
        </select>
        <select class="form-select filter-select" [(ngModel)]="filterPeriodType" (change)="load()">
          <option value="">All Periods</option>
          <option value="monthly">Monthly</option>
          <option value="quarterly">Quarterly</option>
          <option value="half_yearly">Half Yearly</option>
          <option value="yearly">Yearly</option>
        </select>
        
        <div class="toolbar-spacer"></div>
        
        @if (selectedFees().length > 0) {
          <button *appHasPermission="'fee:update'" class="btn btn-primary" (click)="bulkMarkPaid()">
            <app-icon name="check" [size]="16" /> Mark {{ selectedFees().length }} as Paid
          </button>
        }
        </div>
      } @else {
        <!-- Student filter toolbar -->
        <div class="table-toolbar">
          <select class="form-select filter-select" [(ngModel)]="filterStatus" (change)="load()">
            <option value="">All Status</option>
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>
      }

      @if (loading()) {
        @for (i of [1,2,3,4]; track i) { <div class="skeleton" style="height:60px;margin-bottom:8px"></div> }
      } @else {
        <div class="bills-scroll">
        <table class="data-table bills">
          <thead>
            <tr>
              @if (!isStudentView()) {
                <th class="check-col">
                  <input type="checkbox" [checked]="allSelected()" (change)="toggleSelectAll($event)" aria-label="Select all bills on this page" />
                </th>
                <th class="col-student">Student</th>
                <th class="col-class">Class</th>
              }
              <th class="col-period">Period</th>
              <th class="col-money text-right">Total</th>
              <th class="col-money text-right">Paid</th>
              <th class="col-money text-right">Due</th>
              <th class="col-status">Status</th>
              <th class="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (fee of fees(); track fee._id) {
              <tr
                [class.selected]="isSelected(fee._id)"
                [class.selectable-row]="canSelectFee(fee)"
                (click)="toggleFeeSelectionFromRow($event, fee)">
                @if (!isStudentView()) {
                  <td class="check-col">
                    @if (canSelectFee(fee)) {
                      <input type="checkbox" [checked]="isSelected(fee._id)" (click)="$event.stopPropagation()" (change)="toggleSelect(fee._id)" />
                    }
                  </td>
                  <td data-label="Student">
                    <div class="student-info">
                      @if (embedded && !isStudentView()) {
                        <button class="student-name as-link" (click)="openStudent.emit(studentIdOf(fee))" title="Open fee account">{{ getStudentName(fee) }}</button>
                      } @else { <span class="student-name">{{ getStudentName(fee) }}</span> }
                      <span class="student-id">{{ getStudentAdmissionNo(fee) }}</span>
                    </div>
                  </td>
                  <td data-label="Class" class="col-class">{{ getClassName(fee) }}{{ getSectionName(fee) ? ' - ' + getSectionName(fee) : '' }}</td>
                }
                <td data-label="Period">
                  <span class="period">{{ fee.periodLabel || (fee.month + '/' + fee.year) }}</span>
                  <small class="meta">Due {{ $any(fee).dueDate | date: 'd MMM y' }}</small>
                  @if (!isStudentView()) {
                    @if (planOf(fee); as pl) {
                      <button type="button" class="plan-link" (click)="$event.stopPropagation(); openPlan(pl._id)" [title]="'Open the fee plan ' + pl.name">{{ pl.name }}</button>
                    } @else { <small class="meta">Single bill (no plan)</small> }
                  }
                </td>
                <td data-label="Total" class="col-money text-right">
                  {{ netOf(fee) | schoolCurrency }}
                  @if (netOf(fee) !== fee.totalAmount) {
                    <small class="parts" [title]="adjustText(fee)">
                      {{ fee.totalAmount | schoolCurrency }}
                      @for (pt of partsOf(fee); track pt.label) { <span [class.up]="pt.sign === '+'">{{ pt.sign }} {{ pt.amount | schoolCurrency }} {{ pt.label }}</span> }
                    </small>
                  }
                </td>
                <td data-label="Paid" class="col-money text-right text-success">{{ fee.paidAmount | schoolCurrency }}</td>
                <td data-label="Due" class="col-money text-right text-danger">{{ getDueAmount(fee) | schoolCurrency }}</td>
                <td data-label="Status">
                  <span class="badge" [class]="getStatusClass(fee.status)">{{ fee.status }}</span>
                  @if (daysLate(fee); as dl) { <small class="meta late">{{ dl }} {{ dl === 1 ? 'day' : 'days' }} late</small> }
                </td>
                <td data-label="Actions" class="col-actions">
                  <div class="action-btns">
                  @if (!isStudentView() && fee.status !== 'paid' && fee.status !== 'waived') {
                    <button *appHasPermission="'fee:update'" class="btn btn-primary btn-sm" (click)="pay(fee)">Pay</button>
                    <button *appHasPermission="'fee:update'" class="btn btn-secondary btn-sm" (click)="markAsPaid(fee)" title="Mark as paid"><app-icon name="check" [size]="15" /></button>
                    <button *appHasPermission="'fee:update'" class="btn btn-ghost btn-sm" (click)="openChange(fee, 'discount')" title="Discount, fine or waive this bill"><app-icon name="tag" [size]="15" /></button>
                  }
                  <button class="btn btn-ghost btn-sm" (click)="viewDetails(fee)" title="Details"><app-icon name="eye" [size]="15" /></button>
                  </div>
                </td>
              </tr>
            } @empty { <tr><td [attr.colspan]="isStudentView() ? 6 : 9" class="empty-state">No fee records found</td></tr> }
          </tbody>
        </table>
        </div>
        
        <!-- Pagination -->
        @if (totalPages() > 1) {
          <div class="pagination">
            <button class="btn btn-secondary btn-sm" [disabled]="currentPage() === 1" (click)="goToPage(currentPage() - 1)"><app-icon name="chevron-left" [size]="16" /> Prev</button>
            <span class="page-info">Page {{ currentPage() }} of {{ totalPages() }}</span>
            <button class="btn btn-secondary btn-sm" [disabled]="currentPage() === totalPages()" (click)="goToPage(currentPage() + 1)">Next →</button>
          </div>
        }
      }
    </div>

    @if (changeFee(); as cf) {
      <app-bill-change [fee]="cf" [studentName]="getStudentName(cf)" [mode]="changeMode()" (closed)="changeFee.set(null)" (done)="load()" />
    }

    <!-- Payment Modal -->
    @if (showPaymentModal()) {
      <div class="modal-backdrop" (click)="closePaymentModal()">
        <div class="modal-content card" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2>Record Payment</h2>
            <button class="close-btn" (click)="closePaymentModal()">×</button>
          </div>
          <div class="payment-summary">
            <div class="payment-row"><span>Student:</span><strong>{{ getStudentName(selectedFee()!) }}</strong></div>
            <div class="payment-row"><span>Period:</span><strong>{{ selectedFee()?.periodLabel }}</strong></div>
            <div class="payment-row"><span>To pay:</span><strong>{{ netOf(selectedFee()) | schoolCurrency }}</strong></div>
            <div class="payment-row"><span>Already Paid:</span><strong class="text-success">{{ selectedFee()?.paidAmount | schoolCurrency }}</strong></div>
            <div class="payment-row highlight"><span>Due Amount:</span><strong class="text-danger">{{ getDueAmount(selectedFee()) | schoolCurrency }}</strong></div>
          </div>
          <form (ngSubmit)="submitPayment()">
            <div class="form-group">
              <label>Amount *</label>
              <input type="number" class="form-input" [(ngModel)]="payment.amount" name="amount" required min="1" [max]="getDueAmount(selectedFee())" />
            </div>
            <div class="form-group">
              <label>Payment Method *</label>
              <select class="form-select" [(ngModel)]="payment.method" name="method" required>
                <option value="">Select</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="online">Online Transfer</option>
                <option value="cheque">Cheque</option>
                <option value="upi">UPI</option>
              </select>
            </div>
            <div class="form-group">
              <label>Transaction ID / Reference</label>
              <input type="text" class="form-input" [(ngModel)]="payment.transactionId" name="transactionId" placeholder="Optional" />
            </div>
            <div class="form-group">
              <label>Remarks</label>
              <input type="text" class="form-input" [(ngModel)]="payment.remarks" name="remarks" placeholder="Optional" />
            </div>
            <div class="form-actions">
              <button type="button" class="btn btn-secondary" (click)="closePaymentModal()">Cancel</button>
              <button *appHasPermission="'fee:update'" type="submit" class="btn btn-primary" [disabled]="paymentSaving()">
                @if (paymentSaving()) { <span class="spinner"></span> }
                Record Payment
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- Details Modal -->
    @if (showDetailsModal()) {
      <div class="modal-backdrop" (click)="closeDetailsModal()">
        <div class="modal-content card" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2>Fee Details</h2>
            <button class="close-btn" (click)="closeDetailsModal()">×</button>
          </div>
          @if (detailsFee()) {
            <div class="details-grid">
              <div class="detail-item"><span class="label">Student</span><span class="value">{{ getStudentName(detailsFee()!) }}</span></div>
              <div class="detail-item"><span class="label">Admission No</span><span class="value">{{ getStudentAdmissionNo(detailsFee()!) }}</span></div>
              <div class="detail-item"><span class="label">Class</span><span class="value">{{ getClassName(detailsFee()!) }}</span></div>
              <div class="detail-item"><span class="label">Period</span><span class="value">{{ detailsFee()!.periodLabel }}</span></div>
              <div class="detail-item"><span class="label">Due Date</span><span class="value">{{ detailsFee()!.dueDate | date:'mediumDate' }}</span></div>
              <div class="detail-item"><span class="label">Status</span><span class="badge" [class]="getStatusClass(detailsFee()!.status)">{{ detailsFee()!.status }}</span></div>
            </div>
            
            <h4>Fee Components</h4>
            <table class="data-table compact">
              <thead><tr><th>Component</th><th class="text-right">Amount</th></tr></thead>
              <tbody>
                @for (comp of detailsFee()!.feeComponents || []; track comp.name) {
                  <tr>
                    <td>
                      {{ comp.name }}
                      @if (comp.calculationDetails?.distanceKm !== undefined) {
                        <small class="calculation-note">{{ comp.calculationDetails?.distanceBand }} · {{ comp.calculationDetails?.distanceKm }} km</small>
                      }
                    </td>
                    <td class="text-right">{{ comp.amount | schoolCurrency }}</td>
                  </tr>
                }
              </tbody>
              <tfoot>
                <tr><td>Total</td><td class="text-right">{{ detailsFee()!.totalAmount | schoolCurrency }}</td></tr>
                @for (a of $any(detailsFee())!.adjustments || []; track $index) {
                  @if (a.kind !== 'extra') {
                    <tr class="adj"><td>{{ a.label }} <small>({{ a.kind === 'waiver' ? 'waiver' : 'discount' }})</small></td><td class="text-right">− {{ a.amount | schoolCurrency }}</td></tr>
                  }
                }
                @for (c of $any(detailsFee())!.changeLog || []; track $index) {
                  <tr class="adj"><td>{{ c.reason || c.type }} <small>({{ c.type === 'fine' ? 'fine' : c.type === 'waive' ? 'waived' : 'discount' }} · {{ c.at | date:'mediumDate' }})</small></td>
                    <td class="text-right">{{ c.type === 'fine' ? '+' : '−' }} {{ c.amount | schoolCurrency }}</td></tr>
                }
                <tr><td><strong>To pay</strong></td><td class="text-right"><strong>{{ netOf(detailsFee()!) | schoolCurrency }}</strong></td></tr>
              </tfoot>
            </table>
            
            @if (detailsFee()!.payments?.length) {
              <h4>Payment History</h4>
              <table class="data-table compact">
                <thead><tr><th>Date</th><th>Method</th><th class="text-right">Amount</th><th>Reference</th></tr></thead>
                <tbody>
                  @for (pay of detailsFee()!.payments; track $index) {
                    <tr>
                      <td>{{ (pay.paidAt || pay.date) | date:'mediumDate' }}</td>
                      <td>{{ pay.paymentMethod || pay.method || '-' }}</td>
                      <td class="text-right">{{ pay.amount | schoolCurrency }}</td>
                      <td>{{ pay.transactionId || '-' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .header-actions { display: flex; gap: var(--space-3); flex-wrap: wrap; }
    .was { display: block; font-size: 11.5px; color: var(--text-muted); text-decoration: line-through; }
    .parts { display: flex; flex-direction: column; align-items: flex-end; font-size: 11.5px; color: var(--text-muted); line-height: 1.35; margin-top: 2px; }
    .parts span { white-space: nowrap; }
    .parts .up { color: var(--danger-base); }
    .period { display: block; }
    .meta { display: block; font-size: 11.5px; color: var(--text-muted); margin-top: 2px; }
    .meta.late { color: var(--danger-base); font-weight: 600; white-space: nowrap; }
    .plan-link { display: block; margin-top: 2px; padding: 0; border: 0; background: none; font-size: 11.5px; font-weight: 600; color: var(--brand); cursor: pointer; text-align: left; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .plan-link:hover { text-decoration: underline; }
    .plan-select { max-width: 220px; }
    tr.adj td { font-size: 12.5px; color: var(--text-secondary); }
    tr.adj small { color: var(--text-muted); }
    
    .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--space-4); margin-bottom: var(--space-4); }
    .summary-card { display: flex; align-items: center; gap: var(--space-4); background: var(--bg-card); border-radius: var(--radius-lg); padding: var(--space-4); border: 1px solid var(--border-color); }
    .summary-icon { width: 48px; height: 48px; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; font-size: 1.25rem; font-weight: bold; }
    .summary-icon.pending { background: rgba(234,179,8,0.1); color: #eab308; }
    .summary-icon.collected { background: rgba(34,197,94,0.1); color: #22c55e; }
    .summary-icon.overdue { background: rgba(239,68,68,0.1); color: #ef4444; }
    .summary-icon.total { background: rgba(59,130,246,0.1); color: #3b82f6; }
    .summary-info { display: flex; flex-direction: column; }
    .summary-value { font-size: var(--text-lg); font-weight: 600; }
    .summary-label { font-size: var(--text-sm); color: var(--text-secondary); }
    
    .table-toolbar { display: flex; gap: var(--space-3); margin-bottom: var(--space-4); flex-wrap: wrap; align-items: center; }
    .filter-select { width: 150px; }
    .toolbar-spacer { flex: 1; }
    
    .check-col { width: 40px; text-align: center; }
    .student-info { display: flex; flex-direction: column; }
    .student-name { font-weight: 500; }
    .as-link { border: 0; background: none; padding: 0; color: var(--brand); font-weight: 600; cursor: pointer; text-align: left; }
    .as-link:hover { text-decoration: underline; }
    .student-id { font-size: var(--text-xs); color: var(--text-secondary); }
    .text-right { text-align: right; }
    .text-success { color: #22c55e; }
    .text-danger { color: #ef4444; }
    .action-btns { display: flex; align-items: center; gap: var(--space-1); flex-wrap: nowrap; }
    /* bills table: every cell lined up on the middle, money on the right, nothing squeezed */
    .bills-scroll { width: 100%; overflow-x: auto; }
    .data-table.bills { width: 100%; }
    .data-table.bills th, .data-table.bills td { vertical-align: middle; }
    .data-table.bills .check-col { width: 44px; }
    .data-table.bills .col-student { min-width: 130px; }
    .data-table.bills .col-class { min-width: 80px; white-space: nowrap; }
    .data-table.bills .col-period { min-width: 170px; }
    .data-table.bills .col-money { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .data-table.bills .col-status { min-width: 96px; }
    .data-table.bills .col-actions { width: 1%; white-space: nowrap; }
    tr.selected { background: rgba(59,130,246,0.08); }
    tr.selectable-row { cursor: pointer; touch-action: manipulation; }
    tr.selectable-row:hover { background: rgba(59,130,246,.05); }
    tr.selectable-row.selected, tr.selectable-row.selected:hover { background: rgba(59,130,246,.12); }
    .empty-state { text-align: center; padding: var(--space-8) !important; color: var(--text-tertiary); }
    
    .pagination { display: flex; justify-content: center; align-items: center; gap: var(--space-4); margin-top: var(--space-4); padding-top: var(--space-4); border-top: 1px solid var(--border-color); }
    .page-info { color: var(--text-secondary); }
    
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; overflow-y: auto; padding: var(--space-4); }
    .modal-content { width: 100%; max-width: 520px; max-height: 90vh; overflow-y: auto; }
    .modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-4); }
    .modal-header h2 { margin: 0; }
    .close-btn { background: none; border: none; font-size: 1.5rem; cursor: pointer; color: var(--text-secondary); }
    
    .payment-summary { background: var(--bg-surface); border-radius: var(--radius-md); padding: var(--space-3); margin-bottom: var(--space-4); }
    .payment-row { display: flex; justify-content: space-between; padding: var(--space-1) 0; }
    .payment-row.highlight { border-top: 1px solid var(--border-color); padding-top: var(--space-2); margin-top: var(--space-2); }
    
    .form-actions { display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-4); }
    
    .details-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-3); margin-bottom: var(--space-4); }
    .detail-item { display: flex; flex-direction: column; }
    .detail-item .label { font-size: var(--text-sm); color: var(--text-secondary); margin-bottom: 2px; }
    .detail-item .value { font-weight: 500; }
    
    h4 { margin: var(--space-4) 0 var(--space-2); }
    .data-table.compact { font-size: var(--text-sm); }
    .data-table.compact td, .data-table.compact th { padding: var(--space-2); }
    .calculation-note { display: block; color: var(--text-secondary); font-size: var(--text-xs); }
    
    .spinner { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,0.3); border-top-color: #fff; border-radius: 50%; animation: spin 0.6s linear infinite; display: inline-block; }
    @keyframes spin { to { transform: rotate(360deg); } }
  `]
})
export class FeeListComponent implements OnInit {
  /** Inside the Fees hub: no page title; student names open their fee account */
  @Input() embedded = false;
  @Output() openStudent = new EventEmitter<string>();
  /** Inside the Fees hub, paying happens in the student's fee account (one place, with receipt). */
  pay(fee: Fee): void {
    if (this.embedded && !this.isStudentView()) this.openStudent.emit(this.studentIdOf(fee));
    else this.openPaymentModal(fee);
  }
  studentIdOf(fee: any): string { return typeof fee?.student === 'string' ? fee.student : fee?.student?._id; }
  readonly currency = inject(CurrencyService);
  private api = inject(ApiService);
  private ctx = inject(ClassContextService);
  /** only remember the class once the page has applied the remembered one */
  private ctxReady = false;
  private route = inject(ActivatedRoute);
  private hubRouter = inject(Router);
  private toast = inject(ToastService);
  private activity = inject(FeeActivityService);
  private undoWatch = this.activity.watchUndo(() => this.load());
  private auth = inject(AuthService);

  loading = signal(true);
  fees = signal<Fee[]>([]);
  classes = signal<ClassModel[]>([]);
  sections = signal<string[]>([]);
  
  filterStatus = '';
  filterClass = '';
  filterSection = '';
  filterPeriodType = '';
  filterPlan = '';
  /** fee plans for the plan filter */
  readonly plans = signal<{ _id: string; name: string }[]>([]);
  
  currentPage = signal(1);
  totalPages = signal(1);
  pageSize = 20;
  
  summary = signal({ pending: 0, collected: 0, overdue: 0, total: 0 });
  
  selectedFeeIds = signal<Set<string>>(new Set());
  
  readonly changeFee = signal<Fee | null>(null);
  readonly changeMode = signal<BillChangeMode>('discount');
  openChange(fee: Fee, mode: BillChangeMode): void { this.changeMode.set(mode); this.changeFee.set(fee); }
  /** What the student actually pays (after discounts, waivers and fines) */
  netOf(fee: any): number { return Number(fee?.netAmount ?? fee?.totalAmount) || 0; }
  planOf(fee: any): { _id: string; name: string } | null { const p = fee?.feeStructure; return p && typeof p === 'object' && p._id ? p : null; }
  /** what changed the bill amount, in words: "+ ₹15.60 late fee", "− ₹50 discount" */
  partsOf(fee: any): { sign: string; amount: number; label: string }[] {
    const late = fee?.lateFee && !fee.lateFee.stopped ? Number(fee.lateFee.amount) || 0 : 0;
    const fine = Math.max(0, (Number(fee?.fine) || 0) - late);
    const disc = Number(fee?.discount) || 0;
    const out = [];
    if (late) out.push({ sign: '+', amount: late, label: 'late fee' });
    if (fine) out.push({ sign: '+', amount: fine, label: 'fine' });
    if (disc) out.push({ sign: '−', amount: disc, label: fee?.status === 'waived' ? 'waived' : 'discount' });
    return out;
  }
  /** whole days past the due date while money is still owed (0 = not late) */
  daysLate(fee: any): number {
    if (!fee?.dueDate || ['paid', 'waived'].includes(fee?.status) || this.getDueAmount(fee) <= 0) return 0;
    const d = new Date(fee.dueDate), t = new Date();
    const days = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
    return Math.max(0, days);
  }
  openPlan(id: string): void { this.hubRouter.navigate(['/fees'], { queryParams: { tab: 'plans', plan: id } }); }
  adjustText(fee: any): string {
    const parts = [...(fee?.adjustments || []).map((a: any) => a.label), ...(fee?.changeLog || []).map((c: any) => c.reason || c.type)];
    return parts.length ? 'Includes: ' + parts.join(', ') : '';
  }

  showPaymentModal = signal(false);
  selectedFee = signal<Fee | null>(null);
  paymentSaving = signal(false);
  payment: any = {};
  
  showDetailsModal = signal(false);
  detailsFee = signal<Fee | null>(null);

  // Check if user is a student to show simplified view
  isStudentView = computed(() => {
    const role = this.auth.userRole();
    return role === UserRole.STUDENT;
  });

  ngOnInit(): void {
    // a link can open the list already filtered, e.g. /fees?tab=bills&status=late from the home dashboard
    const st = this.route.snapshot.queryParamMap.get('status');
    if (st && ['late', 'pending', 'partial', 'paid', 'overdue', 'waived'].includes(st)) this.filterStatus = st;
    const pl = this.route.snapshot.queryParamMap.get('plan');
    if (pl) this.filterPlan = pl;
    if (!this.isStudentView()) {
      this.api.get<any>('/fees/structures').subscribe({
        next: (r: any) => {
          const d = r?.data?.data ?? r?.data ?? [];
          this.plans.set((Array.isArray(d) ? d : []).map((x: any) => ({ _id: x._id, name: x.name })).sort((a: any, b: any) => a.name.localeCompare(b.name)));
        },
        error: () => this.plans.set([]),
      });
    }
    // Only load classes for admin view
    if (!this.isStudentView()) {
      this.loadClasses();
    }
    this.load();
  }

  loadClasses(): void {
    this.api.get<any>('/classes', { limit: 100 }).subscribe({
      next: (res) => {
        const data = res.data?.items || res.data?.data || res.data || [];
        this.classes.set(Array.isArray(data) ? data : []);
        const c = this.ctx.initial(this.route);
        this.ctxReady = true;
        if (c && !this.filterClass && this.classes().some(x => x._id === c.classId)) {
          this.filterClass = c.classId; this.onClassChange();
          if (this.sections().includes(c.section)) this.filterSection = c.section;
          this.load();
        }
      },
    });
  }

  onClassChange(): void {
    const cls = this.classes().find(c => c._id === this.filterClass);
    if (cls && (cls as any).sections) {
      this.sections.set((cls as any).sections.map((s: any) => s.name || s));
    } else {
      this.sections.set([]);
    }
    this.filterSection = '';
  }

  load(): void {
    this.loading.set(true);
    const params: any = { page: this.currentPage(), limit: this.pageSize };
    if (this.filterStatus) params.status = this.filterStatus;
    
    // Use different endpoint for students
    if (this.isStudentView()) {
      this.api.get<any>('/fees/my-fees', params).subscribe({
        next: (res) => {
          const data = res.data?.data || res.data || [];
          this.fees.set(Array.isArray(data) ? data : []);
          this.totalPages.set(res.data?.totalPages || 1);
          this.loading.set(false);
          // Use summary from response if available
          if (res.data?.summary) {
            this.summary.set(res.data.summary);
          } else {
            this.calculateSummary(Array.isArray(data) ? data : []);
          }
          this.selectedFeeIds.set(new Set());
        },
        error: () => this.loading.set(false),
      });
    } else {
      // Admin view - use regular fees endpoint with filters
      if (this.filterClass) params.classId = this.filterClass;
      if (this.filterSection) params.section = this.filterSection;
      if (this.ctxReady) this.ctx.set(this.filterClass, this.filterSection);
      if (this.filterPeriodType) params.periodType = this.filterPeriodType;
      if (this.filterPlan) params.feeStructure = this.filterPlan;
      
      this.api.get<any>('/fees', params).subscribe({
        next: (res) => {
          const data = res.data?.items || res.data?.data || res.data || [];
          this.fees.set(Array.isArray(data) ? data : []);
          this.totalPages.set(res.data?.totalPages || 1);
          this.loading.set(false);
          // totals for everything matching the filters, not just this page
          if (res.data?.summary) this.summary.set(res.data.summary);
          else this.calculateSummary(Array.isArray(data) ? data : []);
          this.selectedFeeIds.set(new Set());
        },
        error: () => this.loading.set(false),
      });
    }
  }

  calculateSummary(fees: Fee[]): void {
    let pending = 0, collected = 0, overdue = 0, total = 0;
    fees.forEach(f => {
      total += this.netOf(f);
      collected += f.paidAmount || 0;
      if (f.status === 'overdue') overdue += this.getDueAmount(f);
      else if (f.status === 'pending' || f.status === 'partial') pending += this.getDueAmount(f);
    });
    this.summary.set({ pending, collected, overdue, total });
  }

  getDueAmount(fee: Fee | null | undefined): number {
    if (!fee) return 0;
    return fee.balanceAmount ?? fee.dueAmount ?? Math.max(
      (fee.netAmount ?? fee.totalAmount ?? 0) - (fee.paidAmount ?? 0),
      0,
    );
  }

  goToPage(page: number): void {
    this.currentPage.set(page);
    this.load();
  }

  // Selection methods
  selectedFees(): string[] {
    return Array.from(this.selectedFeeIds());
  }

  isSelected(id: string): boolean {
    return this.selectedFeeIds().has(id);
  }

  toggleSelect(id: string): void {
    const current = new Set(this.selectedFeeIds());
    if (current.has(id)) current.delete(id);
    else current.add(id);
    this.selectedFeeIds.set(current);
  }

  canSelectFee(fee: Fee): boolean {
    return this.auth.hasPermission('fee:update') &&
      !this.isStudentView() &&
      fee.status !== 'paid' &&
      fee.status !== 'waived';
  }

  toggleFeeSelectionFromRow(event: MouseEvent, fee: Fee): void {
    const target = event.target as Element | null;
    if (
      !this.canSelectFee(fee) ||
      !target ||
      target.closest('a, button, input, select, textarea, summary, details, [role="button"], .dropdown')
    ) {
      return;
    }
    this.toggleSelect(fee._id);
  }

  toggleSelectAll(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked) {
      const ids = this.fees()
        .filter(f => f.status !== 'paid' && f.status !== 'waived')
        .map(f => f._id);
      this.selectedFeeIds.set(new Set(ids));
    } else {
      this.selectedFeeIds.set(new Set());
    }
  }

  allSelected(): boolean {
    const unpaid = this.fees().filter(f => f.status !== 'paid' && f.status !== 'waived');
    return unpaid.length > 0 && unpaid.every(f => this.selectedFeeIds().has(f._id));
  }

  // Bulk Operations
  bulkMarkPaid(): void {
    const ids = this.selectedFees();
    if (ids.length === 0) return;
    
    this.api.post('/fees/bulk-mark-paid', { feeIds: ids }).subscribe({
      next: (res: any) => {
        const data = res.data || res;
        this.activity.done(`Marked ${data.success} bill${data.success === 1 ? '' : 's'} as paid`, data.failed ? `${data.failed} could not be marked` : 'Changed your mind? Press Undo.', data);
        this.selectedFeeIds.set(new Set());
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to mark fees as paid'),
    });
  }

  markAsPaid(fee: Fee): void {
    this.api.post(`/fees/${fee._id}/mark-paid`, {}).subscribe({
      next: (res: any) => {
        this.activity.done('Bill marked as paid', `${this.getStudentName(fee)} · ${fee.periodLabel || ''}`, res?.data ?? res);
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.message || 'Failed to mark fee as paid'),
    });
  }

  // Helper methods
  getStudentName(fee: Fee): string {
    if (typeof fee.student === 'object' && fee.student) {
      return `${(fee.student as any).firstName || ''} ${(fee.student as any).lastName || ''}`.trim();
    }
    // If string ID, return generic label instead of raw ID
    return 'Student';
  }

  getStudentAdmissionNo(fee: Fee): string {
    if (typeof fee.student === 'object' && fee.student) {
      return (fee.student as any).admissionNumber || '';
    }
    return '';
  }

  getClassName(fee: Fee): string {
    if ((fee as any).class) {
      const cls = (fee as any).class;
      if (typeof cls === 'object') return cls.name || '';
      // If string ID, look up from loaded classes
      const found = this.classes().find(c => c._id === cls);
      return found?.name || 'Class';
    }
    return '';
  }

  getSectionName(fee: Fee): string {
    return (fee as any).section || '';
  }

  getStatusClass(status?: string): string {
    switch (status) {
      case 'paid': return 'badge-success';
      case 'partial': return 'badge-warning';
      case 'overdue': return 'badge-danger';
      case 'waived': return 'badge-info';
      default: return 'badge-secondary';
    }
  }

  // Payment Modal
  openPaymentModal(fee: Fee): void {
    this.selectedFee.set(fee);
    this.payment = { amount: this.getDueAmount(fee), method: 'cash', transactionId: '', remarks: '' };
    this.showPaymentModal.set(true);
  }

  closePaymentModal(): void {
    this.showPaymentModal.set(false);
    this.selectedFee.set(null);
  }

  submitPayment(): void {
    const fee = this.selectedFee();
    if (!fee) return;
    const amount = Number(this.payment.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > this.getDueAmount(fee)) {
      this.toast.error('Payment amount must be greater than zero and cannot exceed the remaining balance');
      return;
    }
    if (!this.payment.method) {
      this.toast.error('Select a payment method');
      return;
    }
    this.paymentSaving.set(true);
    this.api.post(`/fees/${fee._id}/payment`, this.payment).subscribe({
      next: (res: any) => {
        this.activity.done('Payment recorded', (res?.data ?? res)?.receiptNumber ? `Receipt ${(res?.data ?? res).receiptNumber}` : undefined, res?.data ?? res);
        this.closePaymentModal();
        this.paymentSaving.set(false);
        this.load();
      },
      error: (err) => {
        this.paymentSaving.set(false);
        this.toast.error(err?.error?.message?.join?.(', ') || 'Failed to record payment');
      }
    });
  }

  // Details Modal
  viewDetails(fee: Fee): void {
    this.detailsFee.set(fee);
    this.showDetailsModal.set(true);
  }

  closeDetailsModal(): void {
    this.showDetailsModal.set(false);
    this.detailsFee.set(null);
  }
}
