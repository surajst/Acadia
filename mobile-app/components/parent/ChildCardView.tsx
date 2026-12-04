import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useAuth } from '../../context/AuthContext';
import { openChildProfile, type ChildCard } from '../../services/api';
import { whoosh } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { Bouncy, FillBar } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidButton, KidCard, kidText, useKidPalette } from '../kid/KidChrome';
import { K, KF } from '../kid/kidTheme';

/** Hands the phone to a child: opens their profile on this device. */
export function useHandOver() {
  const router = useRouter();
  const { startSession } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const handOver = async (c: { id: string }) => {
    setBusy(c.id);
    try {
      whoosh();
      await startSession(await openChildProfile(c.id));
      router.replace('/' as never);
    } catch {
      notify('Could not switch', 'Please try again.');
      setBusy(null);
    }
  };
  return { busy, handOver };
}

/** A child at a glance: level, this week, their goal and their interests, with the next things to do. */
export default function ChildCardView({ c, busy, onOpen, onInterests, onQuest, onHandOver }: {
  c: ChildCard; busy: string | null; onOpen?: () => void; onInterests: () => void; onQuest: () => void; onHandOver?: () => void;
}) {
  const p = useKidPalette();
  const week = c.week ?? [];
  const maxXp = Math.max(1, ...week.map((d) => d.xp));
  return (
    <KidCard testID={`child-card-${c.firstName}`} style={{ gap: 14 }}>
      <Bouncy onPress={onOpen} accessibilityLabel={`${c.firstName}'s progress`} sound={false}>
        <View style={s.row}>
          <View style={[s.avatar, { backgroundColor: p.accentSoft }]}><Emoji3D emoji={c.avatar} size={42} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={kidText.big}>{c.firstName}</Text>
            <View style={[s.row, { gap: 10 }]}>
              <Text style={s.meta}>Level {c.level.level}</Text>
              <View style={s.metaItem}><Emoji3D emoji="🔥" size={14} /><Text style={s.meta}>{c.streak}</Text></View>
              <View style={s.metaItem}><Emoji3D emoji="🪙" size={14} /><Text style={s.meta}>{c.balance}</Text></View>
            </View>
          </View>
          <Text style={[s.chev, { color: K.text3 }]}>›</Text>
        </View>
        <FillBar percent={c.level.progress} color={K.orange} track={K.track} height={8} style={{ marginTop: 10 }} />
      </Bouncy>

      {/* This week, day by day */}
      <View>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={s.label}>THIS WEEK</Text>
          <Text style={s.label}>{c.weekXp ?? 0} XP · {week.filter((d) => d.active).length}/7 days</Text>
        </View>
        <View style={s.week} accessibilityLabel={`This week: ${c.weekXp ?? 0} XP over ${week.filter((d) => d.active).length} active days`}>
          {week.map((d, i) => (
            <View key={i} style={s.dayCol}>
              <View style={[s.bar, {
                height: 6 + (d.xp / maxXp) * 40,
                backgroundColor: d.xp ? p.accent : d.active ? K.creamLine : K.track,
              }]} />
              <Text style={[s.dayLabel, d.today ? { color: p.accentInk } : null]}>{d.label}</Text>
              {d.active ? <View style={[s.dot, { backgroundColor: K.orange }]} /> : <View style={s.dot} />}
            </View>
          ))}
        </View>
      </View>

      {c.goal ? (
        <View style={s.row}>
          <Emoji3D emoji={c.goal.emoji} size={28} />
          <View style={{ flex: 1 }}>
            <Text style={kidText.muted} numberOfLines={1}>Saving for {c.goal.title} · {c.goal.progress ?? 0}%</Text>
            <FillBar percent={c.goal.progress ?? 0} color={K.green} track={K.track} height={6} style={{ marginTop: 4 }} />
          </View>
        </View>
      ) : null}

      <Bouncy onPress={onInterests} sound={false} accessibilityLabel={`${c.firstName}'s interests`}>
        <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
          <Text style={s.label}>ENJOYS</Text>
          {c.interests?.length ? c.interests.map((t) => (
            <View key={t.key} style={[s.interest, { backgroundColor: p.accentSoft }]}>
              <Emoji3D emoji={t.emoji} size={16} />
              <Text style={[s.interestText, { color: p.accentInk }]}>{t.label}</Text>
            </View>
          )) : <Text style={kidText.muted}>Shows up as {c.firstName} does quests</Text>}
          <Text style={[s.link, { color: p.accentInk }]}>›</Text>
        </View>
      </Bouncy>

      {(c.waitingQuests || c.volunteerToReview || c.wishes || c.toHandOver) ? null : (
        <Text style={kidText.muted}>
          {c.openQuests ? `${c.openQuests} quest${c.openQuests > 1 ? 's' : ''} in progress.` : `No quests set -- give ${c.firstName} one!`}
        </Text>
      )}

      <View style={[s.row, { gap: 8 }]}>
        {onHandOver ? (
          <KidButton small label={`📱 Hand to ${c.firstName}`} busy={busy === c.id} disabled={busy !== null}
            accessibilityLabel={`Hand the phone to ${c.firstName}`} onPress={onHandOver} style={{ flex: 1.4 }} />
        ) : null}
        <KidButton small kind="ghost" label="⭐ Quest" onPress={onQuest} style={{ flex: 1 }} accessibilityLabel={`Set a quest for ${c.firstName}`} />
      </View>
    </KidCard>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 24 },
  link: { fontFamily: KF.heavy, fontSize: 14 },
  chev: { fontFamily: KF.black, fontSize: 26 },

  tileWrap: { width: 54, height: 54 },
  tile: { width: 54, height: 54, borderRadius: 16, backgroundColor: K.bg, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 54, height: 54, borderRadius: 16 },
  avatarBadge: {
    position: 'absolute', right: -6, bottom: -6, width: 26, height: 26, borderRadius: 13,
    backgroundColor: K.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: K.line,
  },
  who: { fontFamily: KF.bold, fontSize: 12.5, color: K.text3, flexShrink: 1 },
  notNow: { fontFamily: KF.heavy, fontSize: 13.5, color: K.text3, paddingHorizontal: 8, paddingVertical: 8 },

  avatar: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  meta: { fontFamily: KF.heavy, fontSize: 13.5, color: K.text2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  label: { fontFamily: KF.heavy, fontSize: 11.5, color: K.text3, letterSpacing: 0.4 },
  week: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8, height: 70 },
  dayCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  bar: { width: '46%', borderRadius: 6 },
  dayLabel: { fontFamily: KF.heavy, fontSize: 11, color: K.text3 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  interest: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 9 },
  interestText: { fontFamily: KF.heavy, fontSize: 12.5 },
});
