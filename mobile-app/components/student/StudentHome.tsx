import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useProfilePhoto } from '@/context/ProfilePhotoContext';
import { getKidHome, getKidProfile, type KidHome, type KidProfile } from '../../services/api';
import { KID_HOME, KID_PROFILE, useCached } from '../../utils/cache';
import { plural } from '../../utils/plural';
import BellButton from '../brand/BellButton';
import Glyph, { LogoMark } from '../brand/Glyph';
import { C, TONES, useLook } from '../brand/look';
import { CurvedHeader, Heading, LevelDisc, Meter, Panel, Pill, ToneRow, screen, text } from '../brand/ui';
import { useUnread } from '../brand/useUnread';
import Emoji3D from '../kid/Emoji3D';
import { homeworkSummary } from '../school/homeworkView';
import { useSubjects } from '../school/Subjects';
import Avatar from '../ui/Avatar';
import BirthdayCard, { isBirthday, turningAge } from '../ui/BirthdayCard';
import ContinueLearning from './ContinueLearning';
import { chaptersOf, latestNews, useStudentNews, useTenupTopics } from './data';
import { classLabel, greeting, isNewNotice, lastParentPoints, levelLine, nextClassSummary, questSummary } from './view';

/**
 * A school student's Home: the level, then today's quests, homework and next
 * class, then how it is going. What each card says is worked out in view.ts.
 *
 * XP and points are kept apart on purpose. XP is everything earned and only
 * goes up -- the level is worked out from it. Points are what is left to spend.
 */
