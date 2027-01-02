import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { C, useLook } from '@/components/brand/look';
import { EmptyNote, Panel, Pill, PlainHeader, screen, text } from '@/components/brand/ui';
import { PROGRESS_TONE } from '@/components/nursery/areaTone';
import { getParentProgressReport, type ProgressReport } from '@/services/api';
import { useCached } from '@/utils/cache';

/** A nursery child's term report: where they are in each area, in the teacher's words. */
export default function ProgressReportScreen() {
  const router = useRouter();
  const look = useLook();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const fetchReport = useCallback(
    () => (id ? getParentProgressReport(id) : Promise.resolve(null as unknown as ProgressReport)), [id]);
  const { data: report, refresh, error } = useCached<ProgressReport>(`parent/progress-report/${id ?? 'none'}`, fetchReport);
  const [refreshing, setRefreshing] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/journey' as never));

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="progress-report-screen"
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={look.brand}
        onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }} />}>
      <PlainHeader title={report ? `${report.childName.split(' ')[0]}’s ${report.title}` : 'Term report'} onBack={back}
        subtitle={report?.period ?? undefined} />

      <View style={[screen.body, { paddingTop: 14 }]}>
        {error && !report ? (
          <EmptyNote title="Couldn’t open the report" detail="It may not be published yet." testID="progress-report-error" />
        ) : !report ? null : (
          <>
            {report.overallComment ? (
              <Panel testID="progress-overall"><Text style={text.body}>{report.overallComment}</Text></Panel>
            ) : null}
            {report.areas.map((a) => (
              <Panel key={a.key} testID={`progress-area-${a.key}`}>
                <Text style={text.strong}>{a.label}</Text>
                {a.progressLabel ? (
                  <View style={s.pill}><Pill text={a.progressLabel} tone={PROGRESS_TONE[a.progress ?? ''] ?? 'violet'} /></View>
                ) : null}
                {a.comment ? <Text style={[text.body, s.gap]}>{a.comment}</Text> : null}
                {a.evidence.length ? (
                  <View style={s.evidence}>
                    {a.evidence.map((o) => (
                      <Text key={o.id} style={text.small}>{o.date} · {o.note}</Text>
                    ))}
                  </View>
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
  pill: { marginTop: 8 },
  gap: { marginTop: 8 },
  evidence: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line, gap: 4 },
});
