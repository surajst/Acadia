import DailyQuestsPanel from '@/components/parent/DailyQuestsPanel';
import { QuestsDetail, useChildQuests } from '@/components/parent/ParentQuests';

/** Daily quests: the chosen child's (with ticks to approve and Stop), and a form to start one. */
export default function DailyQuestsScreen() {
  const q = useChildQuests({ allowAll: true });
  return (
    <QuestsDetail q={q} allowAll title="Daily quests" emoji="🔥"
      subtitle="Something to do every day -- a book, a course, practice. They tick each day; you approve it.">
      {q.kids ? <DailyQuestsPanel child={q.child} kids={q.kids} onChanged={() => { void q.refreshAll(); }} /> : null}
    </QuestsDetail>
  );
}
