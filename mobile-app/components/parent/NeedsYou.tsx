import { isAxiosError } from 'axios';
import { useCallback, useContext, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { DataContext } from '../../app/(tabs)/_layout';
import {
  approveParentQuest, declineWish, getFamilyInbox, markStoreItemGiven, priceWish, reviewDailyDay,
  reviewVolunteerTask, type FamilyInbox, type InboxItem,
} from '../../services/api';
import { FAMILY_INBOX, useCached } from '../../utils/cache';
import { coin, oops, success } from '../../utils/feedback';
import { notify, notifySuccess } from '../../utils/notify';
import { BouncingDots } from '../fun/Loaders';
import { Bouncy, FadeIn } from '../fun/Motion';
import Emoji3D from '../kid/Emoji3D';
import { KidButton, KidCard, kidText, useKidPalette } from '../kid/KidChrome';
import { K, KF, questPicture } from '../kid/kidTheme';
import { Pill, useFamilyChildren } from './ParentChrome';

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

/** What each kind of inbox item is called, and its picture when it has none of its own. */
export const KIND: Record<InboxItem['kind'], { label: string; one: string; plural: string; tone: 'accent' | 'green' | 'orange' | 'neutral'; emoji: string }> = {
  QUEST: { label: 'Quest done', one: 'quest', plural: 'quests', tone: 'accent', emoji: '⭐' },
  DAILY: { label: 'Daily quest', one: 'daily tick', plural: 'daily ticks', tone: 'orange', emoji: '🔥' },
  HELPED: { label: 'Helped out', one: 'helped out', plural: 'helped out', tone: 'green', emoji: '🙋' },
  HAND_OVER: { label: 'Bought', one: 'to hand over', plural: 'to hand over', tone: 'orange', emoji: '🎁' },
  WISH: { label: 'Wish', one: 'wish', plural: 'wishes', tone: 'neutral', emoji: '💭' },
};

/** Quick prices for a wish, so most wishes are answered with one tap. */
const WISH_PRICES = [50, 100, 200];
/** The one-tap reward for a volunteer task; "Review" opens the full choice. */
const QUICK_HELP_XP = 25;

/** The family inbox, shared by the home tile and the Needs-you screen. */
export function useInbox() {
  return useCached<FamilyInbox>(FAMILY_INBOX, getFamilyInbox);
}

/** "3 quests · 1 wish" -- what is in the inbox, in words. */
export function inboxSummary(inbox: FamilyInbox | undefined): string {
  if (!inbox || inbox.total === 0) return '';
  return (Object.keys(KIND) as InboxItem['kind'][])
    .filter((k) => inbox.counts?.[k])
    .map((k) => `${inbox.counts[k]} ${inbox.counts[k] === 1 ? KIND[k].one : KIND[k].plural}`)
    .join(' · ');
}

/**
 * Everything waiting for the parent across all their children, each with its
 * one-tap action: approve a quest or a daily tick, reward help, hand over a
 * purchase, price a wish.
 */
export function NeedsYouList() {
  const router = useRouter();
  const p = useKidPalette();
  const { refreshData } = useContext(DataContext);
  const { refresh: refreshKids } = useFamilyChildren();
  const { data: inbox, refresh: refreshInbox } = useInbox();
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(async () => {
    await Promise.all([refreshKids().catch(() => {}), refreshInbox().catch(() => {})]);
  }, [refreshKids, refreshInbox]);

  /** Runs one action, then refreshes the inbox, the child cards and the quest list. */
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

  if (!inbox) return <BouncingDots color={p.accent} style={{ alignSelf: 'center', marginTop: 12 }} />;
  if (inbox.items.length === 0) {
    return (
      <KidCard tone="mint" style={s.row}>
        <Emoji3D emoji="✨" size={40} />
        <View style={{ flex: 1 }}>
          <Text style={kidText.title}>All caught up</Text>
          <Text style={kidText.muted}>Nothing to approve or hand over. Set a quest to keep the streaks going.</Text>
        </View>
      </KidCard>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      {inbox.items.map((it) => (
        <InboxCard key={`${it.kind}-${it.id}`} item={it} busy={busy} act={act}
          onReview={() => router.push(`/volunteer?child=${it.childId}` as never)} />
      ))}
    </View>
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
