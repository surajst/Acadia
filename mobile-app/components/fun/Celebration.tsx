import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { levelUp, purchase, success } from '../../utils/feedback';
import { useReducedMotion } from './Motion';

/**
 * Celebrations: a burst of confetti, a card in the middle of the screen, and a
 * sound. Shown for the moments a child (or parent) should feel -- a level
 * reached, a badge unlocked, a quest approved, something bought.
 *
 * Called from anywhere with celebrate({...}); the host is mounted once at the
 * root, like NoticeHost. With Reduce Motion on, the card still appears but
 * nothing flies.
 */

export type CelebrationKind = 'levelup' | 'badge' | 'success' | 'purchase';

export type Celebration = {
  emoji: string;
  title: string;
  subtitle?: string;
  kind?: CelebrationKind;
};

let show: ((c: Celebration) => void) | null = null;
const queue: Celebration[] = [];

export function celebrate(c: Celebration): void {
  if (show) show(c);
  else queue.push(c);
}

const COLORS = ['#F5B700', '#FF6B6B', '#4ECDC4', '#7C5CFF', '#2EC4B6', '#FF9F1C', '#3A86FF', '#FF5DA2'];
const native = Platform.OS !== 'web';

/**
 * A small seeded generator (mulberry32), so the confetti layout is a pure
 * function of the burst number: React may render twice and must get the same
 * pieces both times.
 */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function Confetti({ pieces = 46, seed = 1, onDone }: { pieces?: number; seed?: number; onDone?: () => void }) {
  const { width, height } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  const bits = useMemo(() => {
    const random = seeded(seed * 7919 + pieces);
    return Array.from({ length: pieces }, (_, i) => ({
    key: i,
    color: COLORS[i % COLORS.length],
    // Burst out from the centre, then fall.
    dx: (random() - 0.5) * width * 1.1,
    peak: -(80 + random() * height * 0.25),
    fall: height * (0.45 + random() * 0.35),
    spin: (random() > 0.5 ? 1 : -1) * (360 + random() * 540),
    w: 6 + random() * 6,
    h: 8 + random() * 8,
    round: random() > 0.7,
  }));
  }, [pieces, seed, width, height]);

  useEffect(() => {
    const a = Animated.timing(progress, { toValue: 1, duration: 1900, easing: Easing.linear, useNativeDriver: native });
    a.start(() => onDone?.());
    return () => a.stop();
  }, [progress, onDone]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      {bits.map((b) => (
        <Animated.View
          key={b.key}
          style={{
            position: 'absolute',
            width: b.w, height: b.round ? b.w : b.h, borderRadius: b.round ? b.w / 2 : 2,
            backgroundColor: b.color,
            opacity: progress.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, b.dx] }) },
              { translateY: progress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, b.peak, b.fall] }) },
              { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${b.spin}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

export default function CelebrationHost() {
  const reduced = useReducedMotion();
  const [current, setCurrent] = useState<Celebration | null>(null);
  const [burst, setBurst] = useState(0);
  const [scale] = useState(() => new Animated.Value(0));

  useEffect(() => {
    show = (c) => {
      setCurrent(c);
      setBurst((n) => n + 1);
      const k = c.kind ?? 'success';
      if (k === 'levelup' || k === 'badge') levelUp();
      else if (k === 'purchase') purchase();
      else success();
    };
    const pending = queue.splice(0);
    if (pending.length) show(pending[0]);
    return () => { show = null; };
  }, []);

  useEffect(() => {
    if (!current) return;
    scale.setValue(reduced ? 1 : 0.6);
    if (!reduced) Animated.spring(scale, { toValue: 1, useNativeDriver: native, friction: 5, tension: 120 }).start();
    const t = setTimeout(() => setCurrent(null), 3600);
    return () => clearTimeout(t);
  }, [current, burst, reduced, scale]);

  if (!current) return null;

  return (
    <Pressable style={[StyleSheet.absoluteFill, s.scrim]} onPress={() => setCurrent(null)}
      accessibilityRole="alert" accessibilityLabel={`${current.title}. ${current.subtitle ?? ''}`} testID="celebration">
      {!reduced && <Confetti key={burst} seed={burst} />}
      <Animated.View style={[s.card, { transform: [{ scale }] }]}>
        <Text style={s.emoji}>{current.emoji}</Text>
        <Text style={s.title}>{current.title}</Text>
        {current.subtitle ? <Text style={s.subtitle}>{current.subtitle}</Text> : null}
        <Text style={s.hint}>Tap to continue</Text>
      </Animated.View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(16, 14, 24, 0.45)', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  card: {
    backgroundColor: '#FFFDF7', borderRadius: 28, paddingVertical: 28, paddingHorizontal: 32,
    alignItems: 'center', maxWidth: 320, marginHorizontal: 24,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12,
  },
  emoji: { fontSize: 64, marginBottom: 6 },
  title: { fontSize: 24, fontWeight: '800', color: '#1B1A22', textAlign: 'center' },
  subtitle: { fontSize: 15, lineHeight: 21, color: '#4A4656', textAlign: 'center', marginTop: 6 },
  hint: { fontSize: 12, color: '#6E6A78', marginTop: 16 },
});
