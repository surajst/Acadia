import { useRouter } from 'expo-router';

import { HeaderButton } from './ui';

/** The bell in a header: opens Notifications, with a dot when something is unread. */
export default function BellButton({ unread, onColor }: { unread: number; onColor?: boolean }) {
  const router = useRouter();
  return (
    <HeaderButton glyph="bell" onColor={onColor} dot={unread > 0} testID="header-bell"
      label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
      onPress={() => router.push('/notifications' as never)} />
  );
}
