import { useContext, useMemo } from 'react';

import { useAuth } from '@/context/AuthContext';
import { DataContext } from '../app/(tabs)/_layout';
import { TEACHER_WHEEL_FEATURE, wheelOptionsFor, wheelRole } from '../constants/wheel';
import { useDailyReportAvailable } from '../hooks/useDailyReportAvailable';
import { useFeatureAccess } from '../hooks/useFeatureAccess';
import { useProfilePhoto } from '../context/ProfilePhotoContext';
import Avatar from './ui/Avatar';
import UserWheel from './ui/UserWheel';

/**
 * The home screen's navigator, wired to whoever is signed in.
 *
 * <p>Sits between the three role dashboards and {@link UserWheel} so the wheel
 * exists once rather than three times: the dashboards keep their own data and
 * their own summary header, and share this.
 */
export default function HomeWheel({ onHubPress }: { onHubPress?: () => void }) {
  const { userRole, accountType, firstName } = useAuth();
  const role = wheelRole(userRole, accountType);
  const { data } = useContext(DataContext);
  const { photoUri, pickAndUpload } = useProfilePhoto();

  const access = useFeatureAccess();
  const nursery = useDailyReportAvailable(role === 'PARENT');

  // A teacher's destinations the school has turned off are left out: the
  // server would refuse them, and a button that opens an error is worse than
  // no button.
  const options = useMemo(() => {
    const all = wheelOptionsFor(role);
    // The daily report and learning journey are for nursery children only.
    if (role === 'PARENT') return all.filter((o) => (o.key !== 'daily' && o.key !== 'journey') || nursery);
    if (role !== 'TEACHER') return all;
    return all.filter((o) => !TEACHER_WHEEL_FEATURE[o.key] || access.can(TEACHER_WHEEL_FEATURE[o.key]));
  }, [role, access, nursery]);

  // AuthContext is the fast path (it is hydrated from AsyncStorage before any
  // request lands); the dashboard payload is the fallback for a cold install.
  const name = firstName || data?.student?.firstName || data?.parent?.firstName || '';

  if (options.length === 0) return null;

  return (
    <UserWheel
      options={options}
      hub={<Avatar uri={photoUri} initial={name} size={92} tone="onBrand" />}
      hubLabel={photoUri ? 'Your profile picture' : 'Add a profile picture'}
      onHubPress={onHubPress ?? pickAndUpload}
    />
  );
}
