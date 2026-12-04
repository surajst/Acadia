import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';

import {
  getKidHome, getKidProfile, getKidStore, getMyVolunteerTasks, type KidHome as KidHomeData, type StoreItem,
} from '../../services/api';
import { KID_HOME, KID_PROFILE, KID_STORE, KID_VOLUNTEER, prefetch, useCached } from '../../utils/cache';
import { coin } from '../../utils/feedback';
import { celebrate } from '../fun/Celebration';
import HubTile, { TileGrid } from '../fun/HubTile';
import { Bouncy, FadeIn, FillBar, Float } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import {
  CoinPrice, KidCard, KidScreen, SkyButton, kidText,
} from '../kid/KidChrome';
import { K, KF, cardShadow } from '../kid/kidTheme';
import Sky from '../kid/Sky';

const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100];

/**
 * A family child's home screen, drawn like a game: a sky in their own colours
 * with their avatar, level and coins; this week's streak; the quests waiting
 * for them; what they are saving for; a peek at the store and their badges.
 *
 * Opening it counts today towards the streak (the server records it). Levels and
 * badges earned since the last visit are celebrated once: what was already seen
 * is remembered on the device.
 */
export default function KidHome({ top }: {
  /** Shown under the greeting: the School / Home switch on a school account. */
  top?: ReactNode;
} = {}) {
  const { accountType } = useAuth();
  const family = accountType === 'FAMILY';
  const badgesRoute = family ? '/profile' : '/kid-badges';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: home, refresh, error: loadFailed } = useCached<KidHomeData>(KID_HOME, getKidHome);
  const error = loadFailed ? 'Could not load your home screen. Pull down to try again.' : '';
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => refresh().catch(() => {}), [refresh]);

  // Warm the other tabs while the child looks at this one, so opening them is instant.
  useEffect(() => {
    if (!home) return;
    prefetch(KID_STORE, getKidStore);
    prefetch(KID_PROFILE, getKidProfile);
    prefetch(KID_VOLUNTEER, getMyVolunteerTasks);
  }, [home]);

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

  if (!home) return <KidScreen loading error={error || undefined} onRefresh={load}>{null}</KidScreen>;

  const { child, level, streak } = home;
  const openStore = () => router.replace('/store' as never);
  const daily = (home.dailyQuests ?? []).filter((d) => d.status === 'ACTIVE');
  const toTick = daily.filter((d) => d.canTick).length;
  const affordable = home.store.filter((i) => i.affordable).length;

  return (
    <KidScreen onRefresh={onRefresh} refreshing={refreshing}>
      {/* ── Sky: avatar, hello, level, coins ─────────────────────────────── */}
      <Sky style={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: 40 }}>
        <View style={s.row}>
          <Bouncy onPress={() => router.replace(badgesRoute as never)} accessibilityLabel="Your profile and avatar" style={s.avatarRing}>
            <Float amount={2}><Emoji3D emoji={child.avatar} size={50} /></Float>
          </Bouncy>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.hiSmall}>Hi there,</Text>
            <Text style={s.hiName} numberOfLines={1}>{child.firstName}! 👋</Text>
          </View>
          {family ? <SkyButton icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} label="Switch to my parent" onPress={() => router.push('/switch-parent' as never)} /> : null}
          <SkyButton icon={{ ios: 'gearshape.fill', android: 'settings', web: 'settings' }} label="Settings" onPress={() => router.push('/settings' as never)} />
        </View>

        {top ? <View style={{ marginTop: 18 }}>{top}</View> : null}

        <View style={[s.row, { marginTop: 22, alignItems: 'stretch' }]}>
          <View style={{ flex: 1, minWidth: 0, justifyContent: 'center' }}>
            <View style={s.levelPill}>
              <Emoji3D emoji="⭐" size={18} />
              <Text style={s.levelText}>Level {level.level}</Text>
            </View>
            <FillBar percent={level.progress} color={K.xpBar} track={K.glassLine} height={12} style={{ marginTop: 10 }} />
            <Text style={s.toNext}>{level.toNext} XP to Level {level.level + 1}</Text>
          </View>
          <Bouncy onPress={openStore} accessibilityLabel={`My coins: ${home.balance}. Open the store`} style={s.coinCard}>
            <Text style={s.coinLabel}>My Coins</Text>
            <View style={[s.row, { gap: 6 }]}>
              <Float amount={3}><Emoji3D emoji="🪙" size={34} /></Float>
              <Text style={s.coinValue}>{home.balance}</Text>
            </View>
          </Bouncy>
        </View>
      </Sky>

      <View style={s.body}>
        {/* ── Streak ─────────────────────────────────────────────────────── */}
        <FadeIn delay={40} style={{ marginTop: -26 }}>
          <StreakCard current={streak.current} best={streak.best} />
        </FadeIn>

        {/* ── Tiles: each opens its own screen ─────────────────────────── */}
        <FadeIn delay={80}>
          <TileGrid>
            {daily.length ? (
              <HubTile wide tone={toTick ? 'orange' : 'green'} emoji="🔥" title="Every day" testID="tile-every-day"
                value={toTick ? `${toTick} to tick today` : 'All ticked today ✓'}
                caption={daily.map((d) => (d.targetDays ? `${d.title} · day ${d.done} of ${d.targetDays}` : `${d.title} · ${d.done} days`)).join('\n')}
                badge={toTick} onPress={() => router.push('/kid-daily' as never)} />
            ) : null}
            <HubTile tone="purple" emoji="🎯" title="Quests" testID="tile-quests"
              value={home.openQuests.length ? `${home.openQuests.length} to do` : 'All done!'}
              caption={home.waitingQuests.length ? `${home.waitingQuests.length} waiting for your parent` : home.openQuests[0]?.title ?? 'Ask your parent for one'}
              badge={home.openQuests.length} onPress={() => router.replace('/quests' as never)} />
            {home.goal ? (
              <HubTile tone="green" emoji={home.goal.emoji} title="Saving for" testID="tile-goal"
                value={home.goal.affordable ? 'Ready!' : `${home.goal.progress ?? 0}%`}
                caption={home.goal.affordable ? `You can buy ${home.goal.title}` : `${home.goal.title} · ${home.goal.needed} to go`}
                progress={home.goal.progress ?? 0} onPress={openStore} />
            ) : (
              <HubTile tone="green" emoji="🐷" title="Saving for" testID="tile-goal"
                value="Pick a goal" caption="Choose something in the store" onPress={openStore} />
            )}
            <HubTile tone="sky" emoji="🛍️" title="Store" testID="tile-store"
              value={affordable ? `${affordable} to buy` : `${home.store.length} rewards`}
              caption={home.claimed.length ? `🎁 ${home.claimed.length} on the way` : home.wishCount ? `💭 ${home.wishCount} wish${home.wishCount > 1 ? 'es' : ''} waiting` : 'Spend your coins'}
              onPress={openStore} />
            <HubTile tone="pink" emoji="🙋" title="Helped out" testID="tile-helped"
              value="Tell your parent" caption={home.volunteer?.waiting ? `${home.volunteer.waiting} waiting for your parent` : 'Did something helpful? Earn XP'}
              onPress={() => router.replace('/volunteer' as never)} />
            <HubTile wide tone="gold" emoji="🏆" title="Badges" testID="tile-badges"
              value={`${home.badges.unlocked} of ${home.badges.total}`}
              caption={home.badges.next ? `Next: ${home.badges.next.emoji} ${home.badges.next.title} -- ${home.badges.next.how}` : 'You have them all!'}
              progress={home.badges.next ? (home.badges.next.progress / home.badges.next.target) * 100 : 100}
              onPress={() => router.replace(badgesRoute as never)} />
          </TileGrid>
        </FadeIn>
      </View>
    </KidScreen>
  );
}

