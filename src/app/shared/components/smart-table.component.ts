import {
  Component, ContentChildren, Directive, EventEmitter, Input, OnDestroy, OnInit, Output, QueryList, TemplateRef,
  computed, inject, signal, OnChanges, SimpleChanges,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, Subscription, switchMap, of, catchError, firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from './icon.component';

export type CellType = 'text' | 'person' | 'badge' | 'date' | 'number' | 'money' | 'bool';

export interface SmartColumn {
  key: string;
  label: string;
  type?: CellType;
  /** Value accessor; defaults to row[key] (dot paths supported). */
  value?: (row: any) => any;
  /** Secondary line for 'person' cells. */
  sub?: (row: any) => string;
  /** Badge tone for 'badge'/'bool' cells. */
  tone?: (row: any) => 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  sortable?: boolean;
  /** Server sort field (defaults to key). */
  sortKey?: string;
  hidden?: boolean;
  width?: string;
  align?: 'left' | 'right' | 'center';
}

export interface SmartFilter { key: string; label: string; options: { value: string; label: string }[]; }

export interface SmartAction {
  label: string;
  icon: string;
  permission?: string;
  tone?: 'danger';
  route?: (row: any) => any[] | string;
  handler?: (row: any) => void;
}

/** <ng-template appCell="name" let-row>…</ng-template> overrides a column's cell. */
@Directive({ selector: 'ng-template[appCell]', standalone: true })
export class SmartCellDirective {
  @Input('appCell') key = '';
  constructor(public tpl: TemplateRef<any>) {}
}

/**
 * Smart, server-driven table built for very large datasets.
 * Only the current page is ever loaded; search is debounced; preferences
 * (visible columns, density, page size) are remembered per table.
 */
@Component({
  selector: 'app-smart-table',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="st card">
      <!-- Toolbar -->
      <div class="st-bar">
        @if (showSearch) {
        <div class="st-search">
          <app-icon name="search" [size]="16" />
          <input #q type="search" [placeholder]="searchPlaceholder" [ngModel]="search()" (ngModelChange)="onSearch($event)" aria-label="Search" />
          @if (search()) { <button class="st-clear" (click)="onSearch(''); q.focus()" aria-label="Clear"><app-icon name="x" [size]="14" /></button> }
        </div>
        } @else { <div class="st-lead"><ng-content select="[lead]" /></div> }

        @for (f of filters; track f.key) {
          <select class="form-select st-filter" [ngModel]="filterValues()[f.key] || ''" (ngModelChange)="setFilter(f.key, $event)" [attr.aria-label]="f.label">
            <option value="">{{ f.label }}: All</option>
            @for (o of f.options; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
          </select>
        }

        <div class="st-tools">
          @if (activeFilterCount()) {
            <button class="btn btn-ghost btn-sm" (click)="clearFilters()"><app-icon name="x" [size]="14" /> Clear</button>
          }
          <div class="st-drop">
            <button class="btn btn-secondary btn-sm btn-icon" (click)="toggle('cols', $event)" title="Columns" aria-label="Choose columns"><app-icon name="columns" [size]="16" /></button>
            @if (open() === 'cols') {
              <div class="st-pop" (click)="$event.stopPropagation()">
                <div class="st-pop-t">Show columns</div>
                @for (c of columns; track c.key) {
                  <label class="st-check"><input type="checkbox" [checked]="!isHidden(c.key)" (change)="toggleCol(c.key)" /> {{ c.label }}</label>
                }
              </div>
            }
          </div>
          <button class="btn btn-secondary btn-sm btn-icon" (click)="toggleDensity()" [title]="dense() ? 'Comfortable rows' : 'Compact rows'" aria-label="Row density"><app-icon [name]="dense() ? 'rows' : 'layers'" [size]="16" /></button>
          <button class="btn btn-secondary btn-sm btn-icon" (click)="reload()" title="Refresh" aria-label="Refresh"><app-icon name="refresh" [size]="16" /></button>
          <div class="st-drop">
            <button class="btn btn-secondary btn-sm" (click)="toggle('export', $event)" [disabled]="exporting()"><app-icon name="download" [size]="16" /> {{ exporting() ? exportProgress() : 'Export' }}</button>
            @if (open() === 'export') {
              <div class="st-pop right" (click)="$event.stopPropagation()">
                <button class="st-item" (click)="exportCsv('page')"><app-icon name="file-spreadsheet" [size]="16" /> This page ({{ rows().length }})</button>
                @if (selected().size) { <button class="st-item" (click)="exportCsv('selected')"><app-icon name="check-circle" [size]="16" /> Selected ({{ selected().size }})</button> }
                <button class="st-item" (click)="exportCsv('all')"><app-icon name="layers" [size]="16" /> All results ({{ total() | number }})</button>
              </div>
            }
          </div>
        </div>
      </div>

      @if (selected().size) {
        <div class="st-bulk au-rise">
          <strong>{{ selected().size }} selected</strong>
          <button class="btn btn-ghost btn-sm" (click)="exportCsv('selected')"><app-icon name="download" [size]="15" /> Export</button>
          <ng-content select="[bulk]" />
          <button class="btn btn-ghost btn-sm" (click)="clearSelection()">Clear</button>
        </div>
      }

      <!-- Table -->
      <div class="st-wrap" [class.dense]="dense()">
        <table class="st-table">
          <thead>
            <tr>
              @if (selectable) {
                <th class="st-sel"><input type="checkbox" [checked]="allSelected()" [indeterminate]="someSelected()" (change)="toggleAll()" aria-label="Select all" /></th>
              }
              @for (c of visibleColumns(); track c.key) {
                <th [style.width]="c.width" [style.text-align]="c.align || alignFor(c)" [class.sortable]="c.sortable !== false"
                    (click)="c.sortable !== false && sortBy(c)" [attr.aria-sort]="sort().key === (c.sortKey || c.key) ? (sort().dir === 'asc' ? 'ascending' : 'descending') : null">
                  <span class="th">{{ c.label }}
                    @if (sort().key === (c.sortKey || c.key)) { <app-icon name="chevron-down" [size]="13" [class.up]="sort().dir === 'asc'" class="sort-ico" /> }
                  </span>
                </th>
              }
              @if (actions.length) { <th class="st-act-h"></th> }
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              @for (i of skeletonRows; track i) {
                <tr class="st-skel">
                  @if (selectable) { <td></td> }
                  @for (c of visibleColumns(); track c.key) { <td><span class="skeleton" [style.width.%]="40 + ((i * 17 + $index * 23) % 50)"></span></td> }
                  @if (actions.length) { <td></td> }
                </tr>
              }
            } @else if (error()) {
              <tr><td [attr.colspan]="colspan()"><div class="st-state"><app-icon name="alert" [size]="26" /><strong>Couldn't load data</strong><button class="btn btn-secondary btn-sm" (click)="reload()">Try again</button></div></td></tr>
            } @else {
              @for (row of rows(); track trackId(row)) {
                <tr [class.sel]="selected().has(trackId(row))" (click)="onRow(row, $event)" [class.clickable]="rowClick.observed">
                  @if (selectable) {
                    <td class="st-sel" (click)="$event.stopPropagation()"><input type="checkbox" [checked]="selected().has(trackId(row))" (change)="toggleRow(row)" aria-label="Select row" /></td>
                  }
                  @for (c of visibleColumns(); track c.key) {
                    <td [attr.data-label]="c.label" [style.text-align]="c.align || alignFor(c)">
                      @if (cellTpl(c.key); as tpl) {
                        <ng-container *ngTemplateOutlet="tpl; context: { $implicit: row }" />
                      } @else {
                        @switch (c.type || 'text') {
                          @case ('person') {
                            <span class="st-person"><span class="st-av">{{ initials(get(row, c)) }}</span><span><strong>{{ get(row, c) }}</strong>@if (c.sub) {<small>{{ c.sub(row) }}</small>}</span></span>
                          }
                          @case ('badge') { <span class="badge" [ngClass]="'badge-' + (c.tone ? c.tone(row) : 'info')">{{ pretty(get(row, c)) }}</span> }
                          @case ('bool') { <span class="badge" [ngClass]="get(row, c) ? 'badge-success' : 'badge-neutral'">{{ get(row, c) ? 'Yes' : 'No' }}</span> }
                          @case ('date') { {{ get(row, c) ? (get(row, c) | date: 'mediumDate') : '—' }} }
                          @case ('number') { {{ get(row, c) | number }} }
                          @case ('money') { {{ get(row, c) | number: '1.0-2' }} }
                          @default { {{ get(row, c) ?? '—' }} }
                        }
                      }
                    </td>
                  }
                  @if (actions.length) {
                    <td class="st-act" (click)="$event.stopPropagation()">
                      @for (a of allowedActions(); track a.label) {
                        <button class="btn btn-ghost btn-sm btn-icon" [class.danger]="a.tone === 'danger'" [title]="a.label" [attr.aria-label]="a.label" (click)="runAction(a, row)"><app-icon [name]="a.icon" [size]="16" /></button>
                      }
                    </td>
                  }
                </tr>
              } @empty {
                <tr><td [attr.colspan]="colspan()">
                  <div class="st-state">
                    <span class="st-empty-ico"><app-icon [name]="search() || activeFilterCount() ? 'search' : emptyIcon" [size]="26" /></span>
                    <strong>{{ search() || activeFilterCount() ? 'No matches' : emptyTitle }}</strong>
                    <small>{{ search() || activeFilterCount() ? 'Try a different search or clear filters.' : emptyText }}</small>
                    @if (search() || activeFilterCount()) { <button class="btn btn-secondary btn-sm" (click)="clearFilters(); onSearch('')">Clear search & filters</button> }
                    <ng-content select="[empty]" />
                  </div>
                </td></tr>
              }
            }
          </tbody>
        </table>
      </div>

      <!-- Footer / pagination -->
      <div class="st-foot">
        <span class="st-count">@if (total()) { {{ rangeStart() | number }}–{{ rangeEnd() | number }} of <strong>{{ total() | number }}</strong> } @else { 0 results }</span>
        <div class="st-pages">
          <select class="form-select st-size" [ngModel]="limit()" (ngModelChange)="setLimit(+$event)" aria-label="Rows per page">
            @for (n of [10, 25, 50, 100]; track n) { <option [value]="n">{{ n }} / page</option> }
          </select>
          <button class="btn btn-secondary btn-sm btn-icon" [disabled]="page() <= 1 || loading()" (click)="go(1)" aria-label="First page"><app-icon name="chevrons-left" [size]="15" /></button>
          <button class="btn btn-secondary btn-sm btn-icon" [disabled]="page() <= 1 || loading()" (click)="go(page() - 1)" aria-label="Previous page"><app-icon name="chevron-left" [size]="15" /></button>
          <span class="st-pg">Page <input type="number" [ngModel]="page()" (change)="goInput($event)" min="1" [max]="totalPages()" aria-label="Page number" /> of {{ totalPages() | number }}</span>
          <button class="btn btn-secondary btn-sm btn-icon" [disabled]="page() >= totalPages() || loading()" (click)="go(page() + 1)" aria-label="Next page"><app-icon name="chevron-right" [size]="15" /></button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .st { padding: 0; overflow: hidden; }
    .st-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 14px; border-bottom: 1px solid var(--border-light); }
    .st-lead { flex: 1 1 200px; min-width: 0; display: flex; align-items: center; }
    .st-search { position: relative; display: flex; align-items: center; gap: 8px; flex: 1 1 260px; max-width: 420px; height: var(--control-h); padding: 0 10px; border-radius: var(--radius-md); background: var(--bg-input); border: 1px solid var(--border-color); color: var(--text-muted); transition: all var(--transition-fast); }
    .st-search:focus-within { border-color: var(--brand); box-shadow: 0 0 0 4px var(--brand-ring); }
    .st-search input { flex: 1; border: 0; outline: 0; background: transparent; color: var(--text-primary); font-size: 14px; min-width: 0; }
    .st-search input::-webkit-search-cancel-button { display: none; }
    .st-clear { border: 0; background: var(--bg-muted); color: var(--text-muted); width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; }
    .st-filter { width: auto; min-width: 150px; }
    .st-tools { display: flex; gap: 6px; margin-left: auto; align-items: center; }
    .st-drop { position: relative; }
    .st-pop { position: absolute; top: calc(100% + 6px); left: 0; z-index: 20; min-width: 220px; padding: 6px; border-radius: var(--radius-lg); background: var(--bg-elevated); border: 1px solid var(--border-color); box-shadow: var(--shadow-xl); animation: au-pop .15s both; }
    :host-context(:root:not(.dark)) .st-pop { background: #fff; }
    .st-pop.right, .st-tools .st-pop { left: auto; right: 0; }
    .st-pop-t { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--text-muted); padding: 6px 8px; }
    .st-check, .st-item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px; border-radius: var(--radius-sm); font-size: 13.5px; color: var(--text-primary); background: none; border: 0; cursor: pointer; text-align: left; }
    .st-check:hover, .st-item:hover { background: var(--bg-surface-hover); }
    .st-bulk { display: flex; align-items: center; gap: 8px; padding: 8px 14px; background: var(--brand-soft); border-bottom: 1px solid color-mix(in srgb, var(--brand) 20%, transparent); font-size: 13.5px; }
    .st-wrap { overflow: auto; max-height: min(68vh, 900px); }
    .st-table { min-width: 640px; width: 100%; border-collapse: separate; border-spacing: 0; }
    .st-table th {
      position: sticky; top: 0; z-index: 1; text-align: left; padding: 10px 14px; white-space: nowrap;
      background: color-mix(in srgb, var(--bg-muted) 94%, transparent); backdrop-filter: blur(8px);
      color: var(--text-muted); font-size: .7rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase;
      border-bottom: 1px solid var(--border-color);
    }
    .st-table td { padding: 11px 14px; border-bottom: 1px solid var(--border-light); font-size: 14px; color: var(--text-primary); font-variant-numeric: tabular-nums; }
    .st-table tbody tr { transition: background var(--transition-fast); }
    .st-table tbody tr:hover { background: var(--brand-softer); }
    .st-table tbody tr:hover td:first-child { box-shadow: inset 3px 0 0 var(--brand); }
    .st-table tbody tr:last-child td { border-bottom: 0; }
    .st-table th.sortable { cursor: pointer; user-select: none; }
    .st-table th.sortable:hover { color: var(--text-primary); }
    .th { display: inline-flex; align-items: center; gap: 4px; }
    .sort-ico { color: var(--brand); transition: transform var(--transition-fast); }
    .sort-ico.up { transform: rotate(180deg); }
    .st-wrap.dense td { padding-top: 6px; padding-bottom: 6px; }
    .st-sel { width: 42px; }
    tr.sel td { background: var(--brand-softer); }
    tr.clickable { cursor: pointer; }
    .st-act-h { width: 1%; }
    .st-act { white-space: nowrap; text-align: right; }
    .st-act .btn { color: var(--text-muted); }
    .st-act .btn:hover { color: var(--brand); }
    .st-act .btn.danger:hover { color: var(--danger-base); background: color-mix(in srgb, var(--danger-base) 10%, transparent); }
    .st-skel td .skeleton { display: block; height: 12px; border-radius: 6px; }
    .st-person { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .st-person > span:last-child { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
    .st-person strong { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .st-person small { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .st-av { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0; font-size: 12px; font-weight: 700; background: var(--brand-soft); color: var(--brand-700); }
    :host-context(.dark) .st-av { color: color-mix(in srgb, var(--brand) 70%, white); }
    .st-state { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 44px 16px; color: var(--text-muted); text-align: center; }
    .st-state strong { color: var(--text-primary); font-size: 15px; }
    .st-empty-ico { width: 56px; height: 56px; border-radius: 18px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand); }
    .st-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 14px; border-top: 1px solid var(--border-light); background: color-mix(in srgb, var(--bg-muted) 40%, transparent); }
    .st-count { font-size: 13px; color: var(--text-muted); }
    .st-count strong { color: var(--text-primary); }
    .st-pages { display: flex; align-items: center; gap: 6px; }
    .st-size { width: auto; height: var(--control-h-sm); font-size: 12.5px; }
    .st-pg { font-size: 13px; color: var(--text-muted); display: inline-flex; align-items: center; gap: 6px; }
    .st-pg input { width: 56px; height: var(--control-h-sm); text-align: center; border-radius: var(--radius-sm); border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-primary); }

    @media (max-width: 720px) {
      .st-tools { margin-left: 0; }
      .st-filter { flex: 1 1 140px; }
      .st-table { min-width: 0; }
      .st-table thead { display: none; }
      .st-table, .st-table tbody, .st-table tr, .st-table td { display: block; width: 100%; }
      .st-table tr { padding: 12px 14px; border-bottom: 1px solid var(--border-light); }
      .st-table tbody tr:hover td:first-child { box-shadow: none; }
      .st-table td { border: 0 !important; padding: 4px 0 !important; text-align: left !important; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
      .st-table td:nth-child(2) { padding-bottom: 8px !important; }
      .st-table td:nth-child(2)::before { display: none; }
      .st-table td[data-label]::before { content: attr(data-label); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--text-muted); }
      .st-table td.st-sel { display: none; }
      .st-table td.st-act { justify-content: flex-end; }
      .st-pg input { width: 44px; }
    }
  `],
})
export class SmartTableComponent implements OnInit, OnDestroy, OnChanges {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private theme = inject(ThemeService);
  private toast = inject(ToastService);
  private router = inject(Router);

  @Input({ required: true }) endpoint!: string;
  @Input({ required: true }) columns: SmartColumn[] = [];
  @Input() filters: SmartFilter[] = [];
  @Input() actions: SmartAction[] = [];
  @Input() params: Record<string, any> = {};
  /** false = the page has its own search box (pass the text in params.search) */
  @Input() showSearch = true;
  @Input() storageKey = '';
  @Input() selectable = true;
  @Input() searchPlaceholder = 'Search…';
  @Input() emptyTitle = 'Nothing here yet';
  @Input() emptyText = 'Records you add will show up here.';
  @Input() emptyIcon = 'layers';
  @Input() exportName = 'export';
  @Input() idKey = '_id';
  @Output() rowClick = new EventEmitter<any>();
  @Output() loaded = new EventEmitter<{ rows: any[]; total: number }>();

  @ContentChildren(SmartCellDirective) cellTpls!: QueryList<SmartCellDirective>;

  readonly rows = signal<any[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly limit = signal(25);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly search = signal('');
  readonly filterValues = signal<Record<string, string>>({});
  readonly sort = signal<{ key: string; dir: 'asc' | 'desc' }>({ key: '', dir: 'desc' });
  readonly hiddenCols = signal<Set<string>>(new Set());
  readonly dense = signal(false);
  readonly selected = signal<Set<string>>(new Set());
  readonly open = signal<string | null>(null);
  readonly exporting = signal(false);
  readonly exportProgress = signal('');
  readonly skeletonRows = [1, 2, 3, 4, 5, 6, 7, 8];

  readonly visibleColumns = computed(() => this.columns.filter(c => !this.hiddenCols().has(c.key)));
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly rangeStart = computed(() => (this.total() ? (this.page() - 1) * this.limit() + 1 : 0));
  readonly rangeEnd = computed(() => Math.min(this.total(), this.page() * this.limit()));
  readonly activeFilterCount = computed(() => Object.values(this.filterValues()).filter(Boolean).length);
  readonly allSelected = computed(() => this.rows().length > 0 && this.rows().every(r => this.selected().has(this.trackId(r))));
  readonly someSelected = computed(() => !this.allSelected() && this.rows().some(r => this.selected().has(this.trackId(r))));
  readonly colspan = computed(() => this.visibleColumns().length + (this.selectable ? 1 : 0) + (this.actions.length ? 1 : 0));
  readonly allowedActions = computed(() => this.actions.filter(a => !a.permission || this.auth.hasPermission(a.permission)));

  private load$ = new Subject<number>();
  private sub?: Subscription;
  private docClick = () => this.open.set(null);

  ngOnInit(): void {
    this.restorePrefs();
    this.sub = this.load$.pipe(
      switchMap(() => {
        this.loading.set(true);
        this.error.set(false);
        return this.api.get<any>(this.endpoint, this.query()).pipe(catchError(() => { this.error.set(true); return of(null); }));
      }),
    ).subscribe(res => {
      this.loading.set(false);
      if (!res) return;
      const d: any = res.data;
      const rows = Array.isArray(d) ? d : (d?.data || d?.items || []);
      this.rows.set(rows);
      this.total.set(Number(d?.total ?? rows.length) || 0);
      this.loaded.emit({ rows, total: this.total() });
    });
    document.addEventListener('click', this.docClick);
    this.reload();
  }

  /** Outside filters changed (e.g. a class picked above the table): back to page 1 and reload. */
  ngOnChanges(ch: SimpleChanges): void {
    const p = ch['params'];
    if (p && !p.firstChange && JSON.stringify(p.previousValue) !== JSON.stringify(p.currentValue)) { this.page.set(1); this.reload(); }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    document.removeEventListener('click', this.docClick);
  }

  /** Public: reload current page (e.g. after create/delete). */
  reload(): void { this.load$.next(Date.now()); }

  private query(page = this.page(), limit = this.limit()): Record<string, any> {
    const q: Record<string, any> = { ...this.params, page, limit };
    if (this.search().trim()) q['search'] = this.search().trim();
    for (const [k, v] of Object.entries(this.filterValues())) if (v) q[k] = v;
    if (this.sort().key) { q['sortBy'] = this.sort().key; q['sortOrder'] = this.sort().dir; }
    return q;
  }

  private searchTimer: any;
  onSearch(v: string): void {
    this.search.set(v);
    this.page.set(1);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.reload(), v ? 300 : 0);
  }
  clearSelection(): void { this.selected.set(new Set()); }
  setFilter(key: string, value: string): void { this.filterValues.update(f => ({ ...f, [key]: value })); this.page.set(1); this.reload(); }
  clearFilters(): void { this.filterValues.set({}); this.page.set(1); this.reload(); }
  sortBy(c: SmartColumn): void {
    const key = c.sortKey || c.key;
    const cur = this.sort();
    this.sort.set({ key, dir: cur.key === key && cur.dir === 'asc' ? 'desc' : 'asc' });
    this.page.set(1);
    this.reload();
  }
  go(p: number): void { const n = Math.min(Math.max(1, p), this.totalPages()); if (n !== this.page()) { this.page.set(n); this.reload(); } }
  goInput(e: Event): void { this.go(Number((e.target as HTMLInputElement).value) || 1); }
  setLimit(n: number): void { this.limit.set(n); this.page.set(1); this.savePrefs(); this.reload(); }

  toggle(name: string, e: Event): void { e.stopPropagation(); this.open.set(this.open() === name ? null : name); }
  isHidden(key: string): boolean { return this.hiddenCols().has(key); }
  toggleCol(key: string): void {
    const s = new Set(this.hiddenCols());
    s.has(key) ? s.delete(key) : (this.visibleColumns().length > 1 && s.add(key));
    this.hiddenCols.set(s);
    this.savePrefs();
  }
  toggleDensity(): void { this.dense.update(v => !v); this.savePrefs(); }

  trackId = (row: any): string => String(row?.[this.idKey] ?? row?.id ?? JSON.stringify(row));
  toggleRow(row: any): void {
    const s = new Set(this.selected()); const id = this.trackId(row);
    s.has(id) ? s.delete(id) : s.add(id);
    this.selected.set(s);
  }
  toggleAll(): void {
    const s = new Set(this.selected());
    if (this.allSelected()) this.rows().forEach(r => s.delete(this.trackId(r)));
    else this.rows().forEach(r => s.add(this.trackId(r)));
    this.selected.set(s);
  }
  selectedRows(): any[] { return this.rows().filter(r => this.selected().has(this.trackId(r))); }

  onRow(row: any, e: Event): void {
    if ((e.target as HTMLElement).closest('a,button,input,select')) return;
    this.rowClick.emit(row);
  }
  runAction(a: SmartAction, row: any): void {
    if (a.handler) a.handler(row);
    else if (a.route) { const r = a.route(row); Array.isArray(r) ? this.router.navigate(r) : this.router.navigateByUrl(r); }
  }

  cellTpl(key: string): TemplateRef<any> | null { return this.cellTpls?.find(t => t.key === key)?.tpl ?? null; }
  get(row: any, c: SmartColumn): any {
    if (c.value) return c.value(row);
    return c.key.split('.').reduce((o, k) => (o == null ? o : o[k]), row);
  }
  alignFor(c: SmartColumn): string { return c.type === 'number' || c.type === 'money' ? 'right' : 'left'; }
  pretty(v: any): string { return v == null ? '—' : String(v).replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase()); }
  initials(v: any): string { return String(v || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase(); }

  // ───── CSV export (streams pages so "All" works for very large tables) ─────
  async exportCsv(scope: 'page' | 'selected' | 'all'): Promise<void> {
    this.open.set(null);
    let data: any[] = scope === 'selected' ? this.selectedRows() : this.rows();
    if (scope === 'all') {
      const MAX = 50000, CHUNK = 500;
      const total = Math.min(this.total(), MAX);
      this.exporting.set(true);
      data = [];
      try {
        for (let p = 1; data.length < total; p++) {
          this.exportProgress.set(`${Math.round((data.length / Math.max(total, 1)) * 100)}%`);
          const res: any = await firstValueFrom(this.api.get<any>(this.endpoint, this.query(p, CHUNK)));
          const d = res?.data;
          const chunk = Array.isArray(d) ? d : (d?.data || d?.items || []);
          if (!chunk.length) break;
          data.push(...chunk);
        }
        if (this.total() > MAX) this.toast.warning('Export limited', `First ${MAX.toLocaleString()} rows exported. Narrow with filters for the rest.`);
      } catch {
        this.toast.error('Export failed', 'Please try again');
        this.exporting.set(false);
        return;
      }
      this.exporting.set(false);
    }
    const cols = this.visibleColumns();
    const esc = (v: any) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [cols.map(c => esc(c.label)).join(','), ...data.map(r => cols.map(c => esc(this.get(r, c))).join(','))];
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${this.exportName}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.toast.success('Export ready', `${data.length.toLocaleString()} rows`);
  }

  // ───── preferences ─────
  private prefKey(): string { return this.storageKey ? `table:${this.storageKey}` : ''; }
  private restorePrefs(): void {
    this.limit.set(this.theme.effective().defaultPageSize || 25);
    this.hiddenCols.set(new Set(this.columns.filter(c => c.hidden).map(c => c.key)));
    this.dense.set(this.theme.effective().density === 'compact');
    const k = this.prefKey();
    if (!k) return;
    try {
      const p = JSON.parse(localStorage.getItem(k) || 'null');
      if (p?.limit) this.limit.set(p.limit);
      if (Array.isArray(p?.hidden)) this.hiddenCols.set(new Set(p.hidden));
      if (typeof p?.dense === 'boolean') this.dense.set(p.dense);
    } catch { /* ignore */ }
  }
  private savePrefs(): void {
    const k = this.prefKey();
    if (k) localStorage.setItem(k, JSON.stringify({ limit: this.limit(), hidden: [...this.hiddenCols()], dense: this.dense() }));
  }
}
