import { usePathname, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { STUDENT_TABS, tabOf, type StudentTab } from '../../constants/studentTabs';

/** The accounts with the four tabs: a school's student. Family children keep their own home. */
export function useHasStudentTabs(): boolean {
  const { userRole, accountType } = useAuth();
  return userRole === 'STUDENT' && accountType !== 'FAMILY';
}

/**
 * Home, Learn, School, Rewards, along the bottom of every screen a school
 * student opens. It sits under the navigator rather than inside each screen,
 * so it stays put while screens are pushed, and the tab a screen belongs to
 * stays lit (Homework under School, the store under Rewards).
 */
export default function StudentTabBar() {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const active = tabOf(pathname);

  const open = (tab: StudentTab, route: string, href: string) => {
    // Pressing the tab you are on, at its own screen, does nothing.
    if (active === tab && pathname === route) return;
    // In place of the current screen, so switching tabs never builds a pile
    // of pages to go back through. Not dismissTo: on the web it walks the
    // browser history back, and after a browser Back it walked off the start
    // of it, onto a blank page.
    if (router.canDismiss()) router.dismissAll();
    router.replace(href as never);
  };

  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 6) }]} accessibilityRole="tablist" testID="student-tab-bar">
      {STUDENT_TABS.map((t) => {
        const on = active === t.key;
        return (
          <Pressable key={t.key} onPress={() => open(t.key, t.route, t.href)} style={s.tab}
            accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={t.label}
            testID={`tab-${t.key}`}>
            <View style={[s.pill, on && { backgroundColor: T.brand50 }]}>
              <SymbolView name={t.icon} size={22} tintColor={on ? T.brandInk : T.text4} />
            </View>
            <Text style={[s.label, { color: on ? T.brandInk : T.text3 }, on && s.labelOn]} numberOfLines={1}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  bar: {
    flexDirection: 'row', backgroundColor: T.surface, borderTopWidth: 1, borderTopColor: T.line, paddingTop: 6,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 48, justifyContent: 'center' },
  pill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, fontWeight: '600' },
  labelOn: { fontWeight: '800' },
});
