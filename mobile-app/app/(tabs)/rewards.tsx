import { useRouter } from 'expo-router';
import { useContext, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Bar, Card, NavRow, RowGroup, SectionTitle, TabTitle, studentPage } from '@/components/student/parts';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { getKidHome, type KidHome } from '../../services/api';
import { KID_HOME, useCached } from '../../utils/cache';
import { studentDestination } from '../../constants/wheel';
import { DataContext } from './_layout';

/**
 * Rewards: the Scholar Level, the two kinds of points and where each is spent,
 * and the ways to earn more.
 *
 * XP and points are different things and are never added together here:
 *   - XP is everything earned at school. It only goes up; the level counts it.
 *   - School points are what is left of it to spend in the school store.
 *   - Home points come from quests a parent sets, and are spent in the family store.
 */
export default function RewardsScreen() {
  const T = useTheme();
  const page = useMemo(() => studentPage(T), [T]);
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const { data, refreshData } = useContext(DataContext);
  const { data: home, refresh: refreshHome } = useCached<KidHome>(KID_HOME, getKidHome);
  const [refreshing, setRefreshing] = useState(false);

  const m = data?.metrics ?? {};
  const level: number = m.scholarLevel ?? 1;
  const earned: number = m.totalXp ?? 0;
  const schoolPoints: number = m.schoolXp ?? 0;
  const homePoints: number = home?.balance ?? m.parentXp ?? 0;
  const daily = (home?.dailyQuests ?? []).filter((d) => d.status === 'ACTIVE');
  const toTick = daily.filter((d) => d.canTick).length;
  const go = (route: string) => () => router.push(route as never);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshData?.(), refreshHome().catch(() => {})]);
    setRefreshing(false);
  };

  return (
    <ScrollView style={page.page} contentContainerStyle={page.body} testID="rewards-screen"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.brand} />}>
      <TabTitle title="Rewards" />

      <Card testID="rewards-level" accessibilityLabel={`Scholar Level ${level}. ${earned} XP earned.`}>
        <Text style={s.kicker}>Scholar level</Text>
        <View style={s.levelRow}>
          <Text style={s.level}>Level {level}</Text>
          <Text style={s.xp} testID="rewards-xp">{earned.toLocaleString()} XP earned</Text>
        </View>
        <Bar percent={m.levelProgress ?? 0} color={T.success} />
        <Text style={s.note}>{m.xpToNextLevel ?? 500} XP to Level {level + 1}. XP counts what you earn at school and never goes down when you spend points.</Text>
      </Card>

      <SectionTitle title="Points to spend" />
      <RowGroup testID="rewards-points">
        <NavRow icon={{ ios: 'building.columns', android: 'school', web: 'school' }} tint="amber"
          title={`${schoolPoints.toLocaleString()} school points`} caption="Earned at school · spend them in the school store"
          onPress={go(studentDestination('rewards').route)} testID="rewards-school-store" />
        <NavRow icon={{ ios: 'house', android: 'home', web: 'home' }} tint="blue"
          title={`${homePoints.toLocaleString()} home points`} caption="From quests your parent sets · spend them in the family store"
          onPress={go('/store')} testID="rewards-family-store" />
      </RowGroup>

      <SectionTitle title="Earn more" />
      <RowGroup testID="rewards-earn">
        <NavRow icon={studentDestination('challenges').icon} tint="violet" title="Challenges"
          caption="Answer questions from school and earn points" onPress={go(studentDestination('challenges').route)} testID="rewards-challenges" />
        <NavRow icon={studentDestination('quests').icon} tint="rose" title="Quests from home"
          caption={home ? (home.openQuests.length ? `${home.openQuests.length} to do` : home.waitingQuests.length ? `${home.waitingQuests.length} waiting for your parent` : 'None open right now') : 'Tasks your parent sets'}
          badge={home?.openQuests.length ?? 0} onPress={go(studentDestination('quests').route)} testID="rewards-quests" />
        {daily.length ? (
          <NavRow icon={{ ios: 'flame', android: 'local_fire_department', web: 'local_fire_department' }} tint="amber" title="Every day"
            caption={toTick ? `${toTick} to tick today` : 'All ticked today'} badge={toTick} onPress={go('/kid-daily')} testID="rewards-daily" />
        ) : null}
        <NavRow icon={{ ios: 'hand.raised', android: 'volunteer_activism', web: 'volunteer_activism' }} tint="green" title="Helped out"
          caption={home?.volunteer?.waiting ? `${home.volunteer.waiting} waiting for your parent` : 'Tell your parent when you help at home'}
          onPress={go('/volunteer')} testID="rewards-helped" />
      </RowGroup>

      <SectionTitle title="Achievements" />
      <RowGroup testID="rewards-achievements">
        <NavRow icon={{ ios: 'rosette', android: 'workspace_premium', web: 'workspace_premium' }} tint="teal" title="Badges"
          caption={home ? `${home.badges.unlocked} of ${home.badges.total} unlocked${home.badges.next ? ` · next: ${home.badges.next.title}` : ''}` : 'Badges you have unlocked'}
          onPress={go('/kid-badges')} testID="rewards-badges" />
      </RowGroup>
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  kicker: { ...T.type.overline, color: T.text3, textTransform: 'uppercase' },
  levelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 4, marginBottom: 8 },
  level: { ...T.type.title, color: T.text },
  xp: { ...T.type.label, color: T.text2, flexShrink: 1, textAlign: 'right' },
  note: { ...T.type.caption, color: T.text3, marginTop: 8 },
});
