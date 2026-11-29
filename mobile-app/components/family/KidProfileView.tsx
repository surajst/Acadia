import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useThemePicker, type Theme } from '../../context/ThemeContext';
import { setKidAvatar, type KidProfile } from '../../services/api';
import { coin, oops } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { Bouncy, CountUp, FadeIn, FillBar, Float } from '../fun/Motion';
import { BadgeTile, Card, SectionTitle, StatTile } from './Bits';

/** The first two colour themes are free; each one after unlocks a level later. */
export const paletteUnlockLevel = (index: number) => (index < 2 ? 1 : index);

/**
 * A family child's profile: level, stats, badges, a five-week streak calendar,
 * XP over the last week, their goal, and the avatars and colour themes they
 * unlock by levelling up.
 *
 * Read-only when a parent is looking (`editable` false): the parent sees
 * exactly what the child sees, without being able to change their choices.
 */
export default function KidProfileView({ profile, editable, onChanged }: {
  profile: KidProfile; editable: boolean; onChanged?: () => void;
}) {
  const { theme: T, paletteId, palettes, setPaletteId } = useThemePicker();
  const s = useMemo(() => makeStyles(T), [T]);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const { child, level, streak, stats } = profile;
  const unlocked = profile.badges.filter((b) => b.unlocked).length;
  const maxWeek = Math.max(1, ...profile.week.map((d) => d.xp));

  const pickAvatar = async (key: string, open: boolean, at: number) => {
    if (!editable) return;
    if (!open) { oops(); notify('Locked', `Reach level ${at} to unlock this one.`); return; }
    setBusy(true);
    try { await setKidAvatar(key); coin(); onChanged?.(); } catch { oops(); notify('Could not change avatar', 'Please try again.'); } finally { setBusy(false); }
  };

  return (
    <View style={{ gap: 18 }}>
      <FadeIn>
        <Card tone="brand" style={{ alignItems: 'center' }}>
          <Float><Text style={s.avatar}>{child.avatar}</Text></Float>
          <Text style={[s.name, { color: T.text }]}>{child.firstName}</Text>
          <Text style={s.muted}>Level {level.level} · {level.lifetimeXp} XP earned</Text>
          <FillBar percent={level.progress} color={T.quest} track={T.track} height={12} style={{ alignSelf: 'stretch', marginTop: 12 }} />
          <Text style={[s.muted, { marginTop: 6 }]}>{level.toNext} XP to level {level.level + 1}</Text>
        </Card>
      </FadeIn>

      <FadeIn delay={60}>
        <View style={s.stats}>
          <StatTile emoji="🪙" value={profile.balance} label="to spend" />
          <StatTile emoji="⭐" value={stats.questsDone} label="quests done" />
          <StatTile emoji="🔥" value={streak.current} label="day streak" />
        </View>
        <View style={[s.stats, { marginTop: 10 }]}>
          <StatTile emoji="🏅" value={streak.best} label="best streak" />
          <StatTile emoji="🎁" value={stats.rewardsClaimed} label="rewards" />
          <StatTile emoji="📅" value={stats.activeDays} label="active days" />
        </View>
      </FadeIn>

      {profile.goal ? (
        <FadeIn delay={100}>
          <Card tone={profile.goal.affordable ? 'success' : 'plain'}>
            <SectionTitle title="Saving for" />
            <View style={s.row}>
              <Text style={{ fontSize: 40 }}>{profile.goal.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.cardTitle, { color: T.text }]}>{profile.goal.title}</Text>
                <FillBar percent={profile.goal.progress ?? 0} color={T.success} track={T.track} height={10} style={{ marginTop: 8 }} />
                <Text style={[s.muted, { marginTop: 4 }]}>{profile.goal.affordable ? 'Enough XP to buy it!' : `${profile.goal.needed} XP to go`}</Text>
              </View>
            </View>
          </Card>
        </FadeIn>
      ) : editable ? (
        <Bouncy onPress={() => router.push('/store' as never)}>
          <Card><Text style={[s.cardTitle, { color: T.text }]}>🎯 Set a goal</Text><Text style={s.muted}>Pick something in the store to save for.</Text></Card>
        </Bouncy>
      ) : null}

      <FadeIn delay={140}>
        <Card>
          <SectionTitle title={`Streak calendar · 🔥 ${streak.current}`} />
          <View style={s.weekHead}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Text key={i} style={s.weekDay}>{d}</Text>)}
          </View>
          <View style={s.cal}>
            {profile.calendar.map((c) => (
              <View key={c.date} style={[s.calCell, {
                backgroundColor: c.active ? T.quest : c.future ? 'transparent' : T.surface2,
                borderColor: c.today ? T.brand : 'transparent',
              }]} accessibilityLabel={`${c.date}${c.active ? ', active' : ''}${c.xp ? `, ${c.xp} XP` : ''}`}>
                <Text style={[s.calText, { color: c.active ? T.questInk : c.future ? T.text4 : T.text3 }]}>{c.day}</Text>
                {c.xp > 0 ? <View style={[s.calDot, { backgroundColor: T.success }]} /> : null}
              </View>
            ))}
          </View>
          <Text style={[s.muted, { marginTop: 8 }]}>Yellow days: opened ACADIA. Green dot: earned XP.</Text>
        </Card>
      </FadeIn>

      <FadeIn delay={180}>
        <Card>
          <SectionTitle title="XP this week" />
          <View style={s.chart}>
            {profile.week.map((d) => (
              <View key={d.date} style={s.barCol} accessibilityLabel={`${d.label}: ${d.xp} XP`}>
                <Text style={[s.barValue, { color: T.text3 }]}>{d.xp || ''}</Text>
                <View style={[s.bar, { height: 6 + (d.xp / maxWeek) * 90, backgroundColor: d.xp ? T.brand : T.track }]} />
                <Text style={[s.barLabel, { color: T.text3 }]}>{d.label}</Text>
              </View>
            ))}
          </View>
          <Text style={[s.muted, { marginTop: 6 }]}>Total: <CountUp value={profile.week.reduce((n, d) => n + d.xp, 0)} style={{ fontWeight: '800', color: T.text }} /> XP</Text>
        </Card>
      </FadeIn>

      <FadeIn delay={220}>
        <SectionTitle title={`Badges · ${unlocked}/${profile.badges.length}`} />
        <View style={s.badges}>
          {profile.badges.map((b) => <BadgeTile key={b.key} badge={b} />)}
        </View>
      </FadeIn>

      <FadeIn delay={260}>
        <Card>
          <SectionTitle title="Avatar" />
          <View style={s.avatars}>
            {profile.avatars.map((a) => (
              <Bouncy key={a.key} onPress={() => pickAvatar(a.key, a.unlocked, a.unlockLevel)} disabled={!editable || busy} sound={false}
                accessibilityLabel={`${a.label}${a.unlocked ? '' : `, unlocks at level ${a.unlockLevel}`}`}
                style={[s.avatarCell, {
                  borderColor: child.avatarKey === a.key ? T.brand : T.line,
                  backgroundColor: child.avatarKey === a.key ? T.brand50 : T.surface,
                }]}>
                <Text style={[{ fontSize: 30 }, !a.unlocked && { opacity: 0.25 }]}>{a.emoji}</Text>
                <Text style={[s.avatarLbl, { color: a.unlocked ? T.text2 : T.text3 }]}>{a.unlocked ? a.label : `🔒 Lv ${a.unlockLevel}`}</Text>
              </Bouncy>
            ))}
          </View>
        </Card>
      </FadeIn>

      {editable ? (
        <FadeIn delay={300}>
          <Card>
            <SectionTitle title="Colour theme" />
            <View style={s.avatars}>
              {palettes.map((p, i) => {
                const at = paletteUnlockLevel(i);
                const open = level.level >= at;
                return (
                  <Bouncy key={p.id} disabled={!open} onPress={() => { void setPaletteId(p.id); coin(); }}
                    accessibilityLabel={`${p.label}${open ? '' : `, unlocks at level ${at}`}`}
                    style={[s.themeCell, { borderColor: paletteId === p.id ? T.text : T.line }]}>
                    <View style={[s.swatch, { backgroundColor: p.brand, opacity: open ? 1 : 0.3 }]} />
                    <Text style={[s.avatarLbl, { color: open ? T.text2 : T.text3 }]} numberOfLines={1}>{open ? p.label : `🔒 Lv ${at}`}</Text>
                  </Bouncy>
                );
              })}
            </View>
            <Text style={[s.muted, { marginTop: 8 }]}>Your colours follow you to any phone you sign in on.</Text>
          </Card>
        </FadeIn>
      ) : null}
    </View>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  avatar: { fontSize: 72 },
  name: { fontSize: 24, fontWeight: '800', marginTop: 4 },
  muted: { fontSize: 13.5, lineHeight: 19, color: T.text3 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stats: { flexDirection: 'row', gap: 10 },
  weekHead: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { width: '13.2%', textAlign: 'center', fontSize: 12, fontWeight: '700', color: T.text3 },
  cal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6, marginTop: 6 },
  calCell: { width: '13.2%', aspectRatio: 1, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  calText: { fontSize: 13, fontWeight: '700' },
  calDot: { width: 6, height: 6, borderRadius: 3, position: 'absolute', bottom: 4 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 130 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '55%', borderRadius: 6 },
  barValue: { fontSize: 11, fontWeight: '700', marginBottom: 2 },
  barLabel: { fontSize: 11.5, fontWeight: '700', marginTop: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  avatars: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  avatarCell: { width: 74, borderRadius: 16, borderWidth: 2, paddingVertical: 8, alignItems: 'center' },
  avatarLbl: { fontSize: 11.5, fontWeight: '700', marginTop: 2 },
  themeCell: { width: 98, borderRadius: 14, borderWidth: 2, padding: 8, alignItems: 'center' },
  swatch: { width: 40, height: 40, borderRadius: 20 },
});
