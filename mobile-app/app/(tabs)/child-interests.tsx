import { isAxiosError } from 'axios';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { FadeIn, FillBar, Float } from '@/components/fun/Motion';
import Emoji3D from '@/components/kid/Emoji3D';
import { KidButton, KidCard, KidSection, kidText, useKidPalette } from '@/components/kid/KidChrome';
import { K, KF } from '@/components/kid/kidTheme';
import { ParentHero, ParentScreen, Pill } from '@/components/parent/ParentChrome';
import { assignParentQuest, getChildInterests, type ChildInterests, type InterestArea } from '@/services/api';
import { childInterestsKey, useCached } from '@/utils/cache';
import { oops, success } from '@/utils/feedback';
import { notify, notifySuccess } from '@/utils/notify';

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

/** One line that sums the picture up, in plain words. */
function headline(name: string, areas: InterestArea[]): string {
  if (areas.length === 0) return `Not enough yet to tell what ${name} enjoys.`;
  const [a, b] = areas;
  if (a.share >= 45 || !b) return `${name} is clearly drawn to ${a.label.toLowerCase()}.`;
  return `${name} enjoys a mix -- most of all ${a.label.toLowerCase()} and ${b.label.toLowerCase()}.`;
}

/**
 * What a child seems to enjoy -- sports, reading, art, helping and so on --
 * worked out from the quests they finish and, counted double, what they chose
 * themselves: helpful things they did unasked, wishes, and what they bought.
 * With ideas for quests that feed those interests, and areas not tried yet.
 */
