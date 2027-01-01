import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { BusFeatureService } from '../../core/services/bus-feature.service';
import { IconComponent } from '../../shared/components/icon.component';

/**
 * Dashboard card for bus attendance (only when the school uses it).
 * Staff: buses not marked an hour after their time. Families: did my child get on the bus today.
 * Shows nothing when there is nothing to say.
 */
@Component({
  selector: 'app-bus-today',
  standalone: true,
  imports: [RouterLink, IconComponent],
  // takes no room on the dashboard when there is nothing to say
  host: { '[style.display]': "late().length || kids().length ? 'flex' : 'none'" },
  template: `
    @if (late().length) {
      <a class="bt warn" routerLink="/bus-attendance" [queryParams]="{ bus: late()[0].busId, trip: late()[0].trip }">
        <span class="ic"><app-icon name="bus" [size]="18" /></span>
        <span class="tx"><b>Bus attendance not marked</b>
          <small>@for (i of late(); track i.busId + i.trip; let last = $last) { {{ i.vehicleNumber }} ({{ i.trip }}, bus time {{ i.time }}){{ last ? '' : ', ' }} }</small></span>
        <span class="go">Mark now</span>
      </a>
    }
    @for (k of kids(); track k.id) {
      @if (needsAnswer(k); as t) {
        <a class="bt bad" routerLink="/my-bus">
          <span class="ic"><app-icon name="bus" [size]="18" /></span>
          <span class="tx"><b>{{ first(k.name) }} was not on the {{ t }} bus</b><small>Tell the school if you know, or if they should be on it.</small></span>
          <span class="go">Answer</span>
        </a>
      } @else {
        <a class="bt" [class.ok]="now(k).status === 'on'" routerLink="/my-bus">
          <span class="ic"><app-icon name="bus" [size]="18" /></span>
          <span class="tx"><b>{{ first(k.name) }}: {{ line(k) }}</b><small>Bus {{ k.bus.vehicleNumber }}@if (k.bus.stop) { · {{ k.bus.stop }} }</small></span>
          <span class="go">Open</span>
        </a>
      }
    }
  `,
  styles: [`
    :host { flex-direction: column; gap: 10px; margin-bottom: 16px; }
    .bt { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: var(--radius-lg, 14px); border: 1px solid var(--border);
      background: var(--bg-surface); color: var(--text-primary); text-decoration: none; }
    .bt:hover { border-color: var(--primary); }
    .bt.ok { border-color: color-mix(in srgb, var(--success, #16a34a) 45%, var(--border)); }
    .bt.warn { border-color: color-mix(in srgb, var(--warning, #d97706) 60%, var(--border)); background: color-mix(in srgb, var(--warning, #d97706) 8%, var(--bg-surface)); }
    .bt.bad { border-color: color-mix(in srgb, var(--danger, #dc2626) 60%, var(--border)); background: color-mix(in srgb, var(--danger, #dc2626) 7%, var(--bg-surface)); }
    .ic { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; flex-shrink: 0; background: var(--bg-secondary); color: var(--primary); }
    .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; } .tx b { font-size: 14.5px; } .tx small { color: var(--text-secondary); font-size: 13px; }
    .go { font-weight: 700; color: var(--primary); font-size: 13.5px; white-space: nowrap; }
  `],
})
export class BusTodayComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private feature = inject(BusFeatureService);
  late = signal<any[]>([]);
  kids = signal<any[]>([]);
  private trip = signal<'morning' | 'evening'>('morning');
  private family = computed(() => this.auth.isFamily());

  ngOnInit(): void {
    if (this.family()) {
      this.api.get<any>('/my-bus').subscribe({
        next: (r) => { const d = r?.data ?? r; this.feature.set({ ...this.feature.settings(), enabled: d.enabled === true }); if (d.enabled && d.schoolDay !== false) { this.trip.set(d.trip); this.kids.set(d.children || []); } },
        error: () => {},
      });
    }
    // staff: late buses are shown in "Needs your attention" (home-today), next to classes that haven't marked attendance
  }

  first(n: string) { return (n || '').split(' ')[0]; }
  /** the trip that matters now: this evening's if it has started, else this morning's */
  now(k: any) { return this.trip() === 'evening' && (k.evening.status || !k.morning.status) ? k.evening : k.morning; }
  needsAnswer(k: any): string | null {
    for (const t of ['evening', 'morning'] as const) if (k[t].status === 'absent' && !k[t].reply) return t;
    return null;
  }
  line(k: any): string {
    const x = this.now(k);
    const at = x.at ? new Date(x.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';
    const trip = x === k.evening ? 'evening' : 'morning';
    switch (x.status) {
      case 'on': return `on the ${trip} bus${at ? ' at ' + at : ''}`;
      case 'parent': return `with family this ${trip}`;
      case 'absent': return `not on the ${trip} bus`;
      default: return `${trip} bus not marked yet`;
    }
  }
}
