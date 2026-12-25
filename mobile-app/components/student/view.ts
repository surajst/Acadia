import type { DailyQuest, KidHome, KidQuest, StoreItem } from '../../services/api';
import { plural } from '../../utils/plural';
import { dueLabel, type SubjectSummary } from '../school/Subjects';
import type { NewsItem } from './data';

/**
 * What the student screens show, worked out from what the server sent. Pure
 * functions: no hooks, no components, no requests. A figure the server did not
 * send comes back as null and the screen leaves it out.
 */

// ─── Quests ─────────────────────────────────────────────────────────────────

export type QuestTab = 'daily' | 'home' | 'challenges';

export type QuestRow = {
  id: string; title: string; from: 'school' | 'home'; reward: string; note: string | null;
  /** done: finished. waiting: with a parent or teacher. now: can be done. later: nothing to do on it today. */
  state: 'done' | 'waiting' | 'now' | 'later';
  /** What pressing it does. */
  action: 'tick' | 'claim' | 'open' | null;
};

/** A task a teacher set, as GET /api/student/tasks sends it. */
export type StudentTask = {
  id: string; title: string; xpReward: number; dueDate?: string | null; subjectCode?: string | null;
  submissionStatus?: 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
};

function dailyRow(d: DailyQuest): QuestRow {
  const streak = d.run > 0 ? `${plural(d.run, 'day')} in a row` : null;
  const base = { id: d.id, title: d.title, from: 'home' as const, reward: `+${d.xpPerDay} pts` };
  if (d.today === 'APPROVED') return { ...base, state: 'done', note: streak, action: null };
  if (d.today === 'SUBMITTED') return { ...base, state: 'waiting', note: 'Your parent is checking', action: null };
  if (d.today === 'SKIPPED') return { ...base, state: 'later', note: 'Skipped today', action: null };
  return d.canTick ? { ...base, state: 'now', note: streak, action: 'tick' } : { ...base, state: 'later', note: 'Back tomorrow', action: null };
}

function homeRow(q: KidQuest, state: 'now' | 'waiting' | 'done'): QuestRow {
  return {
    id: q.id, title: q.title, from: 'home', reward: `+${q.xp} pts`, state,
    note: state === 'waiting' ? 'Your parent is checking' : null, action: state === 'now' ? 'claim' : null,
  };
}

function taskRow(t: StudentTask): QuestRow {
  const base = { id: t.id, title: t.title, from: 'school' as const, reward: `+${t.xpReward} XP` };
  if (t.submissionStatus === 'APPROVED') return { ...base, state: 'done', note: null, action: null };
  if (t.submissionStatus === 'PENDING') return { ...base, state: 'waiting', note: 'Your teacher is checking', action: null };
  return { ...base, state: 'now', note: t.submissionStatus === 'REJECTED' ? 'Sent back to redo' : dueLabel(t.dueDate), action: 'open' };
}

const ORDER: Record<QuestRow['state'], number> = { now: 0, waiting: 1, later: 2, done: 3 };

export type QuestBoard = Record<QuestTab, QuestRow[]> & { done: number; total: number };

/**
 * The quests board. Daily and home quests are set by a parent and pay Parent
 * points; challenges are set by teachers and pay XP. The two are never added.
 */
export function questBoard(home: KidHome | undefined, tasks: StudentTask[] | undefined): QuestBoard {
  const sort = (rows: QuestRow[]) => [...rows].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  const daily = sort((home?.dailyQuests ?? []).filter((d) => d.status === 'ACTIVE').map(dailyRow));
  const fromHome = [
    ...(home?.openQuests ?? []).map((q) => homeRow(q, 'now')),
    ...(home?.waitingQuests ?? []).map((q) => homeRow(q, 'waiting')),
    ...(home?.doneQuests ?? []).map((q) => homeRow(q, 'done')),
  ];
  const challenges = sort((tasks ?? []).map(taskRow));
  // Finished home quests are left out of the count: the server sends only the last ten.
  const counted = [...daily, ...challenges];
  return { daily, home: fromHome, challenges, done: counted.filter((r) => r.state === 'done').length, total: counted.length };
}

