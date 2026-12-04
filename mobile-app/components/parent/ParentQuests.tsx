import { isAxiosError } from 'axios';
import { useCallback, useContext, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { DataContext } from '../../app/(tabs)/_layout';
import { approveParentQuest, assignParentQuest, editParentQuest, type ChildCard } from '../../services/api';
import { coin, oops, success } from '../../utils/feedback';
import { notify, notifySuccess } from '../../utils/notify';
import { BouncingDots } from '../fun/Loaders';
import { Bouncy, FadeIn } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidButton, KidCard, KidSection, kidText, useKidPalette } from '../kid/KidChrome';
import { K, KF, questPicture } from '../kid/kidTheme';
import { ChildPicker, ParentHero, ParentScreen, Pill, useFamilyChildren } from './ParentChrome';
import QuestEditor, { EditLink, type QuestEdit } from './QuestEditor';

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

export const AWAITING = ['COMPLETED_AWAITING_APPROVAL', 'AWAITING_APPROVAL'];

/** What each status means to a parent, in words rather than the stored code. */
const QUEST_STATUS: Record<string, string> = {
  PENDING: 'Not done yet',
  COMPLETED_AWAITING_APPROVAL: 'Done -- waiting for you',
  AWAITING_APPROVAL: 'Done -- waiting for you',
  APPROVED: 'Approved',
};

