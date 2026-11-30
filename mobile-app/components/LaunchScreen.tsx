import { Image, StyleSheet, Text, View } from 'react-native';
import T from '../constants/theme';
import { BouncingDots, Breathe } from './fun/Loaders';

const WORDS_WIDTH = 240;

/**
 * What the app shows while it starts: the ACADIA mark, the name, and "by
 * Concept", so every launch says whose product this is.
 *
 * The mark is the same image, size and background as the native splash
 * (app.json, expo-splash-screen: splash-icon.png at imageWidth 96 on #FAF9FC),
 * so on a phone the native splash hands over to this screen without a jump;
 * the name and the line under it simply appear beneath the mark.
 *
 * Plain theme constants rather than useTheme(): this renders before the user's
 * chosen palette has loaded, and in the static HTML the web build serves first.
 */
export default function LaunchScreen({ loading = true }: { loading?: boolean }) {
  return (
    <View style={styles.root} testID="launch-screen" accessibilityLabel="ACADIA by Concept">
      {/* The mark sits dead centre, exactly where the native splash drew it; the
          words hang below it rather than pushing it up. */}
      <View>
        {/* The mark breathes and three dots hop under the words, so a slow
            network reads as "working on it" rather than a frozen screen. */}
        <Breathe>
          <Image
            source={require('../assets/images/acadia-mark.png')}
            style={styles.mark}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        </Breathe>
        <View style={styles.words}>
          <Text style={styles.name}>ACADIA</Text>
          <Text style={styles.by}>by Concept</Text>
          {loading ? <BouncingDots color={T.brand} size={8} style={{ marginTop: 22 }} /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.bg,
  },
  // 237x192 source, shown at the native splash's imageWidth.
  mark: { width: 96, height: 78 },
  words: {
    position: 'absolute',
    top: '100%',
    left: (96 - WORDS_WIDTH) / 2,
    width: WORDS_WIDTH,
    alignItems: 'center',
  },
  name: {
    marginTop: 20,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: 6,
    color: T.text,
  },
  by: {
    marginTop: 6,
    fontSize: 13,
    letterSpacing: 0.5,
    color: T.text3,
  },
});
