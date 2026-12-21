import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '@/context/ThemeContext';
import { chaptersOf, lastPractised, useTenupLaunch, useTenupTopics } from './data';
import { Bar, Card, IconBox, SmallButton } from './parts';

/**
 * "Continue learning": the TenUp chapter practised last, with its score and a
 * button straight back into it. With nothing practised yet it offers the first
 * chapter; with TenUp switched off for the school it points to Learn instead,
 * where the student's subjects are. It never shows a chapter or score the
 * server did not send.
 */
export default function ContinueLearning({ onLearnTab = false }: { onLearnTab?: boolean }) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const { data: topics, refresh } = useTenupTopics();
  const { open, opening, error } = useTenupLaunch(() => { refresh().catch(() => {}); });

  const chapters = chaptersOf(topics);
  const last = lastPractised(topics);
  const pick = last ?? chapters[0] ?? null;

  if (topics === undefined) return null; // still loading: the card appears rather than flickering

  if (!pick) {
    if (onLearnTab) return null; // Learn shows the subjects itself
    return (
      <Card onPress={() => router.push('/learn' as never)} testID="continue-learning" accessibilityLabel="Learn: your subjects and syllabus">
        <View style={s.row}>
          <IconBox icon={{ ios: 'book', android: 'menu_book', web: 'menu_book' }} tint="violet" />
          <View style={s.text}>
            <Text style={s.kicker}>Learn</Text>
            <Text style={s.title} numberOfLines={1}>Your subjects and syllabus</Text>
          </View>
          <Text style={s.chev}>›</Text>
        </View>
      </Card>
    );
  }

  const scored = last && last.lastScore != null && last.lastMax ? Math.round((last.lastScore / last.lastMax) * 100) : null;
  return (
    <Card testID="continue-learning">
      <View style={s.row}>
        <IconBox icon={{ ios: 'book', android: 'menu_book', web: 'menu_book' }} tint="violet" />
        <View style={s.text}>
          <Text style={s.kicker}>{last ? 'Continue learning' : 'Start practising'}</Text>
          <Text style={s.title} numberOfLines={2}>{pick.chapterName ?? pick.topicName ?? 'Chapter practice'}</Text>
        </View>
      </View>
      {scored != null ? (
        <View style={{ gap: 6, marginTop: 12 }}>
          <Text style={s.meta}>Last chapter check: {last!.lastScore}/{last!.lastMax}</Text>
          <Bar percent={scored} color={scored >= 60 ? T.success : T.warn} />
        </View>
      ) : (
        <Text style={[s.meta, { marginTop: 10 }]}>Practice questions and a short chapter check.</Text>
      )}
      <View style={s.actions}>
        <SmallButton label={last ? 'Resume' : 'Practise'} onPress={() => open(pick.topicId)} busy={opening === pick.topicId}
          testID="continue-learning-open" accessibilityLabel={`${last ? 'Resume' : 'Practise'} ${pick.chapterName ?? 'chapter'}`} />
      </View>
      {error ? <Text style={s.error}>{error}</Text> : null}
    </Card>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, minWidth: 0 },
  kicker: { ...T.type.overline, color: T.text3, textTransform: 'uppercase' },
  title: { ...T.type.heading, color: T.text, marginTop: 2 },
  meta: { ...T.type.caption, color: T.text3 },
  actions: { flexDirection: 'row', marginTop: 12 },
  chev: { fontSize: 22, color: T.text3 },
  error: { ...T.type.caption, color: T.dangerInk, marginTop: 8 },
});
