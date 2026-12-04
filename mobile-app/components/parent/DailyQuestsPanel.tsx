import { isAxiosError } from 'axios';
import { useCallback, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import {
  createDailyQuest, editDailyQuest, getChildDailyQuests, reviewDailyDay, stopDailyQuest, type ChildCard, type DailyQuest,
} from '../../services/api';
import { useCached } from '../../utils/cache';
import { coin, oops, success } from '../../utils/feedback';
import { ask, notify, notifySuccess } from '../../utils/notify';
import DailyQuestCard, { missRule } from '../family/DailyQuestCard';
import { BouncingDots } from '../fun/Loaders';
import { Bouncy, FadeIn } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidButton, KidCard, KidSection, kidText, useKidPalette } from '../kid/KidChrome';
import { K, KF, questPicture } from '../kid/kidTheme';

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

/** Everyday ideas that fill the form in one tap. */
const IDEAS: { title: string; days: number | null; xp: number; bonus: number }[] = [
  { title: 'Read 20 pages', days: 21, xp: 10, bonus: 200 },
  { title: 'Practise your instrument', days: null, xp: 10, bonus: 100 },
  { title: 'One lesson of your online course', days: 30, xp: 15, bonus: 300 },
  { title: 'Practise times tables', days: 14, xp: 10, bonus: 100 },
  { title: '30 minutes of outdoor play', days: null, xp: 10, bonus: 100 },
  { title: 'Tidy your room before bed', days: 7, xp: 10, bonus: 50 },
];
const LENGTHS: (number | null)[] = [7, 14, 21, 30, null];
const XP_PER_DAY = [5, 10, 20];
const BONUSES = [0, 50, 100, 200];
const MISSES = [0, 1, 2, 3];

/**
 * Daily quests on the parent's Quests screen: the chosen child's daily quests
 * (with days to approve, and Stop), and a form to start a new one -- for a
 * number of days or with no end, XP per day, a bonus, and what a missed day
 * does -- for one child or everyone.
 */
