import type { BottomTab } from './tabs';

/**
 * A school parent's four places: Home, Progress, Messages and Rewards.
 *
 * <p>Rewards is what used to be the "Home" half of a School / Home switch: the
 * quests, daily quests and store a parent runs for their own children.
 */
export type ParentTab = 'home' | 'progress' | 'messages' | 'rewards';

export const PARENT_TABS: (BottomTab & { key: ParentTab })[] = [
  { key: 'home', label: 'Home', route: '/', href: '/(tabs)', glyph: 'home' },
  { key: 'progress', label: 'Progress', route: '/performance', glyph: 'bars' },
  { key: 'messages', label: 'Messages', route: '/messages', glyph: 'chat' },
  { key: 'rewards', label: 'Rewards', route: '/rewards', glyph: 'trophy' },
];

const SECTION: Record<string, ParentTab> = {
  '': 'home',
  index: 'home',
  attendance: 'home',
  fees: 'home',
  bus: 'home',
  announcements: 'home',
  recognition: 'home',
  videos: 'home',
  gallery: 'home',
  homework: 'home',
  subject: 'home',

  performance: 'progress',

  messages: 'messages',

  rewards: 'rewards',
  'home-tasks': 'rewards',
  store: 'rewards',
  volunteer: 'rewards',
  'needs-you': 'rewards',
  'quest-approvals': 'rewards',
  'daily-quests': 'rewards',
  'quest-new': 'rewards',
  'quest-history': 'rewards',
  'child-progress': 'rewards',
  'child-interests': 'rewards',
};

export function parentTabOf(pathname: string | null | undefined): ParentTab | null {
  const first = (pathname ?? '').split('?')[0].replace(/^\/+/, '').split('/')[0];
  return SECTION[first] ?? null;
}
