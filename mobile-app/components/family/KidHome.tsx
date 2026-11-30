import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useTheme, type Theme } from '../../context/ThemeContext';
import { claimQuest, getKidHome, type KidHome as KidHomeData } from '../../services/api';
import { coin, oops } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { celebrate } from '../fun/Celebration';
import { Bouncy, CountUp, FadeIn, FillBar, Float } from '../fun/Motion';
import HomeWheel from '../HomeWheel';
import { Card, SectionTitle, StoreTile } from './Bits';

/** A see-through panel on the brand-coloured header; works on every palette. */
const GLASS = 'rgba(255, 255, 255, 0.16)';

const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100];

/**
 * A family child's home screen: their level, XP to spend, today's streak, the
 * quests waiting for them, what they are saving for, a peek at the store and
 * their badges -- every one of them a reason to come back tomorrow.
 *
 * Opening it counts today towards the streak (the server records it). Levels and
 * badges earned since the last visit are celebrated once: what was already seen
 * is remembered on the device.
 */
export default function KidHome() {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const [home, setHome] = useState<KidHomeData | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [claiming, setClaiming] = useState<string | null>(null);

  const load = useCallback(() => getKidHome()
    .then((h) => { setError(''); setHome(h); })
    .catch(() => setError('Could not load your home screen. Pull down to try again.')), []);

  useEffect(() => { void load(); }, [load]);

  // Celebrate what is new since this device last looked: a level, a badge, a streak milestone.
  useEffect(() => {
    if (!home) return;
    const id = home.child.id;
    void (async () => {
      try {
        const [lvl, seen, seenVol] = await Promise.all([
          AsyncStorage.getItem(`acadia-level:${id}`),
          AsyncStorage.getItem(`acadia-badges:${id}`),
          AsyncStorage.getItem(`acadia-volunteer:${id}`),
        ]);
        // A volunteer task the parent has just answered: say so, once.
        const answered = home.volunteer?.answered ?? [];
        const seenVolIds: string[] = seenVol ? JSON.parse(seenVol) : [];
        const newAnswer = seenVol ? answered.find((a) => !seenVolIds.includes(a.id)) : undefined;
        await AsyncStorage.setItem(`acadia-volunteer:${id}`, JSON.stringify(answered.map((a) => a.id)));
        if (newAnswer) {
          celebrate(newAnswer.rewarded
            ? { kind: 'success', emoji: newAnswer.emoji, title: `+${newAnswer.xp} XP for helping!`, subtitle: newAnswer.comment ? `“${newAnswer.comment}”` : newAnswer.title }
            : { kind: 'success', emoji: '💛', title: 'Thanks for helping!', subtitle: newAnswer.comment ? `“${newAnswer.comment}”` : `${newAnswer.title} -- no XP this time.` });
          return;
        }
        const level = home.level.level;
        const keys = home.badges.keys;
        const seenKeys: string[] = seen ? JSON.parse(seen) : [];
        const fresh = seen ? keys.filter((k) => !seenKeys.includes(k)) : [];
        await AsyncStorage.multiSet([[`acadia-level:${id}`, String(level)], [`acadia-badges:${id}`, JSON.stringify(keys)]]);

        if (lvl && level > Number(lvl)) {
          celebrate({ kind: 'levelup', emoji: '🎉', title: `Level ${level}!`, subtitle: 'You levelled up. New avatars and colours may be unlocked in your profile.' });
        } else if (fresh.length) {
          const b = home.badges.recent.find((x) => x.key === fresh[fresh.length - 1]);
          if (b) celebrate({ kind: 'badge', emoji: b.emoji, title: `Badge unlocked: ${b.title}`, subtitle: b.how });
        } else if (home.streak.newToday && STREAK_MILESTONES.includes(home.streak.current)) {
          celebrate({ kind: 'success', emoji: '🔥', title: `${home.streak.current}-day streak!`, subtitle: 'Keep opening ACADIA every day.' });
        } else if (home.streak.newToday && home.streak.current > 1) {
          coin();
        }
      } catch {
        // Nothing to celebrate is better than a broken home screen.
      }
    })();
  }, [home]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const onClaim = async (id: string, title: string) => {
    setClaiming(id);
    try {
      await claimQuest(id);
      coin();
      notify('Sent to your parent!', `They'll check "${title}" and give you the XP.`, 'success');
      await load();
    } catch {
      oops();
      notify('Could not claim', 'Please try again.');
    } finally {
      setClaiming(null);
    }
  };

  if (!home) {
    return (
      <View style={[s.page, { alignItems: 'center', justifyContent: 'center' }]}>
        {error ? <Text style={s.muted}>{error}</Text> : <ActivityIndicator color={T.brand} />}
      </View>
    );
  }

  const { child, level, streak } = home;
  const tomorrow = streak.activeToday ? streak.current + 1 : Math.max(1, streak.current);

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.brand} />}>

      {/* Hero: avatar, name, level and XP to spend. */}
      <View style={[s.hero, { backgroundColor: T.brand }]}>
        <View style={s.heroTop}>
          <Bouncy onPress={() => router.push('/profile' as never)} accessibilityLabel="Your profile" style={s.avatarWrap}>
            <Float amount={3}><Text style={s.avatar}>{child.avatar}</Text></Float>
          </Bouncy>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.hello, { color: T.onBrandMuted }]}>Hi there,</Text>
            <Text style={[s.name, { color: T.onBrand }]} numberOfLines={1}>{child.firstName}!</Text>
          </View>
          <Bouncy onPress={() => router.push('/settings' as never)} accessibilityLabel="Settings" style={[s.gear, { backgroundColor: GLASS }]}>
            <Text style={{ fontSize: 18 }}>⚙️</Text>
          </Bouncy>
        </View>

        <View style={s.heroStats}>
          <View style={{ flex: 1 }}>
            <Text style={[s.heroLabel, { color: T.onBrandMuted }]}>LEVEL {level.level}</Text>
            <FillBar percent={level.progress} color={T.quest} track={T.onBrandFaint} height={12} style={{ marginTop: 6 }} />
            <Text style={[s.heroSmall, { color: T.onBrandMuted }]}>{level.toNext} XP to level {level.level + 1}</Text>
          </View>
          <View style={[s.coins, { backgroundColor: GLASS }]}>
            <Text style={[s.heroLabel, { color: T.onBrandMuted }]}>TO SPEND</Text>
            <CountUp value={home.balance} prefix="🪙 " style={[s.coinValue, { color: T.onBrand }]} />
          </View>
        </View>
      </View>

      <View style={s.body}>
        {/* Streak */}
        <FadeIn delay={60}>
          <Card tone={streak.current > 0 ? 'quest' : 'plain'} testID="kid-streak">
            <View style={s.row}>
              <Float amount={streak.current > 0 ? 4 : 0}><Text style={s.flame}>{streak.current > 0 ? '🔥' : '🌙'}</Text></Float>
              <View style={{ flex: 1 }}>
                <Text style={[s.cardTitle, { color: T.text }]}>
                  {streak.current > 0 ? `${streak.current}-day streak` : 'Start a streak today'}
                </Text>
                <Text style={s.muted}>
                  {streak.current > 0 ? `Come back tomorrow for day ${tomorrow}. Best: ${streak.best} days.` : 'Open ACADIA every day to keep it going.'}
                </Text>
              </View>
            </View>
            <View style={s.dots}>
              {streak.lastSeven.map((on, i) => (
                <View key={i} style={[s.dot, { backgroundColor: on ? T.quest : T.track }]}>
                  {on ? <Text style={{ fontSize: 12 }}>🔥</Text> : null}
                </View>
              ))}
            </View>
          </Card>
        </FadeIn>

        {/* Quests */}
        <FadeIn delay={120}>
          <SectionTitle title="Your quests" action="All quests" onAction={() => router.push('/quests' as never)} />
          {home.openQuests.length === 0 && home.waitingQuests.length === 0 ? (
            <Card><Text style={s.muted}>No quests right now. Ask your parent for one -- every quest earns XP!</Text></Card>
          ) : null}
          <View style={{ gap: 10 }}>
            {home.openQuests.map((q, i) => (
              <FadeIn key={q.id} delay={160 + i * 60}>
                <Card style={s.questCard}>
                  <Text style={s.questEmoji}>⭐</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.questTitle, { color: T.text }]}>{q.title}</Text>
                    <Text style={[s.xp, { color: T.successInk }]}>+{q.xp} XP</Text>
                  </View>
                  <Bouncy onPress={() => onClaim(q.id, q.title)} disabled={claiming !== null} style={[s.claim, { backgroundColor: T.brand }]}
                    accessibilityLabel={`I did it: ${q.title}`}>
                    {claiming === q.id ? <ActivityIndicator color={T.onBrand} /> : <Text style={[s.claimText, { color: T.onBrand }]}>I did it!</Text>}
                  </Bouncy>
                </Card>
              </FadeIn>
            ))}
            {home.waitingQuests.map((q) => (
              <Card key={q.id} style={s.questCard}>
                <Text style={s.questEmoji}>⏳</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.questTitle, { color: T.text }]}>{q.title}</Text>
                  <Text style={s.muted}>Waiting for your parent to check · +{q.xp} XP</Text>
                </View>
              </Card>
            ))}
          </View>
        </FadeIn>

        {/* Volunteer */}
        <FadeIn delay={170}>
          <Bouncy onPress={() => router.push('/volunteer' as never)} accessibilityLabel="Tell your parent something helpful you did">
            <Card tone="success" style={s.row}>
              <Float amount={3}><Text style={s.flame}>🙋</Text></Float>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.cardTitle, { color: T.text }]}>Did something helpful?</Text>
                <Text style={s.muted}>
                  {home.volunteer?.waiting ? `${home.volunteer.waiting} waiting for your parent. ` : ''}Tell your parent and earn XP.
                </Text>
              </View>
              <Text style={[s.chev, { color: T.text3 }]}>›</Text>
            </Card>
          </Bouncy>
        </FadeIn>

        {/* Goal */}
        <FadeIn delay={200}>
          {home.goal ? (
            <Bouncy onPress={() => router.push('/store' as never)} accessibilityLabel={`Saving for ${home.goal.title}`}>
              <Card tone={home.goal.affordable ? 'success' : 'brand'}>
                <SectionTitle title="Saving for" />
                <View style={s.row}>
                  <Float><Text style={s.goalEmoji}>{home.goal.emoji}</Text></Float>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.cardTitle, { color: T.text }]}>{home.goal.title}</Text>
                    <FillBar percent={home.goal.progress ?? 0} color={home.goal.affordable ? T.success : T.brand} track={T.track} height={12} style={{ marginTop: 8 }} />
                    <Text style={[s.muted, { marginTop: 6 }]}>
                      {home.goal.affordable ? 'You have enough! Tap to buy it.' : `${home.goal.needed} more XP -- ${home.goal.progress}% there`}
                    </Text>
                  </View>
                </View>
              </Card>
            </Bouncy>
          ) : home.store.length > 0 ? (
            <Bouncy onPress={() => router.push('/store' as never)}>
              <Card tone="brand">
                <Text style={[s.cardTitle, { color: T.text }]}>🎯 Pick something to save for</Text>
                <Text style={s.muted}>Choose a goal in the store and watch your progress grow.</Text>
              </Card>
            </Bouncy>
          ) : null}
        </FadeIn>

        {/* Store peek */}
        <FadeIn delay={260}>
          <SectionTitle title="Store" action={home.store.length ? 'Open store' : undefined} onAction={() => router.push('/store' as never)} />
          {home.store.length === 0 ? (
            <Bouncy onPress={() => router.push('/store' as never)}>
              <Card>
                <Text style={[s.cardTitle, { color: T.text }]}>💭 Make a wish</Text>
                <Text style={s.muted}>
                  {home.wishCount > 0 ? `${home.wishCount} wish${home.wishCount > 1 ? 'es' : ''} waiting for your parent to price.` : 'Tell your parent what you’d like to earn. They set the price in XP.'}
                </Text>
              </Card>
            </Bouncy>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 4 }}>
              {home.store.map((item) => (
                <StoreTile key={item.id} item={item} isGoal={home.goal?.id === item.id} onPress={() => router.push('/store' as never)} />
              ))}
            </ScrollView>
          )}
          {home.claimed.length > 0 ? (
            <Text style={[s.muted, { marginTop: 8 }]}>🎁 {home.claimed.length} reward{home.claimed.length > 1 ? 's' : ''} on the way from your parent.</Text>
          ) : null}
        </FadeIn>

        {/* Badges */}
        <FadeIn delay={320}>
          <Bouncy onPress={() => router.push('/profile' as never)} accessibilityLabel="Your badges">
            <Card>
              <SectionTitle title={`Badges · ${home.badges.unlocked}/${home.badges.total}`} />
              <View style={s.row}>
                {home.badges.recent.length ? home.badges.recent.map((b) => (
                  <Text key={b.key} style={s.badgeEmoji} accessibilityLabel={b.title}>{b.emoji}</Text>
                )) : <Text style={s.muted}>Your first badge is one quest away.</Text>}
              </View>
              {home.badges.next ? (
                <View style={{ marginTop: 10 }}>
                  <Text style={[s.small, { color: T.text2 }]}>Next: {home.badges.next.emoji} {home.badges.next.title} -- {home.badges.next.how}</Text>
                  <FillBar percent={(home.badges.next.progress / home.badges.next.target) * 100} color={T.quest} track={T.track} height={8} style={{ marginTop: 6 }} />
                </View>
              ) : null}
            </Card>
          </Bouncy>
        </FadeIn>

        <HomeWheel onHubPress={() => router.push('/profile' as never)} />
      </View>
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg },
  content: { paddingBottom: 40 },
  hero: { paddingTop: 52, paddingHorizontal: 20, paddingBottom: 22, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarWrap: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  avatar: { fontSize: 40 },
  hello: { fontSize: 14, fontWeight: '600' },
  name: { fontSize: 26, fontWeight: '800' },
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  heroStats: { flexDirection: 'row', gap: 14, alignItems: 'flex-end', marginTop: 18 },
  heroLabel: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1 },
  heroSmall: { fontSize: 12, marginTop: 6, fontWeight: '600' },
  coins: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center' },
  coinValue: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flame: { fontSize: 34 },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  muted: { fontSize: 13.5, lineHeight: 19, color: T.text3 },
  small: { fontSize: 13, fontWeight: '600' },
  dots: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  questCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  questEmoji: { fontSize: 26 },
  questTitle: { fontSize: 15.5, fontWeight: '700' },
  xp: { fontSize: 13, fontWeight: '800', marginTop: 2 },
  claim: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, minWidth: 86, alignItems: 'center' },
  claimText: { fontSize: 14, fontWeight: '800' },
  goalEmoji: { fontSize: 44 },
  badgeEmoji: { fontSize: 30 },
  chev: { fontSize: 28, fontWeight: '300' },
});
