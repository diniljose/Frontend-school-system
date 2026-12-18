import { Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

export interface ClassContext { classId: string; section: string; }

const KEY = 'classContext';

/**
 * The class (and section) the person is working with right now.
 * Picking a class on Students or Classes sets it; Attendance, Timetable, Exams, Results, Enrollments and Fees
 * open already on that class. Picking a class on any of those pages updates it too, so it follows the person around.
 * Kept for the browser tab only (sessionStorage), never shared between people.
 */
@Injectable({ providedIn: 'root' })
export class ClassContextService {
  readonly current = signal<ClassContext | null>(this.read());

  private read(): ClassContext | null {
    try { const v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return v?.classId ? { classId: String(v.classId), section: String(v.section || '') } : null; }
    catch { return null; }
  }

  set(classId: string | null | undefined, section?: string | null): void {
    const v = classId ? { classId, section: section || '' } : null;
    this.current.set(v);
    try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch { /* private mode */ }
  }

  /** What a page should open with: the link's ?classId=&section= first, otherwise the remembered class. */
  initial(route: ActivatedRoute): ClassContext | null {
    const q = route.snapshot.queryParamMap;
    const classId = q.get('classId');
    if (classId) { const v = { classId, section: q.get('section') || '' }; this.set(v.classId, v.section); return v; }
    return this.current();
  }

  /** Query params for a link that should open another page on this class. */
  params(classId?: string, section?: string): Record<string, string | null> {
    return { classId: classId || null, section: section || null };
  }
}
