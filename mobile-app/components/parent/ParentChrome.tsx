import { useAuth } from '@/context/AuthContext';
import { type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getFamilyChildren, type ChildCard } from '../../services/api';
import { FAMILY_CHILDREN, useCached } from '../../utils/cache';
import { Bouncy, FadeIn } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidScreen, KidTabBar, SkyButton, useKidPalette, type TabDef } from '../kid/KidChrome';
import KidLoader from '../kid/KidLoader';
import { K, KF } from '../kid/kidTheme';
import Sky from '../kid/Sky';

/**
 * The parent side of a family account, in the same family as the kids'
 * screens -- rounded type, 3D pictures, soft white cards, a tab bar along the
 * bottom -- but calmer: a plain sky in the parent's colour with no clouds or
 * hills, smaller pictures, and fewer animations.
 */

const PARENT_TABS: TabDef[] = [
  { key: 'home',     label: 'Home',     route: '/',           icon: { ios: 'house.fill', android: 'home', web: 'home' } },
  { key: 'quests',   label: 'Quests',   route: '/home-tasks', icon: { ios: 'checklist', android: 'checklist', web: 'checklist' } },
  { key: 'store',    label: 'Store',    route: '/store',      icon: { ios: 'gift.fill', android: 'redeem', web: 'redeem' } },
  { key: 'helped',   label: 'Helped',   route: '/volunteer',  icon: { ios: 'hand.raised.fill', android: 'volunteer_activism', web: 'volunteer_activism' } },
  { key: 'children', label: 'Children', route: '/family',     icon: { ios: 'person.2.fill', android: 'group', web: 'group' } },
];

/** On a school account the school manages the children, so that tab is their homework instead. */
const SCHOOL_PARENT_TABS: TabDef[] = PARENT_TABS.map((t) => (t.key === 'children'
  ? { key: 'homework', label: 'Homework', route: '/homework', icon: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' } }
  : t));

export function ParentTabBar() {
  const { accountType } = useAuth();
  return <KidTabBar tabs={accountType === 'FAMILY' ? PARENT_TABS : SCHOOL_PARENT_TABS} idPrefix="parent-tab" />;
}

const LOADING_LINES = ['Loading your family…', 'Checking what’s new…', 'Almost there…'];
const LOADING_PICTURES = ['🏠', '⭐', '🎁'];

/** A parent screen: no grown-up header bar, the parent's tab bar, a calm first-load screen. */
export function ParentScreen({ children, onRefresh, refreshing, loading, error, tabs = true }: {
  children: ReactNode; onRefresh?: () => void; refreshing?: boolean; loading?: boolean; error?: string; tabs?: boolean;
}) {
  return (
    <KidScreen onRefresh={onRefresh} refreshing={refreshing} loading={loading} error={error} tabs={tabs}
      tabBar={<ParentTabBar />}
      loader={<KidLoader calm error={error} lines={LOADING_LINES} pictures={LOADING_PICTURES} />}>
      {children}
    </KidScreen>
  );
}

/** The calm sky header: an eyebrow line, a title, a line under it, and room for more. */
export function ParentHero({ eyebrow, title, subtitle, emoji, right, children, onBack }: {
  eyebrow?: string; title: string; subtitle?: string; emoji?: string; right?: ReactNode; children?: ReactNode;
  /** Shows a back button: for detail pages opened from another screen. */
  onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Sky calm style={{ paddingTop: insets.top + 18, paddingHorizontal: 20, paddingBottom: 30 }}>
      {onBack ? (
        <View style={{ marginBottom: 12, alignSelf: 'flex-start' }}>
          <SkyButton icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} label="Back" onPress={onBack} />
        </View>
      ) : null}
      <View style={s.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {eyebrow ? <Text style={s.eyebrow}>{eyebrow}</Text> : null}
          <Text style={s.title} accessibilityRole="header" numberOfLines={2}>{title}</Text>
          {subtitle ? <Text style={s.sub}>{subtitle}</Text> : null}
        </View>
        {right}
        {emoji ? <Emoji3D emoji={emoji} size={56} /> : null}
      </View>
      {children}
    </Sky>
  );
}

/** A small frosted number on the sky: "3 / waiting for you". */
export function HeroStat({ value, label, onPress, testID }: { value: string | number; label: string; onPress?: () => void; testID?: string }) {
  const body = (
    <>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel} numberOfLines={1}>{label}</Text>
    </>
  );
  return onPress
    ? <Bouncy onPress={onPress} accessibilityLabel={`${value} ${label}`} style={s.stat} testID={testID}>{body}</Bouncy>
    : <View style={s.stat} accessibilityLabel={`${value} ${label}`} testID={testID}>{body}</View>;
}

