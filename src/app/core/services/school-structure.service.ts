import { Injectable, inject, signal } from '@angular/core';
import { Observable, of, tap, map, catchError, shareReplay } from 'rxjs';
import { ViewingYearService } from './viewing-year.service';
import { ApiService } from './api.service';

export interface SPerson { _id: string; name: string; photo?: string; designation?: string; }
export interface SSubjectRow { subject: { _id: string; name: string; code: string }; teacher: SPerson | null; }
export interface SSection {
  name: string; key: string; capacity: number; students: number; boys: number; girls: number; parents: number;
  classTeacher: SPerson | null; subjects: SSubjectRow[]; missingSubjectTeachers: number; teacherCount: number;
}
export interface SClass { _id: string; name: string; grade: number; roomNumber?: string; students: number; capacity: number; hasSections: boolean; sections: SSection[]; }
export interface StructureOverview {
  academicYear: { _id: string; name: string; isCurrent?: boolean } | null;
  totals: { classes: number; sections: number; students: number; capacity: number; boys: number; girls: number; noClassTeacher: number; overCapacity: number; missingSubjectTeacher: number; studentsWithoutClass: number };
  staff: { admins: number; office: { role: string; count: number }[] };
  subjects: { _id: string; name: string; code: string }[];
  classes: SClass[];
}

const unwrap = (r: any) => r?.data ?? r;

/** Shared, cached picture of the school's classes and teachers (used by Classes, Students and Teachers). */
@Injectable({ providedIn: 'root' })
export class SchoolStructureService {
  private api = inject(ApiService);
  readonly overview = signal<StructureOverview | null>(null);
  private inflight?: Observable<StructureOverview | null>;
  private loadedAt = 0;
  private loadedYear = '';
  private inflightYear = '';
  private year = inject(ViewingYearService);

  /** For the year being viewed (top bar). Cached for a minute; force = true after a change. */
  load(force = false): Observable<StructureOverview | null> {
    const y = this.year.id();
    if (!force && this.overview() && this.loadedYear === y && Date.now() - this.loadedAt < 60_000) return of(this.overview());
    if (!force && this.inflight && this.inflightYear === y) return this.inflight;
    this.inflightYear = y;
    this.inflight = this.api.get<any>('/structure/classes', y ? { academicYearId: y } : {}).pipe(
      map(unwrap), tap(o => { this.overview.set(o); this.loadedAt = Date.now(); this.loadedYear = y; this.inflight = undefined; }),
      catchError(() => { this.inflight = undefined; return of(null); }), shareReplay(1));
    return this.inflight;
  }

  classById(id: string): SClass | undefined { return this.overview()?.classes.find(c => c._id === id); }
  section(classId: string, section: string): SSection | undefined { return this.classById(classId)?.sections.find(s => s.name === (section || '')); }

  setClassTeacher(classId: string, sectionKey: string, teacherId: string | null) {
    return this.api.put<any>(`/structure/classes/${classId}/sections/${encodeURIComponent(sectionKey || '_')}/class-teacher`, { teacherId, ...this.year.params() }).pipe(map(unwrap));
  }
  setSubjectTeacher(classId: string, sectionKey: string, subjectId: string, teacherId: string | null) {
    return this.api.put<any>(`/structure/classes/${classId}/sections/${encodeURIComponent(sectionKey || '_')}/subjects/${subjectId}`, { teacherId, ...this.year.params() }).pipe(map(unwrap));
  }
  teachers(params: Record<string, any>) { return this.api.get<any>('/structure/teachers', { ...this.year.params(), ...params }).pipe(map(unwrap)); }
  studentAccess(id: string) { return this.api.get<any>(`/structure/students/${id}/access`, this.year.params()).pipe(map(unwrap)); }

  /** Groups for <app-people-stack> describing who can see a section. */
  sectionGroups(s: SSection | undefined, staff?: StructureOverview['staff']) {
    if (!s) return [];
    const teachers = [
      ...(s.classTeacher ? [{ name: s.classTeacher.name, photo: s.classTeacher.photo, note: 'Class teacher' }] : []),
    ];
    const seen = new Set(teachers.map(t => t.name));
    const bySubject = new Map<string, { name: string; photo?: string; subjects: string[] }>();
    for (const r of s.subjects) if (r.teacher) {
      const e = bySubject.get(r.teacher._id) || { name: r.teacher.name, photo: r.teacher.photo, subjects: [] };
      e.subjects.push(r.subject.name); bySubject.set(r.teacher._id, e);
    }
    for (const [, e] of bySubject) {
      if (seen.has(e.name)) { const t = teachers.find(x => x.name === e.name); if (t) t.note = `Class teacher · ${e.subjects.join(', ')}`; continue; }
      teachers.push({ name: e.name, photo: e.photo, note: e.subjects.join(', ') });
    }
    const office = staff ? staff.admins + staff.office.reduce((a, o) => a + o.count, 0) : 0;
    return [
      { label: 'Teaches this class', icon: 'teacher', people: teachers, tone: 'brand' as const },
      ...(s.parents ? [{ label: 'Families', icon: 'parents', count: s.parents, countLabel: `parent${s.parents === 1 ? '' : 's'} of these students` }] : []),
      ...(office ? [{ label: 'School office', icon: 'shield', count: office, countLabel: 'principal & office staff (see every class)' }] : []),
    ];
  }
}
