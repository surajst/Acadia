import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { DailyQuest } from '../../services/api';
import { Bouncy, FillBar } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidButton, KidCard, kidText, useKidPalette } from '../kid/KidChrome';
import { K, KF, questPicture } from '../kid/kidTheme';
import QuestEditor, { EditLink, type QuestEdit } from '../parent/QuestEditor';

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** The rule for missed days, in a few words. */
export function missRule(q: Pick<DailyQuest, 'restartOnMiss' | 'allowedMissesPerWeek'>): string {
  if (!q.restartOnMiss) return 'Missed days don’t reset it';
  if (q.allowedMissesPerWeek === 0) return 'Miss a day and it starts again';
  const n = q.allowedMissesPerWeek;
  return `${n} missed day${n === 1 ? '' : 's'} a week allowed`;
}

/**
 * One daily quest: its picture, how far along it is ("Day 5 of 21", or days so
 * far for one with no end), the current run, the last two weeks day by day,
 * and the rule for missed days.
 *
 * The child sees "I did it today!"; the parent sees the days waiting for them, with
 * Approve and Not done, and can stop the quest.
 */
export default function DailyQuestCard({ q, mode, busy, onTick, onSkip, onReview, onStop, onEdit }: {
  q: DailyQuest; mode: 'kid' | 'parent'; busy?: string | null;
  onTick?: () => void;
  /** The child takes today off (after confirming). */
  onSkip?: () => void;
  onReview?: (dayId: string, approved: boolean) => void;
  onStop?: () => void;
  /** The parent changes the name, XP a day or bonus; true when it saved. */
  onEdit?: (e: QuestEdit) => Promise<boolean>;
}) {
  const p = useKidPalette();
  const [editing, setEditing] = useState(false);
  const finished = q.status === 'COMPLETED';
  const stopped = q.status === 'STOPPED';
  const headline = q.targetDays
    ? `Day ${q.done} of ${q.targetDays}`
    : `${q.done} day${q.done === 1 ? '' : 's'} so far`;
  const reward = q.targetDays
    ? `+${q.xpPerDay} XP a day${q.bonusXp ? ` · ${q.bonusXp} XP bonus at the end` : ''}`
    : `+${q.xpPerDay} XP a day${q.bonusXp && q.nextMilestone ? ` · ${q.bonusXp} XP bonus at ${q.nextMilestone} days` : ''}`;
  const missesLeft = q.restartOnMiss ? Math.max(0, q.allowedMissesPerWeek - q.missesThisWeek) : null;

  return (
    <KidCard tone={finished ? 'mint' : 'white'} testID={`daily-${q.title}`} style={[{ gap: 12 }, stopped ? { opacity: 0.6 } : null]}>
      <View style={s.row}>
        <View style={[s.tile, { backgroundColor: finished ? K.white : p.accentSoft }]}>
          <Emoji3D emoji={finished ? '🏆' : (q.emoji ?? questPicture(q.title))} size={36} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={kidText.title} numberOfLines={2}>{q.title}</Text>
          <Text style={[s.headline, { color: finished ? K.greenInk : p.accentInk }]}>
            {finished ? `Finished! All ${q.targetDays} days 🏁` : stopped ? `Stopped · ${q.done} days done` : headline}
          </Text>
        </View>
        {q.run > 1 && !finished && !stopped ? (
          <View style={s.run} accessibilityLabel={`${q.run} days in a row`}>
            <Emoji3D emoji="🔥" size={18} />
            <Text style={s.runText}>{q.run}</Text>
          </View>
        ) : null}
      </View>

      {q.targetDays && !stopped ? (
        <FillBar percent={q.progress ?? 0} color={finished ? K.green : K.orange} track={K.track} height={10} />
      ) : null}

      {/* The last two weeks */}
      <View style={s.cal} accessibilityLabel={`Last two weeks: ${q.calendar.filter((c) => c.state === 'DONE').length} days done`}>
        {q.calendar.map((c) => (
          <View key={c.date} style={s.calCol}>
            <View style={[s.dot,
              c.state === 'DONE' ? { backgroundColor: K.orange, borderColor: K.orange }
                : c.state === 'WAITING' ? { backgroundColor: K.cream, borderColor: K.orange, borderStyle: 'dashed' }
                : c.state === 'SKIPPED' ? { backgroundColor: K.white, borderColor: K.text3, borderStyle: 'dotted' }
                : c.state === 'MISSED' ? { backgroundColor: K.bg, borderColor: K.line }
                : c.state === 'TODAY' ? { borderColor: p.accent }
                : { borderColor: 'transparent', backgroundColor: 'transparent' }]}>
              {c.state === 'DONE' ? <Text style={s.tick}>✓</Text>
                : c.state === 'WAITING' ? <Text style={s.wait}>…</Text>
                : c.state === 'SKIPPED' ? <Text style={s.miss}>–</Text>
                : c.state === 'MISSED' ? <Text style={s.miss}>×</Text> : null}
            </View>
            <Text style={[s.calLabel, c.date === q.calendar[q.calendar.length - 1].date ? { color: p.accentInk } : null]}>{c.label}</Text>
          </View>
        ))}
      </View>

      <Text style={kidText.muted}>
        {reward}
        {'\n'}{missRule(q)}{missesLeft !== null && q.allowedMissesPerWeek > 0 && !finished ? ` · ${missesLeft} left this week` : ''}
        {q.restarts > 0 ? ` · started again ${q.restarts}×` : ''}
        {q.skipped > 0 ? `\n⏭️ Skipped ${q.skipped} day${q.skipped === 1 ? '' : 's'}` : ''}
      </Text>

      {mode === 'kid' && q.status === 'ACTIVE' ? (
        q.canTick ? (
          <View style={{ gap: 6 }}>
            {q.today === 'REJECTED' ? <Text style={[kidText.muted, { color: K.orangeInk }]}>Your parent said not yet today -- do it and tick again.</Text> : null}
            <KidButton kind="green" label="👍 I did it today!" busy={busy === q.id} disabled={!!busy}
              accessibilityLabel={`I did it today: ${q.title}`} onPress={onTick} />
            <Text style={[kidText.muted, { textAlign: 'center', fontSize: 12 }]}>Tap after you’ve done it -- your parent will check.</Text>
            {onSkip ? (
              q.canSkip ? (
                <Bouncy onPress={onSkip} sound={false} disabled={!!busy} accessibilityLabel={`Skip today: ${q.title}`} style={s.skip}>
                  <Text style={[s.skipText, { color: p.accentInk }]}>
                    ⏭️ Skip today{q.skipsLeftThisWeek !== null ? ` · ${q.skipsLeftThisWeek} skip${q.skipsLeftThisWeek === 1 ? '' : 's'} left this week` : ''}
                  </Text>
                </Bouncy>
              ) : (
                <Text style={[kidText.muted, { textAlign: 'center', fontSize: 12 }]}>No skips left this week.</Text>
              )
            ) : null}
          </View>
        ) : (
          <View style={[s.status, { backgroundColor: q.today === 'APPROVED' ? K.mint : q.today === 'SKIPPED' ? K.bg : K.cream }]}>
            <Text style={[s.statusText, { color: q.today === 'APPROVED' ? K.greenInk : q.today === 'SKIPPED' ? K.text2 : K.orangeInk }]}>
              {q.today === 'APPROVED' ? '🎉 Done for today! Come back tomorrow.'
                : q.today === 'SKIPPED' ? '⏭️ Skipped today. Your streak is safe -- see you tomorrow!'
                : '⏳ Waiting for your parent to check today'}
            </Text>
          </View>
        )
      ) : null}

      {mode === 'parent' && q.waiting.length > 0 ? (
        <View style={{ gap: 8 }}>
          {q.waiting.map((w) => (
            <View key={w.dayId} style={s.waitRow}>
              <Text style={[kidText.body, { flex: 1, color: K.ink }]}>Done {shortDate(w.date)}?</Text>
              <KidButton small kind="green" label="Approve" busy={busy === w.dayId} disabled={!!busy}
                accessibilityLabel={`Approve ${q.title} on ${shortDate(w.date)}`} onPress={() => onReview?.(w.dayId, true)} />
              <KidButton small kind="ghost" label="Not done" disabled={!!busy}
                accessibilityLabel={`Not done: ${q.title} on ${shortDate(w.date)}`} onPress={() => onReview?.(w.dayId, false)} />
            </View>
          ))}
        </View>
      ) : null}

      {mode === 'parent' && q.status === 'ACTIVE' && onEdit && editing ? (
        <QuestEditor name={q.title} initial={{ title: q.title, xp: q.xpPerDay, bonus: q.bonusXp }}
          xpChoices={[5, 10, 15, 20, 50]} maxXp={200} xpLabel="XP a day"
          bonusChoices={[0, 50, 100, 200]} maxBonus={2000} onCancel={() => setEditing(false)}
          onSave={async (e) => { const ok = await onEdit(e); if (ok) setEditing(false); return ok; }} />
      ) : null}

      {mode === 'parent' && q.status === 'ACTIVE' && (onStop || onEdit) && !editing ? (
        <View style={[s.row, { justifyContent: 'flex-end', gap: 14 }]}>
          {onEdit ? <EditLink name={q.title} onPress={() => setEditing(true)} /> : null}
          {onStop ? (
            <Bouncy onPress={onStop} sound={false} accessibilityLabel={`Stop ${q.title}`}>
              <Text style={s.stop}>Stop this daily quest</Text>
            </Bouncy>
          ) : null}
        </View>
      ) : null}
    </KidCard>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  headline: { fontFamily: KF.heavy, fontSize: 14, marginTop: 2 },
  run: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: K.cream, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  runText: { fontFamily: KF.black, fontSize: 14, color: K.orangeInk },
  cal: { flexDirection: 'row', justifyContent: 'space-between' },
  calCol: { alignItems: 'center', gap: 2, flex: 1 },
  dot: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tick: { fontFamily: KF.black, fontSize: 11, color: K.white, lineHeight: 13 },
  wait: { fontFamily: KF.black, fontSize: 11, color: K.orangeInk, lineHeight: 12 },
  miss: { fontFamily: KF.black, fontSize: 11, color: K.text3, lineHeight: 13 },
  calLabel: { fontFamily: KF.heavy, fontSize: 9.5, color: K.text3 },
  status: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  statusText: { fontFamily: KF.heavy, fontSize: 14, textAlign: 'center' },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: K.cream, borderRadius: 16, padding: 8, paddingLeft: 12 },
  stop: { fontFamily: KF.heavy, fontSize: 13, color: '#B42318', paddingVertical: 4 },
  skip: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999 },
  skipText: { fontFamily: KF.heavy, fontSize: 13.5, textAlign: 'center' },
});
