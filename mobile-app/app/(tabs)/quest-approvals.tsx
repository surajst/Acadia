import DailyQuestsPanel from '@/components/parent/DailyQuestsPanel';
import { QuestsDetail, WaitingList, useChildQuests } from '@/components/parent/ParentQuests';

/** Quests and daily ticks the chosen child says are done, each with Approve. */
export default function QuestApprovalsScreen() {
  const q = useChildQuests();
  return (
    <QuestsDetail q={q} title="To approve" emoji="⏳"
      subtitle={q.child ? `What ${q.child.firstName} says is done. Approve to pay the XP.` : 'Pick a child to see what is waiting.'}>
      <WaitingList q={q} />
      {q.kids ? <DailyQuestsPanel onlyWaiting child={q.child} kids={q.kids} onChanged={() => { void q.refreshAll(); }} /> : null}
    </QuestsDetail>
  );
}
