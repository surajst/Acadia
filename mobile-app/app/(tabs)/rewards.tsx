import { useContext } from 'react';

import ParentHome from '@/components/family/ParentHome';
import StudentRewards from '@/components/student/StudentRewards';
import { useAuth } from '@/context/AuthContext';
import { DataContext } from './_layout';

/** The Rewards tab: a student's points and store, or a parent's side of the same. */
export default function RewardsScreen() {
  const { userRole } = useAuth();
  const { data, refreshData } = useContext(DataContext);
  return userRole === 'PARENT' ? <ParentHome /> : <StudentRewards data={data} refreshData={refreshData} />;
}
