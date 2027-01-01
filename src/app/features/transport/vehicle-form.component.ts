import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

import { IconComponent } from '../../shared/components/icon.component';
/** 6 to 15 digits; spaces, + - ( ) are fine (same rule as the server) */
const phoneOk = (p: string) => /^\+?[\d\s\-().]*$/.test(p || '') && String(p || '').replace(/\D/g, '').length >= 6 && String(p || '').replace(/\D/g, '').length <= 15;

interface Stop { name: string; pickupTime: string; dropTime: string; order?: number; latitude?: number; longitude?: number; }

interface VehicleFormData {
  _id?: string;
  stops: Stop[];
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
      <div>
        <h1>{{ isEdit() ? 'Edit vehicle' : 'Add vehicle' }}</h1>
        <p class="sub">A school bus or van, its driver, and the stops it makes.</p>
      </div>
      <a routerLink="/transport" class="btn btn-secondary"><app-icon name="chevron-left" [size]="16" /> Back</a>
    </div>
    <form #vehicleForm="ngForm" (ngSubmit)="onSubmit(vehicleForm)" class="form-card card" style="max-width:860px" novalidate>
      <h3 class="section-title first">Vehicle</h3>
      <div class="grid grid-2">
        <div class="form-group">
          <label for="vn">Vehicle number *</label>
          <input id="vn" type="text" class="form-input" [class.invalid]="err('vehicleNumber')" [(ngModel)]="vehicle.vehicleNumber" name="vehicleNumber" placeholder="e.g. KL-07-AB-1234" maxlength="20" />
          @if (err('vehicleNumber'); as m) { <small class="field-error">{{ m }}</small> }
        </div>
        <div class="form-group">
          <label for="vt">Type *</label>
          <select id="vt" class="form-input" [(ngModel)]="vehicle.vehicleType" name="vehicleType">
            <option value="bus">Bus</option>
            <option value="minibus">Minibus</option>
            <option value="van">Van</option>
          </select>
        </div>
        <div class="form-group">
          <label for="cap">Seats *</label>
          <input id="cap" type="number" class="form-input" [class.invalid]="err('capacity')" [(ngModel)]="vehicle.capacity" name="capacity" min="1" max="100" step="1" placeholder="e.g. 40" />
          @if (err('capacity'); as m) { <small class="field-error">{{ m }}</small> } @else { <small class="hint">Students you can assign to it</small> }
        </div>
        <div class="form-group">
          <label for="rn">Route name *</label>
          <input id="rn" type="text" class="form-input" [class.invalid]="err('routeName')" [(ngModel)]="vehicle.routeName" name="routeName" placeholder="e.g. Route 1 · Town to school" maxlength="60" />
          @if (err('routeName'); as m) { <small class="field-error">{{ m }}</small> }
        </div>
      </div>

      <h3 class="section-title">Stops</h3>
      <p class="hint block">In the order the vehicle reaches them in the morning. Parents see their child's stop and times.</p>
      @for (st of vehicle.stops; track $index; let i = $index) {
        <div class="stop-row">
          <span class="stop-no">{{ i + 1 }}</span>
          <input class="form-input" [class.invalid]="tried() && !st.name.trim()" [(ngModel)]="st.name" [name]="'stopName' + i" placeholder="Stop name, e.g. Church junction" [attr.aria-label]="'Stop ' + (i + 1) + ' name'" maxlength="60" />
          <label class="tlabel">Pickup<input type="time" class="form-input" [(ngModel)]="st.pickupTime" [name]="'pick' + i" /></label>
          <label class="tlabel">Drop<input type="time" class="form-input" [(ngModel)]="st.dropTime" [name]="'drop' + i" /></label>
          <button type="button" class="btn btn-ghost btn-sm" (click)="removeStop(i)" [attr.aria-label]="'Remove stop ' + (i + 1)" title="Remove stop"><app-icon name="trash" [size]="15" /></button>
        </div>
      }
      @if (stopProblem(); as m) { <small class="field-error block">{{ m }}</small> }
      <button type="button" class="btn btn-secondary btn-sm" (click)="addStop()"><app-icon name="plus" [size]="15" /> Add a stop</button>

      <h3 class="section-title">Driver <span class="opt">(optional)</span></h3>
      <p class="hint block">Fill in all three, or leave them all empty for now.</p>
      <div class="grid grid-3">
        <div class="form-group">
          <label for="dn">Name</label>
          <input id="dn" type="text" class="form-input" [class.invalid]="err('driverName')" [(ngModel)]="vehicle.driver.name" name="driverName" maxlength="60" />
          @if (err('driverName'); as m) { <small class="field-error">{{ m }}</small> }
        </div>
        <div class="form-group">
          <label for="dp">Phone</label>
          <input id="dp" type="tel" class="form-input" [class.invalid]="err('driverPhone')" [(ngModel)]="vehicle.driver.phone" name="driverPhone" placeholder="e.g. 98765 43210" />
          @if (err('driverPhone'); as m) { <small class="field-error">{{ m }}</small> }
        </div>
        <div class="form-group">
          <label for="dl">Licence number</label>
          <input id="dl" type="text" class="form-input" [class.invalid]="err('licenseNumber')" [(ngModel)]="vehicle.driver.licenseNumber" name="licenseNumber" maxlength="30" />
          @if (err('licenseNumber'); as m) { <small class="field-error">{{ m }}</small> }
        </div>
      </div>

