import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useAuth } from '@/context/AuthContext';
import { DataContext } from './_layout';
import { getFamilyChildren, getKidProfile, getUserProfile, type KidProfile, type UserProfile, type UserRole } from '../../services/api';
import { CoinChip, KidScreen, PageHero } from '@/components/kid/KidChrome';
import { K, KF } from '@/components/kid/kidTheme';
import KidProfileView from '../../components/family/KidProfileView';
import { Card, SectionTitle } from '../../components/family/Bits';
import { Bouncy, FillBar } from '../../components/fun/Motion';
import { useTheme, type Theme } from '../../context/ThemeContext';
import { useProfilePhoto } from '../../context/ProfilePhotoContext';
import Avatar from '../../components/ui/Avatar';
import { notify } from '../../utils/notify';
import { KID_PROFILE, useCached } from '../../utils/cache';

function isUserRole(value: string | null): value is UserRole {
  return value === 'STUDENT' || value === 'PARENT' || value === 'TEACHER';
}

/**
 * A family child gets their game profile (badges, streak calendar, avatars,
 * themes, goal); everyone else gets the account profile below, which a family
 * parent sees with their children listed under it.
 */
export default function ProfileScreen() {
  const { accountType, userRole } = useAuth();
  if (accountType === 'FAMILY' && userRole === 'STUDENT') {
    return <FamilyKidProfileScreen />;
  }
  return <AccountProfileScreen />;
}

export function FamilyKidProfileScreen() {
  const { data: profile, refresh, error: failed } = useCached<KidProfile>(KID_PROFILE, getKidProfile);
  const error = failed ? 'Could not load your profile. Pull down to try again.' : undefined;
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => refresh().catch(() => {}), [refresh]);
  if (!profile) return <KidScreen loading error={error}>{null}</KidScreen>;
  return (
    <KidScreen refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}>
      <PageHero title={profile.child.firstName} emoji={profile.child.avatar}
        subtitle={`Level ${profile.level.level} · ${profile.level.lifetimeXp} XP earned`}
        right={<CoinChip value={profile.balance} />}>
        <FillBar percent={profile.level.progress} color={K.xpBar} track={K.glassLine} height={12} style={{ marginTop: 16 }} />
        <Text style={{ fontFamily: KF.bold, fontSize: 13, color: K.whiteSoft, marginTop: 6 }}>
          {profile.level.toNext} XP to Level {profile.level.level + 1}
        </Text>
      </PageHero>
      <View style={{ padding: 16, paddingTop: 18 }}>
        <KidProfileView profile={profile} editable onChanged={load} showIdentity={false} />
      </View>
    </KidScreen>
  );
}

/** A family parent's children, under their account details. */
function FamilyChildrenSummary() {
  const T = useTheme();
  const router = useRouter();
  const [kids, setKids] = useState<any[] | null>(null);
  useEffect(() => { getFamilyChildren().then(setKids).catch(() => setKids([])); }, []);
  if (!kids || kids.length === 0) return null;
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 24, gap: 10 }}>
      <SectionTitle title="Your family" action="Manage" onAction={() => router.push('/family' as never)} />
      {kids.map((c) => (
        <Bouncy key={c.id} onPress={() => router.push(`/child-progress?id=${c.id}` as never)} accessibilityLabel={`${c.firstName}'s progress`}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 30 }}>{c.avatar}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: T.text }}>{c.firstName}</Text>
              <Text style={{ fontSize: 13, color: T.text3 }}>Level {c.level?.level ?? 1} · 🔥 {c.streak ?? 0} · {c.questsDone ?? 0} quests done</Text>
            </View>
            <Text style={{ fontSize: 24, color: T.text3 }}>›</Text>
          </Card>
        </Bouncy>
      ))}
    </View>
  );
}

