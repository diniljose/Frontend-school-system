import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon.component';
import { MY_STYLES } from './my-shared';

/** Events meant for this student or parent (the server leaves out staff-only and other classes' events). */
@Component({
  selector: 'app-my-events',
  standalone: true,
  imports: [IconComponent, DatePipe],
  template: `
    <header class="mhead"><div><h1>Events</h1><p>School events for {{ auth.userRole() === 'parent' ? 'your family' : 'you and your class' }}</p></div></header>
    <div class="tabs" role="tablist">
      <button type="button" role="tab" [class.on]="tab() === 'up'" [attr.aria-selected]="tab() === 'up'" (click)="tab.set('up')">Coming up @if (up().length) { <i>{{ up().length }}</i> }</button>
      <button type="button" role="tab" [class.on]="tab() === 'past'" [attr.aria-selected]="tab() === 'past'" (click)="tab.set('past')">Earlier</button>
    </div>
    @if (loading()) { <div class="sk"></div> }
    @else {
      @let list = tab() === 'up' ? up() : past();
      @if (list.length) {
        <ul class="ev">
          @for (e of list; track e._id) {
            <li class="card" [class.hol]="e.isHoliday || e.type === 'holiday'">
              <span class="date"><b>{{ e.startDate | date:'d' }}</b><small>{{ e.startDate | date:'MMM' }}</small></span>
              <span class="body">
                <b>{{ e.title }}</b>
                <small class="muted">
                  {{ e.startDate | date:'EEEE' }}@if (e.endDate && !sameDay(e.startDate, e.endDate)) { – {{ e.endDate | date:'EEE d MMM' }} }
                  @if (e.startTime) { · {{ e.startTime }}@if (e.endTime) {–{{ e.endTime }}} }
                  @if (e.venue) { · {{ e.venue }} }
                </small>
                @if (e.description) { <p>{{ e.description }}</p> }
              </span>
              @if (e.isHoliday || e.type === 'holiday') { <span class="tag">Holiday</span> }
            </li>
          }
        </ul>
      } @else {
        <div class="card empty"><span class="ei"><app-icon name="calendar" [size]="24" /></span><b>{{ tab() === 'up' ? 'Nothing coming up' : 'No earlier events' }}</b>{{ tab() === 'up' ? 'New school events will show here.' : 'Events from the last few months show here.' }}</div>
      }
    }
  `,
  styles: [MY_STYLES + `
    .tabs { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--bg-secondary); margin-bottom: 14px; }
    .tabs button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border: 0; border-radius: 9px; background: none; font-weight: 600; font-size: 14px; color: var(--text-secondary); cursor: pointer; }
    .tabs button.on { background: var(--bg-surface); color: var(--text-primary); box-shadow: 0 1px 2px color-mix(in srgb, var(--text-primary) 10%, transparent); }
    .tabs i { font-style: normal; font-size: 12px; padding: 1px 7px; border-radius: 999px; background: var(--primary); color: #fff; }
    .ev { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .ev li { display: flex; gap: 16px; align-items: flex-start; }
    .date { display: grid; place-items: center; width: 54px; flex-shrink: 0; padding: 8px 0; border-radius: 12px; background: color-mix(in srgb, var(--primary) 10%, var(--bg-surface)); color: var(--primary); }
    .date b { font-size: 20px; line-height: 1; } .date small { font-size: 12px; font-weight: 700; text-transform: uppercase; }
    .hol .date { background: color-mix(in srgb, var(--warning-base) 14%, var(--bg-surface)); color: var(--warning-base); }
    .body { flex: 1; min-width: 0; } .body b { display: block; font-size: 15.5px; } .body small { font-size: 13px; }
    .body p { margin: 6px 0 0; font-size: 14px; color: var(--text-secondary); }
    .tag { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: color-mix(in srgb, var(--warning-base) 14%, var(--bg-surface)); color: var(--warning-base); }
  `],
})
export class MyEventsComponent implements OnInit {
  auth = inject(AuthService);
  private api = inject(ApiService);
  tab = signal<'up' | 'past'>('up');
  up = signal<any[]>([]);
  past = signal<any[]>([]);
  loading = signal(true);

  ngOnInit(): void {
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    const since = new Date(midnight); since.setDate(since.getDate() - 120);
    let left = 2; const done = () => { if (--left === 0) this.loading.set(false); };
    const rows = (res: any) => { const d = res?.data ?? res; return Array.isArray(d) ? d : (d?.data ?? []); };
    this.api.get<any>('/events', { upcoming: true, fromDate: midnight.toISOString(), limit: 100 }).subscribe({ next: r => { this.up.set(rows(r)); done(); }, error: () => done() });
    this.api.get<any>('/events', { fromDate: since.toISOString(), toDate: midnight.toISOString(), limit: 100 }).subscribe({
      next: r => { this.past.set(rows(r).filter((e: any) => new Date(e.endDate || e.startDate) < midnight).reverse()); done(); }, error: () => done(),
    });
  }
  sameDay(a: string, b: string) { return new Date(a).toDateString() === new Date(b).toDateString(); }
}
