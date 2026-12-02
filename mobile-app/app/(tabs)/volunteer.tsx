import { isAxiosError } from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';

import { BouncingDots } from '@/components/fun/Loaders';
import { ChildPicker, ParentHero, ParentScreen, useFamilyChildren } from '@/components/parent/ParentChrome';
import { celebrate } from '@/components/fun/Celebration';
import { Bouncy, FadeIn } from '@/components/fun/Motion';
import Emoji3D from '@/components/kid/Emoji3D';
import { KidButton, KidCard, KidScreen, KidSection, PageHero, kidText, useKidPalette } from '@/components/kid/KidChrome';
import { K, KF, cardShadow } from '@/components/kid/kidTheme';
import { useAuth } from '@/context/AuthContext';
import {
  getChildVolunteerTasks, getMyVolunteerTasks, reviewVolunteerTask, submitVolunteerTask,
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
  const kp = useKidPalette();
  const params = useLocalSearchParams<{ child?: string }>();
  const { children: kids, refresh: refreshKids } = useFamilyChildren();
  const [picked, setPicked] = useState<string | null>(params.child ?? null);
  const childId = picked ?? kids?.find((c) => (c.volunteerToReview ?? 0) > 0)?.id ?? kids?.[0]?.id ?? null;
  const [list, setList] = useState<VolunteerTask[] | null>(null);
  const [xp, setXp] = useState<Record<string, string>>({});
  const [comment, setComment] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [big, setBig] = useState<string | null>(null);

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
      void refreshKids().catch(() => {});
    } catch (e) {
      oops();
      notify('Not saved', errorText(e, 'Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  if (kids === null) return <ParentScreen loading>{null}</ParentScreen>;

  const waiting = (list ?? []).filter((t) => t.status === 'SUBMITTED');
  const answered = (list ?? []).filter((t) => t.status !== 'SUBMITTED');
  const child = kids.find((c) => c.id === childId);

  return (
    <ParentScreen>
      <ParentHero title="Helped out" emoji="🙋"
        subtitle={`Helpful things ${child?.firstName ?? 'your child'} did without being asked. Reward the ones that deserve it.`} />
      <View style={pv.body}>
        {kids.length === 0 ? (
          <KidCard style={pv.row}><Emoji3D emoji="🙌" size={40} /><Text style={[kidText.muted, { flex: 1 }]}>Add a child first.</Text></KidCard>
        ) : (
          <ChildPicker kids={kids} value={childId} onChange={(id) => { setList(null); setPicked(id); }}
            counts={(id) => kids.find((k) => k.id === id)?.volunteerToReview ?? 0} />
        )}

        <View>
          <KidSection emoji="📬" title={`To review${waiting.length ? ` · ${waiting.length}` : ''}`} />
          {list === null && kids.length > 0 ? <BouncingDots color={kp.accent} style={{ alignSelf: 'center' }} /> : null}
          {list && waiting.length === 0 ? (
            <KidCard tone="mint" style={pv.row}>
              <Emoji3D emoji="✨" size={36} />
              <Text style={[kidText.muted, { flex: 1 }]}>Nothing to review. When {child?.firstName ?? 'your child'} sends something they did on their own, it shows up here.</Text>
            </KidCard>
          ) : null}
          <View style={{ gap: 12 }}>
            {waiting.map((t) => (
              <FadeIn key={t.id}>
                <KidCard tone="accent" testID={`volunteer-${t.title}`} style={{ gap: 10 }}>
                  <View style={pv.row}>
                    <View style={pv.tile}><Emoji3D emoji={t.emoji} size={34} /></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={kidText.title}>{t.title}</Text>
                      <Text style={kidText.muted}>{new Date(t.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
                    </View>
                  </View>
                  {t.note ? <Text style={[kidText.body, { color: K.ink }]}>{t.note}</Text> : null}
                  {t.photo ? (
                    <Bouncy onPress={() => setBig(big === t.id ? null : t.id)} accessibilityLabel="Photo; tap to enlarge" sound={false}>
                      <Image source={{ uri: big === t.id ? t.photo : (t.photoThumb ?? t.photo) }}
                        style={big === t.id ? pv.photoBig : pv.photoSmall} resizeMode="cover" />
                    </Bouncy>
                  ) : null}
                  <Text style={pv.label}>REWARD</Text>
                  <View style={[pv.row, { flexWrap: 'wrap', gap: 8 }]}>
                    {XP_CHOICES.map((n) => {
                      const on = xp[t.id] === String(n);
                      return (
                        <Bouncy key={n} onPress={() => setXp((m) => ({ ...m, [t.id]: String(n) }))} sound={false} accessibilityLabel={`+${n} XP`}
                          style={[pv.chip, on ? { backgroundColor: K.greenInk, borderColor: K.greenInk } : null]}>
                          <Text style={[pv.chipText, { color: on ? K.white : K.text2 }]}>+{n}</Text>
                        </Bouncy>
                      );
                    })}
                    <TextInput style={[pv.input, { width: 80, paddingVertical: 8, textAlign: 'center' }]} value={xp[t.id] ?? ''} keyboardType="number-pad"
                      onChangeText={(v) => setXp((m) => ({ ...m, [t.id]: v.replace(/\D/g, '').slice(0, 3) }))}
                      placeholder="XP" placeholderTextColor={K.text3} accessibilityLabel={`XP for ${t.title}`} />
                  </View>
                  <TextInput style={pv.input} value={comment[t.id] ?? ''} maxLength={200}
                    onChangeText={(v) => setComment((m) => ({ ...m, [t.id]: v }))}
                    placeholder="A word for them (optional)" placeholderTextColor={K.text3} />
                  <View style={pv.row}>
                    <KidButton kind="green" label="Reward" busy={busy === t.id} disabled={busy !== null} style={{ flex: 1 }} onPress={() => review(t, true)} />
                    <KidButton kind="ghost" label="No reward" disabled={busy !== null} onPress={() => review(t, false)} />
                  </View>
                </KidCard>
              </FadeIn>
            ))}
          </View>
        </View>

        {answered.length > 0 ? (
          <View>
            <KidSection emoji="✅" title="Reviewed" />
            <KidCard style={{ gap: 10 }}>
              {answered.map((t) => (
                <View key={t.id} style={pv.row}>
                  <Emoji3D emoji={t.emoji} size={26} />
                  <Text style={[kidText.body, { flex: 1, color: K.ink }]} numberOfLines={1}>{t.title}</Text>
                  <Text style={[pv.result, { color: t.status === 'REWARDED' ? K.greenInk : K.text3 }]}>
                    {t.status === 'REWARDED' ? `+${t.xp} XP` : 'No reward'}
                  </Text>
                </View>
              ))}
            </KidCard>
          </View>
        ) : null}
      </View>
    </ParentScreen>
  );
}

const pv = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 52, height: 52, borderRadius: 16, backgroundColor: K.white, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: KF.heavy, fontSize: 11.5, color: K.text3, letterSpacing: 0.6 },
  chip: { borderRadius: 999, borderWidth: 1.5, borderColor: K.line, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: K.white },
  chipText: { fontFamily: KF.heavy, fontSize: 14 },
  input: {
    fontFamily: KF.bold, fontSize: 15, color: K.ink, backgroundColor: K.white, borderRadius: 16,
    borderWidth: 1.5, borderColor: K.line, paddingHorizontal: 14, paddingVertical: 11,
  },
  photoSmall: { width: 120, height: 120, borderRadius: 14 },
  photoBig: { width: '100%', aspectRatio: 1, borderRadius: 16 },
  result: { fontFamily: KF.heavy, fontSize: 13.5 },
});
