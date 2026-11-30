import { isAxiosError } from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';

import { Card, SectionTitle } from '@/components/family/Bits';
import { celebrate } from '@/components/fun/Celebration';
import { Bouncy, FadeIn } from '@/components/fun/Motion';
import Emoji3D from '@/components/kid/Emoji3D';
import { KidButton, KidCard, KidScreen, KidSection, PageHero, kidText, useKidPalette } from '@/components/kid/KidChrome';
import { K, KF, cardShadow } from '@/components/kid/kidTheme';
import { useAuth } from '@/context/AuthContext';
import { useTheme, type Theme } from '@/context/ThemeContext';
import {
  getChildVolunteerTasks, getFamilyChildren, getMyVolunteerTasks, reviewVolunteerTask, submitVolunteerTask,
  type VolunteerTask,
} from '@/services/api';
import { KID_VOLUNTEER, useCached } from '@/utils/cache';
import { oops, success, tap } from '@/utils/feedback';
import { notify } from '@/utils/notify';

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

/** Ideas to start from: a tap fills in the title and picture. */
const IDEAS: [string, string][] = [
  ['🍳', 'Helped cook dinner'], ['🧺', 'Folded the laundry'], ['🌱', 'Watered the plants'],
  ['🧹', 'Cleaned without being asked'], ['👵', 'Helped grandma or grandpa'], ['🐶', 'Fed the pet'],
  ['📚', 'Read to my sibling'], ['🛒', 'Helped with shopping'], ['🍽️', 'Washed the dishes'],
];

/**
 * Volunteer tasks: something helpful a child did that nobody set as a quest.
 * The child writes it up (and can add a photo) and sends it; a parent rewards it
 * with the XP they think it deserves, or not, with a word either way.
 */
export default function VolunteerScreen() {
  const { userRole } = useAuth();
  return userRole === 'STUDENT' ? <KidVolunteer /> : <ParentVolunteer />;
}

function StatusLine({ t }: { t: VolunteerTask }) {
  if (t.status === 'SUBMITTED') return <Text style={{ fontFamily: KF.heavy, fontSize: 13, color: K.orangeInk }}>⏳ Waiting for your parent</Text>;
  if (t.status === 'REWARDED') return <Text style={{ fontFamily: KF.black, fontSize: 13.5, color: K.greenInk }}>🎉 Rewarded +{t.xp} XP</Text>;
  return <Text style={{ fontFamily: KF.heavy, fontSize: 13, color: K.text3 }}>Thanks for helping! No XP this time</Text>;
}

// ─── Child ──────────────────────────────────────────────────────────────────