/** The family's children, shared by every parent screen (and refreshed behind them). */
export function useFamilyChildren() {
  const { data, refresh, error } = useCached<ChildCard[]>(FAMILY_CHILDREN, getFamilyChildren as unknown as () => Promise<ChildCard[]>);
  return { children: data ?? (error ? [] : null), refresh, error };
}

type PickerChild = { id: string; firstName: string; avatar?: string };

/**
 * Who a screen is about: one round chip per child (their avatar and name), and
 * optionally "Everyone". Shown only when there is a choice to make.
 */
export function ChildPicker({ kids, value, onChange, allowAll = false, style, counts }: {
  kids: PickerChild[]; value: string | null; onChange: (id: string | null) => void; allowAll?: boolean;
  style?: object;
  /** A number per child to show on their chip: what is waiting for the parent on this screen. */
  counts?: (childId: string) => number;
}) {
  const p = useKidPalette();
  if (kids.length < 2 && !allowAll) return null;
  const chip = (id: string | null, label: string, avatar: string, count = 0) => {
    const on = value === id;
    return (
      <Bouncy key={id ?? 'all'} onPress={() => onChange(id)} sound={false} testID={`pick-child-${label}`}
        accessibilityLabel={on ? `${label}, selected` : label}
        style={[s.chip, on ? { backgroundColor: p.accent, borderColor: p.accent } : null]}>
        <Emoji3D emoji={avatar} size={22} />
        <Text style={[s.chipText, { color: on ? K.white : K.text2 }]}>{label}</Text>
        {count > 0 ? <Text style={s.count}>{count}</Text> : null}
      </Bouncy>
    );
  };
  return (
    <FadeIn style={style}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2, paddingHorizontal: 2 }}>
        {allowAll && kids.length > 1 ? chip(null, 'Everyone', '🙌') : null}
        {kids.map((c) => chip(c.id, c.firstName, c.avatar ?? '🦊', counts?.(c.id) ?? 0))}
      </ScrollView>
    </FadeIn>
  );
}

/** A small rounded label: "✅ Approve", "Studies". */
export function Pill({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'accent' | 'green' | 'orange' }) {
  const p = useKidPalette();
  const c = tone === 'accent' ? { bg: p.accentSoft, fg: p.accentInk }
    : tone === 'green' ? { bg: K.mint, fg: K.greenInk }
    : tone === 'orange' ? { bg: K.cream, fg: K.orangeInk }
    : { bg: K.bg, fg: K.text2 };
  return <Text style={[s.pill, { backgroundColor: c.bg, color: c.fg }]}>{text}</Text>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  eyebrow: { fontFamily: KF.bold, fontSize: 14, color: K.whiteSoft },
  title: { fontFamily: KF.black, fontSize: 26, color: K.white },
  sub: { fontFamily: KF.bold, fontSize: 14, lineHeight: 20, color: K.whiteSoft, marginTop: 4 },
  stat: {
    flex: 1, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center',
    backgroundColor: K.glass, borderWidth: 1, borderColor: K.glassLine,
  },
  statValue: { fontFamily: KF.black, fontSize: 22, color: K.white },
  statLabel: { fontFamily: KF.bold, fontSize: 11.5, color: K.whiteSoft },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12,
    borderRadius: 999, backgroundColor: K.white, borderWidth: 1.5, borderColor: K.line,
  },
  chipText: { fontFamily: KF.heavy, fontSize: 14 },
  count: {
    fontFamily: KF.black, fontSize: 11.5, color: K.white, backgroundColor: '#C2410C', minWidth: 20, textAlign: 'center',
    borderRadius: 10, paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden',
  },
  pill: {
    fontFamily: KF.heavy, fontSize: 12, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999,
    overflow: 'hidden', alignSelf: 'flex-start',
  },
});
