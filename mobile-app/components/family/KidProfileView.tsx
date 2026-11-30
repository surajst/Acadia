import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useThemePicker } from '../../context/ThemeContext';
import { setKidAvatar, type AchievementBadge, type KidProfile } from '../../services/api';
import { coin, oops } from '../../utils/feedback';
import { notify } from '../../utils/notify';
import { Bouncy, CountUp, FadeIn, FillBar, Float } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidCard, KidSection, kidText } from '../kid/KidChrome';
import { K, KF, kidPalette } from '../kid/kidTheme';

/** The first two colour themes are free; each one after unlocks a level later. */
export const paletteUnlockLevel = (index: number) => (index < 2 ? 1 : index);

/**
 * A family child's profile: badges first (it is the Badges tab), then their
 * stats, goal, a five-week streak calendar, XP over the last week, and the
 * avatars and colour themes they unlock by levelling up.
 *
 * Read-only when a parent is looking (`editable` false): the parent sees
 * exactly what the child sees, without being able to change their choices.
 * `showIdentity` adds the avatar-and-level card for screens with no sky header.
 */
export default function KidProfileView({ profile, editable, onChanged, showIdentity = true }: {
  profile: KidProfile; editable: boolean; onChanged?: () => void; showIdentity?: boolean;
}) {
  const { paletteId, palettes, setPaletteId } = useThemePicker();
  const accent = kidPalette(paletteId);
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

  const stat = (emoji: string, value: number, label: string) => (
    <View style={s.stat} accessibilityLabel={`${value} ${label}`}>
      <Emoji3D emoji={emoji} size={30} />
      <CountUp value={value} style={s.statValue} />
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );

  return (
    <View style={{ gap: 22 }}>
      {showIdentity ? (
        <FadeIn>
          <KidCard style={{ alignItems: 'center' }}>
            <Float><Emoji3D emoji={child.avatar} size={84} /></Float>
            <Text style={[kidText.big, { marginTop: 6 }]}>{child.firstName}</Text>
            <Text style={kidText.muted}>Level {level.level} · {level.lifetimeXp} XP earned</Text>
            <FillBar percent={level.progress} color={K.orange} track={K.track} height={12} style={{ alignSelf: 'stretch', marginTop: 12 }} />
            <Text style={[kidText.muted, { marginTop: 6 }]}>{level.toNext} XP to level {level.level + 1}</Text>
          </KidCard>
        </FadeIn>
      ) : null}

      <FadeIn delay={40}>
        <KidSection emoji="🏆" title={`Badges · ${unlocked}/${profile.badges.length}`} />
        <View style={s.badges}>
          {profile.badges.map((b) => <Badge key={b.key} badge={b} />)}
        </View>
      </FadeIn>

      <FadeIn delay={80}>
        <KidSection emoji="📊" title="My stats" />
        <KidCard style={{ gap: 14 }}>
          <View style={s.stats}>
            {stat('🪙', profile.balance, 'to spend')}
            {stat('⭐', stats.questsDone, 'quests done')}
            {stat('🔥', streak.current, 'day streak')}
          </View>
          <View style={s.stats}>
            {stat('👑', streak.best, 'best streak')}
            {stat('🎁', stats.rewardsClaimed, 'rewards')}
            {stat('📅', stats.activeDays, 'active days')}
          </View>
        </KidCard>
      </FadeIn>

      {profile.goal ? (
        <FadeIn delay={100}>
          <KidCard tone={profile.goal.affordable ? 'mint' : 'sky'} style={s.row}>
            <Float><Emoji3D emoji={profile.goal.emoji} size={54} /></Float>
            <View style={{ flex: 1 }}>
              <Text style={kidText.muted}>SAVING FOR</Text>
              <Text style={kidText.title}>{profile.goal.title}</Text>
              <FillBar percent={profile.goal.progress ?? 0} color={profile.goal.affordable ? K.green : accent.accent} track={K.white} height={10} style={{ marginTop: 8 }} />
              <Text style={[kidText.muted, { marginTop: 4 }]}>{profile.goal.affordable ? 'Enough XP to buy it!' : `${profile.goal.needed} XP to go`}</Text>
            </View>
          </KidCard>
        </FadeIn>
      ) : editable ? (
        <Bouncy onPress={() => router.replace('/store' as never)} accessibilityLabel="Set a goal">
          <KidCard tone="sky" style={s.row}>
            <Emoji3D emoji="🐷" size={48} />
            <View style={{ flex: 1 }}>
              <Text style={kidText.title}>Set a goal</Text>
              <Text style={kidText.muted}>Pick something in the store to save for.</Text>
            </View>
          </KidCard>
        </Bouncy>
      ) : null}

      <FadeIn delay={140}>
        <KidSection emoji="🔥" title={`Streak calendar · ${streak.current}`} />
        <KidCard>
          <View style={s.weekHead}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Text key={i} style={s.weekDay}>{d}</Text>)}
          </View>
          <View style={s.cal}>
            {profile.calendar.map((c) => (
              <View key={c.date} style={[s.calCell, {
                backgroundColor: c.active ? K.orange : c.future ? 'transparent' : K.bg,
                borderColor: c.today ? accent.accent : 'transparent',
              }]} accessibilityLabel={`${c.date}${c.active ? ', active' : ''}${c.xp ? `, ${c.xp} XP` : ''}`}>
                <Text style={[s.calText, { color: c.active ? K.white : K.text3 }]}>{c.day}</Text>
                {c.xp > 0 ? <View style={[s.calDot, { backgroundColor: c.active ? K.white : K.green }]} /> : null}
              </View>
            ))}
          </View>
          <Text style={[kidText.muted, { marginTop: 10 }]}>Orange days: opened ACADIA. Dot: earned XP.</Text>
        </KidCard>
      </FadeIn>

      <FadeIn delay={180}>
        <KidSection emoji="⚡" title="XP this week" />
        <KidCard>
          <View style={s.chart}>
            {profile.week.map((d) => (
              <View key={d.date} style={s.barCol} accessibilityLabel={`${d.label}: ${d.xp} XP`}>
                <Text style={s.barValue}>{d.xp || ''}</Text>
                <View style={[s.bar, { height: 6 + (d.xp / maxWeek) * 90, backgroundColor: d.xp ? accent.accent : K.track }]} />
                <Text style={s.barLabel}>{d.label}</Text>
              </View>
            ))}
          </View>
          <Text style={[kidText.muted, { marginTop: 6 }]}>Total: <CountUp value={profile.week.reduce((n, d) => n + d.xp, 0)} style={{ fontFamily: KF.black, color: K.ink }} /> XP</Text>
        </KidCard>
      </FadeIn>

      <FadeIn delay={220}>
        <KidSection emoji="🦊" title="Avatar" />
        <KidCard>
          <View style={s.grid}>
            {profile.avatars.map((a) => {
              const on = child.avatarKey === a.key;
              return (
                <Bouncy key={a.key} onPress={() => pickAvatar(a.key, a.unlocked, a.unlockLevel)} disabled={!editable || busy} sound={false}
                  accessibilityLabel={`${a.label}${a.unlocked ? '' : `, unlocks at level ${a.unlockLevel}`}`}
                  style={[s.cell, { borderColor: on ? accent.accent : K.line, backgroundColor: on ? accent.accentSoft : K.white }]}>
                  <Emoji3D emoji={a.emoji} size={40} style={!a.unlocked ? { opacity: 0.25 } : undefined} />
                  <Text style={[s.cellLabel, !a.unlocked && { color: K.text3 }]}>{a.unlocked ? a.label : `🔒 Lv ${a.unlockLevel}`}</Text>
                </Bouncy>
              );
            })}
          </View>
        </KidCard>
      </FadeIn>

      {editable ? (
        <FadeIn delay={260}>
          <KidSection emoji="🎨" title="My colours" />
          <KidCard>
            <View style={s.grid}>
              {palettes.map((p, i) => {
                const at = paletteUnlockLevel(i);
                const open = level.level >= at;
                const kp = kidPalette(p.id);
                return (
                  <Bouncy key={p.id} disabled={!open} onPress={() => { void setPaletteId(p.id); coin(); }}
                    accessibilityLabel={`${p.label}${open ? '' : `, unlocks at level ${at}`}`}
                    style={[s.themeCell, { borderColor: paletteId === p.id ? K.ink : K.line }]}>
                    <View style={[s.swatch, { opacity: open ? 1 : 0.3 }]}>
                      <View style={{ flex: 1, backgroundColor: kp.sky[0] }} />
                      <View style={{ flex: 1, backgroundColor: kp.sky[1] }} />
                      <View style={{ flex: 1, backgroundColor: kp.sky[2] }} />
                    </View>
                    <Text style={[s.cellLabel, !open && { color: K.text3 }]} numberOfLines={1}>{open ? p.label : `🔒 Lv ${at}`}</Text>
                  </Bouncy>
                );
              })}
            </View>
            <Text style={[kidText.muted, { marginTop: 10 }]}>Your colours follow you to any phone you sign in on.</Text>
          </KidCard>
        </FadeIn>
      ) : null}
    </View>
  );
}

