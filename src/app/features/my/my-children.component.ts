import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon.component';
import { initials } from './my-class.store';
import { MY_STYLES } from './my-shared';

/** A parent's children, with quick links to each child's results, attendance and fees. */
@Component({
  selector: 'app-my-children',
  standalone: true,
  imports: [IconComponent, RouterLink],
  template: `
    <header class="mhead"><div><h1>My children</h1><p>Your children at this school</p></div></header>
    @if (loading()) { <div class="sk"></div> }
    @else if (!kids().length) {
      <div class="card empty"><span class="ei"><app-icon name="users" [size]="24" /></span><b>No children linked yet</b>Ask the school office to link your children to your account.</div>
    } @else {
      <div class="grid">
        @for (k of kids(); track k._id) {
          <article class="card child">
            <div class="kh"><span class="av">{{ ini(k.name) }}</span><div><b>{{ k.name }}</b><small class="muted">{{ k.class }}@if (k.section) { · Section {{ k.section }} }</small></div></div>
            <div class="nums">
              <span><b>{{ k.attendanceTaken === false ? '–' : k.attendance + '%' }}</b><small>{{ k.attendanceTaken === false ? 'No register yet' : 'Attendance (30 days)' }}</small></span>
              <span><b>{{ k.grade }}</b><small>Latest grade</small></span>
            </div>
            @if (bus()[k._id]; as b) {
              <div class="bus">
                <app-icon name="bus" [size]="16" />
                <div>
                  <b>{{ b.vehicleNumber }}@if (b.routeName) { · {{ b.routeName }} }</b>
                  <small>@if (b.assignment?.stop) { Stop: {{ b.assignment.stop }} · }@if (b.assignment?.pickupTime) { Pickup {{ b.assignment.pickupTime }} }@if (b.assignment?.dropTime) { · Drop {{ b.assignment.dropTime }} }</small>
                  @if (b.driver?.phone) { <small>Driver {{ b.driver.name }} · <a [href]="'tel:' + b.driver.phone">{{ b.driver.phone }}</a></small> }
                </div>
              </div>
            }
            <nav class="links">
              @if (can('result:view')) { <a [routerLink]="['/results']" [queryParams]="{ student: k._id }"><app-icon name="bar-chart" [size]="15" /> Results</a> }
              @if (can('attendance:view')) { <a [routerLink]="['/attendance']" [queryParams]="{ student: k._id }"><app-icon name="clipboard-check" [size]="15" /> Attendance</a> }
              @if (can('fee:view')) { <a [routerLink]="['/fees']" [queryParams]="{ student: k._id }"><app-icon name="credit-card" [size]="15" /> Fees</a> }
            </nav>
          </article>
        }
      </div>
    }
  `,
  styles: [MY_STYLES + `
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; }
    .child { display: flex; flex-direction: column; gap: 14px; }
    .kh { display: flex; align-items: center; gap: 12px; } .kh b { display: block; font-size: 16px; } .kh small { font-size: 13px; }
    .nums { display: flex; gap: 10px; } .nums span { flex: 1; padding: 10px 12px; border-radius: 12px; background: var(--bg-secondary); }
    .nums b { display: block; font-size: 20px; } .nums small { color: var(--text-muted); font-size: 12px; }
    .bus { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; border: 1px dashed var(--border); color: var(--text-secondary); }
    .bus b { display: block; color: var(--text-primary); font-size: 14px; } .bus small { display: block; font-size: 12.5px; } .bus a { color: var(--primary); }
    .links { display: flex; gap: 8px; flex-wrap: wrap; }
    .links a { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 10px; border: 1px solid var(--border); color: var(--text-primary); text-decoration: none; font-size: 13.5px; font-weight: 600; }
    .links a:hover { border-color: var(--primary); color: var(--primary); }
  `],
})
export class MyChildrenComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  kids = signal<any[]>([]);
  loading = signal(true);
  /** each child's school bus, if they use one */
  bus = signal<Record<string, any>>({});
  ini = initials;
  can(p: string) { return this.auth.hasPermission(p); }
  ngOnInit(): void {
    this.api.get<any>('/dashboard/parent').subscribe({
      next: (res) => {
        const d = res?.data ?? res;
        const kids = (d?.children || []).map((c: any) => ({ ...c, _id: c._id || c.id }));
        this.kids.set(kids); this.loading.set(false);
        for (const k of kids) {
          this.api.get<any>(`/transport/student/${k._id}`).subscribe({
            next: (r) => { const v = r?.data ?? r; if (v && v.vehicleNumber) this.bus.update((m) => ({ ...m, [k._id]: v })); },
            error: () => {},
          });
        }
      },
      error: () => this.loading.set(false),
    });
  }
}
