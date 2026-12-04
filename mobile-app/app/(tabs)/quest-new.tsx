import { NewQuest, QuestsDetail, useChildQuests } from '@/components/parent/ParentQuests';

/** Set a quest: one-tap quick quests or your own, for one child or everyone. */
export default function NewQuestScreen() {
  const q = useChildQuests({ allowAll: true });
  return (
    <QuestsDetail q={q} allowAll title="New quest" emoji="⚡"
      subtitle={q.child ? `A one-off quest for ${q.child.firstName}.` : 'A one-off quest for all your children.'}>
      <NewQuest q={q} />
    </QuestsDetail>
  );
}