/** "3 daily · 2 from home · 1 challenge": what can be done now, leaving out the kinds with none. */
export function questCounts(board: QuestBoard): string {
  const open = (rows: QuestRow[]) => rows.filter((r) => r.state === 'now').length;
  const parts = [
    open(board.daily) ? `${open(board.daily)} daily` : null,
    open(board.home) ? `${open(board.home)} from home` : null,
    open(board.challenges) ? plural(open(board.challenges), 'challenge') : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Nothing open right now';
}

const QUEST_TABS: QuestTab[] = ['daily', 'home', 'challenges'];

/** The list Quests opens on: the first with something to do now, or else the first with anything in it. */
export const openingTab = (board: QuestBoard): QuestTab =>
  QUEST_TABS.find((t) => board[t].some((r) => r.state === 'now')) ?? QUEST_TABS.find((t) => board[t].length) ?? 'daily';

/** Home's quests card. Today's daily quests when there are any, otherwise the open quests from home. */
export function questSummary(home: KidHome | undefined, failed = false): { title: string; detail: string } {
  if (!home) return { title: 'Quests', detail: failed ? 'Couldn’t load your quests. Pull down to try again.' : 'Loading…' };
  const daily = home.dailyQuests?.filter((d) => d.status === 'ACTIVE') ?? [];
  // A day with nothing left to tick gives way to a quest from home that is still open.
  if (daily.length && (daily.some((d) => d.canTick) || !home.openQuests.length)) {
    const done = daily.filter((d) => d.today === 'APPROVED' || d.today === 'SUBMITTED').length;
    const waiting = daily.filter((d) => d.canTick).reduce((n, d) => n + d.xpPerDay, 0);
    return { title: 'Today’s quests', detail: `${done} of ${daily.length} done${waiting ? ` · +${waiting} pts to earn` : ''}` };
  }
  const open = home.openQuests;
  if (open.length) {
    return { title: `${plural(open.length, 'quest')} to do`, detail: `+${open.reduce((n, q) => n + q.xp, 0)} pts to earn · ${open[0].title}` };
  }
  if (home.waitingQuests.length) {
    return { title: 'Quests', detail: `Your parent is checking ${plural(home.waitingQuests.length, 'quest')}` };
  }
  return { title: 'Quests', detail: 'None open right now' };
}

/** The last quest a parent approved, for the pink card on Home. The server sends them newest first. */
export const lastParentPoints = (home: KidHome | undefined): KidQuest | null => home?.doneQuests?.[0] ?? null;

// ─── Rewards ────────────────────────────────────────────────────────────────

export type StoreCard = { id: string; title: string; from: 'school' | 'home'; cost: number; emoji: string | null; affordable: boolean };

type SchoolReward = { id: string; title: string; xpCost: number; displayEmoji?: string | null; inventoryCount?: number };

/** A few things to spend points on, home and school in turn, cheapest first. */
export function storePreview(homeStore: StoreItem[] | undefined, schoolStore: SchoolReward[] | undefined, schoolPoints: number, max = 4): StoreCard[] {
  const home = (homeStore ?? []).map((r): StoreCard => ({
    id: r.id, title: r.title, from: 'home', cost: r.xpCost, emoji: r.emoji, affordable: r.affordable,
  })).sort((a, b) => a.cost - b.cost);
  const school = (schoolStore ?? []).filter((r) => r.inventoryCount !== 0).map((r): StoreCard => ({
    id: r.id, title: r.title, from: 'school', cost: r.xpCost, emoji: r.displayEmoji ?? null, affordable: r.xpCost <= schoolPoints,
  })).sort((a, b) => a.cost - b.cost);
  const cards: StoreCard[] = [];
  for (let i = 0; cards.length < max && (i < home.length || i < school.length); i++) {
    if (home[i]) cards.push(home[i]);
    if (school[i] && cards.length < max) cards.push(school[i]);
  }
  return cards;
}

/** "2 to do · next due tomorrow", for the Challenges row. */
export function challengeSummary(tasks: StudentTask[] | undefined): string {
  if (!tasks) return 'Set by your teachers';
  const open = tasks.filter((t) => t.submissionStatus !== 'APPROVED' && t.submissionStatus !== 'PENDING');
  if (!open.length) return tasks.length ? 'All handed in' : 'None set right now';
  const next = open.map((t) => t.dueDate).filter((d): d is string => !!d).sort()[0];
  const due = next ? dueLabel(next) : null;
  return `${open.length} to do${due ? ` · ${due.charAt(0).toLowerCase()}${due.slice(1)}` : ''}`;
}

// ─── The day, the level, the news ───────────────────────────────────────────

/** "1,840 / 2,500 XP": what is earned, against where the next level starts. */
export function levelLine(m: { totalXp?: number; xpToNextLevel?: number }): string {
  const earned = m.totalXp ?? 0;
  return `${earned.toLocaleString()} / ${(earned + (m.xpToNextLevel ?? 0)).toLocaleString()} XP`;
}

export function greeting(now: Date): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning,' : h < 17 ? 'Good afternoon,' : 'Good evening,';
}

