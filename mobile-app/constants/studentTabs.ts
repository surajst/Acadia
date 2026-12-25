import type { BottomTab } from './tabs';

/**
 * A school student's four places: Home, School, Quests and Rewards.
 *
 * <p>Every screen keeps its own route -- the tabs are only a way in -- so links
 * and notifications that open /homework or /marketplace still work, and the
 * bar shows which tab such a screen belongs to. Learn (subjects, syllabus and
 * chapter practice) had a tab of its own; it now opens from School.
 */
export type StudentTab = 'home' | 'school' | 'quests' | 'rewards';

/**
 * Home's href is "/(tabs)", not "/": "/" is also app/index.tsx, the sign-in
 * screen, which only redirects a signed-in user.
 */
export const STUDENT_TABS: (BottomTab & { key: StudentTab })[] = [
  { key: 'home', label: 'Home', route: '/', href: '/(tabs)', glyph: 'home' },
  { key: 'school', label: 'School', route: '/school', glyph: 'school' },
  { key: 'quests', label: 'Quests', route: '/quests', glyph: 'quests' },
  { key: 'rewards', label: 'Rewards', route: '/rewards', glyph: 'trophy' },
];

/**
 * Which tab each screen belongs to, by the first path segment. A screen that
 * is in none of them -- Profile, Settings, Notifications -- lights no tab.
 */
const SECTION: Record<string, StudentTab> = {
  '': 'home',
  index: 'home',

  school: 'school',
  learn: 'school',
  subject: 'school',
  syllabus: 'school',
  homework: 'school',
  'student-timetable': 'school',
  'student-attendance': 'school',
  'student-results': 'school',
  'student-news': 'school',
  gallery: 'school',
  videos: 'school',

  quests: 'quests',
  challenges: 'quests',
  'kid-daily': 'quests',
  volunteer: 'quests',

  rewards: 'rewards',
  marketplace: 'rewards',
  store: 'rewards',
  'kid-badges': 'rewards',
};

export function tabOf(pathname: string | null | undefined): StudentTab | null {
  const first = (pathname ?? '').split('?')[0].replace(/^\/+/, '').split('/')[0];
  return SECTION[first] ?? null;
}
