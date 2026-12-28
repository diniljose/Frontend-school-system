/** Shapes and small helpers shared by the question paper screens. */

export type QType = 'mcq' | 'true_false' | 'fill_blank' | 'short' | 'long';

export interface QOption { id: string; text: string; image?: string | null; correct?: boolean }
export interface QBody {
  type: QType; text: string; image?: string | null; multi?: boolean; options?: QOption[];
  answerBool?: boolean; accepted?: string[]; guide?: string; words?: number;
}
export interface PaperItem { _id?: string; body: QBody; marks: number; partial?: boolean; source?: string | null; key?: string }
export interface PaperPart { _id?: string; title: string; instructions: string; items: PaperItem[]; key?: string }
export interface TestSettings {
  duration: number; opensAt?: string | null; closesAt?: string | null; shuffleQuestions: boolean; shuffleOptions: boolean;
  attempts: number; showResult: 'on_submit' | 'on_release'; showAnswers: boolean; fullscreen: boolean; leaveLimit: number;
}
export interface Paper {
  _id: string; title: string; class: string; className: string; grade: number | null; sections: string[]; classSections: string[];
  subject: string; subjectName: string; exam?: string | null; examName?: string | null; date?: string | null; startTime?: string; endTime?: string;
  maxMarks?: number | null; passingMarks?: number | null; instructions: string; parts: PaperPart[]; mode: 'offline' | 'online' | 'both';
  settings: TestSettings; status: string; savedStatus: string; total: number; problems: { item: string; text: string }[];
  started: number; locked: boolean; mine: boolean; canEdit: boolean; rev: number; createdByName?: string; released?: boolean;
  sentToResultsAt?: string | null; prints?: { byName: string; at: string; copies: number; withAnswers: boolean }[];
}

export const TYPES: { value: QType; label: string; icon: string; hint: string }[] = [
  { value: 'mcq', label: 'Multiple choice', icon: 'list', hint: 'Pick the right option' },
  { value: 'true_false', label: 'True or false', icon: 'check-circle', hint: 'Two choices' },
  { value: 'fill_blank', label: 'Fill in the blank', icon: 'minus', hint: 'Type ___ for the blank' },
  { value: 'short', label: 'Short answer', icon: 'type', hint: 'A word or a line' },
  { value: 'long', label: 'Long answer', icon: 'file', hint: 'A paragraph or essay' },
];
export const typeLabel = (t: string) => TYPES.find(x => x.value === t)?.label || t;

let seq = 0;
/** a key for tracking items in lists before the server gives them an id */
export const tmpKey = () => `k${Date.now().toString(36)}${(seq++).toString(36)}`;

export function blankQuestion(type: QType): PaperItem {
  const base: QBody = { type, text: '' };
  if (type === 'mcq') base.options = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, text: '', correct: i === 0 ? false : false }));
  if (type === 'fill_blank') base.accepted = [''];
  if (type === 'short') base.accepted = [];
  if (type === 'long') base.words = 100;
  return { body: base, marks: type === 'long' ? 5 : type === 'short' ? 2 : 1, key: tmpKey() };
}

export const BLANK_RE = /_{3,}/g;
export const blanks = (text: string) => (String(text || '').match(BLANK_RE) || []).length;

/** what is still missing before this question can be used (same rules as the server) */
export function problemOf(it: PaperItem): string | null {
  const b = it.body;
  if (!String(b.text || '').trim()) return 'Write the question';
  if (!(Number(it.marks) >= 0)) return 'Marks must be 0 or more';
  if (b.type === 'mcq') {
    const opts = (b.options || []).filter(o => String(o.text || '').trim() || o.image);
    if (opts.length < 2) return 'Add at least 2 options';
    const right = opts.filter(o => o.correct).length;
    if (!right) return 'Tick the right answer';
    if (!b.multi && right > 1) return 'Only one option can be right';
  }
  if (b.type === 'true_false' && typeof b.answerBool !== 'boolean') return 'Choose True or False as the answer';
  if (b.type === 'fill_blank') {
    if (!blanks(b.text)) return 'Type ___ where the blank goes';
    if (!(b.accepted || []).some(x => String(x).trim())) return 'Write the answer for the blank';
  }
  return null;
}

export const sumMarks = (parts: PaperPart[]) => Math.round(parts.reduce((t, p) => t + p.items.reduce((a, i) => a + (Number(i.marks) || 0), 0), 0) * 100) / 100;

/** "Section A", "Section B" … */
export const sectionName = (i: number) => `Section ${String.fromCharCode(65 + (i % 26))}`;

/** next free option id for a multiple-choice question */
export function nextOptionId(opts: QOption[]): string {
  const used = new Set(opts.map(o => o.id));
  for (let i = 0; i < 26; i++) { const id = String.fromCharCode(97 + i); if (!used.has(id)) return id; }
  return tmpKey();
}

/** strip helper keys before saving */
export function toSave(parts: PaperPart[]) {
  return parts.map(p => ({
    ...(p._id ? { _id: p._id } : {}), title: p.title, instructions: p.instructions,
    items: p.items.map(i => ({ ...(i._id ? { _id: i._id } : {}), body: i.body, marks: Number(i.marks) || 0, partial: !!i.partial, ...(i.source ? { source: i.source } : {}) })),
  }));
}

export const STATUS_TEXT: Record<string, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: 'muted' }, ready: { label: 'Ready', tone: 'good' }, scheduled: { label: 'Opens later', tone: 'info' },
  live: { label: 'Open now', tone: 'live' }, closed: { label: 'Closed', tone: 'muted' },
};

/** local "YYYY-MM-DDTHH:mm" for datetime-local inputs */
export function toLocalInput(v?: string | null): string {
  if (!v) return '';
  const d = new Date(v); if (isNaN(+d)) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
