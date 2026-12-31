import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap, of } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { UserRole } from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { IconComponent } from '../../shared/components/icon.component';
import { SchoolCurrencyPipe } from '../../shared/pipes/school-currency.pipe';
import { FeeInsightsComponent } from '../../shared/components/fee-insights.component';
import { FeeListComponent } from './fee-list.component';
import { FeeStructureComponent } from './fee-structure.component';
import { FeeAdjustmentsComponent } from './fee-adjustments.component';
import { StudentFeeAccountComponent } from './student-fee-account.component';
import { FeeActivityListComponent } from './fee-activity-list.component';
import { FeeInsightsDetailComponent } from './fee-insights-detail.component';
import { FeeActivityService } from '../../core/services/fee-activity.service';

type Tab = 'overview' | 'collect' | 'bills' | 'plans' | 'discounts' | 'insights' | 'history';

const TABS: { key: Tab; label: string; icon: string; hint: string }[] = [
  { key: 'overview', label: 'Overview', icon: 'home', hint: 'How collection is going' },
  { key: 'collect', label: 'Collect payment', icon: 'wallet', hint: 'Find a student and take a payment' },
  { key: 'bills', label: 'All bills', icon: 'list', hint: 'Every bill, with filters' },
  { key: 'plans', label: 'Fee plans', icon: 'layers', hint: 'What each class pays' },
  { key: 'discounts', label: 'Discounts & extras', icon: 'tag', hint: 'Special fees for some students' },
  { key: 'insights', label: 'Insights', icon: 'trending', hint: 'Day book, class progress, who owes most, discounts by reason' },
  { key: 'history', label: 'History', icon: 'clock', hint: 'Everything done on fees, newest first. Undo a mistake in one click.' },
];

/**
 * Fees — ONE place for everything about fees.
 *   Overview → Collect payment → All bills → Fee plans → Discounts & extras
 * The tab and the selected student live in the URL (?tab=collect&student=…), so links,
 * the back button and old addresses (/fees/structures…) all land in the right spot.
 */
