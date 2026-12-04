import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Bouncy, FadeIn } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidCard, KidSection, kidText } from '../kid/KidChrome';
import { K, KF } from '../kid/kidTheme';

/** One piece of work a teacher set, as the student and their parents see it. */
export type HomeworkItem = {
  id: string; title: string; description?: string | null; subjectCode: string; taskType?: string | null;
  xpReward?: number | null; dueDate?: string | null; taskStatus?: string | null;
  submissionStatus?: string | null; handedIn?: boolean;
};

const SUBJECT_EMOJI: [RegExp, string][] = [
  [/MATH/, '➗'], [/SCIENCE|PHYSICS|CHEM|BIO|EVS/, '🔬'], [/ENGLISH|LITERATURE/, '📖'], [/HINDI|KANNADA|TAMIL|TELUGU|MARATHI|SANSKRIT|FRENCH|LANGUAGE/, '🗣️'],
  [/SOCIAL|HISTORY|GEOGRAPHY|CIVICS|ECONOMICS/, '🌍'], [/COMPUTER|IT|CODING/, '💻'], [/ART|DRAW/, '🎨'], [/MUSIC/, '🎵'],
  [/SPORT|PHYSICAL|PE$/, '⚽'], [/GK|GENERAL/, '💡'],
];

/** "SOCIAL_STUDIES" → "Social Studies". */
export function subjectName(code: string | null | undefined): string {
  if (!code) return 'General';
  return code.toLowerCase().split(/[_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

export function subjectEmoji(code: string | null | undefined): string {
  const c = (code ?? '').toUpperCase();
  return SUBJECT_EMOJI.find(([re]) => re.test(c))?.[1] ?? '📘';
}

const TYPE: Record<string, string> = { HOMEWORK: 'Homework', PRACTICE: 'Practice', PROJECT: 'Project', READING: 'Reading' };

/** Today in the device's time zone, as YYYY-MM-DD. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export type HomeworkState = 'overdue' | 'today' | 'upcoming' | 'waiting' | 'done' | 'sentBack';

/** Where one piece of work stands: still to do (and when), handed in, checked, or sent back to redo. */
export function homeworkState(h: HomeworkItem): HomeworkState {
  const s = (h.submissionStatus ?? '').toUpperCase();
  if (s === 'APPROVED') return 'done';
  if (s === 'PENDING') return 'waiting';
  const t = today();
  const due = h.dueDate ?? null;
  const base: HomeworkState = due && due < t ? 'overdue' : due === t ? 'today' : 'upcoming';
  if (s === 'REJECTED') return base === 'upcoming' ? 'sentBack' : base;
  return base;
}

/** Counts for a tile: still to do, of which overdue or due today. */
export function homeworkSummary(items: HomeworkItem[] | undefined) {
  const open = (items ?? []).filter((h) => (h.taskStatus ?? 'ACTIVE') === 'ACTIVE' || h.handedIn);
  const states = open.map(homeworkState);
  const toDo = states.filter((x) => x === 'overdue' || x === 'today' || x === 'upcoming' || x === 'sentBack').length;
  const overdue = states.filter((x) => x === 'overdue').length;
  const dueToday = states.filter((x) => x === 'today').length;
  const subjects = new Set(open.filter((h) => !['done', 'waiting'].includes(homeworkState(h))).map((h) => subjectName(h.subjectCode)));
  return { toDo, overdue, dueToday, subjects: [...subjects] };
}

const STATE_LABEL: Record<HomeworkState, { text: string; bg: string; ink: string }> = {
  overdue: { text: 'Overdue', bg: '#FEE2E2', ink: '#991B1B' },
  today: { text: 'Due today', bg: '#FFEDD5', ink: '#9A3412' },
  upcoming: { text: 'To do', bg: '#E0E7FF', ink: '#3730A3' },
  sentBack: { text: 'Sent back, redo', bg: '#FFEDD5', ink: '#9A3412' },
  waiting: { text: 'Handed in', bg: '#E0F2FE', ink: '#075985' },
  done: { text: 'Checked ✓', bg: '#DCFCE7', ink: '#166534' },
};

function dueText(due: string | null | undefined): string {
  if (!due) return 'No due date';
  const t = today();
  if (due === t) return 'Due today';
  const d = new Date(`${due}T00:00:00`);
  const days = Math.round((d.getTime() - new Date(`${t}T00:00:00`).getTime()) / 86400000);
  if (days === 1) return 'Due tomorrow';
  if (days === -1) return 'Was due yesterday';
  const label = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return days < 0 ? `Was due ${label}` : `Due ${label}`;
}

const ORDER: HomeworkState[] = ['overdue', 'today', 'sentBack', 'upcoming', 'waiting', 'done'];

/**
 * A child's homework, filterable by subject, grouped into what needs doing
 * now, what's coming, and what's handed in or checked. `onOpen` makes the
 * to-do items tappable (the student answers them); parents just read.
 */
export function HomeworkList({ items, whose, onOpen }: {
  items: HomeworkItem[]; whose: 'mine' | string; onOpen?: (h: HomeworkItem) => void;
}) {
  const [subject, setSubject] = useState<string | null>(null);
  const subjects = useMemo(() => [...new Set(items.map((h) => h.subjectCode))].sort(), [items]);
  const shown = items.filter((h) => !subject || h.subjectCode === subject);
  const groups: { key: string; title: string; emoji: string; states: HomeworkState[] }[] = [
    { key: 'now', title: whose === 'mine' ? 'Do these first' : 'Still to do', emoji: '⏰', states: ['overdue', 'today', 'sentBack'] },
    { key: 'next', title: 'Coming up', emoji: '🗓️', states: ['upcoming'] },
    { key: 'in', title: 'Handed in', emoji: '📮', states: ['waiting'] },
    { key: 'done', title: 'Checked', emoji: '✅', states: ['done'] },
  ];
  const byState = (h: HomeworkItem) => ORDER.indexOf(homeworkState(h));

  if (items.length === 0) {
    return (
      <KidCard style={s.empty}>
        <Emoji3D emoji="🎉" size={36} />
        <Text style={[kidText.body, { flex: 1 }]}>
          {whose === 'mine' ? 'No homework right now. Enjoy!' : `No homework set for ${whose} right now.`}
        </Text>
      </KidCard>
    );
  }

  return (
    <View style={{ gap: 18 }}>
      <View style={s.chips}>
        {[null, ...subjects].map((code) => {
          const on = subject === code;
          return (
            <Bouncy key={code ?? 'all'} sound={false} onPress={() => setSubject(code)}
              accessibilityLabel={code ? `Only ${subjectName(code)}` : 'All subjects'}
              style={[s.chip, on ? s.chipOn : null]}>
              <Text style={[s.chipText, on ? { color: K.white } : null]}>
                {code ? `${subjectEmoji(code)} ${subjectName(code)}` : 'All subjects'}
              </Text>
            </Bouncy>
          );
        })}
      </View>

      {groups.map((g, gi) => {
        const list = shown.filter((h) => g.states.includes(homeworkState(h)))
          .sort((a, b) => byState(a) - byState(b) || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9'));
        if (list.length === 0) return null;
        return (
          <FadeIn key={g.key} delay={40 + gi * 50}>
            <KidSection emoji={g.emoji} title={`${g.title} · ${list.length}`} />
            <View style={{ gap: 10 }}>
              {list.map((h) => {
                const st = homeworkState(h);
                const label = STATE_LABEL[st];
                const canOpen = !!onOpen && (st === 'overdue' || st === 'today' || st === 'upcoming' || st === 'sentBack');
                const card = (
                  <KidCard style={s.item} testID={`homework-${h.title}`}>
                    <View style={s.subjectTile}><Emoji3D emoji={subjectEmoji(h.subjectCode)} size={30} /></View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={s.subject}>{subjectName(h.subjectCode)} · {TYPE[h.taskType ?? ''] ?? 'Work'}</Text>
                      <Text style={kidText.title} numberOfLines={2}>{h.title}</Text>
                      <Text style={kidText.muted}>{dueText(h.dueDate)}{h.xpReward ? ` · ${h.xpReward} school points` : ''}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <View style={[s.pill, { backgroundColor: label.bg }]}><Text style={[s.pillText, { color: label.ink }]}>{label.text}</Text></View>
                      {canOpen ? <Text style={s.open}>Open ›</Text> : null}
                    </View>
                  </KidCard>
                );
                return canOpen ? (
                  <Bouncy key={h.id} onPress={() => onOpen!(h)} accessibilityLabel={`Open ${h.title}, ${subjectName(h.subjectCode)}, ${label.text}`}>
                    {card}
                  </Bouncy>
                ) : <View key={h.id}>{card}</View>;
              })}
            </View>
          </FadeIn>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1.5, borderColor: K.line, backgroundColor: K.white, paddingVertical: 7, paddingHorizontal: 12 },
  chipOn: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
  chipText: { fontFamily: KF.heavy, fontSize: 13, color: K.text2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  subjectTile: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  subject: { fontFamily: KF.heavy, fontSize: 12, color: K.text3, letterSpacing: 0.3 },
  pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { fontFamily: KF.heavy, fontSize: 11.5 },
  open: { fontFamily: KF.heavy, fontSize: 12.5, color: '#4F46E5' },
});
