import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import { NeedsYouList, inboxSummary, useInbox } from '@/components/parent/NeedsYou';
import { ParentHero, ParentScreen } from '@/components/parent/ParentChrome';

/** Everything waiting for the parent across all their children, each one tap to settle. */
export default function NeedsYouScreen() {
  const router = useRouter();
  const { data: inbox, refresh } = useInbox();
  const [refreshing, setRefreshing] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));
  return (
    <ParentScreen tabs={false} refreshing={refreshing}
      onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }}>
      <ParentHero onBack={back} title="Needs you" emoji="🔔"
        subtitle={inbox?.total ? `${inbox.total} waiting: ${inboxSummary(inbox)}.` : 'Approve, reward, hand over and price -- all in one place.'} />
      <View style={{ paddingHorizontal: 16, paddingTop: 18 }}>
        <NeedsYouList />
      </View>
    </ParentScreen>
  );
}
