import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { VehicleFormComponent } from './vehicle-form.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

describe('VehicleFormComponent', () => {
  let fixture: ComponentFixture<VehicleFormComponent>;
  let api: jasmine.SpyObj<ApiService>;
  let toast: jasmine.SpyObj<ToastService>;
  const route = { snapshot: { params: {} as Record<string, string> } };

  beforeEach(async () => {
    route.snapshot.params = {};
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'put']);
    api.get.and.returnValue(of({ data: {} }) as any);
    api.post.and.returnValue(of({}) as any);
    api.put.and.returnValue(of({}) as any);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

    const auth = {
      userRole: () => 'principal',
      userPermissions: () => ['transport:create', 'transport:update'],
      hasPermission: () => true,
    };

    await TestBed.configureTestingModule({
      imports: [VehicleFormComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: route },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VehicleFormComponent);
    fixture.detectChanges();
  });

  it('does not send an invalid empty form to the API', () => {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(api.post).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Complete all required vehicle details');
    expect(fixture.componentInstance.saving()).toBeFalse();
  });

  it('creates a vehicle with required API fields and nested driver data', async () => {
    fixture.componentInstance.vehicle = {
      vehicleNumber: 'E2E-QA-VEH-001',
      vehicleType: 'bus',
      capacity: 20,
      routeName: 'E2E Route QA',
      driver: {
        name: 'E2E Driver QA',
        phone: '9999999999',
        licenseNumber: 'E2E-LIC-001',
      },
    };
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(api.post).toHaveBeenCalledWith('/transport', {
      vehicleNumber: 'E2E-QA-VEH-001',
      vehicleType: 'bus',
      capacity: 20,
      routeName: 'E2E Route QA',
      driver: {
        name: 'E2E Driver QA',
        phone: '9999999999',
        licenseNumber: 'E2E-LIC-001',
      },
    });
  });

  it('requires complete driver details when any driver field is entered', async () => {
    fixture.componentInstance.vehicle = {
      vehicleNumber: 'E2E-QA-VEH-002',
      vehicleType: 'van',
      capacity: 8,
      routeName: 'E2E Route QA',
      driver: { name: 'E2E Driver QA', phone: '', licenseNumber: '' },
    };
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(api.post).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Complete all driver details or leave them blank');
  });

  it('updates vehicles through the backend PUT endpoint without sending read-only fields', async () => {
    fixture.componentInstance.isEdit.set(true);
    fixture.componentInstance.vehicle = {
      _id: 'vehicle-1',
      vehicleNumber: 'E2E-QA-VEH-001',
      vehicleType: 'bus',
      capacity: 20,
      routeName: 'E2E Route QA Revised',
      driver: { name: '', phone: '', licenseNumber: '' },
    };
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(api.put).toHaveBeenCalledWith('/transport/vehicle-1', {
      vehicleNumber: 'E2E-QA-VEH-001',
      vehicleType: 'bus',
      capacity: 20,
      routeName: 'E2E Route QA Revised',
    });
    expect(api.post).not.toHaveBeenCalled();
  });
});
