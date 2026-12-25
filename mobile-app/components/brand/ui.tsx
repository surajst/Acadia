import { LinearGradient } from 'expo-linear-gradient';
import { usePathname, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BottomTab } from '../../constants/tabs';
import { CurvedFoot } from './Art';
import Glyph, { type GlyphName } from './Glyph';
import { C, TONES, useLook, type Tone } from './look';

/**
 * The building blocks of the student and parent screens: a card, a tinted
 * card, a tile, a pill, a segmented switch, the headers and the tab bar. They
 * draw what they are given; what to show is decided in the view files
 * (components/student/view.ts, components/parent/view.ts).
 */

/** A white card. With `onPress` it is a button and needs a label. */
export function Panel({ children, onPress, style, testID, accessibilityLabel }: {
  children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; testID?: string; accessibilityLabel?: string;
}) {
  if (!onPress) return <View style={[s.panel, style]} testID={testID}>{children}</View>;
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [s.panel, style, pressed && s.pressed]}>
      {children}
    </Pressable>
  );
}

/** A rounded square with an icon in it. */
export function IconTile({ glyph, color, size = 46 }: { glyph: GlyphName; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: `${color}26`, alignItems: 'center', justifyContent: 'center' }}>
      <Glyph name={glyph} size={Math.round(size * 0.55)} color={color} />
    </View>
  );
}

/** A coloured row: what it is, a line about it, and where it goes. */
export function ToneRow({ tone, glyph, title, detail, onPress, testID, plain, trailing, detailLines = 1 }: {
  tone: Tone; glyph: GlyphName; title: string; detail?: string | null; onPress?: () => void; testID?: string;
  /** White rather than tinted; the icon keeps the tone. */
  plain?: boolean; trailing?: ReactNode; detailLines?: number;
}) {
  const t = TONES[tone];
  return (
    <Panel onPress={onPress} testID={testID} accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
      style={[s.toneRow, plain ? null : { backgroundColor: t.soft, borderColor: t.line }]}>
      <IconTile glyph={glyph} color={t.solid} />
      <View style={s.grow}>
        <Text style={s.rowTitle} numberOfLines={1}>{title}</Text>
        {detail ? <Text style={s.rowDetail} numberOfLines={detailLines}>{detail}</Text> : null}
      </View>
      {trailing ?? (onPress ? <Chevron /> : null)}
    </Panel>
  );
}

export function Chevron({ color = C.muted }: { color?: string }) {
  return <View style={{ transform: [{ rotate: '180deg' }] }}><Glyph name="back" size={15} color={color} /></View>;
}

/** A small rounded label, such as "+30 XP" or "3 due". */
export function Pill({ text, tone, solid, testID }: { text: string; tone: Tone; solid?: boolean; testID?: string }) {
  const t = TONES[tone];
  return (
    <View style={[s.pill, { backgroundColor: solid ? t.ink : t.soft }]} testID={testID}>
      <Text style={[s.pillText, { color: solid ? C.white : t.ink }]} numberOfLines={1}>{text}</Text>
    </View>
  );
}

