import { FamilyKidProfileScreen } from './profile';

/**
 * A school child's game profile: badges, streak calendar, avatar and themes.
 * A family child has these on /profile; a school child's /profile is their
 * school account, so these live here, on the Home side's Badges tab.
 */
export default function KidBadgesScreen() {
  return <FamilyKidProfileScreen />;
}
