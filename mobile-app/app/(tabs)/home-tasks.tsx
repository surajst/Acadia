import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import HubTile, { TileGrid } from '@/components/fun/HubTile';
import { Bouncy, FadeIn } from '@/components/fun/Motion';
import Emoji3D from '@/components/kid/Emoji3D';
import { KidCard, kidText } from '@/components/kid/KidChrome';
import { ChildPicker, ParentHero, ParentScreen } from '@/components/parent/ParentChrome';
import { QUICK_QUESTS, questsHref, useChildQuests } from '@/components/parent/ParentQuests';
import { getChildDailyQuests, type DailyQuest } from '@/services/api';
import { useCached } from '@/utils/cache';

/**
 * A family parent's Quests: four tiles instead of one long page -- what is
 * waiting to be approved, daily quests, a new quest, and the history -- each
 * opening its own screen for the chosen child (or everyone).
 */
export default function HomeTasksScreen() {
  const router = useRouter();
  const q = useChildQuests({ allowAll: true });
  const [refreshing, setRefreshing] = useState(false);
  const childId = q.child?.id ?? null;
  const fetchDaily = useCallback(() => (childId ? getChildDailyQuests(childId) : Promise.resolve([] as DailyQuest[])), [childId]);
  const { data: daily, refresh: refreshDaily } = useCached<DailyQuest[]>(`family/daily/${childId ?? 'none'}`, fetchDaily);

  if (q.kids === null) return <ParentScreen loading>{null}</ParentScreen>;
  const kids = q.kids;
  const open = (screen: string) => router.push(questsHref(screen, q.chosen) as never);

  // For one child, their own numbers; for everyone, the family's.
  const toApprove = q.child
    ? (q.loaded ? q.waiting.length : q.child.waitingQuests) + (q.child.dailyToReview ?? 0)
    : kids.reduce((n, c) => n + c.waitingQuests + (c.dailyToReview ?? 0), 0);
  const activeDaily = (daily ?? []).filter((d) => d.status === 'ACTIVE');
  const tickedToday = activeDaily.filter((d) => d.today === 'APPROVED' || d.today === 'SUBMITTED').length;
  const doneCount = q.child ? q.history.filter((x) => x.status === 'APPROVED').length : kids.reduce((n, c) => n + c.questsDone, 0);
  const toDoCount = q.child ? q.history.filter((x) => x.status !== 'APPROVED').length : kids.reduce((n, c) => n + c.openQuests, 0);

  return (
    <ParentScreen refreshing={refreshing}
      onRefresh={async () => { setRefreshing(true); await Promise.all([q.refreshAll(), refreshDaily().catch(() => {})]); setRefreshing(false); }}>
      <ParentHero title="Quests" emoji="⭐"
        subtitle={q.child ? `Everything ${q.child.firstName} is working on. Tap a tile to open it.` : 'For all your children at once. Tap a tile to open it.'} />

      <View style={s.body}>
        {kids.length === 0 ? (
          <Bouncy onPress={() => router.replace('/family' as never)} accessibilityLabel="Add a child">
            <KidCard tone="accent" style={s.row}>
              <Emoji3D emoji="🙌" size={40} />
              <View style={{ flex: 1 }}>
                <Text style={kidText.title}>No children yet</Text>
                <Text style={kidText.muted}>Add a child first, then set them quests here.</Text>
              </View>
            </KidCard>
          </Bouncy>
        ) : (
          <>
            <ChildPicker kids={kids} value={q.chosen} onChange={(id) => q.setTarget(id)} allowAll
              counts={(id) => { const c = kids.find((k) => k.id === id); return c ? c.waitingQuests + (c.dailyToReview ?? 0) : 0; }} />
            <FadeIn>
              <TileGrid>
                <HubTile wide tone="orange" emoji="⏳" title="To approve" testID="tile-approve"
                  value={toApprove ? `${toApprove} waiting` : 'All clear'}
                  caption={toApprove ? 'Quests and daily ticks your children say are done.' : 'Nothing to check right now. Nice!'}
                  badge={toApprove} onPress={() => open('quest-approvals')} />
                <HubTile tone="purple" emoji="🔥" title="Daily quests" testID="tile-daily"
                  value={q.child ? `${activeDaily.length} active` : 'Every day'}
                  caption={q.child ? (activeDaily.length ? `${tickedToday}/${activeDaily.length} ticked today` : 'A book, a course, practice') : 'Set one for everyone'}
                  onPress={() => open('daily-quests')} />
                <HubTile tone="green" emoji="⚡" title="New quest" testID="tile-new"
                  value={`${QUICK_QUESTS.length} ideas`} caption="One tap, or write your own"
                  onPress={() => open('quest-new')} />
                <HubTile wide tone="sky" emoji="📋" title="Quest history" testID="tile-history"
                  value={`${doneCount} done`} caption={toDoCount ? `${toDoCount} still to do` : 'Everything set so far, done and to do'}
                  onPress={() => open('quest-history')} />
              </TileGrid>
            </FadeIn>
          </>
        )}
      </View>
    </ParentScreen>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
