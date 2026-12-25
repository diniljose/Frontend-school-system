import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { StudentFormComponent } from './student-form.component';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';

describe('StudentFormComponent', () => {
  let fixture: ComponentFixture<StudentFormComponent>;
  let api: jasmine.SpyObj<ApiService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['get', 'post', 'patch']);
    api.get.and.returnValue(of({ data: [] } as any));
    api.post.and.returnValue(of({ data: { _id: 'student-id' } } as any));
    const toast = jasmine.createSpyObj<ToastService>('ToastService', [
      'success',
      'error',
      'warning',
    ]);

    await TestBed.configureTestingModule({
      imports: [StudentFormComponent],
      providers: [
        { provide: ApiService, useValue: api },
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { snapshot: { params: {} } } },
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StudentFormComponent);
    fixture.detectChanges();
  });

  it('sends contacts, guardian details, and admission date in supported fields', () => {
    const component = fixture.componentInstance;
    component.student = {
      firstName: 'E2E',
      lastName: 'Student',
      email: 'e2e.student@example.com',
      phone: '5550109000',
      guardianName: 'E2E Parent',
      guardianRelation: 'mother',
      guardianPhone: '5550109001',
      admissionDate: '2026-12-01',
    };
    component.selectedClass = 'class-id';
    component.selectedAcademicYear = 'year-id';

    component.onSubmit();

    expect(api.post).toHaveBeenCalledWith('/students', {
      firstName: 'E2E',
      lastName: 'Student',
      contact: {
        email: 'e2e.student@example.com',
        phone: '5550109000',
      },
      guardianName: 'E2E Parent',
      guardianRelation: 'mother',
      guardianPhone: '5550109001',
      admissionDate: '2026-12-01',
      currentClass: 'class-id',
      currentAcademicYear: 'year-id',
    });
    // the class and year go with the student; no separate enrolment request
    expect(api.post).toHaveBeenCalledTimes(1);
  });
});
