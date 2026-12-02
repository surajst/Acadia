import { isAxiosError } from 'axios';
import { useCallback, useContext, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { DataContext } from '../../app/(tabs)/_layout';
import { useAuth } from '../../context/AuthContext';
import {
  approveParentQuest, declineWish, getFamilyInbox, markStoreItemGiven, openChildProfile, priceWish, reviewDailyDay,
  reviewVolunteerTask, type ChildCard, type FamilyInbox, type InboxItem,
} from '../../services/api';
import { FAMILY_INBOX, useCached } from '../../utils/cache';
import { coin, oops, success, whoosh } from '../../utils/feedback';
import { notify, notifySuccess } from '../../utils/notify';
import { Bouncy, FadeIn, FillBar } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidButton, KidCard, KidSection, SkyButton, kidText, useKidPalette } from '../kid/KidChrome';
import { K, KF, questPicture } from '../kid/kidTheme';
import { HeroStat, ParentHero, ParentScreen, Pill, useFamilyChildren } from '../parent/ParentChrome';

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning,' : h < 17 ? 'Good afternoon,' : 'Good evening,';
};

/** What each kind of inbox item is called, and its picture when it has none of its own. */
const KIND: Record<InboxItem['kind'], { label: string; tone: 'accent' | 'green' | 'orange' | 'neutral'; emoji: string }> = {
  QUEST: { label: 'Quest done', tone: 'accent', emoji: '⭐' },
  DAILY: { label: 'Daily quest', tone: 'orange', emoji: '🔥' },
  HELPED: { label: 'Helped out', tone: 'green', emoji: '🙋' },
  HAND_OVER: { label: 'Bought', tone: 'orange', emoji: '🎁' },
  WISH: { label: 'Wish', tone: 'neutral', emoji: '💭' },
};

/** Quick prices for a wish, so most wishes are answered with one tap. */
const WISH_PRICES = [50, 100, 200];
/** The one-tap reward for a volunteer task; "Review" opens the full choice. */
const QUICK_HELP_XP = 25;
const INBOX_PREVIEW = 5;

/**
 * A family parent's home: everything waiting for them across all their
 * children in one "Needs you" list (approve, reward, hand over, price -- each
 * one tap), and a card per child with their level, this week day by day,
 * what they are saving for, and what they seem to enjoy.
 */
