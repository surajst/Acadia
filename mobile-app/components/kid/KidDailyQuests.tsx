import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { tickDailyQuest, type DailyQuest } from '../../services/api';
import { coin, oops } from '../../utils/feedback';
import { notify } from '../../utils/notify';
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
        {quests.map((q) => <DailyQuestCard key={q.id} q={q} mode="kid" busy={busy} onTick={() => tick(q)} />)}
      </View>
    </FadeIn>
  );
}
