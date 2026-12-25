import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Bouncy, FadeIn } from '@/components/fun/Motion';
import Emoji3D from '@/components/kid/Emoji3D';
import { KidButton, KidCard, KidScreen, KidSection, kidText } from '@/components/kid/KidChrome';
import { K, KF } from '@/components/kid/kidTheme';
import { ParentHero } from '@/components/parent/ParentChrome';
import { subjectEmoji } from '@/components/school/subjectEmoji';
import {
  STATE_LABEL, TYPE_LABEL, dueLabel, teacherNames, useSubjects, type SubjectItem, type WorkState,
} from '@/components/school/Subjects';
import { useAuth } from '@/context/AuthContext';
import { DataContext } from './_layout';

const GROUPS: { key: string; title: string; emoji: string; states: WorkState[] }[] = [
  { key: 'now', title: 'Do now', emoji: '⏰', states: ['OVERDUE', 'DUE_TODAY', 'SENT_BACK'] },
  { key: 'next', title: 'Coming up', emoji: '🗓️', states: ['COMING_UP'] },
  { key: 'in', title: 'Handed in', emoji: '📮', states: ['HANDED_IN'] },
  { key: 'done', title: 'Checked', emoji: '✅', states: ['CHECKED'] },
];

/**
 * One subject: who teaches it, the student's marks, how much is handed in on
 * time, points earned, and every piece of work -- what to do now, what's
 * coming, what's handed in, and what's been checked with the teacher's words.
 * Parents see the same and can message the teacher about it.
 */
export default function SubjectScreen() {
  const router = useRouter();
  const { userRole } = useAuth();
  const { data } = useContext(DataContext);
  const { code, id } = useLocalSearchParams<{ code?: string; id?: string }>();
  const parent = userRole === 'PARENT';
  const childId = parent ? (id ?? data?.student?.id ?? null) : null;
  const childName: string | undefined = parent
    ? ((data?.children ?? []).find((c: any) => c.id === childId)?.firstName ?? data?.student?.firstName)
    : undefined;

  const { data: subjects, refresh, error } = useSubjects(childId, parent);
  const [refreshing, setRefreshing] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/homework' as never));

  if (!subjects) {
    return <KidScreen tabs={false} loading error={error ? 'Could not load this subject. Pull down to try again.' : undefined}>{null}</KidScreen>;
  }
  const s = subjects.find((x) => x.code === code);
  if (!s) {
    return (
      <KidScreen tabs={false}>
        <ParentHero onBack={back} title="Subject" emoji="📘" subtitle="This subject isn't on the list any more." />
      </KidScreen>
    );
  }

  const message = (teacherId: string) =>
    router.push(`/messages?studentId=${childId}&teacherId=${teacherId}&about=${encodeURIComponent(s.name)}` as never);

  return (
    <KidScreen tabs={false} refreshing={refreshing}
      onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }}>
      <ParentHero onBack={back} eyebrow={parent && childName ? `${childName.toUpperCase()}'S` : 'SUBJECT'}
        title={s.name} emoji={subjectEmoji(s.code)} subtitle={`Taught by ${teacherNames(s)}`} />

      <View style={st.body}>
        {parent && s.teachers.length ? (
          <View style={{ gap: 8 }}>
            {s.teachers.map((t) => (
              <KidButton key={t.userId} kind="ghost" label={`💬 Message ${t.name}`}
                accessibilityLabel={`Message ${t.name} about ${s.name}`} onPress={() => message(t.userId)} />
            ))}
          </View>
        ) : null}

        <FadeIn delay={30}>
          <View style={st.stats}>
            <Stat label="Marks" value={s.marksAverage !== null ? `${Math.round(s.marksAverage)}%` : '–'}
              note={s.marksAverage !== null ? 'average' : 'No marks yet'} testID="stat-marks">
              {s.marksTrend.length > 1 ? <Trend values={s.marksTrend} /> : null}
            </Stat>
            <Stat label="On time" value={s.completionRate !== null ? `${s.completionRate}%` : '–'}
              note={s.completionRate !== null ? 'handed in by the due date' : 'No deadlines passed yet'} testID="stat-on-time" />
            <Stat label="Points" value={String(s.pointsEarned)} note="earned in this subject" testID="stat-points" />
          </View>
        </FadeIn>

        {s.work.length === 0 ? (
          <KidCard style={st.empty}>
            <Emoji3D emoji="🎉" size={30} />
            <Text style={[kidText.body, { flex: 1 }]}>Nothing set in {s.name} yet.</Text>
          </KidCard>
        ) : GROUPS.map((g, gi) => {
          const list = s.work.filter((w) => g.states.includes(w.state));
          if (list.length === 0) return null;
          return (
            <FadeIn key={g.key} delay={60 + gi * 50}>
              <KidSection emoji={g.emoji} title={`${g.title} · ${list.length}`} />
              <View style={{ gap: 10 }}>
                {list.map((w) => <WorkCard key={w.id} w={w} onOpen={!parent && (g.key === 'now' || g.key === 'next') ? () => router.push('/challenges' as never) : undefined} />)}
              </View>
            </FadeIn>
          );
        })}
      </View>
    </KidScreen>
  );
}

