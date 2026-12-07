import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { skipDailyQuest, tickDailyQuest, type DailyQuest } from '../../services/api';
import { coin, oops } from '../../utils/feedback';
import { ask, notify } from '../../utils/notify';
import DailyQuestCard from '../family/DailyQuestCard';
import { celebrate } from '../fun/Celebration';
import { FadeIn } from '../fun/Motion';
import { KidSection, kidText } from './KidChrome';

/**
 * A family child's daily quests, with "I did it today!" on each. A quest that has
 * just been finished is celebrated once on this device.
 */
export default function KidDailyQuests({ quests, onChanged, hideTitle = false }: {
  quests: DailyQuest[]; onChanged: () => Promise<unknown>;
  /** Leave out the section title, on a screen whose header already says it. */
  hideTitle?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const done = quests.find((q) => q.status === 'COMPLETED');
    if (!done) return;
    const key = `acadia-daily-done:${done.id}`;
    AsyncStorage.getItem(key).then((seen) => {
      if (seen) return;
      void AsyncStorage.setItem(key, '1');
      celebrate({
        kind: 'levelup', emoji: '🏁', title: `You finished “${done.title}”!`,
        subtitle: `All ${done.targetDays} days${done.bonusXp ? ` -- +${done.bonusXp} XP bonus` : ''}. Amazing.`,
      });
    }).catch(() => {});
  }, [quests]);

  if (quests.length === 0) return null;

  const tick = async (q: DailyQuest) => {
    setBusy(q.id);
    try {
      await tickDailyQuest(q.id);
      coin();
      notify('Sent to your parent!', `They'll check “${q.title}” for today.`, 'success');
      await onChanged();
    } catch {
      oops();
      notify('Could not tick', 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  /** Asks first: a skip can't be undone, and it uses one of the week's skips. */
  const skip = async (q: DailyQuest) => {
    const left = q.skipsLeftThisWeek;
    const what = left === null
      ? 'You won’t get XP for today, but your streak stays.'
      : `You won’t get XP for today, but your streak stays. This uses ${left === 1 ? 'your last skip' : `1 of your ${left} skips`} this week.`;
    if (!(await ask(`Skip “${q.title}” today?`, `${what} You can’t undo a skip.`, { confirmLabel: 'Skip today' }))) return;
    setBusy(q.id);
    try {
      await skipDailyQuest(q.id);
      notify('Skipped for today', 'See you tomorrow!', 'success');
      await onChanged();
    } catch (e: any) {
      oops();
      notify('Could not skip', e?.response?.data?.error ?? 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const toDo = quests.filter((q) => q.canTick).length;
  return (
    <FadeIn>
      {hideTitle ? null : (
        <>
          <KidSection emoji="🔥" title="Every day" />
          <Text style={[kidText.muted, { marginTop: -6, marginBottom: 10 }]}>
            {toDo ? `${toDo} to do today. Tick it when it’s done!` : 'All ticked for today. See you tomorrow!'}
          </Text>
        </>
      )}
      <View style={{ gap: 12 }}>
        {quests.map((q) => <DailyQuestCard key={q.id} q={q} mode="kid" busy={busy} onTick={() => tick(q)} onSkip={() => skip(q)} />)}
      </View>
    </FadeIn>
  );
}
