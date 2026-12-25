import { getUnreadNotificationCount } from '../../services/api';
import { useCached } from '../../utils/cache';

/** How many notifications are unread, for the dot on the bell. Unknown counts as none. */
export function useUnread(): { unread: number; refreshUnread: () => Promise<unknown> } {
  const { data, refresh } = useCached<number>('notifications/unread', getUnreadNotificationCount);
  return { unread: data ?? 0, refreshUnread: () => refresh().catch(() => {}) };
}
