import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';

import { tap } from '../../utils/feedback';

/**
 * Small animation building blocks for the family screens, on React Native's
 * own Animated (so they behave the same on the web build and on phones).
 *
 * Every one of them respects the system's Reduce Motion setting: the end state
 * appears at once instead of being animated into.
 */

const native = Platform.OS !== 'web';

/** Whether the person has asked the system for less motion. Starts false and updates. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((r) => { if (alive) setReduced(!!r); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (r: boolean) => setReduced(!!r));
    return () => { alive = false; sub?.remove?.(); };
  }, []);
  return reduced;
}

/** Fades and slides its children up into place, after `delay` ms. */
export function FadeIn({ children, delay = 0, style, distance = 14 }: {
  children: ReactNode; delay?: number; style?: StyleProp<ViewStyle>; distance?: number;
}) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) { v.setValue(1); return; }
    const a = Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native });
    a.start();
    return () => a.stop();
  }, [v, delay, reduced]);
  return (
    <Animated.View style={[style, {
      opacity: v,
      transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
    }]}>
      {children}
    </Animated.View>
  );
}

/** A button that squashes a little when pressed, with a tap sound. */
export function Bouncy({ children, onPress, style, disabled, sound = true, accessibilityLabel, testID }: {
  children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; disabled?: boolean;
  sound?: boolean; accessibilityLabel?: string; testID?: string;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (value: number) => Animated.spring(scale, { toValue: value, useNativeDriver: native, speed: 40, bounciness: 10 }).start();
  return (
    <Pressable
      onPress={() => { if (sound) tap(); onPress?.(); }}
      onPressIn={() => to(0.94)}
      onPressOut={() => to(1)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
    >
      <Animated.View style={[style, { transform: [{ scale }] }, disabled ? { opacity: 0.5 } : null]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

/** A number that counts up (or down) to its value. */
export function CountUp({ value, style, prefix = '', suffix = '', duration = 700 }: {
  value: number; style?: StyleProp<TextStyle>; prefix?: string; suffix?: string; duration?: number;
}) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (reduced || start === value) { setShown(value); return; }
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduced]);
  return <Text style={style}>{prefix}{shown.toLocaleString('en-IN')}{suffix}</Text>;
}

/** A progress bar that fills to `percent` (0-100). */
export function FillBar({ percent, color, track, height = 10, style }: {
  percent: number; color: string; track: string; height?: number; style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  const clamped = Math.max(0, Math.min(100, percent || 0));
  useEffect(() => {
    if (reduced) { v.setValue(clamped); return; }
    const a = Animated.timing(v, { toValue: clamped, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [v, clamped, reduced]);
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }, style]}
      accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}>
      <Animated.View style={{
        height, borderRadius: height / 2, backgroundColor: color,
        width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
      }} />
    </View>
  );
}

/** A gentle, endless bob: for the streak flame and the goal emoji. */
export function Float({ children, style, amount = 4, duration = 1400 }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; amount?: number; duration?: number;
}) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, duration, reduced]);
  return (
    <Animated.View style={[style, { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -amount] }) }] }]}>
      {children}
    </Animated.View>
  );
}
