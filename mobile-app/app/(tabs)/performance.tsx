import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useContext, useState, useEffect, useMemo } from 'react';
import * as Sharing from 'expo-sharing';
import { DataContext } from './_layout';
import { getSubjectPerformance, getSubjects, downloadReportCard } from '../../services/api';
import { useTheme, type Theme } from '../../context/ThemeContext';
// Only for scoreColor below -- success/warn/danger are not brand-family
// tokens, so they never change with the chosen theme.
import baseT from '../../constants/theme';
import MarksBySubjectChart from '../../components/charts/MarksBySubjectChart';
import { notify, notifySuccess } from '../../utils/notify';

const TERMS = ['TERM1', 'TERM2', 'FINAL'] as const;

/**
 * What a parent should see on each chip. The API's own values are shouted
 * enum names, and they made the row look like tabs onto three sets of data --
 * with one subject score under them, which is why they read as broken.
 */
const TERM_LABELS: Record<(typeof TERMS)[number], string> = {
  TERM1: 'Term 1',
  TERM2: 'Term 2',
  FINAL: 'Final',
};
type Term = typeof TERMS[number];

// ─── Types ────────────────────────────────────────────────────────────────────
type SubjectPerformance = {
  subjectCode: string;
  averagePercentage: number;
  trend: number[];
  points?: { title: string; date: string; percentage: number }[];
};