/**
 * This week's streak, Day 1 to Day 7, with a present on day seven. A streak
 * longer than a week carries on into the next one, so the row always shows
 * where in the current week the child is.
 */
function StreakCard({ current, best }: { current: number; best: number }) {
  const dayInWeek = current > 0 ? ((current - 1) % 7) + 1 : 0;
  return (
    <KidCard tone="cream" testID="kid-streak" style={[cardShadow, { paddingBottom: 14 }]}>
      <View style={s.row}>
        <Float amount={current > 0 ? 4 : 0}><Emoji3D emoji={current > 0 ? '🔥' : '☁️'} size={46} /></Float>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={kidText.big}>{current > 0 ? `${current}-day Streak` : 'Start a streak'}</Text>
          <Text style={kidText.muted}>
            {current > 0 ? `Come back tomorrow for Day ${current + 1}!` : 'Open ACADIA every day to keep it going.'}
          </Text>
        </View>
        <View style={s.bestPill}>
          <Emoji3D emoji="👑" size={16} />
          <Text style={s.bestText}>Best: {best} day{best === 1 ? '' : 's'}</Text>
        </View>
      </View>
      <View style={s.days}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => {
          const done = d <= dayInWeek;
          return (
            <View key={d} style={s.dayCol} accessibilityLabel={`Day ${d}${done ? ', done' : ''}`}>
              <View style={[s.dayDot, done ? s.dayDone : null, d === dayInWeek + 1 ? s.dayNext : null]}>
                {done ? <Text style={s.check}>✓</Text>
                  : d === 7 ? <Emoji3D emoji="🎁" size={24} />
                  : <Text style={s.dayNum}>{d}</Text>}
              </View>
              <Text style={[s.dayLabel, done ? { color: K.orangeInk } : null]}>Day {d}</Text>
            </View>
          );
        })}
      </View>
    </KidCard>
  );
}

