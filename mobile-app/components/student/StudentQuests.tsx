import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { claimQuest, getKidHome, getStudentTasks, tickDailyQuest, type KidHome } from '../../services/api';
import { KID_HOME, useCached } from '../../utils/cache';
import { coin, oops } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { SummitScene } from '../brand/Art';
import Glyph from '../brand/Glyph';
import { C, TONES, useLook } from '../brand/look';
import { Meter, Panel, Segmented, ToneRow, screen, text } from '../brand/ui';
import { STUDENT_TASKS } from './data';
import { openingTab, questBoard, questCounts, type QuestRow, type QuestTab, type StudentTask } from './view';

const EMPTY: Record<QuestTab, { title: string; detail: string }> = {
  daily: { title: 'No daily quests yet', detail: 'Your parent can set one for you.' },
  home: { title: 'No quests from home', detail: 'Ask your parent for a quest!' },
  challenges: { title: 'No challenges right now', detail: 'Your teachers will set some soon.' },
};

/**
 * A school student's Quests tab: what to do every day, what a parent asked
 * for, and the challenges teachers set. Quests from home pay Parent points and
 * wait for a parent to check them; challenges pay XP and open to be answered.
 */
export default function StudentQuests() {
  const router = useRouter();
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { data: home, refresh: refreshHome, error: homeFailed } = useCached<KidHome>(KID_HOME, getKidHome);
  const { data: tasks, refresh: refreshTasks, error: tasksFailed } = useCached<StudentTask[]>(STUDENT_TASKS, getStudentTasks);
  const [chosen, setChosen] = useState<QuestTab | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const board = questBoard(home, tasks);
  // Waits for the quests from home before choosing, so the list does not jump.
  const tab = chosen ?? (home || homeFailed ? openingTab(board) : 'daily');
  const rows = board[tab];
  const loading = tab === 'challenges' ? !tasks : !home;
  const failed = tab === 'challenges' ? tasksFailed : homeFailed;
  const helping = home?.volunteer?.waiting ?? 0;

  const reload = () => Promise.all([refreshHome().catch(() => {}), refreshTasks().catch(() => {})]);

  const act = async (row: QuestRow) => {
    setBusy(row.id);
    try {
      await (row.action === 'tick' ? tickDailyQuest(row.id) : claimQuest(row.id));
      coin();
      notify('Sent to your parent!', `They'll check “${row.title}” and give you the points.`, 'success');
      await refreshHome().catch(() => {});
    } catch {
      oops();
      notify('Could not send', 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="quests-screen"
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={look.brand}
        onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}>
      <View style={[s.hero, { paddingTop: insets.top + 24 }]}>
        <SummitScene />
        <Text style={s.eyebrow}>Quests</Text>
        <Text style={s.title} accessibilityRole="header">Level up today</Text>
        <Text style={s.counts} testID="quests-counts">
          {questCounts(board)}
        </Text>
      </View>

      <View style={[screen.body, { marginTop: -34 }]}>
        <Panel style={s.board}>
          <Segmented idPrefix="quests" value={tab} onChange={setChosen}
            options={[{ key: 'daily', label: 'Daily' }, { key: 'home', label: 'From home' }, { key: 'challenges', label: 'Challenges' }]} />
          {loading || rows.length === 0 ? (
            <View style={s.empty} testID="quests-empty">
              <Text style={text.strong}>{failed ? 'Couldn’t load your quests' : loading ? 'Loading…' : EMPTY[tab].title}</Text>
              {loading && !failed ? null : <Text style={text.small}>{failed ? 'Pull down to try again.' : EMPTY[tab].detail}</Text>}
            </View>
          ) : rows.map((row, i) => (
            <Row key={row.id} row={row} first={i === 0} busy={busy === row.id} disabled={busy !== null}
              onAct={() => act(row)} onOpen={() => router.push('/challenges' as never)} />
          ))}
        </Panel>

        {board.total > 0 ? (
          <Panel style={s.strip} testID="quests-progress" accessibilityLabel={`${board.done} of ${board.total} daily quests and challenges done`}>
            <Glyph name="flame" size={22} color={TONES.amber.solid} />
            <Text style={s.stripText} numberOfLines={2}>{board.done} of {board.total} daily and school quests done</Text>
            <View style={{ width: 72 }}><Meter percent={(board.done / board.total) * 100} color={TONES.amber.solid} track="#F7E2BE" /></View>
          </Panel>
        ) : null}

        {board.daily.length ? (
          <ToneRow plain tone="coral" glyph="flame" title="Every day" detail="Your streaks, and days you can skip"
            onPress={() => router.push('/kid-daily' as never)} testID="quests-every-day" />
        ) : null}
        <ToneRow plain tone="pink" glyph="hand" title="Helped out" testID="quests-helped" detailLines={2}
          detail={helping ? `${helping} waiting for your parent` : 'Tell your parent when you help at home'}
          onPress={() => router.push('/volunteer' as never)} />
      </View>
    </ScrollView>
  );
}

/** One quest: where it stands, who set it, what it earns, and the button when there is something to do. */
function Row({ row, first, busy, disabled, onAct, onOpen }: {
  row: QuestRow; first: boolean; busy: boolean; disabled: boolean; onAct: () => void; onOpen: () => void;
}) {
  const look = useLook();
  const now = row.state === 'now';
  const badge = row.state === 'done' ? TONES.teal.solid : now ? look.brand : row.state === 'waiting' ? TONES.amber.soft : C.line;
  const home = row.from === 'home';
  const claim = row.action === 'claim' || row.action === 'tick';
  const body = (
    <>
      <View style={[s.badge, { backgroundColor: badge }]}>
        <Glyph name={row.state === 'done' ? 'tick' : now ? 'star' : row.state === 'waiting' ? 'clock' : 'lock'} size={16}
          color={row.state === 'done' || now ? C.white : row.state === 'waiting' ? TONES.amber.ink : C.muted} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.rowTitle} numberOfLines={2}>{row.title}</Text>
        <Text style={text.small} numberOfLines={1}>
          <Text style={home ? { color: TONES.pink.ink, fontWeight: '600' } : null}>{home ? 'From home' : 'From school'}</Text>
          {row.note ? ` · ${row.note}` : ''}
        </Text>
      </View>
      <View style={s.right}>
        <Text style={[s.reward, { color: row.state === 'done' ? TONES.teal.ink : home ? TONES.pink.ink : look.ink }]}>{row.reward}</Text>
        {claim ? (
          <Pressable onPress={onAct} disabled={disabled} accessibilityRole="button" accessibilityLabel={`I did it: ${row.title}`}
            accessibilityState={{ busy, disabled }} hitSlop={6}
            style={({ pressed }) => [s.did, { backgroundColor: look.brand, opacity: pressed || (disabled && !busy) ? 0.6 : 1 }]}>
            {busy ? <ActivityIndicator size="small" color={C.white} /> : <Text style={s.didText}>I did it!</Text>}
          </Pressable>
        ) : null}
      </View>
    </>
  );
  const style = [s.row, !first && s.divided];
  return row.action === 'open'
    ? <Pressable onPress={onOpen} style={style} accessibilityRole="button" accessibilityLabel={`Open ${row.title}, ${row.reward}`} testID={`quest-${row.title}`}>{body}</Pressable>
    : <View style={style} testID={`quest-${row.title}`}>{body}</View>;
}

const s = StyleSheet.create({
  hero: { minHeight: 268, paddingHorizontal: 16, paddingBottom: 60, overflow: 'hidden', backgroundColor: '#3A2E8F' },
  eyebrow: { fontSize: 16, fontWeight: '600', color: C.white },
  title: { fontSize: 28, lineHeight: 36, fontWeight: '800', color: C.white, marginTop: 4 },
  counts: { fontSize: 14, fontWeight: '600', color: C.white, marginTop: 4 },
  board: { borderRadius: 26, paddingBottom: 6 },
  empty: { minHeight: 76, maxHeight: 100, justifyContent: 'center', paddingVertical: 16, paddingHorizontal: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  divided: { borderTopWidth: 1, borderTopColor: C.rule },
  badge: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: C.ink },
  right: { alignItems: 'flex-end', gap: 6 },
  reward: { fontSize: 13.5, fontWeight: '800' },
  did: { minWidth: 78, minHeight: 34, borderRadius: 17, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
  didText: { fontSize: 13, fontWeight: '700', color: C.white },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: TONES.amber.soft, borderColor: TONES.amber.line },
  stripText: { flex: 1, fontSize: 14.5, fontWeight: '700', color: C.ink },
});
