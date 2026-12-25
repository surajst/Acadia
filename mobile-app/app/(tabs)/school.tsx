import { useRouter } from 'expo-router';
import { useContext, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SchoolScene } from '@/components/brand/Art';
import BellButton from '@/components/brand/BellButton';
import type { GlyphName } from '@/components/brand/Glyph';
import { C, TONES, useLook, type Tone } from '@/components/brand/look';
import TileGrid from '@/components/brand/TileGrid';
import { EmptyNote, Heading, Initials, Panel, Pill, PlainHeader, screen, text } from '@/components/brand/ui';
import { useUnread } from '@/components/brand/useUnread';
import { homeworkSummary } from '@/components/school/homeworkView';
import { useSubjects } from '@/components/school/Subjects';
import { latestNews, useStudentNews } from '@/components/student/data';
import { classLabel, isNewNotice, teachersOf } from '@/components/student/view';
import { useAuth } from '@/context/AuthContext';
import { studentDestination } from '../../constants/wheel';
import { DataContext } from './_layout';

/**
 * School: the latest notice, a tile for everything the school runs, and who
 * teaches the class.
 */
export default function SchoolScreen() {
  const router = useRouter();
  const look = useLook();
  const { schoolName } = useAuth();
  const { data, refreshData } = useContext(DataContext);
  const { data: news, refresh: refreshNews, error: newsFailed } = useStudentNews();
  const { data: subjects, refresh: refreshSubjects } = useSubjects(null, false);
  const { unread, refreshUnread } = useUnread();
  const [refreshing, setRefreshing] = useState(false);
  const [now] = useState(() => Date.now());

  const latest = latestNews(news);
  const homework = homeworkSummary(subjects);
  const attendance: number | null = data?.quickStats?.attendancePct ?? null;
  const average: number | null = data?.quickStats?.averageMark ?? null;
  const teachers = teachersOf(subjects);
  const go = (path: string) => () => router.push(path as never);

  const tile = (key: string, glyph: GlyphName, tone: Tone, note?: string | null) => {
    const d = studentDestination(key);
    return { key, label: d.label, glyph, tone, note, onPress: go(d.route) };
  };
  const tiles = [
    tile('timetable', 'calendar', 'violet'),
    tile('attendance', 'check', 'teal', attendance != null ? `${attendance}%` : null),
    { key: 'homework', label: 'Homework', glyph: 'clipboard' as const, tone: 'coral' as const, note: homework.count ? `${homework.count} due` : null, onPress: go('/homework') },
    tile('syllabus', 'book', 'blue'),
    tile('results', 'bars', 'amber', average != null ? `Avg ${Math.round(average)}%` : null),
    tile('videos', 'play', 'coral'),
    tile('news', 'news', 'violet'),
    tile('photos', 'photo', 'teal'),
    { key: 'learn', label: 'Learn', glyph: 'cap' as const, tone: 'pink' as const, onPress: go('/learn') },
  ];

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshData?.(), refreshNews().catch(() => {}), refreshSubjects().catch(() => {}), refreshUnread()]);
    setRefreshing(false);
  };

  return (
    <ScrollView style={screen.page} contentContainerStyle={screen.content} testID="school-screen"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={look.brand} />}>
      <PlainHeader title="School" right={<BellButton unread={unread} />}>
        <View style={s.banner} testID="school-banner">
          <SchoolScene />
          <Text style={s.school} numberOfLines={2}>{schoolName ?? 'Your school'}</Text>
          <Text style={s.klass} numberOfLines={1}>{classLabel(data?.student)}</Text>
        </View>
      </PlainHeader>

      <View style={[screen.body, { paddingTop: 14 }]}>
        {latest ? (
          <Panel onPress={go('/student-news')} style={s.update} testID="school-updates" accessibilityLabel={`School update: ${latest.title ?? 'Notice'}`}>
            <View style={s.updateHead}>
              <Text style={[text.title, { flex: 1 }]} numberOfLines={1}>School update</Text>
              {isNewNotice(latest, now) ? <Pill text="New" tone="coral" solid /> : null}
            </View>
            <Text style={s.updateTitle} numberOfLines={1}>{latest.title || 'Notice'}</Text>
            {latest.content ? <Text style={text.body} numberOfLines={2}>{latest.content}</Text> : null}
          </Panel>
        ) : (
          <EmptyNote testID="school-updates-empty"
            title={newsFailed ? 'Couldn’t load school news' : news === undefined ? 'Loading…' : 'No notices yet'}
            detail={newsFailed ? 'Pull down to try again.' : undefined} />
        )}

        <TileGrid tiles={tiles} idPrefix="school" />

        {teachers.length ? (
          <>
            <Heading title="Your teachers" action="Subjects" onAction={go('/learn')} testID="school-all-subjects" />
            <Panel style={{ gap: 14 }} testID="school-teachers">
              {teachers.slice(0, 4).map((t) => (
                <View key={t.id} style={s.teacher}>
                  <Initials name={t.name} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={text.strong} numberOfLines={1}>{t.name}</Text>
                    <Text style={text.small} numberOfLines={1}>{t.subjects}</Text>
                  </View>
                </View>
              ))}
            </Panel>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  banner: { height: 156, borderRadius: 24, overflow: 'hidden', justifyContent: 'flex-end', padding: 18, marginTop: 12, backgroundColor: '#7FB7FF' },
  school: { fontSize: 20, lineHeight: 25, fontWeight: '800', color: C.white },
  klass: { fontSize: 14, fontWeight: '600', color: C.white, marginTop: 2 },
  update: { backgroundColor: TONES.coral.soft, borderColor: TONES.coral.line, gap: 2 },
  updateHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  updateTitle: { fontSize: 14.5, fontWeight: '600', color: C.ink },
  teacher: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
