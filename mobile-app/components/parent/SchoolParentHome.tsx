import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useProfilePhoto } from '@/context/ProfilePhotoContext';
import { getConversations, getParentAttendance, getParentDailyReport, getParentPickupToday, type DailyReportView, type PickupToday } from '../../services/api';
import { wheelOptionsFor } from '../../constants/wheel';
import { useCached } from '../../utils/cache';
import BellButton from '../brand/BellButton';
import { C, TONES, useLook } from '../brand/look';
import TileGrid from '../brand/TileGrid';
import { EmptyNote, Heading, Initials, Panel, Pill, PlainHeader, ToneRow, screen, text } from '../brand/ui';
import { useUnread } from '../brand/useUnread';
import { homeworkRows, homeworkSummary } from '../school/homeworkView';
import { useSubjects } from '../school/Subjects';
import { classLabel } from '../student/view';
import Avatar from '../ui/Avatar';
import UnreadStrip from '../ui/UnreadStrip';
import CheerCard from './CheerCard';
import ChildSwitcher, { type SwitcherChild } from './ChildSwitcher';
import { useInbox } from './NeedsYou';
import { PARENT_TABS } from '../../constants/parentTabs';
import {
  TILE_LOOK, attendancePercent, attendanceToday, averageScore, feesDue, latestConversation, timeAgo, type Conversation,
} from './view';

/**
 * A school parent's Home, about one child at a time: whether they are in
 * school, how they are doing, their homework, a way to cheer effort at home,
 * and the latest from a teacher. The chips at the top switch child.
 */
