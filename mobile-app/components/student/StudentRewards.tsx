import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getKidHome, getStudentTasks, type KidHome } from '../../services/api';
import { KID_HOME, useCached } from '../../utils/cache';
import { TrophyArt } from '../brand/Art';
import Glyph, { type GlyphName } from '../brand/Glyph';
import { C, TONES, useLook } from '../brand/look';
import { CurvedHeader, EmptyNote, Heading, LevelDisc, Meter, Panel, ToneRow, screen, text } from '../brand/ui';
import Emoji3D from '../kid/Emoji3D';
import { STUDENT_TASKS } from './data';
import { challengeSummary, levelLine, storePreview, type StoreCard, type StudentTask } from './view';

/**
 * Rewards: the Scholar Level, the two kinds of points and what they buy, and
 * the badges unlocked so far.
 *
 * XP and points are different things and are never added together here:
 *   - XP is everything earned at school. It only goes up; the level counts it.
 *   - School points are what is left of it to spend in the school store.
 *   - Parent points come from quests a parent sets, and are spent in the family store.
 */
export default function StudentRewards({ data, refreshData }: { data: any; refreshData?: () => Promise<void> }) {
  const router = useRouter();
  const look = useLook();
  const { data: home, refresh: refreshHome } = useCached<KidHome>(KID_HOME, getKidHome);
  const { data: tasks, refresh: refreshTasks } = useCached<StudentTask[]>(STUDENT_TASKS, getStudentTasks);
  const [refreshing, setRefreshing] = useState(false);

  const m = data?.metrics ?? {};
  const level: number = m.scholarLevel ?? 1;
  const schoolPoints: number = m.schoolXp ?? 0;
  const parentPoints: number = home?.balance ?? m.parentXp ?? 0;
  const cards = storePreview(home?.store, data?.rewardInventoryList, schoolPoints);
  const badges = home?.badges;
  const go = (route: string) => () => router.push(route as never);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshData?.(), refreshHome().catch(() => {}), refreshTasks().catch(() => {})]);
    setRefreshing(false);
  };

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="rewards-screen"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={look.brand} />}>
      <CurvedHeader>
        <View style={s.top}>
          <Text style={s.title} accessibilityRole="header">Rewards</Text>
          <TrophyArt />
        </View>
        <View style={s.level} testID="rewards-level" accessibilityLabel={`Scholar Level ${level}. ${levelLine(m)}.`}>
          <LevelDisc level={level} />
          <View style={s.grow}>
            <Text style={s.xp} testID="rewards-xp">{levelLine(m)}</Text>
            <View style={{ marginVertical: 7 }}><Meter percent={m.levelProgress ?? 0} color="#7EE2C6" track="rgba(255,255,255,0.28)" /></View>
            <Text style={s.next}>{m.xpToNextLevel ?? 0} XP to Level {level + 1}. Spending points never lowers your level.</Text>
          </View>
        </View>
      </CurvedHeader>

      <View style={[screen.body, { marginTop: -28 }]}>
        <View style={s.pair}>
          <Points glyph="star" color={TONES.amber.solid} value={schoolPoints} label="School points" onPress={go('/marketplace')} testID="rewards-school-store" />
          <Points glyph="heart" color={TONES.pink.solid} value={parentPoints} label="Parent points" onPress={go('/store')} testID="rewards-family-store" />
        </View>

        <Heading title="Reward store" action="See all" onAction={go('/marketplace')} testID="rewards-see-all" />
        {cards.length ? (
          <View style={s.store} testID="rewards-store">
            {cards.map((c) => <StoreTile key={`${c.from}-${c.id}`} card={c} onPress={go(c.from === 'home' ? '/store' : '/marketplace')} />)}
          </View>
        ) : <EmptyNote title="Nothing in the store yet" detail="Your school and your parents add rewards here." />}

        <Panel onPress={go('/kid-badges')} testID="rewards-badges"
          accessibilityLabel={badges ? `Achievements, ${badges.unlocked} of ${badges.total} badges` : 'Achievements'}>
          <View style={s.badgeHead}>
            <Text style={[text.title, s.grow]}>Achievements</Text>
            <Text style={text.small}>{badges ? `${badges.unlocked} of ${badges.total} badges` : ''}</Text>
          </View>
          {badges?.recent.length ? (
            <View style={s.badges}>
              {badges.recent.slice(0, 5).map((b) => (
                <View key={b.key} style={s.badge}><Emoji3D emoji={b.emoji} size={32} /></View>
              ))}
            </View>
          ) : (
            <Text style={[text.body, { marginTop: 4 }]} numberOfLines={2}>
              {badges?.next ? `Next: ${badges.next.title}. ${badges.next.how}` : 'Finish quests to unlock badges.'}
            </Text>
          )}
        </Panel>

        <ToneRow plain tone="coral" glyph="target" title="Challenges" detail={challengeSummary(tasks)} onPress={go('/challenges')} testID="rewards-challenges" />
      </View>
    </ScrollView>
  );
}

