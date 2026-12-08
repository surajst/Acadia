import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getChildSubjects, getMySubjects } from '@/services/api';
import { useCached } from '@/utils/cache';
import { Bouncy, FillBar } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidCard, kidText } from '../kid/KidChrome';
import { K, KF } from '../kid/kidTheme';
import { subjectEmoji, type HomeworkItem } from './Homework';

/** Where one piece of work stands, as the server works it out. */
export type WorkState = 'OVERDUE' | 'DUE_TODAY' | 'SENT_BACK' | 'COMING_UP' | 'HANDED_IN' | 'CHECKED';

export type SubjectItem = {
  id: string; title: string; description?: string | null; type?: string | null; xp: number;
  dueDate?: string | null; state: WorkState; handedInOn?: string | null; late: boolean; feedback?: string | null;
};

export type SubjectTeacher = { userId: string; name: string };

/** One subject the class studies, with the student's work in it. */
export type SubjectSummary = {
  code: string; name: string; colorHex?: string | null; teachers: SubjectTeacher[];
  toDo: number; overdue: number; dueToday: number; handedIn: number; checked: number;
  nextDue?: string | null; completionRate: number | null; pointsEarned: number;
  marksAverage: number | null; marksTrend: number[]; work: SubjectItem[];
};

/**
 * The signed-in student's subjects, or a parent's view of one child's. One
 * cache entry feeds the grid, the by-date list and each subject page.
 */
export function useSubjects(childId: string | null, parent: boolean) {
  const key = parent ? `school/subjects/${childId ?? 'none'}` : 'school/subjects/mine';
  const fetcher = useCallback(
    () => (parent ? (childId ? getChildSubjects(childId) : Promise.resolve([] as SubjectSummary[])) : getMySubjects()),
    [parent, childId],
  );
  return useCached<SubjectSummary[]>(key, fetcher);
}

export const TYPE_LABEL: Record<string, string> = { HOMEWORK: 'Homework', PRACTICE: 'Practice', PROJECT: 'Project', READING: 'Reading' };

export const STATE_LABEL: Record<WorkState, { text: string; bg: string; ink: string }> = {
  OVERDUE: { text: 'Overdue', bg: '#FEE2E2', ink: '#991B1B' },
  DUE_TODAY: { text: 'Due today', bg: '#FFEDD5', ink: '#9A3412' },
  SENT_BACK: { text: 'Sent back, redo', bg: '#FFEDD5', ink: '#9A3412' },
  COMING_UP: { text: 'To do', bg: '#E0E7FF', ink: '#3730A3' },
  HANDED_IN: { text: 'Handed in', bg: '#E0F2FE', ink: '#075985' },
  CHECKED: { text: 'Checked ✓', bg: '#DCFCE7', ink: '#166534' },
};

/** Every piece of work across subjects, in the shape the by-due-date list reads. */
export function flatten(subjects: SubjectSummary[]): HomeworkItem[] {
  const status: Record<WorkState, string> = {
    OVERDUE: 'NOT_SUBMITTED', DUE_TODAY: 'NOT_SUBMITTED', COMING_UP: 'NOT_SUBMITTED',
    SENT_BACK: 'REJECTED', HANDED_IN: 'PENDING', CHECKED: 'APPROVED',
  };
  return subjects.flatMap((s) => s.work.map((w) => ({
    id: w.id, title: w.title, description: w.description, subjectCode: s.name, taskType: w.type,
    xpReward: w.xp, dueDate: w.dueDate, taskStatus: 'ACTIVE', submissionStatus: status[w.state],
    handedIn: w.state === 'HANDED_IN' || w.state === 'CHECKED',
  })));
}

/** "Due Thu 11 Dec", "Due today", "Due tomorrow". */
export function dueLabel(due: string | null | undefined): string {
  if (!due) return 'No due date';
  const d = new Date(`${due}T00:00:00`);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const days = Math.round((d.getTime() - t.getTime()) / 86400000);
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days === -1) return 'Was due yesterday';
  const label = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return days < 0 ? `Was due ${label}` : `Due ${label}`;
}

export function teacherNames(s: SubjectSummary): string {
  return s.teachers.length ? s.teachers.map((t) => t.name).join(', ') : 'Teacher not set';
}

/** One subject in the grid: who teaches it and where things stand, at a glance. */
export function SubjectCard({ s, onPress }: { s: SubjectSummary; onPress: () => void }) {
  const status = s.overdue ? `${s.overdue} overdue${s.toDo > s.overdue ? ` · ${s.toDo} to do` : ''}`
    : s.dueToday ? `${s.dueToday} due today${s.toDo > s.dueToday ? ` · ${s.toDo} to do` : ''}`
    : s.toDo ? `${s.toDo} to do · next ${dueLabel(s.nextDue).replace(/^Due /, '')}`
    : s.handedIn ? `All handed in · ${s.handedIn} with the teacher` : 'All done ✓';
  const tone = s.overdue ? '#DC2626' : s.dueToday ? '#EA580C' : s.toDo ? '#4F46E5' : '#16A34A';
  return (
    <Bouncy onPress={onPress} testID={`subject-${s.name}`}
      accessibilityLabel={`${s.name}, ${teacherNames(s)}, ${status}`}>
      <KidCard style={st.card}>
        <View style={[st.tile, { backgroundColor: (s.colorHex ?? '#4F46E5') + '1F' }]}>
          <Emoji3D emoji={subjectEmoji(s.code)} size={34} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={kidText.title} numberOfLines={1}>{s.name}</Text>
          <Text style={st.teacher} numberOfLines={1}>{teacherNames(s)}</Text>
          <Text style={[st.status, { color: tone }]} numberOfLines={1}>{status}</Text>
          {s.completionRate !== null ? (
            <View style={st.rateRow}>
              <FillBar percent={s.completionRate} color={tone} track="#EEF0F6" height={6} style={{ flex: 1 }} />
              <Text style={st.rate}>{s.completionRate}% on time</Text>
            </View>
          ) : null}
        </View>
        {s.overdue + s.dueToday > 0 ? (
          <View style={st.badge}><Text style={st.badgeText}>{s.overdue + s.dueToday}</Text></View>
        ) : <Text style={st.chev}>›</Text>}
      </KidCard>
    </Bouncy>
  );
}

const st = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  tile: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  teacher: { fontFamily: KF.bold, fontSize: 12.5, color: K.text3 },
  status: { fontFamily: KF.heavy, fontSize: 13 },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  rate: { fontFamily: KF.bold, fontSize: 11.5, color: K.text3 },
  badge: { minWidth: 26, height: 26, borderRadius: 13, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { fontFamily: KF.black, fontSize: 12.5, color: K.white },
  chev: { fontFamily: KF.black, fontSize: 22, color: K.text3 },
});
