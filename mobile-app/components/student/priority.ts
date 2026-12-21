import type { TenupTopic } from '../../services/api';
import type { SubjectSummary } from '../school/Subjects';
import type { NewsItem } from './data';

/**
 * The one thing a school student's Home puts first. Worked out from data the
 * app already has; when there is nothing pressing it says so rather than
 * inventing a task.
 *
 * Order, most pressing first:
 *   1. homework past its date
 *   2. homework due today
 *   3. a notice from school in the last two days
 *   4. other homework still to do
 *   5. a TenUp chapter check below the pass mark, to try again
 *   6. nothing: all caught up
 */
export type Priority = {
  kind: 'overdue' | 'dueToday' | 'news' | 'homework' | 'retry' | 'clear';
  title: string;
  detail: string;
  action: string;
  /** Where the action goes. A TenUp retry opens practice instead (see topicId). */
  route: string;
  topicId?: string;
};

const NEWS_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;
/** TenUp's pass mark for a chapter check (docs/integrations/acadia-tenup.md, PASS_PERCENT). */
const PASS = 0.6;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (xs: SubjectSummary[]) => xs.slice(0, 3).map((x) => x.name).join(', ');

export function pickPriority({ subjects, news, topics, now = Date.now() }: {
  subjects: SubjectSummary[] | undefined;
  news: NewsItem | null;
  topics: TenupTopic[] | undefined;
  now?: number;
}): Priority {
  const list = subjects ?? [];
  const overdue = list.filter((x) => x.overdue > 0);
  const overdueN = overdue.reduce((n, x) => n + x.overdue, 0);
  if (overdueN) {
    return { kind: 'overdue', title: `${plural(overdueN, 'piece')} of homework overdue`, detail: names(overdue), action: 'Open homework', route: '/homework' };
  }
  const today = list.filter((x) => x.dueToday > 0);
  const todayN = today.reduce((n, x) => n + x.dueToday, 0);
  if (todayN) {
    return { kind: 'dueToday', title: `${plural(todayN, 'piece')} of homework due today`, detail: names(today), action: 'Open homework', route: '/homework' };
  }
  const posted = news?.createdAt ? Date.parse(news.createdAt) : NaN;
  if (news && !Number.isNaN(posted) && now - posted < NEWS_WINDOW_MS) {
    return { kind: 'news', title: 'New from school', detail: news.title || 'A new notice', action: 'Read it', route: '/student-news' };
  }
  const toDo = list.filter((x) => x.toDo > 0);
  const toDoN = toDo.reduce((n, x) => n + x.toDo, 0);
  if (toDoN) {
    return { kind: 'homework', title: `${plural(toDoN, 'piece')} of homework to do`, detail: names(toDo), action: 'Open homework', route: '/homework' };
  }
  const retry = (topics ?? []).find((t) => t.lastScore != null && t.lastMax && t.lastScore / t.lastMax < PASS);
  if (retry) {
    return {
      kind: 'retry', title: 'Try a chapter check again',
      detail: `${retry.chapterName ?? 'Chapter'} · last time ${retry.lastScore}/${retry.lastMax}`,
      action: 'Practise', route: '/learn', topicId: retry.topicId,
    };
  }
  return { kind: 'clear', title: 'You’re all caught up', detail: 'No homework waiting. A good time to practise a chapter.', action: 'Go to Learn', route: '/learn' };
}

/** Minutes until a "HH:mm" start time today, or null if it has passed or can't be read. */
export function minutesUntil(start: string | null | undefined, now = new Date()): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(start ?? '');
  if (!m) return null;
  const at = new Date(now);
  at.setHours(Number(m[1]), Number(m[2]), 0, 0);
  const mins = Math.round((at.getTime() - now.getTime()) / 60000);
  return mins >= 0 ? mins : null;
}
