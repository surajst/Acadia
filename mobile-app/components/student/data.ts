import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

import { getStudentAnnouncements, getTenupLaunch, getTenupTopics, type TenupTopic } from '../../services/api';
import { useCached } from '../../utils/cache';

/**
 * What the student tabs read, through the shared cache so Home, Learn and
 * School share one request each. All of it already existed; nothing here is
 * computed on the phone that the server did not send.
 */

export const TENUP_TOPICS = 'student/tenup/topics';
export const STUDENT_NEWS = 'student/announcements';
export const STUDENT_TASKS = 'student/tasks';

export type NewsItem = { id: string; title?: string; content?: string; createdAt?: string };

/**
 * The syllabus topics that have TenUp chapter practice, with the latest score.
 * Empty when the school doesn't have TenUp switched on, and empty rather than
 * an error if it cannot be reached: practice is extra, never a broken page.
 */
export function useTenupTopics() {
  return useCached<TenupTopic[]>(TENUP_TOPICS, () => getTenupTopics().catch(() => [] as TenupTopic[]));
}

export function useStudentNews() {
  return useCached<NewsItem[]>(STUDENT_NEWS, () => getStudentAnnouncements() as Promise<NewsItem[]>);
}

/** The newest notice, if there is one. */
export function latestNews(rows: NewsItem[] | undefined): NewsItem | null {
  if (!rows?.length) return null;
  return [...rows].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
}

/**
 * One chapter per TenUp chapter code. A school may list a chapter under two
 * topics (see docs/integrations/acadia-tenup.md, section 3); the student
 * should see it once.
 */
export function chaptersOf(topics: TenupTopic[] | undefined): TenupTopic[] {
  const seen = new Map<string, TenupTopic>();
  for (const t of topics ?? []) if (!seen.has(t.chapter)) seen.set(t.chapter, t);
  return [...seen.values()];
}

/** The chapter practised most recently, for "Continue learning". */
export function lastPractised(topics: TenupTopic[] | undefined): TenupTopic | null {
  const done = (topics ?? []).filter((t) => t.lastAt);
  if (!done.length) return null;
  return done.sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''))[0];
}

/**
 * Opens TenUp on a topic's chapter. On phones it slides up in the in-app
 * browser and `onClosed` runs when the student comes back (to show the new
 * score); on the web it opens in a new tab.
 */
export function useTenupLaunch(onClosed?: () => void) {
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback(async (topicId: string) => {
    setError(null);
    setOpening(topicId);
    // The web blocks a tab opened after a wait, so open it first and send it on once the address is ready.
    const tab = Platform.OS === 'web' && typeof window !== 'undefined' ? window.open('', '_blank') : null;
    try {
      const { url } = await getTenupLaunch(topicId);
      if (tab) {
        tab.location.href = url;
      } else {
        await WebBrowser.openBrowserAsync(url);
        onClosed?.();
      }
    } catch {
      tab?.close();
      setError('Practice could not open. Please try again.');
    } finally {
      setOpening(null);
    }
  }, [onClosed]);

  return { open, opening, error };
}
