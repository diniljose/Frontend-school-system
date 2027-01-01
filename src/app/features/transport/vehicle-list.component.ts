import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { Transport } from '../../core/models';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { IconComponent } from '../../shared/components/icon.component';
import { ConfirmService } from '../../core/services/confirm.service';
@Component({
  selector: 'app-vehicle-list',
  standalone: true,
  imports: [IconComponent, CommonModule, RouterLink, TranslateModule, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div><h1>Transport</h1><p>Manage vehicles and routes</p></div>
      <div class="header-actions">
        <a routerLink="/transport/tracking" class="btn btn-secondary"><app-icon name="map" [size]="16" /> GPS Tracking</a>
        <a *appHasPermission="'transport:create'" routerLink="/transport/new" class="btn btn-primary"><app-icon name="plus" [size]="16" [stroke]="2.25" /> Add Vehicle</a>
      </div>
    </div>
    <div class="card">
      @if (loading()) {
        @for (i of [1,2,3]; track i) { <div class="skeleton" style="height:100px;margin-bottom:12px"></div> }
      } @else {
        <div class="vehicle-grid">
          @for (v of vehicles(); track v._id) {
            <div class="vehicle-card card">
              <div class="vehicle-header">
                <span class="vehicle-icon"><app-icon name="bus" [size]="18" /></span>
                <div>
                  <h3>{{ v.vehicleNumber }}</h3>
                  <p class="vehicle-route">{{ v.routeName || 'No route assigned' }}</p>
                </div>
                <span class="badge" [class]="v.status === 'active' ? 'badge-success' : 'badge-warning'">{{ v.status || 'Active' }}</span>
              </div>
              <div class="vehicle-meta">
                <span><app-icon name="user" [size]="13" /> {{ v.driver?.name || 'Unassigned' }}</span>
                <span><app-icon name="phone" [size]="13" /> {{ v.driver?.phone || '—' }}</span>
                <span><app-icon name="users" [size]="13" /> {{ v.capacity || 0 }} seats</span>
                <span><app-icon name="students" [size]="13" /> {{ v.assignedStudents?.length || 0 }} assigned</span>
              </div>
              <div class="vehicle-actions">
                <a *appHasPermission="'transport:view'" [routerLink]="['/transport', v._id, 'students']" class="btn btn-primary btn-sm">Manage students</a>
                <a *appHasPermission="'transport:update'" [routerLink]="['/transport', v._id]" class="btn btn-ghost btn-sm">Edit</a>
                <button *appHasPermission="'transport:delete'" class="btn btn-ghost btn-sm" style="color:var(--danger)" (click)="delete(v._id)">Delete</button>
              </div>
            </div>
          } @empty {
            <div class="empty-state">
              <app-icon name="bus" [size]="30" />
              <h3>No school vehicles yet</h3>
              <p>Add a bus or van with its driver and stops. Then assign students, and parents can see the pickup details.</p>
              <a *appHasPermission="'transport:create'" routerLink="/transport/new" class="btn btn-primary btn-sm"><app-icon name="plus" [size]="15" /> Add the first vehicle</a>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .empty-state { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; padding: 32px 16px; color: var(--text-secondary); } .empty-state h3 { margin: 4px 0 0; color: var(--text-primary); font-size: 16px; } .empty-state p { max-width: 420px; margin: 0 0 6px; font-size: 13px; }
    .header-actions { display: flex; gap: var(--space-3); }
    .vehicle-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: var(--space-4); }
    .vehicle-card { border: 1px solid var(--border); transition: var(--transition-fast); }
    .vehicle-card:hover { border-color: var(--primary); }
    .vehicle-header { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); }
    .vehicle-icon { font-size: 32px; }
    .vehicle-route { font-size: var(--text-sm); color: var(--text-secondary); }
    .vehicle-header .badge { margin-left: auto; }
    .vehicle-meta { display: flex; gap: var(--space-4); font-size: var(--text-sm); color: var(--text-secondary); margin-bottom: var(--space-3); flex-wrap: wrap; }
    .vehicle-actions { display: flex; gap: var(--space-2); }
    .empty-state { text-align: center; padding: var(--space-8); color: var(--text-tertiary); grid-column: 1 / -1; }
  `]
})
export class VehicleListComponent implements OnInit {
  private readonly confirmBox = inject(ConfirmService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  loading = signal(true);
  vehicles = signal<Transport[]>([]);

  ngOnInit(): void { this.load(); }
  load(): void {
    this.api.get<any>('/transport').subscribe({
      next: (res) => {
        const data = res?.data?.items || res?.data?.data || res?.data || res;
        this.vehicles.set(Array.isArray(data) ? data : []);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.toast.error(err?.error?.message || 'Could not load transport routes.');
      },
    });
  }
  async delete(id: string): Promise<void> {
    if (!(await this.confirmBox.ask({ title: 'Delete this vehicle?', danger: true, confirm: 'Delete' }))) return;
    this.api.delete(`/transport/${id}`).subscribe({
      next: () => { this.toast.success('Deleted'); this.load(); },
      error: (err) => this.toast.error(err?.error?.message || 'Could not delete this route. Remove its students first.'),
    });
  }
}
