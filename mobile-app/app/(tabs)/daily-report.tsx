import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useContext, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { C, TONES, useLook, type Tone } from '@/components/brand/look';
import { EmptyNote, Heading, Panel, Pill, PlainHeader, ToneRow, screen, text } from '@/components/brand/ui';
import { getParentDailyReport, type DailyReport, type DailyReportView } from '@/services/api';
import { useCached } from '@/utils/cache';
import { DataContext } from './_layout';

const MOOD_TONE: Record<string, Tone> = { Happy: 'teal', Calm: 'blue', Tired: 'amber', Upset: 'coral' };
const EATEN_TONE: Record<string, Tone> = { ALL: 'teal', MOST: 'teal', SOME: 'amber', NONE: 'coral' };

/** "Today", "Yesterday", or "Mon 30 Dec". */
function dayLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return 'Today';
  const d = new Date(`${iso}T00:00:00`);
  const y = new Date(`${todayIso}T00:00:00`);
  y.setDate(y.getDate() - 1);
  if (d.getTime() === y.getTime()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * A nursery child's day, as their teacher sent it: mood, meals, nap, toilet,
 * anything to send in tomorrow, a note, and what the class did. The chips
 * along the top go back through the last two weeks.
 */
export default function DailyReportScreen() {
  const router = useRouter();
  const look = useLook();
  const { data } = useContext(DataContext);
  const { studentId } = useLocalSearchParams<{ studentId?: string }>();
  const childId: string | null = studentId ?? data?.student?.id ?? null;
  const [date, setDate] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const todayIso = new Date(now).toLocaleDateString('en-CA');

  const fetchView = useCallback(
    () => getParentDailyReport(childId ?? undefined, date ?? undefined), [childId, date]);
  const { data: view, refresh, error } = useCached<DailyReportView>(`parent/daily/${childId ?? 'none'}/${date ?? 'latest'}`, fetchView);
  const [refreshing, setRefreshing] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));
  const name = view?.childName || data?.student?.firstName || 'Your child';
  const report: DailyReport | null = view?.report ?? null;

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="daily-report-screen"
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={look.brand}
        onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }} />}>
      <PlainHeader title={`${name}’s day`} onBack={back} subtitle="From the class teacher">
        {view?.days?.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.days} testID="daily-days">
            {view.days.map((d) => {
              const on = (report?.date ?? null) === d;
              return (
                <Pressable key={d} onPress={() => setDate(d)} accessibilityRole="button" accessibilityState={{ selected: on }}
                  testID={`daily-day-${d}`} style={[s.day, { borderColor: on ? look.brand : C.line, backgroundColor: on ? TONES.violet.soft : C.card }]}>
                  <Text style={[s.dayText, { color: on ? look.ink : C.text2 }]}>{dayLabel(d, todayIso)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </PlainHeader>

      <View style={[screen.body, { paddingTop: 14 }]}>
        {error && !view ? (
          <EmptyNote title="Couldn’t load the day" detail="Pull down to try again." testID="daily-error" />
        ) : !view ? null : !view.available ? (
          <EmptyNote title="No daily report for this class" detail="Daily reports are for nursery classes." testID="daily-not-available" />
        ) : !report ? (
          <EmptyNote title="Nothing sent yet" detail={`${name}’s day appears here once the teacher sends it, usually at the end of the day.`}
            testID="daily-empty" />
        ) : (
          <>
            {report.mood ? (
              <Panel testID="daily-mood">
                <View style={s.row}>
                  <Text style={[text.strong, s.grow]}>Mood</Text>
                  <Pill text={report.mood} tone={MOOD_TONE[report.mood] ?? 'violet'} />
                </View>
              </Panel>
            ) : null}

            {report.meals.length ? (
              <Panel testID="daily-meals">
                <Text style={text.strong}>Meals</Text>
                {report.meals.map((m) => (
                  <View key={m.meal} style={[s.row, s.line]}>
                    <Text style={[text.body, s.grow]}>{m.meal}</Text>
                    <Pill text={m.eaten} tone={EATEN_TONE[m.code] ?? 'violet'} />
                  </View>
                ))}
              </Panel>
            ) : null}

            {report.nap || report.toiletVisits != null ? (
              <Panel testID="daily-rest">
                {report.nap ? (
                  <View style={s.row}>
                    <Text style={[text.strong, s.grow]}>Nap</Text>
                    <Text style={text.body} testID="daily-nap">{report.nap}</Text>
                  </View>
                ) : null}
                {report.toiletVisits != null ? (
                  <View style={[s.row, report.nap ? s.line : null]}>
                    <Text style={[text.strong, s.grow]}>Toilet visits</Text>
                    <Text style={text.body}>{report.toiletVisits}</Text>
                  </View>
                ) : null}
              </Panel>
            ) : null}

            {report.requests.length ? (
              <ToneRow tone="amber" glyph="bell" title="Please send tomorrow" detail={report.requests.join(', ')} testID="daily-requests" />
            ) : null}

            {report.note ? (
              <>
                <Heading title="From the teacher" glyph="chat" />
                <Panel testID="daily-note"><Text style={text.body}>{report.note}</Text></Panel>
              </>
            ) : null}

            {report.activities ? (
              <>
                <Heading title="What the class did" glyph="star" />
                <Panel testID="daily-activities"><Text style={text.body}>{report.activities}</Text></Panel>
              </>
            ) : null}

            <ToneRow tone="teal" glyph="photo" title="Photos from school" detail="Pictures the class teacher has shared"
              onPress={() => router.push('/gallery' as never)} testID="daily-photos" />
          </>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, marginTop: 10 },
  days: { gap: 8, paddingTop: 14 },
  day: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  dayText: { fontSize: 13, fontWeight: '700' },
});