export default function DailyQuestsPanel({ child, kids, onChanged, onlyWaiting = false }: {
  child: ChildCard | null; kids: ChildCard[]; onChanged: () => void;
  /** Just the daily quests with ticks to approve: for the approvals screen. */
  onlyWaiting?: boolean;
}) {
  const p = useKidPalette();
  const fetcher = useCallback(() => (child ? getChildDailyQuests(child.id) : Promise.resolve([] as DailyQuest[])), [child]);
  const { data: list, refresh } = useCached<DailyQuest[]>(`family/daily/${child?.id ?? 'none'}`, fetcher);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [days, setDays] = useState<number | null>(21);
  const [xp, setXp] = useState(10);
  const [bonus, setBonus] = useState(100);
  const [restart, setRestart] = useState(false);
  const [misses, setMisses] = useState(1);

  const after = async () => {
    await refresh().catch(() => {});
    onChanged();
  };

  const run = async (key: string, fn: () => Promise<unknown>, done: string, sound: () => void = success) => {
    setBusy(key);
    try {
      await fn();
      sound();
      notifySuccess(done);
      await after();
    } catch (e) {
      oops();
      notify('That didn’t work', errorText(e, 'Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  /** Saves a change to a running daily quest; true when it worked. */
  const edit = async (q: DailyQuest, e: { title: string; xp: number; bonus?: number }) => {
    try {
      await editDailyQuest(q.id, { title: e.title, xpPerDay: e.xp, bonusXp: e.bonus });
      success();
      notifySuccess('Daily quest updated', `“${e.title}” · ${e.xp} XP a day`);
      await after();
      return true;
    } catch (err) {
      oops();
      notify('Not saved', errorText(err, 'Please try again.'));
      return false;
    }
  };

  const start = () => {
    if (!title.trim()) { oops(); notify('Name it', 'What should they do every day?'); return; }
    const who = child ? child.firstName : `all ${kids.length} children`;
    void run('create', () => createDailyQuest({
      studentId: child?.id ?? null, title: title.trim(), xpPerDay: xp, targetDays: days, bonusXp: bonus,
      restartOnMiss: restart, allowedMissesPerWeek: restart ? misses : 0,
    }), `Daily quest started for ${who}`).then(() => { setTitle(''); setOpen(false); });
  };

  const active = (list ?? []).filter((q) => q.status === 'ACTIVE' && (!onlyWaiting || q.waiting.length > 0));
  if (onlyWaiting) {
    if (!child || active.length === 0) return null;
    return (
      <FadeIn>
        <KidSection emoji="🔥" title={`Daily ticks to approve · ${active.reduce((n, q) => n + q.waiting.length, 0)}`} />
        <View style={{ gap: 12 }}>
          {active.map((q) => (
            <DailyQuestCard key={q.id} q={q} mode="parent" busy={busy} onEdit={(e) => edit(q, e)}
              onReview={(dayId, ok) => run(dayId, () => reviewDailyDay(dayId, ok), ok ? `+${q.xpPerDay} XP for ${q.childName}` : 'Marked not done', ok ? coin : () => {})} />
          ))}
        </View>
      </FadeIn>
    );
  }
  const ended = (list ?? []).filter((q) => q.status !== 'ACTIVE');

  const chip = (label: string, on: boolean, onPress: () => void, a11y?: string) => (
    <Bouncy key={label} onPress={onPress} sound={false} accessibilityLabel={a11y ?? label}
      style={[s.chip, on ? { backgroundColor: p.accent, borderColor: p.accent } : null]}>
      <Text style={[s.chipText, { color: on ? K.white : K.text2 }]}>{label}</Text>
    </Bouncy>
  );

  return (
    <FadeIn>
      <KidSection emoji="🔥" title={child ? `${child.firstName}’s daily quests` : 'Daily quests'} />
      <Text style={[kidText.muted, { marginTop: -6, marginBottom: 10 }]}>
        Something to do every day -- a book, a course, practice. They tick each day; you approve it.
      </Text>

      <View style={{ gap: 12 }}>
        {child && list === undefined ? <BouncingDots color={p.accent} style={{ alignSelf: 'center' }} /> : null}
        {active.map((q) => (
          <DailyQuestCard key={q.id} q={q} mode="parent" busy={busy}
            onReview={(dayId, ok) => run(dayId, () => reviewDailyDay(dayId, ok), ok ? `+${q.xpPerDay} XP for ${q.childName}` : 'Marked not done', ok ? coin : () => {})}
            onEdit={(e) => edit(q, e)}
            onStop={async () => {
              if (await ask(`Stop “${q.title}”?`, `${q.childName} keeps the XP already earned. This can’t be restarted.`, { confirmLabel: 'Stop', destructive: true })) {
                void run(q.id, () => stopDailyQuest(q.id), 'Daily quest stopped', () => {});
              }
            }} />
        ))}

        {open ? (
          <KidCard style={{ gap: 12 }} testID="daily-form">
            <Text style={kidText.title}>New daily quest{child ? ` for ${child.firstName}` : ' for everyone'}</Text>
            <View style={s.ideas}>
              {IDEAS.map((i) => (
                <Bouncy key={i.title} sound={false} accessibilityLabel={`Idea: ${i.title}`}
                  onPress={() => { setTitle(i.title); setDays(i.days); setXp(i.xp); setBonus(i.bonus); }}
                  style={[s.idea, title === i.title ? { borderColor: p.accent, backgroundColor: p.accentSoft } : null]}>
                  <Emoji3D emoji={questPicture(i.title)} size={22} />
                  <Text style={s.ideaText} numberOfLines={1}>{i.title}</Text>
                </Bouncy>
              ))}
            </View>
            <TextInput style={s.input} value={title} onChangeText={setTitle} maxLength={60}
              placeholder="e.g. Read 20 pages" placeholderTextColor={K.text3} accessibilityLabel="Daily quest" />

            <Text style={s.label}>HOW LONG</Text>
            <View style={s.chips}>
              {LENGTHS.map((n) => chip(n ? `${n} days` : 'No end', days === n, () => setDays(n)))}
            </View>

            <Text style={s.label}>XP EACH DAY</Text>
            <View style={s.chips}>{XP_PER_DAY.map((n) => chip(`+${n}`, xp === n, () => setXp(n), `${n} XP a day`))}</View>

            <Text style={s.label}>{days ? 'BONUS FOR FINISHING' : 'BONUS AT 7, 30 AND 100 DAYS'}</Text>
            <View style={s.chips}>{BONUSES.map((n) => chip(n ? `${n} XP` : 'None', bonus === n, () => setBonus(n), `Bonus ${n} XP`))}</View>

            <View style={s.toggle}>
              <View style={{ flex: 1 }}>
                <Text style={[kidText.body, { color: K.ink }]}>Restart if days are missed</Text>
                <Text style={kidText.muted}>{missRule({ restartOnMiss: restart, allowedMissesPerWeek: misses })}</Text>
              </View>
              <Switch value={restart} onValueChange={setRestart} trackColor={{ true: p.accent, false: K.line }}
                accessibilityLabel="Restart if days are missed" />
            </View>
            {restart ? (
              <View>
                <Text style={s.label}>MISSES ALLOWED EACH WEEK</Text>
                <View style={[s.chips, { marginTop: 8 }]}>{MISSES.map((n) => chip(String(n), misses === n, () => setMisses(n), `${n} misses allowed a week`))}</View>
              </View>
            ) : null}

            <Text style={kidText.muted}>
              {days ? `${days} days × ${xp} XP${bonus ? ` + ${bonus} XP bonus` : ''} = up to ${days * xp + bonus} XP.`
                : `${xp} XP every day${bonus ? `, plus ${bonus} XP at 7, 30 and 100 days` : ''}.`}
            </Text>
            <View style={[s.row, { gap: 8 }]}>
              <KidButton label="Start daily quest" busy={busy === 'create'} disabled={busy !== null} onPress={start} style={{ flex: 1 }} />
              <KidButton kind="ghost" label="Cancel" onPress={() => setOpen(false)} />
            </View>
          </KidCard>
        ) : (
          <Bouncy onPress={() => setOpen(true)} accessibilityLabel="New daily quest" style={[s.add, { borderColor: p.accent }]}>
            <Text style={[s.addText, { color: p.accentInk }]}>+ New daily quest</Text>
          </Bouncy>
        )}

        {ended.length > 0 ? (
          <View style={{ gap: 10 }}>
            <Text style={s.label}>FINISHED AND STOPPED</Text>
            {ended.slice(0, 3).map((q) => <DailyQuestCard key={q.id} q={q} mode="parent" />)}
          </View>
        ) : null}
      </View>
    </FadeIn>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  idea: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1.5, borderColor: K.line,
    paddingVertical: 5, paddingHorizontal: 9, backgroundColor: K.white, maxWidth: '100%',
  },
  ideaText: { fontFamily: KF.heavy, fontSize: 12.5, color: K.text2, flexShrink: 1 },
  input: {
    fontFamily: KF.bold, fontSize: 15, color: K.ink, backgroundColor: K.bg, borderRadius: 16,
    borderWidth: 1.5, borderColor: K.line, paddingHorizontal: 14, paddingVertical: 12,
  },
  label: { fontFamily: KF.heavy, fontSize: 11.5, color: K.text3, letterSpacing: 0.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -4 },
  chip: { borderRadius: 999, borderWidth: 1.5, borderColor: K.line, paddingVertical: 7, paddingHorizontal: 13, backgroundColor: K.white },
  chipText: { fontFamily: KF.heavy, fontSize: 13.5 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: K.line, paddingTop: 10 },
  add: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 22, paddingVertical: 14, alignItems: 'center', backgroundColor: K.white },
  addText: { fontFamily: KF.black, fontSize: 15 },
});
