/**
 * Geometry for the "marks by subject" chart: every subject on one time axis,
 * 0 to 100 percent, one line each. Pure, so it can be checked without a screen.
 */
export type MarkPoint = { title: string; date: string; percentage: number };
export type SubjectMarks = { subjectCode: string; points?: MarkPoint[] | null; trend?: number[] };

export const SUBJECT_COLORS = ['#5B5BD6', '#D9539A', '#14A38B', '#E9A23B', '#2F80ED', '#8B5CF6', '#E5675A', '#0E9AA7'];

export type Dot = { x: number; y: number; value: number; title: string; date: string };
export type Line = { code: string; color: string; path: string; dots: Dot[] };
export type Axis = { x: number; label: string };

export const CHART = { width: 320, height: 190, left: 30, right: 14, top: 14, bottom: 26 };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Points for a subject: the dated ones when the server sends them, else the bare trend spread evenly. */
export function pointsOf(s: SubjectMarks): MarkPoint[] {
  if (s.points && s.points.length) return s.points;
  return (s.trend ?? []).map((p, i) => ({ title: `Test ${i + 1}`, date: '', percentage: p }));
}

export function colorFor(index: number): string {
  return SUBJECT_COLORS[index % SUBJECT_COLORS.length];
}

/** y for a percentage; the scale starts at the nearest 10 below the lowest mark shown (at most 50). */
export function floorOf(values: number[]): number {
  if (!values.length) return 50;
  return Math.max(0, Math.min(50, Math.floor((Math.min(...values) - 5) / 10) * 10));
}

export function layout(subjects: SubjectMarks[], shown: Set<string>, colors: Record<string, string>) {
  const { width, height, left, right, top, bottom } = CHART;
  const on = subjects.filter((s) => shown.has(s.subjectCode));
  const all = on.flatMap((s) => pointsOf(s).map((p) => ({ ...p, t: p.date ? Date.parse(p.date) : NaN })));
  const dated = all.every((p) => !Number.isNaN(p.t));
  const floor = floorOf(all.map((p) => p.percentage));
  const y = (v: number) => top + (100 - Math.max(floor, Math.min(100, v))) * (height - top - bottom) / (100 - floor);
  const x0 = left + 6, x1 = width - right - 6;

  let xOf: (p: { t: number }, i: number, n: number) => number;
  let axis: Axis[] = [];
  if (dated && all.length) {
    const lo = Math.min(...all.map((p) => p.t)), hi = Math.max(...all.map((p) => p.t));
    xOf = (p) => (hi === lo ? (x0 + x1) / 2 : x0 + (p.t - lo) * (x1 - x0) / (hi - lo));
    const seen = new Set<string>();
    for (const t of [lo, (lo + hi) / 2, hi]) {
      const d = new Date(t), label = `${MONTHS[d.getUTCMonth()]}`;
      if (!seen.has(label)) { seen.add(label); axis.push({ x: xOf({ t }, 0, 0), label }); }
    }
    if (hi === lo) axis = axis.slice(0, 1);
  } else {
    const n = Math.max(1, ...on.map((s) => pointsOf(s).length));
    xOf = (_p, i) => (n === 1 ? (x0 + x1) / 2 : x0 + i * (x1 - x0) / (n - 1));
    axis = n > 1 ? [{ x: x0, label: 'First' }, { x: x1, label: 'Latest' }] : [];
  }

  const lines: Line[] = on.map((s) => {
    const pts = pointsOf(s);
    const dots = pts.map((p, i) => ({
      x: Math.round(xOf({ t: p.date ? Date.parse(p.date) : NaN }, i, pts.length) * 10) / 10,
      y: Math.round(y(p.percentage) * 10) / 10,
      value: Math.round(p.percentage),
      title: p.title,
      date: p.date,
    }));
    return { code: s.subjectCode, color: colors[s.subjectCode], dots,
      path: dots.map((d, i) => `${i ? 'L' : 'M'}${d.x} ${d.y}`).join(' ') };
  });

  const grid = [floor, floor + (100 - floor) / 2, 100].map((g) => ({ y: Math.round(y(g) * 10) / 10, label: `${Math.round(g)}` }));
  return { lines, grid, axis };
}

/** Toggle a subject; the last one shown stays on. Returns the same set when nothing changes. */
export function toggle(shown: Set<string>, code: string): Set<string> {
  if (shown.has(code) && shown.size === 1) return shown;
  const next = new Set(shown);
  if (next.has(code)) next.delete(code); else next.add(code);
  return next;
}
