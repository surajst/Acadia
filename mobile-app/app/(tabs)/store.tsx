import { isAxiosError } from 'axios';
import { useCallback, useEffect, useState } from 'react';
import {
  ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { STORE_EMOJIS } from '@/components/family/Bits';
import { celebrate } from '@/components/fun/Celebration';
import { Bouncy, FadeIn } from '@/components/fun/Motion';
import { KidStoreCard } from '@/components/family/KidHome';
import Emoji3D from '@/components/kid/Emoji3D';
import { CoinChip, CoinPrice, KidButton, KidCard, KidScreen, KidSection, PageHero, kidText, useKidPalette } from '@/components/kid/KidChrome';
import { K, KF } from '@/components/kid/kidTheme';
import { BouncingDots } from '@/components/fun/Loaders';
import { ChildPicker, ParentHero, ParentScreen, Pill, useFamilyChildren } from '@/components/parent/ParentChrome';
import { useAuth } from '@/context/AuthContext';
import {
  addFamilyStoreItem, addKidWish, archiveStoreItem, buyStoreItem, declineWish, getFamilyStore,
  getKidStore, markStoreItemGiven, priceWish, setKidGoal, type StoreItem, type StorePage,
} from '@/services/api';
import { KID_STORE, useCached } from '@/utils/cache';
import { coin, oops, success } from '@/utils/feedback';
import { ask, notify } from '@/utils/notify';

const errorText = (e: unknown, fallback: string) =>
  isAxiosError(e) && e.response?.data?.error ? String(e.response.data.error) : fallback;

/**
 * The family store. A child sees what they can buy with their XP, picks a goal
 * to save for, and makes wishes; a parent prices those wishes, stocks the
 * store, and marks bought rewards as handed over.
 */
export default function StoreScreen() {
  const { userRole } = useAuth();
  return userRole === 'STUDENT' ? <KidStore /> : <ParentStore />;
}

// ─── The child's store ──────────────────────────────────────────────────────

function KidStore() {
  const kp = useKidPalette();
  const { width } = useWindowDimensions();
  const tileWidth = Math.floor((Math.min(width, 560) - 16 * 2 - 12) / 2);
  const { data: page, refresh } = useCached<StorePage>(KID_STORE, getKidStore);
  const [selected, setSelected] = useState<StoreItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [wishTitle, setWishTitle] = useState('');
  const [wishEmoji, setWishEmoji] = useState('🎁');

  const load = useCallback(() => refresh().catch(() => {}), [refresh]);

  const buy = async (item: StoreItem) => {
    setBusy(true);
    try {
      await buyStoreItem(item.id);
      celebrate({ kind: 'purchase', emoji: item.emoji, title: `You got ${item.title}!`, subtitle: 'Your parent will give it to you soon.' });
      setSelected(null);
      await load();
    } catch (e) {
      oops();
      notify('Not yet', errorText(e, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const toggleGoal = async (item: StoreItem) => {
    const isGoal = page?.goalId === item.id;
    try {
      await setKidGoal(isGoal ? null : item.id);
      if (!isGoal) coin();
      await load();
    } catch (e) {
      notify('Could not set goal', errorText(e, 'Please try again.'));
    }
  };

  const wish = async () => {
    if (!wishTitle.trim()) { oops(); notify('What would you like?', 'Type what you wish for.'); return; }
    setBusy(true);
    try {
      await addKidWish({ title: wishTitle.trim(), emoji: wishEmoji });
      success();
      notify('Wish sent! 💭', 'Your parent will set its price.', 'success');
      setWishTitle('');
      await load();
    } catch (e) {
      oops();
      notify('Wish not sent', errorText(e, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (!page) return <KidScreen loading>{null}</KidScreen>;
  const goal = page.items.find((i) => i.id === page.goalId) ?? null;

  return (
    <KidScreen onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} refreshing={refreshing}>
      <PageHero title="Store" emoji="🛍️" subtitle={goal ? `Saving for ${goal.title}` : 'Spend your coins on rewards from your parent.'}
        right={<CoinChip value={page.balance} />} />

      <View style={k.body}>
        {selected ? (
          <FadeIn>
            <KidCard tone={selected.affordable ? 'mint' : 'accent'} testID="store-selected">
              <View style={k.row}>
                <Emoji3D emoji={selected.emoji} size={64} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={kidText.big}>{selected.title}</Text>
                  <View style={[k.row, { gap: 6 }]}>
                    <CoinPrice value={selected.xpCost} />
                    {selected.repeatable ? <Text style={kidText.muted}>· you can buy this again</Text> : null}
                  </View>
                </View>
              </View>
              <View style={[k.row, { marginTop: 14 }]}>
                <KidButton kind="green" style={{ flex: 1 }} busy={busy} disabled={!selected.affordable}
                  onPress={() => buy(selected)}
                  label={selected.affordable ? `Buy for ${selected.xpCost} XP` : `${selected.needed} XP to go`} />
                <KidButton kind="ghost" onPress={() => toggleGoal(selected)}
                  label={page.goalId === selected.id ? '🎯 Saving' : '🎯 Save for it'} />
              </View>
            </KidCard>
          </FadeIn>
        ) : null}

        <View>
          <KidSection emoji="🏪" title="In the store" />
          {page.items.length === 0 ? (
            <KidCard style={k.row}>
              <Emoji3D emoji="💭" size={44} />
              <Text style={[kidText.body, { flex: 1 }]}>Nothing here yet. Make a wish below and your parent will add it!</Text>
            </KidCard>
          ) : (
            <View style={k.grid}>
              {page.items.map((item, i) => (
                <FadeIn key={item.id} delay={i * 50}>
                  <KidStoreCard item={item} width={tileWidth} isGoal={page.goalId === item.id} onPress={() => setSelected(item)} />
                </FadeIn>
              ))}
            </View>
          )}
        </View>

        {page.claimed.length > 0 ? (
          <View>
            <KidSection emoji="🎁" title="On the way" />
            <KidCard tone="mint" style={{ gap: 10 }}>
              {page.claimed.map((r) => (
                <View key={r.id} style={k.row}>
                  <Emoji3D emoji={r.emoji} size={30} />
                  <Text style={[kidText.body, { flex: 1 }]}>{r.title} -- your parent will give it to you</Text>
                </View>
              ))}
            </KidCard>
          </View>
        ) : null}

        <View>
          <KidSection emoji="💭" title="Make a wish" />
          <KidCard style={{ gap: 12 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {STORE_EMOJIS.map((e) => (
                <Bouncy key={e} onPress={() => setWishEmoji(e)} accessibilityLabel={`Picture ${e}`}
                  style={[k.pick, wishEmoji === e ? { borderColor: kp.accent, backgroundColor: kp.accentSoft } : null]}>
                  <Emoji3D emoji={e} size={32} />
                </Bouncy>
              ))}
            </ScrollView>
            <TextInput style={k.input} value={wishTitle} onChangeText={setWishTitle} maxLength={60}
              placeholder="What would you like? e.g. A new football" placeholderTextColor={K.text3} />
            <KidButton onPress={wish} busy={busy} label="💭 Send wish" />
            <Text style={kidText.muted}>Your parent decides how many XP it costs.</Text>
          </KidCard>
        </View>

        {page.wishes.length > 0 || page.declined.length > 0 ? (
          <View>
            <KidSection emoji="✨" title="Your wishes" />
            <KidCard style={{ gap: 10 }}>
              {page.wishes.map((w) => (
                <View key={w.id} style={k.row}>
                  <Emoji3D emoji={w.emoji} size={30} />
                  <Text style={[kidText.body, { flex: 1 }]}>{w.title} -- waiting for a price</Text>
                </View>
              ))}
              {page.declined.map((w) => (
                <View key={w.id} style={[k.row, { opacity: 0.6 }]}>
                  <Emoji3D emoji={w.emoji} size={30} />
                  <Text style={[kidText.muted, { flex: 1 }]}>{w.title} -- not this time</Text>
                </View>
              ))}
            </KidCard>
          </View>
        ) : null}
      </View>
    </KidScreen>
  );
}

const k = StyleSheet.create({
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  pick: {
    width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: K.line, backgroundColor: K.white,
  },
  input: {
    fontFamily: KF.bold, fontSize: 15, color: K.ink, backgroundColor: K.bg, borderRadius: 16,
    borderWidth: 1.5, borderColor: K.line, paddingHorizontal: 14, paddingVertical: 12,
  },
});

// ─── The parent's store ─────────────────────────────────────────────────────

function ParentStore() {
  const kp = useKidPalette();
  const params = useLocalSearchParams<{ child?: string }>();
  const { children: kids, refresh: refreshKids } = useFamilyChildren();
  const [picked, setPicked] = useState<string | null>(params.child ?? null);
  const childId = picked ?? kids?.find((c) => c.wishes + c.toHandOver > 0)?.id ?? kids?.[0]?.id ?? null;
  const [page, setPage] = useState<StorePage | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🍦');
  const [cost, setCost] = useState('200');
  const [repeatable, setRepeatable] = useState(false);
  const [forAll, setForAll] = useState(false);

  const load = useCallback(() => {
    if (!childId) return Promise.resolve();
    return getFamilyStore(childId).then(setPage).catch(() => setPage(null));
  }, [childId]);
  useEffect(() => { void load(); }, [load]);

  const act = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    try { await fn(); after?.(); await load(); void refreshKids().catch(() => {}); } catch (e) { oops(); notify('Something went wrong', errorText(e, 'Please try again.')); } finally { setBusy(null); }
  };

  if (kids === null) return <ParentScreen loading>{null}</ParentScreen>;
  const child = kids.find((c) => c.id === childId);

  return (
    <ParentScreen>
      <ParentHero title="Store" emoji="🛍️"
        subtitle={child ? `Rewards ${child.firstName} can buy with XP. Price their wishes and hand over what they buy.` : 'Rewards your children buy with XP.'} />
      <View style={k.body}>
        {kids.length === 0 ? (
          <KidCard style={k.row}><Emoji3D emoji="🙌" size={40} /><Text style={[kidText.muted, { flex: 1 }]}>Add a child first, then stock their store.</Text></KidCard>
        ) : (
          <ChildPicker kids={kids} value={childId} onChange={(id) => { setPage(null); setPicked(id); }}
            counts={(id) => { const c = kids.find((k) => k.id === id); return c ? c.wishes + c.toHandOver : 0; }} />
        )}

        {page && page.wishes.length > 0 ? (
          <FadeIn>
            <KidSection emoji="💭" title={`${child?.firstName ?? 'Their'} wishes`} />
            <View style={{ gap: 10 }}>
              {page.wishes.map((w) => (
                <KidCard key={w.id} tone="accent" testID={`wish-${w.title}`} style={{ gap: 12 }}>
                  <View style={k.row}>
                    <Emoji3D emoji={w.emoji} size={44} />
                    <Text style={[kidText.title, { flex: 1 }]}>{w.title}</Text>
                  </View>
                  <View style={k.row}>
                    <TextInput style={[k.input, { width: 92 }]} value={prices[w.id] ?? ''} keyboardType="number-pad"
                      onChangeText={(t) => setPrices((p) => ({ ...p, [w.id]: t.replace(/\D/g, '').slice(0, 5) }))}
                      placeholder="XP" placeholderTextColor={K.text3} accessibilityLabel={`Price for ${w.title}`} />
                    <KidButton small kind="green" label="Add to store" busy={busy === w.id} disabled={busy !== null} style={{ flex: 1 }}
                      onPress={() => {
                        const xp = parseInt(prices[w.id] ?? '', 10);
                        if (!(xp >= 1)) { oops(); notify('Set a price', 'How many XP should it cost?'); return; }
                        void act(w.id, () => priceWish(w.id, xp, false), success);
                      }} />
                    <KidButton small kind="ghost" label="Not now" disabled={busy !== null} onPress={() => act(`d${w.id}`, () => declineWish(w.id))} />
                  </View>
                </KidCard>
              ))}
            </View>
          </FadeIn>
        ) : null}

        {page && page.claimed.length > 0 ? (
          <FadeIn>
            <KidSection emoji="🎁" title="To hand over" />
            <View style={{ gap: 10 }}>
              {page.claimed.map((r) => (
                <KidCard key={r.id} tone="mint" style={k.row}>
                  <Emoji3D emoji={r.emoji} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={kidText.title}>{r.title}</Text>
                    <Text style={kidText.muted}>Bought for {r.xpCost} XP</Text>
                  </View>
                  <KidButton small kind="green" label="Given ✓" busy={busy === r.id} disabled={busy !== null}
                    onPress={() => act(r.id, () => markStoreItemGiven(r.id), success)} />
                </KidCard>
              ))}
            </View>
          </FadeIn>
        ) : null}

        {kids.length > 0 ? (
          <View>
            <KidSection emoji="➕" title="Add to the store" />
            <KidCard style={{ gap: 12 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {STORE_EMOJIS.map((e) => (
                  <Bouncy key={e} onPress={() => setEmoji(e)} accessibilityLabel={`Picture ${e}`} sound={false}
                    style={[k.pick, emoji === e ? { borderColor: kp.accent, backgroundColor: kp.accentSoft } : null]}>
                    <Emoji3D emoji={e} size={30} />
                  </Bouncy>
                ))}
              </ScrollView>
              <TextInput style={k.input} value={title} onChangeText={setTitle} maxLength={60}
                placeholder="e.g. Ice cream trip" placeholderTextColor={K.text3} />
              <View style={k.row}>
                <TextInput style={[k.input, { width: 110 }]} value={cost} keyboardType="number-pad" accessibilityLabel="Price in XP"
                  onChangeText={(t) => setCost(t.replace(/\D/g, '').slice(0, 5))} />
                <Text style={kidText.muted}>XP · small treats 50–100, a big goal 500+</Text>
              </View>
              <View style={pk.toggle}>
                <Text style={[kidText.body, { flex: 1 }]}>Can be bought again</Text>
                <Switch value={repeatable} onValueChange={setRepeatable} trackColor={{ true: kp.accent, false: K.line }} accessibilityLabel="Can be bought again" />
              </View>
              {kids.length > 1 ? (
                <View style={pk.toggle}>
                  <Text style={[kidText.body, { flex: 1 }]}>For all my children</Text>
                  <Switch value={forAll} onValueChange={setForAll} trackColor={{ true: kp.accent, false: K.line }} accessibilityLabel="For all my children" />
                </View>
              ) : null}
              <KidButton label="Add to store" busy={busy === 'add'} disabled={busy !== null}
                onPress={() => {
                  const xp = parseInt(cost, 10);
                  if (!title.trim()) { oops(); notify('Name it', 'What is the reward?'); return; }
                  if (!(xp >= 1)) { oops(); notify('Set a price', 'How many XP should it cost?'); return; }
                  void act('add', () => addFamilyStoreItem({ studentId: forAll ? null : childId, title: title.trim(), emoji, xpCost: xp, repeatable }),
                    () => { success(); setTitle(''); });
                }} />
            </KidCard>
          </View>
        ) : null}

        {child ? (
          <View>
            <KidSection emoji="🏪" title={`${child.firstName}’s store`} />
            {!page ? <BouncingDots color={kp.accent} style={{ alignSelf: 'center' }} /> : page.items.length === 0 ? (
              <KidCard style={k.row}><Emoji3D emoji="🛍️" size={36} /><Text style={[kidText.muted, { flex: 1 }]}>Empty. Add a few rewards -- small ones (50–100 XP) and one big goal.</Text></KidCard>
            ) : (
              <KidCard style={{ gap: 12 }}>
                {page.items.map((r) => (
                  <View key={r.id} style={k.row}>
                    <Emoji3D emoji={r.emoji} size={34} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[kidText.body, { color: K.ink }]} numberOfLines={1}>{r.title}</Text>
                      <View style={[k.row, { gap: 6 }]}>
                        <CoinPrice value={r.xpCost} />
                        {r.repeatable ? <Pill text="Repeatable" /> : null}
                        {page.goalId === r.id ? <Pill text="🎯 Their goal" tone="orange" /> : null}
                      </View>
                    </View>
                    <Bouncy onPress={async () => {
                      if (await ask(`Remove ${r.title}?`, 'It leaves the store. Anything already bought stays.', { confirmLabel: 'Remove', destructive: true })) {
                        void act(`a${r.id}`, () => archiveStoreItem(r.id));
                      }
                    }} accessibilityLabel={`Remove ${r.title}`} sound={false}>
                      <Text style={pk.remove}>Remove</Text>
                    </Bouncy>
                  </View>
                ))}
              </KidCard>
            )}
          </View>
        ) : null}

        {page && page.given.length > 0 ? (
          <View>
            <KidSection emoji="✅" title="Given" />
            <KidCard style={{ gap: 8 }}>
              {page.given.map((r) => (
                <View key={r.id} style={k.row}>
                  <Emoji3D emoji={r.emoji} size={24} />
                  <Text style={[kidText.muted, { flex: 1 }]}>{r.title} · {r.xpCost} XP</Text>
                </View>
              ))}
            </KidCard>
          </View>
        ) : null}
      </View>
    </ParentScreen>
  );
}

const pk = StyleSheet.create({
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: K.line, paddingTop: 10 },
  remove: { fontFamily: KF.heavy, fontSize: 13, color: '#B42318', paddingHorizontal: 6, paddingVertical: 6 },
});
