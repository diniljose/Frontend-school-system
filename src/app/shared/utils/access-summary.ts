/**
 * Turns a role's permission codes (e.g. "fee:view", "fee:update") into plain words
 * so anyone can see what a person can do: "Fees — see and change".
 */
export interface AccessArea { key: string; label: string; icon: string; level: 'see' | 'change' | 'full'; words: string; group: string }

const AREAS: Record<string, { label: string; icon: string; group: string }> = {
  dashboard: { label: 'Dashboard', icon: 'grid', group: 'Everyday' },
  student: { label: 'Students', icon: 'students', group: 'People' },
  parent: { label: 'Parents', icon: 'users', group: 'People' },
  teacher: { label: 'Teachers', icon: 'teacher', group: 'People' },
  user: { label: 'Staff and app access', icon: 'user-check', group: 'People' },
  role: { label: 'Roles', icon: 'shield', group: 'People' },
  class: { label: 'Classes', icon: 'classes', group: 'School setup' },
  section: { label: 'Sections', icon: 'layers', group: 'School setup' },
  subject: { label: 'Subjects', icon: 'book', group: 'School setup' },
  'class-assignment': { label: 'Class assignments', icon: 'layers', group: 'School setup' },
  'academic-year': { label: 'Academic years', icon: 'calendar', group: 'School setup' },
  settings: { label: 'School settings', icon: 'settings', group: 'School setup' },
  school: { label: 'School profile', icon: 'school', group: 'School setup' },
  attendance: { label: 'Attendance', icon: 'attendance', group: 'Teaching' },
  timetable: { label: 'Timetable', icon: 'calendar', group: 'Teaching' },
  exam: { label: 'Exams', icon: 'exam', group: 'Teaching' },
  result: { label: 'Results', icon: 'results', group: 'Teaching' },
  enrollment: { label: 'Enrollments', icon: 'user-plus', group: 'Admissions' },
  promotion: { label: 'Promotions', icon: 'trending-up', group: 'Admissions' },
  transfer: { label: 'Transfers', icon: 'arrow-right', group: 'Admissions' },
  fee: { label: 'Fees', icon: 'wallet', group: 'Money' },
  transport: { label: 'Transport', icon: 'bus', group: 'Everyday' },
  event: { label: 'Events', icon: 'calendar', group: 'Everyday' },
  notification: { label: 'Notices', icon: 'bell', group: 'Everyday' },
  report: { label: 'Reports', icon: 'download', group: 'Everyday' },
  'activity-log': { label: 'Activity log', icon: 'list', group: 'Everyday' },
};
export const AREA_GROUPS = ['Everyday', 'People', 'Teaching', 'Admissions', 'Money', 'School setup'];

export function accessAreas(perms: string[] | null | undefined): AccessArea[] {
  if (!perms?.length) return [];
  if (perms.includes('*')) return [{ key: '*', label: 'Everything', icon: 'shield', level: 'full', words: 'Can see and change everything', group: 'Everyday' }];
  const by = new Map<string, Set<string>>();
  for (const p of perms) { const [a, b] = String(p).split(':'); if (!a || !b) continue; (by.get(a) || by.set(a, new Set()).get(a)!).add(b); }
  const out: AccessArea[] = [];
  for (const [key, acts] of by) {
    const meta = AREAS[key]; if (!meta) continue;
    const change = ['create', 'update', 'approve', 'publish', 'execute', 'bulk'].some(a => acts.has(a));
    const del = acts.has('delete');
    const level: AccessArea['level'] = change && del ? 'full' : change ? 'change' : 'see';
    const extra: string[] = [];
    if (acts.has('approve')) extra.push('approve');
    if (acts.has('publish')) extra.push('publish');
    if (acts.has('export')) extra.push('download');
    const base = level === 'full' ? 'See, change and remove' : level === 'change' ? 'See and change' : acts.has('view') ? 'See only' : 'Use';
    out.push({ key, ...meta, level, words: base + (extra.length ? ', ' + extra.join(', ') : '') });
  }
  return out.sort((a, b) => AREA_GROUPS.indexOf(a.group) - AREA_GROUPS.indexOf(b.group) || a.label.localeCompare(b.label));
}

/** Short headline list for cards: the most useful few areas, people and money first. */
export function accessHeadline(perms: string[] | null | undefined, max = 4): { shown: AccessArea[]; more: number } {
  const all = accessAreas(perms).filter(a => a.key !== 'dashboard' && a.key !== 'notification' && a.key !== 'event');
  const rank = (a: AccessArea) => ['*', 'fee', 'student', 'attendance', 'result', 'exam', 'teacher', 'parent', 'enrollment', 'user', 'transport', 'timetable', 'class'].indexOf(a.key);
  const sorted = [...all].sort((a, b) => (rank(a) < 0 ? 99 : rank(a)) - (rank(b) < 0 ? 99 : rank(b)));
  return { shown: sorted.slice(0, max), more: Math.max(0, sorted.length - max) };
}
