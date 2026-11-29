import { isAxiosError } from 'axios';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View,
} from 'react-native';

import { useAuth } from '@/context/AuthContext';
import { familySignup } from '@/services/api';
import { useTheme, type Theme } from '../context/ThemeContext';

const PRIVACY_URL = 'https://acadia.concept-edu.com/privacy';

/**
 * Creating a family account: a parent using ACADIA without a school.
 *
 * The parent picks a 4-digit PIN here as well as a password. The PIN is what
 * stands between a child's profile and the parent's on a shared phone, so
 * asking for it now means the switch is protected from the first child added.
 *
 * A standalone page in the AGENTS.md sense, so it scrolls: every field and the
 * button stay reachable at 200% zoom and with the keyboard open.
 */
export default function FamilySignup({ onCancel }: { onCancel: () => void }) {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const { startSession } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (!fullName.trim() || !email.trim() || !password) {
      setError('Please fill in your name, email and password.');
      return;
    }
    if (password.length < 8) {
      setError('Choose a password of at least 8 characters.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError('Choose a 4-digit parent PIN.');
      return;
    }
    if (!consent) {
      setError('Please confirm you are the parent or guardian.');
      return;
    }
    setBusy(true);
    try {
      const session = await familySignup({ fullName: fullName.trim(), email: email.trim(), password, pin, consent });
      await startSession(session);
    } catch (e) {
      setError(isAxiosError(e) && e.response?.data?.error
        ? e.response.data.error
        : 'Could not create the account. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <Text style={s.title} accessibilityRole="header">Create a family account</Text>
          <Text style={s.lead}>
            For parents using ACADIA at home, without a school. Add your children next, set them
            quests and rewards, and let them use the app on your phone or their own.
          </Text>

          <Field label="Your name" s={s}>
            <TextInput style={s.input} value={fullName} onChangeText={setFullName}
              placeholder="Full name" placeholderTextColor={T.text3} autoComplete="name" />
          </Field>
          <Field label="Email" s={s}>
            <TextInput style={s.input} value={email} onChangeText={setEmail}
              placeholder="you@example.com" placeholderTextColor={T.text3}
              autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          </Field>
          <Field label="Password" s={s}>
            <TextInput style={s.input} value={password} onChangeText={setPassword}
              placeholder="At least 8 characters" placeholderTextColor={T.text3}
              secureTextEntry autoComplete="new-password" />
          </Field>
          <Field label="Parent PIN" hint="4 digits. You'll need it to get back to your profile after a child uses the app." s={s}>
            <TextInput style={s.input} value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, '').slice(0, 4))}
              placeholder="4-digit PIN" placeholderTextColor={T.text3}
              keyboardType="number-pad" secureTextEntry maxLength={4} />
          </Field>

          <TouchableOpacity
            style={s.consentRow}
            onPress={() => setConsent((c) => !c)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            testID="family-consent"
          >
            <View style={[s.box, consent && s.boxOn]}>{consent && <Text style={s.tick}>✓</Text>}</View>
            <Text style={s.consentText}>
              I am the parent or legal guardian of the children I add, and I agree to the{' '}
              <Text style={s.link} onPress={() => Linking.openURL(PRIVACY_URL)}>privacy policy</Text>.
            </Text>
          </TouchableOpacity>

          {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}

          <TouchableOpacity style={[s.button, busy && s.buttonBusy]} onPress={submit} disabled={busy}
            accessibilityRole="button">
            {busy ? <ActivityIndicator color={T.surface} /> : <Text style={s.buttonText}>Create account</Text>}
          </TouchableOpacity>

          <TouchableOpacity style={s.back} onPress={onCancel} accessibilityRole="button">
            <Text style={s.backText}>Back to sign in</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, hint, children, s }: {
  label: string; hint?: string; children: React.ReactNode; s: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      {children}
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: {
    backgroundColor: T.surface, borderRadius: T.r, borderWidth: 1, borderColor: T.line,
    padding: 16, gap: 12, maxWidth: 480, width: '100%', alignSelf: 'center',
  },
  title: { fontSize: 22, fontWeight: '700', color: T.text },
  lead: { fontSize: 14, lineHeight: 20, color: T.text3 },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, color: T.text2, textTransform: 'uppercase' },
  hint: { fontSize: 12.5, lineHeight: 17, color: T.text3 },
  input: {
    backgroundColor: T.surface2, borderWidth: 1, borderColor: T.line, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, color: T.text,
  },
  consentRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 4 },
  box: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: T.lineStrong,
    alignItems: 'center', justifyContent: 'center', marginTop: 1,
  },
  boxOn: { backgroundColor: T.brand, borderColor: T.brand },
  tick: { color: T.surface, fontSize: 14, fontWeight: '800' },
  consentText: { flex: 1, fontSize: 13.5, lineHeight: 19, color: T.text2 },
  link: { color: T.brand, fontWeight: '600', textDecorationLine: 'underline' },
  error: { fontSize: 13.5, color: T.dangerInk, backgroundColor: T.danger50, borderRadius: 10, padding: 10 },
  button: {
    backgroundColor: T.brand, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 4,
  },
  buttonBusy: { opacity: 0.7 },
  buttonText: { color: T.surface, fontSize: 16, fontWeight: '700' },
  back: { alignSelf: 'center', padding: 8 },
  backText: { color: T.text3, fontSize: 14, fontWeight: '600' },
});
