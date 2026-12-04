import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { claimQuest, getKidHome, type KidHome } from '../../services/api';
import { KID_HOME, useCached } from '../../utils/cache';
import { coin, oops } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { FadeIn } from '../fun/Motion';
import Emoji3D from './Emoji3D';
import HubTile, { TileGrid } from '../fun/HubTile';
import { CoinChip, KidButton, KidCard, KidScreen, KidSection, PageHero, XpTag, kidText, useKidPalette } from './KidChrome';
import { K, KF, questPicture } from './kidTheme';

/**
 * A family child's quests: the ones to do, the ones their parent is checking,
 * and the ones already done -- so a finished quest is something to look back on,
 * not something that just disappears.
 */
export default function KidQuests() {
  const router = useRouter();
  const p = useKidPalette();
  const { data: home, refresh, error: loadFailed } = useCached<KidHome>(KID_HOME, getKidHome);
  const error = loadFailed ? 'Could not load your quests. Pull down to try again.' : undefined;
  const [refreshing, setRefreshing] = useState(false);
  const [claiming, setClaiming] = useState<string | null>(null);
  const load = useCallback(() => refresh().catch(() => {}), [refresh]);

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

  if (!home) return <KidScreen loading error={error}>{null}</KidScreen>;
  const done = home.doneQuests ?? [];
  const toDo = home.openQuests.reduce((n, q) => n + q.xp, 0);

  return (
    <KidScreen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <PageHero title="Your Quests" emoji="🎯"
        subtitle={home.openQuests.length ? `${home.openQuests.length} to do · ${toDo} XP to earn` : 'Finish quests to earn XP and level up.'}
        right={<CoinChip value={home.balance} />} />

      <View style={s.body}>
        <FadeIn delay={40}>
          <KidSection emoji="⭐" title="To do" />
          {home.openQuests.length === 0 ? (
            <KidCard style={s.row}>
              <Emoji3D emoji="💭" size={44} />
              <Text style={[kidText.body, { flex: 1 }]}>Nothing to do right now. Ask your parent for a quest!</Text>
            </KidCard>
          ) : (
            <View style={{ gap: 10 }}>
              {home.openQuests.map((q, i) => (
                <FadeIn key={q.id} delay={80 + i * 50}>
                  <KidCard style={s.quest}>
                    <View style={[s.tile, { backgroundColor: p.accentSoft }]}><Emoji3D emoji={questPicture(q.title)} size={40} /></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={kidText.title} numberOfLines={2}>{q.title}</Text>
                      <XpTag xp={q.xp} />
                    </View>
                    <KidButton label="I did it!" small busy={claiming === q.id} disabled={claiming !== null}
                      onPress={() => onClaim(q.id, q.title)} accessibilityLabel={`I did it: ${q.title}`} />
                  </KidCard>
                </FadeIn>
              ))}
            </View>
          )}
        </FadeIn>

        {(home.dailyQuests ?? []).some((d) => d.status === 'ACTIVE') ? (
          <TileGrid>
            <HubTile wide tone={(home.dailyQuests ?? []).some((d) => d.canTick) ? 'orange' : 'green'} emoji="🔥" title="Every day"
              testID="tile-every-day"
              value={(() => { const n = (home.dailyQuests ?? []).filter((d) => d.canTick).length; return n ? `${n} to tick today` : 'All ticked today ✓'; })()}
              caption="Your daily quests" badge={(home.dailyQuests ?? []).filter((d) => d.canTick).length}
              onPress={() => router.push('/kid-daily' as never)} />
          </TileGrid>
        ) : null}

        {home.waitingQuests.length ? (
          <FadeIn delay={120}>
            <KidSection emoji="⏳" title="Your parent is checking" />
            <View style={{ gap: 10 }}>
              {home.waitingQuests.map((q) => (
                <KidCard key={q.id} tone="cream" style={s.quest}>
                  <View style={[s.tile, { backgroundColor: K.white }]}><Emoji3D emoji={questPicture(q.title)} size={40} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={kidText.title} numberOfLines={2}>{q.title}</Text>
                    <Text style={kidText.muted}>Waiting for your parent to check · {q.xp} XP</Text>
                  </View>
                </KidCard>
              ))}
            </View>
          </FadeIn>
        ) : null}

        {done.length ? (
          <FadeIn delay={160}>
            <KidSection emoji="✅" title="Done!" />
            <KidCard style={{ gap: 12 }}>
              {done.map((q) => (
                <View key={q.id} style={s.row}>
                  <Emoji3D emoji="✅" size={28} />
                  <Text style={[kidText.body, { flex: 1 }]} numberOfLines={1}>{q.title}</Text>
                  <Text style={s.earned}>+{q.xp} XP</Text>
                </View>
              ))}
            </KidCard>
          </FadeIn>
        ) : null}
      </View>
    </KidScreen>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  quest: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  tile: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  earned: { fontFamily: KF.heavy, fontSize: 14, color: K.greenInk },
});
