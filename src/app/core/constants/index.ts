import { UserRole } from '../models';

export interface MenuItem {
  label: string;
  icon: string;
  route: string;
  translationKey: string;
  /**
   * Permission required to view this menu item
   * - '*' = requires an explicit wildcard permission (normally platform admin)
   * - 'admin' = platform admin only
   * - 'module:action' = requires specific permission (e.g., 'student:view', 'academic-year:view')
   */
  permission: string;
  children?: MenuItem[];
  badge?: string;
  /** Accent color for module identity */
  accent?: string;
  /** Show the item when the person has any of these permissions (instead of only `permission`) */
  anyPermission?: string[];
  /** Other screens that belong to this item, so it stays highlighted there (e.g. Teachers under Staff) */
  alsoActive?: string[];
  /** Only shown when the school has switched this on (e.g. 'bus' = bus attendance) */
  feature?: 'bus';
}

/**
 * Navigation Group for organized sidebar
 */
export interface NavGroup {
  id: string;
  label: string;
  icon: string;
  translationKey: string;
  /** Permission to see group - if any item in group is visible, group is visible */
  permission?: string;
  /** Accent color for the group */
  accent: string;
  /** Gradient for module identity */
  gradient: string;
  items: MenuItem[];
  /** Whether group is expanded by default */
  defaultExpanded?: boolean;
}

/**
 * ENTERPRISE NAVIGATION ARCHITECTURE
 * Organized by business workflows for optimal UX
 */
