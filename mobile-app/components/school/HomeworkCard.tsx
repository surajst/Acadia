import { StyleSheet, Text, View } from 'react-native';

import Glyph from '../brand/Glyph';
import { C, TONES } from '../brand/look';
import { IconTile, Panel, Pill, text } from '../brand/ui';
import type { HomeworkRow } from './homeworkView';

/** One piece of work: its subject, what it is, when it is due and what it earns. */
export default function HomeworkCard({ row, onOpen }: { row: HomeworkRow; onOpen?: () => void }) {
  const graded = row.state === 'CHECKED';
  const tone = graded ? 'teal' : row.urgent ? 'coral' : 'amber';
  return (
    <Panel onPress={onOpen} style={s.card} testID={`homework-${row.title}`}
      accessibilityLabel={`Open ${row.title}, ${row.subject}, ${row.when}, ${row.xp} XP`}>
      <View style={[s.bar, { backgroundColor: row.color }]} />
      <IconTile glyph={row.glyph} color={row.color} size={48} />
      <View style={s.grow}>
        <View style={s.head}>
          <Text style={s.subject} numberOfLines={1}>{row.subject}</Text>
          <Pill text={`+${row.xp} XP`} tone={graded ? 'teal' : 'amber'} />
        </View>
        <Text style={text.body} numberOfLines={2}>{row.title}</Text>
        <View style={s.when}>
          <Glyph name={graded ? 'check' : 'clock'} size={15} color={TONES[tone].solid} />
          <Text style={[s.whenText, row.urgent && { color: TONES.coral.ink }]} numberOfLines={1}>
            {[row.when, row.teacher].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {row.feedback ? <Text style={s.feedback} numberOfLines={3}>“{row.feedback}”</Text> : null}
      </View>
    </Panel>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', gap: 13, paddingLeft: 18 },
  bar: { position: 'absolute', left: 0, top: 18, bottom: 18, width: 5, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  grow: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  subject: { flex: 1, fontSize: 16, fontWeight: '700', color: C.ink },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 },
  whenText: { flex: 1, fontSize: 13, fontWeight: '600', color: C.muted },
  feedback: { fontSize: 13, lineHeight: 18, fontStyle: 'italic', color: C.text2, marginTop: 6 },
});