/** Everyday quests a parent can set in one tap. */
export const QUICK_QUESTS: { title: string; xp: number }[] = [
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

/** Daily-quest days and bonuses are paid as approved quests; they have their own cards, not a line in the history. */
const isDailyPayment = (q: any) => {
  const t = String(q.taskDescription ?? '');
  return t.startsWith('🔁 ') || t.startsWith('🏁 ');
};

/** The link to one of the Quests screens, keeping who it is for. */
export const questsHref = (screen: string, childId: string | null) =>
  `/${screen}?child=${childId ?? 'all'}`;

/**
 * Everything the parent's Quests screens share: the children, which one is
 * chosen (or everyone), that child's quests from the dashboard the tabs layout
 * loads, and the two actions -- set a quest and approve one.
 *
 * Who is chosen travels in the link (?child=<id> or ?child=all), so a detail
 * screen opens on the same child as the hub that opened it.
 */
export function useChildQuests({ allowAll = false }: { allowAll?: boolean } = {}) {
  const { child: childParam } = useLocalSearchParams<{ child?: string }>();
  const { data, refreshData, selectedChildId, selectChild } = useContext(DataContext);
  const { children: kids, refresh: refreshKids } = useFamilyChildren();

  const [target, setTarget] = useState<string | null | undefined>(
    // A screen that shows one child at a time opens on the usual child when the hub had "everyone".
    childParam === 'all' ? (allowAll ? null : undefined) : childParam ?? undefined);
  const chosen = target === undefined ? (selectedChildId ?? data?.student?.id ?? kids?.[0]?.id ?? null) : target;

  // Load the chosen child's quests when it is not the one the dashboard already has.
  useEffect(() => {
    if (chosen && chosen !== (selectedChildId ?? data?.student?.id)) selectChild(chosen);
  }, [chosen, selectedChildId, data?.student?.id, selectChild]);

  const [busy, setBusy] = useState<string | null>(null);
  const child: ChildCard | null = kids?.find((c) => c.id === chosen) ?? null;
  const loaded = !!chosen && data?.student?.id === chosen && Array.isArray(data?.parentQuests);
  const quests: any[] = loaded ? data.parentQuests : [];
  const waiting = quests.filter((q) => AWAITING.includes(q.status));
  const history = quests.filter((q) => !AWAITING.includes(q.status) && !isDailyPayment(q));

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshData?.(), refreshKids().catch(() => {})]);
  }, [refreshData, refreshKids]);

  /** Sets a quest for the chosen child, or for every child. */
  const setQuest = async (key: string, title: string, xp: number) => {
    const targets = child ? [child] : (kids ?? []);
    if (targets.length === 0) return false;
    setBusy(key);
    try {
      for (const c of targets) await assignParentQuest({ studentId: c.id, title, xpReward: xp });
      success();
      notifySuccess('Quest set', `“${title}” for ${child ? child.firstName : `all ${targets.length} children`} · ${xp} XP`);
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

  /** Renames a quest or changes its XP; true when it saved. */
  const editQuest = async (x: any, e: QuestEdit) => {
    try {
      await editParentQuest(x.id, { title: e.title, xpReward: e.xp });
      success();
      notifySuccess('Quest updated', `“${e.title}” · ${e.xp} XP`);
      await refreshAll();
      return true;
    } catch (err) {
      oops();
      notify('Not saved', errorText(err, 'Please try again.'));
      return false;
    }
  };

  return { kids, chosen, setTarget, child, loaded, waiting, history, busy, setQuest, approve, editQuest, refreshAll };
}

/**
 * The frame of a Quests detail screen: no tab bar, a back button to the hub,
 * the child picker, and pull to refresh.
 */
export function QuestsDetail({ title, emoji, subtitle, allowAll = false, children, q }: {
  title: string; emoji: string; subtitle: string; allowAll?: boolean; children: React.ReactNode;
  q: ReturnType<typeof useChildQuests>;
}) {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  if (q.kids === null) return <ParentScreen tabs={false} loading>{null}</ParentScreen>;
  const back = () => (router.canGoBack() ? router.back() : router.replace(questsHref('home-tasks', q.chosen) as never));
  return (
    <ParentScreen tabs={false} refreshing={refreshing}
      onRefresh={async () => { setRefreshing(true); await q.refreshAll(); setRefreshing(false); }}>
      <ParentHero onBack={back} title={title} emoji={emoji} subtitle={subtitle} />
      <View style={s.body}>
        <ChildPicker kids={q.kids} value={q.chosen} onChange={(id) => q.setTarget(id)} allowAll={allowAll}
          counts={(id) => { const c = q.kids?.find((k) => k.id === id); return c ? c.waitingQuests + (c.dailyToReview ?? 0) : 0; }} />
        {children}
      </View>
    </ParentScreen>
  );
}

/** One quest's editor, opened from its row. */
function QuestRowEditor({ q, x, onDone }: { q: ReturnType<typeof useChildQuests>; x: any; onDone: () => void }) {
  return (
    <QuestEditor name={x.taskDescription} initial={{ title: x.taskDescription, xp: x.xpBounty }}
      xpChoices={XP_CHOICES} maxXp={1000} onCancel={onDone}
      onSave={async (e) => { const ok = await q.editQuest(x, e); if (ok) onDone(); return ok; }} />
  );
}

/** One-off quests the child says are done, each with Approve. */
export function WaitingList({ q }: { q: ReturnType<typeof useChildQuests> }) {
  const [editing, setEditing] = useState<string | null>(null);
  if (!q.child) return null;
  if (!q.loaded) return <BouncingDots color={K.orange} style={{ alignSelf: 'center' }} />;
  return (
    <FadeIn>
      <KidSection emoji="⏳" title={`Quests to approve${q.waiting.length ? ` · ${q.waiting.length}` : ''}`} />
      {q.waiting.length === 0 ? (
        <KidCard tone="mint" style={s.row}>
          <Emoji3D emoji="✨" size={32} />
          <Text style={[kidText.muted, { flex: 1 }]}>No quests waiting. When {q.child.firstName} says one is done, it shows up here.</Text>
        </KidCard>
      ) : (
        <View style={{ gap: 10 }}>
          {q.waiting.map((w) => (
            <KidCard key={w.id} tone="cream" style={{ gap: 10, paddingVertical: 12 }} testID={`waiting-${w.taskDescription}`}>
              <View style={s.row}>
                <View style={[s.tile, { backgroundColor: K.white }]}><Emoji3D emoji={questPicture(w.taskDescription)} size={34} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={kidText.title} numberOfLines={2}>{w.taskDescription}</Text>
                  <Text style={kidText.muted}>{q.child?.firstName} says it’s done · +{w.xpBounty} XP</Text>
                  {editing === w.id ? null : <View style={{ alignSelf: 'flex-start', marginLeft: -8 }}><EditLink name={w.taskDescription} onPress={() => setEditing(w.id)} /></View>}
                </View>
                <KidButton small kind="green" label="Approve" busy={q.busy === w.id} disabled={q.busy !== null || editing === w.id}
                  accessibilityLabel={`Approve ${w.taskDescription}`} onPress={() => q.approve(w)} />
              </View>
              {editing === w.id ? <QuestRowEditor q={q} x={w} onDone={() => setEditing(null)} /> : null}
            </KidCard>
          ))}
        </View>
      )}
    </FadeIn>
  );
}

/** Quick quests (one tap) and the parent's own quest, for the chosen child or everyone. */
export function NewQuest({ q }: { q: ReturnType<typeof useChildQuests> }) {
  const p = useKidPalette();
  const [title, setTitle] = useState('');
  const [xp, setXp] = useState('50');
  const xpNum = parseInt(xp, 10);
  const whoFor = q.child ? q.child.firstName : 'everyone';
  return (
    <>
      <FadeIn>
        <KidSection emoji="⚡" title="Quick quests" />
        <Text style={[kidText.muted, { marginTop: -6, marginBottom: 10 }]}>One tap sets it for {whoFor}. Change the name or XP any time from Quest history.</Text>
        <View style={s.grid}>
          {QUICK_QUESTS.map((x) => (
            <Bouncy key={x.title} testID={`quick-${x.title}`} disabled={q.busy !== null}
              accessibilityLabel={`Set ${x.title}, ${x.xp} XP, for ${whoFor}`}
              onPress={() => q.setQuest(`quick-${x.title}`, x.title, x.xp)} style={s.quick}>
              {q.busy === `quick-${x.title}` ? <BouncingDots color={p.accent} size={7} /> : <Emoji3D emoji={questPicture(x.title)} size={34} />}
              <Text style={s.quickTitle} numberOfLines={2}>{x.title}</Text>
              <Text style={s.quickXp}>{x.xp} XP</Text>
            </Bouncy>
          ))}
        </View>
      </FadeIn>

      <FadeIn delay={60}>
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
          <KidButton label={`Set quest${q.child ? '' : ' for everyone'}`} busy={q.busy === 'own'} disabled={q.busy !== null}
            accessibilityLabel="Set quest"
            onPress={async () => {
              if (!title.trim()) { notify('Quest not set', 'Give the quest a name.'); return; }
              if (!(xpNum >= 1 && xpNum <= 1000)) { notify('Quest not set', 'A quest is worth 1 to 1000 XP.'); return; }
              if (await q.setQuest('own', title.trim(), xpNum)) setTitle('');
            }} />
        </KidCard>
      </FadeIn>
    </>
  );
}

/** Every one-off quest the chosen child has had: to do, and done. */
export function QuestHistory({ q }: { q: ReturnType<typeof useChildQuests> }) {
  const [editing, setEditing] = useState<string | null>(null);
  if (!q.child) {
    return (
      <KidCard tone="sky" style={s.row}>
        <Emoji3D emoji="🙌" size={32} />
        <Text style={[kidText.muted, { flex: 1 }]}>Pick a child above to see their quests.</Text>
      </KidCard>
    );
  }
  if (!q.loaded) return <BouncingDots color={K.orange} style={{ alignSelf: 'center' }} />;
  const toDo = q.history.filter((x) => x.status !== 'APPROVED');
  const done = q.history.filter((x) => x.status === 'APPROVED');
  const list = (items: any[]) => (
    <KidCard style={{ gap: 12 }}>
      {items.map((x) => (
        <View key={x.id} style={{ gap: 8 }} testID={`history-${x.taskDescription}`}>
          <View style={s.row}>
            <Emoji3D emoji={x.status === 'APPROVED' ? '✅' : questPicture(x.taskDescription)} size={28} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[kidText.body, { color: K.ink }]} numberOfLines={1}>{x.taskDescription}</Text>
              <Text style={kidText.muted}>{QUEST_STATUS[x.status] ?? x.status} · {x.xpBounty} XP</Text>
            </View>
            {x.status === 'APPROVED' ? <Pill text="Done" tone="green" />
              : editing === x.id ? null : <EditLink name={x.taskDescription} onPress={() => setEditing(x.id)} />}
          </View>
          {editing === x.id ? <QuestRowEditor q={q} x={x} onDone={() => setEditing(null)} /> : null}
        </View>
      ))}
    </KidCard>
  );
  return (
    <>
      {q.history.length === 0 ? (
        <KidCard style={s.row}>
          <Emoji3D emoji="💭" size={32} />
          <Text style={[kidText.muted, { flex: 1 }]}>No quests yet. Set one from New quest.</Text>
        </KidCard>
      ) : null}
      {toDo.length ? <FadeIn><KidSection emoji="📋" title={`To do · ${toDo.length}`} />{list(toDo)}</FadeIn> : null}
      {done.length ? <FadeIn delay={60}><KidSection emoji="✅" title={`Done · ${done.length}`} />{list(done)}</FadeIn> : null}
    </>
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