export const NAV_GROUPS: NavGroup[] = [
  // ═══════════════════════════════════════════════════════════════
  // OVERVIEW - Always first, always visible
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'overview',
    label: 'Overview',
    icon: '🏠',
    translationKey: 'nav.group.overview',
    accent: '#6366f1',
    gradient: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
    defaultExpanded: true,
    items: [
      { label: 'Dashboard', icon: 'grid', route: '/dashboard', translationKey: 'nav.dashboard', permission: 'dashboard:view', accent: '#6366f1' },
      { label: 'Notifications', icon: 'bell', route: '/notifications', translationKey: 'nav.notifications', permission: 'notification:view', accent: '#8b5cf6' },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // GROWING - students and families only (progress, revision, achievements)
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'growth',
    label: 'Growing',
    icon: '',
    translationKey: 'nav.group.growth',
    accent: '#0d9488',
    gradient: 'linear-gradient(135deg, #0d9488, #14b8a6)',
    defaultExpanded: true,
    items: [
      { label: 'Progress', icon: 'trending-up', route: '/progress', translationKey: 'nav.progress', permission: 'family:result:view', accent: '#0d9488' },
      { label: 'Revision plan', icon: 'calendar', route: '/revision', translationKey: 'nav.revision', permission: 'family:result:view', accent: '#0f766e' },
      { label: 'Online tests', icon: 'exam', route: '/my-tests', translationKey: 'nav.my_tests', permission: 'family:test:take', anyPermission: ['family:test:take', 'family:test:view'], accent: '#0d9488' },
      { label: 'Class notes', icon: 'book', route: '/my-notes', translationKey: 'nav.my_notes', permission: 'family:note:view', accent: '#7c3aed' },
      { label: 'School bus', icon: 'bus', route: '/my-bus', translationKey: 'nav.my_bus', permission: 'family:dashboard:view', feature: 'bus', accent: '#0891b2' },
      { label: 'Achievements', icon: 'award', route: '/achievements', translationKey: 'nav.achievements', permission: 'family:achievement:view', accent: '#14b8a6' },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // ACADEMIC MANAGEMENT
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'academic',
    label: 'Academic',
    icon: '🎓',
    translationKey: 'nav.group.academic',
    accent: '#10b981',
    gradient: 'linear-gradient(135deg, #10b981, #34d399)',
    items: [
      { label: 'Academic Years', icon: 'calendar-range', route: '/academic-years', translationKey: 'nav.academic_years', permission: 'academic-year:view', accent: '#10b981' },
      { label: 'Classes', icon: 'layout-grid', route: '/classes', translationKey: 'nav.classes', permission: 'class:view', accent: '#059669' },
      { label: 'Subjects', icon: 'book-open', route: '/subjects', translationKey: 'nav.subjects', permission: 'subject:view', accent: '#34d399' },
      { label: 'Timetable', icon: 'clock', route: '/timetable', translationKey: 'nav.timetable', permission: 'timetable:view', accent: '#6ee7b7' },
      { label: 'Exams', icon: 'file-text', route: '/exams', translationKey: 'nav.exams', permission: 'exam:view', accent: '#047857' },
      { label: 'Question papers', icon: 'file', route: '/tests', translationKey: 'nav.tests', permission: 'staff:test:create', anyPermission: ['staff:test:create', 'staff:test:manage'], accent: '#0f766e' },
      { label: 'Class notes', icon: 'book', route: '/notes', translationKey: 'nav.notes', permission: 'staff:note:create', anyPermission: ['staff:note:create', 'staff:note:manage'], accent: '#7c3aed' },
      { label: 'Results', icon: 'bar-chart-2', route: '/results', translationKey: 'nav.results', permission: 'staff:result:view', accent: '#065f46' },
      { label: 'Exams & results', icon: 'bar-chart-2', route: '/results', translationKey: 'nav.exams_results', permission: 'family:result:view', accent: '#065f46' },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // STUDENT MANAGEMENT
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'students',
    label: 'Students',
    icon: '👨‍🎓',
    translationKey: 'nav.group.students',
    accent: '#3b82f6',
    gradient: 'linear-gradient(135deg, #3b82f6, #60a5fa)',
    items: [
      { label: 'All Students', icon: 'graduation-cap', route: '/students', translationKey: 'nav.students', permission: 'student:view', accent: '#3b82f6', alsoActive: ['/pending-students'] },
      { label: 'Attendance', icon: 'clipboard-check', route: '/attendance', translationKey: 'nav.attendance', permission: 'attendance:view', accent: '#8b5cf6' },
      { label: 'Promotions', icon: 'trending-up', route: '/promotions', translationKey: 'nav.promotions', permission: 'promotion:view', accent: '#10b981' },
      { label: 'Transfers', icon: 'shuffle', route: '/transfers', translationKey: 'nav.transfers', permission: 'transfer:view', accent: '#64748b' },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // STAFF MANAGEMENT
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'staff',
    label: 'Staff',
    icon: '👨‍🏫',
    translationKey: 'nav.group.staff',
    accent: '#f59e0b',
    gradient: 'linear-gradient(135deg, #f59e0b, #fbbf24)',
    items: [
      { label: 'All staff', icon: 'users', route: '/staff', translationKey: 'nav.all_staff', permission: 'user:view', accent: '#f59e0b' },
      { label: 'Teachers', icon: 'briefcase', route: '/teachers', translationKey: 'nav.teachers', permission: 'teacher:view', accent: '#f59e0b', alsoActive: ['/pending-teachers'] },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // PARENTS & COMMUNICATION
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'communication',
    label: 'Communication',
    icon: '💬',
    translationKey: 'nav.group.communication',
    accent: '#ec4899',
    gradient: 'linear-gradient(135deg, #ec4899, #f472b6)',
    items: [
      { label: 'Parents', icon: 'heart-handshake', route: '/parents', translationKey: 'nav.parents', permission: 'parent:view', accent: '#ec4899' },
      { label: 'Events', icon: 'calendar', route: '/events', translationKey: 'nav.events', permission: 'event:view', accent: '#f472b6' },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // FINANCE
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'finance',
    label: 'Finance',
    icon: '💰',
    translationKey: 'nav.group.finance',
    accent: '#22c55e',
    gradient: 'linear-gradient(135deg, #22c55e, #4ade80)',
    items: [
      { label: 'Fees', icon: 'credit-card', route: '/fees', translationKey: 'nav.fees', permission: 'fee:view', accent: '#22c55e' },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // OPERATIONS
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'operations',
    label: 'Operations',
    icon: '🚌',
    translationKey: 'nav.group.operations',
    accent: '#06b6d4',
    gradient: 'linear-gradient(135deg, #06b6d4, #22d3ee)',
    items: [
      { label: 'Transport', icon: 'bus', route: '/transport', translationKey: 'nav.transport', permission: 'transport:view', accent: '#06b6d4' },
      { label: 'Bus attendance', icon: 'bus', route: '/bus-attendance', translationKey: 'nav.bus_attendance', permission: 'staff:bus-attendance:mark', anyPermission: ['staff:bus-attendance:mark', 'staff:bus-attendance:view'], feature: 'bus', accent: '#0891b2' },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // REPORTS & INSIGHTS
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'reports',
    label: 'Reports',
    icon: '📊',
    translationKey: 'nav.group.reports',
    accent: '#8b5cf6',
    gradient: 'linear-gradient(135deg, #8b5cf6, #a78bfa)',
    items: [
      { label: 'Reports', icon: 'pie-chart', route: '/reports', translationKey: 'nav.reports', permission: 'report:view', accent: '#8b5cf6' },
      { label: 'Activity Logs', icon: 'history', route: '/activity-logs', translationKey: 'nav.activity_logs', permission: 'activity-log:view', accent: '#a78bfa' },
    ]
  },

  // ═══════════════════════════════════════════════════════════════
  // ADMINISTRATION
  // ═══════════════════════════════════════════════════════════════
  {
    id: 'admin',
    label: 'Administration',
    icon: '⚙️',
    translationKey: 'nav.group.admin',
    accent: '#64748b',
    gradient: 'linear-gradient(135deg, #64748b, #94a3b8)',
    items: [
      { label: 'Users', icon: 'users-cog', route: '/users', translationKey: 'nav.users', permission: 'user:view', accent: '#64748b' },
      { label: 'Roles', icon: 'shield', route: '/roles', translationKey: 'nav.roles', permission: 'role:view', accent: '#475569' },
      { label: 'Branding Studio', icon: 'palette', route: '/settings/branding', translationKey: 'nav.branding', permission: 'settings:update', accent: '#f28b5b' },
      { label: 'Plan & billing', icon: 'package', route: '/settings/plan', translationKey: 'Plan & billing', permission: 'settings:view', accent: '#0faaa1' },
      { label: 'Settings', icon: 'settings', route: '/settings', translationKey: 'nav.settings', permission: 'settings:view', accent: '#94a3b8' },
    ]
  },

];

/**
 * Menu for the software owner (platform admin). Kept apart from the school
 * menu: the owner manages schools, plans, billing and the marketplace,
 * not one school's students.
 */
export const PLATFORM_NAV_GROUPS: NavGroup[] = [
  {
    id: 'p-overview', label: 'Platform', icon: '🏢', translationKey: 'Platform', permission: 'admin', accent: '#0faaa1', gradient: '', defaultExpanded: true,
    items: [
      { label: 'Overview', icon: 'grid', route: '/platform', translationKey: 'Overview', permission: 'admin' },
      { label: 'Schools', icon: 'school', route: '/platform/schools', translationKey: 'Schools', permission: 'admin' },
      { label: 'Invoices', icon: 'receipt', route: '/platform/billing', translationKey: 'Invoices', permission: 'admin' },
    ],
  },
  {
    id: 'p-products', label: 'Products', icon: '📦', translationKey: 'Products', permission: 'admin', accent: '#f28b5b', gradient: '', defaultExpanded: true,
    items: [
      { label: 'Plans & modules', icon: 'package', route: '/platform/plans', translationKey: 'Plans & modules', permission: 'admin' },
      { label: 'Tuition marketplace', icon: 'book-open', route: '/platform/tuition', translationKey: 'Tuition marketplace', permission: 'admin' },
      { label: 'Home page & settings', icon: 'settings', route: '/platform/settings', translationKey: 'Home page & settings', permission: 'admin' },
    ],
  },
];

/**
 * Legacy flat menu items for backwards compatibility
 * @deprecated Use NAV_GROUPS instead for grouped navigation
 */
export const MENU_ITEMS: MenuItem[] = NAV_GROUPS.flatMap(group => group.items);

export const THEME_PRESETS: { name: string; key: string; primary: string; accent: string }[] = [
  { name: 'Ocean', key: 'ocean', primary: '#0faaa1', accent: '#f28b5b' },
  { name: 'Emerald', key: 'emerald', primary: '#10b981', accent: '#34d399' },
  { name: 'Sunset', key: 'sunset', primary: '#f59e0b', accent: '#ef4444' },
  { name: 'Violet', key: 'violet', primary: '#8b5cf6', accent: '#a78bfa' },
  { name: 'Rose', key: 'rose', primary: '#f43f5e', accent: '#fb7185' },
  { name: 'Slate', key: 'slate', primary: '#64748b', accent: '#94a3b8' },
];


