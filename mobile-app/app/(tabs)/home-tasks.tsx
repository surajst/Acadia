import { isAxiosError } from 'axios';
import { useContext, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { BouncingDots } from '@/components/fun/Loaders';
import { Bouncy, FadeIn } from '@/components/fun/Motion';
import Emoji3D from '@/components/kid/Emoji3D';
import { KidButton, KidCard, KidSection, kidText, useKidPalette } from '@/components/kid/KidChrome';
import { K, KF, questPicture } from '@/components/kid/kidTheme';
import DailyQuestsPanel from '@/components/parent/DailyQuestsPanel';
import { ChildPicker, ParentHero, ParentScreen, Pill, useFamilyChildren } from '@/components/parent/ParentChrome';
import { approveParentQuest, assignParentQuest } from '@/services/api';
import { coin, oops, success } from '@/utils/feedback';
import { notify, notifySuccess } from '@/utils/notify';
import { DataContext } from './_layout';

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

const AWAITING = ['COMPLETED_AWAITING_APPROVAL', 'AWAITING_APPROVAL'];

/** What each status means to a parent, in words rather than the stored code. */
const QUEST_STATUS: Record<string, string> = {
  PENDING: 'Not done yet',
  COMPLETED_AWAITING_APPROVAL: 'Done -- waiting for you',
  AWAITING_APPROVAL: 'Done -- waiting for you',
  APPROVED: 'Approved',
};

/** Everyday quests a parent can set in one tap. */
const QUICK_QUESTS: { title: string; xp: number }[] = [
  { title: 'Make your bed', xp: 20 },
  { title: 'Read for 20 minutes', xp: 30 },
  { title: 'Tidy your room', xp: 30 },
  { title: 'Finish your homework', xp: 40 },
  { title: 'Water the plants', xp: 15 },
  { title: 'Help make dinner', xp: 40 },
  { title: '30 minutes of outdoor play', xp: 30 },
  { title: 'Practise your instrument', xp: 30 },
  { title: 'Draw something new', xp: 30 },
];
const XP_CHOICES = [10, 20, 30, 50, 100];

/**
 * A family parent's quests: one-tap quick quests or their own, for one child
 * or for everyone; what is waiting to be approved; and every quest so far.
 *
 * The quest list is the parent dashboard the tabs layout loads for the chosen
 * child, so approving here and on the home screen stay in step.
 */
export default function HomeTasksScreen() {
  const router = useRouter();
  const p = useKidPalette();
  const { child: childParam } = useLocalSearchParams<{ child?: string }>();
  const { data, refreshData, selectedChildId, selectChild } = useContext(DataContext);
  const { children: kids, refresh: refreshKids } = useFamilyChildren();

  // null = everyone. Starts on the child named in the link, or the one the dashboard has loaded.
  const [target, setTarget] = useState<string | null | undefined>(undefined);
  const chosen = target === undefined ? (childParam ?? selectedChildId ?? data?.student?.id ?? kids?.[0]?.id ?? null) : target;

  // Load the chosen child's quests when it is not the one the dashboard already has.
  useEffect(() => {
    if (chosen && chosen !== (selectedChildId ?? data?.student?.id)) selectChild(chosen);
  }, [chosen, selectedChildId, data?.student?.id, selectChild]);

  const [title, setTitle] = useState('');
  const [xp, setXp] = useState('50');
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  if (kids === null) return <ParentScreen loading>{null}</ParentScreen>;

  const child = kids.find((c) => c.id === chosen) ?? null;
  const loaded = !!chosen && data?.student?.id === chosen && Array.isArray(data?.parentQuests);
  const quests: any[] = loaded ? data.parentQuests : [];
  const waiting = quests.filter((q) => AWAITING.includes(q.status));
  // Daily-quest days and bonuses are paid as approved quests; they show on their own cards instead.
  const others = quests.filter((q) => !AWAITING.includes(q.status)
    && !String(q.taskDescription ?? '').startsWith('🔁 ') && !String(q.taskDescription ?? '').startsWith('🏁 '));
  const whoFor = child ? child.firstName : 'everyone';

  const refreshAll = async () => {
    await Promise.all([refreshData?.(), refreshKids().catch(() => {})]);
  };

  /** Sets a quest for the chosen child, or for every child. */
  const setQuest = async (key: string, questTitle: string, questXp: number) => {
    const targets = child ? [child] : kids;
    if (targets.length === 0) return;
    setBusy(key);
    try {
      for (const c of targets) await assignParentQuest({ studentId: c.id, title: questTitle, xpReward: questXp });
      success();
      notifySuccess('Quest set', `“${questTitle}” for ${child ? child.firstName : `all ${targets.length} children`} · ${questXp} XP`);
      await refreshAll();
      return true;
    } catch (e) {
      oops();
      notify('Quest not set', errorText(e, 'Please try again.'));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const approve = async (q: any) => {
    setBusy(q.id);
    try {
      await approveParentQuest(q.id);
      coin();
      notifySuccess(`+${q.xpBounty} XP for ${child?.firstName ?? 'your child'}`);
      await refreshAll();
    } catch (e) {
      oops();
      notify('Not approved', errorText(e, 'Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  const xpNum = parseInt(xp, 10);

  return (
    <ParentScreen refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refreshAll(); setRefreshing(false); }}>
      <ParentHero title="Quests" emoji="⭐"
        subtitle={child ? `Set quests for ${child.firstName} and approve what’s done.` : 'Set a quest for all your children at once.'} />

      <View style={s.body}>
        {kids.length === 0 ? (
          <Bouncy onPress={() => router.replace('/family' as never)} accessibilityLabel="Add a child">
            <KidCard tone="accent" style={s.row}>
              <Emoji3D emoji="🙌" size={48} />
              <View style={{ flex: 1 }}>
                <Text style={kidText.title}>No children yet</Text>
                <Text style={kidText.muted}>Add a child first, then set them quests here.</Text>
              </View>
            </KidCard>
          </Bouncy>
        ) : (
          <>
            <ChildPicker kids={kids} value={chosen} onChange={(id) => setTarget(id)} allowAll
              counts={(id) => { const c = kids.find((k) => k.id === id); return c ? c.waitingQuests + (c.dailyToReview ?? 0) : 0; }} />

            {/* ── Waiting for you ──────────────────────────────────────── */}
            {waiting.length > 0 ? (
              <FadeIn>
                <KidSection emoji="⏳" title={`Waiting for you · ${waiting.length}`} />
                <View style={{ gap: 10 }}>
                  {waiting.map((q) => (
                    <KidCard key={q.id} tone="cream" style={s.quest}>
                      <View style={[s.tile, { backgroundColor: K.white }]}><Emoji3D emoji={questPicture(q.taskDescription)} size={34} /></View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={kidText.title} numberOfLines={2}>{q.taskDescription}</Text>
                        <Text style={kidText.muted}>{child?.firstName} says it’s done · +{q.xpBounty} XP</Text>
                      </View>
                      <KidButton small kind="green" label="Approve" busy={busy === q.id} disabled={busy !== null}
                        accessibilityLabel={`Approve ${q.taskDescription}`} onPress={() => approve(q)} />
                    </KidCard>
                  ))}
                </View>
              </FadeIn>
            ) : null}

            {/* ── Daily quests ─────────────────────────────────────────── */}
            <DailyQuestsPanel child={child} kids={kids} onChanged={() => { void refreshAll(); }} />

            {/* ── Quick quests ─────────────────────────────────────────── */}
            <FadeIn delay={40}>
              <KidSection emoji="⚡" title="Quick quests" />
              <Text style={[kidText.muted, { marginTop: -6, marginBottom: 10 }]}>One tap sets it for {whoFor}.</Text>
              <View style={s.grid}>
                {QUICK_QUESTS.map((q) => (
                  <Bouncy key={q.title} testID={`quick-${q.title}`} disabled={busy !== null}
                    accessibilityLabel={`Set ${q.title}, ${q.xp} XP, for ${whoFor}`}
                    onPress={() => setQuest(`quick-${q.title}`, q.title, q.xp)} style={s.quick}>
                    {busy === `quick-${q.title}` ? <BouncingDots color={p.accent} size={7} /> : <Emoji3D emoji={questPicture(q.title)} size={34} />}
                    <Text style={s.quickTitle} numberOfLines={2}>{q.title}</Text>
                    <Text style={s.quickXp}>{q.xp} XP</Text>
                  </Bouncy>
                ))}
              </View>
            </FadeIn>

            {/* ── Your own quest ───────────────────────────────────────── */}
            <FadeIn delay={80}>
              <KidSection emoji="✏️" title="Your own quest" />
              <KidCard style={{ gap: 12 }}>
                <TextInput style={s.input} value={title} onChangeText={setTitle} maxLength={120}
                  placeholder="e.g. Read for 20 minutes" placeholderTextColor={K.text3} accessibilityLabel="Quest" />
                <View style={[s.row, { flexWrap: 'wrap', gap: 8 }]}>
                  {XP_CHOICES.map((n) => {
                    const on = xpNum === n;
                    return (
                      <Bouncy key={n} onPress={() => setXp(String(n))} sound={false} accessibilityLabel={`${n} XP`}
                        style={[s.xpChip, on ? { backgroundColor: p.accent, borderColor: p.accent } : null]}>
                        <Text style={[s.xpChipText, { color: on ? K.white : K.text2 }]}>{n}</Text>
                      </Bouncy>
                    );
                  })}
                  <TextInput style={[s.input, s.xpInput]} value={xp} keyboardType="number-pad"
                    onChangeText={(t) => setXp(t.replace(/\D/g, '').slice(0, 4))} accessibilityLabel="XP for this quest" />
                  <Text style={kidText.muted}>XP</Text>
                </View>
                <KidButton label={`Set quest${child ? '' : ' for everyone'}`} busy={busy === 'own'} disabled={busy !== null}
                  accessibilityLabel="Set quest"
                  onPress={async () => {
                    if (!title.trim()) { notify('Quest not set', 'Give the quest a name.'); return; }
                    if (!(xpNum >= 1 && xpNum <= 1000)) { notify('Quest not set', 'A quest is worth 1 to 1000 XP.'); return; }
                    if (await setQuest('own', title.trim(), xpNum)) setTitle('');
                  }} />
              </KidCard>
            </FadeIn>

            {/* ── All quests ───────────────────────────────────────────── */}
            {child ? (
              <FadeIn delay={120}>
                <KidSection emoji="📋" title={`${child.firstName}’s quests`} />
                {!loaded ? <BouncingDots color={p.accent} style={{ alignSelf: 'center' }} /> : others.length === 0 ? (
                  <KidCard style={s.row}>
                    <Emoji3D emoji="💭" size={36} />
                    <Text style={[kidText.muted, { flex: 1 }]}>No quests yet. Tap a quick quest above to start.</Text>
                  </KidCard>
                ) : (
                  <KidCard style={{ gap: 12 }}>
                    {others.map((q) => (
                      <View key={q.id} style={s.row}>
                        <Emoji3D emoji={q.status === 'APPROVED' ? '✅' : questPicture(q.taskDescription)} size={28} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[kidText.body, { color: K.ink }]} numberOfLines={1}>{q.taskDescription}</Text>
                          <Text style={kidText.muted}>{QUEST_STATUS[q.status] ?? q.status} · {q.xpBounty} XP</Text>
                        </View>
                        {q.status === 'APPROVED' ? <Pill text="Done" tone="green" /> : <Pill text="To do" />}
                      </View>
                    ))}
                  </KidCard>
                )}
              </FadeIn>
            ) : (
              <KidCard tone="sky" style={s.row}>
                <Emoji3D emoji="🙌" size={36} />
                <Text style={[kidText.muted, { flex: 1 }]}>Setting for everyone. Pick a child above to see their quests.</Text>
              </KidCard>
            )}
          </>
        )}
      </View>
    </ParentScreen>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  quest: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  tile: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quick: {
    width: 104, flexGrow: 1, alignItems: 'center', gap: 4, padding: 10, borderRadius: 20,
    backgroundColor: K.white, borderWidth: 1.5, borderColor: K.line, minHeight: 112, justifyContent: 'center',
  },
  quickTitle: { fontFamily: KF.heavy, fontSize: 12.5, color: K.ink, textAlign: 'center' },
  quickXp: { fontFamily: KF.heavy, fontSize: 12, color: K.orangeInk },
  input: {
    fontFamily: KF.bold, fontSize: 15, color: K.ink, backgroundColor: K.bg, borderRadius: 16,
    borderWidth: 1.5, borderColor: K.line, paddingHorizontal: 14, paddingVertical: 12,
  },
  xpInput: { width: 76, paddingVertical: 8, textAlign: 'center' },
  xpChip: { borderRadius: 999, borderWidth: 1.5, borderColor: K.line, paddingVertical: 7, paddingHorizontal: 13, backgroundColor: K.white },
  xpChipText: { fontFamily: KF.heavy, fontSize: 14 },
});
