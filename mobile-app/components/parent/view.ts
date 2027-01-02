import type { GlyphName } from '../brand/Glyph';
import type { Tone } from '../brand/look';

/**
 * What a school parent's Home shows, worked out from what the server sent.
 * Pure functions: no hooks, no components, no requests.
 */

/** What a parent can cheer in one tap: each sets a quest worth these Parent points. */
export const CHEERS = [
  { key: 'reading', label: 'Reading', title: 'Read for 20 minutes', points: 10 },
  { key: 'chores', label: 'Chores', title: 'Help with the chores', points: 10 },
  { key: 'practice', label: 'Practice', title: 'Practise for 30 minutes', points: 20 },
] as const;
export type Cheer = (typeof CHEERS)[number];

/** The average of the subjects that have marks, or null when none do. */
export function averageScore(subjects: { averagePercentage?: number | null }[] | undefined): number | null {
  const marks = (subjects ?? []).map((s) => s.averagePercentage).filter((n): n is number => n != null);
  return marks.length ? Math.round(marks.reduce((a, b) => a + b, 0) / marks.length) : null;
}

/** Days present out of days marked: the same figure the Attendance screen shows. */
export function attendancePercent(records: { status: string }[] | undefined): number | null {
  if (!records?.length) return null;
  return Math.round((records.filter((r) => r.status === 'PRESENT').length / records.length) * 100);
}

/** Today's register, in words. Null when the school has not marked it yet. */
export function attendanceToday(status: string | null | undefined, name: string): { title: string; tone: Tone; glyph: GlyphName } | null {
  switch (String(status ?? '').toUpperCase()) {
    case 'PRESENT': return { title: `${name} is present`, tone: 'teal', glyph: 'check' };
    case 'LATE': return { title: `${name} came in late`, tone: 'amber', glyph: 'clock' };
    case 'ABSENT': return { title: `${name} is absent`, tone: 'coral', glyph: 'calendar' };
    default: return null;
  }
}

export type Fees = {
  settled?: boolean; totalDue?: number | null; overdueCount?: number | null; nextDueAmount?: number | null; nextDueLabel?: string | null;
};

const money = (n: number) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

/** The fees card, or null when nothing is owed. */
export function feesDue(fees: Fees | null | undefined): { title: string; detail: string; overdue: boolean } | null {
  if (!fees || fees.settled || !(Number(fees.totalDue) > 0)) return null;
  const late = fees.overdueCount ?? 0;
  const title = late ? `${late} instalment${late === 1 ? '' : 's'} overdue`
    : fees.nextDueAmount != null ? `${money(fees.nextDueAmount)} due next` : `${money(fees.totalDue!)} outstanding`;
  return { title, detail: [fees.nextDueLabel, `${money(fees.totalDue!)} outstanding`].filter(Boolean).join(' · '), overdue: late > 0 };
}

/** One conversation, as GET /api/messages/conversations sends it. */
export type Conversation = {
  id: string; studentId: string; studentName?: string; teacherId: string; teacherName?: string;
  lastMessagePreview?: string | null; lastMessageAt?: string | null; unread?: boolean;
};

/** The newest conversation with a teacher about this child. */
export function latestConversation(rows: Conversation[] | undefined, childId: string | undefined): Conversation | null {
  return (rows ?? []).filter((c) => c.studentId === childId && c.lastMessagePreview)
    .sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''))[0] ?? null;
}

/** "Just now", "12m ago", "2h ago", then a date. */
export function timeAgo(iso: string | null | undefined, now: number): string {
  const at = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(at)) return '';
  const mins = Math.max(0, Math.floor((now - at) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)}h ago`;
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** How the parent's destinations (constants/wheel.ts) are drawn as tiles. */
export const TILE_LOOK: Record<string, { glyph: GlyphName; tone: Tone }> = {
  daily: { glyph: 'clipboard', tone: 'coral' },
  journey: { glyph: 'star', tone: 'violet' },
  attendance: { glyph: 'calendar', tone: 'teal' },
  fees: { glyph: 'card', tone: 'amber' },
  bus: { glyph: 'bus', tone: 'blue' },
  news: { glyph: 'news', tone: 'violet' },
  recognition: { glyph: 'medal', tone: 'amber' },
  videos: { glyph: 'play', tone: 'coral' },
  photos: { glyph: 'photo', tone: 'teal' },
};
