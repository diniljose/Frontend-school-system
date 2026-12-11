export type IllustrationKind = 'glyph' | 'isometric';

export const illustrationRegistry: Readonly<Record<IllustrationKind, Readonly<Record<string, string>>>> = {
  glyph: {
    'academic-year': '/assets/illustrations/glyphs/academic-year.webp',
    attendance: '/assets/illustrations/glyphs/attendance.webp',
    classes: '/assets/illustrations/glyphs/classes.webp',
    enrollments: '/assets/illustrations/glyphs/enrollments.webp',
    examinations: '/assets/illustrations/glyphs/examinations.webp',
    fees: '/assets/illustrations/glyphs/fees.webp',
    library: '/assets/illustrations/glyphs/library.webp',
    notifications: '/assets/illustrations/glyphs/notifications.webp',
    'pending-students': '/assets/illustrations/glyphs/pending-students.webp',
    promotions: '/assets/illustrations/glyphs/promotions.webp',
    reports: '/assets/illustrations/glyphs/reports.webp',
    results: '/assets/illustrations/glyphs/results.webp',
    revenue: '/assets/illustrations/glyphs/revenue.webp',
    settings: '/assets/illustrations/glyphs/settings.webp',
    'student-documents': '/assets/illustrations/glyphs/student-documents.webp',
    students: '/assets/illustrations/glyphs/students.webp',
    subjects: '/assets/illustrations/glyphs/subjects.webp',
    teachers: '/assets/illustrations/glyphs/teachers.webp'
  },
  isometric: {
    classroom: '/assets/illustrations/isometric/classroom.webp',
    'examination-desk': '/assets/illustrations/isometric/examination-desk.webp',
    'school-books': '/assets/illustrations/isometric/school-books.webp',
    'school-building': '/assets/illustrations/isometric/school-building.webp'
  }
};
