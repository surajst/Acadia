import { useCallback, useContext, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { DataContext } from '../../app/(tabs)/_layout';
import { useAuth } from '../../context/AuthContext';
import { useTheme, type Theme } from '../../context/ThemeContext';
import { getFamilyChildren, openChildProfile } from '../../services/api';
import { FAMILY_CHILDREN, useCached } from '../../utils/cache';
import { whoosh } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { BouncingDots } from '../fun/Loaders';
import { Bouncy, FadeIn, FillBar } from '../fun/Motion';
import HomeWheel from '../HomeWheel';
import { Card, SectionTitle } from './Bits';

/** A see-through panel on the brand-coloured header; works on every palette. */
const GLASS = 'rgba(255, 255, 255, 0.16)';

type ChildSummary = {
  id: string; firstName: string; lastName?: string; gradeName?: string | null; username?: string | null;
  avatar: string; level: { level: number; progress: number; toNext: number }; balance: number; streak: number;
  questsDone: number; waitingQuests: number; openQuests: number; wishes: number; toHandOver: number; activeToday: boolean;
  volunteerToReview?: number;
};

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/**
 * A family parent's home: every child at a glance -- level, streak, XP to
 * spend, and what each one is waiting on -- with the next thing to do one tap
 * away: approve a quest, price a wish, hand over a reward, or hand the phone
 * over.
 */
export default function ParentHome() {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const { firstName, startSession } = useAuth();
  const { selectChild } = useContext(DataContext);
  const { data, refresh, error: failed } = useCached<ChildSummary[]>(FAMILY_CHILDREN, getFamilyChildren as unknown as () => Promise<ChildSummary[]>);
  // Nothing cached and the request failed: show the empty state rather than a spinner forever.
  const kids = data ?? (failed ? [] : null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => refresh().catch(() => {}), [refresh]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const handOver = async (c: ChildSummary) => {
    setBusy(c.id);
    try {
      whoosh();
      await startSession(await openChildProfile(c.id));
      router.replace('/' as never);
    } catch {
      notify('Could not switch', 'Please try again.');
      setBusy(null);
    }
  };

  const goTasks = (c: ChildSummary) => { selectChild(c.id); router.push('/home-tasks' as never); };
  const goStore = (c: ChildSummary) => router.push(`/store?child=${c.id}` as never);

  const waiting = (kids ?? []).reduce((n, c) => n + c.waitingQuests + c.wishes + c.toHandOver + (c.volunteerToReview ?? 0), 0);
  const activeToday = (kids ?? []).filter((c) => c.activeToday).length;

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.brand} />}>
      <View style={[s.hero, { backgroundColor: T.brand }]}>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={[s.hello, { color: T.onBrandMuted }]}>{greeting()},</Text>
            <Text style={[s.name, { color: T.onBrand }]}>{firstName || 'there'} 👋</Text>
          </View>
          <Bouncy onPress={() => router.push('/settings' as never)} accessibilityLabel="Settings" style={[s.gear, { backgroundColor: GLASS }]}>
            <Text style={{ fontSize: 18 }}>⚙️</Text>
          </Bouncy>
        </View>
        {kids && kids.length > 0 ? (
          <View style={s.heroTiles}>
            <View style={[s.heroTile, { backgroundColor: GLASS }]}>
              <Text style={[s.heroNum, { color: T.onBrand }]}>{waiting}</Text>
              <Text style={[s.heroLbl, { color: T.onBrandMuted }]}>waiting for you</Text>
            </View>
            <View style={[s.heroTile, { backgroundColor: GLASS }]}>
              <Text style={[s.heroNum, { color: T.onBrand }]}>{activeToday}/{kids.length}</Text>
              <Text style={[s.heroLbl, { color: T.onBrandMuted }]}>active today</Text>
            </View>
            <View style={[s.heroTile, { backgroundColor: GLASS }]}>
              <Text style={[s.heroNum, { color: T.onBrand }]}>{kids.reduce((n, c) => n + c.questsDone, 0)}</Text>
              <Text style={[s.heroLbl, { color: T.onBrandMuted }]}>quests done</Text>
            </View>
          </View>
        ) : null}
      </View>

      <View style={s.body}>
        {kids === null ? <BouncingDots color={T.brand} style={{ alignSelf: 'center', marginTop: 24 }} /> : null}

        {kids && kids.length === 0 ? (
          <FadeIn>
            <Bouncy onPress={() => router.push('/family' as never)}>
              <Card tone="quest">
                <Text style={s.big}>👧🧒</Text>
                <Text style={[s.cardTitle, { color: T.text }]}>Add your first child</Text>
                <Text style={s.muted}>Give them a username and PIN. Then set quests, fill the store, and watch them level up.</Text>
              </Card>
            </Bouncy>
          </FadeIn>
        ) : null}

        {kids && kids.length > 0 ? <SectionTitle title="Your children" action="Manage" onAction={() => router.push('/family' as never)} /> : null}
        {(kids ?? []).map((c, i) => (
          <FadeIn key={c.id} delay={i * 80}>
            <Card testID={`child-card-${c.firstName}`}>
              <Bouncy onPress={() => router.push(`/child-progress?id=${c.id}` as never)} accessibilityLabel={`${c.firstName}'s progress`} sound={false}>
                <View style={s.row}>
                  <View style={[s.avatar, { backgroundColor: T.brand50 }]}><Text style={{ fontSize: 30 }}>{c.avatar}</Text></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.cardTitle, { color: T.text }]}>{c.firstName}</Text>
                    <Text style={s.muted}>Level {c.level.level} · 🔥 {c.streak} · 🪙 {c.balance}</Text>
                  </View>
                  <Text style={[s.chev, { color: T.text3 }]}>›</Text>
                </View>
                <FillBar percent={c.level.progress} color={T.quest} track={T.track} height={8} style={{ marginTop: 10 }} />
              </Bouncy>

              {(c.waitingQuests || c.wishes || c.toHandOver || c.volunteerToReview) ? (
                <View style={s.chips}>
                  {c.waitingQuests ? (
                    <Bouncy onPress={() => goTasks(c)} style={[s.chip, { backgroundColor: T.quest50, borderColor: T.quest200 }]}>
                      <Text style={[s.chipText, { color: T.questInk }]}>✅ {c.waitingQuests} to approve</Text>
                    </Bouncy>
                  ) : null}
                  {c.volunteerToReview ? (
                    <Bouncy onPress={() => router.push(`/volunteer?child=${c.id}` as never)} style={[s.chip, { backgroundColor: T.success50, borderColor: T.success200 }]}>
                      <Text style={[s.chipText, { color: T.successInk }]}>🙋 {c.volunteerToReview} helped out</Text>
                    </Bouncy>
                  ) : null}
                  {c.wishes ? (
                    <Bouncy onPress={() => goStore(c)} style={[s.chip, { backgroundColor: T.brand50, borderColor: T.brand100 }]}>
                      <Text style={[s.chipText, { color: T.brandInk }]}>💭 {c.wishes} wish{c.wishes > 1 ? 'es' : ''} to price</Text>
                    </Bouncy>
                  ) : null}
                  {c.toHandOver ? (
                    <Bouncy onPress={() => goStore(c)} style={[s.chip, { backgroundColor: T.success50, borderColor: T.success200 }]}>
                      <Text style={[s.chipText, { color: T.successInk }]}>🎁 {c.toHandOver} to hand over</Text>
                    </Bouncy>
                  ) : null}
                </View>
              ) : (
                <Text style={[s.muted, { marginTop: 10 }]}>
                  {c.openQuests ? `${c.openQuests} quest${c.openQuests > 1 ? 's' : ''} in progress.` : 'No quests set -- give them one!'}
                </Text>
              )}

              <View style={s.actions}>
                <Bouncy onPress={() => handOver(c)} disabled={busy !== null} style={[s.action, { backgroundColor: T.brand }]}
                  accessibilityLabel={`Hand the phone to ${c.firstName}`}>
                  {busy === c.id ? <ActivityIndicator color={T.onBrand} />
                    : <Text style={[s.actionText, { color: T.onBrand }]}>📱 Hand to {c.firstName}</Text>}
                </Bouncy>
                <Bouncy onPress={() => goTasks(c)} style={[s.action, s.actionGhost, { borderColor: T.line }]}>
                  <Text style={[s.actionText, { color: T.text2 }]}>⭐ Quest</Text>
                </Bouncy>
                <Bouncy onPress={() => goStore(c)} style={[s.action, s.actionGhost, { borderColor: T.line }]}>
                  <Text style={[s.actionText, { color: T.text2 }]}>🎁 Store</Text>
                </Bouncy>
              </View>
            </Card>
          </FadeIn>
        ))}

        {kids && kids.length > 0 ? (
          <FadeIn delay={200}>
            <Card tone="brand">
              <Text style={[s.cardTitle, { color: T.text }]}>💡 Tip</Text>
              <Text style={s.muted}>
                Small daily quests (“Make your bed”, 20 XP) build streaks. Save big ones (“Finish a book”, 200 XP) for the weekend.
              </Text>
            </Card>
          </FadeIn>
        ) : null}

        <HomeWheel />
      </View>
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg },
  content: { paddingBottom: 40 },
  hero: { paddingTop: 52, paddingHorizontal: 20, paddingBottom: 22, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { fontSize: 14, fontWeight: '600' },
  name: { fontSize: 26, fontWeight: '800' },
  gear: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  heroTiles: { flexDirection: 'row', gap: 10, marginTop: 18 },
  heroTile: { flex: 1, borderRadius: 16, paddingVertical: 10, alignItems: 'center' },
  heroNum: { fontSize: 22, fontWeight: '800' },
  heroLbl: { fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 16 },
  big: { fontSize: 40, marginBottom: 6 },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  muted: { fontSize: 13.5, lineHeight: 19, color: T.text3 },
  avatar: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  chev: { fontSize: 28, fontWeight: '300' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontSize: 13, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  action: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  actionGhost: { borderWidth: 1 },
  actionText: { fontSize: 13.5, fontWeight: '800' },
});
