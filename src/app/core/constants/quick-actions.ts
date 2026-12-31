/**
 * One-click actions. Schools choose which ones appear (and in what order) in
 * the Branding Studio; each person only sees those their permissions allow.
 * They power the dashboard action dock, the top-bar "Create" menu and the
 * command palette.
 */
export interface QuickAction {
  id: string;
  label: string;
  hint: string;
  icon: string;
  route: string;
  queryParams?: Record<string, string>;
  /** one permission, or several separated by | (any of them) */
  permission: string;
  tone: 'brand' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'violet';
  /** Shown in the "Create" menu */
  creates?: boolean;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { id: 'add-student', label: 'Add student', hint: 'New admission in one form', icon: 'user-plus', route: '/students/new', permission: 'student:create', tone: 'brand', creates: true },
  { id: 'mark-attendance', label: 'Mark attendance', hint: 'Everyone present by default', icon: 'attendance', route: '/attendance', permission: 'attendance:create|attendance:mark_own', tone: 'success' },
  { id: 'collect-fee', label: 'Collect fee', hint: 'Record a payment', icon: 'wallet', route: '/fees', permission: 'fee:update', tone: 'accent' },
  { id: 'enter-results', label: 'Enter marks', hint: 'Fast grid entry', icon: 'results', route: '/results/entry', permission: 'result:create', tone: 'violet' },
  { id: 'send-notice', label: 'Send notice', hint: 'Message parents & staff', icon: 'megaphone', route: '/notifications', permission: 'notification:create', tone: 'info', creates: true },
  { id: 'add-event', label: 'Add event', hint: 'Holiday, meeting, trip', icon: 'event', route: '/events', permission: 'event:create', tone: 'warning', creates: true },
  { id: 'add-teacher', label: 'Add teacher', hint: 'Invite a staff member', icon: 'teacher', route: '/teachers/new', permission: 'teacher:create', tone: 'brand', creates: true },
  { id: 'create-exam', label: 'Create exam', hint: 'Schedule & subjects', icon: 'exam', route: '/exams/new', permission: 'exam:create', tone: 'danger', creates: true },
  { id: 'class-test', label: 'Set a class test', hint: 'For the classes you teach', icon: 'exam', route: '/exams/new', permission: 'exam:create_own', tone: 'danger', creates: true },
  { id: 'add-class', label: 'Add class', hint: 'Class with sections', icon: 'classes', route: '/classes/new', permission: 'class:create', tone: 'success', creates: true },
  { id: 'approve-students', label: 'Approve students', hint: 'Pending registrations', icon: 'user-check', route: '/pending-students', permission: 'student:approve', tone: 'warning' },
  { id: 'approve-teachers', label: 'Approve teachers', hint: 'Pending staff sign-ups', icon: 'user-check', route: '/pending-teachers', permission: 'teacher:approve', tone: 'warning' },
  { id: 'timetable', label: 'Timetable', hint: "Today's periods", icon: 'clock', route: '/timetable', permission: 'timetable:view', tone: 'info' },
  { id: 'reports', label: 'Reports', hint: 'Print-ready in one click', icon: 'reports', route: '/reports', permission: 'report:view', tone: 'violet' },
  { id: 'promote', label: 'Promote students', hint: 'Year-end in bulk', icon: 'trending', route: '/promotions', permission: 'promotion:view', tone: 'success' },
  { id: 'track-bus', label: 'Track buses', hint: 'Live GPS map', icon: 'map', route: '/transport/tracking', permission: 'transport:view', tone: 'accent' },
  { id: 'add-vehicle', label: 'Add vehicle', hint: 'Bus & route', icon: 'bus', route: '/transport/new', permission: 'transport:create', tone: 'accent', creates: true },
  { id: 'add-user', label: 'Add user', hint: 'Account & role', icon: 'users', route: '/users/new', permission: 'user:create', tone: 'brand', creates: true },
  { id: 'branding', label: 'Branding studio', hint: 'Make it yours', icon: 'palette', route: '/settings/branding', permission: 'settings:update', tone: 'accent' },
];

export const QUICK_ACTION_MAP = new Map(QUICK_ACTIONS.map(a => [a.id, a]));
