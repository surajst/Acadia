import { isAxiosError } from 'axios';
import { useCallback, useContext, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { Bouncy, FadeIn } from '@/components/fun/Motion';
import Emoji3D from '@/components/kid/Emoji3D';
import { KidButton, KidCard, KidSection, kidText, useKidPalette } from '@/components/kid/KidChrome';
import { K, KF } from '@/components/kid/kidTheme';
import { ParentHero, ParentScreen, useFamilyChildren } from '@/components/parent/ParentChrome';
import {
  addFamilyChild, changeParentPin, openChildProfile, removeFamilyChild, updateFamilyChild, type ChildCard,
} from '@/services/api';
import { ask, notify, notifySuccess } from '@/utils/notify';
import { DataContext } from './_layout';

type Child = ChildCard;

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
  const kp = useKidPalette();
  const router = useRouter();
  const { startSession } = useAuth();
  const { refreshData } = useContext(DataContext);

  const { children, refresh, error: failed } = useFamilyChildren();
  const loadError = failed ? 'Could not load your children. Pull down to try again.' : '';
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

  const load = useCallback(() => refresh().catch(() => {}), [refresh]);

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

  if (children === null) return <ParentScreen loading error={loadError || undefined}>{null}</ParentScreen>;

  return (
    <ParentScreen onRefresh={onRefresh} refreshing={refreshing}>
      <ParentHero title="Children" emoji="🧸"
        subtitle="Add your children, hand them the phone, and look after their PINs." />
      <View style={f.body}>
        {loadError ? <Text style={f.error}>{loadError}</Text> : null}

        {children.length === 0 && !adding ? (
          <KidCard tone="accent" style={f.row}>
            <Emoji3D emoji="🧒" size={48} />
            <View style={{ flex: 1 }}>
              <Text style={kidText.title}>Add your first child</Text>
              <Text style={kidText.muted}>
                Each child gets a username and a PIN. They can use ACADIA on this phone -- hand it over from here --
                or sign in on their own device.
              </Text>
            </View>
          </KidCard>
        ) : null}

        {children.map((c, i) => (
          <FadeIn key={c.id} delay={i * 60}>
            <KidCard testID={`family-child-${c.firstName}`} style={{ gap: 12 }}>
              <View style={f.row}>
                <View style={[f.avatar, { backgroundColor: kp.accentSoft }]}><Emoji3D emoji={c.avatar ?? '🦊'} size={40} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={kidText.big}>{c.firstName} {c.lastName ?? ''}</Text>
                  <Text style={kidText.muted}>
                    {[c.gradeName && c.gradeName !== 'Home' ? c.gradeName : null, c.username ? `@${c.username}` : null,
                      c.level ? `Level ${c.level.level}` : null, `${c.xp} XP`].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </View>
              <KidButton label={`Hand the phone to ${c.firstName}`} busy={busyId === c.id} disabled={busyId !== null}
                onPress={() => openAs(c)} />
              <View style={[f.row, { gap: 8, flexWrap: 'wrap' }]}>
                <KidButton small kind="ghost" label="📈 Progress" onPress={() => router.push(`/child-progress?id=${c.id}` as never)} />
                <KidButton small kind="ghost" label="🧭 Interests" onPress={() => router.push(`/child-interests?id=${c.id}` as never)} />
                <KidButton small kind="ghost" label="🔑 PIN" accessibilityLabel={`Change ${c.firstName}'s PIN`}
                  onPress={() => { setPinFor(pinFor === c.id ? null : c.id); setNewChildPin(''); }} />
                <Bouncy onPress={() => remove(c)} sound={false} accessibilityLabel={`Remove ${c.firstName}`}>
                  <Text style={f.remove}>Remove</Text>
                </Bouncy>
              </View>
              {pinFor === c.id ? (
                <View style={f.row}>
                  <TextInput style={[f.input, { flex: 1 }]} value={newChildPin}
                    onChangeText={(t) => setNewChildPin(t.replace(/\D/g, '').slice(0, 6))}
                    placeholder="New PIN (4-6 digits)" placeholderTextColor={K.text3}
                    keyboardType="number-pad" secureTextEntry maxLength={6} />
                  <KidButton small label="Save" onPress={() => saveChildPin(c)} />
                </View>
              ) : null}
            </KidCard>
          </FadeIn>
        ))}

        {adding ? (
          <KidCard style={{ gap: 10 }}>
            <Text style={kidText.title}>Add a child</Text>
            <TextInput style={f.input} value={firstName} onChangeText={setFirstName}
              placeholder="First name" placeholderTextColor={K.text3} />
            <TextInput style={f.input} value={gradeName} onChangeText={setGradeName}
              placeholder="Class (optional), e.g. Class 6" placeholderTextColor={K.text3} />
            <TextInput style={f.input} value={username} onChangeText={setUsername}
              placeholder="Username, e.g. aarav.k" placeholderTextColor={K.text3} autoCapitalize="none" autoCorrect={false} />
            <TextInput style={f.input} value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="PIN (4-6 digits)" placeholderTextColor={K.text3}
              keyboardType="number-pad" secureTextEntry maxLength={6} />
            <Text style={kidText.muted}>Your child signs in with the username and PIN on their own device.</Text>
            {addError ? <Text style={f.error}>{addError}</Text> : null}
            <View style={f.row}>
              <KidButton label="Add child" busy={busyId === 'add'} disabled={busyId !== null} onPress={add} style={{ flex: 1 }} />
              <KidButton kind="ghost" label="Cancel" onPress={() => { setAdding(false); setAddError(''); }} />
            </View>
          </KidCard>
        ) : (
          <Bouncy onPress={() => setAdding(true)} accessibilityLabel="Add a child" style={[f.add, { borderColor: kp.accent }]}>
            <Text style={[f.addText, { color: kp.accentInk }]}>+ Add a child</Text>
          </Bouncy>
        )}

        <View>
          <KidSection emoji="🔒" title="Parent PIN" />
          <KidCard style={{ gap: 10 }}>
            <Text style={kidText.muted}>Asked for when a child hands the phone back to you. Changing it needs your password.</Text>
            <TextInput style={f.input} value={currentPassword} onChangeText={setCurrentPassword}
              placeholder="Your password" placeholderTextColor={K.text3} secureTextEntry />
            <TextInput style={f.input} value={newParentPin}
              onChangeText={(t) => setNewParentPin(t.replace(/\D/g, '').slice(0, 4))}
              placeholder="New 4-digit PIN" placeholderTextColor={K.text3}
              keyboardType="number-pad" secureTextEntry maxLength={4} />
            <KidButton kind="ghost" label="Change parent PIN" busy={busyId === 'parent-pin'} disabled={busyId !== null} onPress={saveParentPin} />
          </KidCard>
        </View>
      </View>
    </ParentScreen>
  );
}

const f = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  input: {
    fontFamily: KF.bold, fontSize: 15, color: K.ink, backgroundColor: K.bg, borderRadius: 16,
    borderWidth: 1.5, borderColor: K.line, paddingHorizontal: 14, paddingVertical: 12,
  },
  remove: { fontFamily: KF.heavy, fontSize: 13.5, color: '#B42318', paddingHorizontal: 8, paddingVertical: 8 },
  add: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 22, paddingVertical: 16, alignItems: 'center', backgroundColor: K.white },
  addText: { fontFamily: KF.black, fontSize: 16 },
  error: { fontFamily: KF.bold, fontSize: 13.5, color: '#9F1239', backgroundColor: '#FFE4E6', borderRadius: 12, padding: 10 },
});
