import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { IconComponent } from '../../shared/components/icon.component';
interface VehicleFormData {
  _id?: string;
  vehicleNumber: string;
  vehicleType: string;
  capacity: number | null;
  routeName: string;
  driver: {
    name: string;
    phone: string;
    licenseNumber: string;
  };
}

@Component({
  selector: 'app-vehicle-form',
  standalone: true,
  imports: [IconComponent, CommonModule, FormsModule, RouterLink, HasPermissionDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ isEdit() ? 'Edit Vehicle' : 'Add Vehicle' }}</h1></div>
      <a routerLink="/transport" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
    </div>
    <form #vehicleForm="ngForm" (ngSubmit)="onSubmit(vehicleForm)" class="form-card card" style="max-width:800px" novalidate>
      <h3 class="section-title" style="border-top:none;padding-top:0;margin-top:0">Vehicle Details</h3>
      <div class="grid grid-3">
        <div class="form-group"><label>Vehicle Number *</label><input type="text" class="form-input" [(ngModel)]="vehicle.vehicleNumber" name="vehicleNumber" required /></div>
        <div class="form-group">
          <label>Vehicle Type *</label>
          <select class="form-input" [(ngModel)]="vehicle.vehicleType" name="vehicleType" required>
            <option value="bus">Bus</option>
            <option value="van">Van</option>
            <option value="minibus">Minibus</option>
          </select>
        </div>
        <div class="form-group"><label>Capacity *</label><input type="number" class="form-input" [(ngModel)]="vehicle.capacity" name="capacity" required min="1" step="1" /></div>
        <div class="form-group"><label>Route Name *</label><input type="text" class="form-input" [(ngModel)]="vehicle.routeName" name="routeName" required /></div>
      </div>
      <h3 class="section-title">Driver Information</h3>
      <div class="grid grid-3">
        <div class="form-group"><label>Driver Name</label><input type="text" class="form-input" [(ngModel)]="vehicle.driver.name" name="driverName" /></div>
        <div class="form-group"><label>Driver Phone</label><input type="tel" class="form-input" [(ngModel)]="vehicle.driver.phone" name="driverPhone" /></div>
        <div class="form-group"><label>License Number</label><input type="text" class="form-input" [(ngModel)]="vehicle.driver.licenseNumber" name="licenseNumber" /></div>
      </div>
      <div class="form-actions">
        <a routerLink="/transport" class="btn btn-secondary">Cancel</a>
        <button *appHasPermission="isEdit() ? 'transport:update' : 'transport:create'" type="submit" class="btn btn-primary" [disabled]="saving()">{{ isEdit() ? 'Update' : 'Create' }}</button>
      </div>
    </form>
  `,
  styles: [`
    .section-title { font-size: var(--text-lg); font-weight: 600; margin-top: var(--space-6); margin-bottom: var(--space-4); padding-top: var(--space-4); border-top: 1px solid var(--border); }
    .form-actions { display: flex; justify-content: flex-end; gap: var(--space-3); margin-top: var(--space-6); padding-top: var(--space-4); border-top: 1px solid var(--border); }
  `]
})
export class VehicleFormComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  isEdit = signal(false);
  saving = signal(false);
  vehicle: VehicleFormData = this.emptyVehicle();

  ngOnInit(): void {
    const id = this.route.snapshot.params['id'];
    if (id) {
      this.isEdit.set(true);
      this.api.get<VehicleFormData>(`/transport/${id}`).subscribe({
        next: (response) => {
          const vehicle = response.data;
          this.vehicle = {
            _id: vehicle._id,
            vehicleNumber: vehicle.vehicleNumber || '',
            vehicleType: vehicle.vehicleType || '',
            capacity: vehicle.capacity ?? null,
            routeName: vehicle.routeName || '',
            driver: {
              name: vehicle.driver?.name || '',
              phone: vehicle.driver?.phone || '',
              licenseNumber: vehicle.driver?.licenseNumber || '',
            },
          };
        },
        error: () => this.toast.error('Failed to load vehicle details'),
      });
    }
  }

  onSubmit(form: NgForm): void {
    if (form.invalid) {
      form.control.markAllAsTouched();
      this.toast.error('Complete all required vehicle details');
      return;
    }

    const vehicleNumber = this.vehicle.vehicleNumber.trim();
    const vehicleType = this.vehicle.vehicleType.trim();
    const routeName = this.vehicle.routeName.trim();
    if (!vehicleNumber || !vehicleType || !routeName || !this.vehicle.capacity || this.vehicle.capacity < 1) {
      this.toast.error('Complete all required vehicle details');
      return;
    }

    const driver = {
      name: this.vehicle.driver.name.trim(),
      phone: this.vehicle.driver.phone.trim(),
      licenseNumber: this.vehicle.driver.licenseNumber.trim(),
    };
    const hasDriverDetails = Object.values(driver).some(Boolean);
    if (hasDriverDetails && Object.values(driver).some((value) => !value)) {
      this.toast.error('Complete all driver details or leave them blank');
      return;
    }

    const payload = {
      vehicleNumber,
      vehicleType,
      capacity: Number(this.vehicle.capacity),
      routeName,
      ...(hasDriverDetails ? { driver } : {}),
    };
    if (this.isEdit() && !this.vehicle._id) {
      this.toast.error('Vehicle details could not be loaded');
      return;
    }

    this.saving.set(true);
    const obs = this.isEdit()
      ? this.api.put(`/transport/${this.vehicle._id}`, payload)
      : this.api.post('/transport', payload);
    obs.subscribe({
      next: () => { this.toast.success(this.isEdit() ? 'Updated' : 'Created'); this.router.navigate(['/transport']); },
      error: () => { this.saving.set(false); this.toast.error('Failed'); }
    });
  }

  private emptyVehicle(): VehicleFormData {
    return {
      vehicleNumber: '',
      vehicleType: 'bus',
      capacity: null,
      routeName: '',
      driver: { name: '', phone: '', licenseNumber: '' },
    };
  }
}