export default function StudentHome({ data, schoolName, refreshing, onRefresh }: {
  data: any; schoolName?: string | null; refreshing: boolean; onRefresh: () => void;
}) {
  const router = useRouter();
  const look = useLook();
  const { photoUri } = useProfilePhoto();
  // The moment this Home was opened: "due today" and "next class" are measured from it.
  const [now] = useState(() => new Date());

  const { data: subjects, refresh: refreshSubjects, error: subjectsFailed } = useSubjects(null, false);
  const { data: news, refresh: refreshNews } = useStudentNews();
  const { data: topics, refresh: refreshTopics } = useTenupTopics();
  const { data: home, refresh: refreshHome, error: homeFailed } = useCached<KidHome>(KID_HOME, getKidHome);
  const { data: profile, refresh: refreshProfile } = useCached<KidProfile>(KID_PROFILE, getKidProfile);
  const { unread, refreshUnread } = useUnread();

  const student = data.student ?? {};
  const m = data.metrics ?? {};
  const level: number = m.scholarLevel ?? 1;
  const points: number = m.schoolXp ?? 0;
  const attendance: number | null = data.quickStats?.attendancePct ?? null;
  const quests = questSummary(home, homeFailed);
  const homework = homeworkSummary(subjects, subjectsFailed);
  const next = nextClassSummary(data.today, now);
  const notice = latestNews(news);
  const given = lastParentPoints(home);
  const go = (path: string) => () => router.push(path as never);

  const reload = () => {
    onRefresh();
    [refreshSubjects, refreshNews, refreshTopics, refreshHome, refreshProfile].forEach((r) => r().catch(() => {}));
    void refreshUnread();
  };

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="student-home"
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={look.brand} onRefresh={reload} />}>
      <CurvedHeader testID="student-top-bar">
        <View style={s.brandRow}>
          <LogoMark size={36} />
          <Text style={s.wordmark} numberOfLines={1}>ACADIA</Text>
          <Pressable onPress={go('/rewards')} accessibilityRole="button" testID="top-points" style={s.points}
            accessibilityLabel={`${points} school points to spend`}>
            <Glyph name="star" size={18} color={TONES.amber.solid} />
            <Text style={s.pointsText}>{points.toLocaleString()}</Text>
          </Pressable>
          <BellButton unread={unread} onColor />
        </View>
        <View style={s.helloRow}>
          <View style={s.grow}>
            <Text style={s.greeting}>{greeting(now)}</Text>
            <Text style={s.name} accessibilityRole="header" numberOfLines={1}>{student.firstName || 'Scholar'}</Text>
            <Text style={s.klass} numberOfLines={2}>{[classLabel(student), schoolName].filter(Boolean).join(' · ')}</Text>
          </View>
          <Pressable onPress={go('/profile')} accessibilityRole="button" accessibilityLabel="Your profile" testID="top-profile" style={s.avatar}>
            {photoUri || !home?.child.avatar
              ? <Avatar uri={photoUri} initial={student.firstName ?? ''} size={84} tone="onGradient" />
              : <Emoji3D emoji={home.child.avatar} size={60} />}
          </Pressable>
        </View>
      </CurvedHeader>

      <View style={[screen.body, s.lift]}>
        <Panel onPress={go('/rewards')} style={s.level} testID="top-level"
          accessibilityLabel={`Scholar Level ${level}. ${m.xpToNextLevel ?? 0} XP to level ${level + 1}.`}>
          <LevelDisc level={level} />
          <View style={s.grow}>
            <Text style={text.strong} numberOfLines={1}>Scholar Level {level}</Text>
            <View style={{ marginVertical: 7 }}><Meter percent={m.levelProgress ?? 0} color={TONES.teal.solid} /></View>
            <View style={s.levelFoot}>
              <Text style={s.levelNext} numberOfLines={1}>{m.xpToNextLevel ?? 0} XP to Level {level + 1}</Text>
              <Text style={s.levelXp} numberOfLines={1}>{levelLine(m)}</Text>
            </View>
          </View>
        </Panel>

        {isBirthday(student.dateOfBirth) && (
          <BirthdayCard firstName={student.firstName} schoolName={schoolName ?? undefined} age={turningAge(student.dateOfBirth)} />
        )}

        {isNewNotice(notice, now.getTime()) ? (
          <ToneRow tone="violet" glyph="megaphone" title={notice!.title || 'New from school'} detail="New from school" plain
            trailing={<Pill text="New" tone="coral" solid />} onPress={go('/student-news')} testID="home-news" />
        ) : null}
        <ToneRow tone="amber" glyph="quests" title={quests.title} detail={quests.detail} onPress={go('/quests')} testID="home-quests" />
        <ToneRow tone={homework.kind === 'clear' ? 'teal' : 'coral'} glyph={homework.kind === 'clear' ? 'check' : 'clipboard'}
          title={homework.title} detail={homework.detail} onPress={go('/homework')} testID="home-homework" />
        <ToneRow tone="blue" glyph="clock" title={next.title} detail={next.detail} onPress={go('/student-timetable')} testID="home-next-class" />
        {chaptersOf(topics).length ? <ContinueLearning /> : null}

        <Heading title="How it’s going" glyph="bars" />
        <View style={s.stats} testID="home-stats">
          {attendance != null ? <Stat value={`${attendance}%`} label="Attendance" tone="teal" onPress={go('/student-attendance')} testID="stat-attendance" /> : null}
          <Stat value={profile ? String(profile.stats.questsDone) : '–'} label="Quests done" tone="violet" onPress={go('/quests')} testID="stat-quests" />
          <Stat value={plural(home?.streak.current ?? m.activeStreak ?? 0, 'day')} label="Streak" tone="coral" onPress={go('/kid-badges')} testID="stat-streak" />
        </View>

        {given ? (
          <ToneRow plain tone="pink" glyph="heart" title={`+${given.xp} Parent points`} detail={`From home · ${given.title}`}
            onPress={go('/store')} testID="home-parent-points" />
        ) : null}
      </View>
    </ScrollView>
  );
}

function Stat({ value, label, tone, onPress, testID }: {
  value: string; label: string; tone: keyof typeof TONES; onPress: () => void; testID: string;
}) {
  const t = TONES[tone];
  return (
    <Panel onPress={onPress} testID={testID} accessibilityLabel={`${label}: ${value}`} style={[s.stat, { backgroundColor: t.soft, borderColor: t.soft }]}>
      <Text style={[s.statValue, { color: t.ink }]} numberOfLines={1}>{value}</Text>
      <Text style={s.statLabel} numberOfLines={1}>{label}</Text>
    </Panel>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wordmark: { flex: 1, fontSize: 21, fontWeight: '800', letterSpacing: 0.8, color: C.white },
  points: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 13, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.18)' },
  pointsText: { fontSize: 16, fontWeight: '700', color: C.white },
  helloRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, paddingBottom: 38 },
  greeting: { fontSize: 18, fontWeight: '500', color: C.white },
  name: { fontSize: 32, lineHeight: 40, fontWeight: '800', color: C.white },
  klass: { fontSize: 14, lineHeight: 19, fontWeight: '500', color: C.white },
  avatar: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  lift: { marginTop: -62 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 24 },
  levelFoot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
  levelNext: { fontSize: 12.5, fontWeight: '500', color: C.muted },
  levelXp: { fontSize: 12.5, fontWeight: '700', color: C.text2 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 13 },
  statValue: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 12.5, fontWeight: '500', color: C.text2, marginTop: 2 },
});
