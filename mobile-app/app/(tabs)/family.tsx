import { isAxiosError } from 'axios';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import {
  addFamilyChild, changeParentPin, getFamilyChildren, openChildProfile, removeFamilyChild, updateFamilyChild,
} from '@/services/api';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { ask, notify, notifySuccess } from '@/utils/notify';
import { DataContext } from './_layout';

type Child = { id: string; firstName: string; lastName?: string; gradeName?: string | null; username?: string | null; xp: number };

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

/**
 * A family parent's children: add them, open the app as one of them on this
 * phone, change a child's PIN, take a child off the account, and change the
 * parent's own PIN.
 *
 * Opening a child's profile needs no PIN -- the parent is already signed in.
 * Coming back does: the child's profile asks for the parent PIN
 * (switch-parent.tsx), so a child cannot wander into this screen.
 */
export default function FamilyScreen() {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const { startSession } = useAuth();
  const { refreshData } = useContext(DataContext);

  const [children, setChildren] = useState<Child[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [gradeName, setGradeName] = useState('');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [addError, setAddError] = useState('');

  const [pinFor, setPinFor] = useState<string | null>(null);
  const [newChildPin, setNewChildPin] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newParentPin, setNewParentPin] = useState('');

  // Every setState here happens after the request settles, never in the
  // effect's own body.
  const load = useCallback(() => getFamilyChildren()
    .then((list: Child[]) => { setLoadError(''); setChildren(list); })
    .catch((e: unknown) => setLoadError(errorText(e, 'Could not load your children. Pull down to try again.'))), []);

  useEffect(() => { void load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const add = async () => {
    setAddError('');
    if (!firstName.trim() || !username.trim()) {
      setAddError('Enter a first name and a username.');
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      setAddError('The PIN must be 4 to 6 digits.');
      return;
    }
    setBusyId('add');
    try {
      await addFamilyChild({ firstName: firstName.trim(), gradeName: gradeName.trim() || undefined, username: username.trim(), pin });
      notifySuccess(`${firstName.trim()} added`, `They can sign in as "${username.trim().toLowerCase()}" with their PIN.`);
      setFirstName(''); setGradeName(''); setUsername(''); setPin('');
      setAdding(false);
      await load();
      await refreshData();
    } catch (e) {
      setAddError(errorText(e, 'Could not add your child. Please try again.'));
    } finally {
      setBusyId(null);
    }
  };

  const openAs = async (child: Child) => {
    setBusyId(child.id);
    try {
      const session = await openChildProfile(child.id);
      await startSession(session);
      router.replace('/' as never);
    } catch (e) {
      notify('Could not switch', errorText(e, 'Please try again.'));
      setBusyId(null);
    }
  };

  const saveChildPin = async (child: Child) => {
    if (!/^\d{4,6}$/.test(newChildPin)) {
      notify('PIN not changed', 'The PIN must be 4 to 6 digits.');
      return;
    }
    setBusyId(child.id);
    try {
      await updateFamilyChild(child.id, { pin: newChildPin });
      notifySuccess('PIN changed', `${child.firstName} can sign in with the new PIN now.`);
      setPinFor(null);
      setNewChildPin('');
    } catch (e) {
      notify('PIN not changed', errorText(e, 'Please try again.'));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (child: Child) => {
    const ok = await ask(
      `Remove ${child.firstName}?`,
      `${child.firstName} won't be able to sign in, and won't be shown here any more. Their quests and rewards are kept.`,
      { confirmLabel: 'Remove', destructive: true },
    );
    if (!ok) return;
    setBusyId(child.id);
    try {
      await removeFamilyChild(child.id);
      await load();
      await refreshData();
    } catch (e) {
      notify('Could not remove', errorText(e, 'Please try again.'));
    } finally {
      setBusyId(null);
    }
  };

  const saveParentPin = async () => {
    if (!/^\d{4}$/.test(newParentPin)) {
      notify('PIN not changed', 'Your PIN must be 4 digits.');
      return;
    }
    setBusyId('parent-pin');
    try {
      await changeParentPin(currentPassword, newParentPin);
      notifySuccess('Parent PIN changed');
      setCurrentPassword('');
      setNewParentPin('');
    } catch (e) {
      notify('PIN not changed', errorText(e, 'Please try again.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.brand} />}
    >
      {children === null && !loadError && <ActivityIndicator color={T.brand} style={{ marginTop: 24 }} />}
      {loadError ? <Text style={s.error}>{loadError}</Text> : null}

      {children && children.length === 0 && !adding && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Add your first child</Text>
          <Text style={s.muted}>
            Each child gets a username and a PIN. They can use ACADIA on this phone -- tap their name
            below to hand it over -- or sign in on their own device.
          </Text>
        </View>
      )}

      {children?.map((c) => (
        <View key={c.id} style={s.card} testID={`family-child-${c.firstName}`}>
          <View style={s.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.cardTitle}>{c.firstName} {c.lastName ?? ''}</Text>
              <Text style={s.muted}>
                {[c.gradeName && c.gradeName !== 'Home' ? c.gradeName : null, c.username ? `@${c.username}` : null, `${c.xp} XP`]
                  .filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={s.primary} onPress={() => openAs(c)} disabled={busyId !== null}
            accessibilityRole="button">
            {busyId === c.id ? <ActivityIndicator color={T.surface} />
              : <Text style={s.primaryText}>Hand the phone to {c.firstName}</Text>}
          </TouchableOpacity>
          <View style={s.row}>
            <TouchableOpacity style={s.secondary} onPress={() => { setPinFor(pinFor === c.id ? null : c.id); setNewChildPin(''); }}
              accessibilityRole="button">
              <Text style={s.secondaryText}>Change PIN</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.secondary} onPress={() => remove(c)} accessibilityRole="button">
              <Text style={[s.secondaryText, { color: T.dangerInk }]}>Remove</Text>
            </TouchableOpacity>
          </View>
          {pinFor === c.id && (
            <View style={s.row}>
              <TextInput style={[s.input, { flex: 1 }]} value={newChildPin}
                onChangeText={(t) => setNewChildPin(t.replace(/\D/g, '').slice(0, 6))}
                placeholder="New PIN (4-6 digits)" placeholderTextColor={T.text3}
                keyboardType="number-pad" secureTextEntry maxLength={6} />
              <TouchableOpacity style={s.smallButton} onPress={() => saveChildPin(c)} accessibilityRole="button">
                <Text style={s.primaryText}>Save</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ))}

      {adding ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>Add a child</Text>
          <TextInput style={s.input} value={firstName} onChangeText={setFirstName}
            placeholder="First name" placeholderTextColor={T.text3} />
          <TextInput style={s.input} value={gradeName} onChangeText={setGradeName}
            placeholder="Class (optional), e.g. Class 6" placeholderTextColor={T.text3} />
          <TextInput style={s.input} value={username} onChangeText={setUsername}
            placeholder="Username, e.g. aarav.k" placeholderTextColor={T.text3} autoCapitalize="none" autoCorrect={false} />
          <TextInput style={s.input} value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
            placeholder="PIN (4-6 digits)" placeholderTextColor={T.text3}
            keyboardType="number-pad" secureTextEntry maxLength={6} />
          <Text style={s.muted}>Your child signs in with the username and PIN on their own device.</Text>
          {addError ? <Text style={s.error}>{addError}</Text> : null}
          <View style={s.row}>
            <TouchableOpacity style={[s.primary, { flex: 1 }]} onPress={add} disabled={busyId !== null} accessibilityRole="button">
              {busyId === 'add' ? <ActivityIndicator color={T.surface} /> : <Text style={s.primaryText}>Add child</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={s.secondary} onPress={() => { setAdding(false); setAddError(''); }} accessibilityRole="button">
              <Text style={s.secondaryText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity style={s.addButton} onPress={() => setAdding(true)} accessibilityRole="button">
          <Text style={s.addButtonText}>+ Add a child</Text>
        </TouchableOpacity>
      )}

      <View style={s.card}>
        <Text style={s.cardTitle}>Parent PIN</Text>
        <Text style={s.muted}>Asked for when a child hands the phone back to you. Changing it needs your password.</Text>
        <TextInput style={s.input} value={currentPassword} onChangeText={setCurrentPassword}
          placeholder="Your password" placeholderTextColor={T.text3} secureTextEntry />
        <TextInput style={s.input} value={newParentPin}
          onChangeText={(t) => setNewParentPin(t.replace(/\D/g, '').slice(0, 4))}
          placeholder="New 4-digit PIN" placeholderTextColor={T.text3}
          keyboardType="number-pad" secureTextEntry maxLength={4} />
        <TouchableOpacity style={s.secondaryWide} onPress={saveParentPin} disabled={busyId !== null} accessibilityRole="button">
          <Text style={s.secondaryText}>Change parent PIN</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: T.surface, borderRadius: T.r, borderWidth: 1, borderColor: T.line, padding: 16, gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: T.text },
  muted: { fontSize: 13.5, lineHeight: 19, color: T.text3 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    backgroundColor: T.surface2, borderWidth: 1, borderColor: T.line, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, color: T.text,
  },
  primary: { backgroundColor: T.brand, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  primaryText: { color: T.surface, fontSize: 15, fontWeight: '700' },
  smallButton: { backgroundColor: T.brand, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 16 },
  secondary: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: T.line },
  secondaryWide: { paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: T.line, alignItems: 'center' },
  secondaryText: { color: T.text2, fontSize: 14, fontWeight: '600' },
  addButton: {
    borderRadius: T.r, borderWidth: 1.5, borderStyle: 'dashed', borderColor: T.brand,
    paddingVertical: 16, alignItems: 'center', backgroundColor: T.brand50,
  },
  addButtonText: { color: T.brand, fontSize: 15, fontWeight: '700' },
  error: { fontSize: 13.5, color: T.dangerInk, backgroundColor: T.danger50, borderRadius: 10, padding: 10 },
});
