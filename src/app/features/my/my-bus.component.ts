import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { IconComponent } from '../../shared/components/icon.component';
import { initials } from './my-class.store';
import { MY_STYLES } from './my-shared';

type Trip = 'morning' | 'evening';

/**
 * The family's school bus: did my child get on this morning / this evening, "I'll take them myself today",
 * and an answer when they were marked not on the bus ("I know" / "they should be on the bus").
 */
@Component({
  selector: 'app-my-bus',
  standalone: true,
  imports: [IconComponent],
  template: `
    <header class="mhead"><div><h1>School bus</h1><p>{{ dayText() }}</p></div></header>
    @if (loading()) { <div class="sk"></div> }
    @else if (!enabled()) {
      <div class="card empty"><span class="ei"><app-icon name="bus" [size]="24" /></span><b>The school does not use bus attendance</b>Ask the school office if you have questions about the bus.</div>
    } @else if (!kids().length) {
      <div class="card empty"><span class="ei"><app-icon name="bus" [size]="24" /></span><b>No school bus</b>Your children do not use a school bus.</div>
    } @else {
      @if (!schoolDay()) { <p class="muted nobus">No school bus today.</p> }
      <div class="grid">
        @for (k of kids(); track k.id) {
          <article class="card child">
            <div class="kh">
              <span class="av">{{ ini(k.name) }}</span>
              <div><b>{{ k.name }}</b><small class="muted">Bus {{ k.bus.vehicleNumber }}@if (k.bus.routeName) { · {{ k.bus.routeName }} }@if (k.bus.stop) { · {{ k.bus.stop }} }</small></div>
            </div>
            @for (t of trips; track t) {
              <div class="trip" [class.on]="k[t].status === 'on'" [class.absent]="k[t].status === 'absent' && k[t].reply !== 'ok'" [class.parent]="k[t].status === 'parent'">
                <div class="tl">
                  <span class="tn">{{ t === 'morning' ? 'Morning' : 'Evening' }}@if (time(k, t)) { <small class="muted"> · {{ time(k, t) }}</small> }</span>
                  <span class="ts">{{ statusText(k[t]) }}</span>
                </div>
                @if (k[t].status === 'absent' && !k[t].reply) {
                  <div class="acts">
                    <button type="button" class="btn btn-secondary" (click)="reply(k, t, 'ok')" [disabled]="busy()">I know</button>
                    <button type="button" class="btn btn-danger" (click)="reply(k, t, 'missing')" [disabled]="busy()">They should be on the bus</button>
                  </div>
                } @else if (isParent() && k[t].canTake && !k[t].status) {
                  <button type="button" class="link" (click)="take(k, t, true)" [disabled]="busy()">I'll take them myself</button>
                } @else if (isParent() && k[t].canTake && k[t].status === 'parent' && k[t].byKind === 'parent') {
                  <button type="button" class="link" (click)="take(k, t, false)" [disabled]="busy()">Undo</button>
                }
              </div>
            }
            @if (k.bus.attendantPhone || k.bus.driverPhone) {
              <nav class="calls">
                @if (k.bus.attendantPhone) { <a [href]="'tel:' + k.bus.attendantPhone"><app-icon name="phone" [size]="14" /> Call the bus attendant</a> }
                @if (k.bus.driverPhone) { <a [href]="'tel:' + k.bus.driverPhone"><app-icon name="phone" [size]="14" /> Call the driver</a> }
              </nav>
            }
          </article>
        }
      </div>
    }
  `,
  styles: [MY_STYLES + `
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
    .child { display: flex; flex-direction: column; gap: 10px; }
    .kh { display: flex; align-items: center; gap: 12px; } .kh b { display: block; font-size: 16px; } .kh small { font-size: 13px; }
    .nobus { margin: -8px 0 14px; }
    .trip { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 12px; border-radius: 12px; background: var(--bg-secondary); }
    .trip.on { background: color-mix(in srgb, var(--success, #16a34a) 10%, var(--bg-surface)); }
    .trip.absent { background: color-mix(in srgb, var(--danger, #dc2626) 9%, var(--bg-surface)); }
    .tl { display: flex; flex-direction: column; min-width: 0; } .tn { font-weight: 700; } .ts { color: var(--text-secondary); font-size: 14px; }
    .trip.on .ts { color: var(--success, #16a34a); font-weight: 700; } .trip.absent .ts { color: var(--danger, #dc2626); font-weight: 700; }
    .acts { display: flex; gap: 8px; flex-wrap: wrap; } .acts .btn { min-height: 40px; }
    .link { background: none; border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px; color: var(--primary); font-weight: 700; cursor: pointer; }
    .calls { display: flex; gap: 8px; flex-wrap: wrap; }
    .calls a { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 10px; border: 1px solid var(--border); color: var(--text-primary); text-decoration: none; font-size: 13.5px; font-weight: 600; }
  `],
})
export class MyBusComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  ini = initials;
  trips: Trip[] = ['morning', 'evening'];
  loading = signal(true);
  enabled = signal(false);
  schoolDay = signal(true);
  date = signal('');
  kids = signal<any[]>([]);
  busy = signal(false);
  isParent = computed(() => this.auth.userRole() === 'parent');
  dayText = computed(() => this.date() ? new Date(this.date() + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Today');

  ngOnInit(): void { this.load(); }

  load(): void {
    this.api.get<any>('/my-bus').subscribe({
      next: (r) => {
        const d = r?.data ?? r;
        this.enabled.set(d.enabled === true); this.date.set(d.date || ''); this.schoolDay.set(d.schoolDay !== false);
        this.kids.set(d.children || []); this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  time(k: any, t: Trip): string { return t === 'morning' ? k.bus.pickupTime : k.bus.dropTime; }

  statusText(x: any): string {
    const at = x.at ? new Date(x.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';
    switch (x.status) {
      case 'on': return `On the bus${at ? ' at ' + at : ''}`;
      case 'parent': return x.byKind === 'parent' ? 'You are taking them' : 'With family';
      case 'absent': return x.reply === 'ok' ? 'Not on the bus (you said you know)' : x.reply === 'missing' ? 'Not on the bus. The school was alerted.' : 'Not on the bus';
      default: return x.done ? 'Not marked' : 'Not marked yet';
    }
  }

  private msg(e: any, fallback: string) { const m = e?.error?.message; return Array.isArray(m) ? m[0] : m || fallback; }

  take(k: any, t: Trip, takes: boolean): void {
    this.busy.set(true);
    this.api.put<any>(`/my-bus/${k.id}/take`, { trip: t, takes }).subscribe({
      next: () => { this.busy.set(false); this.toast.success(takes ? `The bus will not wait for ${k.name.split(' ')[0]}` : 'The bus will expect them'); this.load(); },
      error: (e) => { this.busy.set(false); if (!e?.shownByApp) this.toast.error('Not saved', this.msg(e, 'Please try again.')); this.load(); },
    });
  }

  async reply(k: any, t: Trip, answer: 'ok' | 'missing'): Promise<void> {
    if (answer === 'missing' && !(await this.confirm.ask({
      title: 'Alert the school?',
      message: `The school will be told straight away that ${k.name.split(' ')[0]} should be on the bus, so they can check and call you.`,
      confirm: 'Alert the school', danger: true,
    }))) return;
    this.busy.set(true);
    this.api.put<any>(`/my-bus/${k.id}/reply`, { trip: t, answer }).subscribe({
      next: () => { this.busy.set(false); this.toast.success(answer === 'ok' ? 'Thank you' : 'The school has been alerted'); this.load(); },
      error: (e) => { this.busy.set(false); if (!e?.shownByApp) this.toast.error('Not sent', this.msg(e, 'Please try again.')); },
    });
  }
}