function scoreColor(pct: number): string {
  if (pct >= 80) return baseT.success;
  if (pct >= 60) return baseT.warn;
  return baseT.danger;
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function SubjectCard({ subject, label }: { subject: SubjectPerformance; label: string }) {
  const T = useTheme();
  const styles = useMemo(() => makeStyles(T), [T]);
  const color = scoreColor(subject.averagePercentage);

  return (
    <View style={styles.subjectCard}>
      <View style={styles.subjectHeader}>
        <Text style={styles.subjectName}>{label}</Text>
        <Text style={[styles.subjectPct, { color }]}>{subject.averagePercentage}%</Text>
      </View>
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${Math.min(100, subject.averagePercentage)}%`, backgroundColor: color },
          ]}
        />
      </View>
      {subject.trend.length > 1 && (
        <View style={styles.trendRow}>
          {subject.trend.map((pct, i) => (
            <View key={i} style={[styles.trendDot, { backgroundColor: scoreColor(pct) }]} />
          ))}
          <Text style={styles.trendLabel}>Last {subject.trend.length} assessments</Text>
        </View>
      )}
    </View>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────
export default function PerformanceScreen() {
  const T = useTheme();
  const styles = useMemo(() => makeStyles(T), [T]);
  const { role, data, refreshData } = useContext(DataContext);
  const [refreshing, setRefreshing] = useState(false);
  const [subjects, setSubjects] = useState<SubjectPerformance[] | null>(
    data?.subjectPerformance ?? null
  );
  const [loading, setLoading] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState<Term>('TERM1');
  const [downloading, setDownloading] = useState(false);
  const [subjectCatalog, setSubjectCatalog] = useState<Record<string, string>>({});

  const studentId = data?.student?.id;

  useEffect(() => {
    getSubjects()
      .then((result) => {
        const catalog: Record<string, string> = {};
        (Array.isArray(result) ? result : []).forEach((s) => { catalog[s.code] = s.displayName; });
        setSubjectCatalog(catalog);
      })
      .catch(() => setSubjectCatalog({}));
  }, []);

  const handleDownloadReportCard = async () => {
    setDownloading(true);
    try {
      const uri = await downloadReportCard(selectedTerm, studentId);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Report Card' });
      } else {
        notifySuccess('Downloaded', `Report card saved to ${uri}`);
      }
    } catch {
      notify('Download failed', 'Could not download the report card. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const fetchPerformance = async () => {
    if (!studentId) { setSubjects(null); return; }
    setLoading(true);
    try {
      const result = await getSubjectPerformance(studentId);
      setSubjects(Array.isArray(result) ? result : null);
    } catch {
      setSubjects(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role === 'PARENT' && !data?.subjectPerformance) fetchPerformance();
  }, [role, studentId]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshData();
    await fetchPerformance();
    setRefreshing(false);
  };

  if (role !== 'PARENT') {
    return (
      <View style={styles.restrictedContainer}>
        <Text style={styles.restrictedIcon}>🔒</Text>
        <Text style={styles.restrictedTitle}>Parent View Only</Text>
        <Text style={styles.restrictedSub}>This section is available for parent accounts.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.brand} />}
    >
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Report Card</Text>
        {/* This row chooses which report card to download -- it is not three tabs
            onto data, which is how it read with a single subject score beneath
            it. Saying so is the whole fix; the chips were never broken. */}
        <Text style={styles.termHint}>Choose a term, then download its report card.</Text>
        <View
          style={styles.termRow}
          accessibilityRole="radiogroup"
          accessibilityLabel="Which term's report card to download"
        >
          {TERMS.map((term) => (
            <TouchableOpacity
              key={term}
              style={[styles.termChip, selectedTerm === term && styles.termChipActive]}
              onPress={() => setSelectedTerm(term)}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedTerm === term }}
              accessibilityLabel={`${TERM_LABELS[term]} report card`}
              hitSlop={8}
            >
              <Text style={[styles.termChipText, selectedTerm === term && styles.termChipTextActive]}>
                {TERM_LABELS[term]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {/* And what fills one, which nothing said. A term a school has not
            assessed yet downloads as a card with nothing on it, and a parent had
            no way to know that was expected rather than a fault. */}
        <Text style={styles.termNote}>
          A term fills up as teachers enter marks for it. One with no marks yet
          downloads with nothing in it.
        </Text>
        <TouchableOpacity
          style={styles.downloadButton}
          onPress={handleDownloadReportCard}
          disabled={downloading || !studentId}
        >
          {downloading ? (
            <ActivityIndicator color={T.surface} />
          ) : (
            <Text style={styles.downloadButtonText}>Download Report Card</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Subject-wise Performance</Text>

        {loading ? (
          <ActivityIndicator color={T.brand} style={{ marginTop: 20 }} />
        ) : subjects && subjects.length > 0 ? (
          <>
          {/* Lines need two tests; until then the cards below say it all. */}
          {subjects.some((s) => s.trend.length > 1) ? (
            <MarksBySubjectChart subjects={subjects} labelOf={(code) => subjectCatalog[code] ?? code} />
          ) : null}
          {subjects.map((s) => (
            <SubjectCard key={s.subjectCode} subject={s} label={subjectCatalog[s.subjectCode] ?? s.subjectCode} />
          ))}
          </>
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>No graded assessments yet.</Text>
            <Text style={styles.emptySub}>Scores will appear here once teachers enter marks.</Text>
          </View>
        )}
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const makeStyles = (T: Theme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: T.bg,
    padding: 16,
  },
  restrictedContainer: {
    flex: 1,
    backgroundColor: T.bg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  restrictedIcon: { fontSize: 48, marginBottom: 16 },
  restrictedTitle: { color: T.text, fontSize: 20, fontWeight: 'bold', marginBottom: 8 },
  restrictedSub: { color: T.text3, fontSize: 14, textAlign: 'center' },

  section: { marginBottom: 24 },
  sectionTitle: {
    color: T.text,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },

  subjectCard: {
    backgroundColor: T.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  subjectHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  subjectName: { color: T.text, fontSize: 16, fontWeight: '700' },
  subjectPct: { fontSize: 18, fontWeight: 'bold' },

  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: T.line,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },

  termRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  termHint: { fontSize: 12, color: T.text2, marginBottom: 8 },
  termNote: { fontSize: 11, color: T.text3, marginTop: 8, lineHeight: 15 },
  termChip: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    // With hitSlop above this clears 44dp; the chips were 33dp tall.
    minHeight: 40,
    justifyContent: 'center',
  },
  termChipActive: { backgroundColor: T.brand, borderColor: T.brand },
  termChipText: { color: T.text3, fontSize: 13, fontWeight: '600' },
  termChipTextActive: { color: T.surface },

  downloadButton: {
    backgroundColor: T.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  downloadButtonText: { color: T.surface, fontSize: 15, fontWeight: '700' },

  trendRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10 },
  trendDot: { width: 8, height: 8, borderRadius: 4 },
  trendLabel: { color: T.text3, fontSize: 12, marginLeft: 6 },

  emptyState: {
    backgroundColor: T.surface,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: { color: T.text, fontSize: 15, fontWeight: '600', marginBottom: 4 },
  emptySub: { color: T.text3, fontSize: 13, textAlign: 'center' },
});
