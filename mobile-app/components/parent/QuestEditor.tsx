import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { oops } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { Bouncy, FadeIn } from '../fun/Motion';
import { KidButton, kidText, useKidPalette } from '../kid/KidChrome';
import { K, KF } from '../kid/kidTheme';

export type QuestEdit = { title: string; xp: number; bonus?: number };

/**
 * Change a quest's name and XP in place: XP from a few suggestions or typed.
 * Daily quests also have their finishing bonus here. Saving returns true when
 * it worked, so the editor closes; otherwise it stays open with what was typed.
 */
export default function QuestEditor({
  name, initial, xpChoices, maxXp, xpLabel = 'XP', bonusChoices, maxBonus, onSave, onCancel,
}: {
  /** Used in labels, e.g. "Make your bed". */
  name: string;
  initial: QuestEdit;
  xpChoices: number[];
  maxXp: number;
  xpLabel?: string;
  /** Daily quests only. */
  bonusChoices?: number[];
  maxBonus?: number;
  onSave: (edit: QuestEdit) => Promise<boolean>;
  onCancel: () => void;
}) {
  const p = useKidPalette();
  const [title, setTitle] = useState(initial.title);
  const [xp, setXp] = useState(String(initial.xp));
  const [bonus, setBonus] = useState(String(initial.bonus ?? 0));
  const [saving, setSaving] = useState(false);

  const chips = (values: number[], current: string, set: (v: string) => void, label: (n: number) => string) =>
    values.map((n) => {
      const on = parseInt(current, 10) === n;
      return (
        <Bouncy key={n} onPress={() => set(String(n))} sound={false} accessibilityLabel={label(n)}
          style={[s.chip, on ? { backgroundColor: p.accent, borderColor: p.accent } : null]}>
          <Text style={[s.chipText, { color: on ? K.white : K.text2 }]}>{n}</Text>
        </Bouncy>
      );
    });

  const save = async () => {
    const t = title.trim();
    const x = parseInt(xp, 10);
    const b = parseInt(bonus, 10);
    if (!t) { oops(); notify('Not saved', 'Give the quest a name.'); return; }
    if (!(x >= 1 && x <= maxXp)) { oops(); notify('Not saved', `${xpLabel} must be 1 to ${maxXp}.`); return; }
    if (bonusChoices && !(b >= 0 && b <= (maxBonus ?? 0))) { oops(); notify('Not saved', `The bonus must be 0 to ${maxBonus}.`); return; }
    setSaving(true);
    try {
      await onSave({ title: t, xp: x, ...(bonusChoices ? { bonus: b } : {}) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <FadeIn>
      <View style={s.box} testID={`edit-form-${name}`}>
        <Text style={s.label}>NAME</Text>
        <TextInput style={s.input} value={title} onChangeText={setTitle} maxLength={120}
          accessibilityLabel={`Name for ${name}`} placeholderTextColor={K.text3} />
        <Text style={s.label}>{xpLabel.toUpperCase()}</Text>
        <View style={s.chips}>
          {chips(xpChoices, xp, setXp, (n) => `${n} ${xpLabel}`)}
          <TextInput style={[s.input, s.num]} value={xp} keyboardType="number-pad"
            onChangeText={(v) => setXp(v.replace(/\D/g, '').slice(0, 4))} accessibilityLabel={`${xpLabel} for ${name}`} />
        </View>
        {bonusChoices ? (
          <>
            <Text style={s.label}>BONUS XP</Text>
            <View style={s.chips}>
              {chips(bonusChoices, bonus, setBonus, (n) => `Bonus ${n} XP`)}
              <TextInput style={[s.input, s.num]} value={bonus} keyboardType="number-pad"
                onChangeText={(v) => setBonus(v.replace(/\D/g, '').slice(0, 4))} accessibilityLabel={`Bonus XP for ${name}`} />
            </View>
          </>
        ) : null}
        <View style={s.actions}>
          <KidButton label="Save changes" busy={saving} disabled={saving} onPress={save} style={{ flex: 1 }}
            accessibilityLabel={`Save changes to ${name}`} />
          <KidButton kind="ghost" label="Cancel" disabled={saving} onPress={onCancel} />
        </View>
        <Text style={[kidText.muted, { fontSize: 12 }]}>Changes apply to what’s still to be approved.</Text>
      </View>
    </FadeIn>
  );
}

/** The small "Edit" link that opens the editor. */
export function EditLink({ name, onPress }: { name: string; onPress: () => void }) {
  const p = useKidPalette();
  return (
    <Bouncy onPress={onPress} sound={false} accessibilityLabel={`Edit ${name}`} style={s.link}>
      <Text style={[s.linkText, { color: p.accentInk }]}>✏️ Edit</Text>
    </Bouncy>
  );
}

const s = StyleSheet.create({
  box: { gap: 8, backgroundColor: K.bg, borderRadius: 18, padding: 12, borderWidth: 1.5, borderColor: K.line },
  label: { fontFamily: KF.heavy, fontSize: 11.5, color: K.text3, letterSpacing: 0.5 },
  input: {
    fontFamily: KF.bold, fontSize: 15, color: K.ink, backgroundColor: K.white, borderRadius: 14,
    borderWidth: 1.5, borderColor: K.line, paddingHorizontal: 12, paddingVertical: 10,
  },
  num: { width: 72, paddingVertical: 7, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1.5, borderColor: K.line, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: K.white },
  chipText: { fontFamily: KF.heavy, fontSize: 13.5 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  link: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 999 },
  linkText: { fontFamily: KF.heavy, fontSize: 13 },
});
