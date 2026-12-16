import {
  View, Text, StyleSheet, ScrollView, RefreshControl,
  TouchableOpacity, ActivityIndicator, Platform,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { getStudentSyllabus, getSubjects, getTenupLaunch, getTenupTopics, type TenupTopic } from '../../services/api';
import { useTheme, type Theme } from '../../context/ThemeContext';
// Only for FALLBACK_ACCENTS below -- success/warn are not brand-family tokens.
import baseT from '../../constants/theme';

interface Topic {
  id: string;
  topicName: string;
  subjectType: string;
  standard: number;
  xpReward: number;
  topicOrder: number;
  completed: boolean;
}

// Fallback accent palette, applied in catalog order when a subject has no colorHex set.
const FALLBACK_ACCENTS = [baseT.success, baseT.warn, '#3b82f6', '#a855f7', '#ec4899', '#14b8a6'];

export default function SyllabusScreen() {
  const T = useTheme();
  const styles = useMemo(() => makeStyles(T), [T]);
  const [refreshing, setRefreshing]       = useState(false);
  const [activeSubject, setActiveSubject] = useState('All');
  const [topics, setTopics]               = useState<Topic[]>([]);
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState<string | null>(null);
  const [subjectOrder, setSubjectOrder]     = useState<string[]>([]);
  const [subjectDisplay, setSubjectDisplay] = useState<Record<string, string>>({});
  const [subjectAccent, setSubjectAccent]   = useState<Record<string, string>>({});
  // TenUp practice: which topics have it, and the one being opened.
  const [tenup, setTenup]                   = useState<Record<string, TenupTopic>>({});
  const [opening, setOpening]               = useState<string | null>(null);
  const [tenupError, setTenupError]         = useState<string | null>(null);

  const fetchSyllabus = useCallback(async () => {
    try {
      setError(null);
      const [data, practice] = await Promise.all([
        getStudentSyllabus(),
        // TenUp practice is extra: if it can't be loaded, the syllabus still shows.
        getTenupTopics().catch(() => [] as TenupTopic[]),
      ]);
      setTopics(Array.isArray(data) ? data : []);
      setTenup(Object.fromEntries(practice.map((p) => [p.topicId, p])));
    } catch (err) {
      console.error('Syllabus fetch error:', err);
      setError('Could not load syllabus. Pull down to retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSyllabus(); }, [fetchSyllabus]);

  useEffect(() => {
    getSubjects()
      .then((subjects) => {
        const list = Array.isArray(subjects) ? subjects : [];
        setSubjectOrder(list.map((s) => s.code));
        setSubjectDisplay(Object.fromEntries(list.map((s) => [s.code, s.displayName])));
        setSubjectAccent(Object.fromEntries(
          list.map((s, i) => [s.code, s.colorHex || FALLBACK_ACCENTS[i % FALLBACK_ACCENTS.length]])
        ));
      })
      .catch(() => {});
  }, []);

  // Chips are built from subjects that actually have topics, in catalog order.
  const availableCodes = Array.from(new Set(topics.map((t) => t.subjectType)))
    .sort((a, b) => subjectOrder.indexOf(a) - subjectOrder.indexOf(b));
  const CHIP_LABELS = ['All', ...availableCodes.map((code) => subjectDisplay[code] ?? code)];
  const CHIP_TO_CODE: Record<string, string> = Object.fromEntries(
    availableCodes.map((code) => [subjectDisplay[code] ?? code, code])
  );

  // Opens TenUp on this topic's chapter. On phones it slides up in the in-app browser and the
  // syllabus refreshes when the student closes it; on the web it opens in a new tab.
  const openPractice = async (topicId: string) => {
    setTenupError(null);
    setOpening(topicId);
    // The web blocks a tab opened after a wait, so open it first and send it on once the address is ready.
    const tab = Platform.OS === 'web' && typeof window !== 'undefined' ? window.open('', '_blank') : null;
    try {
      const { url } = await getTenupLaunch(topicId);
      if (tab) {
        tab.location.href = url;
      } else {
        await WebBrowser.openBrowserAsync(url);
        await fetchSyllabus();
      }
    } catch {
      tab?.close();
      setTenupError('Practice could not open. Please try again.');
    } finally {
      setOpening(null);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchSyllabus();
    setRefreshing(false);
  };

  // Filter by active chip
  const filtered = activeSubject === 'All'
    ? topics
    : topics.filter(t => t.subjectType === CHIP_TO_CODE[activeSubject]);

  // Group by subjectType, sort groups by preferred display order
  const grouped: Record<string, Topic[]> = {};
  filtered.forEach(t => {
    if (!grouped[t.subjectType]) grouped[t.subjectType] = [];
    grouped[t.subjectType].push(t);
  });
  const subjectKeys = Object.keys(grouped).sort(
    (a, b) => subjectOrder.indexOf(a) - subjectOrder.indexOf(b),
  );

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={T.brand} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.brand} />}
    >
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Curriculum Overview</Text>

        {/* Subject filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipContainer}>
          {CHIP_LABELS.map(label => (
            <TouchableOpacity
              key={label}
              style={[styles.chip, activeSubject === label && styles.chipActive]}
              onPress={() => setActiveSubject(label)}
            >
              <Text style={[styles.chipText, activeSubject === label && styles.chipTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={{ height: 16 }} />

        {tenupError && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>{tenupError}</Text>
          </View>
        )}

        {error ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>{error}</Text>
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No topics available for this subject.</Text>
          </View>
        ) : (
          subjectKeys.map(subjectKey => {
            const subjectTopics = grouped[subjectKey];
            const completedCount = subjectTopics.filter(t => t.completed).length;
            const accent = subjectAccent[subjectKey] ?? T.brand;

            return (
              <View key={subjectKey} style={styles.subjectGroup}>

                {/* Group header — only shown in "All" view */}
                {activeSubject === 'All' && (
                  <View style={[styles.subjectHeader, { borderLeftColor: accent }]}>
                    <Text style={styles.subjectName}>
                      {subjectDisplay[subjectKey] ?? subjectKey}
                    </Text>
                    <Text style={[styles.subjectProgress, { color: accent }]}>
                      {completedCount}/{subjectTopics.length} completed
                    </Text>
                  </View>
                )}

                {subjectTopics.map(topic => (
                  <View key={topic.id} style={styles.card}>
                    <View style={styles.topicRow}>
                      <View style={[styles.indicator, topic.completed && styles.indicatorDone]}>
                        <Text style={[styles.indicatorText, topic.completed && styles.indicatorTextDone]}>
                          {topic.completed ? '✓' : String(topic.topicOrder)}
                        </Text>
                      </View>
                      <View style={styles.topicTextContainer}>
                        <Text style={styles.itemTitle}>{topic.topicName}</Text>
                        <Text style={styles.itemSubtitle}>
                          {subjectDisplay[topic.subjectType] ?? topic.subjectType} • {topic.xpReward} XP
                        </Text>
                      </View>
                      {topic.completed && (
                        <View style={styles.doneBadge}>
                          <Text style={styles.doneBadgeText}>Done</Text>
                        </View>
                      )}
                    </View>
                    {tenup[topic.id] && (
                      <View style={styles.practiceRow}>
                        <Text style={styles.practiceScore}>
                          {tenup[topic.id].lastScore != null
                            ? `Last practice check: ${tenup[topic.id].lastScore}/${tenup[topic.id].lastMax}`
                            : 'Chapter practice and check'}
                        </Text>
                        <TouchableOpacity
                          testID={`tenup-practise-${topic.id}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Practise ${topic.topicName}`}
                          style={[styles.practiceButton, opening === topic.id && styles.practiceButtonBusy]}
                          disabled={opening !== null}
                          onPress={() => openPractice(topic.id)}
                        >
                          {opening === topic.id
                            ? <ActivityIndicator size="small" color={T.surface} />
                            : <Text style={styles.practiceButtonText}>Practise</Text>}
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            );
          })
        )}
      </View>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const makeStyles = (T: Theme) => StyleSheet.create({
  container:          { flex: 1, backgroundColor: T.bg, padding: 16 },
  center:             { justifyContent: 'center', alignItems: 'center' },
  section:            { marginBottom: 24 },
  sectionTitle:       { color: T.text, fontSize: 20, fontWeight: 'bold', marginBottom: 12 },
  chipContainer:      { flexDirection: 'row', gap: 8, paddingBottom: 8 },
  chip:               { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
                        backgroundColor: T.surface, borderWidth: 1, borderColor: T.line },
  chipActive:         { backgroundColor: T.brand, borderColor: T.brand },
  chipText:           { color: T.text3, fontWeight: '600' },
  chipTextActive:     { color: T.surface },
  subjectGroup:       { marginBottom: 20 },
  subjectHeader:      { flexDirection: 'row', justifyContent: 'space-between',
                        alignItems: 'center', paddingLeft: 10,
                        borderLeftWidth: 3, marginBottom: 10 },
  // Was the border token used as a text colour -- #E7EAF2 on white, about
  // 1.1:1, so the subject each group belonged to was invisible.
  subjectName:        { color: T.text, fontSize: 15, fontWeight: '700' },
  subjectProgress:    { fontSize: 13, fontWeight: '600' },
  card:               { backgroundColor: T.surface, padding: 14, borderRadius: 12,
                        marginBottom: 8, borderWidth: 1, borderColor: T.line },
  topicRow:           { flexDirection: 'row', alignItems: 'center', gap: 12 },
  indicator:          { width: 28, height: 28, borderRadius: 14, borderWidth: 2,
                        borderColor: T.text4, justifyContent: 'center',
                        alignItems: 'center', backgroundColor: T.bg },
  indicatorDone:      { borderColor: T.success, backgroundColor: 'rgba(34,197,94,0.15)' },
  indicatorText:      { color: T.text3, fontSize: 11, fontWeight: 'bold' },
  indicatorTextDone:  { color: T.successInk, fontSize: 14 },
  topicTextContainer: { flex: 1 },
  itemTitle:          { color: T.text, fontSize: 15, fontWeight: '600', marginBottom: 3 },
  itemSubtitle:       { color: T.text3, fontSize: 13 },
  doneBadge:          { backgroundColor: 'rgba(34,197,94,0.15)', borderRadius: 8,
                        paddingHorizontal: 8, paddingVertical: 3,
                        borderWidth: 1, borderColor: 'rgba(34,197,94,0.3)' },
  doneBadgeText:      { color: T.successInk, fontSize: 11, fontWeight: '700' },
  emptyCard:          { backgroundColor: T.surface, padding: 16, borderRadius: 12,
                        borderWidth: 1, borderColor: T.line,
                        justifyContent: 'center', alignItems: 'center', height: 90 },
  emptyText:          { color: T.text3, fontSize: 14, textAlign: 'center' },
  practiceRow:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                        gap: 12, marginTop: 10, paddingTop: 10,
                        borderTopWidth: 1, borderTopColor: T.line },
  practiceScore:      { color: T.text3, fontSize: 13, flex: 1 },
  practiceButton:     { backgroundColor: T.brand, borderRadius: 18, minHeight: 36, minWidth: 96,
                        paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center' },
  practiceButtonBusy: { opacity: 0.7 },
  practiceButtonText: { color: T.surface, fontSize: 14, fontWeight: '700' },
});
