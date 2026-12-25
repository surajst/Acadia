import type { GlyphName } from '../brand/Glyph';
import { dueLabel, teacherNames, type SubjectSummary, type WorkState } from './Subjects';

/**
 * Homework as a student and a parent see it, worked out from the subjects the
 * server sent. Pure functions, shared by both sides' screens.
 */

export type HomeworkBucket = 'due' | 'submitted' | 'graded';

export type HomeworkRow = {
  id: string; title: string; subject: string; subjectCode: string; color: string; glyph: GlyphName;
  state: WorkState; when: string; urgent: boolean; teacher: string | null; xp: number; feedback: string | null;
  dueDate: string | null; handedInOn: string | null;
};

const BUCKET: Record<WorkState, HomeworkBucket> = {
  OVERDUE: 'due', DUE_TODAY: 'due', SENT_BACK: 'due', COMING_UP: 'due', HANDED_IN: 'submitted', CHECKED: 'graded',
};

const SUBJECT_COLORS = ['#5B5BD6', '#14A38B', '#E5675A', '#3B8BEB', '#D6589A', '#C98412'];

/** A subject's own colour when the school set one, otherwise one by its place in the list. */
export const subjectColor = (s: Pick<SubjectSummary, 'colorHex'>, index: number) =>
  (/^#[0-9a-f]{6}$/i.test(s.colorHex ?? '') ? s.colorHex! : SUBJECT_COLORS[index % SUBJECT_COLORS.length]);

export function subjectGlyph(code: string): GlyphName {
  if (/MATH|STAT|ACCOUNT|ECONOM/i.test(code)) return 'bars';
  if (/SOCIAL|GEOG|HIST|CIVIC|POLIT/i.test(code)) return 'globe';
  if (/SCIENCE|PHYS|CHEM|BIO/i.test(code)) return 'flask';
  if (/HINDI|SANSKRIT|KANNADA|TAMIL|TELUGU|MARATHI|FRENCH|GERMAN|WRIT|ART/i.test(code)) return 'pen';
  return 'book';
}

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function whenLabel(state: WorkState, dueDate: string | null, handedInOn: string | null, late: boolean): string {
  if (state === 'SENT_BACK') return 'Sent back to redo';
  if (state === 'HANDED_IN' || state === 'CHECKED') {
    return `${late ? 'Handed in late' : 'Handed in'}${handedInOn ? ` ${shortDate(handedInOn)}` : ''}`;
  }
  return dueLabel(dueDate);
}

/** Every piece of work in one bucket: what is due soonest first, what was handed in latest first. */
export function homeworkRows(subjects: SubjectSummary[] | undefined, bucket: HomeworkBucket): HomeworkRow[] {
  const rows = (subjects ?? []).flatMap((s, i) => s.work.filter((w) => BUCKET[w.state] === bucket).map((w): HomeworkRow => ({
    id: w.id, title: w.title, subject: s.name, subjectCode: s.code, color: subjectColor(s, i), glyph: subjectGlyph(s.code),
    state: w.state, when: whenLabel(w.state, w.dueDate ?? null, w.handedInOn ?? null, w.late),
    urgent: w.state === 'OVERDUE' || w.state === 'DUE_TODAY' || w.state === 'SENT_BACK',
    teacher: s.teachers.length ? teacherNames(s) : null, xp: w.xp, feedback: w.feedback ?? null,
    dueDate: w.dueDate ?? null, handedInOn: w.handedInOn ?? null,
  })));
  return bucket === 'due'
    ? rows.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
    : rows.sort((a, b) => (b.handedInOn ?? '').localeCompare(a.handedInOn ?? ''));
}

export type HomeworkSummary = { kind: 'loading' | 'overdue' | 'dueToday' | 'due' | 'clear'; count: number; title: string; detail: string };

/** The homework card: the most pressing thing first, and which subjects it is in. */
export function homeworkSummary(subjects: SubjectSummary[] | undefined, failed = false): HomeworkSummary {
  if (!subjects) {
    return { kind: 'loading', count: 0, title: 'Homework', detail: failed ? 'Couldn’t load homework. Pull down to try again.' : 'Loading…' };
  }
  const total = (pick: (s: SubjectSummary) => number) => subjects.reduce((n, s) => n + pick(s), 0);
  const names = (pick: (s: SubjectSummary) => number) => subjects.filter((s) => pick(s) > 0).slice(0, 3).map((s) => s.name).join(' · ');
  const count = total((s) => s.toDo);
  const overdue = total((s) => s.overdue);
  const today = total((s) => s.dueToday);
  if (overdue) return { kind: 'overdue', count, title: `${overdue} homework overdue`, detail: names((s) => s.overdue) };
  if (today) return { kind: 'dueToday', count, title: `${today} homework due today`, detail: names((s) => s.dueToday) };
  if (count) return { kind: 'due', count, title: `${count} homework due`, detail: names((s) => s.toDo) };
  return { kind: 'clear', count: 0, title: 'No homework due', detail: 'You’re all caught up' };
}