export default function ParentHome() {
  const router = useRouter();
  const p = useKidPalette();
  const { firstName, startSession } = useAuth();
  const { refreshData, selectChild } = useContext(DataContext);
  const { children: kids, refresh: refreshKids } = useFamilyChildren();
  const { data: inbox, refresh: refreshInbox } = useCached<FamilyInbox>(FAMILY_INBOX, getFamilyInbox);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const reload = useCallback(async () => {
    await Promise.all([refreshKids().catch(() => {}), refreshInbox().catch(() => {})]);
  }, [refreshKids, refreshInbox]);

  /** Runs one inbox action, then refreshes the inbox, the cards and the quest list. */
  const act = async (key: string, action: () => Promise<unknown>, done: string, sound: () => void = success) => {
    setBusy(key);
    try {
      await action();
      sound();
      notifySuccess(done);
      await reload();
      void refreshData?.();
    } catch (e) {
      oops();
      notify('That didn’t work', errorText(e, 'Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  const handOver = async (c: ChildCard) => {
    setBusy(`hand-${c.id}`);
    try {
      whoosh();
      await startSession(await openChildProfile(c.id));
      router.replace('/' as never);
    } catch {
      notify('Could not switch', 'Please try again.');
      setBusy(null);
    }
  };

  if (kids === null) return <ParentScreen loading>{null}</ParentScreen>;

  const items = inbox?.items ?? [];
  const shown = showAll ? items : items.slice(0, INBOX_PREVIEW);
  const activeToday = kids.filter((c) => c.activeToday).length;
  const weekXp = kids.reduce((n, c) => n + (c.weekXp ?? 0), 0);

  return (
    <ParentScreen onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} refreshing={refreshing}>
      <ParentHero eyebrow={greeting()} title={`${firstName || 'Hello'} 👋`}
        right={<SkyButton icon={{ ios: 'gearshape.fill', android: 'settings', web: 'settings' }} label="Settings" onPress={() => router.push('/settings' as never)} />}>
        {kids.length > 0 ? (
          <View style={[s.row, { marginTop: 18, gap: 10 }]}>
            <HeroStat value={inbox ? inbox.total : '…'} label="need you" testID="stat-need-you" />
            <HeroStat value={`${activeToday}/${kids.length}`} label="active today" />
            <HeroStat value={weekXp} label="XP this week" />
          </View>
        ) : null}
      </ParentHero>

      <View style={s.body}>
        {kids.length === 0 ? (
          <FadeIn>
            <Bouncy onPress={() => router.replace('/family' as never)} accessibilityLabel="Add your first child">
              <KidCard tone="accent" style={s.row}>
                <Emoji3D emoji="🙌" size={56} />
                <View style={{ flex: 1 }}>
                  <Text style={kidText.title}>Add your first child</Text>
                  <Text style={kidText.muted}>Give them a username and PIN. Then set quests, fill the store, and watch them level up.</Text>
                </View>
              </KidCard>
            </Bouncy>
          </FadeIn>
        ) : null}

        {/* ── Needs you ─────────────────────────────────────────────────── */}
        {kids.length > 0 ? (
          <FadeIn delay={40}>
            <KidSection emoji="🔔" title={items.length ? `Needs you · ${items.length}` : 'Needs you'} />
            {inbox && items.length === 0 ? (
              <KidCard tone="mint" style={s.row}>
                <Emoji3D emoji="✨" size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={kidText.title}>All caught up</Text>
                  <Text style={kidText.muted}>Nothing to approve or hand over. Set a quest to keep the streaks going.</Text>
                </View>
              </KidCard>
            ) : null}
            <View style={{ gap: 10 }}>
              {shown.map((it) => (
                <InboxCard key={`${it.kind}-${it.id}`} item={it} busy={busy} act={act}
                  onReview={() => router.push(`/volunteer?child=${it.childId}` as never)} />
              ))}
            </View>
            {items.length > INBOX_PREVIEW ? (
              <Bouncy onPress={() => setShowAll((v) => !v)} sound={false} style={{ alignSelf: 'center', marginTop: 10 }}
                accessibilityLabel={showAll ? 'Show fewer' : `Show all ${items.length}`}>
                <Text style={[s.link, { color: p.accentInk }]}>{showAll ? 'Show fewer' : `Show all ${items.length} ›`}</Text>
              </Bouncy>
            ) : null}
          </FadeIn>
        ) : null}

        {/* ── Children ──────────────────────────────────────────────────── */}
        {kids.length > 0 ? (
          <FadeIn delay={100}>
            <KidSection emoji="🙌" title="Your children" action="Manage" onAction={() => router.replace('/family' as never)} />
            <View style={{ gap: 14 }}>
              {kids.map((c) => (
                <ChildCardView key={c.id} c={c} busy={busy}
                  onOpen={() => router.push(`/child-progress?id=${c.id}` as never)}
                  onInterests={() => router.push(`/child-interests?id=${c.id}` as never)}
                  onQuest={() => { selectChild(c.id); router.replace(`/home-tasks?child=${c.id}` as never); }}
                  onHandOver={() => handOver(c)} />
              ))}
            </View>
          </FadeIn>
        ) : null}

        {kids.length > 0 ? (
          <FadeIn delay={160}>
            <Bouncy onPress={() => router.replace('/home-tasks' as never)} accessibilityLabel="Set a quick quest">
              <KidCard tone="cream" style={s.row}>
                <Emoji3D emoji="⚡" size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={kidText.title}>Set a quick quest</Text>
                  <Text style={kidText.muted}>“Make your bed · 20 XP”, “Read 20 minutes · 30 XP” -- one tap, for one child or everyone.</Text>
                </View>
                <Text style={[s.chev, { color: K.orangeInk }]}>›</Text>
              </KidCard>
            </Bouncy>
          </FadeIn>
        ) : null}
      </View>
    </ParentScreen>
  );
}

/** One thing waiting for the parent, with its one-tap action. */
function InboxCard({ item, busy, act, onReview }: {
  item: InboxItem; busy: string | null;
  act: (key: string, action: () => Promise<unknown>, done: string, sound?: () => void) => Promise<void>;
  onReview: () => void;
}) {
  const k = KIND[item.kind];
  const key = `${item.kind}-${item.id}`;
  const disabled = busy !== null;
  const dayWhen = item.date ? new Date(`${item.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const sub = item.kind === 'QUEST' ? `${item.childName} says it’s done · +${item.xp} XP`
    : item.kind === 'DAILY' ? `Day ${item.dayNumber}${item.targetDays ? ` of ${item.targetDays}` : ''} · ${dayWhen} · +${item.xp} XP`
    : item.kind === 'HELPED' ? (item.note ? `“${item.note}”` : `${item.childName} did this on their own`)
    : item.kind === 'HAND_OVER' ? `${item.childName} bought it for ${item.xp} XP -- hand it over`
    : `${item.childName} wishes for this. Set a price:`;
  return (
    <FadeIn>
      <KidCard testID={`inbox-${item.kind}-${item.title}`} style={{ gap: 10, paddingVertical: 12 }}>
        <View style={s.row}>
          <View style={s.tileWrap}>
            {item.photoThumb
              ? <Image source={{ uri: item.photoThumb }} style={s.photo} accessibilityLabel={item.title} />
              : <View style={s.tile}><Emoji3D emoji={item.kind === 'QUEST' || (item.kind === 'DAILY' && !item.emoji) ? questPicture(item.title) : (item.emoji ?? k.emoji)} size={34} /></View>}
            <View style={s.avatarBadge}><Emoji3D emoji={item.childAvatar} size={18} /></View>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <View style={[s.row, { gap: 6 }]}>
              <Pill text={k.label} tone={k.tone} />
              <Text style={s.who} numberOfLines={1}>{item.childName}</Text>
            </View>
            <Text style={kidText.title} numberOfLines={2}>{item.title}</Text>
            <Text style={kidText.muted} numberOfLines={2}>{sub}</Text>
          </View>
          {item.kind === 'QUEST' ? (
            <KidButton small kind="green" label="Approve" busy={busy === key} disabled={disabled}
              accessibilityLabel={`Approve ${item.title} for ${item.childName}`}
              onPress={() => act(key, () => approveParentQuest(item.id), `+${item.xp} XP for ${item.childName}`, coin)} />
          ) : item.kind === 'HAND_OVER' ? (
            <KidButton small kind="green" label="Given ✓" busy={busy === key} disabled={disabled}
              accessibilityLabel={`Mark ${item.title} as given`}
              onPress={() => act(key, () => markStoreItemGiven(item.id), `${item.title} handed over`)} />
          ) : null}
        </View>
        {item.kind === 'DAILY' ? (
          <View style={[s.row, { gap: 8 }]}>
            <KidButton small kind="green" label="Approve" busy={busy === key} disabled={disabled} style={{ flex: 1 }}
              accessibilityLabel={`Approve ${item.title} for ${item.childName} on ${dayWhen}`}
              onPress={() => act(key, () => reviewDailyDay(item.id, true), `+${item.xp} XP for ${item.childName}`, coin)} />
            <KidButton small kind="ghost" label="Not done" busy={busy === `${key}-no`} disabled={disabled} style={{ flex: 1 }}
              accessibilityLabel={`Not done: ${item.title} for ${item.childName} on ${dayWhen}`}
              onPress={() => act(`${key}-no`, () => reviewDailyDay(item.id, false), 'Marked not done', () => {})} />
          </View>
        ) : null}
        {item.kind === 'HELPED' ? (
          <View style={[s.row, { gap: 8 }]}>
            <KidButton small kind="green" label={`+${QUICK_HELP_XP} XP`} busy={busy === key} disabled={disabled} style={{ flex: 1 }}
              accessibilityLabel={`Reward ${item.title} with ${QUICK_HELP_XP} XP`}
              onPress={() => act(key, () => reviewVolunteerTask(item.id, { rewarded: true, xp: QUICK_HELP_XP }), `+${QUICK_HELP_XP} XP for ${item.childName}`, coin)} />
            <KidButton small kind="ghost" label="Review" disabled={disabled} style={{ flex: 1 }} onPress={onReview}
              accessibilityLabel={`Review ${item.title}`} />
          </View>
        ) : null}
        {item.kind === 'WISH' ? (
          <View style={[s.row, { gap: 8, flexWrap: 'wrap' }]}>
            {WISH_PRICES.map((xp) => (
              <KidButton key={xp} small kind="ghost" label={`${xp} XP`} disabled={disabled} busy={busy === `${key}-${xp}`}
                accessibilityLabel={`Add ${item.title} to the store for ${xp} XP`}
                onPress={() => act(`${key}-${xp}`, () => priceWish(item.id, xp, false), `${item.title} is in the store for ${xp} XP`)} />
            ))}
            <Bouncy onPress={() => act(`${key}-no`, () => declineWish(item.id), 'Wish declined', () => {})} disabled={disabled}
              accessibilityLabel={`Not now: ${item.title}`} sound={false}>
              <Text style={s.notNow}>Not now</Text>
            </Bouncy>
          </View>
        ) : null}
      </KidCard>
    </FadeIn>
  );
}

/** A child at a glance: level, this week, their goal and their interests, with the next things to do. */
function ChildCardView({ c, busy, onOpen, onInterests, onQuest, onHandOver }: {
  c: ChildCard; busy: string | null; onOpen: () => void; onInterests: () => void; onQuest: () => void; onHandOver: () => void;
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
        <KidButton small label={`📱 Hand to ${c.firstName}`} busy={busy === `hand-${c.id}`} disabled={busy !== null}
          accessibilityLabel={`Hand the phone to ${c.firstName}`} onPress={onHandOver} style={{ flex: 1.4 }} />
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
