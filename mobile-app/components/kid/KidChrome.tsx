import { useHasStudentTabs } from '../student/StudentTabBar';
import { useAuth } from '@/context/AuthContext';
import { type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, RefreshControl, ScrollView, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { Stack, usePathname, useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemePicker } from '../../context/ThemeContext';
import { Bouncy, CountUp, FadeIn } from '../fun/Motion';
import Emoji3D from './Emoji3D';
import KidLoader from './KidLoader';
import Sky from './Sky';
import { K, KF, TAB_BAR_SPACE, cardShadow, kidPalette } from './kidTheme';

/** The kid's colours, for screens that need the accent directly. */
export function useKidPalette() {
  const { paletteId } = useThemePicker();
  return kidPalette(paletteId);
}

export type TabDef = { key: string; label: string; route: string; icon: SymbolViewProps['name'] };

const TABS: TabDef[] = [
  { key: 'home',   label: 'Home',   route: '/',          icon: { ios: 'house.fill', android: 'home', web: 'home' } },
  { key: 'quests', label: 'Quests', route: '/quests',    icon: { ios: 'star.fill', android: 'star', web: 'star' } },
  { key: 'helped', label: 'Helped', route: '/volunteer', icon: { ios: 'hand.raised.fill', android: 'volunteer_activism', web: 'volunteer_activism' } },
  { key: 'store',  label: 'Store',  route: '/store',     icon: { ios: 'gift.fill', android: 'redeem', web: 'redeem' } },
  { key: 'badges', label: 'Badges', route: '/profile',   icon: { ios: 'rosette', android: 'workspace_premium', web: 'workspace_premium' } },
];

/**
 * The floating tab bar along the bottom of every kid screen. Switching tabs
 * replaces the screen rather than stacking it, so "back" never walks through
 * every tab the child has tapped.
 */
export function KidTabBar({ tabs: given, idPrefix = 'kid-tab' }: { tabs?: TabDef[]; idPrefix?: string }) {
  const { accountType } = useAuth();
  // A school child's badges live on their own screen: /profile is their school account.
  const tabs = given ?? (accountType === 'FAMILY' ? TABS : TABS.map((t) => (t.key === 'badges' ? { ...t, route: '/kid-badges' } : t)));
  const p = useKidPalette();
  const router = useRouter();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.tabWrap, { bottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
      <View style={[s.tabBar, cardShadow]} accessibilityRole="tablist">
        {tabs.map((t) => {
          const active = t.route === '/' ? path === '/' : path.startsWith(t.route);
          return (
            <View key={t.key} style={{ flex: 1 }}>
            <Bouncy sound={!active} accessibilityLabel={t.label} testID={`${idPrefix}-${t.key}`}
              onPress={() => { if (!active) router.replace(t.route as never); }}
              style={[s.tab, active ? { backgroundColor: p.accent } : null]}>
              <SymbolView name={t.icon} tintColor={active ? K.white : K.text3} size={22} />
              <Text style={[s.tabLabel, { color: active ? K.white : K.text3 }]} numberOfLines={1}>{t.label}</Text>
            </Bouncy>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * A kid screen: no grown-up header bar, the page colour, room for the tab bar,
 * pull to refresh, and the tab bar itself.
 */
export function KidScreen({ children, onRefresh, refreshing = false, loading, error, tabs = true, tabBar, loader }: {
  children: ReactNode; onRefresh?: () => void; refreshing?: boolean; loading?: boolean; error?: string; tabs?: boolean;
  /** Another tab bar (the parent's) in place of the kid's. */
  tabBar?: ReactNode;
  /** Another first-load screen in place of the kid's. */
  loader?: ReactNode;
}) {
  const p = useKidPalette();
  const page = { backgroundColor: p.page ?? K.bg };
  // A school student has the app's own tab bar under every screen (Rewards
  // leads here); a second, floating one on top of it would be two ways out
  // that disagree. Family children keep theirs.
  const studentTabs = useHasStudentTabs();
  if (studentTabs && !tabBar) tabs = false;
  return (
    <View style={[s.page, page]}>
      <Stack.Screen options={{ headerShown: false }} />
      {loading ? (
        loader ?? <KidLoader error={error} />
      ) : (
        <ScrollView style={[s.page, page]} contentContainerStyle={{ paddingBottom: tabs ? TAB_BAR_SPACE : 32 }}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={K.white} /> : undefined}>
          {children}
        </ScrollView>
      )}
      {tabs ? (tabBar ?? <KidTabBar />) : null}
    </View>
  );
}

/** The sky header on the kid's inner screens: a title, a line under it and a big picture. */
export function PageHero({ title, subtitle, emoji, right, children }: {
  title: string; subtitle?: string; emoji?: string; right?: ReactNode; children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Sky style={{ paddingTop: insets.top + 18, paddingHorizontal: 20, paddingBottom: 34 }}>
      <View style={s.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.heroTitle} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={s.heroSub}>{subtitle}</Text> : null}
          {right ? <View style={{ marginTop: 12, flexDirection: 'row' }}>{right}</View> : null}
        </View>
        {emoji ? <FadeIn delay={80}><Emoji3D emoji={emoji} size={84} /></FadeIn> : null}
      </View>
      {children}
    </Sky>
  );
}

/** A frosted coin count, for the sky. */
export function CoinChip({ value, label = 'My Coins' }: { value: number; label?: string }) {
  return (
    <View style={s.coinChip} accessibilityLabel={`${label}: ${value}`}>
      <Emoji3D emoji="🪙" size={26} />
      <View>
        <Text style={s.coinLabel}>{label}</Text>
        <CountUp value={value} style={s.coinValue} />
      </View>
    </View>
  );
}

/** A white card with a soft shadow, or a tinted one. */
export function KidCard({ children, style, tone = 'white', testID }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'white' | 'cream' | 'sky' | 'mint' | 'accent'; testID?: string;
}) {
  const p = useKidPalette();
  const tint = tone === 'cream' ? { backgroundColor: K.cream, borderColor: K.creamLine }
    : tone === 'sky' ? { backgroundColor: K.sky, borderColor: K.skyLine }
    : tone === 'mint' ? { backgroundColor: K.mint, borderColor: K.mintLine }
    : tone === 'accent' ? { backgroundColor: p.accentSoft, borderColor: p.accentSoft }
    : { backgroundColor: K.card, borderColor: K.card };
  return <View testID={testID} style={[s.card, tone === 'white' ? cardShadow : null, tint, style]}>{children}</View>;
}

/** "🎯 Your Quests ............ All Quests ›" */
export function KidSection({ emoji, title, action, onAction }: {
  emoji?: string; title: string; action?: string; onAction?: () => void;
}) {
  const p = useKidPalette();
  return (
    <View style={s.section}>
      {emoji ? <Emoji3D emoji={emoji} size={24} /> : null}
      <Text style={s.sectionTitle} accessibilityRole="header">{title}</Text>
      {action && onAction ? (
        <Bouncy onPress={onAction} accessibilityLabel={action} sound={false}>
          <Text style={[s.sectionAction, { color: p.accentInk }]}>{action} ›</Text>
        </Bouncy>
      ) : null}
    </View>
  );
}

/** The rounded action pill: "▶ Start", "Buy", "Send". */
export function KidButton({ label, onPress, busy, disabled, kind = 'accent', small, style, accessibilityLabel, testID, icon }: {
  label: string; onPress?: () => void; busy?: boolean; disabled?: boolean; kind?: 'accent' | 'green' | 'ghost';
  small?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; testID?: string; icon?: string;
}) {
  const p = useKidPalette();
  const bg = kind === 'green' ? K.greenInk : kind === 'ghost' ? K.card : p.accent;
  const fg = kind === 'ghost' ? p.accentInk : K.white;
  return (
    <Bouncy onPress={onPress} disabled={disabled || busy} accessibilityLabel={accessibilityLabel ?? label} testID={testID}
      style={[s.btn, small ? s.btnSmall : null, { backgroundColor: bg }, kind === 'ghost' ? { borderWidth: 1.5, borderColor: p.accentSoft } : null, style]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <Text style={[s.btnText, small ? { fontSize: 14 } : null, { color: fg }]}>{icon ? `${icon} ` : ''}{label}</Text>
      )}
    </Bouncy>
  );
}

/** A round frosted button for the sky: bell, settings. */
export function SkyButton({ icon, onPress, label }: { icon: SymbolViewProps['name']; onPress: () => void; label: string }) {
  return (
    <Bouncy onPress={onPress} accessibilityLabel={label} style={s.skyBtn}>
      <SymbolView name={icon} tintColor={K.white} size={20} />
    </Bouncy>
  );
}

/** An XP amount with a star: "⭐ 20 XP". */
export function XpTag({ xp, style }: { xp: number; style?: StyleProp<TextStyle> }) {
  return (
    <View style={s.xpRow}>
      <Emoji3D emoji="⭐" size={16} />
      <Text style={[s.xpText, style]}>{xp} XP</Text>
    </View>
  );
}

/** A coin price: "🪙 120". */
export function CoinPrice({ value, dim }: { value: number; dim?: boolean }) {
  return (
    <View style={s.xpRow}>
      <Emoji3D emoji="🪙" size={18} />
      <Text style={[s.price, dim ? { color: K.text3 } : null]}>{value}</Text>
    </View>
  );
}

export const kidText = StyleSheet.create({
  title: { fontFamily: KF.heavy, fontSize: 17, color: K.ink },
  body: { fontFamily: KF.bold, fontSize: 14, lineHeight: 20, color: K.text2 },
  muted: { fontFamily: KF.bold, fontSize: 13, lineHeight: 18, color: K.text3 },
  big: { fontFamily: KF.black, fontSize: 22, color: K.ink },
});

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: K.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { fontFamily: KF.bold, fontSize: 14, color: K.text3, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  tabWrap: { position: 'absolute', left: 14, right: 14, alignItems: 'center' },
  tabBar: {
    flexDirection: 'row', backgroundColor: K.card, borderRadius: 30, padding: 6, gap: 2,
    width: '100%', maxWidth: 520, ...(Platform.OS === 'web' ? { boxShadow: '0 10px 30px rgba(42,27,107,0.14)' } : null),
  },
  tab: { alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 24, gap: 2 },
  tabLabel: { fontFamily: KF.heavy, fontSize: 11.5 },

  heroTitle: { fontFamily: KF.black, fontSize: 28, color: K.white },
  heroSub: { fontFamily: KF.bold, fontSize: 14.5, lineHeight: 20, color: K.whiteSoft, marginTop: 4 },

  coinChip: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: K.glass, borderColor: K.glassLine, borderWidth: 1,
    borderRadius: 18, paddingVertical: 8, paddingHorizontal: 12,
  },
  coinLabel: { fontFamily: KF.bold, fontSize: 11.5, color: K.whiteSoft },
  coinValue: { fontFamily: KF.black, fontSize: 20, color: K.white, lineHeight: 24 },

  card: { borderRadius: 24, borderWidth: 1.5, padding: 16 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, marginTop: 4 },
  sectionTitle: { flex: 1, fontFamily: KF.black, fontSize: 19, color: K.ink },
  sectionAction: { fontFamily: KF.heavy, fontSize: 14 },

  btn: { borderRadius: 999, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minWidth: 84 },
  btnSmall: { paddingVertical: 9, paddingHorizontal: 14 },
  btnText: { fontFamily: KF.heavy, fontSize: 15 },

  skyBtn: {
    width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center',
    backgroundColor: K.glass, borderWidth: 1, borderColor: K.glassLine,
  },
  xpRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  xpText: { fontFamily: KF.heavy, fontSize: 13.5, color: K.orangeInk },
  price: { fontFamily: KF.black, fontSize: 15, color: K.ink },
});