/** A heading over a group, with an optional glyph and link. */
export function Heading({ title, glyph, action, onAction, testID }: {
  title: string; glyph?: GlyphName; action?: string; onAction?: () => void; testID?: string;
}) {
  const look = useLook();
  return (
    <View style={s.heading}>
      {glyph ? <Glyph name={glyph} size={18} color={look.brand} /> : null}
      <Text style={s.headingText} accessibilityRole="header" numberOfLines={1}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={12} accessibilityRole="link" accessibilityLabel={`${action}, ${title}`} testID={testID}>
          <Text style={[s.link, { color: look.ink }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Two to four choices, one showing. */
export function Segmented<K extends string>({ options, value, onChange, idPrefix }: {
  options: { key: K; label: string }[]; value: K; onChange: (key: K) => void; idPrefix: string;
}) {
  const look = useLook();
  return (
    <View style={s.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} style={[s.option, on && { backgroundColor: look.brand }]}
            accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={o.label}
            testID={`${idPrefix}-${o.key}`}>
            <Text style={[s.optionText, on && s.optionOn]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Meter({ percent, color, track = C.track, height = 9 }: { percent: number; color: string; track?: string; height?: number }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${width}%`, height: '100%', borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

/** The Scholar Level disc. */
export function LevelDisc({ level }: { level: number }) {
  const look = useLook();
  return (
    <View style={s.discRing}>
      <View style={[s.disc, { backgroundColor: look.brand }]}>
        <Text style={s.discLevel} numberOfLines={1}>Lv {level}</Text>
        <Text style={s.discName}>Scholar</Text>
      </View>
    </View>
  );
}

/** Initials in a soft circle, for a person. */
export function Initials({ name, size = 46 }: { name: string; size?: number }) {
  const look = useLook();
  const letters = name.replace(/^(mr|mrs|ms|dr|miss)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: look.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.33, fontWeight: '800', color: look.ink }}>{letters || '?'}</Text>
    </View>
  );
}

/** Nothing here yet: one line and one under it (the AGENTS.md empty-state rule). */
export function EmptyNote({ title, detail, testID }: { title: string; detail?: string; testID?: string }) {
  return (
    <View style={[s.panel, s.empty]} testID={testID}>
      <Text style={s.emptyTitle}>{title}</Text>
      {detail ? <Text style={s.rowDetail} numberOfLines={2}>{detail}</Text> : null}
    </View>
  );
}

/** A square button for a header, with a dot when something is waiting. */
export function HeaderButton({ glyph, label, onPress, dot, onColor, active, testID }: {
  glyph: GlyphName; label: string; onPress: () => void; dot?: boolean; onColor?: boolean; active?: boolean; testID?: string;
}) {
  const look = useLook();
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} testID={testID}
      accessibilityState={active === undefined ? undefined : { selected: active }}
      style={({ pressed }) => [s.headerButton, { backgroundColor: onColor ? 'rgba(255,255,255,0.18)' : active ? look.brand : C.page }, pressed && s.pressed]}>
      <Glyph name={glyph} size={20} color={onColor || active ? C.white : C.text2} />
      {dot ? <View style={s.dot} /> : null}
    </Pressable>
  );
}

/** The white header of an inner screen: a title, a line under it, and buttons. */
export function PlainHeader({ title, eyebrow, subtitle, left, right, onBack, children }: {
  title: string; eyebrow?: string; subtitle?: string; left?: ReactNode; right?: ReactNode; onBack?: () => void; children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.plain, { paddingTop: insets.top + 14 }]}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" testID="header-back" style={s.back}>
          <Glyph name="back" size={22} color={C.ink} />
        </Pressable>
      ) : null}
      <View style={s.titleRow}>
        {left}
        <View style={s.grow}>
          {eyebrow ? <Text style={s.eyebrow} numberOfLines={1}>{eyebrow}</Text> : null}
          <Text style={s.title} accessibilityRole="header" numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={s.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** The violet header with the page curving up under it. */
export function CurvedHeader({ children, testID }: { children: ReactNode; testID?: string }) {
  const look = useLook();
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID}>
      <LinearGradient colors={look.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[s.curved, { paddingTop: insets.top + 14 }]}>
        <View style={s.bubbleBig} /><View style={s.bubbleSmall} />
        {children}
        <CurvedFoot color={C.page} />
      </LinearGradient>
    </View>
  );
}

/**
 * Tabs along the bottom of every screen of an account that has them. It sits
 * under the navigator rather than inside each screen, so it stays put while
 * screens are pushed and the tab a screen belongs to stays lit.
 */
export function BottomTabs({ tabs, active, idPrefix, testID }: {
  tabs: BottomTab[]; active: string | null; idPrefix: string; testID: string;
}) {
  const look = useLook();
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const open = (tab: BottomTab) => {
    // Pressing the tab you are on, at its own screen, does nothing.
    if (active === tab.key && pathname === tab.route) return;
    // In place of the current screen, so switching tabs never builds a pile
    // of pages to go back through. Not dismissTo: on the web it walks the
    // browser history back, and after a browser Back it walked off the start
    // of it, onto a blank page.
    if (router.canDismiss()) router.dismissAll();
    router.replace((tab.href ?? tab.route) as never);
  };

  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist" testID={testID}>
      {tabs.map((t) => {
        const on = active === t.key;
        return (
          <Pressable key={t.key} onPress={() => open(t)} style={s.tab} accessibilityRole="tab"
            accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={t.label} testID={`${idPrefix}-${t.key}`}>
            <View style={[s.tabPill, on && { backgroundColor: look.soft }]}>
              <Glyph name={t.glyph} size={21} color={on ? look.brand : C.muted} />
              <Text style={[s.tabLabel, { color: on ? look.ink : C.muted }, on && s.tabOn]} numberOfLines={1}>{t.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Page and content styles shared by the screens. */
export const screen = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.page },
  content: { paddingBottom: 28 },
  body: { paddingHorizontal: 16, gap: 12 },
});

export const text = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '700', color: C.ink },
  strong: { fontSize: 15, fontWeight: '700', color: C.ink },
  body: { fontSize: 14, lineHeight: 20, color: C.text2 },
  small: { fontSize: 13, lineHeight: 18, color: C.muted },
});

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
  panel: {
    backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 14,
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(30,35,80,0.06)' },
      default: { shadowColor: '#1E2350', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
    }),
  },
  toneRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: C.ink },
  rowDetail: { fontSize: 13.5, lineHeight: 19, color: C.text2, marginTop: 1 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '800' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  headingText: { flex: 1, fontSize: 17, fontWeight: '800', color: C.ink },
  link: { fontSize: 14, fontWeight: '700' },
  segment: { flexDirection: 'row', backgroundColor: C.segment, borderRadius: 999, padding: 4 },
  // Sized by its words first, so "Challenges" stays whole on a narrow phone.
  option: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  optionText: { fontSize: 14, fontWeight: '600', color: C.text2 },
  optionOn: { color: C.white, fontWeight: '700' },
  discRing: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  discLevel: { fontSize: 16, fontWeight: '800', color: C.white },
  discName: { fontSize: 10, fontWeight: '600', color: C.white },
  empty: { paddingVertical: 16, paddingHorizontal: 24, maxHeight: 100 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  headerButton: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 7, right: 7, width: 10, height: 10, borderRadius: 5, backgroundColor: TONES.coral.solid, borderWidth: 1.5, borderColor: C.white },
  plain: { backgroundColor: C.card, paddingHorizontal: 16, paddingBottom: 14 },
  back: { width: 36, height: 36, marginLeft: -8, justifyContent: 'center', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  eyebrow: { fontSize: 14, fontWeight: '600', color: C.muted },
  title: { fontSize: 29, lineHeight: 36, fontWeight: '800', color: C.ink },
  subtitle: { fontSize: 14, lineHeight: 20, color: C.muted, marginTop: 2 },
  curved: { paddingHorizontal: 16, paddingBottom: 34, overflow: 'hidden' },
  bubbleBig: { position: 'absolute', top: 0, right: -50, width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(255,255,255,0.06)' },
  bubbleSmall: { position: 'absolute', bottom: -20, left: -20, width: 124, height: 124, borderRadius: 62, backgroundColor: 'rgba(255,255,255,0.05)' },
  bar: { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.rule, paddingTop: 7, paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: 'center' },
  tabPill: { minWidth: 72, minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 6 },
  tabLabel: { fontSize: 12, fontWeight: '600' },
  tabOn: { fontWeight: '700' },
});
