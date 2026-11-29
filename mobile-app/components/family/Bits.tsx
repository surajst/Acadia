import { type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../../context/ThemeContext';
import type { AchievementBadge as Badge, StoreItem } from '../../services/api';
import { Bouncy, FillBar } from '../fun/Motion';

/** Shared pieces for the family screens: section titles, cards, tiles. */

export const STORE_EMOJIS = ['🎁', '🍦', '🍕', '🎮', '📺', '🧸', '🧱', '🎨', '📚', '⚽', '🚲', '🎬', '🏊', '🍫', '🎧', '🛝', '🐶', '✈️'];

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const T = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
      <Text style={{ fontSize: 13, fontWeight: '800', letterSpacing: 1, color: T.text3 }} accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      {action && onAction ? (
        <Text onPress={onAction} style={{ fontSize: 13.5, fontWeight: '700', color: T.brand }} accessibilityRole="link">
          {action}
        </Text>
      ) : null}
    </View>
  );
}

export function Card({ children, style, tone = 'plain', testID }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'plain' | 'quest' | 'success' | 'brand'; testID?: string;
}) {
  const T = useTheme();
  const tones = {
    plain: { backgroundColor: T.surface, borderColor: T.line },
    quest: { backgroundColor: T.quest50, borderColor: T.quest200 },
    success: { backgroundColor: T.success50, borderColor: T.success200 },
    brand: { backgroundColor: T.brand50, borderColor: T.brand100 },
  } as const;
  return (
    <View testID={testID} style={[{ borderRadius: 20, borderWidth: 1, padding: 16 }, tones[tone], style]}>
      {children}
    </View>
  );
}

export function StatTile({ emoji, value, label }: { emoji: string; value: string | number; label: string }) {
  const T = useTheme();
  return (
    <View style={[st.stat, { backgroundColor: T.surface, borderColor: T.line }]}>
      <Text style={st.statEmoji}>{emoji}</Text>
      <Text style={[st.statValue, { color: T.text }]}>{value}</Text>
      <Text style={[st.statLabel, { color: T.text3 }]}>{label}</Text>
    </View>
  );
}

export function BadgeTile({ badge }: { badge: Badge }) {
  const T = useTheme();
  const pct = (badge.progress / Math.max(1, badge.target)) * 100;
  return (
    <View
      style={[st.badge, { backgroundColor: badge.unlocked ? T.quest50 : T.surface2, borderColor: badge.unlocked ? T.quest200 : T.line }]}
      accessibilityLabel={`${badge.title}: ${badge.unlocked ? 'unlocked' : `${badge.progress} of ${badge.target}. ${badge.how}`}`}
    >
      <Text style={[st.badgeEmoji, !badge.unlocked && { opacity: 0.35 }]}>{badge.unlocked ? badge.emoji : '🔒'}</Text>
      <Text style={[st.badgeTitle, { color: badge.unlocked ? T.text : T.text3 }]} numberOfLines={1}>{badge.title}</Text>
      {badge.unlocked ? (
        <Text style={[st.badgeHow, { color: T.text3 }]} numberOfLines={2}>{badge.how}</Text>
      ) : (
        <>
          <FillBar percent={pct} color={T.quest} track={T.track} height={6} style={{ alignSelf: 'stretch', marginTop: 6 }} />
          <Text style={[st.badgeHow, { color: T.text3 }]}>{badge.progress}/{badge.target}</Text>
        </>
      )}
    </View>
  );
}

/** A store tile: big emoji, name, price, and whether it can be bought yet. */
export function StoreTile({ item, onPress, width = 132, isGoal }: {
  item: StoreItem; onPress?: () => void; width?: number; isGoal?: boolean;
}) {
  const T = useTheme();
  return (
    <Bouncy onPress={onPress} style={[st.tile, { width, backgroundColor: T.surface, borderColor: item.affordable ? T.success200 : T.line }]}
      accessibilityLabel={`${item.title}, ${item.xpCost} XP${item.affordable ? ', you can buy this' : `, ${item.needed} XP to go`}`}>
      {isGoal ? <Text style={[st.goalPin, { backgroundColor: T.quest, color: T.questInk }]}>GOAL</Text> : null}
      <Text style={st.tileEmoji}>{item.emoji}</Text>
      <Text style={[st.tileTitle, { color: T.text }]} numberOfLines={2}>{item.title}</Text>
      <Text style={[st.tilePrice, { color: item.affordable ? T.successInk : T.text2 }]}>🪙 {item.xpCost}</Text>
      {!item.affordable && item.needed > 0 ? (
        <Text style={[st.tileNeed, { color: T.text3 }]}>{item.needed} to go</Text>
      ) : (
        <Text style={[st.tileNeed, { color: T.successInk }]}>Ready!</Text>
      )}
    </Bouncy>
  );
}

const st = StyleSheet.create({
  stat: { flex: 1, minWidth: 96, borderRadius: 16, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center' },
  statEmoji: { fontSize: 22 },
  statValue: { fontSize: 20, fontWeight: '800', marginTop: 4 },
  statLabel: { fontSize: 12, fontWeight: '600', marginTop: 2, textAlign: 'center' },
  badge: { width: '31%', minWidth: 96, flexGrow: 1, borderRadius: 16, borderWidth: 1, padding: 10, alignItems: 'center' },
  badgeEmoji: { fontSize: 30 },
  badgeTitle: { fontSize: 13, fontWeight: '700', marginTop: 4, textAlign: 'center' },
  badgeHow: { fontSize: 11.5, lineHeight: 15, marginTop: 3, textAlign: 'center' },
  tile: { borderRadius: 18, borderWidth: 1.5, padding: 12, alignItems: 'center', gap: 2 },
  tileEmoji: { fontSize: 38, marginVertical: 4 },
  tileTitle: { fontSize: 13.5, fontWeight: '700', textAlign: 'center', minHeight: 36 },
  tilePrice: { fontSize: 14, fontWeight: '800', marginTop: 4 },
  tileNeed: { fontSize: 12, fontWeight: '600' },
  goalPin: { position: 'absolute', top: 8, right: 8, fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
});
