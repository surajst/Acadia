import { isAxiosError } from 'axios';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { openParentProfile } from '@/services/api';
import { oops, whoosh } from '@/utils/feedback';
import { KidButton, KidCard, KidScreen, PageHero } from '@/components/kid/KidChrome';
import { K, KF } from '@/components/kid/kidTheme';

/**
 * A child's profile handing the phone back to the parent.
 *
 * The parent PIN is the only thing between a child and the parent's profile
 * (which can add or remove children and approve their own quests), so it is
 * asked for here every time. Five wrong PINs lock the switch for fifteen
 * minutes on the server; the message says so.
 */
export default function SwitchParentScreen() {
  const router = useRouter();
  const { startSession, firstName } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (value: string) => {
    if (!/^\d{4}$/.test(value)) return;
    setBusy(true);
    setError('');
    try {
      const session = await openParentProfile(value);
      whoosh();
      await startSession(session);
      router.replace('/' as never);
    } catch (e) {
      oops();
      setPin('');
      setError(isAxiosError(e) && e.response?.data?.error
        ? String(e.response.data.error)
        : 'Could not switch. Check your connection and try again.');
      setBusy(false);
    }
  };

  return (
    <KidScreen tabs={false}>
      <PageHero title="Parent PIN" emoji="🔒"
        subtitle={`${firstName ? `${firstName}, ask` : 'Ask'} your parent to enter their 4-digit PIN to switch to their profile.`} />
      <View style={s.body}>
        <KidCard style={{ gap: 14, alignItems: 'stretch' }}>
          <TextInput
            style={s.pin}
            value={pin}
            onChangeText={(t) => {
              const v = t.replace(/\D/g, '').slice(0, 4);
              setPin(v);
              if (v.length === 4) void submit(v);
            }}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            autoFocus
            editable={!busy}
            placeholder="••••"
            placeholderTextColor={K.text3}
            accessibilityLabel="Parent PIN"
            testID="parent-pin"
          />
          {busy && <ActivityIndicator color={K.ink} />}
          {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
          <KidButton kind="ghost" label={`Stay as ${firstName || 'me'}`} onPress={() => router.back()} />
        </KidCard>
      </View>
    </KidScreen>
  );
}

const s = StyleSheet.create({
  body: { padding: 16, paddingTop: 20, maxWidth: 460, width: '100%', alignSelf: 'center' },
  pin: {
    alignSelf: 'center', width: 220, textAlign: 'center', fontSize: 32, letterSpacing: 16, fontFamily: KF.black,
    backgroundColor: K.bg, borderWidth: 2, borderColor: K.line, borderRadius: 18, paddingVertical: 12, color: K.ink,
  },
  error: { fontFamily: KF.bold, fontSize: 13.5, color: '#9F1239', backgroundColor: '#FFE4E6', borderRadius: 12, padding: 10, textAlign: 'center' },
});
