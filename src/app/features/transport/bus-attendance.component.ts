import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { IconComponent } from '../../shared/components/icon.component';

type Trip = 'morning' | 'evening';
type Status = 'on' | 'absent' | 'parent' | null;
interface Row { id: string; name: string; className: string; section: string; stop: string; time: string; status: Status; byKind: string | null; byName: string; at: string | null; reply: string | null }

/**
 * Bus attendance for staff. Pick the bus (opens by itself when there is one), tap each child who gets on,
 * press Done: everyone not tapped is marked absent and their family is told.
 */
@Component({
  selector: 'app-bus-attendance',
  standalone: true,
  imports: [FormsModule, IconComponent, RouterLink],
  template: `
    <header class="bhead">
      <div>
        <h1>Bus attendance</h1>
        <p>{{ dayText() }}@if (!schoolDay()) { · no school today }</p>
      </div>
      <div class="seg" role="tablist" aria-label="Trip">
        <button type="button" role="tab" [class.active]="trip() === 'morning'" [attr.aria-selected]="trip() === 'morning'" (click)="setTrip('morning')">Morning</button>
        <button type="button" role="tab" [class.active]="trip() === 'evening'" [attr.aria-selected]="trip() === 'evening'" (click)="setTrip('evening')">Evening</button>
      </div>
    </header>

    @if (loading()) { <div class="sk"></div><div class="sk"></div> }
    @else if (off()) {
      <div class="card empty"><span class="ei"><app-icon name="bus" [size]="24" /></span><b>Bus attendance is switched off</b>
        @if (canSettings()) { Switch it on in <a routerLink="/settings" [queryParams]="{ tab: 'bus' }">Settings</a>. } @else { A principal can switch it on in Settings. }
      </div>
    }
    @else if (!sheet()) {
      @if (!buses().length) {
        <div class="card empty"><span class="ei"><app-icon name="bus" [size]="24" /></span><b>No buses yet</b>Add buses and their children in Transport.</div>
      } @else {
        <div class="buses">
          @for (b of buses(); track b.id) {
            <button type="button" class="card bus" (click)="open(b.id)">
              <span class="bi"><app-icon name="bus" [size]="20" /></span>
              <span class="bt"><b>{{ b.vehicleNumber }}</b><small>{{ b.routeName || 'Route not named' }} · {{ b.total }} {{ b.total === 1 ? 'child' : 'children' }}</small></span>
              <span class="bs">
                @if (b[trip()].done) { <span class="pill ok">Done</span> }
                @else if (b[trip()].late) { <span class="pill bad">Not marked</span> }
                @else if (b[trip()].on || b[trip()].absent) { <span class="pill mid">In progress</span> }
                <small>{{ b[trip()].on }} on · {{ b[trip()].absent }} absent@if (b[trip()].parent) { · {{ b[trip()].parent }} family }</small>
              </span>
            </button>
          }
        </div>
      }
    }
    @else {
      @if (sheet(); as s) {
        <div class="sheethead">
          @if (buses().length > 1) { <button type="button" class="back" (click)="close()"><app-icon name="chevron-left" [size]="16" /> All buses</button> }
          <div class="who"><b>{{ s.bus.vehicleNumber }}</b><span class="muted">{{ s.bus.routeName }}</span></div>
          @if (s.done) { <span class="pill ok">Done at {{ time(s.doneAt) }}@if (s.doneByName) { by {{ s.doneByName }} }</span> }
        </div>
        @if (rows().length > 8) {
          <input class="form-control find" type="search" placeholder="Find a child" [ngModel]="q()" (ngModelChange)="q.set($event)" aria-label="Find a child" />
        }
        @if (!rows().length) {
          <div class="card empty"><b>No children on this bus</b>Add them in Transport.</div>
        }
        <ul class="kids">
          @for (r of shown(); track r.id) {
            <li class="kid" [class.on]="r.status === 'on'" [class.absent]="r.status === 'absent'" [class.parent]="r.status === 'parent'" [class.alarm]="r.reply === 'missing'">
              <button type="button" class="tap" (click)="tap(r)" [disabled]="!canMark() || busy() === r.id"
                [attr.aria-label]="r.name + (r.status === 'on' ? ', on the bus. Tap to undo' : ', tap when on the bus')">
                <span class="tick">@if (r.status === 'on') { <app-icon name="check" [size]="18" /> } @else if (r.status === 'parent') { <app-icon name="home" [size]="16" /> } @else if (r.status === 'absent') { <app-icon name="x" [size]="16" /> }</span>
                <span class="kt">
                  <b>{{ r.name }}</b>
                  <small>{{ r.className }}@if (r.section) { {{ r.section }} }@if (r.stop) { · {{ r.stop }} }@if (r.time) { · {{ r.time }} }</small>
                  @if (r.status === 'parent') { <small class="note">{{ r.byKind === 'parent' ? 'Family takes them today' : 'Family takes them (marked by ' + r.byName + ')' }}</small> }
                  @if (r.status === 'on' && r.at) { <small class="note">On at {{ time(r.at) }}</small> }
                  @if (r.status === 'absent') { <small class="note">Not on the bus@if (r.reply === 'ok') { · family knows }</small> }
                  @if (r.reply === 'missing') { <small class="note red">Family says they should be on the bus. Check now and call them.</small> }
                </span>
              </button>
              @if (canMark()) {
                <details class="more" #d>
                  <summary [attr.aria-label]="'More for ' + r.name"><app-icon name="more" [size]="18" /></summary>
                  <div class="menu">
                    @if (r.status !== 'absent') { <button type="button" (click)="set(r, 'absent'); d.open = false">Not on the bus</button> }
                    @if (r.status !== 'parent') { <button type="button" (click)="set(r, 'parent'); d.open = false">Family takes them today</button> }
                    @if (r.status) { <button type="button" (click)="set(r, null); d.open = false">Clear</button> }
                  </div>
                </details>
              }
            </li>
          }
        </ul>
        <div class="bar">
          <div class="count"><b>{{ counts().on }} of {{ rows().length }}</b> on the bus
            @if (counts().parent) { <span class="muted"> · {{ counts().parent }} with family</span> }
            @if (counts().absent) { <span class="muted"> · {{ counts().absent }} absent</span> }
          </div>
          @if (canMark() && s.today) {
            <button type="button" class="btn btn-primary" (click)="done()" [disabled]="busy() === 'done'">{{ s.done ? 'Done again' : 'Done' }}</button>
          }
        </div>
      }
    }
  `,
  styles: [`
    :host { display: block; padding-bottom: 90px; }
    .bhead { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin-bottom: 18px; }
    .bhead h1 { margin: 0; font-size: 26px; } .bhead p { margin: 4px 0 0; color: var(--text-secondary); }
    .card { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 16px; }
    .empty { text-align: center; padding: 44px 20px; color: var(--text-secondary); }
    .empty .ei { display: inline-grid; place-items: center; width: 52px; height: 52px; border-radius: 16px; background: var(--bg-secondary); color: var(--text-muted); margin-bottom: 12px; }
    .empty b { display: block; color: var(--text-primary); font-size: 16px; margin-bottom: 4px; } .empty a { color: var(--primary); }
    .muted { color: var(--text-muted); }
    .sk { height: 72px; margin-bottom: 10px; border-radius: var(--radius-lg); background: var(--bg-secondary); }
    .buses { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
    .bus { display: flex; align-items: center; gap: 12px; text-align: left; cursor: pointer; color: inherit; font: inherit; }
    .bus:hover { border-color: var(--primary); }
    .bi { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; background: color-mix(in srgb, var(--primary) 12%, transparent); color: var(--primary); flex-shrink: 0; }
    .bt { flex: 1; min-width: 0; } .bt b { display: block; font-size: 16px; } .bt small { color: var(--text-muted); }
    .bs { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; } .bs small { color: var(--text-muted); font-size: 12px; white-space: nowrap; }
    .pill { display: inline-block; padding: 3px 10px; border-radius: 99px; font-size: 12.5px; font-weight: 700; }
    .pill.ok { background: color-mix(in srgb, var(--success, #16a34a) 14%, transparent); color: var(--success, #16a34a); }
    .pill.bad { background: color-mix(in srgb, var(--danger, #dc2626) 14%, transparent); color: var(--danger, #dc2626); }
    .pill.mid { background: color-mix(in srgb, var(--warning, #d97706) 16%, transparent); color: var(--warning, #b45309); }
    .sheethead { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
    .back { display: inline-flex; align-items: center; gap: 4px; background: none; border: 1px solid var(--border); border-radius: 10px; padding: 6px 10px; color: var(--text-primary); cursor: pointer; }
    .who { flex: 1; display: flex; flex-direction: column; } .who b { font-size: 18px; }
    .find { margin-bottom: 10px; max-width: 360px; }
    .kids { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .kid { display: flex; align-items: stretch; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 14px; }
    .kid.on { border-color: color-mix(in srgb, var(--success, #16a34a) 55%, var(--border)); background: color-mix(in srgb, var(--success, #16a34a) 7%, var(--bg-surface)); }
    .kid.parent { opacity: .8; } .kid.absent { background: color-mix(in srgb, var(--danger, #dc2626) 5%, var(--bg-surface)); }
    .kid.alarm { border-color: var(--danger, #dc2626); box-shadow: 0 0 0 2px color-mix(in srgb, var(--danger, #dc2626) 25%, transparent); }
    .tap { flex: 1; display: flex; align-items: center; gap: 12px; padding: 12px 14px; min-height: 60px; background: none; border: 0; text-align: left; cursor: pointer; color: inherit; font: inherit; border-radius: 14px; }
    .tap:disabled { cursor: default; }
    .tap:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
    .tick { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; border: 2px solid var(--border); flex-shrink: 0; color: #fff; }
    .kid.on .tick { background: var(--success, #16a34a); border-color: var(--success, #16a34a); }
    .kid.absent .tick { background: var(--danger, #dc2626); border-color: var(--danger, #dc2626); }
    .kid.parent .tick { background: var(--text-muted); border-color: var(--text-muted); }
    .kt { min-width: 0; display: flex; flex-direction: column; } .kt b { font-size: 15.5px; } .kt small { color: var(--text-muted); font-size: 13px; }
    .kt .note { color: var(--text-secondary); } .kt .note.red { color: var(--danger, #dc2626); font-weight: 700; }
    .more { position: relative; display: flex; }
    .more summary { list-style: none; display: grid; place-items: center; width: 44px; cursor: pointer; color: var(--text-muted); border-left: 1px solid var(--border); }
    .more summary::-webkit-details-marker { display: none; }
    .menu { position: absolute; right: 6px; top: 100%; z-index: 5; min-width: 220px; background: var(--bg-surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: var(--shadow-lg, 0 10px 30px rgba(0,0,0,.15)); padding: 6px; }
    .menu button { display: block; width: 100%; text-align: left; padding: 10px 12px; border: 0; background: none; border-radius: 8px; color: var(--text-primary); cursor: pointer; font: inherit; }
    .menu button:hover { background: var(--bg-secondary); }
    .bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 12px max(16px, calc((100vw - 900px) / 2)); background: color-mix(in srgb, var(--bg-surface) 92%, transparent); backdrop-filter: blur(10px); border-top: 1px solid var(--border); }
    .count b { font-size: 17px; }
    .bar .btn { min-width: 120px; min-height: 44px; }
    @media (min-width: 1024px) { .bar { left: var(--sidebar-width, 260px); } }
  `],
})
export class BusAttendanceComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  loading = signal(true);
  off = signal(false);
  date = signal('');
  schoolDay = signal(true);
  trip = signal<Trip>('morning');
  buses = signal<any[]>([]);
  sheet = signal<any | null>(null);
  rows = signal<Row[]>([]);
  busy = signal<string | null>(null);
  q = signal('');

  canMark = computed(() => this.auth.hasPermission('bus-attendance:mark'));
  canSettings = computed(() => this.auth.hasPermission('settings:update'));
  counts = computed(() => {
    const r = this.rows();
    return { on: r.filter(x => x.status === 'on').length, absent: r.filter(x => x.status === 'absent').length, parent: r.filter(x => x.status === 'parent').length };
  });
  shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    return q ? this.rows().filter(r => r.name.toLowerCase().includes(q) || r.stop.toLowerCase().includes(q)) : this.rows();
  });
  dayText = computed(() => {
    const d = this.date();
    return d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  });

  ngOnInit(): void {
    const t = this.route.snapshot.queryParamMap.get('trip');
    this.loadToday(t === 'morning' || t === 'evening' ? t : null, this.route.snapshot.queryParamMap.get('bus'));
  }

  private msg(e: any, fallback: string) { const m = e?.error?.message; return Array.isArray(m) ? m[0] : m || fallback; }

  loadToday(trip: Trip | null = null, openBus: string | null = null): void {
    this.api.get<any>('/bus-attendance/today').subscribe({
      next: (r) => {
        const d = r?.data ?? r;
        this.date.set(d.date); this.schoolDay.set(d.schoolDay !== false);
        // the trip the person chose stays; otherwise the server's guess from the time of day
        if (trip) this.trip.set(trip); else if (!this.sheet()) this.trip.set(d.trip);
        this.buses.set(d.buses || []);
        this.loading.set(false);
        const only = (d.buses || []).length === 1 ? d.buses[0].id : null;
        const id = openBus || this.sheet()?.bus?.id || only;
        if (id) this.open(id); else this.sheet.set(null);
      },
      error: (e) => {
        this.loading.set(false);
        if (e?.status === 403 && /switched off/i.test(this.msg(e, ''))) { this.off.set(true); return; }
        if (!e?.shownByApp) this.toast.error('Bus attendance did not load', this.msg(e, 'Please try again.'));
      },
    });
  }

  setTrip(t: Trip): void {
    if (this.trip() === t) return;
    this.trip.set(t);
    const s = this.sheet();
    if (s) this.open(s.bus.id);
  }

  open(busId: string): void {
    this.api.get<any>(`/bus-attendance/${busId}`, { trip: this.trip() }).subscribe({
      next: (r) => { const d = r?.data ?? r; this.sheet.set(d); this.rows.set(d.students || []); this.q.set(''); },
      error: (e) => { if (!e?.shownByApp) this.toast.error('This bus did not load', this.msg(e, 'Please try again.')); },
    });
  }

  close(): void { this.sheet.set(null); this.rows.set([]); this.loadToday(this.trip()); }

  /** one tap: on the bus; tap again: undo */
  tap(r: Row): void { this.set(r, r.status === 'on' ? null : 'on'); }

  set(r: Row, status: Status): void {
    const s = this.sheet();
    if (!s || !this.canMark()) return;
    if (!s.today) { this.toast.error('Only today can be changed'); return; }
    const before = { ...r };
    this.patch(r.id, { status, byKind: 'staff', reply: status === r.status ? r.reply : null, at: new Date().toISOString() });
    this.busy.set(r.id);
    this.api.put<any>(`/bus-attendance/${s.bus.id}/students/${r.id}`, { trip: this.trip(), status }).subscribe({
      next: () => this.busy.set(null),
      error: (e) => { this.busy.set(null); this.patch(r.id, before); if (!e?.shownByApp) this.toast.error('Not saved', this.msg(e, 'Please try again.')); },
    });
  }

  private patch(id: string, p: Partial<Row>) { this.rows.update(list => list.map(x => x.id === id ? { ...x, ...p } : x)); }

  async done(): Promise<void> {
    const s = this.sheet();
    if (!s) return;
    const left = this.rows().filter(r => !r.status).length;
    const ok = await this.confirm.ask({
      title: `Finish the ${this.trip()} bus?`,
      message: left ? `${left} ${left === 1 ? 'child is' : 'children are'} not marked. They will be marked not on the bus, and their families told.` : 'Every child is marked.',
      confirm: 'Done',
    });
    if (!ok) return;
    this.busy.set('done');
    this.api.post<any>(`/bus-attendance/${s.bus.id}/done`, { trip: this.trip() }).subscribe({
      next: (r) => {
        this.busy.set(null);
        const n = (r?.data ?? r)?.markedAbsent || 0;
        this.toast.success('Bus done', n ? `${n} marked not on the bus. Their families were told.` : 'Everyone was already marked.');
        this.open(s.bus.id);
      },
      error: (e) => { this.busy.set(null); if (!e?.shownByApp) this.toast.error('Not finished', this.msg(e, 'Please try again.')); },
    });
  }

  time(v: string | null): string {
    return v ? new Date(v).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';
  }
}