/** A store card: a 3D picture, the name and the price. Their goal glows. */
export function KidStoreCard({ item, onPress, isGoal, width = 128 }: {
  item: StoreItem; onPress?: () => void; isGoal?: boolean; width?: number;
}) {
  return (
    <Bouncy onPress={onPress} style={[s.storeCard, cardShadow, { width }, isGoal ? s.storeGoal : null]}
      accessibilityLabel={`${item.title}, ${item.xpCost} XP${item.affordable ? ', you can buy this' : `, ${item.needed} XP to go`}`}>
      {isGoal ? <Text style={s.goalPin}>GOAL</Text> : null}
      <Emoji3D emoji={item.emoji} size={58} />
      <Text style={s.storeName} numberOfLines={2}>{item.title}</Text>
      <CoinPrice value={item.xpCost} />
      <Text style={[s.storeNeed, item.affordable ? { color: K.greenInk } : null]}>
        {item.affordable ? 'Ready!' : `${item.needed} to go`}
      </Text>
    </Bouncy>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { paddingHorizontal: 16, gap: 22 },

  avatarRing: {
    width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    backgroundColor: K.glass, borderWidth: 3, borderColor: K.white,
  },
  hiSmall: { fontFamily: KF.bold, fontSize: 14, color: K.whiteSoft },
  hiName: { fontFamily: KF.black, fontSize: 25, color: K.white },

  levelPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: K.pillDark, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12,
  },
  levelText: { fontFamily: KF.black, fontSize: 15, color: K.white },
  toNext: { fontFamily: KF.bold, fontSize: 13, color: K.whiteSoft, marginTop: 6 },

  coinCard: {
    backgroundColor: K.glass, borderColor: K.glassLine, borderWidth: 1, borderRadius: 22,
    paddingVertical: 10, paddingHorizontal: 14, justifyContent: 'center', minWidth: 120,
  },
  coinLabel: { fontFamily: KF.heavy, fontSize: 13, color: K.whiteSoft, marginBottom: 2 },
  coinValue: { fontFamily: KF.black, fontSize: 30, color: K.white },

  bestPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: K.white,
    borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10, borderWidth: 1, borderColor: K.creamLine,
  },
  bestText: { fontFamily: KF.heavy, fontSize: 12, color: K.orangeInk },
  days: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  dayCol: { alignItems: 'center', gap: 4, flex: 1 },
  dayDot: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    backgroundColor: K.white, borderWidth: 2, borderColor: K.creamLine,
  },
  dayDone: { backgroundColor: K.orange, borderColor: K.orange },
  dayNext: { borderColor: K.orange, borderStyle: 'dashed' },
  check: { fontFamily: KF.black, fontSize: 18, color: K.white },
  dayNum: { fontFamily: KF.heavy, fontSize: 14, color: K.text3 },
  dayLabel: { fontFamily: KF.bold, fontSize: 11, color: K.text3 },

  questCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  iconTile: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chev: { fontFamily: KF.black, fontSize: 28 },

  storeRow: { gap: 12, paddingRight: 8, paddingBottom: 12, paddingTop: 2, paddingLeft: 2 },
  storeCard: {
    backgroundColor: K.white, borderRadius: 22, padding: 12, alignItems: 'center', gap: 4,
    borderWidth: 2, borderColor: K.white,
  },
  storeGoal: { backgroundColor: K.cream, borderColor: K.orange },
  goalPin: {
    position: 'absolute', top: 8, right: 8, fontFamily: KF.black, fontSize: 10, color: K.white,
    backgroundColor: K.orangeInk, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', zIndex: 1,
  },
  storeName: { fontFamily: KF.heavy, fontSize: 14, color: K.ink, textAlign: 'center', minHeight: 38 },
  storeNeed: { fontFamily: KF.bold, fontSize: 12, color: K.text3 },

  badge: { alignItems: 'center', width: 72, gap: 4 },
  badgeName: { fontFamily: KF.bold, fontSize: 11.5, color: K.text2, textAlign: 'center' },
});
