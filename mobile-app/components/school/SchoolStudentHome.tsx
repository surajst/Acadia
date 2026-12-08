import { useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useProfilePhoto } from '@/context/ProfilePhotoContext';
import { useTheme, type Theme } from '@/context/ThemeContext';
import HomeWheel from '../HomeWheel';
import HubTile, { TileGrid } from '../fun/HubTile';
import { FadeIn } from '../fun/Motion';
import BirthdayCard, { isBirthday, turningAge } from '../ui/BirthdayCard';
import StudentHeader from '../ui/StudentHeader';
import { SectionLabel } from '../ui/TodaySection';
import { useSubjects } from './Subjects';
import { SpaceSwitch } from './Space';

/**
 * A school student's School side: big tiles for homework and the day, with
 * every school screen still one tap away on the wheel underneath.
 */
export default function SchoolStudentHome({ data, schoolName, refreshing, onRefresh }: {
  data: any; schoolName?: string | null; refreshing: boolean; onRefresh: () => void;
}) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const { photoUri } = useProfilePhoto();
  const { data: subjects, refresh } = useSubjects(null, false);

  const m = data.metrics ?? {};
  const today = data.today ?? {};
  const next = today.nextClass;
  const hw = {
    toDo: (subjects ?? []).reduce((n, x) => n + x.toDo, 0),
    overdue: (subjects ?? []).reduce((n, x) => n + x.overdue, 0),
    dueToday: (subjects ?? []).reduce((n, x) => n + x.dueToday, 0),
    subjects: (subjects ?? []).filter((x) => x.toDo > 0).map((x) => x.name),
  };
  const go = (path: string) => () => router.push(path as never);

  return (
    <ScrollView style={s.page} contentContainerStyle={{ paddingBottom: 48 }}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={T.brand}
        onRefresh={() => { onRefresh(); refresh().catch(() => {}); }} />}>
      <StudentHeader
        photoUri={photoUri}
        onProfilePress={go('/profile')}
        onSettingsPress={go('/settings')}
        firstName={data.student?.firstName}
        streak={m.activeStreak ?? 0}
        level={m.scholarLevel ?? 1}
        schoolXp={m.schoolXp ?? 0}
        parentXp={m.parentXp ?? 0}
        levelProgress={m.levelProgress ?? 0}
        xpToNextLevel={m.xpToNextLevel ?? 500}
      />

      <View style={s.body}>
        <SpaceSwitch />
        {isBirthday(data.student?.dateOfBirth) && (
          <BirthdayCard firstName={data.student?.firstName} schoolName={schoolName ?? undefined} age={turningAge(data.student?.dateOfBirth)} />
        )}

        <FadeIn delay={40}>
          <TileGrid>
            <HubTile wide tone={hw.overdue ? 'orange' : hw.toDo ? 'purple' : 'green'} emoji="📚" title="Homework" testID="tile-homework"
              value={subjects === undefined ? '…' : hw.toDo ? `${hw.toDo} to do` : 'All caught up ✓'}
              caption={hw.overdue ? `${hw.overdue} overdue · ${hw.subjects.slice(0, 3).join(', ')}`
                : hw.dueToday ? `${hw.dueToday} due today · ${hw.subjects.slice(0, 3).join(', ')}`
                : hw.subjects.length ? hw.subjects.slice(0, 3).join(', ') : 'Nothing set right now'}
              badge={hw.overdue + hw.dueToday} onPress={go('/homework')} />
            <HubTile tone="sky" emoji="🕘" title="Next class" testID="tile-timetable"
              value={next ? next.subjectName || 'Class' : 'Done today'}
              caption={next ? [next.startTime, next.roomNumber].filter(Boolean).join(' · ') : today.periodsToday ? `${today.periodsToday} periods today` : 'See your timetable'}
              onPress={go('/student-timetable')} />
            <HubTile tone="teal" emoji="📊" title="Results" testID="tile-results" caption="Marks by subject" onPress={go('/student-results')} />
            <HubTile tone="green" emoji="🗓️" title="Attendance" testID="tile-attendance" caption="Your days at school" onPress={go('/student-attendance')} />
            <HubTile tone="pink" emoji="🏆" title="Challenges" testID="tile-challenges" caption="Answer and earn points" onPress={go('/challenges')} />
            <HubTile wide tone="gold" emoji="🎁" title="School rewards" testID="tile-rewards"
              value={`${m.schoolXp ?? 0} school points`} caption="Spend them in the school's reward store" onPress={go('/marketplace')} />
          </TileGrid>
        </FadeIn>

        <View>
          <SectionLabel label="EVERYTHING AT SCHOOL" />
          <HomeWheel />
        </View>
      </View>
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg },
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 18 },
});
