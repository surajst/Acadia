import { usePathname } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { PARENT_TABS, parentTabOf } from '../constants/parentTabs';
import { STUDENT_TABS, tabOf } from '../constants/studentTabs';
import { BottomTabs } from './brand/ui';

/** Which tab bar the app draws under every screen, if any. Families have their own, inside their screens. */
export function useAppTabs(): 'student' | 'parent' | null {
  const { userRole, accountType } = useAuth();
  if (accountType === 'FAMILY') return null;
  return userRole === 'STUDENT' ? 'student' : userRole === 'PARENT' ? 'parent' : null;
}

/** The tab bar of a school's student or parent. */
export default function AccountTabBar() {
  const kind = useAppTabs();
  const pathname = usePathname();
  if (kind === 'student') return <BottomTabs tabs={STUDENT_TABS} active={tabOf(pathname)} idPrefix="tab" testID="student-tab-bar" />;
  if (kind === 'parent') return <BottomTabs tabs={PARENT_TABS} active={parentTabOf(pathname)} idPrefix="parent-tab" testID="parent-tab-bar" />;
  return null;
}
