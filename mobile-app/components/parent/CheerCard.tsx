import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { assignParentQuest } from '../../services/api';
import { oops, success } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import Glyph from '../brand/Glyph';
import { C, TONES } from '../brand/look';
import { Panel, text } from '../brand/ui';
import { CHEERS, type Cheer } from './view';

/**
 * "Cheer effort at home": one tap sets the child a small quest worth Parent
 * points. The points arrive when the parent approves it, like every other
 * quest from home, so the card says so rather than claiming they were given.
 */
export default function CheerCard({ childId, childName, points, waiting, onSent }: {
  childId: string; childName: string;
  /** Parent points the child has to spend, when the server sent them. */
  points: number | null;
  /** How many things this child has finished that wait for the parent. */
  waiting: number; onSent: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const cheer = async (c: Cheer) => {
    setBusy(c.key);
    try {
      await assignParentQuest({ studentId: childId, title: c.title, xpReward: c.points });
      success();
      notify(`Sent to ${childName}`, `“${c.title}” is worth ${c.points} Parent points once you approve it.`, 'success');
      onSent();
    } catch {
      oops();
      notify('Could not send', 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const chip = (key: string, label: string, onPress: () => void, spoken: string) => (
    <Pressable key={key} onPress={onPress} disabled={busy !== null} testID={`cheer-${key}`} accessibilityRole="button"
      accessibilityLabel={spoken} accessibilityState={{ busy: busy === key, disabled: busy !== null }}
      style={({ pressed }) => [s.chip, (pressed || (busy !== null && busy !== key)) && { opacity: 0.6 }]}>
      {busy === key ? <ActivityIndicator size="small" color={TONES.pink.solid} /> : <Text style={s.chipText}>{label}</Text>}
    </Pressable>
  );

  return (
    <Panel style={s.card} testID="cheer-card">
      <View style={s.head}>
        <Glyph name="heart" size={20} color={TONES.pink.solid} />
        <Text style={[text.title, { flex: 1 }]} numberOfLines={1}>Cheer effort at home</Text>
        {points != null ? <Text style={s.points} testID="cheer-points" accessibilityLabel={`${childName} has ${points} Parent points`}>{points.toLocaleString()} pts</Text> : null}
      </View>
      <Text style={text.body}>Set a quest worth Parent points {childName} can spend. You approve it when it’s done.</Text>
      <View style={s.chips}>
        {CHEERS.map((c) => chip(c.key, `+${c.points} ${c.label}`, () => cheer(c), `Set ${childName} a quest: ${c.title}, ${c.points} Parent points`))}
        {chip('custom', 'Your own…', () => router.push(`/quest-new?child=${childId}` as never), `Set ${childName} your own quest`)}
      </View>
      {waiting > 0 ? (
        <Pressable onPress={() => router.push('/needs-you' as never)} accessibilityRole="button" testID="cheer-waiting" hitSlop={8} style={s.waiting}>
          <Text style={s.waitingText}>{waiting} waiting for you to approve ›</Text>
        </Pressable>
      ) : null}
    </Panel>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: TONES.pink.soft, borderColor: TONES.pink.line, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  points: { fontSize: 14, fontWeight: '800', color: TONES.pink.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: { minHeight: 40, minWidth: 92, paddingHorizontal: 13, borderRadius: 20, borderWidth: 1, borderColor: '#F2C6D9', backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 13.5, fontWeight: '700', color: TONES.pink.ink },
  waiting: { alignSelf: 'flex-start', marginTop: 6 },
  waitingText: { fontSize: 14, fontWeight: '700', color: TONES.pink.ink },
});
