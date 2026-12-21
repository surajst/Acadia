import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '@/context/ThemeContext';
import BirthdayCard, { isBirthday, turningAge } from '../ui/BirthdayCard';
import { useSubjects } from '../school/Subjects';
import ContinueLearning from './ContinueLearning';
import { chaptersOf, latestNews, useStudentNews, useTenupLaunch, useTenupTopics } from './data';
import { Card, Figure, IconBox, SectionTitle, SmallButton, studentPage } from './parts';
import { minutesUntil, pickPriority, type Priority } from './priority';
import StudentTopBar from './StudentTopBar';

/**
 * A school student's Home: what to do today, what to learn next, how it is
 * going, and the latest from school. Everything else has its own tab, so this
 * is a short page rather than a directory of every screen.
 */
export default function StudentHome({ data, schoolName, refreshing, onRefresh }: {
  data: any; schoolName?: string | null; refreshing: boolean; onRefresh: () => void;
}) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const page = useMemo(() => studentPage(T), [T]);
  const router = useRouter();
  // The moment this Home was opened: "due today", "this week" and "next class" are measured from it.
  const [now] = useState(() => Date.now());

  const { data: subjects, refresh: refreshSubjects } = useSubjects(null, false);
  const { data: news, refresh: refreshNews, error: newsFailed } = useStudentNews();
  const { data: topics, refresh: refreshTopics } = useTenupTopics();
  const { open: openPractice, opening } = useTenupLaunch(() => { refreshTopics().catch(() => {}); });

  const m = data.metrics ?? {};
  const quick = data.quickStats ?? {};
  // The server answers with the day's first period once every class is over;
  // a class that has already ended is not "next".
  const serverNext = data.today?.nextClass ?? null;
  const next = serverNext && serverNext.endTime && minutesUntil(serverNext.endTime, new Date(now)) == null ? null : serverNext;
  const periodsToday: number = data.today?.periodsToday ?? 0;
  const latest = latestNews(news);
  const priority = subjects === undefined ? null : pickPriority({ subjects, news: latest, topics, now });
  const soon = next ? minutesUntil(next.startTime, new Date(now)) : null;

  // Performance: only figures the server sent.
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const checksThisWeek = chaptersOf(topics).filter((t) => t.lastAt && Date.parse(t.lastAt) >= weekAgo).length;
  const rates = (subjects ?? []).map((x) => x.completionRate).filter((r): r is number => r != null);
  const homeworkRate = rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null;
  const marked = (subjects ?? []).filter((x) => x.marksAverage != null);
  const weakest = marked.length > 1 ? [...marked].sort((a, b) => (a.marksAverage ?? 0) - (b.marksAverage ?? 0))[0] : null;
  const averageMark: number | null = quick.averageMark ?? null;
  const hasPerformance = averageMark != null || homeworkRate != null || (topics?.length ?? 0) > 0;

  const go = (path: string) => () => router.push(path as never);
  const act = (p: Priority) => (p.topicId ? openPractice(p.topicId) : router.push(p.route as never));

  return (
    <ScrollView style={page.page} contentContainerStyle={page.body} testID="student-home"
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={T.brand}
        onRefresh={() => { onRefresh(); refreshSubjects().catch(() => {}); refreshNews().catch(() => {}); refreshTopics().catch(() => {}); }} />}>
      <View style={{ marginHorizontal: -16 }}>
        <StudentTopBar firstName={data.student?.firstName} level={m.scholarLevel ?? 1}
          levelProgress={m.levelProgress ?? 0} xpToNextLevel={m.xpToNextLevel ?? 500} schoolPoints={m.schoolXp ?? 0} />
      </View>

      {isBirthday(data.student?.dateOfBirth) && (
        <BirthdayCard firstName={data.student?.firstName} schoolName={schoolName ?? undefined} age={turningAge(data.student?.dateOfBirth)} />
      )}

      {/* B. The one thing to do first. */}
      {priority ? (
        <Card style={[s.priority, priority.kind === 'overdue' ? s.urgent : priority.kind === 'clear' ? s.calm : null]} testID="home-priority">
          <Text style={s.kicker}>{priority.kind === 'clear' ? 'Today' : 'Do this first'}</Text>
          <Text style={s.priorityTitle} testID={`home-priority-${priority.kind}`}>{priority.title}</Text>
          <Text style={s.priorityDetail} numberOfLines={2}>{priority.detail}</Text>
          <View style={{ flexDirection: 'row', marginTop: 12 }}>
            <SmallButton label={priority.action} onPress={() => act(priority)} busy={!!priority.topicId && opening === priority.topicId}
              testID="home-priority-action" />
          </View>
        </Card>
      ) : (
        <Card style={s.priority} testID="home-priority-loading"><Text style={s.priorityDetail}>Loading your day…</Text></Card>
      )}

      {/* C. Today's schedule. */}
      <SectionTitle title="Today" action="Timetable" onAction={go('/student-timetable')} testID="home-timetable-link" />
      <Card onPress={go('/student-timetable')} testID="home-next-class"
        accessibilityLabel={next ? `Next class ${next.subjectName ?? ''} at ${next.startTime ?? ''}` : 'No more classes today'}>
        <View style={s.row}>
          <IconBox icon={{ ios: 'clock', android: 'schedule', web: 'schedule' }} tint="blue" />
          <View style={s.grow}>
            {next ? (
              <>
                <Text style={s.label}>{soon != null && soon <= 15 ? `Starts in ${soon} min` : 'Next class'}</Text>
                <Text style={s.title} numberOfLines={1}>{next.subjectName || 'Class'}</Text>
                <Text style={s.caption} numberOfLines={1}>
                  {[next.startTime, next.endTime].filter(Boolean).join(' – ')}{next.roomNumber ? ` · ${next.roomNumber}` : ''}
                </Text>
              </>
            ) : (
              <>
                <Text style={s.title}>No more classes today</Text>
                <Text style={s.caption}>{periodsToday ? `${periodsToday} periods today` : 'Nothing on the timetable today'}</Text>
              </>
            )}
          </View>
          <Text style={s.chev}>›</Text>
        </View>
      </Card>

      {/* D. Continue learning. */}
      <SectionTitle title="Learning" action="Learn" onAction={go('/learn')} testID="home-learn-link" />
      <ContinueLearning />

      {/* E. Performance snapshot. */}
      {hasPerformance ? (
        <>
          <SectionTitle title="How it’s going" />
          <Card testID="home-performance">
            <View style={s.figures}>
              {chaptersOf(topics).length > 0 ? <Figure value={String(checksThisWeek)} label={checksThisWeek === 1 ? "chapter check this week" : "chapter checks this week"} testID="perf-checks" /> : null}
              {homeworkRate != null ? <Figure value={`${homeworkRate}%`} label="homework handed in" testID="perf-homework" /> : null}
              {averageMark != null ? <Figure value={`${Math.round(averageMark)}%`} label="average school mark" testID="perf-marks" /> : null}
            </View>
            {weakest ? (
              <Text style={[s.caption, { marginTop: 12 }]} testID="perf-next">
                Next: {weakest.name} is your lowest average ({Math.round(weakest.marksAverage!)}%). <Text style={s.link} onPress={go(`/subject?code=${encodeURIComponent(weakest.code)}`)}>See {weakest.name}</Text>
              </Text>
            ) : null}
          </Card>
        </>
      ) : null}

      {/* F. Latest from school. */}
      <SectionTitle title="From school" action="All of School" onAction={go('/school')} testID="home-school-link" />
      {latest ? (
        <Card onPress={go('/student-news')} testID="home-news" accessibilityLabel={`Latest notice: ${latest.title ?? ''}`}>
          <View style={s.row}>
            <IconBox icon={{ ios: 'megaphone', android: 'campaign', web: 'campaign' }} tint="amber" />
            <View style={s.grow}>
              <Text style={s.title} numberOfLines={1}>{latest.title || 'Notice'}</Text>
              <Text style={s.caption} numberOfLines={1}>
                {latest.createdAt ? new Date(latest.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''}
                {latest.content ? `${latest.createdAt ? ' · ' : ''}${latest.content}` : ''}
              </Text>
            </View>
            <Text style={s.chev}>›</Text>
          </View>
        </Card>
      ) : (
        <Card testID="home-news-empty">
          <Text style={s.caption}>{newsFailed ? 'Couldn’t load school news. Pull down to try again.' : news === undefined ? 'Loading…' : 'No notices from school yet.'}</Text>
        </Card>
      )}
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  priority: { paddingVertical: 16, backgroundColor: '#F4F1FF', borderColor: '#E2DBFF' },
  urgent: { backgroundColor: '#FFF4EC', borderColor: '#FBD9BF' },
  calm: { backgroundColor: '#EFF8F2', borderColor: '#CDEBD8' },
  kicker: { ...T.type.overline, color: T.text3, textTransform: 'uppercase' },
  priorityTitle: { ...T.type.title, color: T.text, marginTop: 4 },
  priorityDetail: { ...T.type.body, color: T.text2, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  label: { ...T.type.caption, color: T.infoInk, fontWeight: '700' },
  title: { ...T.type.heading, color: T.text },
  caption: { ...T.type.caption, color: T.text3 },
  link: { color: T.infoInk, fontWeight: '700' },
  chev: { fontSize: 22, color: T.text3 },
  figures: { flexDirection: 'row', gap: 12 },
});
