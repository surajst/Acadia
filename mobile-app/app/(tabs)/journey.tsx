import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useContext, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useLook } from '@/components/brand/look';
import { EmptyNote, Heading, Panel, Pill, PlainHeader, ToneRow, screen, text } from '@/components/brand/ui';
import { AREA_TONE } from '@/components/nursery/areaTone';
import { getParentJourney, type ParentJourney } from '@/services/api';
import { useCached } from '@/utils/cache';
import { DataContext } from './_layout';

/**
 * A nursery child's learning journey: what their teacher has seen them do,
 * in the NCF Foundational Stage areas, newest first, with the term reports
 * at the top once they're published.
 */
export default function JourneyScreen() {
  const router = useRouter();
  const look = useLook();
  const { data } = useContext(DataContext);
  const { studentId } = useLocalSearchParams<{ studentId?: string }>();
  const childId: string | null = studentId ?? data?.student?.id ?? null;
  const fetchJourney = useCallback(() => getParentJourney(childId ?? undefined), [childId]);
  const { data: journey, refresh, error } = useCached<ParentJourney>(`parent/journey/${childId ?? 'none'}`, fetchJourney);
  const [refreshing, setRefreshing] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));
  const name = journey?.childName || data?.student?.firstName || 'Your child';

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="journey-screen"
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={look.brand}
        onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }} />}>
      <PlainHeader title={`${name}’s learning journey`} onBack={back} subtitle="What the teacher sees, area by area" />

      <View style={[screen.body, { paddingTop: 14 }]}>
        {error && !journey ? (
          <EmptyNote title="Couldn’t load the journey" detail="Pull down to try again." testID="journey-error" />
        ) : !journey ? null : !journey.available ? (
          <EmptyNote title="No learning journey for this class" detail="It’s kept for nursery classes." testID="journey-not-available" />
        ) : (
          <>
            {journey.reports.length ? <Heading title="Term reports" glyph="clipboard" /> : null}
            {journey.reports.map((r) => (
              <ToneRow key={r.id} tone="violet" glyph="clipboard" title={r.title} detail={r.period}
                onPress={() => router.push(`/progress-report?id=${r.id}` as never)} testID={`journey-report-${r.title}`} />
            ))}

            <Heading title="Moments" glyph="star" />
            {journey.observations.length === 0 ? (
              <EmptyNote title="Nothing shared yet" detail={`${name}’s teacher adds moments here as they happen.`} testID="journey-empty" />
            ) : journey.observations.map((o) => (
              <Panel key={o.id} testID="journey-moment">
                <View style={s.row}>
                  <Pill text={o.area} tone={AREA_TONE[o.areaKey] ?? 'violet'} />
                  <Text style={[text.small, s.date]}>{o.date}</Text>
                </View>
                <Text style={[text.body, s.note]}>{o.note}</Text>
                {o.photoUrl ? (
                  <Image source={{ uri: o.photoUrl }} style={s.photo} resizeMode="cover"
                    accessibilityLabel={`Photo: ${o.note}`} testID="journey-photo" />
                ) : null}
              </Panel>
            ))}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  date: { marginLeft: 'auto' },
  note: { marginTop: 8 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 14, marginTop: 10 },
});
