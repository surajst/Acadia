import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme, type Theme } from '@/context/ThemeContext';

/**
 * The building blocks of the student's four tabs. One card, one row, one
 * section title, so every tab has the same spacing, corners and type -- the
 * old home mixed big gradient tiles, a wheel and kid-style cards on one page.
 *
 * Text never shares its row with a big picture: a two-column tile with a
 * 52-point emoji left "Attendance" about 70 points of width, so it broke as
 * "Attendanc e". Rows here give the title the full width and cut it with an
 * ellipsis if it ever cannot fit.
 */

export type Icon = SymbolViewProps['name'];

/** A tint for a row's icon square. Soft backgrounds, dark ink. */
export const TINTS = {
  violet: { bg: '#EFEAFE', ink: '#5B3FD0' },
  blue: { bg: '#E6F0FF', ink: '#1F5BD6' },
  green: { bg: '#E3F6EA', ink: '#167A43' },
  amber: { bg: '#FFF2DB', ink: '#A35A00' },
  rose: { bg: '#FFE7EF', ink: '#B42357' },
  teal: { bg: '#E0F5F2', ink: '#0F6E66' },
  slate: { bg: '#EEF0F4', ink: '#475069' },
} as const;
export type Tint = keyof typeof TINTS;

export function Card({ children, style, onPress, testID, accessibilityLabel }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; testID?: string; accessibilityLabel?: string;
}) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  if (!onPress) return <View style={[s.card, style]} testID={testID}>{children}</View>;
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function SectionTitle({ title, action, onAction, testID }: {
  title: string; action?: string; onAction?: () => void; testID?: string;
}) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  return (
    <View style={s.sectionRow}>
      <Text style={s.section} accessibilityRole="header" numberOfLines={1}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="link" testID={testID}>
          <Text style={s.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A square with an icon in it. */
export function IconBox({ icon, tint = 'slate', size = 40 }: { icon: Icon; tint?: Tint; size?: number }) {
  const t = TINTS[tint];
  return (
    <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}>
      <SymbolView name={icon} size={Math.round(size * 0.5)} tintColor={t.ink} />
    </View>
  );
}

/**
 * One destination: icon, name, a line about it, and a chevron. Rows go in a
 * {@link RowGroup}, which draws the card and the lines between them.
 */
export function NavRow({ icon, tint, title, titleLines = 1, caption, badge = 0, trailing, onPress, testID }: {
  icon: Icon; tint?: Tint; title: string; caption?: string | null;
  /**
   * Lines the title may take. One by default; two where a button beside it
   * leaves little room and the title is a chapter name worth reading whole.
   * Two lines wrap at a space; it is a single word too long for one line that
   * breaks mid-word, which a title here never is.
   */
  titleLines?: 1 | 2;
  /** A count of things waiting; 0 hides it. */
  badge?: number;
  /** Replaces the chevron, e.g. a button. */
  trailing?: ReactNode;
  onPress?: () => void; testID?: string;
}) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const body = (
    <>
      <IconBox icon={icon} tint={tint} />
      <View style={s.rowText}>
        <Text style={s.rowTitle} numberOfLines={titleLines}>{title}</Text>
        {caption ? <Text style={s.rowCaption} numberOfLines={2}>{caption}</Text> : null}
      </View>
      {badge > 0 ? (
        <View style={s.badge} accessibilityLabel={`${badge} waiting`}><Text style={s.badgeText}>{badge > 99 ? '99+' : badge}</Text></View>
      ) : null}
      {trailing ?? (onPress ? <Text style={s.chevron} accessibilityElementsHidden>›</Text> : null)}
    </>
  );
  if (!onPress) return <View style={s.row} testID={testID}>{body}</View>;
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="button"
      accessibilityLabel={[title, caption, badge ? `${badge} waiting` : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: T.surface2 }]}>
      {body}
    </Pressable>
  );
}

/** A card holding rows, with a hairline between each. */
export function RowGroup({ children, testID }: { children: ReactNode; testID?: string }) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={[s.card, { padding: 0, overflow: 'hidden' }]} testID={testID}>
      {items.map((child, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: T.line } : null}>{child}</View>
      ))}
    </View>
  );
}

/** A number with a label under it, for the small figures on a card. */
export function Figure({ value, label, testID }: { value: string; label: string; testID?: string }) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  return (
    <View style={s.figure} testID={testID}>
      <Text style={s.figureValue} numberOfLines={1}>{value}</Text>
      <Text style={s.figureLabel} numberOfLines={2}>{label}</Text>
    </View>
  );
}

/** A thin progress bar. */
export function Bar({ percent, color, track }: { percent: number; color: string; track?: string }) {
  const T = useTheme();
  const pct = Math.max(0, Math.min(100, percent));
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: track ?? T.track, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color, borderRadius: 3 }} />
    </View>
  );
}

/** A small, solid button. */
export function SmallButton({ label, onPress, busy, disabled, testID, accessibilityLabel }: {
  label: string; onPress: () => void; busy?: boolean; disabled?: boolean; testID?: string; accessibilityLabel?: string;
}) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} testID={testID} accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ busy: !!busy, disabled: !!(disabled || busy) }}
      style={({ pressed }) => [s.button, (pressed || busy) && { opacity: 0.75 }, disabled && { opacity: 0.5 }]}>
      <Text style={s.buttonText} numberOfLines={1}>{busy ? 'Opening…' : label}</Text>
    </Pressable>
  );
}

/** A tab's title bar: the name of the tab, and room for the status bar. */
export function TabTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.tabTitle, { paddingTop: insets.top + 14 }]}>
      <Text style={s.tabTitleText} accessibilityRole="header" numberOfLines={1}>{title}</Text>
      {subtitle ? <Text style={s.tabSubtitle} numberOfLines={2}>{subtitle}</Text> : null}
    </View>
  );
}

/** A line that says there is nothing here yet, kept short (AGENTS.md empty-state rule). */
export function EmptyLine({ title, subtitle, testID }: { title: string; subtitle?: string; testID?: string }) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  return (
    <View style={[s.card, s.empty]} testID={testID}>
      <Text style={s.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={s.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

export const studentPage = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg },
  body: { paddingHorizontal: 16, paddingBottom: 28, gap: 12 },
  gap: { height: 8 },
});

const makeStyles = (T: Theme) => StyleSheet.create({
  card: { ...T.card, borderColor: T.line, padding: 16 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  section: { ...T.type.overline, color: T.text3, textTransform: 'uppercase', flexShrink: 1 },
  sectionAction: { ...T.type.label, color: T.infoInk },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { ...T.type.heading, color: T.text },
  rowCaption: { ...T.type.caption, color: T.text3, marginTop: 1 },
  chevron: { fontSize: 22, color: T.text3, marginLeft: 2 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: T.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  figure: { flex: 1, minWidth: 0 },
  figureValue: { ...T.type.title, color: T.text, fontVariant: ['tabular-nums'] },
  figureLabel: { ...T.type.caption, color: T.text3 },
  button: { backgroundColor: T.brand, borderRadius: 999, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: T.onBrand, fontSize: 14, fontWeight: '700' },
  tabTitle: { paddingHorizontal: 16, paddingBottom: 6 },
  tabTitleText: { ...T.type.display, color: T.text },
  tabSubtitle: { ...T.type.body, color: T.text3, marginTop: 2 },
  empty: { paddingVertical: 14, paddingHorizontal: 16 },
  emptyTitle: { ...T.type.label, color: T.text2 },
  emptySub: { ...T.type.caption, color: T.text3, marginTop: 2 },
});
