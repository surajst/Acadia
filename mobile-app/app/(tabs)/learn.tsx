import { useRouter } from 'expo-router';
import { useContext, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text } from 'react-native';

import ContinueLearning from '@/components/student/ContinueLearning';
import { chaptersOf, useTenupLaunch, useTenupTopics } from '@/components/student/data';
import { EmptyLine, NavRow, RowGroup, SectionTitle, SmallButton, TabTitle, TINTS, studentPage, type Tint } from '@/components/student/parts';
import { useSubjects } from '@/components/school/Subjects';
import { useTheme } from '@/context/ThemeContext';
import { DataContext } from './_layout';

const TINT_CYCLE: Tint[] = ['violet', 'blue', 'green', 'amber', 'rose', 'teal'];

/**
 * Learn: the student's subjects, TenUp chapter practice where the school has
 * it, and the syllabus. School marks stay on School (Results); what is here is
 * the student's own learning.
 */
export default function LearnScreen() {
  const T = useTheme();
  const page = useMemo(() => studentPage(T), [T]);
  const router = useRouter();
  const { data } = useContext(DataContext);
  const { data: subjects, refresh: refreshSubjects, error: subjectsFailed } = useSubjects(null, false);
  const { data: topics, refresh: refreshTopics } = useTenupTopics();
  const { open, opening, error: openFailed } = useTenupLaunch(() => { refreshTopics().catch(() => {}); });
  const [refreshing, setRefreshing] = useState(false);
  const chapters = chaptersOf(topics);
  const klass = [data?.student?.gradeName, data?.student?.sectionName].filter(Boolean).join(' ');

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshSubjects().catch(() => {}), refreshTopics().catch(() => {})]);
    setRefreshing(false);
  };

  return (
    <ScrollView style={page.page} contentContainerStyle={page.body} testID="learn-screen"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.brand} />}>
      <TabTitle title="Learn" subtitle={klass ? `Your subjects in ${klass}` : 'Your subjects'} />

      <ContinueLearning onLearnTab />

      <SectionTitle title="Subjects" />
      {subjects === undefined ? (
        subjectsFailed
          ? <EmptyLine title="Couldn’t load your subjects" subtitle="Pull down to try again." testID="learn-subjects-error" />
          : <EmptyLine title="Loading your subjects…" />
      ) : subjects.length === 0 ? (
        <EmptyLine title="No subjects yet" subtitle="They appear once your school sets your timetable or homework." testID="learn-subjects-empty" />
      ) : (
        <RowGroup testID="learn-subjects">
          {subjects.map((x, i) => (
            <NavRow key={x.code} icon={{ ios: 'book.closed', android: 'book', web: 'book' }} tint={TINT_CYCLE[i % TINT_CYCLE.length]}
              title={x.name} testID={`learn-subject-${x.code}`}
              caption={[
                x.toDo ? `${x.toDo} homework to do` : 'No homework waiting',
                x.marksAverage != null ? `average ${Math.round(x.marksAverage)}%` : null,
              ].filter(Boolean).join(' · ')}
              badge={x.overdue + x.dueToday}
              onPress={() => router.push(`/subject?code=${encodeURIComponent(x.code)}` as never)} />
          ))}
        </RowGroup>
      )}

      {chapters.length ? (
        <>
          <SectionTitle title="Chapter practice" />
          <RowGroup testID="learn-chapters">
            {chapters.map((c) => (
              <NavRow key={c.chapter} icon={{ ios: 'pencil.and.list.clipboard', android: 'quiz', web: 'quiz' }} tint="teal"
                title={c.chapterName ?? c.topicName ?? c.chapter} titleLines={2} testID={`learn-chapter-${c.chapter}`}
                caption={c.lastScore != null ? `Last check: ${c.lastScore}/${c.lastMax}` : 'Practice and a short check'}
                trailing={<SmallButton label="Practise" onPress={() => open(c.topicId)} busy={opening === c.topicId}
                  disabled={opening !== null && opening !== c.topicId}
                  accessibilityLabel={`Practise ${c.chapterName ?? 'chapter'}`} testID={`learn-practise-${c.chapter}`} />} />
            ))}
          </RowGroup>
          {openFailed ? <Text style={{ ...T.type.caption, color: TINTS.rose.ink }}>{openFailed}</Text> : null}
        </>
      ) : null}

      <SectionTitle title="Syllabus" />
      <RowGroup>
        <NavRow icon={{ ios: 'list.bullet.rectangle', android: 'list_alt', web: 'list_alt' }} tint="slate"
          title="Syllabus" caption={chapters.length ? 'Every topic for your class, with practice where it’s ready' : 'Every topic for your class, and which are done'}
          onPress={() => router.push('/syllabus' as never)} testID="learn-syllabus" />
      </RowGroup>
    </ScrollView>
  );
}
