import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useThemePicker } from '../../context/ThemeContext';
import { Float } from '../fun/Motion';
import { kidPalette } from './kidTheme';

let nextId = 0;

/** A soft cartoon cloud, drawn rather than a picture so it is sharp at any size. */
function Cloud({ width, opacity = 0.9 }: { width: number; opacity?: number }) {
  return (
    <Svg width={width} height={width * 0.5} viewBox="0 0 100 50">
      <Path d="M18 44 C4 44 2 28 14 25 C12 12 30 6 38 16 C44 2 70 4 70 20 C84 16 98 28 88 40 C86 43 84 44 80 44 Z"
        fill="#FFFFFF" opacity={opacity} />
    </Svg>
  );
}

/** A four-point twinkle. */
function Sparkle({ size, opacity = 0.9 }: { size: number; opacity?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Path d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0 Z" fill="#FFFFFF" opacity={opacity} />
    </Svg>
  );
}

/**
 * The top of every kid screen: a gradient sky in the kid's own colours, with
 * drifting clouds, a few twinkles and rolling hills along the bottom edge.
 * Content goes on top; the sky only decorates and is hidden from screen readers.
 */
export default function Sky({ children, style, hills = true, minHeight, calm = false }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; hills?: boolean; minHeight?: number;
  /** The grown-ups' version: the same colours, without clouds, hills or twinkles. */
  calm?: boolean;
}) {
  const { paletteId } = useThemePicker();
  const p = kidPalette(paletteId);
  const [id] = useState(() => `kidsky${++nextId}`);

  return (
    <View style={[s.wrap, minHeight ? { minHeight } : null, style]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0.35" y2="1">
              <Stop offset="0" stopColor={p.sky[0]} />
              <Stop offset="0.6" stopColor={p.sky[1]} />
              <Stop offset="1" stopColor={p.sky[2]} />
            </LinearGradient>
          </Defs>
          <Path d="M0 0 H400 V300 H0 Z" fill={`url(#${id})`} />
          <Circle cx="350" cy="40" r="70" fill="#FFFFFF" opacity={0.07} />
          <Circle cx="40" cy="250" r="90" fill="#FFFFFF" opacity={0.05} />
          {hills && !calm ? (
            <>
              <Path d="M0 270 C70 236 130 240 200 262 C270 284 330 250 400 236 V300 H0 Z" fill={p.hills[0]} opacity={0.55} />
              <Path d="M0 286 C90 262 170 270 240 284 C300 296 350 280 400 272 V300 H0 Z" fill={p.hills[1]} opacity={0.6} />
            </>
          ) : null}
        </Svg>
        {calm ? null : (
          <>
        <Float amount={4} duration={3200} style={[s.abs, { top: '3%', left: '40%' }]}><Cloud width={64} opacity={0.35} /></Float>
        <Float amount={3} duration={4200} style={[s.abs, { bottom: 4, right: '-3%' }]}><Cloud width={70} opacity={0.5} /></Float>
        <Float amount={3} duration={3600} style={[s.abs, { bottom: 0, left: '-4%' }]}><Cloud width={64} opacity={0.4} /></Float>
        <View style={[s.abs, { top: '14%', left: '42%' }]}><Sparkle size={12} /></View>
        <View style={[s.abs, { top: '40%', right: '20%' }]}><Sparkle size={9} opacity={0.7} /></View>
        <View style={[s.abs, { top: '30%', left: '10%' }]}><Sparkle size={7} opacity={0.6} /></View>
          </>
        )}
      </View>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { overflow: 'hidden', borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  abs: { position: 'absolute' },
});