@Component({
  selector: 'app-fees-hub',
  standalone: true,
  imports: [CommonModule, FormsModule, HasPermissionDirective, IconComponent, SchoolCurrencyPipe, FeeInsightsComponent,
    FeeListComponent, FeeStructureComponent, FeeAdjustmentsComponent, StudentFeeAccountComponent, FeeActivityListComponent, FeeInsightsDetailComponent],
  template: `
    @if (!isStaff()) {
      <app-fee-list />
    } @else {
    <div class="hub-head">
      <div>
        <h1>Fees</h1>
        <p>{{ currentTab().hint }}</p>
      </div>
      <button *appHasPermission="'fee:update'" class="btn btn-primary" (click)="go('collect')"><app-icon name="wallet" [size]="17" /> Receive payment</button>
    </div>

    <nav class="tabs" role="tablist" aria-label="Fees sections">
      @for (t of tabs; track t.key) {
        <button role="tab" [attr.aria-selected]="tab() === t.key" [class.on]="tab() === t.key" (click)="go(t.key)">
          <app-icon [name]="t.icon" [size]="16" /><span>{{ t.label }}</span>
          @if (t.key === 'collect' && duesTotal() > 0) { <em>{{ duesTotal() }}</em> }
        </button>
      }
    </nav>

    <!-- OVERVIEW -->
    @if (tab() === 'overview') {
      @if (setupNeeded()) {
        <section class="setup">
          <div class="setup-head">
            <h2>Set up fees in 3 easy steps</h2>
            <p>After this, students are charged automatically every month.</p>
          </div>
          <ol>
            <li [class.done]="plansCount() > 0">
              <span class="n">@if (plansCount() > 0) { <app-icon name="check" [size]="14" [stroke]="3" /> } @else { 1 }</span>
              <div><strong>Create a fee plan</strong><small>Choose classes and what they pay. Takes about a minute.</small></div>
              @if (!plansCount()) { <button class="btn btn-primary btn-sm" (click)="go('plans', { new: '1' })">Create plan</button> }
            </li>
            <li [class.done]="adjCount() > 0">
              <span class="n">@if (adjCount() > 0) { <app-icon name="check" [size]="14" [stroke]="3" /> } @else { 2 }</span>
              <div><strong>Discounts for some students <em>(optional)</em></strong><small>Siblings, staff children, scholarships, hostel…</small></div>
              <button class="btn btn-secondary btn-sm" (click)="go('discounts', { new: '1' })">Add</button>
            </li>
            <li [class.done]="paidCount() > 0">
              <span class="n">@if (paidCount() > 0) { <app-icon name="check" [size]="14" [stroke]="3" /> } @else { 3 }</span>
              <div><strong>Collect your first payment</strong><small>Search a student, press Receive, print the receipt.</small></div>
              <button class="btn btn-secondary btn-sm" [disabled]="!plansCount()" (click)="go('collect')">Collect</button>
            </li>
          </ol>
        </section>
      }

      <section class="actions">
        <button class="action a1" (click)="go('collect')"><span class="ic"><app-icon name="wallet" [size]="22" /></span><strong>Receive payment</strong><small>Search a student, take cash / UPI / card</small></button>
        <button class="action a2" (click)="go('plans', { new: '1' })"><span class="ic"><app-icon name="layers" [size]="22" /></span><strong>New fee plan</strong><small>Set fees for one or many classes</small></button>
        <button class="action a3" (click)="go('discounts', { new: '1' })"><span class="ic"><app-icon name="tag" [size]="22" /></span><strong>Give a discount</strong><small>Or a waiver / extra charge</small></button>
        <button class="action a4" (click)="go('collect')"><span class="ic"><app-icon name="alert" [size]="22" /></span><strong>Who hasn't paid</strong><small>{{ duesTotal() }} student{{ duesTotal() === 1 ? '' : 's' }} · {{ duesAmount() | schoolCurrency:'symbol':'1.0-0' }}</small></button>
      </section>

      <div class="ov-grid">
      <section class="card recent">
        <div class="sec-head">
          <div><h3>Recent activity</h3><small>Made a mistake? Press Undo.</small></div>
          <button class="link-btn" (click)="go('history')">See all <app-icon name="arrow-right" [size]="14" /></button>
        </div>
        <app-fee-activity-list [limit]="6" (openStudent)="pick($event)" />
      </section>

      @if (topDues().length) {
        <section class="card dues-mini">
          <div class="sec-head"><h3>Most overdue</h3><button class="link-btn" (click)="go('collect')">See all <app-icon name="arrow-right" [size]="14" /></button></div>
          @for (d of topDues(); track d.studentId) {
            <button class="due-row" (click)="pick(d.studentId)">
              <span class="av">{{ initials(d) }}</span>
              <span class="dr-main"><strong>{{ d.firstName }} {{ d.lastName }}</strong><small>{{ d.className }}{{ d.section ? ' · ' + d.section : '' }} · {{ d.bills }} bill{{ d.bills === 1 ? '' : 's' }}</small></span>
              <span class="dr-amt"><strong>{{ d.due | schoolCurrency:'symbol':'1.0-0' }}</strong>@if (d.overdue > 0) { <em>{{ d.overdue >= d.due ? 'Late' : (d.overdue | schoolCurrency:'symbol':'1.0-0') + ' of it late' }}</em> }</span>
            </button>
          }
        </section>
      }
      </div>

      <app-fee-insights />
      <button class="more-ins" (click)="go('insights')"><app-icon name="trending" [size]="16" /> More detail: day book, class progress, discounts by reason <app-icon name="arrow-right" [size]="14" /></button>
    }

    <!-- COLLECT -->
    @if (tab() === 'collect') {
      <div class="finder">
        <app-icon name="search" [size]="20" />
        <input #q [ngModel]="query()" (ngModelChange)="onQuery($event)" (keydown.enter)="results()[0] && pick(results()[0]._id)"
          placeholder="Type a student's name or admission number…" aria-label="Find student" autocomplete="off" />
        @if (query()) { <button class="icon-btn" (click)="onQuery(''); q.focus()" aria-label="Clear"><app-icon name="x" [size]="16" /></button> }
        @if (query() && results().length) {
          <div class="results">
            @for (s of results(); track s._id) {
              <button (click)="pick(s._id)">
                <span class="av">{{ initials(s) }}</span>
                <span><strong>{{ s.firstName }} {{ s.lastName }}</strong><small>{{ s.currentClass?.name || s.className || '' }}{{ s.currentSection ? ' · ' + s.currentSection : '' }} · {{ s.admissionNumber }}</small></span>
              </button>
            }
          </div>
        } @else if (query().length > 1 && !searching()) {
          <div class="results"><div class="none">No student found for “{{ query() }}”</div></div>
        }
      </div>

      @if (studentId()) {
        <div class="acc-wrap">
          <button class="back" (click)="pick(null)"><app-icon name="chevron-left" [size]="16" /> All students</button>
          <app-student-fee-account [studentId]="studentId()!" (changed)="loadDues()" />
        </div>
      } @else {
        <section class="card dues">
          <div class="sec-head">
            <div><h3>Students who still owe</h3><small>{{ duesTotal() }} {{ duesTotal() === 1 ? 'student' : 'students' }} · {{ duesAmount() | schoolCurrency:'symbol':'1.0-0' }} to collect · {{ duesOverdue() | schoolCurrency:'symbol':'1.0-0' }} late</small></div>
            <select class="form-select" [ngModel]="duesClass()" (ngModelChange)="duesClass.set($event); duesPage.set(1); loadDues()" aria-label="Class">
              <option value="">All classes</option>
              @for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }}</option> }
            </select>
          </div>
          @for (d of dues(); track d.studentId) {
            <button class="due-row" (click)="pick(d.studentId)">
              <span class="av">{{ initials(d) }}</span>
              <span class="dr-main"><strong>{{ d.firstName }} {{ d.lastName }}</strong><small>{{ d.className }}{{ d.section ? ' · ' + d.section : '' }} · {{ d.admissionNumber }} · {{ d.overdue > 0 ? 'late since' : 'due' }} {{ d.oldestDue | date:'d MMM' }}</small></span>
              <span class="dr-amt"><strong>{{ d.due | schoolCurrency:'symbol':'1.0-0' }}</strong>@if (d.overdue > 0) { <em>{{ d.overdue >= d.due ? 'Late' : (d.overdue | schoolCurrency:'symbol':'1.0-0') + ' of it late' }}</em> }</span>
              <span class="dr-go">Collect <app-icon name="arrow-right" [size]="14" /></span>
            </button>
          } @empty {
            <div class="clear"><app-icon name="check-circle" [size]="30" /><strong>Nobody owes anything</strong><small>Search above to see any student's fees.</small></div>
          }
          @if (duesPages() > 1) {
            <div class="pager">
              <button class="btn btn-secondary btn-sm" [disabled]="duesPage() === 1" (click)="duesPage.set(duesPage() - 1); loadDues()">Prev</button>
              <span>Page {{ duesPage() }} of {{ duesPages() }}</span>
              <button class="btn btn-secondary btn-sm" [disabled]="duesPage() === duesPages()" (click)="duesPage.set(duesPage() + 1); loadDues()">Next</button>
            </div>
          }
        </section>
      }
    }

    @if (tab() === 'bills') { <app-fee-list [embedded]="true" (openStudent)="pick($event)" /> }
    @if (tab() === 'plans') { <app-fee-structure [embedded]="true" [openNew]="openNew()" [openPlan]="openPlanId()" /> }
    @if (tab() === 'insights') { <app-fee-insights-detail (openStudent)="pick($event)" /> }
    @if (tab() === 'history') {
      <section class="card history">
        <app-fee-activity-list [limit]="25" [showFilters]="true" [showPager]="true" (openStudent)="pick($event)" />
      </section>
    }
    @if (tab() === 'discounts') { <app-fee-adjustments [embedded]="true" [openNew]="openNew()" (openStudent)="pick($event)" /> }
    }
  `,
  styles: [`
    .hub-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
    .hub-head h1 { margin: 0; } .hub-head p { margin: 2px 0 0; color: var(--text-muted); }
    .tabs { display: flex; gap: 4px; padding: 5px; margin-bottom: 18px; border-radius: var(--radius-lg); background: var(--bg-surface);
      border: 1px solid var(--border-color); overflow-x: auto; scrollbar-width: none; position: sticky; top: 0; z-index: 5; }
    .tabs button { display: inline-flex; align-items: center; gap: 7px; padding: 9px 14px; border: 0; border-radius: var(--radius-md); background: none;
      color: var(--text-secondary); font-weight: 600; font-size: 13.5px; white-space: nowrap; cursor: pointer; }
    .tabs button:hover { background: var(--bg-muted); color: var(--text-primary); }
    .tabs button.on { background: var(--brand); color: var(--on-brand); box-shadow: var(--shadow-sm); }
    .tabs em { font-style: normal; font-size: 11px; font-weight: 800; padding: 1px 7px; border-radius: 999px; background: color-mix(in srgb, var(--danger-base) 15%, transparent); color: var(--danger-base); }
    .tabs button.on em { background: rgba(255,255,255,.25); color: inherit; }

    .setup { padding: 18px 20px; margin-bottom: 16px; border-radius: var(--radius-xl); border: 1px solid color-mix(in srgb, var(--brand) 25%, transparent);
      background: linear-gradient(135deg, var(--brand-softer), transparent 70%); }
    .setup h2 { margin: 0; font-size: 18px; } .setup p { margin: 2px 0 12px; color: var(--text-muted); font-size: 13.5px; }
    .setup ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .setup li { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: var(--radius-lg); background: var(--bg-surface); border: 1px solid var(--border-light); }
    .setup li > div { flex: 1; display: flex; flex-direction: column; } .setup li small { color: var(--text-muted); font-size: 12.5px; } .setup em { font-weight: 500; color: var(--text-muted); font-style: normal; }
    .setup .n { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 13px; background: var(--brand); color: var(--on-brand); flex-shrink: 0; }
    .setup li.done .n { background: var(--success-base); } .setup li.done strong { text-decoration: line-through; color: var(--text-muted); }

    .actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 16px; }
    .action { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding: 16px; text-align: left; cursor: pointer;
      border-radius: var(--radius-xl); border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary); transition: transform .12s, box-shadow .12s, border-color .12s; }
    .action:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); border-color: var(--brand); }
    .action .ic { width: 40px; height: 40px; display: grid; place-items: center; border-radius: 12px; margin-bottom: 6px; }
    .a1 .ic { background: var(--brand); color: var(--on-brand); }
    .a2 .ic { background: var(--brand-soft); color: var(--brand); }
    .a3 .ic { background: color-mix(in srgb, var(--success-base) 14%, transparent); color: var(--success-base); }
    .a4 .ic { background: color-mix(in srgb, var(--danger-base) 12%, transparent); color: var(--danger-base); }
    .action strong { font-size: 14.5px; } .action small { color: var(--text-muted); font-size: 12.5px; }

    .sec-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 16px; flex-wrap: wrap; }
    .sec-head h3 { margin: 0; font-size: 15px; } .sec-head small { color: var(--text-muted); font-size: 12.5px; }
    .sec-head select { width: auto; min-width: 160px; }
    .link-btn { border: 0; background: none; color: var(--brand); font-weight: 600; display: inline-flex; gap: 4px; align-items: center; cursor: pointer; }
    .dues-mini, .dues { padding: 0; margin-bottom: 16px; overflow: hidden; }
    .ov-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; margin-bottom: 16px; }
    .ov-grid > .card { margin-bottom: 0; }
    .ov-grid > .card:only-child { grid-column: 1 / -1; }
    .recent { padding: 0; overflow: hidden; }
    .history { padding: 14px 0 0; overflow: hidden; }
    .more-ins { margin-top: 12px; width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px; border-radius: var(--radius-lg);
      border: 1px dashed color-mix(in srgb, var(--brand) 40%, transparent); background: var(--brand-softer); color: var(--brand); font-weight: 700; cursor: pointer; }
    .more-ins:hover { background: var(--brand-soft); }
    @media (max-width: 1000px) { .ov-grid { grid-template-columns: 1fr; } }
    .due-row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 11px 16px; border: 0; border-top: 1px solid var(--border-light); background: none; text-align: left; cursor: pointer; color: inherit; }
    .due-row:hover { background: var(--bg-muted); } .due-row:hover .dr-go { opacity: 1; }
    .av { width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; font-weight: 800; font-size: 13px; flex-shrink: 0;
      background: var(--brand-soft); color: var(--brand); }
    .dr-main { flex: 1; display: flex; flex-direction: column; min-width: 0; } .dr-main small { color: var(--text-muted); font-size: 12px; }
    .dr-amt { display: flex; flex-direction: column; align-items: flex-end; font-variant-numeric: tabular-nums; }
    .dr-amt em { font-style: normal; font-size: 11.5px; font-weight: 700; color: var(--danger-base); }
    .dr-go { display: inline-flex; align-items: center; gap: 4px; font-size: 12.5px; font-weight: 700; color: var(--brand); opacity: .55; }
    .clear { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 36px; color: var(--success-base); text-align: center; }
    .clear strong { color: var(--text-primary); } .clear small { color: var(--text-muted); }
    .pager { display: flex; justify-content: center; align-items: center; gap: 12px; padding: 12px; font-size: 13px; border-top: 1px solid var(--border-light); }

    .finder { position: relative; display: flex; align-items: center; gap: 10px; padding: 4px 14px; margin-bottom: 16px; border-radius: var(--radius-xl);
      background: var(--bg-surface); border: 1.5px solid var(--border-color); box-shadow: var(--shadow-sm); color: var(--text-muted); }
    .finder:focus-within { border-color: var(--brand); box-shadow: 0 0 0 4px var(--brand-ring); }
    .finder input { flex: 1; border: 0; outline: 0; background: transparent; font-size: 16px; padding: 12px 0; color: var(--text-primary); }
    .icon-btn { width: 32px; height: 32px; display: grid; place-items: center; border: 0; background: none; color: var(--text-muted); cursor: pointer; border-radius: 8px; }
    .results { position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 20; padding: 6px; border-radius: var(--radius-lg);
      background: var(--bg-surface-solid); border: 1px solid var(--border-color); box-shadow: var(--shadow-xl); max-height: 360px; overflow: auto; }
    .results button { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; background: none; border-radius: var(--radius-md); text-align: left; cursor: pointer; color: var(--text-primary); }
    .results button:hover, .results button:first-child { background: var(--bg-muted); }
    .results span:last-child { display: flex; flex-direction: column; } .results small { color: var(--text-muted); font-size: 12px; }
    .none { padding: 12px; color: var(--text-muted); font-size: 13.5px; }
    .back { display: inline-flex; align-items: center; gap: 4px; border: 0; background: none; color: var(--text-secondary); font-weight: 600; cursor: pointer; margin-bottom: 10px; padding: 0; }
    .back:hover { color: var(--brand); }
    @media (max-width: 900px) { .actions { grid-template-columns: 1fr 1fr; } }
  `],
})
export class FeesHubComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private activity = inject(FeeActivityService);
  private undoWatch = this.activity.watchUndo(() => this.loadDues());

  readonly tabs = TABS;
  readonly tab = signal<Tab>('overview');
  readonly studentId = signal<string | null>(null);
  readonly openNew = signal(false);
  /** /fees?tab=plans&plan=<id> opens that plan for editing (e.g. from a bill in the list) */
  readonly openPlanId = signal<string | null>(null);
  readonly currentTab = computed(() => TABS.find(t => t.key === this.tab())!);
  readonly isStaff = computed(() => {
    const role = this.auth.userRole();
    return role !== UserRole.STUDENT && role !== UserRole.PARENT;
  });

  // overview data
  readonly plansCount = signal(-1);
  readonly adjCount = signal(0);
  readonly paidCount = signal(0);
  readonly setupNeeded = computed(() => this.plansCount() === 0 || (this.plansCount() > 0 && this.paidCount() === 0));

  // dues
  readonly dues = signal<any[]>([]);
  readonly duesTotal = signal(0);
  readonly duesAmount = signal(0);
  readonly duesOverdue = signal(0);
  readonly duesPage = signal(1);
  readonly duesPages = signal(1);
  readonly duesClass = signal('');
  readonly topDues = computed(() => this.dues().slice(0, 5));
  readonly classes = signal<any[]>([]);

  // search
  readonly query = signal('');
  readonly results = signal<any[]>([]);
  readonly searching = signal(false);
  private q$ = new Subject<string>();
  private subs: Subscription[] = [];

  ngOnInit(): void {
    this.subs.push(this.route.queryParamMap.subscribe(p => {
      const t = (p.get('tab') as Tab) || 'overview';
      this.tab.set(TABS.some(x => x.key === t) ? t : 'overview');
      this.studentId.set(p.get('student'));
      this.openNew.set(p.get('new') === '1');
      this.openPlanId.set(p.get('plan'));
    }));
    this.subs.push(this.q$.pipe(
      debounceTime(220), distinctUntilChanged(),
      switchMap(q => {
        if (q.trim().length < 2) { this.searching.set(false); return of(null); }
        this.searching.set(true);
        return this.api.get<any>('/students', { search: q.trim(), limit: 8 });
      }),
    ).subscribe({
      next: (r: any) => {
        this.searching.set(false);
        if (!r) { this.results.set([]); return; }
        const d = r?.data?.data ?? r?.data?.items ?? r?.data ?? [];
        this.results.set(Array.isArray(d) ? d : []);
      },
    }));
    if (!this.isStaff()) return;
    this.loadDues();
    this.api.get<any>('/classes', { limit: 100 }).subscribe({ next: (r: any) => { const d = r?.data?.data ?? r?.data ?? []; this.classes.set(Array.isArray(d) ? d : []); } });
    this.api.get<any>('/fees/structures', { limit: 1 }).subscribe({
      next: (r: any) => { const d = r?.data; this.plansCount.set(Number(d?.total ?? (Array.isArray(d?.data) ? d.data.length : Array.isArray(d) ? d.length : 0)) || 0); },
      error: () => this.plansCount.set(-1),
    });
    this.api.get<any>('/fee-adjustments', { limit: 1 }).subscribe({ next: (r: any) => this.adjCount.set(Number((r?.data ?? r)?.total) || 0) });
    this.api.get<any>('/fees', { status: 'paid', limit: 1 }).subscribe({
      next: (r: any) => { const d = r?.data; this.paidCount.set(Number(d?.total ?? d?.pagination?.total ?? (Array.isArray(d?.data) ? d.data.length : 0)) || 0); },
    });
  }

  ngOnDestroy(): void { this.subs.forEach(s => s.unsubscribe()); }

  go(tab: Tab, extra: Record<string, string> = {}): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab, ...extra }, replaceUrl: tab === this.tab() });
  }

  pick(studentId: string | null): void {
    this.query.set('');
    this.results.set([]);
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab: 'collect', ...(studentId ? { student: studentId } : {}) } });
  }

  onQuery(v: string): void { this.query.set(v); this.q$.next(v); }

  loadDues(): void {
    this.api.get<any>('/fee-collection/students', { page: this.duesPage(), limit: 20, ...(this.duesClass() ? { classId: this.duesClass() } : {}) }).subscribe({
      next: (r: any) => {
        const d = r?.data ?? r;
        this.dues.set(Array.isArray(d?.data) ? d.data : []);
        this.duesPages.set(Number(d?.totalPages) || 1);
        if (!this.duesClass()) {
          this.duesTotal.set(Number(d?.total) || 0);
          this.duesAmount.set(Number(d?.totalDue) || 0);
          this.duesOverdue.set(Number(d?.totalOverdue) || 0);
        }
      },
      error: () => this.dues.set([]),
    });
  }

  initials(s: any): string { return `${(s?.firstName || '?')[0] || ''}${(s?.lastName || '')[0] || ''}`.toUpperCase(); }
}
