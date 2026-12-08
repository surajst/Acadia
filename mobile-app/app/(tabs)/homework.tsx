import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Bouncy, FadeIn } from '@/components/fun/Motion';
import { KidScreen } from '@/components/kid/KidChrome';
import { KF } from '@/components/kid/kidTheme';
import { ParentHero } from '@/components/parent/ParentChrome';
import { HomeworkList } from '@/components/school/Homework';
import { SubjectCard, flatten, useSubjects } from '@/components/school/Subjects';
import { useAuth } from '@/context/AuthContext';
import { DataContext } from './_layout';

type View_ = 'subject' | 'due';

/**
 * Work teachers set, by subject: one card per subject the class studies, each
 * opening that subject's page. "By due date" is one tap away for "what's due
 * tomorrow, in any subject?". A student opens a piece to answer it; a parent
 * sees the same, read-only, for their child.
 */
export default function HomeworkScreen() {
  const router = useRouter();
  const { userRole } = useAuth();
  const { data } = useContext(DataContext);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const parent = userRole === 'PARENT';
  const childId = parent ? (id ?? data?.student?.id ?? null) : null;
  const childName: string = parent
    ? ((data?.children ?? []).find((c: any) => c.id === childId)?.firstName ?? data?.student?.firstName ?? 'your child')
    : 'mine';

  const { data: subjects, refresh, error } = useSubjects(childId, parent);
  const [view, setView] = useState<View_>('subject');
  const [refreshing, setRefreshing] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));

  if (!subjects) {
    return <KidScreen tabs={false} loading error={error ? 'Could not load homework. Pull down to try again.' : undefined}>{null}</KidScreen>;
  }
  const toDo = subjects.reduce((n, s) => n + s.toDo, 0);
  const overdue = subjects.reduce((n, s) => n + s.overdue, 0);
  const subtitle = toDo === 0
    ? (parent ? `${childName} is all caught up.` : 'All caught up!')
    : `${toDo} to do across ${subjects.filter((s) => s.toDo > 0).length} subject${subjects.filter((s) => s.toDo > 0).length === 1 ? '' : 's'}${overdue ? ` · ${overdue} overdue` : ''}`;
  const open = (code: string) =>
    router.push((parent ? `/subject?code=${encodeURIComponent(code)}&id=${childId}` : `/subject?code=${encodeURIComponent(code)}`) as never);

  const option = (value: View_, label: string) => (
    <View style={{ flex: 1 }} key={value}>
      <Bouncy onPress={() => setView(value)} sound={false} testID={`homework-view-${value}`}
        accessibilityLabel={view === value ? `${label}, showing` : `Show ${label.toLowerCase()}`}
        style={[s.option, view === value ? s.optionOn : null]}>
        <Text style={[s.optionText, view === value ? { color: '#FFFFFF' } : null]}>{label}</Text>
      </Bouncy>
    </View>
  );

  return (
    <KidScreen tabs={false} refreshing={refreshing}
      onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }}>
      <ParentHero onBack={back} eyebrow={parent ? `${childName.toUpperCase()}'S` : 'SCHOOL'} title="Homework" emoji="📚" subtitle={subtitle} />
      <View style={s.body}>
        <View style={s.switch}>
          {option('subject', 'By subject')}
          {option('due', 'By due date')}
        </View>

        {view === 'subject' ? (
          subjects.length === 0 ? (
            <Text style={s.empty}>No subjects are set up for this class yet.</Text>
          ) : (
            <View style={{ gap: 10 }}>
              {subjects.map((sub, i) => (
                <FadeIn key={sub.code} delay={30 + i * 40}>
                  <SubjectCard s={sub} onPress={() => open(sub.code)} />
                </FadeIn>
              ))}
            </View>
          )
        ) : (
          <HomeworkList items={flatten(subjects)} whose={parent ? childName : 'mine'}
            onOpen={parent ? undefined : () => router.push('/challenges' as never)} />
        )}
      </View>
    </KidScreen>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 16 },
  switch: { flexDirection: 'row', backgroundColor: '#EEF0F6', borderRadius: 999, padding: 4, gap: 4 },
  option: { borderRadius: 999, paddingVertical: 9, alignItems: 'center' },
  optionOn: { backgroundColor: '#4F46E5' },
  optionText: { fontFamily: KF.black, fontSize: 14.5, color: '#475569' },
  empty: { fontFamily: KF.bold, fontSize: 14, color: '#64748B', textAlign: 'center', paddingVertical: 12 },
});
