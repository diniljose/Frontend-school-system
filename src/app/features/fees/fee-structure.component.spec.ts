import { currencyStub } from '../../testing-currency.stub';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { FeeStructureComponent } from './fee-structure.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { BillingCycle, FeeStructure } from '../../core/models';

describe('FeeStructureComponent', () => {
  let fixture: ComponentFixture<FeeStructureComponent>;
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'patch']);
    api.get.and.returnValue(of({ data: [] }) as any);
    api.post.and.returnValue(of({}) as any);
    api.patch.and.returnValue(of({}) as any);

    const auth = {
      userRole: () => 'principal',
      userPermissions: () => ['fee:create', 'fee:update'],
      hasPermission: () => true,
    };
    const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning']);

    await TestBed.configureTestingModule({
      imports: [FeeStructureComponent, TranslateModule.forRoot()],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        currencyStub(),
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FeeStructureComponent);
    fixture.detectChanges();
  });

  it('updates editable fields without sending immutable academic placement fields', () => {
    const component = fixture.componentInstance;
    const structure: FeeStructure = {
      _id: 'structure-1',
      academicYear: 'year-1',
      class: 'class-1',
      section: 'QA',
      name: 'E2E fee structure',
      billingCycle: BillingCycle.QUARTERLY,
      components: [{ name: 'Tuition', amount: 2500 }],
      totalAmount: 2500,
      isActive: true,
      description: 'Original description',
    };

    component.editingStructure.set(structure);
    component.form = {
      name: structure.name,
      academicYear: 'year-1',
      class: 'class-1',
      section: 'QA',
      billingCycle: structure.billingCycle,
      splitOption: 'no_split',
      dueDay: 10,
      lateFeePenalty: 5,
      components: structure.components,
      description: 'Updated description',
    };
    component.saveStructure();

    expect(api.patch).toHaveBeenCalledWith('/fees/structures/structure-1', jasmine.objectContaining({
      name: 'E2E fee structure',
      billingCycle: 'quarterly',
      description: 'Updated description',
    }));
    const updatePayload = api.patch.calls.mostRecent().args[1];
    expect(updatePayload.academicYear).toBeUndefined();
    expect(updatePayload.class).toBeUndefined();
    expect(updatePayload.section).toBeUndefined();
  });

  it('describes the selected period when generating less than a full year', () => {
    const component = fixture.componentInstance;
    component.generateForm = {
      ...component.generateForm,
      periodType: 'quarterly',
      periodNumber: 2,
      year: 2027,
      generateAllPeriods: false,
    };
    component.periodOptions.set([
      { value: 1, label: 'Q1 (Jan-Mar)' },
      { value: 2, label: 'Q2 (Apr-Jun)' },
    ]);

    expect(component.getGenerateAllDescription()).toBe('Will generate fees for Q2 (Apr-Jun) 2027');
  });
});
