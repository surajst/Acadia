import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import KidProfileView from '@/components/family/KidProfileView';
import { useTheme } from '@/context/ThemeContext';
import { getChildProfile, type KidProfile } from '@/services/api';

/** A family parent looking at one child's progress: the child's own profile, read-only. */
export default function ChildProgressScreen() {
  const T = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [profile, setProfile] = useState<KidProfile | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    if (!id) return Promise.resolve();
    return getChildProfile(id).then((p) => { setError(''); setProfile(p); })
      .catch(() => setError('Could not load this child’s progress.'));
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: T.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={T.brand} />}>
      {error ? <Text style={{ color: T.text3 }}>{error}</Text> : null}
      {!profile && !error ? <View style={{ paddingTop: 40 }}><ActivityIndicator color={T.brand} /></View> : null}
      {profile ? <KidProfileView profile={profile} editable={false} /> : null}
    </ScrollView>
  );
}
