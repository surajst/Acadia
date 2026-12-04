import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { Bouncy } from '../fun/Motion';
import { KF } from '../kid/kidTheme';

/** A school account's two sides: what school sets, and what home sets. */
export type Space = 'school' | 'home';

const KEY = 'acadia-space';
let current: Space = 'school';
let loaded = false;
const listeners = new Set<(s: Space) => void>();

function set(next: Space) {
  current = next;
  listeners.forEach((l) => l(next));
  AsyncStorage.setItem(KEY, next).catch(() => {});
}

/**
 * Which side a school student or parent is looking at. Remembered on the
 * device, and shared by every screen, so the tab bar and home agree.
 */
export function useSpace(): [Space, (s: Space) => void] {
  const [space, setSpace] = useState<Space>(current);
  useEffect(() => {
    listeners.add(setSpace);
    if (!loaded) {
      loaded = true;
      AsyncStorage.getItem(KEY).then((v) => { if (v === 'home' || v === 'school') set(v); }).catch(() => {});
    }
    return () => { listeners.delete(setSpace); };
  }, []);
  return [space, set];
}

/** True for a school's student or parent: the accounts with both sides. */
export function useHasTwoSpaces(): boolean {
  const { accountType, userRole } = useAuth();
  return accountType !== 'FAMILY' && (userRole === 'STUDENT' || userRole === 'PARENT');
}

/**
 * The 🏫 School / 🏠 Home switch at the top of a school account's home.
 * `onSky` draws it in glass for the kid sky; otherwise on a light page.
 */
export function SpaceSwitch({ onSky = false }: { onSky?: boolean }) {
  const [space, setSpace] = useSpace();
  const option = (value: Space, emoji: string, label: string) => {
    const on = space === value;
    return (
      // The half-width goes on a plain View: inside Bouncy's Pressable, flex would size to the label.
      <View key={value} style={{ flex: 1 }}>
      <Bouncy onPress={() => setSpace(value)} sound={false} testID={`space-${value}`}
        accessibilityLabel={on ? `${label} side, showing` : `Show the ${label.toLowerCase()} side`}
        style={[s.option, on ? (onSky ? s.onSkyActive : s.active) : null]}>
        <Text style={[s.text, { color: on ? (onSky ? '#3B2A8F' : '#FFFFFF') : onSky ? '#FFFFFF' : '#475569' }]}>
          {emoji}  {label}
        </Text>
      </Bouncy>
      </View>
    );
  };
  return (
    <View style={[s.wrap, onSky ? s.sky : s.light]}>
      {option('school', '🏫', 'School')}
      {option('home', '🏠', 'Home')}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', borderRadius: 999, padding: 4, gap: 4 },
  sky: { backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  light: { backgroundColor: '#EEF0F6' },
  option: { borderRadius: 999, paddingVertical: 9, alignItems: 'center' },
  active: { backgroundColor: '#4F46E5' },
  onSkyActive: { backgroundColor: '#FFFFFF' },
  text: { fontFamily: KF.black, fontSize: 15 },
});
