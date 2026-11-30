import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotion } from './Motion';

const native = Platform.OS !== 'web';

/**
 * Three dots that hop one after another: the "still working" signal for
 * loading screens, friendlier than a bare spinner. With Reduce Motion on they
 * sit still at a gentle fade instead.
 */
export function BouncingDots({ color, size = 10, style }: { color: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [dots] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));

  useEffect(() => {
    if (reduced) return;
    const hop = (v: Animated.Value) => Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 280, easing: Easing.in(Easing.quad), useNativeDriver: native }),
    ]);
    const loop = Animated.loop(Animated.sequence([
      Animated.stagger(140, dots.map(hop)),
      Animated.delay(180),
    ]));
    loop.start();
    return () => loop.stop();
  }, [dots, reduced]);

  return (
    <View style={[{ flexDirection: 'row', gap: size * 0.7, alignItems: 'flex-end', height: size * 2.4 }, style]}
      accessibilityRole="progressbar" accessibilityLabel="Loading">
      {dots.map((v, i) => (
        <Animated.View key={i} style={{
          width: size, height: size, borderRadius: size / 2, backgroundColor: color,
          opacity: reduced ? 0.6 : v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 1.2] }) }],
        }} />
      ))}
    </View>
  );
}

/** A slow, endless "breath" (scale up and back), for a logo on a loading screen. */
export function Breathe({ children, style, amount = 0.06, duration = 1100 }: {
  children: React.ReactNode; style?: StyleProp<ViewStyle>; amount?: number; duration?: number;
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
    <Animated.View style={[style, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + amount] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * A grey placeholder block that softly pulses, standing in for content that is
 * on its way (a "skeleton"), so the screen already has its shape.
 */
export function Shimmer({ style }: { style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, reduced]);
  return (
    <Animated.View style={[{ backgroundColor: '#E7E3F5', borderRadius: 12 },
      style, { opacity: reduced ? 0.8 : v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }]} />
  );
}
