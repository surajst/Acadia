import { useAuth } from '@/context/AuthContext';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import KidProfileView from '@/components/family/KidProfileView';
import { KidButton } from '@/components/kid/KidChrome';
import ChildCardView, { useHandOver } from '@/components/parent/ChildCardView';
import { ParentHero, ParentScreen, useFamilyChildren } from '@/components/parent/ParentChrome';
import { getChildProfile, type KidProfile } from '@/services/api';
import { useCached } from '@/utils/cache';

/** A family parent looking at one child's progress: the child's own profile, read-only. */
export default function ChildProgressScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const fetcher = useCallback(() => getChildProfile(id ?? ''), [id]);
  const { data: profile, refresh, error: failed } = useCached<KidProfile>(`family/children/${id}/profile`, fetcher);
  const [refreshing, setRefreshing] = useState(false);
  const { children: kids } = useFamilyChildren();
  const card = kids?.find((c) => c.id === id) ?? null;
  const { busy, handOver } = useHandOver();
  const { accountType } = useAuth();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));

  if (!profile) {
    return <ParentScreen tabs={false} loading error={failed ? 'Could not load this child’s progress.' : undefined}>{null}</ParentScreen>;
  }
  return (
    <ParentScreen tabs={false} refreshing={refreshing}
      onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }}>
      <ParentHero onBack={back} eyebrow="Progress" title={profile.child.firstName} emoji={profile.child.avatar}
        subtitle={`Level ${profile.level.level} · ${profile.level.lifetimeXp} XP earned · 🔥 ${profile.streak.current}-day streak`} />
      <View style={{ padding: 16, paddingTop: 18, gap: 16 }}>
        {card ? (
          <ChildCardView c={card} busy={busy}
            onInterests={() => router.push(`/child-interests?id=${card.id}` as never)}
            onQuest={() => router.push(`/quest-new?child=${card.id}` as never)}
            onHandOver={accountType === 'FAMILY' ? () => handOver(card) : undefined} />
        ) : null}
        <KidButton kind="ghost" label={`🧭 What ${profile.child.firstName} enjoys`}
          onPress={() => router.push(`/child-interests?id=${profile.child.id}` as never)} />
        <KidProfileView profile={profile} editable={false} showIdentity={false} />
      </View>
    </ParentScreen>
  );
}
