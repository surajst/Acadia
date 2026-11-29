import { isAxiosError } from 'axios';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { openParentProfile } from '@/services/api';
import { oops, whoosh } from '@/utils/feedback';
import { useTheme, type Theme } from '@/context/ThemeContext';

/**
 * A child's profile handing the phone back to the parent.
 *
 * The parent PIN is the only thing between a child and the parent's profile
 * (which can add or remove children and approve their own quests), so it is
 * asked for here every time. Five wrong PINs lock the switch for fifteen
 * minutes on the server; the message says so.
 */
export default function SwitchParentScreen() {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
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
    <View style={s.page}>
      <View style={s.card}>
        <Text style={s.title} accessibilityRole="header">Parent PIN</Text>
        <Text style={s.muted}>
          {firstName ? `${firstName}, ask` : 'Ask'} your parent to enter their 4-digit PIN to switch to their profile.
        </Text>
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
          placeholderTextColor={T.text4}
          accessibilityLabel="Parent PIN"
          testID="parent-pin"
        />
        {busy && <ActivityIndicator color={T.brand} />}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        <TouchableOpacity style={s.back} onPress={() => router.back()} accessibilityRole="button">
          <Text style={s.backText}>Stay as {firstName || 'me'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg, padding: 16, justifyContent: 'center' },
  card: {
    backgroundColor: T.surface, borderRadius: T.r, borderWidth: 1, borderColor: T.line,
    padding: 20, gap: 14, alignItems: 'stretch', maxWidth: 420, width: '100%', alignSelf: 'center',
  },
  title: { fontSize: 22, fontWeight: '700', color: T.text, textAlign: 'center' },
  muted: { fontSize: 14, lineHeight: 20, color: T.text3, textAlign: 'center' },
  pin: {
    alignSelf: 'center', width: 200, textAlign: 'center', fontSize: 32, letterSpacing: 16,
    backgroundColor: T.surface2, borderWidth: 1, borderColor: T.line, borderRadius: 14,
    paddingVertical: 12, color: T.text,
  },
  error: { fontSize: 13.5, color: T.dangerInk, backgroundColor: T.danger50, borderRadius: 10, padding: 10, textAlign: 'center' },
  back: { alignSelf: 'center', padding: 8 },
  backText: { color: T.text3, fontSize: 14, fontWeight: '600' },
});