/** Minutes until a "HH:mm" time today, or null if it has passed or can't be read. */
export function minutesUntil(time: string | null | undefined, now: Date): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(time ?? '');
  if (!m) return null;
  const at = new Date(now);
  at.setHours(Number(m[1]), Number(m[2]), 0, 0);
  const mins = Math.round((at.getTime() - now.getTime()) / 60000);
  return mins >= 0 ? mins : null;
}

type Period = { subjectName?: string | null; startTime?: string | null; endTime?: string | null; roomNumber?: string | null };

/** Home's timetable card. The server repeats the day's first period once classes are over, so an ended class is not "next". */
export function nextClassSummary(today: { periodsToday?: number; nextClass?: Period | null } | undefined, now: Date): { title: string; detail: string } {
  const next = today?.nextClass;
  const over = !next || (!!next.endTime && minutesUntil(next.endTime, now) == null);
  if (over) {
    return { title: 'No more classes today', detail: today?.periodsToday ? `${plural(today.periodsToday, 'period')} today` : 'Nothing on the timetable today' };
  }
  const soon = minutesUntil(next.startTime, now);
  const started = soon == null && !!next.startTime;
  return {
    title: `${started ? 'Now' : 'Next'}: ${next.subjectName || 'Class'}`,
    detail: [
      soon != null && soon <= 15 ? `Starts in ${soon} min` : [next.startTime, next.endTime].filter(Boolean).join(' – '),
      next.roomNumber,
    ].filter(Boolean).join(' · '),
  };
}

const NEW_FOR_MS = 2 * 24 * 60 * 60 * 1000;

/** Whether a notice went up in the last two days. */
export function isNewNotice(n: NewsItem | null, now: number): boolean {
  const at = n?.createdAt ? Date.parse(n.createdAt) : NaN;
  return !Number.isNaN(at) && now - at < NEW_FOR_MS;
}

/** "Grade 6 A", without the parts that are missing. */
export const classLabel = (st: { gradeName?: string | null; sectionName?: string | null } | undefined) =>
  [st?.gradeName, st?.sectionName].filter(Boolean).join(' ');

/** Everyone who teaches this class, each once, with what they teach. */
export function teachersOf(subjects: SubjectSummary[] | undefined): { id: string; name: string; subjects: string }[] {
  const seen = new Map<string, { id: string; name: string; subjects: string }>();
  for (const s of subjects ?? []) {
    for (const t of s.teachers) {
      const had = seen.get(t.userId);
      seen.set(t.userId, { id: t.userId, name: t.name, subjects: had ? `${had.subjects}, ${s.name}` : s.name });
    }
  }
  return [...seen.values()];
}
