import { isAxiosError } from 'axios';
import { useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Image, KeyboardAvoidingView, Platform } from 'react-native';
import { Redirect } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { login as authenticate } from '@/services/api';
import { useTheme, type Theme } from '../context/ThemeContext';
import InstallAppCard from '../components/InstallAppCard';
import FamilySignup from '../components/FamilySignup';

export default function LoginScreen() {
  const T = useTheme();
  const styles = useMemo(() => makeStyles(T), [T]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { startSession, userToken } = useAuth();
  // The sign-in form, or creating a family account (parents without a school).
  const [mode, setMode] = useState<'login' | 'family'>('login');

  if (userToken) {
    return <Redirect href="/(tabs)" />;
  }

  const handleLogin = async (): Promise<void> => {
    setErrorMsg('');
    if (!email || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }
    setLoading(true);
    try {
      const response = await authenticate(email, password);
      await startSession(response.data);
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 401) {
        setErrorMsg('Incorrect email, username, password or PIN.');
      } else if (isAxiosError(error) && error.response?.status === 429) {
        // A family account locked after repeated wrong PINs, or the per-device limit.
        setErrorMsg(error.response?.data?.error ?? 'Too many attempts. Please wait a few minutes.');
      } else {
        setErrorMsg('Network error. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'family') {
    return <FamilySignup onCancel={() => setMode('login')} />;
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.container}>

        {/* Logo block */}
        <View style={styles.logoBlock}>
          <View style={styles.logoClip}>
            <Image
              source={require('../assets/images/acadia-logo.png')}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>
          <Text style={styles.brandWord}>ACADIA</Text>
          <Text style={styles.tagline}>Connect · Manage · Empower</Text>
          <View style={styles.divider} />
        </View>

        {/* Form block */}
        <View style={styles.formBlock}>
          <Text style={styles.signInLabel}>Sign in to your account</Text>

          <View style={styles.inputWrap}>
            <Text style={styles.inputLabel}>Email or username</Text>
            <TextInput
              style={styles.input}
              placeholder="Email / Username"
              placeholderTextColor={T.text2}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          <View style={styles.inputWrap}>
            <Text style={styles.inputLabel}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={T.text2}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <Text style={styles.hint}>Children: sign in with your username and PIN.</Text>

          {errorMsg ? (
            <View style={styles.errorWrap}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={T.surface} />
            ) : (
              <Text style={styles.buttonText}>Log In</Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.familyLink}
          onPress={() => { setErrorMsg(''); setMode('family'); }}
          accessibilityRole="button"
        >
          <Text style={styles.familyLinkText}>
            Not with a school? <Text style={styles.familyLinkStrong}>Create a family account</Text>
          </Text>
        </TouchableOpacity>

        <InstallAppCard style={{ marginBottom: 20 }} />

        {/* Footer */}
        <Text style={styles.footer}>Secure Portal · School Management System</Text>

      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: T.bg,
  },
  container: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: 'center',
  },
  logoBlock: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoClip: {
    width: 140,
    height: 90,
    overflow: 'hidden',
    alignItems: 'center',
  },
  logo: {
    width: 140,
    height: 140,
  },
  brandWord: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 5,
    color: T.text,
    marginTop: 4,
  },
  tagline: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 2,
    color: T.text3,
    textTransform: 'uppercase',
    marginTop: 4,
    marginBottom: 20,
  },
  divider: {
    width: 40,
    height: 1,
    backgroundColor: T.line,
  },
  formBlock: {
    backgroundColor: T.surface,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: T.line,
    marginBottom: 24,
  },
  signInLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: T.text3,
    marginBottom: 20,
  },
  inputWrap: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: T.text3,
    letterSpacing: 0.5,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: T.bg,
    borderRadius: 10,
    padding: 14,
    color: T.text,
    fontSize: 15,
    borderWidth: 1,
    borderColor: T.line,
  },
  errorWrap: {
    backgroundColor: '#ef444415',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#ef444430',
  },
  errorText: {
    color: T.danger,
    fontSize: 13,
    textAlign: 'center',
  },
  button: {
    backgroundColor: T.brand,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: T.surface,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  hint: {
    fontSize: 12.5,
    color: T.text3,
    marginTop: -4,
    marginBottom: 12,
  },
  familyLink: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 16,
  },
  familyLinkText: {
    fontSize: 14,
    color: T.text3,
    textAlign: 'center',
  },
  familyLinkStrong: {
    color: T.brand,
    fontWeight: '700',
  },
  footer: {
    textAlign: 'center',
    fontSize: 12,
    // Also the border token used as text, same as the syllabus headings.
    color: T.text3,
    letterSpacing: 0.5,
  },
});