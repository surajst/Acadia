import { useRouter } from 'expo-router';
import { useContext, useMemo, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';

import { latestNews, useStudentNews } from '@/components/student/data';
import { EmptyLine, NavRow, RowGroup, SectionTitle, TabTitle, studentPage, type Tint } from '@/components/student/parts';
import { useSubjects } from '@/components/school/Subjects';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { studentDestination } from '../../constants/wheel';
import { DataContext } from './_layout';

/**
 * School: everything the school runs, in three groups, with the latest notices
 * on top. These are the same screens the home wheel used to open; only the
 * way in has changed.
 */
export default function SchoolScreen() {
  const T = useTheme();
  const page = useMemo(() => studentPage(T), [T]);
  const router = useRouter();
  const { schoolName } = useAuth();
  const { data, refreshData } = useContext(DataContext);
  const { data: news, refresh: refreshNews, error: newsFailed } = useStudentNews();
  const { data: subjects, refresh: refreshSubjects } = useSubjects(null, false);
  const [refreshing, setRefreshing] = useState(false);

  const recent = news ? [...news].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 2) : [];
  const latest = latestNews(news);
  const toDo = (subjects ?? []).reduce((n, x) => n + x.toDo, 0);
  const urgent = (subjects ?? []).reduce((n, x) => n + x.overdue + x.dueToday, 0);
  const next = data?.today?.nextClass;
  const attendance: number | null = data?.quickStats?.attendancePct ?? null;

  const row = (key: string, tint: Tint, caption: string | null, badge = 0) => {
    const d = studentDestination(key);
    return (
      <NavRow key={key} icon={d.icon} tint={tint} title={d.label} caption={caption} badge={badge}
        onPress={() => router.push(d.route as never)} testID={`school-${key}`} />
    );
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshData?.(), refreshNews().catch(() => {}), refreshSubjects().catch(() => {})]);
    setRefreshing(false);
  };

  return (
    <ScrollView style={page.page} contentContainerStyle={page.body} testID="school-screen"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.brand} />}>
      <TabTitle title="School" subtitle={schoolName ?? undefined} />

      <SectionTitle title="School updates" action="All news" onAction={() => router.push('/student-news' as never)} testID="school-all-news" />
      {recent.length ? (
        <RowGroup testID="school-updates">
          {recent.map((n) => (
            <NavRow key={n.id} icon={{ ios: 'megaphone', android: 'campaign', web: 'campaign' }} tint="amber"
              title={n.title || 'Notice'} onPress={() => router.push('/student-news' as never)}
              caption={[n.createdAt ? new Date(n.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : null, n.content].filter(Boolean).join(' · ')} />
          ))}
        </RowGroup>
      ) : (
        <EmptyLine testID="school-updates-empty"
          title={newsFailed ? 'Couldn’t load school news' : news === undefined ? 'Loading…' : 'No notices yet'}
          subtitle={newsFailed ? 'Pull down to try again.' : undefined} />
      )}

      <SectionTitle title="Classwork" />
      <RowGroup testID="school-classwork">
        <NavRow icon={{ ios: 'checklist', android: 'task_alt', web: 'task_alt' }} tint="violet" title="Homework"
          caption={subjects === undefined ? null : toDo ? `${toDo} to do` : 'All caught up'} badge={urgent}
          onPress={() => router.push('/homework' as never)} testID="school-homework" />
        {row('results', 'teal', 'Marks from school tests and exams')}
        {row('syllabus', 'slate', 'Topics for your class')}
      </RowGroup>

      <SectionTitle title="Your day" />
      <RowGroup testID="school-day">
        {row('timetable', 'blue', next ? `Next: ${next.subjectName ?? 'class'}${next.startTime ? ` at ${next.startTime}` : ''}` : 'Your week of classes')}
        {row('attendance', 'green', attendance != null ? `${attendance}% present over the last 60 days` : 'Your days at school')}
      </RowGroup>

      <SectionTitle title="News and media" />
      <RowGroup testID="school-media">
        {row('news', 'amber', latest?.title ? `Latest: ${latest.title}` : 'Notices from school')}
        {row('photos', 'rose', 'Photos from school events')}
        {row('videos', 'slate', 'Videos from your school')}
      </RowGroup>
    </ScrollView>
  );
}
