import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '../../context/AuthContext';
import type { ChildCard } from '../../services/api';
import HubTile, { TileGrid, type TileTone } from '../fun/HubTile';
import { Bouncy, FadeIn } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidButton, KidCard, KidSection, SkyButton, kidText } from '../kid/KidChrome';
import { useHandOver } from '../parent/ChildCardView';
import { inboxSummary, useInbox } from '../parent/NeedsYou';
import { HeroStat, ParentHero, ParentScreen, useFamilyChildren } from '../parent/ParentChrome';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning,' : h < 17 ? 'Good afternoon,' : 'Good evening,';
};

/** Each child gets their own colour, so their tile is easy to spot. */
const CHILD_TONES: TileTone[] = ['purple', 'teal', 'pink', 'sky', 'gold'];

/** Everything waiting for the parent about one child. */
const waitingFor = (c: ChildCard) =>
  c.waitingQuests + (c.dailyToReview ?? 0) + (c.volunteerToReview ?? 0) + c.wishes + c.toHandOver;

/**
 * A family parent's home, as tiles rather than one long page: "Needs you"
 * (everything waiting, across all children), one tile per child (level,
 * streak, this week), and shortcuts to a new quest and daily quests. Each tile
 * opens its own screen. Handing the phone to a child stays one tap away below.
 *
 * On a school account this is the Rewards tab, and carries tiles for the
 * quests, store and helped-out screens a family reaches from its own tab bar.
 */
export default function ParentHome() {
  const router = useRouter();
  const { firstName, accountType } = useAuth();
  // A school's children have their own logins, so there's no phone to hand over,
  // and the school adds and removes them.
  const family = accountType === 'FAMILY';
  const { children: kids, refresh: refreshKids } = useFamilyChildren();
  const { data: inbox, refresh: refreshInbox } = useInbox();
  const { busy, handOver } = useHandOver();
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(async () => {
    await Promise.all([refreshKids().catch(() => {}), refreshInbox().catch(() => {})]);
  }, [refreshKids, refreshInbox]);

  if (kids === null) return <ParentScreen loading>{null}</ParentScreen>;

  const total = inbox?.total ?? 0;
  const activeToday = kids.filter((c) => c.activeToday).length;
  const weekXp = kids.reduce((n, c) => n + (c.weekXp ?? 0), 0);

  return (
    <ParentScreen onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} refreshing={refreshing}>
      <ParentHero eyebrow={family ? greeting() : 'Parent points and quests'} title={family ? `${firstName || 'Hello'} 👋` : 'Rewards'}
        right={<SkyButton icon={{ ios: 'gearshape.fill', android: 'settings', web: 'settings' }} label="Settings" onPress={() => router.push('/settings' as never)} />}>
        {kids.length > 0 ? (
          <View style={[s.row, { marginTop: 18, gap: 10 }]}>
            <HeroStat value={inbox ? total : '…'} label="need you" testID="stat-need-you" />
            <HeroStat value={`${activeToday}/${kids.length}`} label="active today" />
            <HeroStat value={weekXp} label="XP this week" />
          </View>
        ) : null}
      </ParentHero>

      <View style={s.body}>
        {kids.length === 0 ? (
          <FadeIn>
            {family ? (
              <Bouncy onPress={() => router.replace('/family' as never)} accessibilityLabel="Add your first child">
                <KidCard tone="accent" style={s.row}>
                  <Emoji3D emoji="🙌" size={48} />
                  <View style={{ flex: 1 }}>
                    <Text style={kidText.title}>Add your first child</Text>
                    <Text style={kidText.muted}>Give them a username and PIN. Then set quests, fill the store, and watch them level up.</Text>
                  </View>
                </KidCard>
              </Bouncy>
            ) : (
              <KidCard style={s.row}>
                <Emoji3D emoji="🏫" size={44} />
                <Text style={[kidText.body, { flex: 1 }]}>No children are linked to your account yet. The school office can link them.</Text>
              </KidCard>
            )}
          </FadeIn>
        ) : (
          <>
            <FadeIn>
              <TileGrid>
                <HubTile wide tone={total ? 'orange' : 'green'} emoji={total ? '🔔' : '✨'} title="Needs you" testID="tile-needs-you"
                  value={!inbox ? '…' : total ? `${total} waiting` : 'All caught up'}
                  caption={total ? inboxSummary(inbox) : 'Nothing to approve or hand over right now.'}
                  badge={total} onPress={() => router.push('/needs-you' as never)} />
                {kids.map((c, i) => (
                  <HubTile key={c.id} wide={kids.length % 2 === 1 && i === 0} tone={CHILD_TONES[i % CHILD_TONES.length]}
                    emoji={c.avatar} title={c.firstName} testID={`child-card-${c.firstName}`}
                    value={`Level ${c.level.level}`}
                    caption={`🔥 ${c.streak} · ${c.weekXp ?? 0} XP this week${c.interests?.[0] ? ` · ${c.interests[0].emoji} ${c.interests[0].label}` : ''}`}
                    progress={c.level.progress} badge={waitingFor(c)}
                    accessibilityLabel={`${c.firstName}: level ${c.level.level}, ${c.streak}-day streak, ${c.weekXp ?? 0} XP this week. Open their progress`}
                    onPress={() => router.push(`/child-progress?id=${c.id}` as never)} />
                ))}
                <HubTile tone="green" emoji="⚡" title="New quest" testID="tile-new-quest"
                  value="1 tap" caption="Make your bed · 20 XP, and more"
                  onPress={() => router.push('/quest-new?child=all' as never)} />
                <HubTile tone="purple" emoji="🔥" title="Daily quests" testID="tile-daily-quests"
                  value="Every day" caption="Books, courses, practice"
                  onPress={() => router.push(`/daily-quests?child=${kids[0].id}` as never)} />
                {family ? null : (
                  <>
                    <HubTile tone="teal" emoji="🎯" title="Quests" testID="tile-quests"
                      value="See all" caption="Set, check and edit" onPress={() => router.push('/home-tasks' as never)} />
                    <HubTile tone="gold" emoji="🎁" title="Store" testID="tile-store"
                      value="Shop" caption="What Parent points buy" onPress={() => router.push('/store' as never)} />
                    <HubTile wide tone="pink" emoji="🙋" title="Helped out" testID="tile-helped"
                      value="At home" caption="Things they did without being asked" onPress={() => router.push('/volunteer' as never)} />
                  </>
                )}
              </TileGrid>
            </FadeIn>

            {family ? <FadeIn delay={80}>
              <KidSection emoji="📱" title="Hand the phone to" />
              <View style={[s.row, { flexWrap: 'wrap', gap: 8 }]}>
                {kids.map((c) => (
                  <KidButton key={c.id} small kind="ghost" label={`${c.firstName}`} icon="📱" busy={busy === c.id} disabled={busy !== null}
                    accessibilityLabel={`Hand the phone to ${c.firstName}`} onPress={() => handOver(c)} />
                ))}
              </View>
            </FadeIn> : null}
          </>
        )}
      </View>
    </ParentScreen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 22 },
});
