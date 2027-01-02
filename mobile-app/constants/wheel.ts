import type { SymbolViewProps } from 'expo-symbols';

/**
 * What sits on the rim of each role's wheel.
 *
 * <p>This is the one place a destination is added or removed. Before the wheel,
 * a role's destinations were split between the bottom tab bar -- capped at five,
 * so five of the thirteen tab routes were permanently hidden behind
 * `href: null` -- and a grid of tiles on the dashboard, with no rule for which
 * lived where. The lists below are the union of both, so nothing that was
 * reachable stopped being reachable.
 */
export type WheelOption = {
  /** Stable React key. */
  key: string;
  /** Shown under the icon. Keep to ~12 characters: the slot is 78dp wide and wraps to two lines. */
  label: string;
  icon: SymbolViewProps['name'];
  /** Typed loosely on purpose -- see the note on UserWheel's router.push. */
  route: string;
};

/**
 * Below this many spokes, a ring reads as a rendering fault rather than a
 * design. Roles under it put Profile and Settings on the rim instead of in the
 * header corners, so the wheel looks deliberate at every role.
 */
export const MIN_ORBIT = 3;

export const PROFILE_OPTION: WheelOption = {
  key: 'profile', label: 'Profile', route: '/profile',
  icon: { ios: 'person', android: 'person', web: 'person' },
};

export const SETTINGS_OPTION: WheelOption = {
  key: 'settings', label: 'Settings', route: '/settings',
  icon: { ios: 'gearshape', android: 'settings', web: 'settings' },
};

