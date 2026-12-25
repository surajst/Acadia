import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { C, useLook } from '../brand/look';

export type SwitcherChild = { id: string; firstName: string };

/** Which child the page is about. One chip per child; the chosen one is filled. */
export default function ChildSwitcher({ kids, selectedId, onSelect }: {
  kids: SwitcherChild[]; selectedId: string | null | undefined; onSelect: (id: string) => void;
}) {
  const look = useLook();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} testID="child-switcher">
      {kids.map((k) => {
        const on = k.id === selectedId;
        return (
          <Pressable key={k.id} onPress={() => { if (!on) onSelect(k.id); }} testID={`child-chip-${k.firstName}`}
            accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on}
            accessibilityLabel={on ? `${k.firstName}, showing` : `Show ${k.firstName}`}
            style={[s.chip, on ? { backgroundColor: look.brand, borderColor: look.brand } : null]}>
            <View style={[s.initial, { backgroundColor: on ? 'rgba(255,255,255,0.22)' : look.soft }]}>
              <Text style={[s.letter, { color: on ? C.white : look.ink }]}>{k.firstName.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={[s.name, { color: on ? C.white : C.text2 }]}>{k.firstName}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { gap: 10, paddingTop: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, paddingLeft: 8, paddingRight: 16, borderRadius: 21, borderWidth: 1, borderColor: C.rule, backgroundColor: C.card },
  initial: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 13, fontWeight: '800' },
  name: { fontSize: 15, fontWeight: '700' },
});
