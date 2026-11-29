import { isAxiosError } from 'axios';
import { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { addParentReward, approveParentQuest, assignParentQuest, decideParentReward } from '@/services/api';
import { useTheme, type Theme } from '@/context/ThemeContext';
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
const REWARD_STATUS: Record<string, string> = {
  AVAILABLE: 'On offer',
  CLAIMED_AWAITING_DELIVERY: 'Claimed -- hand it over',
  PENDING: 'Asked for',
  APPROVED: 'Approved',
  HELD: 'On hold',
  DELIVERED: 'Given',
};

/**
 * A family parent's quests and rewards for one child: set them, approve the
 * quests the child says are done (which pays the XP), and mark claimed rewards
 * as given.
 *
 * Reads the parent dashboard already loaded by the tabs layout, for whichever
 * child is selected there, and refreshes it after every change so the home
 * screen and this one agree.
 */
export default function HomeTasksScreen() {
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const { data, refreshData, selectedChildId, selectChild } = useContext(DataContext);

  const children: any[] = Array.isArray(data?.children) ? data.children : [];
  const child = data?.student ?? {};
  const quests: any[] = Array.isArray(data?.parentQuests) ? data.parentQuests : [];
  const rewards: any[] = Array.isArray(data?.parentRewards) ? data.parentRewards : [];

  const waitingQuests = quests.filter((q) => AWAITING.includes(q.status));
  const claimedRewards = rewards.filter((r) => r.status === 'CLAIMED_AWAITING_DELIVERY');
  const otherQuests = quests.filter((q) => !AWAITING.includes(q.status));
  const otherRewards = rewards.filter((r) => r.status !== 'CLAIMED_AWAITING_DELIVERY');

  const [questTitle, setQuestTitle] = useState('');
  const [questXp, setQuestXp] = useState('50');
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardXp, setRewardXp] = useState('200');
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const run = async (key: string, action: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    try {
      await action();
      if (done) notifySuccess(done);
      await refreshData();
    } catch (e) {
      notify('Something went wrong', errorText(e, 'Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  if (children.length === 0) {
    return (
      <View style={[s.page, s.content]}>
        <View style={s.card}>
          <Text style={s.cardTitle}>No children yet</Text>
          <Text style={s.muted}>Add a child first, then set them quests and rewards here.</Text>
          <TouchableOpacity style={s.primary} onPress={() => router.push('/family' as never)} accessibilityRole="button">
            <Text style={s.primaryText}>Add a child</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const xp = (raw: string) => parseInt(raw, 10);

  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={async () => { setRefreshing(true); await refreshData(); setRefreshing(false); }} tintColor={T.brand} />}
    >
      {children.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {children.map((c) => {
            const on = c.id === (selectedChildId ?? child.id);
            return (
              <TouchableOpacity key={c.id} style={[s.chip, on && s.chipOn]} onPress={() => selectChild(c.id)}
                accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Text style={[s.chipText, on && s.chipTextOn]}>{c.firstName}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {(waitingQuests.length > 0 || claimedRewards.length > 0) && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Waiting for you</Text>
          {waitingQuests.map((q) => (
            <View key={q.id} style={s.item}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.itemTitle}>{q.taskDescription}</Text>
                <Text style={s.muted}>{child.firstName} says it’s done · +{q.xpBounty} XP</Text>
              </View>
              <TouchableOpacity style={s.smallButton} disabled={busy !== null}
                onPress={() => run(q.id, () => approveParentQuest(q.id), `+${q.xpBounty} XP for ${child.firstName}`)}
                accessibilityRole="button">
                {busy === q.id ? <ActivityIndicator color={T.surface} /> : <Text style={s.primaryText}>Approve</Text>}
              </TouchableOpacity>
            </View>
          ))}
          {claimedRewards.map((r) => (
            <View key={r.id} style={s.item}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.itemTitle}>{r.rewardTitle}</Text>
                <Text style={s.muted}>{child.firstName} claimed it for {r.xpCost} XP</Text>
              </View>
              <TouchableOpacity style={s.smallButton} disabled={busy !== null}
                onPress={() => run(r.id, () => decideParentReward(r.id, 'deliver'))} accessibilityRole="button">
                {busy === r.id ? <ActivityIndicator color={T.surface} /> : <Text style={s.primaryText}>Given</Text>}
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      <View style={s.card}>
        <Text style={s.cardTitle}>Set a quest for {child.firstName ?? 'your child'}</Text>
        <TextInput style={s.input} value={questTitle} onChangeText={setQuestTitle}
          placeholder="e.g. Read for 20 minutes" placeholderTextColor={T.text3} maxLength={120} />
        <View style={s.row}>
          <TextInput style={[s.input, { width: 110 }]} value={questXp}
            onChangeText={(t) => setQuestXp(t.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad" accessibilityLabel="XP for this quest" />
          <Text style={s.muted}>XP when you approve it</Text>
        </View>
        <TouchableOpacity style={s.primary} disabled={busy !== null} accessibilityRole="button"
          onPress={() => {
            if (!questTitle.trim()) { notify('Quest not set', 'Give the quest a name.'); return; }
            if (!(xp(questXp) >= 1 && xp(questXp) <= 1000)) { notify('Quest not set', 'A quest is worth 1 to 1000 XP.'); return; }
            void run('quest', async () => {
              await assignParentQuest({ studentId: child.id, title: questTitle.trim(), xpReward: xp(questXp) });
              setQuestTitle('');
            }, 'Quest set');
          }}>
          {busy === 'quest' ? <ActivityIndicator color={T.surface} /> : <Text style={s.primaryText}>Set quest</Text>}
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <Text style={s.cardTitle}>Offer a reward</Text>
        <TextInput style={s.input} value={rewardTitle} onChangeText={setRewardTitle}
          placeholder="e.g. Ice cream on Sunday" placeholderTextColor={T.text3} maxLength={80} />
        <View style={s.row}>
          <TextInput style={[s.input, { width: 110 }]} value={rewardXp}
            onChangeText={(t) => setRewardXp(t.replace(/\D/g, '').slice(0, 5))}
            keyboardType="number-pad" accessibilityLabel="XP the reward costs" />
          <Text style={s.muted}>XP it costs</Text>
        </View>
        <TouchableOpacity style={s.primary} disabled={busy !== null} accessibilityRole="button"
          onPress={() => {
            if (!rewardTitle.trim()) { notify('Reward not added', 'Give the reward a name.'); return; }
            if (!(xp(rewardXp) >= 1 && xp(rewardXp) <= 10000)) { notify('Reward not added', 'A reward costs 1 to 10000 XP.'); return; }
            void run('reward', async () => {
              await addParentReward({ studentId: child.id, title: rewardTitle.trim(), xpCost: xp(rewardXp) });
              setRewardTitle('');
            }, 'Reward added');
          }}>
          {busy === 'reward' ? <ActivityIndicator color={T.surface} /> : <Text style={s.primaryText}>Add reward</Text>}
        </TouchableOpacity>
      </View>

      {otherQuests.length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Quests</Text>
          {otherQuests.map((q) => (
            <View key={q.id} style={s.item}>
              <Text style={[s.itemTitle, { flex: 1 }]}>{q.taskDescription}</Text>
              <Text style={s.status}>{QUEST_STATUS[q.status] ?? q.status} · {q.xpBounty} XP</Text>
            </View>
          ))}
        </View>
      )}

      {otherRewards.length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Rewards</Text>
          {otherRewards.map((r) => (
            <View key={r.id} style={s.item}>
              <Text style={[s.itemTitle, { flex: 1 }]}>{r.rewardTitle}</Text>
              <Text style={s.status}>{REWARD_STATUS[r.status] ?? r.status} · {r.xpCost} XP</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: T.surface, borderRadius: T.r, borderWidth: 1, borderColor: T.line, padding: 16, gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: T.text },
  muted: { fontSize: 13, lineHeight: 18, color: T.text3, flexShrink: 1 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  item: {
    flexDirection: 'row', gap: 10, alignItems: 'center',
    paddingTop: 10, borderTopWidth: 1, borderTopColor: T.line,
  },
  itemTitle: { fontSize: 14.5, fontWeight: '600', color: T.text },
  status: { fontSize: 12.5, fontWeight: '600', color: T.text3 },
  input: {
    backgroundColor: T.surface2, borderWidth: 1, borderColor: T.line, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, color: T.text,
  },
  primary: { backgroundColor: T.brand, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: T.surface, fontSize: 14.5, fontWeight: '700' },
  smallButton: { backgroundColor: T.brand, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14 },
  chips: { gap: 8 },
  chip: {
    minHeight: 38, justifyContent: 'center', paddingHorizontal: 14,
    borderRadius: T.pill, backgroundColor: T.surface, borderWidth: 1, borderColor: T.line,
  },
  chipOn: { backgroundColor: T.brand50, borderColor: T.brand },
  chipText: { fontSize: 13, fontWeight: '600', color: T.text2 },
  chipTextOn: { color: T.brand },
});
