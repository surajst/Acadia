import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BouncingDots, Shimmer } from '../fun/Loaders';
import { Float, useReducedMotion } from '../fun/Motion';
import Emoji3D from './Emoji3D';
import { K, KF, cardShadow } from './kidTheme';
import Sky from './Sky';

const PICTURES = ['⭐', '🪙', '🎁', '🏆', '🚀'];
const LINES = ['Getting your quests…', 'Counting your coins…', 'Polishing your badges…', 'Almost there…'];

/**
 * What a kid screen shows while its first data is on the way: the sky with a
 * bobbing picture that changes every moment, a cheerful line, hopping dots,
 * and the shape of the cards that are coming. Only the first visit sees it;
 * after that the screen opens straight away from what was already loaded.
 */
export default function KidLoader({ error, pictures = PICTURES, lines = LINES, calm = false }: {
  error?: string; pictures?: string[]; lines?: string[];
  /** The grown-ups' version: a plain sky, a smaller picture. */
  calm?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);

  useEffect(() => {
    if (reduced || error) return;
    const t = setInterval(() => setI((n) => n + 1), 900);
    return () => clearInterval(t);
  }, [reduced, error]);

  return (
    <View style={{ flex: 1, backgroundColor: K.bg }} accessibilityLabel={error ?? 'Loading'}>
      <Sky calm={calm} style={{ paddingTop: insets.top + 28, paddingBottom: 44, alignItems: 'center' }}>
        <Float amount={8} duration={700}>
          <Emoji3D emoji={error ? '☁️' : pictures[i % pictures.length]} size={calm ? 64 : 92} />
        </Float>
        <Text style={s.line}>{error ?? lines[i % lines.length]}</Text>
        {error ? null : <BouncingDots color={K.white} size={9} style={{ marginTop: 10 }} />}
      </Sky>
      {error ? null : (
        <View style={s.body}>
          {[0, 1, 2].map((n) => (
            <View key={n} style={[s.card, cardShadow]}>
              <Shimmer style={s.tile} />
              <View style={{ flex: 1, gap: 8 }}>
                <Shimmer style={{ height: 14, width: n === 1 ? '55%' : '75%' }} />
                <Shimmer style={{ height: 12, width: '35%' }} />
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  line: { fontFamily: KF.heavy, fontSize: 17, color: K.white, marginTop: 14, textAlign: 'center', paddingHorizontal: 24 },
  body: { padding: 16, gap: 12, marginTop: -22 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: K.white, borderRadius: 24, padding: 14 },
  tile: { width: 56, height: 56, borderRadius: 18 },
});
