import { useCallback, useContext, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { KidScreen } from '@/components/kid/KidChrome';
import { ParentHero } from '@/components/parent/ParentChrome';
import { HomeworkList, homeworkSummary, type HomeworkItem } from '@/components/school/Homework';
import { useAuth } from '@/context/AuthContext';
import { getChildHomework, getMyHomework } from '@/services/api';
import { useCached } from '@/utils/cache';
import { DataContext } from './_layout';

/**
 * Homework and other work teachers set, by subject. A student opens a piece
 * to answer it; a parent sees the same list for their child, read-only.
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

  const key = parent ? `school/homework/${childId ?? 'none'}` : 'school/homework/mine';
  const fetcher = useCallback(
    () => (parent ? (childId ? getChildHomework(childId) : Promise.resolve([])) : getMyHomework()) as Promise<HomeworkItem[]>,
    [parent, childId],
  );
  const { data: items, refresh, error } = useCached<HomeworkItem[]>(key, fetcher);
  const [refreshing, setRefreshing] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));

  if (!items) {
    return <KidScreen tabs={false} loading error={error ? 'Could not load homework. Pull down to try again.' : undefined}>{null}</KidScreen>;
  }
  const sum = homeworkSummary(items);
  const subtitle = sum.toDo === 0
    ? (parent ? `${childName} is all caught up.` : 'All caught up!')
    : `${sum.toDo} to do${sum.overdue ? ` · ${sum.overdue} overdue` : ''}${sum.dueToday ? ` · ${sum.dueToday} due today` : ''}`;

  return (
    <KidScreen tabs={false} refreshing={refreshing}
      onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }}>
      <ParentHero onBack={back} eyebrow={parent ? `${childName.toUpperCase()}'S` : 'SCHOOL'} title="Homework" emoji="📚" subtitle={subtitle} />
      <View style={{ paddingHorizontal: 16, paddingTop: 18 }}>
        <HomeworkList items={items} whose={parent ? childName : 'mine'}
          onOpen={parent ? undefined : () => router.push('/challenges' as never)} />
      </View>
    </KidScreen>
  );
}