/** A badge: bright when earned, a faded picture with progress when not. */
function Badge({ badge }: { badge: AchievementBadge }) {
  const pct = Math.min(100, (badge.progress / Math.max(1, badge.target)) * 100);
  return (
    <View style={[s.badge, badge.unlocked ? s.badgeOn : null]}
      accessibilityLabel={`${badge.title}${badge.unlocked ? ', earned' : `, ${badge.progress} of ${badge.target}`}. ${badge.how}`}>
      <Emoji3D emoji={badge.emoji} size={46} style={!badge.unlocked ? { opacity: 0.3 } : undefined} />
      <Text style={s.badgeTitle} numberOfLines={2}>{badge.title}</Text>
      {badge.unlocked
        ? <Text style={s.badgeEarned}>Earned!</Text>
        : <FillBar percent={pct} color={K.orange} track={K.track} height={6} style={{ alignSelf: 'stretch', marginTop: 4 }} />}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontFamily: KF.black, fontSize: 20, color: K.ink },
  statLabel: { fontFamily: KF.bold, fontSize: 12, color: K.text3, textAlign: 'center' },

  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: {
    width: '31%', flexGrow: 1, minWidth: 96, borderRadius: 20, padding: 10, alignItems: 'center',
    backgroundColor: K.white, borderWidth: 2, borderColor: K.line,
  },
  badgeOn: { backgroundColor: K.cream, borderColor: K.creamLine },
  badgeTitle: { fontFamily: KF.heavy, fontSize: 12.5, color: K.ink, textAlign: 'center', marginTop: 4, minHeight: 32 },
  badgeEarned: { fontFamily: KF.heavy, fontSize: 11.5, color: K.orangeInk, marginTop: 2 },

  weekHead: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { width: '13.2%', textAlign: 'center', fontFamily: KF.heavy, fontSize: 12, color: K.text3 },
  cal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6, marginTop: 6 },
  calCell: { width: '13.2%', aspectRatio: 1, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  calText: { fontFamily: KF.heavy, fontSize: 13 },
  calDot: { width: 6, height: 6, borderRadius: 3, position: 'absolute', bottom: 4 },

  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 130 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '55%', borderRadius: 8 },
  barValue: { fontFamily: KF.heavy, fontSize: 11, color: K.text3, marginBottom: 2 },
  barLabel: { fontFamily: KF.heavy, fontSize: 11.5, color: K.text3, marginTop: 4 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: 76, borderRadius: 18, borderWidth: 2, paddingVertical: 8, alignItems: 'center' },
  cellLabel: { fontFamily: KF.heavy, fontSize: 11.5, color: K.text2, marginTop: 2 },
  themeCell: { width: 100, borderRadius: 16, borderWidth: 2, padding: 8, alignItems: 'center', backgroundColor: K.white },
  swatch: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden' },
});
