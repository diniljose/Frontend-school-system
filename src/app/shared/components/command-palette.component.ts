import { Component, inject, signal, computed, ElementRef, ViewChild, effect, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap, of, catchError } from 'rxjs';
import { CommandPaletteService, CommandItem } from '../../core/services/command-palette.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from './icon.component';

interface SearchHit { type: string; id: string; title: string; subtitle: string; route: string; }
interface Row { kind: 'cmd' | 'hit'; cmd?: CommandItem; hit?: SearchHit; category: string; }

const TYPE_ICON: Record<string, string> = { student: 'students', teacher: 'teacher', parent: 'parents', class: 'classes', school: 'school' };

@Component({
  selector: 'app-command-palette',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    @if (service.isOpen()) {
      <div class="cp-overlay" (click)="service.close()">
        <div class="cp" role="dialog" aria-label="Search and commands" (click)="$event.stopPropagation()">
          <div class="cp-head">
            <app-icon name="search" [size]="20" />
            <input #input type="text" placeholder="Search students, teachers, pages or type an action…"
              [ngModel]="query()" (ngModelChange)="onQuery($event)" (keydown)="onKey($event)" autocomplete="off" spellcheck="false" />
            @if (loading()) { <span class="cp-spin"></span> }
            <kbd (click)="service.close()">Esc</kbd>
          </div>

          <div class="cp-body">
            @for (g of groups(); track g.category) {
              <div class="cp-group">
                <div class="cp-label">{{ g.category }}</div>
                @for (row of g.rows; track $index) {
                  <button class="cp-row" [class.active]="rows().indexOf(row) === active()"
                          (mouseenter)="active.set(rows().indexOf(row))" (click)="run(row)">
                    @if (row.kind === 'hit') {
                      <span class="cp-ico rec"><app-icon [name]="iconFor(row.hit!.type)" [size]="17" /></span>
                      <span class="cp-text"><strong>{{ row.hit!.title }}</strong><small>{{ row.hit!.subtitle }}</small></span>
                      <span class="cp-type">{{ row.hit!.type }}</span>
                    } @else {
                      <span class="cp-ico" [class.qa]="row.category === 'Quick actions'"><app-icon [name]="row.cmd!.icon" [size]="17" /></span>
                      <span class="cp-text"><strong>{{ row.cmd!.label }}</strong>@if (row.cmd!.hint) {<small>{{ row.cmd!.hint }}</small>}</span>
                      <app-icon name="arrow-right" [size]="15" class="cp-go" />
                    }
                  </button>
                }
              </div>
            }
            @if (!rows().length && !loading()) {
              <div class="cp-empty">
                <app-icon name="search" [size]="28" />
                <p>No matches for “{{ query() }}”</p>
                <small>Try a name, admission number, phone or page</small>
              </div>
            }
          </div>

          <div class="cp-foot">
            <span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .cp-overlay {
      position: fixed; inset: 0; z-index: var(--z-command, 70); display: flex; justify-content: center; align-items: flex-start;
      padding: 12vh 16px 16px; background: color-mix(in srgb, #041014 55%, transparent);
      backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); animation: au-fade .15s both;
    }
    .cp {
      width: min(680px, 100%); max-height: min(560px, 76vh); display: flex; flex-direction: column; overflow: hidden;
      background: var(--bg-elevated); border: 1px solid var(--glass-border); border-radius: var(--radius-2xl);
      box-shadow: var(--shadow-xl), 0 0 0 1px color-mix(in srgb, var(--brand) 12%, transparent);
      backdrop-filter: blur(var(--glass-blur)) saturate(160%); -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(160%);
      animation: au-pop .2s var(--ease-out) both;
    }
    :host-context(:root:not(.dark)) .cp { background: rgb(255 255 255 / .96); }
    .cp-head { display: flex; align-items: center; gap: 12px; padding: 16px 18px; border-bottom: 1px solid var(--border-light); color: var(--brand); }
    .cp-head input { flex: 1; border: 0; outline: 0; background: transparent; font-size: 16px; color: var(--text-primary); min-width: 0; }
    .cp-head input::placeholder { color: var(--text-muted); }
    .cp-head kbd { cursor: pointer; }
    .cp-spin { width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--brand-soft); border-top-color: var(--brand); animation: spin .7s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .cp-body { overflow-y: auto; padding: 6px 8px 10px; }
    .cp-group + .cp-group { margin-top: 4px; }
    .cp-label { font-size: 10.5px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; color: var(--text-muted); padding: 10px 10px 6px; }
    .cp-row {
      width: 100%; display: flex; align-items: center; gap: 12px; padding: 8px 10px; border: 0; background: none;
      border-radius: var(--radius-md); text-align: left; color: var(--text-primary); cursor: pointer;
    }
    .cp-row.active { background: var(--brand-soft); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--brand) 18%, transparent); }
    .cp-ico { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; flex-shrink: 0; background: var(--bg-muted); color: var(--text-secondary); }
    .cp-ico.qa { background: var(--brand-soft); color: var(--brand); }
    .cp-ico.rec { background: var(--accent-soft); color: var(--brand-2); }
    .cp-row.active .cp-ico { color: var(--brand); }
    .cp-text { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
    .cp-text strong { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cp-text small { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cp-type { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--text-muted); padding: 3px 8px; border-radius: 99px; background: var(--bg-muted); }
    .cp-go { color: var(--text-muted); opacity: 0; transition: opacity .12s; }
    .cp-row.active .cp-go { opacity: 1; color: var(--brand); }
    .cp-empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 36px 16px; color: var(--text-muted); text-align: center; }
    .cp-empty p { color: var(--text-primary); font-weight: 600; margin: 6px 0 0; }
    .cp-foot { display: flex; gap: 18px; padding: 10px 18px; border-top: 1px solid var(--border-light); font-size: 12px; color: var(--text-muted); }
    .cp-foot kbd { margin-right: 4px; }
    @media (max-width: 640px) { .cp-overlay { padding-top: 10px; } .cp { max-height: 85vh; } .cp-foot { display: none; } }
  `],
})
export class CommandPaletteComponent implements OnDestroy {
  service = inject(CommandPaletteService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private router = inject(Router);

  @ViewChild('input') input?: ElementRef<HTMLInputElement>;

  readonly query = signal('');
  readonly active = signal(0);
  readonly hits = signal<SearchHit[]>([]);
  readonly loading = signal(false);
  private query$ = new Subject<string>();
  private sub: Subscription;

  readonly rows = computed<Row[]>(() => {
    const cmds = this.service.search(this.query()).map(c => ({ kind: 'cmd' as const, cmd: c, category: c.category }));
    const hits = this.hits().map(h => ({ kind: 'hit' as const, hit: h, category: 'Records' }));
    return [...hits, ...cmds].slice(0, 40);
  });

  readonly groups = computed(() => {
    const map = new Map<string, Row[]>();
    for (const r of this.rows()) {
      if (!map.has(r.category)) map.set(r.category, []);
      map.get(r.category)!.push(r);
    }
    return [...map.entries()].map(([category, rows]) => ({ category, rows }));
  });

  constructor() {
    effect(() => {
      if (this.service.isOpen()) {
        this.query.set('');
        this.hits.set([]);
        this.active.set(0);
        setTimeout(() => this.input?.nativeElement.focus(), 30);
      }
    });

    this.sub = this.query$.pipe(
      debounceTime(220),
      distinctUntilChanged(),
      switchMap(q => {
        if (q.trim().length < 2 || !this.auth.isAuthenticated()) { this.loading.set(false); return of([] as SearchHit[]); }
        this.loading.set(true);
        return this.api.get<SearchHit[]>('/search', { q: q.trim(), limit: 5 }).pipe(
          catchError(() => of({ data: [] } as any)),
        );
      }),
    ).subscribe((res: any) => {
      const data = Array.isArray(res) ? res : (res?.data?.data ?? res?.data ?? []);
      this.hits.set(Array.isArray(data) ? data : []);
      this.loading.set(false);
      this.active.set(0);
    });
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); }

  onQuery(q: string): void {
    this.query.set(q);
    this.active.set(0);
    this.query$.next(q);
  }

  iconFor(type: string): string { return TYPE_ICON[type] || 'file'; }

  onKey(e: KeyboardEvent): void {
    const n = this.rows().length;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.active.set(n ? (this.active() + 1) % n : 0); this.scrollActive(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.active.set(n ? (this.active() - 1 + n) % n : 0); this.scrollActive(); }
    else if (e.key === 'Enter') { e.preventDefault(); const r = this.rows()[this.active()]; if (r) this.run(r); }
    else if (e.key === 'Escape') { this.service.close(); }
  }

  run(row: Row): void {
    if (row.kind === 'hit' && row.hit) {
      this.router.navigateByUrl(row.hit.route);
      this.service.close();
    } else {
      row.cmd?.action();
    }
  }

  private scrollActive(): void {
    setTimeout(() => document.querySelector('.cp-row.active')?.scrollIntoView({ block: 'nearest' }), 0);
  }
}
