import { useLocalSearchParams, useRouter } from 'expo-router';
import { useContext, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { useLook } from '@/components/brand/look';
import { EmptyNote, HeaderButton, PlainHeader, Segmented, ToneRow, screen } from '@/components/brand/ui';
import HomeworkCard from '@/components/school/HomeworkCard';
import { homeworkRows, type HomeworkBucket } from '@/components/school/homeworkView';
import { SubjectCard, useSubjects } from '@/components/school/Subjects';
import { useAuth } from '@/context/AuthContext';
import { DataContext } from './_layout';

const EMPTY: Record<HomeworkBucket, string> = {
  due: 'Nothing due right now', submitted: 'Nothing waiting to be checked', graded: 'Nothing checked yet',
};

/**
 * Work teachers set: due, submitted or graded, soonest first. The button in
 * the header shows it by subject instead, one card per subject, each opening
 * that subject's page. A student opens a piece to answer it; a parent sees the
 * same, read-only, for their child.
 */
export default function HomeworkScreen() {
  const router = useRouter();
  const look = useLook();
  const { userRole } = useAuth();
  const { data } = useContext(DataContext);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const parent = userRole === 'PARENT';
  const childId = parent ? (id ?? data?.student?.id ?? null) : null;
  const childName: string = (data?.children ?? []).find((c: any) => c.id === childId)?.firstName ?? data?.student?.firstName ?? 'Your child';

  const { data: subjects, refresh, error } = useSubjects(childId, parent);
  const [bucket, setBucket] = useState<HomeworkBucket>('due');
  const [bySubject, setBySubject] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const due = homeworkRows(subjects, 'due').length;
  const rows = homeworkRows(subjects, bucket);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));
  const openSubject = (code: string) =>
    router.push(`/subject?code=${encodeURIComponent(code)}${parent ? `&id=${childId}` : ''}` as never);

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="homework-screen"
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={look.brand}
        onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }} />}>
      <PlainHeader title="Homework" onBack={back}
        subtitle={parent ? `Set for ${childName} by their subject teachers` : 'Set by your subject teachers'}
        right={<HeaderButton glyph={bySubject ? 'calendar' : 'book'} active={bySubject} onPress={() => setBySubject((v) => !v)}
          label={bySubject ? 'Show by due date' : 'Show by subject'} testID={bySubject ? 'homework-view-due' : 'homework-view-subject'} />}>
        {bySubject ? null : (
          <View style={{ marginTop: 16 }}>
            <Segmented idPrefix="homework" value={bucket} onChange={setBucket}
              options={[{ key: 'due', label: `Due (${due})` }, { key: 'submitted', label: 'Submitted' }, { key: 'graded', label: 'Graded' }]} />
          </View>
        )}
      </PlainHeader>

      <View style={[screen.body, { paddingTop: 14 }]}>
        {!subjects ? (
          <EmptyNote title={error ? 'Couldn’t load homework' : 'Loading homework…'} detail={error ? 'Pull down to try again.' : undefined} />
        ) : bySubject ? (
          subjects.length === 0
            ? <EmptyNote title="No subjects yet" detail="They appear once the school sets the timetable or homework." />
            : subjects.map((sub) => <SubjectCard key={sub.code} s={sub} onPress={() => openSubject(sub.code)} />)
        ) : rows.length === 0 ? (
          <EmptyNote title={EMPTY[bucket]} testID="homework-empty"
            detail={bucket === 'due' ? (parent ? `${childName} is all caught up.` : 'You’re all caught up.') : undefined} />
        ) : (
          rows.map((row) => (
            <HomeworkCard key={row.id} row={row} onOpen={parent ? undefined : () => router.push('/challenges' as never)} />
          ))
        )}

        {parent ? null : (
          <ToneRow tone="violet" glyph="eye" title="Your parents see this too" detail="Homework shows in the parent app" testID="homework-parents-note" />
        )}
      </View>
    </ScrollView>
  );
}