// A school student no longer sees a wheel: these are the destinations their
// School and Rewards tabs link to (see studentDestination), and, as for every
// role, the list the route guard grants (constants/routeAccess.ts).
const STUDENT: WheelOption[] = [
  { key: 'timetable',  label: 'Timetable',  route: '/student-timetable',  icon: { ios: 'clock',        android: 'schedule',      web: 'schedule' } },
  { key: 'syllabus',   label: 'Syllabus',   route: '/syllabus',           icon: { ios: 'book',         android: 'book',          web: 'book' } },
  { key: 'results',    label: 'Results',    route: '/student-results',    icon: { ios: 'chart.bar',     android: 'bar_chart',     web: 'bar_chart' } },
  { key: 'attendance', label: 'Attendance', route: '/student-attendance', icon: { ios: 'calendar',      android: 'event',         web: 'event' } },
  { key: 'quests',     label: 'Quests',     route: '/quests',             icon: { ios: 'star',          android: 'star',          web: 'star' } },
  { key: 'challenges', label: 'Challenges', route: '/challenges',         icon: { ios: 'star.circle',   android: 'military_tech', web: 'military_tech' } },
  { key: 'rewards',    label: 'Rewards',    route: '/marketplace',        icon: { ios: 'gift',          android: 'redeem',        web: 'redeem' } },
  { key: 'news',       label: 'News',       route: '/student-news',       icon: { ios: 'megaphone',      android: 'campaign',      web: 'campaign' } },
  { key: 'videos',     label: 'Videos',     route: '/videos',             icon: { ios: 'play.rectangle', android: 'smart_display',  web: 'smart_display' } },
  { key: 'photos', label: 'Photos', route: '/gallery', icon: { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' } },
];

const PARENT: WheelOption[] = [
  // Shown only to parents of a nursery child: see useDailyReportAvailable.
  { key: 'daily',       label: 'Daily report', route: '/daily-report', icon: { ios: 'sun.max', android: 'wb_sunny', web: 'wb_sunny' } },
  { key: 'journey',     label: 'Learning journey', route: '/journey', icon: { ios: 'star', android: 'star', web: 'star' } },
  { key: 'attendance',  label: 'Attendance',  route: '/attendance',    icon: { ios: 'calendar',   android: 'event',             web: 'event' } },
  { key: 'fees',        label: 'Fees',        route: '/fees',          icon: { ios: 'creditcard', android: 'payments',          web: 'payments' } },
  { key: 'performance', label: 'Performance', route: '/performance',   icon: { ios: 'chart.bar',  android: 'bar_chart',         web: 'bar_chart' } },
  { key: 'messages',    label: 'Messages',    route: '/messages',      icon: { ios: 'message',    android: 'chat',              web: 'chat' } },
  { key: 'bus',         label: 'Bus',         route: '/bus',           icon: { ios: 'bus',        android: 'directions_bus',    web: 'directions_bus' } },
  { key: 'news',        label: 'News',        route: '/announcements', icon: { ios: 'megaphone',  android: 'campaign',          web: 'campaign' } },
  { key: 'recognition', label: 'Recognition', route: '/recognition',   icon: { ios: 'rosette',    android: 'workspace_premium', web: 'workspace_premium' } },
  { key: 'videos',      label: 'Videos',      route: '/videos',        icon: { ios: 'play.rectangle', android: 'smart_display', web: 'smart_display' } },
  { key: 'photos', label: 'Photos', route: '/gallery', icon: { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' } },
];

const TEACHER: WheelOption[] = [
  { key: 'classes',      label: 'My Classes', route: '/teacher',      icon: { ios: 'person.2',                    android: 'school',   web: 'school' } },
  { key: 'timetable',    label: 'Timetable',  route: '/timetable',    icon: { ios: 'clock',                       android: 'schedule', web: 'schedule' } },
  { key: 'tasks',        label: 'Tasks',      route: '/tasks',        icon: { ios: 'checklist',                   android: 'task_alt', web: 'task_alt' } },
  { key: 'gradebook',    label: 'Gradebook',  route: '/gradebook',    icon: { ios: 'chart.bar.doc.horizontal',    android: 'grading',  web: 'grading' } },
  { key: 'verification', label: 'Verify',     route: '/verification', icon: { ios: 'checkmark.seal',              android: 'verified', web: 'verified' } },
  { key: 'messages',     label: 'Messages',   route: '/messages',     icon: { ios: 'message',                     android: 'chat',     web: 'chat' } },
  { key: 'newTask',      label: 'New task',   route: '/task-new',     icon: { ios: 'plus',                        android: 'add',      web: 'add' } },
  { key: 'videos',       label: 'Videos',     route: '/videos',       icon: { ios: 'play.rectangle',              android: 'smart_display', web: 'smart_display' } },
  { key: 'photos', label: 'Photos', route: '/gallery', icon: { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' } },
];

// None. A driver's job is the trip button, which stays on the home screen
// below the wheel: it is a stateful toggle, not a place to go.
const DRIVER: WheelOption[] = [];

// Family accounts (no school). No attendance, fees, timetable, bus, teachers
// or school news exist for them, so none of those spokes are offered -- a spoke
// that can only ever say "nothing here" is worse than no spoke.
const FAMILY_PARENT: WheelOption[] = [
  { key: 'children', label: 'Children', route: '/family',     icon: { ios: 'person.2',  android: 'family_restroom', web: 'family_restroom' } },
  { key: 'tasks',    label: 'Quests',   route: '/home-tasks', icon: { ios: 'checklist', android: 'task_alt',        web: 'task_alt' } },
  { key: 'store',    label: 'Store',    route: '/store',      icon: { ios: 'gift',      android: 'redeem',          web: 'redeem' } },
  { key: 'helped',   label: 'Helped',   route: '/volunteer',  icon: { ios: 'hand.raised', android: 'volunteer_activism', web: 'volunteer_activism' } },
];

const FAMILY_STUDENT: WheelOption[] = [
  { key: 'quests',  label: 'Quests',  route: '/quests',        icon: { ios: 'star',   android: 'star',   web: 'star' } },
  { key: 'store',   label: 'Store',   route: '/store',         icon: { ios: 'gift',   android: 'redeem', web: 'redeem' } },
  { key: 'helped',  label: 'Helped',  route: '/volunteer',     icon: { ios: 'hand.raised', android: 'volunteer_activism', web: 'volunteer_activism' } },
  { key: 'me',      label: 'Badges',  route: '/profile',       icon: { ios: 'rosette', android: 'workspace_premium', web: 'workspace_premium' } },
  { key: 'parent',  label: 'Parent',  route: '/switch-parent', icon: { ios: 'lock',   android: 'lock',   web: 'lock' } },
];

/**
 * Which item in the school's Roles & permissions each teacher destination
 * belongs to. When the admin turns one off for teachers, the server refuses it,
 * so the wheel leaves it out. Timetable belongs to none: it is never turned off.
 */
export const TEACHER_WHEEL_FEATURE: Record<string, string> = {
  classes: 'DAILY_ATTENDANCE',
  tasks: 'MY_TASKS',
  newTask: 'MY_TASKS',
  gradebook: 'GRADEBOOK',
  verification: 'WORK_REVIEW',
  messages: 'MESSAGES',
  videos: 'VIDEOS',
  photos: 'PHOTOS',
};

const BY_ROLE: Record<string, WheelOption[]> = {
  STUDENT, PARENT, TEACHER, DRIVER, FAMILY_PARENT, FAMILY_STUDENT,
};

/**
 * The key the wheel and the route guard are looked up by: the role, except on a
 * family account, where a parent and a child see a family's screens rather than
 * a school's. Everything that decides "which screens" goes through this.
 */
export function wheelRole(role: string | null | undefined, accountType: string | null | undefined): string | null {
  if (!role) return null;
  if (accountType === 'FAMILY' && (role === 'PARENT' || role === 'STUDENT')) {
    return `FAMILY_${role}`;
  }
  return role;
}

/**
 * The rim for a role, already padded to {@link MIN_ORBIT}.
 *
 * <p>ADMIN and PRINCIPAL are deliberately absent: `(tabs)/_layout.tsx` returns
 * the web-only screen for both before the navigator mounts, so neither ever
 * renders a wheel. The empty fallback means that if that guard is ever removed,
 * the result is a bare hub rather than a crash.
 *
 * <p>`/notifications` is deliberately excluded for teachers -- it is an inbox,
 * not a place, and already has a badge-carrying bell in the header.
 */
export function wheelOptionsFor(role: string | null | undefined): WheelOption[] {
  const own = (role && BY_ROLE[role]) || [];
  if (own.length === 0 && !role) return [];
  return own.length < MIN_ORBIT ? [...own, PROFILE_OPTION, SETTINGS_OPTION] : own;
}


/**
 * One of a school student's destinations, by key: its label, icon and route,
 * written once above and shared by the tabs that link to it.
 */
export function studentDestination(key: string): WheelOption {
  const found = STUDENT.find((o) => o.key === key);
  if (!found) throw new Error(`No student destination "${key}"`);
  return found;
}
