import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line as SvgLine, Path, Text as SvgText } from 'react-native-svg';

import { useTheme, type Theme } from '../../context/ThemeContext';
import { CHART, colorFor, layout, toggle, type SubjectMarks } from '../../utils/marksChart';

/**
 * Marks by subject over the year: one line per subject on a shared time axis.
 * Tap a subject to show or hide its line; one always stays on. Tap a point to
 * see the test it came from.
 */
export default function MarksBySubjectChart({ subjects, labelOf }: {
  subjects: SubjectMarks[];
  labelOf: (code: string) => string;
}) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const colors = useMemo(() => Object.fromEntries(subjects.map((x, i) => [x.subjectCode, colorFor(i)])), [subjects]);
  const [shown, setShown] = useState<Set<string>>(() => new Set(subjects.map((x) => x.subjectCode)));
  const [picked, setPicked] = useState<{ code: string; title: string; value: number } | null>(null);
  const { lines, grid, axis } = useMemo(() => layout(subjects, shown, colors), [subjects, shown, colors]);
  const single = lines.length === 1;
  const [w, setW] = useState(0);
  const k = w / CHART.width;

  const summary = lines.map((l) => `${labelOf(l.code)}: ${l.dots.map((d) => `${d.value}%`).join(', ')}`).join('; ');

  return (
    <View style={s.card} testID="marks-chart">
      <Text style={s.title}>Marks by subject</Text>
      <Text style={s.hint}>Tap a subject to show or hide it</Text>
      <View style={s.chips} accessibilityRole="toolbar">
        {subjects.map((x) => {
          const on = shown.has(x.subjectCode);
          return (
            <Pressable key={x.subjectCode} testID={`marks-chip-${x.subjectCode}`} hitSlop={6}
              onPress={() => { setShown((cur) => toggle(cur, x.subjectCode)); setPicked(null); }}
              accessibilityRole="switch" accessibilityState={{ checked: on }} aria-checked={on}
              accessibilityLabel={`${labelOf(x.subjectCode)} line`}
              style={[s.chip, on && { backgroundColor: colors[x.subjectCode], borderColor: colors[x.subjectCode] }]}>
              <Text style={[s.chipText, on && { color: '#fff' }]}>{labelOf(x.subjectCode)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: (w || CHART.width) * CHART.height / CHART.width }}>
      <View accessible accessibilityRole="image" testID="marks-picture" accessibilityLabel={`Marks by test. ${summary}`}>
        {w ? <Svg width={w} height={w * CHART.height / CHART.width} viewBox={`0 0 ${CHART.width} ${CHART.height}`}>
          {grid.map((g) => (
            <SvgLine key={`g${g.label}`} x1={CHART.left} x2={CHART.width - CHART.right} y1={g.y} y2={g.y} stroke={T.line} strokeWidth={1} />
          ))}
          {grid.map((g) => (
            <SvgText fontFamily={FONT} key={`t${g.label}`} x={CHART.left - 6} y={g.y + 3} fontSize={9} fill={T.text3} textAnchor="end">{g.label}</SvgText>
          ))}
          {axis.map((a) => (
            <SvgText fontFamily={FONT} key={`a${a.label}`} x={a.x} y={CHART.height - 8} fontSize={9.5} fill={T.text3} textAnchor="middle">{a.label}</SvgText>
          ))}
          {lines.map((l) => (
            <Path key={`p${l.code}`} d={l.path} stroke={l.color} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {lines.map((l) => l.dots.map((d, i) => (
            <Circle key={`${l.code}${i}`} cx={d.x} cy={d.y} r={4} fill={T.surface} stroke={l.color} strokeWidth={2} />
          )))}
          {lines.map((l) => l.dots.map((d, i) => (single || i === l.dots.length - 1) ? (
            <SvgText fontFamily={FONT} key={`v${l.code}${i}`} x={d.x} y={d.y - 8} fontSize={9.5} fontWeight="700" fill={l.color} textAnchor="middle">{d.value}</SvgText>
          ) : null))}
        </Svg> : null}
      </View>
      {/* Tap targets over the points: plain views, so they work the same on phones and the web. */}
      {w ? lines.map((l) => l.dots.map((d, i) => (
        <Pressable key={`h${l.code}${i}`} testID={`marks-point-${l.code}-${i}`}
          accessibilityRole="button" accessibilityLabel={`${labelOf(l.code)}, ${d.title}: ${d.value}%`}
          onPress={() => setPicked({ code: l.code, title: d.title, value: d.value })}
          style={{ position: 'absolute', left: d.x * k - 14, top: d.y * k - 14, width: 28, height: 28, borderRadius: 14 }} />
      ))) : null}
      </View>
      {picked ? (
        <Text style={s.picked} testID="marks-picked">{`${labelOf(picked.code)} · ${picked.title}: ${picked.value}%`}</Text>
      ) : null}
    </View>
  );
}

/** SVG text does not inherit the app's font on the web; name the same stack the screens use. */
const FONT = Platform.OS === 'web' ? 'Inter, -apple-system, "Segoe UI", Roboto, sans-serif' : undefined;

const makeStyles = (T: Theme) => StyleSheet.create({
  card: { backgroundColor: T.surface, borderRadius: 14, padding: 16, marginBottom: 12 },
  title: { color: T.text, fontSize: 16, fontWeight: '700' },
  hint: { color: T.text3, fontSize: 12, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, minHeight: 34, justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  chipText: { color: T.text2, fontSize: 13, fontWeight: '600' },
  picked: { color: T.text2, fontSize: 12.5, marginTop: 6 },
});
