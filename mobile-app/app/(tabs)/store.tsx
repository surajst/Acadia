import { isAxiosError } from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { Card, SectionTitle, STORE_EMOJIS } from '@/components/family/Bits';
import { celebrate } from '@/components/fun/Celebration';
import { Bouncy, FadeIn } from '@/components/fun/Motion';
import { KidStoreCard } from '@/components/family/KidHome';
import Emoji3D from '@/components/kid/Emoji3D';
import { CoinChip, CoinPrice, KidButton, KidCard, KidScreen, KidSection, PageHero, kidText, useKidPalette } from '@/components/kid/KidChrome';
import { K, KF } from '@/components/kid/kidTheme';
import { useAuth } from '@/context/AuthContext';
import { useTheme, type Theme } from '@/context/ThemeContext';
import {
  addFamilyStoreItem, addKidWish, archiveStoreItem, buyStoreItem, declineWish, getFamilyChildren, getFamilyStore,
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

function EmojiPicker({ value, onChange }: { value: string; onChange: (e: string) => void }) {
  const T = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {STORE_EMOJIS.map((e) => (
        <Bouncy key={e} onPress={() => onChange(e)} accessibilityLabel={`Picture ${e}`}
          style={{
            width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
            borderWidth: 2, borderColor: value === e ? T.brand : T.line, backgroundColor: value === e ? T.brand50 : T.surface,
          }}>
          <Text style={{ fontSize: 22 }}>{e}</Text>
        </Bouncy>
      ))}
    </ScrollView>
  );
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
  const T = useTheme();
  const s = useMemo(() => makeStyles(T), [T]);
  const params = useLocalSearchParams<{ child?: string }>();
  const [children, setChildren] = useState<{ id: string; firstName: string }[] | null>(null);
  const [childId, setChildId] = useState<string | null>(params.child ?? null);
  const [page, setPage] = useState<StorePage | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🍦');
  const [cost, setCost] = useState('200');
  const [repeatable, setRepeatable] = useState(false);
  const [forAll, setForAll] = useState(false);

  useEffect(() => {
    getFamilyChildren().then((list: any[]) => {
      setChildren(list);
      setChildId((id) => id ?? list[0]?.id ?? null);
    }).catch(() => setChildren([]));
  }, []);

  const load = useCallback(() => {
    if (!childId) return Promise.resolve();
    return getFamilyStore(childId).then(setPage).catch(() => setPage(null));
  }, [childId]);
  useEffect(() => { void load(); }, [load]);

  const act = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    try { await fn(); after?.(); await load(); } catch (e) { oops(); notify('Something went wrong', errorText(e, 'Please try again.')); } finally { setBusy(null); }
  };

  if (children === null) return <View style={[s.page, s.center]}><ActivityIndicator color={T.brand} /></View>;
  if (children.length === 0) {
    return <View style={[s.page, s.content]}><Card><Text style={s.muted}>Add a child first, then stock their store.</Text></Card></View>;
  }
  const child = children.find((c) => c.id === childId);

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {children.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {children.map((c) => (
            <Bouncy key={c.id} onPress={() => setChildId(c.id)}
              style={[s.chip, { borderColor: c.id === childId ? T.brand : T.line, backgroundColor: c.id === childId ? T.brand50 : T.surface }]}>
              <Text style={[s.chipText, { color: c.id === childId ? T.brand : T.text2 }]}>{c.firstName}</Text>
            </Bouncy>
          ))}
        </ScrollView>
      ) : null}

      {page && page.wishes.length > 0 ? (
        <FadeIn>
          <SectionTitle title={`${child?.firstName ?? 'Their'} wishes`} />
          <View style={{ gap: 10 }}>
            {page.wishes.map((w) => (
              <Card key={w.id} tone="brand" testID={`wish-${w.title}`}>
                <View style={s.row}>
                  <Text style={{ fontSize: 34 }}>{w.emoji}</Text>
                  <Text style={[s.title, { color: T.text, flex: 1 }]}>{w.title}</Text>
                </View>
                <View style={[s.row, { marginTop: 10 }]}>
                  <TextInput style={[s.input, { width: 96 }]} value={prices[w.id] ?? ''} keyboardType="number-pad"
                    onChangeText={(t) => setPrices((p) => ({ ...p, [w.id]: t.replace(/\D/g, '').slice(0, 5) }))}
                    placeholder="XP" placeholderTextColor={T.text3} accessibilityLabel={`Price for ${w.title}`} />
                  <Bouncy disabled={busy !== null} sound={false} style={[s.btn, { flex: 1, backgroundColor: T.success }]}
                    onPress={() => {
                      const xp = parseInt(prices[w.id] ?? '', 10);
                      if (!(xp >= 1)) { oops(); notify('Set a price', 'How many XP should it cost?'); return; }
                      void act(w.id, () => priceWish(w.id, xp, false), success);
                    }}>
                    <Text style={[s.btnText, { color: '#fff' }]}>Add to store</Text>
                  </Bouncy>
                  <Bouncy disabled={busy !== null} onPress={() => act(`d${w.id}`, () => declineWish(w.id))} style={[s.btn, s.ghost, { borderColor: T.line }]}>
                    <Text style={[s.btnText, { color: T.text2 }]}>Not now</Text>
                  </Bouncy>
                </View>
              </Card>
            ))}
          </View>
        </FadeIn>
      ) : null}

      {page && page.claimed.length > 0 ? (
        <>
          <SectionTitle title="To hand over" />
          <View style={{ gap: 10 }}>
            {page.claimed.map((r) => (
              <Card key={r.id} tone="success" style={s.row}>
                <Text style={{ fontSize: 30 }}>{r.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[s.title, { color: T.text }]}>{r.title}</Text>
                  <Text style={s.muted}>Bought for {r.xpCost} XP</Text>
                </View>
                <Bouncy disabled={busy !== null} sound={false} onPress={() => act(r.id, () => markStoreItemGiven(r.id), success)} style={[s.btn, { backgroundColor: T.success }]}>
                  <Text style={[s.btnText, { color: '#fff' }]}>Given ✓</Text>
                </Bouncy>
              </Card>
            ))}
          </View>
        </>
      ) : null}

      <SectionTitle title="Add to the store" />
      <Card>
        <EmojiPicker value={emoji} onChange={setEmoji} />
        <TextInput style={[s.input, { marginTop: 10 }]} value={title} onChangeText={setTitle} maxLength={60}
          placeholder="e.g. Ice cream trip" placeholderTextColor={T.text3} />
        <View style={[s.row, { marginTop: 10 }]}>
          <TextInput style={[s.input, { width: 110 }]} value={cost} keyboardType="number-pad" accessibilityLabel="Price in XP"
            onChangeText={(t) => setCost(t.replace(/\D/g, '').slice(0, 5))} />
          <Text style={s.muted}>XP</Text>
        </View>
        <View style={[s.toggleRow, { borderColor: T.line }]}>
          <Text style={[s.toggleText, { color: T.text2 }]}>Can be bought again</Text>
          <Switch value={repeatable} onValueChange={setRepeatable} trackColor={{ true: T.brand, false: T.line }} accessibilityLabel="Can be bought again" />
        </View>
        {children.length > 1 ? (
          <View style={[s.toggleRow, { borderColor: T.line }]}>
            <Text style={[s.toggleText, { color: T.text2 }]}>For all my children</Text>
            <Switch value={forAll} onValueChange={setForAll} trackColor={{ true: T.brand, false: T.line }} accessibilityLabel="For all my children" />
          </View>
        ) : null}
        <Bouncy disabled={busy !== null} sound={false} style={[s.btn, { backgroundColor: T.brand, marginTop: 12 }]}
          onPress={() => {
            const xp = parseInt(cost, 10);
            if (!title.trim()) { oops(); notify('Name it', 'What is the reward?'); return; }
            if (!(xp >= 1)) { oops(); notify('Set a price', 'How many XP should it cost?'); return; }
            void act('add', () => addFamilyStoreItem({ studentId: forAll ? null : childId, title: title.trim(), emoji, xpCost: xp, repeatable }),
              () => { success(); setTitle(''); });
          }}>
          {busy === 'add' ? <ActivityIndicator color={T.onBrand} /> : <Text style={[s.btnText, { color: T.onBrand }]}>Add to store</Text>}
        </Bouncy>
      </Card>

      <SectionTitle title={`${child?.firstName ?? 'Their'} store`} />
      {!page ? <ActivityIndicator color={T.brand} /> : page.items.length === 0 ? (
        <Card><Text style={s.muted}>Empty. Add a few rewards -- small ones (50-100 XP) and one big goal.</Text></Card>
      ) : (
        <Card>
          {page.items.map((r, i) => (
            <View key={r.id} style={[s.row, s.itemRow, i > 0 && { borderTopWidth: 1, borderTopColor: T.line }]}>
              <Text style={{ fontSize: 26 }}>{r.emoji}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.itemTitle, { color: T.text }]}>{r.title}</Text>
                <Text style={s.muted}>🪙 {r.xpCost}{r.repeatable ? ' · repeatable' : ''}{page.goalId === r.id ? ' · 🎯 their goal' : ''}</Text>
              </View>
              <Bouncy onPress={async () => {
                if (await ask(`Remove ${r.title}?`, 'It leaves the store. Anything already bought stays.', { confirmLabel: 'Remove', destructive: true })) {
                  void act(`a${r.id}`, () => archiveStoreItem(r.id));
                }
              }} style={[s.btn, s.ghost, { borderColor: T.line, paddingVertical: 6 }]}>
                <Text style={[s.btnText, { color: T.dangerInk, fontSize: 13 }]}>Remove</Text>
              </Bouncy>
            </View>
          ))}
        </Card>
      )}

      {page && page.given.length > 0 ? (
        <>
          <SectionTitle title="Given" />
          <Card>
            {page.given.map((r) => <Text key={r.id} style={[s.line, { color: T.text3 }]}>{r.emoji} {r.title} · {r.xpCost} XP</Text>)}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  page: { flex: 1, backgroundColor: T.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 14, paddingBottom: 48 },
  balance: { alignItems: 'center', gap: 2 },
  balanceValue: { fontSize: 32, fontWeight: '800' },
  muted: { fontSize: 13.5, lineHeight: 19, color: T.text3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 17, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  line: { fontSize: 14.5, lineHeight: 22 },
  input: {
    backgroundColor: T.surface2, borderWidth: 1, borderColor: T.line, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, color: T.text,
  },
  btn: { borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  ghost: { borderWidth: 1 },
  btnText: { fontSize: 14.5, fontWeight: '800' },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontSize: 13.5, fontWeight: '700' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTopWidth: 1 },
  toggleText: { fontSize: 14, fontWeight: '600' },
  itemRow: { paddingVertical: 10 },
  itemTitle: { fontSize: 15, fontWeight: '700' },
});