function KidVolunteer() {
  const kp = useKidPalette();
  const { data: cached, refresh } = useCached<VolunteerTask[]>(KID_VOLUNTEER, getMyVolunteerTasks);
  const list = cached ?? null;
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🙋');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<{ uri: string; mimeType?: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => refresh().catch(() => {}), [refresh]);

  const pick = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      notify('Photos not allowed', 'Allow photos in Settings to add one.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5 });
    if (!result.canceled && result.assets?.length) {
      tap();
      setPhoto({ uri: result.assets[0].uri, mimeType: result.assets[0].mimeType });
    }
  };

  const send = async () => {
    if (!title.trim()) { oops(); notify('What did you do?', 'Give it a short name, like "Washed the car".'); return; }
    setBusy(true);
    try {
      await submitVolunteerTask({ title: title.trim(), note: note.trim() || undefined, emoji, photo });
      celebrate({ kind: 'success', emoji: '🙌', title: 'Sent to your parent!', subtitle: 'They’ll decide how many XP it’s worth.' });
      setTitle(''); setNote(''); setPhoto(null); setEmoji('🙋');
      await load();
    } catch (e) {
      oops();
      notify('Not sent', errorText(e, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KidScreen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <PageHero title="Helped out" emoji="🙋" subtitle="Did something helpful on your own? Tell your parent -- they can reward it with XP!" />

      <View style={k.body}>
        <View>
          <KidSection emoji="💡" title="Ideas" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 10, paddingLeft: 2 }}>
            {IDEAS.map(([e, t]) => (
              <Bouncy key={t} onPress={() => { setEmoji(e); setTitle(t); }} accessibilityLabel={t}
                style={[k.idea, cardShadow, title === t ? { borderColor: kp.accent, backgroundColor: kp.accentSoft } : null]}>
                <Emoji3D emoji={e} size={40} />
                <Text style={k.ideaText} numberOfLines={2}>{t}</Text>
              </Bouncy>
            ))}
          </ScrollView>
        </View>

        <KidCard testID="volunteer-form" style={{ gap: 12 }}>
          <View style={k.row}>
            <View style={[k.tile, { backgroundColor: kp.accentSoft }]}><Emoji3D emoji={emoji} size={40} /></View>
            <TextInput style={[k.input, { flex: 1 }]} value={title} onChangeText={setTitle} maxLength={80}
              placeholder="What did you do?" placeholderTextColor={K.text3} />
          </View>
          <TextInput style={[k.input, k.note]} value={note} onChangeText={setNote} maxLength={500} multiline
            placeholder="Tell your parent about it (optional)" placeholderTextColor={K.text3} />
          {photo ? (
            <View style={k.row}>
              <Image source={{ uri: photo.uri }} style={k.preview} accessibilityLabel="Your photo" />
              <KidButton kind="ghost" small label="Remove photo" onPress={() => setPhoto(null)} />
            </View>
          ) : (
            <KidButton kind="ghost" label="📷 Add a photo (optional)" onPress={pick} />
          )}
          <KidButton label="Send to my parent" onPress={send} busy={busy} />
        </KidCard>

        {list === null ? <ActivityIndicator color={kp.accent} /> : null}
        {list && list.length > 0 ? (
          <View>
            <KidSection emoji="📬" title="What you've sent" />
            <View style={{ gap: 10 }}>
              {list.map((t, i) => (
                <FadeIn key={t.id} delay={i * 40}>
                  <KidCard tone={t.status === 'REWARDED' ? 'mint' : t.status === 'SUBMITTED' ? 'cream' : 'white'} style={k.row}>
                    {t.photoThumb ? <Image source={{ uri: t.photoThumb }} style={k.thumb} accessibilityLabel={t.title} />
                      : <View style={[k.tile, { backgroundColor: K.white }]}><Emoji3D emoji={t.emoji} size={38} /></View>}
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={kidText.title}>{t.title}</Text>
                      <StatusLine t={t} />
                      {t.comment ? <Text style={[kidText.body, { fontStyle: 'italic' }]}>“{t.comment}”</Text> : null}
                    </View>
                  </KidCard>
                </FadeIn>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </KidScreen>
  );
}

const k = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  idea: {
    width: 116, borderRadius: 20, padding: 10, alignItems: 'center', gap: 6,
    backgroundColor: K.white, borderWidth: 2, borderColor: K.white,
  },
  ideaText: { fontFamily: KF.heavy, fontSize: 12.5, color: K.text2, textAlign: 'center', minHeight: 34 },
  tile: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  input: {
    fontFamily: KF.bold, fontSize: 15, color: K.ink, backgroundColor: K.bg, borderRadius: 16,
    borderWidth: 1.5, borderColor: K.line, paddingHorizontal: 14, paddingVertical: 12,
  },
  note: { minHeight: 80, textAlignVertical: 'top' },
  preview: { width: 72, height: 72, borderRadius: 16 },
  thumb: { width: 56, height: 56, borderRadius: 16 },
});

// ─── Parent ─────────────────────────────────────────────────────────────────

const XP_CHOICES = [10, 25, 50, 100];

function ParentVolunteer() {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const params = useLocalSearchParams<{ child?: string }>();
  const [children, setChildren] = useState<{ id: string; firstName: string }[] | null>(null);
  const [childId, setChildId] = useState<string | null>(params.child ?? null);
  const [list, setList] = useState<VolunteerTask[] | null>(null);
  const [xp, setXp] = useState<Record<string, string>>({});
  const [comment, setComment] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [big, setBig] = useState<string | null>(null);

  useEffect(() => {
    getFamilyChildren().then((l: any[]) => { setChildren(l); setChildId((id) => id ?? l[0]?.id ?? null); })
      .catch(() => setChildren([]));
  }, []);
  const load = useCallback(() => {
    if (!childId) return Promise.resolve();
    return getChildVolunteerTasks(childId).then(setList).catch(() => setList([]));
  }, [childId]);
  useEffect(() => { void load(); }, [load]);

  const review = async (t: VolunteerTask, rewarded: boolean) => {
    const amount = parseInt(xp[t.id] ?? '', 10);
    if (rewarded && !(amount >= 1 && amount <= 500)) { oops(); notify('How many XP?', 'Pick or type 1 to 500 XP.'); return; }
    setBusy(t.id);
    try {
      await reviewVolunteerTask(t.id, { rewarded, xp: rewarded ? amount : undefined, comment: comment[t.id]?.trim() || undefined });
      success();
      await load();
    } catch (e) {
      oops();
      notify('Not saved', errorText(e, 'Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  if (children === null) return <View style={[s.page, s.center]}><ActivityIndicator color={T.brand} /></View>;
  if (children.length === 0) return <View style={[s.page, s.content]}><Card><Text style={s.muted}>Add a child first.</Text></Card></View>;

  const waiting = (list ?? []).filter((t) => t.status === 'SUBMITTED');
  const answered = (list ?? []).filter((t) => t.status !== 'SUBMITTED');
  const child = children.find((c) => c.id === childId);

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {children.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {children.map((c) => (
            <Bouncy key={c.id} onPress={() => setChildId(c.id)}
              style={[s.chip, { borderColor: c.id === childId ? T.brand : T.line, backgroundColor: c.id === childId ? T.brand50 : T.surface }]}>
              <Text style={[s.chipText, { color: c.id === childId ? T.brand : T.text2 }]}>{c.firstName}</Text>
            </Bouncy>
          ))}
        </ScrollView>
      ) : null}

      <SectionTitle title={`To review${waiting.length ? ` · ${waiting.length}` : ''}`} />
      {list === null ? <ActivityIndicator color={T.brand} /> : null}
      {list && waiting.length === 0 ? (
        <Card><Text style={s.muted}>Nothing to review. When {child?.firstName ?? 'your child'} sends something they did on their own, it shows up here.</Text></Card>
      ) : null}

      <View style={{ gap: 12 }}>
        {waiting.map((t) => (
          <FadeIn key={t.id}>
            <Card tone="brand" testID={`volunteer-${t.title}`}>
              <View style={s.row}>
                <Text style={{ fontSize: 32 }}>{t.emoji}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.title, { color: T.text }]}>{t.title}</Text>
                  <Text style={s.muted}>{new Date(t.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
                </View>
              </View>
              {t.note ? <Text style={[s.noteText, { color: T.text2 }]}>{t.note}</Text> : null}
              {t.photo ? (
                <Bouncy onPress={() => setBig(big === t.id ? null : t.id)} accessibilityLabel="Photo; tap to enlarge" sound={false}>
                  <Image source={{ uri: big === t.id ? t.photo : (t.photoThumb ?? t.photo) }}
                    style={big === t.id ? s.photoBig : s.photoSmall} resizeMode="cover" />
                </Bouncy>
              ) : null}

              <Text style={[s.label, { color: T.text3 }]}>REWARD</Text>
              <View style={[s.row, { flexWrap: 'wrap' }]}>
                {XP_CHOICES.map((n) => (
                  <Bouncy key={n} onPress={() => setXp((m) => ({ ...m, [t.id]: String(n) }))}
                    style={[s.chip, { borderColor: xp[t.id] === String(n) ? T.success : T.line, backgroundColor: xp[t.id] === String(n) ? T.success50 : T.surface }]}>
                    <Text style={[s.chipText, { color: xp[t.id] === String(n) ? T.successInk : T.text2 }]}>+{n}</Text>
                  </Bouncy>
                ))}
                <TextInput style={[s.input, { width: 84, paddingVertical: 8 }]} value={xp[t.id] ?? ''} keyboardType="number-pad"
                  onChangeText={(v) => setXp((m) => ({ ...m, [t.id]: v.replace(/\D/g, '').slice(0, 3) }))}
                  placeholder="XP" placeholderTextColor={T.text3} accessibilityLabel={`XP for ${t.title}`} />
              </View>
              <TextInput style={[s.input, { marginTop: 10 }]} value={comment[t.id] ?? ''} maxLength={200}
                onChangeText={(v) => setComment((m) => ({ ...m, [t.id]: v }))}
                placeholder="A word for them (optional)" placeholderTextColor={T.text3} />
              <View style={[s.row, { marginTop: 10 }]}>
                <Bouncy onPress={() => review(t, true)} disabled={busy !== null} sound={false} style={[s.btn, { flex: 1, backgroundColor: T.success }]}>
                  {busy === t.id ? <ActivityIndicator color="#fff" /> : <Text style={[s.btnText, { color: '#fff' }]}>Reward</Text>}
                </Bouncy>
                <Bouncy onPress={() => review(t, false)} disabled={busy !== null} style={[s.btn, s.ghost, { borderColor: T.line }]}>
                  <Text style={[s.btnText, { color: T.text2 }]}>No reward</Text>
                </Bouncy>
              </View>
            </Card>
          </FadeIn>
        ))}
      </View>

      {answered.length > 0 ? (
        <>
          <SectionTitle title="Reviewed" />
          <Card>
            {answered.map((t, i) => (
              <View key={t.id} style={[s.row, { paddingVertical: 8 }, i > 0 && { borderTopWidth: 1, borderTopColor: T.line }]}>
                <Text style={{ fontSize: 22 }}>{t.emoji}</Text>
                <Text style={[s.histTitle, { color: T.text }]} numberOfLines={1}>{t.title}</Text>
                <Text style={{ fontSize: 13, fontWeight: '800', color: t.status === 'REWARDED' ? T.successInk : T.text3 }}>
                  {t.status === 'REWARDED' ? `+${t.xp} XP` : 'No reward'}
                </Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 14, paddingBottom: 48 },
  big: { fontSize: 19, fontWeight: '800' },
  muted: { fontSize: 13.5, lineHeight: 19, color: T.text3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  idea: { width: 112, borderRadius: 16, borderWidth: 1.5, padding: 10, alignItems: 'center', gap: 4 },
  ideaText: { fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  input: {
    backgroundColor: T.surface2, borderWidth: 1, borderColor: T.line, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, color: T.text,
  },
  note: { minHeight: 80, textAlignVertical: 'top', marginVertical: 10 },
  preview: { width: 72, height: 72, borderRadius: 12 },
  thumb: { width: 52, height: 52, borderRadius: 10 },
  btn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  ghost: { borderWidth: 1 },
  btnText: { fontSize: 14.5, fontWeight: '800' },
  title: { fontSize: 16, fontWeight: '800' },
  comment: { fontSize: 13.5, fontStyle: 'italic' },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontSize: 13.5, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: 12, marginBottom: 6 },
  noteText: { fontSize: 14.5, lineHeight: 21, marginTop: 10 },
  photoSmall: { width: 120, height: 120, borderRadius: 12, marginTop: 10 },
  photoBig: { width: '100%', aspectRatio: 1, borderRadius: 14, marginTop: 10 },
  histTitle: { flex: 1, fontSize: 14.5, fontWeight: '600' },
});