      <div class="form-actions">
        <a routerLink="/transport" class="btn btn-secondary">Cancel</a>
        <button *appHasPermission="isEdit() ? 'transport:update' : 'transport:create'" type="submit" class="btn btn-primary" [disabled]="saving()">
          @if (saving()) { <span class="loader-sm"></span> } {{ isEdit() ? 'Save changes' : 'Add vehicle' }}
        </button>
      </div>
    </form>
  `,
  styles: [`
    .sub { color: var(--text-secondary); font-size: var(--text-sm); margin-top: 2px; }
    .section-title { font-size: var(--text-lg); font-weight: 600; margin-top: var(--space-6); margin-bottom: var(--space-3); padding-top: var(--space-4); border-top: 1px solid var(--border); }
    .section-title.first { border-top: none; padding-top: 0; margin-top: 0; }
    .opt { font-weight: 400; font-size: 13px; color: var(--text-muted); }
    .hint { font-size: 12px; color: var(--text-muted); } .hint.block, .field-error.block { display: block; margin: -4px 0 10px; }
    .stop-row { display: grid; grid-template-columns: 26px 1fr auto auto auto; gap: 8px; align-items: end; margin-bottom: 8px; }
    .stop-no { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--bg-muted); font-size: 12px; font-weight: 700; margin-bottom: 6px; }
    .tlabel { display: flex; flex-direction: column; font-size: 11px; color: var(--text-muted); gap: 2px; } .tlabel .form-input { width: 118px; }
    @media (max-width: 640px) { .stop-row { grid-template-columns: 26px 1fr 1fr auto; } .stop-row > .form-input { grid-column: 2 / 5; } .tlabel .form-input { width: 100%; } }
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
            stops: [...((vehicle as any).stops || [])].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0)).map((x: any) => ({ name: x.name || '', pickupTime: x.pickupTime || '', dropTime: x.dropTime || '', latitude: x.latitude, longitude: x.longitude })),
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

  readonly tried = signal(false);

  /** the message for one box, shown after the first try to save */
  err(field: string): string {
    if (!this.tried()) return '';
    const v = this.vehicle, d = v.driver;
    const anyDriver = !!(d.name.trim() || d.phone.trim() || d.licenseNumber.trim());
    switch (field) {
      case 'vehicleNumber': return v.vehicleNumber.trim() ? '' : 'Enter the number plate';
      case 'routeName': return v.routeName.trim() ? '' : 'Give the route a name';
      case 'capacity': return !v.capacity ? 'Enter the number of seats' : (v.capacity < 1 || v.capacity > 100 || !Number.isInteger(+v.capacity)) ? 'Use a whole number from 1 to 100' : '';
      case 'driverName': return anyDriver && !d.name.trim() ? 'Add the driver name too' : '';
      case 'driverPhone': return anyDriver && !d.phone.trim() ? 'Add the driver phone too' : (d.phone.trim() && !phoneOk(d.phone)) ? 'Use 6 to 15 digits' : '';
      case 'licenseNumber': return anyDriver && !d.licenseNumber.trim() ? 'Add the licence number too' : '';
    }
    return '';
  }

  stopProblem(): string {
    if (!this.tried()) return '';
    const stops = this.vehicle.stops;
    if (stops.some(x => !x.name.trim())) return 'Each stop needs a name, or remove the empty one.';
    const names = stops.map(x => x.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) return 'Two stops have the same name.';
    for (let i = 1; i < stops.length; i++) {
      if (stops[i].pickupTime && stops[i - 1].pickupTime && stops[i].pickupTime < stops[i - 1].pickupTime) return `Stop ${i + 1} is picked up before stop ${i}. Put them in morning order.`;
    }
    return '';
  }

  addStop(): void { this.vehicle.stops.push({ name: '', pickupTime: '', dropTime: '' }); }
  removeStop(i: number): void { this.vehicle.stops.splice(i, 1); }

  onSubmit(form: NgForm): void {
    this.tried.set(true);
    const fields = ['vehicleNumber', 'capacity', 'routeName', 'driverName', 'driverPhone', 'licenseNumber'];
    const bad = fields.filter(f => this.err(f));
    if (bad.length || this.stopProblem()) {
      this.toast.error('Check the boxes marked in red');
      setTimeout(() => (document.querySelector('.form-input.invalid') as HTMLElement | null)?.focus(), 0);
      return;
    }
    const vehicleNumber = this.vehicle.vehicleNumber.trim().toUpperCase();
    const vehicleType = this.vehicle.vehicleType.trim();
    const routeName = this.vehicle.routeName.trim();
    const driver = {
      name: this.vehicle.driver.name.trim(),
      phone: this.vehicle.driver.phone.trim(),
      licenseNumber: this.vehicle.driver.licenseNumber.trim(),
    };
    const hasDriverDetails = Object.values(driver).some(Boolean);
    const stops = this.vehicle.stops.map((x, i) => ({ name: x.name.trim(), pickupTime: x.pickupTime || '', dropTime: x.dropTime || '', order: i + 1, ...(x.latitude != null ? { latitude: x.latitude, longitude: x.longitude } : {}) }));

    const payload = {
      vehicleNumber,
      vehicleType,
      capacity: Number(this.vehicle.capacity),
      routeName,
      stops,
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
      next: () => { this.toast.success(this.isEdit() ? 'Vehicle saved' : `${vehicleNumber} added`); this.router.navigate(['/transport']); },
      error: (e) => { this.saving.set(false); const m = e?.error?.message; this.toast.error('Could not save the vehicle', Array.isArray(m) ? m[0] : (m || 'Please try again.')); }
    });
  }

  private emptyVehicle(): VehicleFormData {
    return {
      vehicleNumber: '',
      vehicleType: 'bus',
      capacity: null,
      routeName: '',
      stops: [],
      driver: { name: '', phone: '', licenseNumber: '' },
    };
  }
}
