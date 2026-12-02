import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  claimQuest, getKidHome, getKidProfile, getKidStore, getMyVolunteerTasks, type KidHome as KidHomeData, type StoreItem,
} from '../../services/api';
import { KID_HOME, KID_PROFILE, KID_STORE, KID_VOLUNTEER, prefetch, useCached } from '../../utils/cache';
import { coin, oops } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { celebrate } from '../fun/Celebration';
import { Bouncy, FadeIn, FillBar, Float } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import {
  CoinPrice, KidButton, KidCard, KidScreen, KidSection, SkyButton, XpTag, kidText, useKidPalette,
} from '../kid/KidChrome';
import { K, KF, cardShadow, questPicture } from '../kid/kidTheme';
import KidDailyQuests from '../kid/KidDailyQuests';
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
export default function KidHome() {
  const router = useRouter();
  const p = useKidPalette();
  const insets = useSafeAreaInsets();
  const { data: home, refresh, error: loadFailed } = useCached<KidHomeData>(KID_HOME, getKidHome);
  const error = loadFailed ? 'Could not load your home screen. Pull down to try again.' : '';
  const [refreshing, setRefreshing] = useState(false);
  const [claiming, setClaiming] = useState<string | null>(null);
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

  if (!home) return <KidScreen loading error={error || undefined} onRefresh={load}>{null}</KidScreen>;

  const { child, level, streak } = home;
  const openStore = () => router.replace('/store' as never);
  const quests = [...home.openQuests.map((q) => ({ ...q, waiting: false })), ...home.waitingQuests.map((q) => ({ ...q, waiting: true }))];

  return (
    <KidScreen onRefresh={onRefresh} refreshing={refreshing}>
      {/* ── Sky: avatar, hello, level, coins ─────────────────────────────── */}
      <Sky style={{ paddingTop: insets.top + 16, paddingHorizontal: 18, paddingBottom: 40 }}>
        <View style={s.row}>
          <Bouncy onPress={() => router.replace('/profile' as never)} accessibilityLabel="Your profile and avatar" style={s.avatarRing}>
            <Float amount={2}><Emoji3D emoji={child.avatar} size={50} /></Float>
          </Bouncy>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.hiSmall}>Hi there,</Text>
            <Text style={s.hiName} numberOfLines={1}>{child.firstName}! 👋</Text>
          </View>
          <SkyButton icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} label="Switch to my parent" onPress={() => router.push('/switch-parent' as never)} />
          <SkyButton icon={{ ios: 'gearshape.fill', android: 'settings', web: 'settings' }} label="Settings" onPress={() => router.push('/settings' as never)} />
        </View>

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

        {/* ── Every day ──────────────────────────────────────────────────── */}
        <KidDailyQuests quests={home.dailyQuests ?? []} onChanged={load} />

        {/* ── Quests ─────────────────────────────────────────────────────── */}
        <FadeIn delay={100}>
          <KidSection emoji="🎯" title="Your Quests" action="All Quests" onAction={() => router.replace('/quests' as never)} />
          {quests.length === 0 ? (
            <KidCard style={s.row}>
              <Emoji3D emoji="💭" size={44} />
              <Text style={[kidText.body, { flex: 1 }]}>No quests right now. Ask your parent for one -- every quest earns XP!</Text>
            </KidCard>
          ) : (
            <View style={{ gap: 10 }}>
              {quests.slice(0, 4).map((q, i) => (
                <FadeIn key={q.id} delay={140 + i * 60}>
                  <KidCard style={s.questCard}>
                    <View style={[s.iconTile, { backgroundColor: q.waiting ? K.cream : p.accentSoft }]}>
                      <Emoji3D emoji={q.waiting ? '⏳' : questPicture(q.title)} size={40} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={kidText.title} numberOfLines={2}>{q.title}</Text>
                      {q.waiting
                        ? <Text style={kidText.muted}>Waiting for your parent to check · {q.xp} XP</Text>
                        : <XpTag xp={q.xp} />}
                    </View>
                    {q.waiting ? null : (
                      <KidButton label="I did it!" small busy={claiming === q.id} disabled={claiming !== null}
                        onPress={() => onClaim(q.id, q.title)} accessibilityLabel={`I did it: ${q.title}`} />
                    )}
                  </KidCard>
                </FadeIn>
              ))}
              {quests.length > 4 ? (
                <Text style={[kidText.muted, { textAlign: 'center' }]}>+{quests.length - 4} more in All Quests</Text>
              ) : null}
            </View>
          )}
        </FadeIn>

        {/* ── Goal ───────────────────────────────────────────────────────── */}
        <FadeIn delay={180}>
          {home.goal ? (
            <Bouncy onPress={openStore} accessibilityLabel={`Saving for ${home.goal.title}`}>
              <KidCard tone={home.goal.affordable ? 'mint' : 'sky'} style={s.row}>
                <Float><Emoji3D emoji={home.goal.emoji} size={58} /></Float>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[kidText.muted, { color: home.goal.affordable ? K.greenInk : K.skyInk }]}>SAVING FOR</Text>
                  <Text style={kidText.title} numberOfLines={1}>{home.goal.title}</Text>
                  <FillBar percent={home.goal.progress ?? 0} color={home.goal.affordable ? K.green : p.accent} track={K.white} height={12} style={{ marginTop: 8 }} />
                  <Text style={[kidText.muted, { marginTop: 6 }]}>
                    {home.goal.affordable ? 'You have enough! Tap to buy it.' : `${home.goal.needed} more coins -- ${home.goal.progress}% there`}
                  </Text>
                </View>
              </KidCard>
            </Bouncy>
          ) : (
            <Bouncy onPress={openStore} accessibilityLabel="Pick something to save for">
              <KidCard tone="sky" style={s.row}>
                <Float><Emoji3D emoji="🐷" size={58} /></Float>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={kidText.title}>Pick something to save for!</Text>
                  <Text style={kidText.muted}>Choose a goal in the store and watch it fill up.</Text>
                </View>
                <Text style={[s.chev, { color: K.skyInk }]}>›</Text>
              </KidCard>
            </Bouncy>
          )}
        </FadeIn>

        {/* ── Helped out ─────────────────────────────────────────────────── */}
        <FadeIn delay={220}>
          <Bouncy onPress={() => router.replace('/volunteer' as never)} accessibilityLabel="Tell your parent something helpful you did">
            <KidCard tone="mint" style={s.row}>
              <Float amount={3}><Emoji3D emoji="🙋" size={52} /></Float>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={kidText.title}>Did something helpful?</Text>
                <Text style={kidText.muted}>
                  {home.volunteer?.waiting ? `${home.volunteer.waiting} waiting for your parent. ` : ''}Tell your parent and earn XP.
                </Text>
              </View>
              <Text style={[s.chev, { color: K.greenInk }]}>›</Text>
            </KidCard>
          </Bouncy>
        </FadeIn>

        {/* ── Store ──────────────────────────────────────────────────────── */}
        <FadeIn delay={260}>
          <KidSection emoji="🏪" title="Store" action="Open Store" onAction={openStore} />
          {home.store.length === 0 ? (
            <Bouncy onPress={openStore} accessibilityLabel="Make a wish">
              <KidCard style={s.row}>
                <Emoji3D emoji="💭" size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={kidText.title}>Make a wish</Text>
                  <Text style={kidText.muted}>
                    {home.wishCount > 0 ? `${home.wishCount} wish${home.wishCount > 1 ? 'es' : ''} waiting for your parent to price.` : 'Tell your parent what you’d like. They set the price.'}
                  </Text>
                </View>
              </KidCard>
            </Bouncy>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.storeRow}>
              {home.store.map((item) => (
                <KidStoreCard key={item.id} item={item} isGoal={home.goal?.id === item.id} onPress={openStore} />
              ))}
            </ScrollView>
          )}
          {home.claimed.length > 0 ? (
            <Text style={[kidText.muted, { marginTop: 8 }]}>🎁 {home.claimed.length} reward{home.claimed.length > 1 ? 's' : ''} on the way from your parent.</Text>
          ) : null}
        </FadeIn>

        {/* ── Badges ─────────────────────────────────────────────────────── */}
        <FadeIn delay={300}>
          <KidSection emoji="🏆" title={`Badges · ${home.badges.unlocked}/${home.badges.total}`} action="See all" onAction={() => router.replace('/profile' as never)} />
          <KidCard>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
              {home.badges.recent.length ? home.badges.recent.map((b) => (
                <View key={b.key} style={s.badge} accessibilityLabel={b.title}>
                  <Emoji3D emoji={b.emoji} size={40} />
                  <Text style={s.badgeName} numberOfLines={1}>{b.title}</Text>
                </View>
              )) : <Text style={kidText.muted}>Your first badge is one quest away.</Text>}
            </View>
            {home.badges.next ? (
              <View style={{ marginTop: 12 }}>
                <Text style={kidText.muted}>Next: {home.badges.next.emoji} {home.badges.next.title} -- {home.badges.next.how}</Text>
                <FillBar percent={(home.badges.next.progress / home.badges.next.target) * 100} color={K.orange} track={K.track} height={8} style={{ marginTop: 6 }} />
              </View>
            ) : null}
          </KidCard>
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
