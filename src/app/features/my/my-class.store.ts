import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from '../../core/services/api.service';

export interface MyPerson { name: string; photo?: string; designation?: string }
export interface MyPeriod { day: string; periodNumber: number; startTime: string; endTime: string; room: string; isBreak: boolean; periodName: string; subject: { name: string; code: string } | null; teacher: { name: string } | null }
export interface MyExam { _id: string; name: string; examType: string; startDate: string; endDate: string; status: string; resultsPublished: boolean; papers: { subject: string; date: string; startTime: string; endTime: string; room: string; maxMarks: number }[] }
export interface MyClass {
  student: { _id: string; name: string; admissionNumber: string; rollNumber: string; photo: string };
  children?: { _id: string; name: string }[];
  academicYear: { _id: string; name: string } | null;
  class: { _id: string; name: string; roomNumber: string } | null;
  section: string;
  classmates?: number | null;
  classTeacher: MyPerson | null;
  subjects: { _id: string; name: string; code: string; teacher: MyPerson | null }[];
  timetable: { schedule: MyPeriod[] } | null;
  exams: MyExam[];
}

/**
 * The signed-in student's own class (or, for a parent, the chosen child's), from /my-class.
 * Shared by the student pages so it is fetched once.
 */
@Injectable({ providedIn: 'root' })
export class MyClassStore {
  private api = inject(ApiService);
  readonly data = signal<MyClass | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  /** parents: which child (kept while moving between pages) */
  readonly childId = signal('');
  private loadedFor = '';
  private loadedAt = 0;

  load(childId = this.childId(), force = false): void {
    const key = childId || '_';
    if (!force && this.data() && this.loadedFor === key && Date.now() - this.loadedAt < 60_000) return;
    this.loading.set(true); this.failed.set(false);
    this.api.get<any>('/my-class', childId ? { studentId: childId } : {}).subscribe({
      next: (res) => {
        const d: MyClass = res?.data ?? res;
        this.data.set(d); this.loading.set(false); this.loadedFor = key; this.loadedAt = Date.now();
        if (!this.childId() && d?.student?._id && d.children?.length) this.childId.set(d.student._id);
      },
      error: () => { this.loading.set(false); this.failed.set(true); },
    });
  }

  pickChild(id: string): void { this.childId.set(id); this.load(id, true); }

  classLabel(d: MyClass | null = this.data()): string {
    if (!d?.class) return '';
    return `${d.class.name}${d.section ? ' · Section ' + d.section : ''}`;
  }
}

/** First letters of a name, for a small avatar. */
export function initials(name: string): string {
  return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
}
