import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TranslateModule } from '@ngx-translate/core';
import { AcademicYearListComponent } from './academic-year-list.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { AcademicYear } from '../../core/models';

describe('AcademicYearListComponent', () => {
  let fixture: ComponentFixture<AcademicYearListComponent>;
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'patch']);
    api.get.and.returnValue(of({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: { items: [] },
    }));
    api.post.and.returnValue(of({
      success: true,
      statusCode: 201,
      message: 'ok',
      data: {},
    }));
    api.patch.and.returnValue(of({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {},
    }));

    const auth = jasmine.createSpyObj<AuthService>('AuthService', ['school']);
    auth.school.and.returnValue(null);
    const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

    await TestBed.configureTestingModule({
      imports: [AcademicYearListComponent, TranslateModule.forRoot()],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AcademicYearListComponent);
  });

  it('uses the quick-create API for a year-only academic year', () => {
    const component = fixture.componentInstance;
    component.openCreateForm();
    component.form.name = '2027–28';
    component.form.startYear = 2027;
    component.form.endYear = 2028;
    component.form.isCurrent = true;

    component.onSubmit();

    expect(api.post).toHaveBeenCalledOnceWith('/academic-years/quick-create', {
      name: '2027–28',
      isCurrent: true,
      startYear: 2027,
      endYear: 2028,
    });
  });

  it('sends valid ISO dates and no UI-only precision field for month ranges', () => {
    const component = fixture.componentInstance;
    component.openCreateForm();
    component.form.name = '2027-28';
    component.form.startYear = 2027;
    component.form.endYear = 2028;
    component.form.datePrecision = 'month';
    component.form.startDate = '2027-08';
    component.form.endDate = '2028-06';

    component.onSubmit();

    expect(api.post).toHaveBeenCalledOnceWith('/academic-years', {
      name: '2027-28',
      isCurrent: false,
      startDate: '2027-08-01T00:00:00.000Z',
      endDate: '2028-06-30T00:00:00.000Z',
    });
  });

  it('keeps year-only dates when editing and changing the starting year', () => {
    const component = fixture.componentInstance;
    const year: AcademicYear = {
      _id: 'year-id',
      name: '2025-26',
      startDate: '2025-01-01T00:00:00.000Z',
      endDate: '2026-01-01T00:00:00.000Z',
      isCurrent: false,
    };
    component.edit(year);
    component.form.startYear = 2026;
    component.onStartYearChange(2026);

    component.onSubmit();

    expect(api.patch).toHaveBeenCalledOnceWith('/academic-years/year-id', {
      name: '2026–27',
      isCurrent: false,
      startDate: '2026-01-01T00:00:00.000Z',
      endDate: '2027-01-01T00:00:00.000Z',
    });
  });
});