export default function ChildInterestsScreen() {
  const router = useRouter();
  const p = useKidPalette();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const fetcher = useCallback(() => getChildInterests(id ?? ''), [id]);
  const { data, refresh, error: failed } = useCached<ChildInterests>(childInterestsKey(id ?? ''), fetcher);
  const [busy, setBusy] = useState<string | null>(null);
  const [setTitles, setSetTitles] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as never));

  if (!data) {
    return <ParentScreen tabs={false} loading error={failed ? 'Could not load interests.' : undefined}>{null}</ParentScreen>;
  }

  const name = data.child.firstName;
  const top = data.areas.slice(0, 2);
  const maxShare = Math.max(1, ...data.areas.map((a) => a.share));

  const setQuest = async (title: string, xp: number) => {
    setBusy(title);
    try {
      await assignParentQuest({ studentId: data.child.id, title, xpReward: xp });
      success();
      notifySuccess('Quest set', `“${title}” for ${name} · ${xp} XP`);
      setSetTitles((t) => [...t, title]);
    } catch (e) {
      oops();
      notify('Quest not set', errorText(e, 'Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  const ideaRow = (title: string, xp: number, emoji: string, area?: string) => {
    const done = setTitles.includes(title);
    return (
      <View key={title} style={s.row} testID={`idea-${title}`}>
        <Emoji3D emoji={emoji} size={30} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[kidText.body, { color: K.ink }]}>{title}</Text>
          <Text style={kidText.muted}>{area ? `${area} · ` : ''}{xp} XP</Text>
        </View>
        <KidButton small kind={done ? 'green' : 'ghost'} label={done ? 'Set ✓' : 'Set'} busy={busy === title}
          disabled={busy !== null || done} accessibilityLabel={`Set quest: ${title}`} onPress={() => setQuest(title, xp)} />
      </View>
    );
  };

  return (
    <ParentScreen tabs={false} refreshing={refreshing}
      onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }}>
      <ParentHero onBack={back} eyebrow="Interests" title={`What ${name} enjoys`} emoji={data.child.avatar}
        subtitle={data.signals
          ? `From ${data.signals} thing${data.signals === 1 ? '' : 's'} ${name} did, chose or wished for.`
          : `Fills in as ${name} does quests, helps out and makes wishes.`} />

      <View style={s.body}>
        <FadeIn>
          <KidCard tone="accent" style={s.row} testID="interests-headline">
            <Emoji3D emoji={top[0]?.emoji ?? '🧭'} size={44} />
            <Text style={[kidText.title, { flex: 1 }]}>{headline(name, data.areas)}</Text>
          </KidCard>
        </FadeIn>

        {top.length > 0 ? (
          <FadeIn delay={60}>
            <KidSection emoji="💜" title="Leans towards" />
            <View style={s.topRow}>
              {top.map((a, i) => (
                <KidCard key={a.key} tone={i === 0 ? 'cream' : 'white'} style={s.topCard} testID={`interest-top-${a.key}`}>
                  <Float amount={i === 0 ? 4 : 2}><Emoji3D emoji={a.emoji} size={56} /></Float>
                  <Text style={[kidText.title, { textAlign: 'center' }]}>{a.label}</Text>
                  <Text style={s.share}>{a.share}%</Text>
                  <Text style={[kidText.muted, { textAlign: 'center' }]}>
                    {[a.chose ? `${a.chose} by choice` : null, a.done ? `${a.done} quest${a.done === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ')}
                  </Text>
                  <View style={{ gap: 4, alignSelf: 'stretch' }}>
                    {a.examples.slice(0, 2).map((e) => (
                      <Text key={e} style={s.example} numberOfLines={1}>“{e}”</Text>
                    ))}
                  </View>
                </KidCard>
              ))}
            </View>
          </FadeIn>
        ) : null}

        {data.areas.length > 0 ? (
          <FadeIn delay={120}>
            <KidSection emoji="📊" title="Everything so far" />
            <KidCard style={{ gap: 14 }}>
              {data.areas.map((a) => (
                <View key={a.key} style={s.row} accessibilityLabel={`${a.label}: ${a.share}%`}>
                  <Emoji3D emoji={a.emoji} size={28} />
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <View style={[s.row, { justifyContent: 'space-between' }]}>
                      <Text style={[kidText.body, { color: K.ink, fontFamily: KF.heavy }]}>{a.label}</Text>
                      <Text style={kidText.muted}>{a.share}%</Text>
                    </View>
                    <FillBar percent={(a.share / maxShare) * 100} color={p.accent} track={K.track} height={8} />
                  </View>
                </View>
              ))}
            </KidCard>
          </FadeIn>
        ) : null}

        {data.ideas.length > 0 ? (
          <FadeIn delay={160}>
            <KidSection emoji="💡" title={`Quests ${name} might love`} />
            <KidCard style={{ gap: 14 }}>
              {data.ideas.map((i) => ideaRow(i.title, i.xp, i.emoji, i.area))}
            </KidCard>
          </FadeIn>
        ) : null}

        {data.untried.length > 0 ? (
          <FadeIn delay={200}>
            <KidSection emoji="🌈" title="Something new to try" />
            <Text style={[kidText.muted, { marginTop: -6, marginBottom: 10 }]}>Areas {name} hasn’t done anything in yet.</Text>
            <KidCard style={{ gap: 14 }}>
              {data.untried.slice(0, 4).map((u) => ideaRow(u.idea.title, u.idea.xp, u.emoji, u.label))}
            </KidCard>
          </FadeIn>
        ) : null}

        <KidCard tone="sky" style={{ gap: 6 }}>
          <View style={[s.row, { gap: 8 }]}>
            <Pill text="How this works" tone="accent" />
          </View>
          <Text style={kidText.muted}>
            Each quest, helpful deed, wish and purchase is sorted into areas by its words -- “Football practice” is sports,
            “Helped Dadi cook” is cooking and helping. What {name} chose alone counts double, because it says more about
            what they like than a quest you set. It’s a guide, not a test: it gets sharper the more {name} uses ACADIA.
          </Text>
        </KidCard>
      </View>
    </ParentScreen>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  topRow: { flexDirection: 'row', gap: 12 },
  topCard: { flex: 1, alignItems: 'center', gap: 4 },
  share: { fontFamily: KF.black, fontSize: 26, color: K.ink },
  example: { fontFamily: KF.bold, fontSize: 12, color: K.text2, backgroundColor: K.bg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden' },
});
