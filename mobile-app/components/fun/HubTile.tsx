import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import Emoji3D from '../kid/Emoji3D';
import { K, KF, cardShadow } from '../kid/kidTheme';
import { Bouncy, FillBar, Float, useReducedMotion } from './Motion';

const native = Platform.OS !== 'web';

/** The colour families tiles come in. Text on every one is dark ink, so all read clearly. */
const TONES = {
  purple: { from: '#EFE9FF', to: '#DCCFFF', edge: '#CDBBFF', ink: '#3B2A8F', bar: '#7B4FE8' },
  orange: { from: '#FFF1DC', to: '#FFDDB0', edge: '#F8C98A', ink: '#7A3A00', bar: '#F59E0B' },
  green: { from: '#E3F8EC', to: '#C3EED6', edge: '#A6E3C2', ink: '#0F6A33', bar: '#16A34A' },
  sky: { from: '#E6F0FF', to: '#CCE0FF', edge: '#B5D0FF', ink: '#1E3A8A', bar: '#3B82F6' },
  pink: { from: '#FFE8F1', to: '#FFCFE2', edge: '#FBB6D1', ink: '#8A1C4A', bar: '#EC4899' },
  gold: { from: '#FFF7D6', to: '#FFE99A', edge: '#F5D86A', ink: '#6B4E00', bar: '#D4A106' },
  teal: { from: '#E0F7F4', to: '#BDEDE6', edge: '#9CDFD5', ink: '#0F5E57', bar: '#14B8A6' },
} as const;
export type TileTone = keyof typeof TONES;

let nextId = 0;

/** A red count that gently pulses, so something waiting is hard to miss. */
function Badge({ n }: { n: number }) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native }),
      Animated.delay(600),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, reduced]);
  return (
    <View style={s.badgeWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {reduced ? null : (
        <Animated.View style={[s.badgeRing, {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
        }]} />
      )}
      <View style={s.badge}><Text style={s.badgeText}>{n > 99 ? '99+' : n}</Text></View>
    </View>
  );
}

/**
 * A big, bright tile that stands for a whole section -- "Needs you · 3",
 * "Daily quests · 2 active" -- and opens that section's own screen when tapped.
 * Used in a two-column grid ({@link TileGrid}) to keep a screen short: the
 * details live one tap away instead of in one long scroll.
 */
export default function HubTile({ emoji, title, value, caption, tone = 'purple', badge = 0, progress, wide, onPress, testID, accessibilityLabel, footer }: {
  emoji: string; title: string; value?: string | number; caption?: string; tone?: TileTone;
  /** A red count for things waiting; 0 hides it. */
  badge?: number;
  /** 0-100: draws a bar along the bottom. */
  progress?: number;
  /** Takes the whole row. */
  wide?: boolean;
  onPress: () => void; testID?: string; accessibilityLabel?: string; footer?: ReactNode;
}) {
  const t = TONES[tone];
  const [id] = useState(() => `tile${++nextId}`);
  const label = accessibilityLabel ?? [title, value, caption].filter((x) => x !== undefined && x !== '').join(', ');
  return (
    // The width goes on a plain outer View: inside Bouncy's Pressable a percentage would be of the button itself.
    <View style={wide ? s.wide : s.half}>
    <Bouncy onPress={onPress} testID={testID} accessibilityLabel={label} style={s.wrap}>
      <View style={[s.tile, cardShadow, { borderColor: t.edge }, wide ? { minHeight: 128 } : null]}>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={t.from} />
                <Stop offset="1" stopColor={t.to} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
            <Circle cx="92" cy="8" r="34" fill="#FFFFFF" opacity={0.35} />
          </Svg>
        </View>

        <View style={s.top}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* One line: in a half tile beside the emoji a title has ~70pt, and two
                lines let a long word break mid-word ("Attendanc e"). Cut with
                an ellipsis instead; the full title is in the tile's label. */}
            <Text style={[s.title, { color: t.ink }]} numberOfLines={1}>{title}</Text>
            {value !== undefined && value !== '' ? <Text style={[s.value, wide ? null : s.valueHalf, { color: K.ink }]} numberOfLines={2}>{value}</Text> : null}
          </View>
          <Float amount={4} duration={1700 + (nextId % 5) * 230}>
            <Emoji3D emoji={emoji} size={wide ? 64 : 42} />
          </Float>
        </View>

        {caption ? <Text style={[s.caption, { color: t.ink }]} numberOfLines={2}>{caption}</Text> : null}
        {progress !== undefined ? (
          <FillBar percent={progress} color={t.bar} track="rgba(255,255,255,0.75)" height={8} style={{ marginTop: 8 }} />
        ) : null}
        {footer}
        <View style={[s.open, { backgroundColor: 'rgba(255,255,255,0.7)' }]}>
          <Text style={[s.openText, { color: t.ink }]}>Open ›</Text>
        </View>
        {badge > 0 ? <Badge n={badge} /> : null}
      </View>
    </Bouncy>
    </View>
  );
}

/** Tiles two to a row (a wide tile takes a row of its own). */
export function TileGrid({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.grid, style]}>{children}</View>;
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  wrap: { flexGrow: 1 },
  half: { width: '48.4%' },
  wide: { width: '100%' },
  tile: {
    borderRadius: 26, borderWidth: 1.5, padding: 14, paddingBottom: 12, minHeight: 156, overflow: 'hidden', flexGrow: 1,
    backgroundColor: K.white, justifyContent: 'space-between',
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  title: { fontFamily: KF.black, fontSize: 16 },
  value: { fontFamily: KF.black, fontSize: 26, marginTop: 2 },
  /** Half tiles are narrow: a smaller value that may take two lines rather than be cut off. */
  valueHalf: { fontSize: 21, lineHeight: 25 },
  caption: { fontFamily: KF.bold, fontSize: 12.5, lineHeight: 17, marginTop: 6 },
  open: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 10 },
  openText: { fontFamily: KF.heavy, fontSize: 12 },
  badgeWrap: { position: 'absolute', top: 10, right: 10, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  badgeRing: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: '#DC2626' },
  badge: {
    minWidth: 28, height: 28, borderRadius: 14, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 6, borderWidth: 2, borderColor: K.white,
  },
  badgeText: { fontFamily: KF.black, fontSize: 13, color: K.white },
});
