import { currencyStub } from '../../testing-currency.stub';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { EventListComponent } from './event-list.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

describe('EventListComponent', () => {
  let fixture: ComponentFixture<EventListComponent>;
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'delete']);
    api.get.and.callFake((path: string) => path === '/events'
      ? throwError(() => ({ error: { message: 'Events service unavailable' } }))
      : of({ data: [] }) as any);
    api.delete.and.returnValue(of({}) as any);

    const auth = {
      userRole: () => 'principal',
      userPermissions: () => ['event:create', 'event:update'],
      hasPermission: () => true,
    };
    const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

    await TestBed.configureTestingModule({
      imports: [EventListComponent, TranslateModule.forRoot()],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        currencyStub(),
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { queryParams: of({}) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EventListComponent);
    fixture.detectChanges();
  });

  it('surfaces event-load failures instead of substituting demo records', () => {
    fixture.detectChanges();

    expect(api.get).toHaveBeenCalledWith('/events', {});
    expect(fixture.componentInstance.events()).toEqual([]);
    expect(fixture.componentInstance.loadError()).toBe('Events service unavailable');
    expect(fixture.nativeElement.textContent).toContain('Events service unavailable');
    expect(fixture.nativeElement.textContent).not.toContain('Annual Sports Day');
  });

  it('deletes a confirmed event through the API and reports success', () => {
    spyOn(window, 'confirm').and.returnValue(true);

    fixture.componentInstance.deleteEvent({
      _id: 'event-1',
      title: 'E2E event',
      type: 'academic',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
    });

    expect(api.delete).toHaveBeenCalledWith('/events/event-1');
    expect(TestBed.inject(ToastService).success).toHaveBeenCalledWith('Event deleted');
  });
});
