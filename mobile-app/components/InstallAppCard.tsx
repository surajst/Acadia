import { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { useInstallApp } from '@/utils/pwa';

/**
 * "Install ACADIA" for the web app. Renders nothing in the native app, in an
 * already-installed copy, or in a browser that cannot install it.
 */
export default function InstallAppCard({ style }: { style?: ViewStyle }) {
  const T = useTheme();
  const styles = useMemo(() => makeStyles(T), [T]);
  const { kind, install } = useInstallApp();

  if (kind === 'none') return null;

  return (
    <View style={[styles.card, style]} testID="install-app-card">
      <View style={styles.text}>
        <Text style={styles.title}>Install the ACADIA app</Text>
        <Text style={styles.body}>
          {kind === 'prompt'
            ? 'Open ACADIA from your home screen, like any other app.'
            : 'Tap the Share button in Safari, then “Add to Home Screen”.'}
        </Text>
      </View>
      {kind === 'prompt' && (
        <TouchableOpacity
          style={styles.button}
          onPress={install}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Install</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: T.surface, borderRadius: T.r,
    borderWidth: 1, borderColor: T.line,
    paddingVertical: 14, paddingHorizontal: 16,
  },
  text: { flex: 1, gap: 2 },
  title: { color: T.text, fontSize: 14.5, fontWeight: '700' },
  body: { color: T.text3, fontSize: 13, lineHeight: 18 },
  button: {
    backgroundColor: T.brand, borderRadius: 10,
    paddingVertical: 10, paddingHorizontal: 16,
  },
  buttonText: { color: T.surface, fontSize: 14, fontWeight: '700' },
});
