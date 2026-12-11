import { currencyStub } from '../../testing-currency.stub';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { FeeListComponent } from './fee-list.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { Fee, FeeStatus } from '../../core/models';

describe('FeeListComponent', () => {
  let fixture: ComponentFixture<FeeListComponent>;
  let api: jasmine.SpyObj<ApiService>;
  let toast: jasmine.SpyObj<ToastService>;
  const fee: Fee = {
    _id: 'fee-1',
    student: 'student-1',
    totalAmount: 2850.75,
    netAmount: 2850.75,
    paidAmount: 0,
    balanceAmount: 2850.75,
    status: FeeStatus.PENDING,
  };

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post']);
    api.get.and.callFake((path: string) => path === '/fees'
      ? of({ data: { items: [fee], totalPages: 1 } }) as any
      : of({ data: [] }) as any);
    api.post.and.returnValue(of({}) as any);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

    const auth = {
      userRole: () => 'principal',
      userPermissions: () => ['fee:update'],
      hasPermission: () => true,
    };

    await TestBed.configureTestingModule({
      imports: [FeeListComponent, TranslateModule.forRoot()],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        currencyStub(),
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { queryParams: of({}) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FeeListComponent);
    fixture.detectChanges();
  });

  it('uses the server balanceAmount for summaries, due display, and payment defaults', () => {
    const component = fixture.componentInstance;

    expect(component.summary().pending).toBe(2850.75);
    expect(fixture.nativeElement.textContent).toContain('₹2,850.75');

    component.openPaymentModal(fee);
    fixture.detectChanges();

    expect(component.payment.amount).toBe(2850.75);
    expect(fixture.nativeElement.textContent).toContain('Due Amount:₹2,850.75');
  });

  it('blocks payments above the remaining balance before sending a request', () => {
    const component = fixture.componentInstance;
    component.selectedFee.set(fee);
    component.payment = { amount: 2850.76, method: 'cash' };

    component.submitPayment();

    expect(api.post).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'Payment amount must be greater than zero and cannot exceed the remaining balance',
    );
  });

  it('sends a valid partial payment using the selected payment method', () => {
    const component = fixture.componentInstance;
    component.selectedFee.set(fee);
    component.payment = {
      amount: 1000.25,
      method: 'upi',
      transactionId: 'E2E-UPI-REF-001',
      remarks: 'Synthetic partial payment',
    };

    component.submitPayment();

    expect(api.post).toHaveBeenCalledWith('/fees/fee-1/payment', jasmine.objectContaining({
      amount: 1000.25,
      method: 'upi',
      transactionId: 'E2E-UPI-REF-001',
    }));
  });

  it('renders payment date and method from the backend payment shape', () => {
    const component = fixture.componentInstance;
    component.viewDetails({
      ...fee,
      payments: [{
        amount: 1000.25,
        date: '2026-12-08T21:38:12.539Z',
        method: 'upi',
        transactionId: 'E2E-UPI-REF-001',
      }],
    });
    fixture.detectChanges();

    const headings = Array.from(
      fixture.nativeElement.querySelectorAll('h4') as NodeListOf<HTMLHeadingElement>,
    );
    const paymentHistory = headings.find((heading) => heading.textContent?.trim() === 'Payment History');
    const paymentCells = paymentHistory?.nextElementSibling?.querySelectorAll('tbody tr td');

    expect(paymentCells?.[0].textContent?.trim()).not.toBe('');
    expect(paymentCells?.[1].textContent?.trim()).toBe('upi');
    expect(paymentCells?.[3].textContent?.trim()).toBe('E2E-UPI-REF-001');
  });
});
