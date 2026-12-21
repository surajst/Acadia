import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useProfilePhoto } from '@/context/ProfilePhotoContext';
import { useTheme, type Theme } from '@/context/ThemeContext';
import Avatar from '../ui/Avatar';
import { Bar } from './parts';

/**
 * The top of a school student's Home: who, what day, their level and the
 * points they can spend. About a third of the height of the gradient header
 * it replaces, which pushed the day's work below the fold on a small phone.
 *
 * XP and points are kept apart on purpose. XP is everything earned and only
 * goes up -- the level is worked out from it. Points are what is left to spend
 * in the school store. The bar shows XP; the chip shows points.
 */
export default function StudentTopBar({ firstName, level, levelProgress, xpToNextLevel, schoolPoints }: {
  firstName?: string | null;
  level: number;
  levelProgress: number;
  xpToNextLevel: number;
  schoolPoints: number;
}) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { photoUri } = useProfilePhoto();
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <View style={[s.wrap, { paddingTop: insets.top + 12 }]} testID="student-top-bar">
      <View style={s.row}>
        <Pressable onPress={() => router.push('/profile' as never)} accessibilityRole="button"
          accessibilityLabel="Your profile" testID="top-profile">
          <Avatar uri={photoUri} initial={firstName ?? ''} size={44} />
        </Pressable>
        <View style={s.hello}>
          <Text style={s.name} numberOfLines={1}>Hello, {firstName || 'there'}</Text>
          <Text style={s.date} numberOfLines={1}>{date}</Text>
        </View>
        <Pressable onPress={() => router.push('/settings' as never)} accessibilityRole="button"
          accessibilityLabel="Settings" testID="top-settings" style={s.iconButton} hitSlop={6}>
          <SymbolView name={{ ios: 'gearshape', android: 'settings', web: 'settings' }} size={22} tintColor={T.text2} />
        </Pressable>
      </View>

      <View style={s.row}>
        <View style={s.level} accessibilityLabel={`Scholar Level ${level}. ${xpToNextLevel} XP to level ${level + 1}.`} testID="top-level">
          <View style={s.levelText}>
            <Text style={s.levelName} numberOfLines={1}>Level {level}</Text>
            <Text style={s.levelNext} numberOfLines={1}>{xpToNextLevel} XP to Level {level + 1}</Text>
          </View>
          <Bar percent={levelProgress} color={T.success} />
        </View>
        <Pressable onPress={() => router.push('/rewards' as never)} accessibilityRole="button"
          accessibilityLabel={`${schoolPoints} school points to spend`} testID="top-points" style={s.points}>
          <Text style={s.pointsValue} numberOfLines={1}>{schoolPoints}</Text>
          <Text style={s.pointsLabel} numberOfLines={1}>points</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingBottom: 12, gap: 12, backgroundColor: T.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { flex: 1, minWidth: 0 },
  name: { ...T.type.title, color: T.text },
  date: { ...T.type.caption, color: T.text3 },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: T.surface, borderWidth: 1, borderColor: T.line },
  level: { flex: 1, minWidth: 0, gap: 6 },
  levelText: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  levelName: { ...T.type.label, color: T.text },
  levelNext: { ...T.type.caption, color: T.text3, flexShrink: 1 },
  points: { flexDirection: 'row', alignItems: 'baseline', gap: 4, backgroundColor: '#FFF6DD', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#F3DFA2' },
  pointsValue: { fontSize: 15, fontWeight: '800', color: '#6B4E00', fontVariant: ['tabular-nums'] },
  pointsLabel: { fontSize: 12, fontWeight: '600', color: '#6B4E00' },
});