function AccountProfileScreen() {
  const router = useRouter();
  const { role, data } = useContext(DataContext);
  const { firstName: authFirstName, lastName: authLastName, accountType } = useAuth();
  const isFamilyParent = accountType === 'FAMILY' && role === 'PARENT';
  const T = useTheme();
  const { photoUri, isBusy, pickAndUpload, removePhoto } = useProfilePhoto();
  const styles = useMemo(() => makeStyles(T), [T]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [editing, setEditing] = useState(false);
  const [editFirst, setEditFirst] = useState('');
  const [editLast, setEditLast] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const cachedFName = await AsyncStorage.getItem('userFirstName');
        const cachedLName = await AsyncStorage.getItem('userLastName');
        const cachedEmail = await AsyncStorage.getItem('userEmail');
        const cachedRole  = await AsyncStorage.getItem('userRole');

        if (cachedFName && isUserRole(cachedRole)) {
          setProfile({
            firstName: cachedFName,
            lastName: cachedLName ?? '',
            email: cachedEmail ?? '',
            role: cachedRole
          });
          setLoadingProfile(false);
        }

        const profileData = await getUserProfile();
        setProfile(profileData);

        await AsyncStorage.setItem('userFirstName', profileData.firstName);
        await AsyncStorage.setItem('userLastName', profileData.lastName);
        await AsyncStorage.setItem('userEmail', profileData.email);
      } catch (error) {
        console.log('Profile data link issue:', error);
      } finally {
        setLoadingProfile(false);
      }
    };
    loadProfile();
  }, []);

  const handleEditPress = () => {
    setEditFirst(firstName);
    setEditLast(lastName);
    setEditing(true);
  };

  const handleCancel = () => {
    setEditing(false);
  };

  const handleSave = async () => {
    if (!editFirst.trim()) {
      notify('Validation', 'First name cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      // Save locally for now (no backend edit endpoint yet)
      await AsyncStorage.setItem('userFirstName', editFirst.trim());
      await AsyncStorage.setItem('userLastName', editLast.trim());
      setProfile(prev => prev ? { ...prev, firstName: editFirst.trim(), lastName: editLast.trim() } : prev);
      setEditing(false);
    } catch {
      notify('Error', 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  const userObj = role === 'PARENT' ? data.parent : data.student;
  const firstName = profile?.firstName || authFirstName || userObj?.firstName || 'Unknown';
  const lastName = profile?.lastName || authLastName || userObj?.lastName || 'User';

  const getAccountTypeLabel = () => {
    const activeRole = profile?.role || role;
    if (activeRole === 'TEACHER') return 'Educator Account';
    if (activeRole === 'PARENT') return 'Parent Account';
    return 'Student Account';
  };

  const isTeacher = (profile?.role || role) === 'TEACHER';

  if (loadingProfile) {
    return (
      <View style={[styles.container, { justifyContent: 'center' }]}>
        <ActivityIndicator size="large" color={T.brand} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={pickAndUpload}
          disabled={isBusy}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={photoUri ? 'Change your profile picture' : 'Add a profile picture'}
        >
          <Avatar uri={photoUri} initial={firstName} size={80} />
        </TouchableOpacity>
        <TouchableOpacity onPress={photoUri ? removePhoto : pickAndUpload} disabled={isBusy}>
          <Text style={styles.photoAction}>
            {isBusy ? 'Saving…' : photoUri ? 'Remove photo' : 'Add a photo'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.name}>{firstName} {lastName}</Text>
        <Text style={styles.roleText}>{getAccountTypeLabel()}</Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Account Details</Text>
          {isTeacher && !editing && (
            <TouchableOpacity onPress={handleEditPress} style={styles.editBtn}>
              <Text style={styles.editBtnText}>Edit</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.card}>
          {editing ? (
            <>
              <View style={styles.editRow}>
                <Text style={styles.detailLabel}>First Name</Text>
                <TextInput
                  style={styles.editInput}
                  value={editFirst}
                  onChangeText={setEditFirst}
                  placeholderTextColor={T.text2}
                  autoFocus
                />
              </View>
              <View style={styles.divider} />
              <View style={styles.editRow}>
                <Text style={styles.detailLabel}>Last Name</Text>
                <TextInput
                  style={styles.editInput}
                  value={editLast}
                  onChangeText={setEditLast}
                  placeholderTextColor={T.text2}
                />
              </View>
              {profile?.email && (
                <>
                  <View style={styles.divider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Email</Text>
                    <Text style={styles.detailValue}>{profile.email}</Text>
                  </View>
                </>
              )}
              <View style={styles.divider} />
              <View style={styles.editActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
                  {saving ? <ActivityIndicator color={T.surface} size="small" /> : <Text style={styles.saveBtnText}>Save</Text>}
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>First Name</Text>
                <Text style={styles.detailValue}>{firstName}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Last Name</Text>
                <Text style={styles.detailValue}>{lastName}</Text>
              </View>
              {(profile?.role === 'STUDENT' || (!profile && role === 'STUDENT')) && (
                <>
                  <View style={styles.divider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Class & Section</Text>
                    <Text style={styles.detailValue}>{data.student?.gradeName || 'Unknown'} - {data.student?.sectionName || 'Section'}</Text>
                  </View>
                </>
              )}
              {profile?.email && (
                <>
                  <View style={styles.divider} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Email</Text>
                    <Text style={styles.detailValue}>{profile.email}</Text>
                  </View>
                </>
              )}
            </>
          )}
        </View>
      </View>

      {role === 'STUDENT' || role === 'PARENT' ? (
        <View style={styles.section}>
          <TouchableOpacity style={[styles.card, styles.detailRow]} onPress={() => router.push('/settings' as never)}
            accessibilityRole="button" testID="profile-settings">
            <Text style={styles.settingsText}>Settings</Text>
            <Text style={styles.settingsText}>›</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={{ height: 40 }} />
      {isFamilyParent ? <FamilyChildrenSummary /> : null}
    </ScrollView>
  );
}

// A function, not a module-level object, because several properties below
// (avatar, editBtn, saveBtn, langRowActive...) depend on the chosen theme's
// brand colour. Called via useMemo(() => makeStyles(T), [T]) so it only
// recomputes when the palette actually changes.
const makeStyles = (T: Theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg, padding: 16 },
  header: { alignItems: 'center', marginVertical: 32 },
  photoAction: { color: T.brandInk, fontSize: 13, fontWeight: '600', marginTop: 8 },
  name: { color: T.text, fontSize: 24, fontWeight: 'bold', marginBottom: 4 },
  roleText: { color: T.text3, fontSize: 16 },
  section: { marginBottom: 32 },
  sectionHeaderRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 12, marginHorizontal: 4,
  },
  sectionTitle: {
    color: T.text3, fontSize: 14, fontWeight: 'bold',
    textTransform: 'uppercase',
  },
  editBtn: {
    backgroundColor: T.brand50, borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 4,
    borderWidth: 1, borderColor: T.brand100,
  },
  editBtnText: { color: T.brand, fontSize: 13, fontWeight: '600' },
  card: { backgroundColor: T.surface, borderRadius: 16, overflow: 'hidden' },
  settingsText: { color: T.text, fontSize: 15, fontWeight: '600' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 16 },
  detailLabel: { color: T.text3, fontSize: 16 },
  detailValue: { color: T.text, fontSize: 16, fontWeight: '500' },
  editRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  editInput: {
    color: T.text, fontSize: 15, fontWeight: '500',
    borderBottomWidth: 1, borderBottomColor: T.brand,
    minWidth: 160, textAlign: 'right', paddingBottom: 2,
  },
  editActions: {
    flexDirection: 'row', gap: 10,
    padding: 16,
  },
  cancelBtn: {
    flex: 1, padding: 12, borderRadius: 10,
    backgroundColor: T.surface, borderWidth: 1, borderColor: T.line,
    alignItems: 'center',
  },
  cancelBtnText: { color: T.text3, fontWeight: '600' },
  saveBtn: {
    flex: 1, padding: 12, borderRadius: 10,
    backgroundColor: T.brand, alignItems: 'center',
  },
  saveBtnText: { color: T.surface, fontWeight: '600' },
  divider: { height: 1, backgroundColor: T.line, marginLeft: 16 },
  logoutButton: {
    backgroundColor: T.danger50, borderWidth: 1, borderColor: T.danger200,
    padding: 16, borderRadius: 12,
    alignItems: 'center', marginTop: 16,
  },
  logoutText: { color: T.dangerInk, fontSize: 18, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: T.scrim, justifyContent: 'flex-end' },
  modalCard: { backgroundColor: T.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: T.text, marginBottom: 12 },
  langRow: { padding: 12, borderRadius: 10, marginBottom: 4 },
  langRowActive: { backgroundColor: T.brand50 },
  langRowText: { color: T.text, fontSize: 14, flex: 1 },
  themeRowValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  themeSwatch: { width: 16, height: 16, borderRadius: 5 },
  themeSwatchLg: { width: 28, height: 28, borderRadius: 8, overflow: 'hidden' },
  // A tiny diagonal split so the picker previews the actual two-stop gradient
  // (brand -> brand700), not just the flat brand colour -- the duotone
  // options (Ink & Amber) would otherwise look identical to a plain hue.
  themeSwatchHalf: {
    position: 'absolute', width: 40, height: 40, right: -10, bottom: -10,
    transform: [{ rotate: '45deg' }],
  },
  themePickerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 12, borderRadius: 10, marginBottom: 4,
  },
});