function Points({ glyph, color, value, label, onPress, testID }: {
  glyph: GlyphName; color: string; value: number; label: string; onPress: () => void; testID: string;
}) {
  return (
    <Panel onPress={onPress} style={s.points} testID={testID} accessibilityLabel={`${value} ${label}, open the store`}>
      <View style={s.pointsRow}><Glyph name={glyph} size={24} color={color} /><Text style={s.pointsValue} numberOfLines={1}>{value.toLocaleString()}</Text></View>
      <Text style={s.pointsLabel} numberOfLines={1}>{label}</Text>
    </Panel>
  );
}

function StoreTile({ card, onPress }: { card: StoreCard; onPress: () => void }) {
  const look = useLook();
  const home = card.from === 'home';
  return (
    <Panel onPress={onPress} style={s.item} testID={`store-card-${card.title}`}
      accessibilityLabel={`${card.title}, ${card.cost} ${home ? 'Parent' : 'school'} points${card.affordable ? ', you have enough' : ''}`}>
      <View style={[s.picture, { backgroundColor: home ? TONES.pink.soft : look.soft }]}>
        {card.emoji ? <Emoji3D emoji={card.emoji} size={40} /> : <Glyph name="gift" size={34} color={home ? TONES.pink.solid : look.brand} />}
        <View style={[s.price, { backgroundColor: home ? TONES.pink.ink : look.brand }]}><Text style={s.priceText}>{card.cost} pts</Text></View>
      </View>
      <Text style={s.itemTitle} numberOfLines={2}>{card.title}</Text>
      <Text style={text.small}>{home ? 'From home' : 'From school'}</Text>
    </Panel>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flexShrink: 1, fontSize: 32, fontWeight: '800', color: C.white },
  level: {
    flexDirection: 'row', alignItems: 'center', gap: 13, padding: 13, marginTop: 10, marginBottom: 26,
    borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', backgroundColor: 'rgba(20,16,70,0.16)',
  },
  xp: { fontSize: 16, fontWeight: '700', color: C.white },
  next: { fontSize: 12.5, lineHeight: 17, fontWeight: '500', color: C.white },
  pair: { flexDirection: 'row', gap: 12 },
  points: { flex: 1, borderRadius: 22 },
  pointsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointsValue: { flexShrink: 1, fontSize: 25, fontWeight: '800', color: C.ink },
  pointsLabel: { fontSize: 14, fontWeight: '600', color: C.text2, marginTop: 4 },
  store: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  item: { width: '48.3%', padding: 10 },
  picture: { height: 76, borderRadius: 15, justifyContent: 'center', alignItems: 'flex-start', paddingLeft: 12, marginBottom: 9 },
  price: { position: 'absolute', top: 8, right: 8, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  priceText: { fontSize: 12, fontWeight: '800', color: C.white },
  itemTitle: { fontSize: 14.5, lineHeight: 19, minHeight: 38, fontWeight: '700', color: C.ink },
  badgeHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badges: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  badge: { width: 50, height: 50, borderRadius: 25, backgroundColor: C.page, alignItems: 'center', justifyContent: 'center' },
});