function Stat({ label, value, note, testID, children }: { label: string; value: string; note: string; testID: string; children?: React.ReactNode }) {
  return (
    <KidCard style={st.stat} testID={testID}>
      <Text style={st.statLabel}>{label.toUpperCase()}</Text>
      <Text style={st.statValue}>{value}</Text>
      {children}
      <Text style={st.statNote} numberOfLines={2}>{note}</Text>
    </KidCard>
  );
}

/** The latest results as small bars, oldest first. */
function Trend({ values }: { values: number[] }) {
  const last = values.slice(-6);
  return (
    <View style={st.trend} accessibilityLabel={`Recent results: ${last.map((v) => `${Math.round(v)}%`).join(', ')}`}>
      {last.map((v, i) => (
        <View key={i} style={[st.bar, { height: 4 + Math.max(0, Math.min(100, v)) * 0.22, opacity: 0.45 + (i + 1) / (last.length * 2) }]} />
      ))}
    </View>
  );
}

function WorkCard({ w, onOpen }: { w: SubjectItem; onOpen?: () => void }) {
  const label = STATE_LABEL[w.state];
  const card = (
    <KidCard style={{ gap: 8, paddingVertical: 12 }} testID={`work-${w.title}`}>
      <View style={st.workTop}>
        <View style={st.type}><Text style={st.typeText}>{TYPE_LABEL[w.type ?? ''] ?? 'Work'}</Text></View>
        <View style={[st.pill, { backgroundColor: label.bg }]}><Text style={[st.pillText, { color: label.ink }]}>{label.text}</Text></View>
      </View>
      <Text style={kidText.title}>{w.title}</Text>
      <Text style={kidText.muted}>
        {w.state === 'HANDED_IN' || w.state === 'CHECKED'
          ? `${w.late ? 'Handed in late' : 'Handed in'}${w.handedInOn ? ` · ${new Date(`${w.handedInOn}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}`
          : dueLabel(w.dueDate)}
        {w.xp ? ` · ${w.xp} points` : ''}
      </Text>
      {w.feedback ? (
        <View style={[st.feedback, w.state === 'SENT_BACK' ? st.feedbackBack : null]} testID={`feedback-${w.title}`}>
          <Text style={st.feedbackLabel}>{w.state === 'SENT_BACK' ? 'WHY IT CAME BACK' : 'TEACHER’S FEEDBACK'}</Text>
          <Text style={st.feedbackText}>{w.feedback}</Text>
        </View>
      ) : null}
      {onOpen ? <Text style={st.open}>Open to answer ›</Text> : null}
    </KidCard>
  );
  return onOpen ? <Bouncy onPress={onOpen} accessibilityLabel={`Open ${w.title}, ${label.text}`}>{card}</Bouncy> : card;
}

const st = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 18 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, paddingVertical: 12, paddingHorizontal: 10, gap: 2, minHeight: 112 },
  statLabel: { fontFamily: KF.heavy, fontSize: 11, color: K.text3, letterSpacing: 0.5 },
  statValue: { fontFamily: KF.black, fontSize: 24, color: K.ink },
  statNote: { fontFamily: KF.bold, fontSize: 11, color: K.text3, lineHeight: 14 },
  trend: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 26, marginVertical: 2 },
  bar: { width: 6, borderRadius: 3, backgroundColor: '#4F46E5' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  workTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  type: { backgroundColor: '#EEF2FF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  typeText: { fontFamily: KF.heavy, fontSize: 11.5, color: '#3730A3' },
  pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { fontFamily: KF.heavy, fontSize: 11.5 },
  feedback: { backgroundColor: '#F0FDF4', borderRadius: 14, padding: 10, gap: 2, borderLeftWidth: 3, borderLeftColor: '#16A34A' },
  feedbackBack: { backgroundColor: '#FFF7ED', borderLeftColor: '#EA580C' },
  feedbackLabel: { fontFamily: KF.heavy, fontSize: 10.5, color: K.text3, letterSpacing: 0.5 },
  feedbackText: { fontFamily: KF.bold, fontSize: 14, color: K.ink },
  open: { fontFamily: KF.heavy, fontSize: 12.5, color: '#4F46E5' },
});
