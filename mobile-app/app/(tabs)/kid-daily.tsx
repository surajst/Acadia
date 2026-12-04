import { useCallback, useState } from 'react';
import { View } from 'react-native';

import KidDailyQuests from '@/components/kid/KidDailyQuests';
import { KidScreen, PageHero } from '@/components/kid/KidChrome';
import { getKidHome, type KidHome } from '@/services/api';
import { KID_HOME, useCached } from '@/utils/cache';

/** A family child's daily quests, each with its "I did it today!" button. */
export default function KidDailyScreen() {
  const { data: home, refresh, error } = useCached<KidHome>(KID_HOME, getKidHome);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => refresh().catch(() => {}), [refresh]);
  if (!home) return <KidScreen loading error={error ? 'Could not load your daily quests. Pull down to try again.' : undefined}>{null}</KidScreen>;
  const daily = home.dailyQuests ?? [];
  const toTick = daily.filter((d) => d.canTick).length;
  return (
    <KidScreen refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}>
      <PageHero title="Every day" emoji="🔥"
        subtitle={daily.length === 0 ? 'No daily quests yet. Your parent can set one.'
          : toTick ? `${toTick} to tick today. Do it, then tap “I did it today!”` : 'All ticked for today. See you tomorrow!'} />
      <View style={{ paddingHorizontal: 16, paddingTop: 18 }}>
        <KidDailyQuests quests={daily} onChanged={load} hideTitle />
      </View>
    </KidScreen>
  );
}
