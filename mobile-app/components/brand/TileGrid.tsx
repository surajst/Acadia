import { StyleSheet, Text, View } from 'react-native';

import type { GlyphName } from './Glyph';
import { C, TONES, type Tone } from './look';
import { IconTile, Panel } from './ui';

export type Tile = { key: string; label: string; glyph: GlyphName; tone: Tone; note?: string | null; onPress: () => void };

/** Destinations, three to a row: an icon, a name and at most one figure. */
export default function TileGrid({ tiles, idPrefix }: { tiles: Tile[]; idPrefix: string }) {
  const rows = Array.from({ length: Math.ceil(tiles.length / 3) }, (_, i) => tiles.slice(i * 3, i * 3 + 3));
  return (
    <View style={s.grid} testID={`${idPrefix}-tiles`}>
      {rows.map((row) => (
        <View key={row[0].key} style={s.row}>
          {row.map((t) => (
            <Panel key={t.key} onPress={t.onPress} style={s.tile} testID={`${idPrefix}-${t.key}`}
              accessibilityLabel={t.note ? `${t.label}, ${t.note}` : t.label}>
              <IconTile glyph={t.glyph} color={TONES[t.tone].solid} size={44} />
              <Text style={s.label} numberOfLines={1}>{t.label}</Text>
              {t.note ? <Text style={[s.note, { color: TONES[t.tone].ink }]} numberOfLines={1}>{t.note}</Text> : null}
            </Panel>
          ))}
          {/* Blank cells keep a short last row the same width as the others. */}
          {Array.from({ length: 3 - row.length }, (_, i) => <View key={`gap-${i}`} style={s.gap} />)}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  grid: { gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1, minHeight: 106, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 13 },
  gap: { flex: 1, paddingHorizontal: 5 },
  label: { fontSize: 13, fontWeight: '600', color: C.ink, marginTop: 8 },
  note: { fontSize: 12, fontWeight: '700', marginTop: 1 },
});
