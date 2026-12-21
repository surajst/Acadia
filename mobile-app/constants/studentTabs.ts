import type { SymbolViewProps } from 'expo-symbols';

/**
 * A school student's four places: Home, Learn, School and Rewards.
 *
 * <p>Before this, everything sat on one home screen: six tiles and a ten-spoke
 * wheel underneath them, with four destinations in both. The tabs replace that.
 * Every existing screen keeps its own route -- the tabs are only a way in --
 * so links and notifications that open /homework or /marketplace still work,
 * and the bar shows which tab such a screen belongs to.
 */
export type StudentTab = 'home' | 'learn' | 'school' | 'rewards';

export type StudentTabDef = {
  key: StudentTab;
  label: string;
  /** The tab's own screen, as the address bar shows it. */
  route: string;
  /**
   * Where pressing the tab navigates. Home is "/(tabs)", not "/": "/" is also
   * app/index.tsx, the sign-in screen, which only redirects a signed-in user.
   */
  href: string;
  icon: SymbolViewProps['name'];
};

export const STUDENT_TABS: StudentTabDef[] = [
  { key: 'home', label: 'Home', route: '/', href: '/(tabs)', icon: { ios: 'house', android: 'home', web: 'home' } },
  { key: 'learn', label: 'Learn', route: '/learn', href: '/learn', icon: { ios: 'book', android: 'menu_book', web: 'menu_book' } },
  { key: 'school', label: 'School', route: '/school', href: '/school', icon: { ios: 'building.columns', android: 'school', web: 'school' } },
  { key: 'rewards', label: 'Rewards', route: '/rewards', href: '/rewards', icon: { ios: 'gift', android: 'redeem', web: 'redeem' } },
];

/**
 * Which tab each screen belongs to, by the first path segment. A screen that
 * is in none of them -- Profile, Settings, Notifications -- lights no tab.
 */
const SECTION: Record<string, StudentTab> = {
  '': 'home',
  index: 'home',

  learn: 'learn',
  subject: 'learn',

  school: 'school',
  homework: 'school',
  syllabus: 'learn',
  'student-timetable': 'school',
  'student-attendance': 'school',
  'student-results': 'school',
  'student-news': 'school',
  gallery: 'school',
  videos: 'school',

  rewards: 'rewards',
  marketplace: 'rewards',
  challenges: 'rewards',
  quests: 'rewards',
  store: 'rewards',
  'kid-daily': 'rewards',
  'kid-badges': 'rewards',
  volunteer: 'rewards',
};

export function tabOf(pathname: string | null | undefined): StudentTab | null {
  const first = (pathname ?? '').split('?')[0].replace(/^\/+/, '').split('/')[0];
  return SECTION[first] ?? null;
}

/** The route a tab opens. */
export function tabRoute(tab: StudentTab): string {
  return STUDENT_TABS.find((t) => t.key === tab)!.route;
}
