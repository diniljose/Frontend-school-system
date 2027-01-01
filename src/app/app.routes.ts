import { Routes } from '@angular/router';
import { authGuard, choosePasswordGuard, guestGuard, moduleGuard, permissionGuard, roleGuard } from './core/guards';
import { UserRole } from './core/models';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './core/services/auth.service';

/** The software owner has no school dashboard: send them to the platform overview. */
const schoolOnly = () => (inject(AuthService).userRole() === UserRole.PLATFORM_ADMIN ? inject(Router).parseUrl('/platform') : true);
const platformOnly = roleGuard(UserRole.PLATFORM_ADMIN);
/** Students and parents get their own simple pages (only their own class and family) at the same addresses. */
const familyOnly = () => inject(AuthService).isFamily();
/** A parent opening a child's staff profile goes to their own My children page instead. Staff are not affected. */
const familyToChildren = () => (inject(AuthService).isFamily() ? inject(Router).parseUrl('/students') : true);

export const routes: Routes = [
  // ── public: home page, school sign-up, tuition marketplace ──
  { path: '', pathMatch: 'full', loadComponent: () => import('./features/public/home.component').then(m => m.HomeComponent) },
  { path: 'login', redirectTo: '/auth/login', pathMatch: 'full' },
  { path: 'signup', loadComponent: () => import('./features/public/signup.component').then(m => m.SignupComponent) },
  { path: 'learn', loadComponent: () => import('./features/learn/learn-browse.component').then(m => m.LearnBrowseComponent) },
  { path: 'learn/course/:id', loadComponent: () => import('./features/learn/learn-course.component').then(m => m.LearnCourseComponent) },
  { path: 'learn/tutor/:id', loadComponent: () => import('./features/learn/learn-tutor.component').then(m => m.LearnTutorComponent) },
  { path: 'learn/join', loadComponent: () => import('./features/learn/learn-auth.component').then(m => m.LearnAuthComponent) },
  { path: 'learn/login', loadComponent: () => import('./features/learn/learn-auth.component').then(m => m.LearnAuthComponent) },
  { path: 'learn/me', loadComponent: () => import('./features/learn/learn-me.component').then(m => m.LearnMeComponent) },
  { path: 'choose-password', canActivate: [choosePasswordGuard], loadComponent: () => import('./features/auth/choose-password.component').then(m => m.ChoosePasswordComponent) },
  {
    path: 'auth',
    canActivate: [guestGuard],
    loadComponent: () => import('./shared/layouts/auth-layout.component').then(m => m.AuthLayoutComponent),
    children: [
      { path: '', redirectTo: 'login', pathMatch: 'full' },
      { path: 'login', loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
      { path: 'register', redirectTo: '/signup', pathMatch: 'full' },
      { path: 'register-student', loadComponent: () => import('./features/auth/student-register.component').then(m => m.StudentRegisterComponent) },
      { path: 'register-teacher', loadComponent: () => import('./features/auth/teacher-register.component').then(m => m.TeacherRegisterComponent) },
      { path: 'forgot-password', loadComponent: () => import('./features/auth/forgot-password.component').then(m => m.ForgotPasswordComponent) },
      { path: 'pending-approval', loadComponent: () => import('./features/auth/pending-approval.component').then(m => m.PendingApprovalComponent) },
    ]
  },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [moduleGuard],
    loadComponent: () => import('./shared/layouts/main-layout.component').then(m => m.MainLayoutComponent),
    children: [
      { path: 'dashboard', loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent), canActivate: [schoolOnly, permissionGuard('dashboard:view')] },
      // ── platform admin (software owner) ──
      { path: 'platform', loadComponent: () => import('./features/platform/platform-overview.component').then(m => m.PlatformOverviewComponent), canActivate: [platformOnly] },
      { path: 'platform/schools', loadComponent: () => import('./features/platform/platform-schools.component').then(m => m.PlatformSchoolsComponent), canActivate: [platformOnly] },
      { path: 'platform/billing', loadComponent: () => import('./features/platform/platform-billing.component').then(m => m.PlatformBillingComponent), canActivate: [platformOnly] },
      { path: 'platform/plans', loadComponent: () => import('./features/platform/platform-plans.component').then(m => m.PlatformPlansComponent), canActivate: [platformOnly] },
      { path: 'platform/settings', loadComponent: () => import('./features/platform/platform-settings.component').then(m => m.PlatformSettingsComponent), canActivate: [platformOnly] },
      { path: 'platform/tuition', loadComponent: () => import('./features/platform/platform-tuition.component').then(m => m.PlatformTuitionComponent), canActivate: [platformOnly] },
      { path: 'settings/plan', loadComponent: () => import('./features/settings/my-plan.component').then(m => m.MyPlanComponent), canActivate: [schoolOnly, permissionGuard('settings:view')] },
      { path: 'schools', redirectTo: '/platform/schools', pathMatch: 'full' },
      { path: 'schools/pending', redirectTo: '/platform/schools?tab=pending', pathMatch: 'full' },
      { path: 'schools/new', loadComponent: () => import('./features/schools/school-form.component').then(m => m.SchoolFormComponent), canActivate: [roleGuard(UserRole.PLATFORM_ADMIN)] },
      { path: 'schools/:id', loadComponent: () => import('./features/schools/school-form.component').then(m => m.SchoolFormComponent), canActivate: [roleGuard(UserRole.PLATFORM_ADMIN)] },
      { path: 'users', loadComponent: () => import('./features/users/user-list.component').then(m => m.UserListComponent), canActivate: [permissionGuard('user:view')] },
      { path: 'users/new', loadComponent: () => import('./features/users/user-form.component').then(m => m.UserFormComponent), canActivate: [permissionGuard('user:create')] },
      { path: 'users/:id', loadComponent: () => import('./features/users/user-form.component').then(m => m.UserFormComponent), canActivate: [permissionGuard('user:view'), permissionGuard('user:update')] },
      { path: 'academic-years', loadComponent: () => import('./features/academic-years/academic-year-list.component').then(m => m.AcademicYearListComponent), canActivate: [permissionGuard('academic-year:view')] },
      { path: 'classes', loadComponent: () => import('./features/classes/class-list.component').then(m => m.ClassListComponent), canActivate: [permissionGuard('class:view')] },
      { path: 'classes/new', loadComponent: () => import('./features/classes/class-form.component').then(m => m.ClassFormComponent), canActivate: [permissionGuard('class:create')] },
      { path: 'classes/:id', loadComponent: () => import('./features/classes/class-form.component').then(m => m.ClassFormComponent), canActivate: [permissionGuard('class:view'), permissionGuard('class:update')] },
      { path: 'subjects', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-subjects.component').then(m => m.MySubjectsComponent), canActivate: [permissionGuard('subject:view')] },
      { path: 'subjects', loadComponent: () => import('./features/subjects/subject-list.component').then(m => m.SubjectListComponent), canActivate: [permissionGuard('subject:view')] },
      { path: 'students', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-children.component').then(m => m.MyChildrenComponent), canActivate: [permissionGuard('student:view')] },
      { path: 'students', loadComponent: () => import('./features/students/student-list.component').then(m => m.StudentListComponent), canActivate: [permissionGuard('student:view')] },
      { path: 'students/new', loadComponent: () => import('./features/students/student-form.component').then(m => m.StudentFormComponent), canActivate: [permissionGuard('student:create')] },
      { path: 'students/:id', loadComponent: () => import('./features/students/student-detail.component').then(m => m.StudentDetailComponent), canActivate: [familyToChildren, permissionGuard('student:view')] },
      { path: 'students/:id/analytics', loadComponent: () => import('./features/insights/student-insights-page.component').then(m => m.StudentInsightsPageComponent), canActivate: [familyToChildren, permissionGuard('student:view')] },
      { path: 'students/:id/edit', loadComponent: () => import('./features/students/student-form.component').then(m => m.StudentFormComponent), canActivate: [permissionGuard('student:view'), permissionGuard('student:update')] },
      { path: 'staff', loadComponent: () => import('./features/staff/staff-list.component').then(m => m.StaffListComponent), canActivate: [permissionGuard('user:view')] },
      { path: 'teachers', loadComponent: () => import('./features/teachers/teacher-list.component').then(m => m.TeacherListComponent), canActivate: [permissionGuard('teacher:view')] },
      { path: 'teachers/new', loadComponent: () => import('./features/teachers/teacher-form.component').then(m => m.TeacherFormComponent), canActivate: [permissionGuard('teacher:create')] },
      { path: 'teachers/:id/profile', loadComponent: () => import('./features/teachers/teacher-detail.component').then(m => m.TeacherDetailComponent), canActivate: [permissionGuard('teacher:view')] },
      { path: 'teachers/:id/analytics', loadComponent: () => import('./features/insights/teacher-insights-page.component').then(m => m.TeacherInsightsPageComponent), canActivate: [permissionGuard('teacher:view')] },
      { path: 'teachers/:id/assignments', loadComponent: () => import('./features/teachers/teacher-assignments.component').then(m => m.TeacherAssignmentsComponent), canActivate: [permissionGuard('class-assignment:view')] },
      { path: 'teachers/:id', loadComponent: () => import('./features/teachers/teacher-form.component').then(m => m.TeacherFormComponent), canActivate: [permissionGuard('teacher:view'), permissionGuard('teacher:update')] },
      { path: 'parents', loadComponent: () => import('./features/parents/parent-list.component').then(m => m.ParentListComponent), canActivate: [permissionGuard('parent:view')] },
      { path: 'attendance', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-attendance.component').then(m => m.MyAttendanceComponent), canActivate: [permissionGuard('attendance:view')] },
      { path: 'attendance', loadComponent: () => import('./features/attendance/attendance.component').then(m => m.AttendanceComponent), canActivate: [permissionGuard('attendance:view')] },
      { path: 'attendance/report', loadComponent: () => import('./features/attendance/attendance-report.component').then(m => m.AttendanceReportComponent), canActivate: [permissionGuard('attendance:view')] },
      // question papers and online tests
      { path: 'tests', loadComponent: () => import('./features/tests/tests-home.component').then(m => m.TestsHomeComponent), canActivate: [permissionGuard('test:create', 'test:manage')] },
      { path: 'tests/:id/marking', loadComponent: () => import('./features/tests/paper-marking.component').then(m => m.PaperMarkingComponent), canActivate: [permissionGuard('test:create', 'test:manage')] },
      { path: 'tests/:id', loadComponent: () => import('./features/tests/paper-builder.component').then(m => m.PaperBuilderComponent), canActivate: [permissionGuard('test:create', 'test:manage')] },
      { path: 'my-tests', loadComponent: () => import('./features/tests/my-tests.component').then(m => m.MyTestsComponent), canActivate: [permissionGuard('test:take', 'test:view')] },
      { path: 'my-notes', loadComponent: () => import('./features/notes/my-notes.component').then(m => m.MyNotesComponent), canActivate: [permissionGuard('note:view')] },
      // bus attendance: staff mark the bus, families see it and answer
      { path: 'bus-attendance', loadComponent: () => import('./features/transport/bus-attendance.component').then(m => m.BusAttendanceComponent), canActivate: [permissionGuard('bus-attendance:mark', 'bus-attendance:view')] },
      { path: 'my-bus', loadComponent: () => import('./features/my/my-bus.component').then(m => m.MyBusComponent), canActivate: [permissionGuard('dashboard:view')] },
      { path: 'notes', loadComponent: () => import('./features/notes/notes-home.component').then(m => m.NotesHomeComponent), canActivate: [permissionGuard('note:create', 'note:manage')] },
      { path: 'my-tests/result/:attemptId', loadComponent: () => import('./features/tests/take-test.component').then(m => m.TakeTestComponent), canActivate: [permissionGuard('test:take', 'test:view')] },
      { path: 'my-tests/:id', loadComponent: () => import('./features/tests/take-test.component').then(m => m.TakeTestComponent), canActivate: [permissionGuard('test:take')] },
      { path: 'exams', loadComponent: () => import('./features/exams/exam-list.component').then(m => m.ExamListComponent), canActivate: [permissionGuard('exam:view')] },
      { path: 'exams/new', loadComponent: () => import('./features/exams/exam-form.component').then(m => m.ExamFormComponent), canActivate: [permissionGuard('exam:create', 'exam:create_own')] },
      { path: 'exams/:id', loadComponent: () => import('./features/exams/exam-form.component').then(m => m.ExamFormComponent), canActivate: [permissionGuard('exam:view'), permissionGuard('exam:update', 'exam:create_own')] },
      { path: 'exams/:id/schedule', loadComponent: () => import('./features/exams/exam-form.component').then(m => m.ExamFormComponent), canActivate: [permissionGuard('exam:view'), permissionGuard('exam:update', 'exam:create_own')] },
      { path: 'progress', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-progress.component').then(m => m.MyProgressComponent), canActivate: [permissionGuard('result:view')] },
      { path: 'revision', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-revision.component').then(m => m.MyRevisionComponent), canActivate: [permissionGuard('result:view')] },
      { path: 'achievements', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-achievements.component').then(m => m.MyAchievementsComponent), canActivate: [permissionGuard('achievement:view')] },
      { path: 'results', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-results.component').then(m => m.MyResultsComponent), canActivate: [permissionGuard('result:view')] },
      { path: 'results', loadComponent: () => import('./features/results/result-list.component').then(m => m.ResultListComponent), canActivate: [permissionGuard('result:view')] },
      { path: 'results/entry', loadComponent: () => import('./features/results/result-entry.component').then(m => m.ResultEntryComponent), canActivate: [permissionGuard('result:create')] },
      { path: 'results/report-card/:studentId', loadComponent: () => import('./features/results/report-card.component').then(m => m.ReportCardComponent), canActivate: [permissionGuard('result:view')] },
      { path: 'results/analytics', loadComponent: () => import('./features/results/result-analytics.component').then(m => m.ResultAnalyticsComponent), canActivate: [permissionGuard('result:view')] },
      { path: 'fees', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-fees.component').then(m => m.MyFeesComponent), canActivate: [permissionGuard('fee:view')] },
      { path: 'fees', loadComponent: () => import('./features/fees/fees-hub.component').then(m => m.FeesHubComponent), canActivate: [permissionGuard('fee:view')] },
      { path: 'fees/structures', redirectTo: '/fees?tab=plans', pathMatch: 'full' },
      { path: 'fees/adjustments', redirectTo: '/fees?tab=discounts', pathMatch: 'full' },
      { path: 'fees/analytics', redirectTo: '/fees?tab=insights', pathMatch: 'full' },
      { path: 'transport', loadComponent: () => import('./features/transport/vehicle-list.component').then(m => m.VehicleListComponent), canActivate: [permissionGuard('transport:view')] },
      { path: 'transport/new', loadComponent: () => import('./features/transport/vehicle-form.component').then(m => m.VehicleFormComponent), canActivate: [permissionGuard('transport:create')] },
      { path: 'transport/tracking', loadComponent: () => import('./features/transport/gps-tracking.component').then(m => m.GpsTrackingComponent), canActivate: [permissionGuard('transport:view')] },
      { path: 'transport/:id/students', loadComponent: () => import('./features/transport/vehicle-students.component').then(m => m.VehicleStudentsComponent), canActivate: [permissionGuard('transport:view')] },
      { path: 'transport/:id', loadComponent: () => import('./features/transport/vehicle-form.component').then(m => m.VehicleFormComponent), canActivate: [permissionGuard('transport:view'), permissionGuard('transport:update')] },
      { path: 'enrollments', loadComponent: () => import('./features/enrollments/enrollment-list.component').then(m => m.EnrollmentListComponent), canActivate: [permissionGuard('enrollment:view')] },
      { path: 'promotions', loadComponent: () => import('./features/promotions/promotion-list.component').then(m => m.PromotionListComponent), canActivate: [permissionGuard('promotion:view')] },
      { path: 'transfers', loadComponent: () => import('./features/transfers/transfer-list.component').then(m => m.TransferListComponent), canActivate: [permissionGuard('transfer:view')] },
      { path: 'timetable', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-timetable.component').then(m => m.MyTimetableComponent), canActivate: [permissionGuard('timetable:view')] },
      { path: 'timetable', loadComponent: () => import('./features/timetable/timetable.component').then(m => m.TimetableComponent), canActivate: [permissionGuard('timetable:view')] },
      { path: 'notifications', loadComponent: () => import('./features/notifications/notification-list.component').then(m => m.NotificationListComponent), canActivate: [permissionGuard('notification:view')] },
      { path: 'events', canMatch: [familyOnly], loadComponent: () => import('./features/my/my-events.component').then(m => m.MyEventsComponent), canActivate: [permissionGuard('event:view')] },
      { path: 'events', loadComponent: () => import('./features/events/event-list.component').then(m => m.EventListComponent), canActivate: [permissionGuard('event:view')] },
      { path: 'reports', loadComponent: () => import('./features/reports/reports.component').then(m => m.ReportsComponent), canActivate: [permissionGuard('report:view')] },
      { path: 'activity-logs', loadComponent: () => import('./features/activity-logs/activity-logs.component').then(m => m.ActivityLogsComponent), canActivate: [permissionGuard('activity-log:view')] },
      { path: 'subscriptions', redirectTo: '/platform/billing', pathMatch: 'full' },
      { path: 'roles', loadComponent: () => import('./features/settings/roles.component').then(m => m.RolesComponent), canActivate: [permissionGuard('role:view')] },
      { path: 'pending-students', loadComponent: () => import('./features/students/pending-students.component').then(m => m.PendingStudentsComponent), canActivate: [permissionGuard('student:approve')] },
      { path: 'pending-teachers', loadComponent: () => import('./features/teachers/pending-teachers.component').then(m => m.PendingTeachersComponent), canActivate: [permissionGuard('teacher:approve')] },
      { path: 'settings/branding', loadComponent: () => import('./features/settings/branding-studio.component').then(m => m.BrandingStudioComponent), canActivate: [permissionGuard('settings:update')] },
      { path: 'settings', loadComponent: () => import('./features/settings/settings.component').then(m => m.SettingsComponent), canActivate: [permissionGuard('settings:view')] },
    ]
  },
  {
    path: 'access-denied',
    canActivate: [authGuard],
    loadComponent: () => import('./features/auth/access-denied.component').then(m => m.AccessDeniedComponent),
  },
  { path: 'guide', loadComponent: () => import('./features/guide/guided-tour.component').then(m => m.GuidedTourComponent) },
  { path: '**', redirectTo: '' }
];

