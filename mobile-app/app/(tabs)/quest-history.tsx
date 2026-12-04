import { QuestHistory, QuestsDetail, useChildQuests } from '@/components/parent/ParentQuests';

/** Every one-off quest the chosen child has had, to do and done. */
export default function QuestHistoryScreen() {
  const q = useChildQuests();
  return (
    <QuestsDetail q={q} title="Quest history" emoji="📋"
      subtitle={q.child ? `Everything set for ${q.child.firstName} so far.` : 'Pick a child to see their quests.'}>
      <QuestHistory q={q} />
    </QuestsDetail>
  );
}