export default function SchoolParentHome({ data, parentFirstName, refreshing, onRefresh, selectedChildId, selectChild }: {
  data: any; parentFirstName?: string | null; refreshing: boolean; onRefresh: () => void;
  selectedChildId: string | null; selectChild: (id: string) => void;
}) {
  const router = useRouter();
  const look = useLook();
  const { photoUri } = useProfilePhoto();
  const [now] = useState(() => Date.now());

  const children: SwitcherChild[] = Array.isArray(data.children) ? data.children : [];
  // What the page shows is the child the server answered for; a chip that was
  // just pressed lights at once, and the page follows when the answer arrives.
  const child = data.student ?? {};
  const childId: string | null = child.id ?? null;
  const name: string = child.firstName || 'Your child';

  const { data: subjects, refresh: refreshSubjects, error: subjectsFailed } = useSubjects(childId, true);
  const fetchAttendance = useCallback(
    () => (childId ? getParentAttendance(childId) as Promise<{ status: string }[]> : Promise.resolve([])), [childId]);
  const { data: register, refresh: refreshRegister } = useCached<{ status: string }[]>(`parent/attendance/${childId ?? 'none'}`, fetchAttendance);
  const { data: conversations, refresh: refreshConversations } = useCached<Conversation[]>('messages/conversations', getConversations as unknown as () => Promise<Conversation[]>);
  const { data: inbox, refresh: refreshInbox } = useInbox();
  const { unread, refreshUnread } = useUnread();
  // A nursery child's day, once the teacher has sent it.
  const fetchDaily = useCallback(
    () => (childId ? getParentDailyReport(childId) : Promise.resolve(null as unknown as DailyReportView)), [childId]);
  const { data: daily, refresh: refreshDaily } = useCached<DailyReportView>(`parent/daily/${childId ?? 'none'}`, fetchDaily);
  // Where a nursery child is right now: in school, or gone home and with whom.
  const fetchPickup = useCallback(
    () => (childId ? getParentPickupToday(childId) : Promise.resolve(null as unknown as PickupToday)), [childId]);
  const { data: pickup, refresh: refreshPickup } = useCached<PickupToday>(`parent/pickup/${childId ?? 'none'}`, fetchPickup);

  const level: number = data.metrics?.scholarLevel ?? 1;
  const score = averageScore(data.subjectPerformance);
  const present = attendancePercent(register);
  const today = attendanceToday(data.attendanceStatus, name);
  const fees = feesDue(data.fees);
  const homework = homeworkSummary(subjects, subjectsFailed);
  const due = homeworkRows(subjects, 'due').slice(0, 3);
  const message = latestConversation(conversations, childId ?? undefined);
  const awards: any[] = Array.isArray(data.awards) ? data.awards.slice(0, 3) : [];
  const waiting = (inbox?.items ?? []).filter((i) => i.childId === childId).length;
  const go = (path: string) => () => router.push(path as never);

  // Every place a parent can go that has no tab of its own.
  const tabRoutes = new Set(PARENT_TABS.map((t) => t.route));
  const nursery = !!daily?.available;
  const todayIso = new Date(now).toLocaleDateString('en-CA');
  const dayIsHere = nursery && daily?.report?.date === todayIso;
  const tiles = wheelOptionsFor('PARENT').filter((o) => !tabRoutes.has(o.route))
    .filter((o) => (o.key !== 'daily' && o.key !== 'journey') || nursery)
    .map((o) => ({ key: o.key, label: o.label, ...(TILE_LOOK[o.key] ?? { glyph: 'star', tone: 'violet' } as const), onPress: go(o.route) }));

  const reload = () => {
    onRefresh();
    [refreshSubjects, refreshRegister, refreshConversations, refreshInbox, refreshDaily, refreshPickup].forEach((r) => r().catch(() => {}));
    void refreshUnread();
  };

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="parent-home"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={look.brand} />}>
      <PlainHeader eyebrow="Parent" title={`Hi, ${parentFirstName || 'there'}`}
        left={(
          <Pressable onPress={go('/profile')} accessibilityRole="button" accessibilityLabel="Your profile" testID="top-profile">
            <Avatar uri={photoUri} initial={parentFirstName ?? ''} size={46} />
          </Pressable>
        )}
        right={<BellButton unread={unread} />}>
        {children.length ? <ChildSwitcher kids={children} selectedId={selectedChildId ?? childId} onSelect={selectChild} /> : null}
      </PlainHeader>

      <View style={[screen.body, { paddingTop: 14 }]}>
        {!childId ? (
          <EmptyNote title="No children linked yet" detail="The school office can link your child to this account." testID="parent-no-children" />
        ) : (
          <>
            {today ? (
              <ToneRow tone={today.tone} glyph={today.glyph} title={today.title} detail={['Today', classLabel(child)].filter(Boolean).join(' · ')}
                onPress={go('/attendance')} testID="parent-attendance-today" />
            ) : null}

            {pickup?.available && pickup.status === 'IN_SCHOOL' ? (
              <ToneRow tone="teal" glyph="school" title={`${name} is in school`} detail={`Arrived at ${pickup.arrivedAt}`}
                testID="parent-pickup-in" />
            ) : null}
            {pickup?.available && pickup.status === 'COLLECTED' ? (
              <ToneRow tone={pickup.offList ? 'coral' : 'blue'} glyph="home" title={`${name} has gone home`}
                detail={`With ${pickup.collectedBy} at ${pickup.collectedAt}${pickup.offList ? ' · not on your pick-up list' : ''}`}
                detailLines={2} testID="parent-pickup-home" />
            ) : null}

            {dayIsHere ? (
              <ToneRow tone="coral" glyph="clipboard" title={`${name}’s day is here`}
                detail={[daily?.report?.mood, daily?.report?.nap ? 'Nap noted' : null].filter(Boolean).join(' · ') || 'From the teacher'}
                onPress={go(`/daily-report?studentId=${childId}`)} testID="parent-daily-today" />
            ) : null}

            {fees ? (
              <ToneRow tone={fees.overdue ? 'coral' : 'amber'} glyph="card" title={fees.title} detail={fees.detail} onPress={go('/fees')} testID="parent-fees-due" />
            ) : null}

            <Panel testID="parent-progress">
              <View style={s.head}>
                <Text style={[text.title, s.grow]} numberOfLines={1}>{name}’s progress</Text>
                <Pressable onPress={go('/performance')} hitSlop={12} accessibilityRole="link" accessibilityLabel={`${name}’s report`} testID="parent-report">
                  <Text style={[s.link, { color: look.ink }]}>Report</Text>
                </Pressable>
              </View>
              <View style={s.stats}>
                <Stat value={score != null ? `${score}%` : '–'} label="Avg. score" color={look.ink} />
                <View style={s.rule} />
                <Stat value={present != null ? `${present}%` : '–'} label="Present" color={TONES.teal.ink} />
                <View style={s.rule} />
                <Stat value={`Lv ${level}`} label="Scholar" color={TONES.amber.ink} />
              </View>
            </Panel>

            <Panel onPress={go(`/homework?id=${childId}`)} testID="tile-child-homework" accessibilityLabel={`${name}’s homework, ${homework.title}`}>
              <View style={s.head}>
                <Text style={[text.title, s.grow]} numberOfLines={1}>Homework</Text>
                {homework.count ? <Pill text={homework.kind === 'overdue' ? homework.title.replace(' homework', '') : `${homework.count} due`} tone="coral" /> : null}
              </View>
              {due.length ? due.map((r) => (
                <View key={r.id} style={s.work}>
                  <View style={[s.dot, { backgroundColor: r.color }]} />
                  <Text style={s.workTitle} numberOfLines={1}>{r.subject} · {r.title}</Text>
                  <Text style={[text.small, r.urgent && { color: TONES.coral.ink, fontWeight: '600' }]} numberOfLines={1}>{r.when.replace(/^Due (.)/, (_, c) => c.toUpperCase())}</Text>
                </View>
              )) : <Text style={[text.body, { marginTop: 4 }]}>{homework.kind === 'clear' ? `${name} is all caught up` : homework.detail}</Text>}
            </Panel>

            <CheerCard childId={childId} childName={name} points={data.metrics?.parentXp ?? null} waiting={waiting}
              onSent={() => { refreshInbox().catch(() => {}); }} />

            {message ? (
              <Panel onPress={go(`/messages?studentId=${childId}&teacherId=${message.teacherId}`)} style={s.message} testID="parent-latest-message"
                accessibilityLabel={`${message.unread ? 'New message' : 'Latest message'} with ${message.teacherName ?? 'the teacher'}: ${message.lastMessagePreview}`}>
                <Initials name={message.teacherName ?? 'Teacher'} />
                <View style={s.grow}>
                  <View style={s.head}>
                    <Text style={[text.strong, s.grow]} numberOfLines={1}>{message.teacherName ?? 'Teacher'}</Text>
                    <Text style={text.small}>{timeAgo(message.lastMessageAt, now)}</Text>
                  </View>
                  <Text style={[text.body, message.unread && { fontWeight: '700', color: C.ink }]} numberOfLines={1}>{message.lastMessagePreview}</Text>
                </View>
              </Panel>
            ) : null}
          </>
        )}

        <Heading title="More from school" glyph="school" />
        <TileGrid tiles={tiles} idPrefix="parent-tile" />

        {/* What happened while they were away. Renders nothing when there is nothing. */}
        <UnreadStrip />

        {awards.length ? (
          <>
            <Heading title="Recognised by their teacher" action="See all" onAction={go('/recognition')} />
            {awards.map((a, i) => (
              <Panel key={a.id ?? `award-${i}`} style={s.message}>
                <Text style={{ fontSize: 24 }}>{a.emoji || '🏅'}</Text>
                <View style={s.grow}>
                  <Text style={text.strong}>{a.label} <Text style={{ color: TONES.teal.ink }}>+{a.points}</Text></Text>
                  {a.reason ? <Text style={text.small}>{a.reason}</Text> : null}
                </View>
              </Panel>
            ))}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[s.statValue, { color }]} numberOfLines={1}>{value}</Text>
      <Text style={text.small} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { fontSize: 14, fontWeight: '700' },
  stats: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  stat: { flex: 1, minWidth: 0 },
  statValue: { fontSize: 24, fontWeight: '800' },
  rule: { width: 1, height: 44, backgroundColor: C.rule },
  work: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  workTitle: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '600', color: C.text2 },
  message: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
