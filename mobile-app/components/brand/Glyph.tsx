import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * The icon set drawn for the student and parent screens, on a 22-point grid.
 * One colour each, so a glyph takes the tone of whatever it sits in.
 */
export type GlyphName =
  | 'home' | 'school' | 'quests' | 'trophy' | 'bell' | 'star' | 'heart' | 'clipboard' | 'clock' | 'bars'
  | 'calendar' | 'check' | 'book' | 'play' | 'news' | 'photo' | 'bus' | 'pen' | 'eye' | 'medal' | 'gift'
  | 'target' | 'flame' | 'lock' | 'tick' | 'chat' | 'megaphone' | 'card' | 'flask' | 'globe' | 'cap' | 'back' | 'gear' | 'hand';

const DRAW: Record<GlyphName, (c: string) => ReactNode> = {
  home: (c) => <Line c={c} d="M3 10 L11 3.5 L19 10 V19 H13.5 V13.5 H8.5 V19 H3 Z" />,
  school: (c) => <Line c={c} d="M2.5 19.5 H19.5 M4 19.5 V10 L11 6 L18 10 V19.5 M9 19.5 V15 H13 V19.5 M11 6 V2 L14.5 3.2 L11 4.4" />,
  quests: (c) => <Line c={c} d="M4 20 L10 8 L13 13 L15 10 L20 20 Z M10 8 V2.5 L14.5 4 L10 5.5" />,
  trophy: (c) => <Line c={c} d="M7 3 H15 V9 A4 4 0 0 1 7 9 Z M7 5 H3.5 A3 3 0 0 0 7 10 M15 5 H18.5 A3 3 0 0 1 15 10 M11 13 V16.5 M7.5 19.5 H14.5 M8.5 19.5 L9 16.5 H13 L13.5 19.5" />,
  bell: (c) => <Line c={c} d="M5.5 15.5 V10 A5.5 5.5 0 0 1 16.5 10 V15.5 L18 17 H4 Z M9 19.5 A2 2 0 0 0 13 19.5" />,
  star: (c) => <Path d="M11 2 L13.7 7.8 L20 8.5 L15.3 12.8 L16.6 19 L11 15.9 L5.4 19 L6.7 12.8 L2 8.5 L8.3 7.8 Z" fill={c} />,
  heart: (c) => <Path d="M11 19 C4 14 2 11 2 7.8 A4.4 4.4 0 0 1 11 6 A4.4 4.4 0 0 1 20 7.8 C20 11 18 14 11 19 Z" fill={c} />,
  clipboard: (c) => (
    <>
      <Rect x={4} y={4} width={14} height={17} rx={3} fill="none" stroke={c} strokeWidth={2} />
      <Rect x={8} y={2} width={6} height={4} rx={1.5} fill={c} />
      <Line c={c} d="M8 11 H14 M8 15 H12" />
    </>
  ),
  clock: (c) => <><Circle cx={11} cy={11} r={8.5} fill="none" stroke={c} strokeWidth={2} /><Line c={c} d="M11 6.5 V11 L14 13" /></>,
  bars: (c) => (
    <>
      <Rect x={3} y={12} width={4} height={8} rx={1.5} fill={c} />
      <Rect x={9} y={7} width={4} height={13} rx={1.5} fill={c} />
      <Rect x={15} y={3} width={4} height={17} rx={1.5} fill={c} />
    </>
  ),
  calendar: (c) => (
    <>
      <Rect x={2} y={4} width={18} height={16} rx={3} fill="none" stroke={c} strokeWidth={2} />
      <Line c={c} d="M2 9 H20 M7 2 V6 M15 2 V6" />
      {[[7, 13.5], [11, 13.5], [15, 13.5], [7, 17], [11, 17]].map(([x, y]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.3} fill={c} />)}
    </>
  ),
  check: (c) => <><Rect x={2} y={2} width={18} height={18} rx={5} fill={c} /><Line c="#FFFFFF" w={2.4} d="M6.5 11.5 L9.5 14.5 L15.5 7.5" /></>,
  tick: (c) => <Line c={c} w={2.6} d="M4 11.5 L9 16 L18 6" />,
  book: (c) => <Line c={c} d="M11 6 C8.5 4.2 5.5 4 2.5 4.5 V18 C5.5 17.5 8.5 17.8 11 19.5 C13.5 17.8 16.5 17.5 19.5 18 V4.5 C16.5 4 13.5 4.2 11 6 Z M11 6 V19.5" />,
  play: (c) => <><Rect x={2} y={3} width={18} height={16} rx={5} fill={c} /><Path d="M9 7.5 L15 11 L9 14.5 Z" fill="#FFFFFF" /></>,
  news: (c) => <><Rect x={2.5} y={3} width={17} height={16} rx={3} fill="none" stroke={c} strokeWidth={2} /><Line c={c} d="M6 8 H16 M6 11.5 H16 M6 15 H12" /></>,
  photo: (c) => (
    <>
      <Rect x={2} y={3.5} width={18} height={15} rx={3.5} fill="none" stroke={c} strokeWidth={2} />
      <Circle cx={7.5} cy={8.5} r={1.7} fill={c} />
      <Line c={c} d="M3 16 L8.5 11.5 L12 14.5 L15 12 L19.5 16" />
    </>
  ),
  bus: (c) => (
    <>
      <Rect x={3} y={2.5} width={16} height={15} rx={4} fill="none" stroke={c} strokeWidth={2} />
      <Rect x={5.5} y={5} width={11} height={5} rx={1.5} fill={c} fillOpacity={0.35} />
      <Circle cx={7} cy={14} r={1.4} fill={c} /><Circle cx={15} cy={14} r={1.4} fill={c} />
      <Line c={c} d="M6 17.5 V20 M16 17.5 V20" />
    </>
  ),
  pen: (c) => <Line c={c} d="M4 18 L5 14 L14.5 4.5 L17.5 7.5 L8 17 Z M12.5 6.5 L15.5 9.5" />,
  eye: (c) => (
    <>
      <Line c={c} d="M1.5 11 C4 6 7.5 4.5 11 4.5 C14.5 4.5 18 6 20.5 11 C18 16 14.5 17.5 11 17.5 C7.5 17.5 4 16 1.5 11 Z" />
      <Circle cx={11} cy={11} r={3} fill={c} />
    </>
  ),
  medal: (c) => (
    <>
      <Line c={c} w={2.4} d="M7 2 L11 9 L15 2" />
      <Circle cx={11} cy={14} r={6} fill={c} />
      <Path d="M11 10.8 L12 13 L14.3 13.2 L12.5 14.7 L13.1 17 L11 15.7 L8.9 17 L9.5 14.7 L7.7 13.2 L10 13 Z" fill="#FFFFFF" />
    </>
  ),
  gift: (c) => (
    <>
      <Rect x={3} y={8} width={16} height={5} rx={1.5} fill="none" stroke={c} strokeWidth={2} />
      <Rect x={4.5} y={13} width={13} height={7} rx={1.5} fill="none" stroke={c} strokeWidth={2} />
      <Line c={c} d="M11 8 V20 M11 8 C8 8 6 7 7 5 C8 3 10 5 11 8 C12 5 14 3 15 5 C16 7 14 8 11 8" />
    </>
  ),
  target: (c) => (
    <>
      <Circle cx={11} cy={11} r={8.5} fill="none" stroke={c} strokeWidth={2} />
      <Circle cx={11} cy={11} r={4.8} fill="none" stroke={c} strokeWidth={2} />
      <Circle cx={11} cy={11} r={1.6} fill={c} />
    </>
  ),
  flame: (c) => <Path d="M11 2 C12 6 16 8 16 13 A5 5 0 0 1 6 13 C6 10.5 7.5 9 8.5 8 C8.5 10 9.5 11 10.5 11 C10.5 8 9.5 5 11 2 Z" fill={c} />,
  lock: (c) => <><Rect x={4.5} y={10} width={13} height={10} rx={2.5} fill={c} /><Line c={c} w={2.2} d="M7.5 10 V7 A3.5 3.5 0 0 1 14.5 7 V10" /></>,
  chat: (c) => <Line c={c} d="M3 5 H19 V15 H9 L5 18.5 V15 H3 Z M7 9 H15 M7 12 H12" />,
  megaphone: (c) => (
    <>
      <Path d="M3 9 H7 L16 4 V18 L7 13 H3 Z" fill={c} />
      <Line c={c} d="M6 13.5 L7.5 19 M18.5 8.5 A4 4 0 0 1 18.5 13.5" />
    </>
  ),
  card: (c) => <><Rect x={2} y={4.5} width={18} height={13} rx={3} fill="none" stroke={c} strokeWidth={2} /><Line c={c} d="M2 9 H20 M6 14 H10" /></>,
  flask: (c) => <Line c={c} d="M8 3 H14 M9 3 V9 L4.5 16.5 A2 2 0 0 0 6.2 19.5 H15.8 A2 2 0 0 0 17.5 16.5 L13 9 V3 M6.8 14 H15.2" />,
  globe: (c) => <><Circle cx={11} cy={11} r={8.5} fill="none" stroke={c} strokeWidth={2} /><Line c={c} d="M2.5 11 H19.5 M11 2.5 C6.5 7.5 6.5 14.5 11 19.5 C15.5 14.5 15.5 7.5 11 2.5" /></>,
  cap: (c) => <Line c={c} d="M1.5 8.5 L11 4 L20.5 8.5 L11 13 Z M6 11 V15.5 C8.5 18 13.5 18 16 15.5 V11 M20.5 8.5 V13.5" />,
  back: (c) => <Line c={c} w={2.4} d="M14 4 L7 11 L14 18" />,
  gear: (c) => (
    <>
      <Circle cx={11} cy={11} r={3} fill="none" stroke={c} strokeWidth={2} />
      <Circle cx={11} cy={11} r={6.6} fill="none" stroke={c} strokeWidth={2} />
      <Line c={c} w={2.4} d="M11 2 V4 M11 18 V20 M2 11 H4 M18 11 H20 M4.6 4.6 L6 6 M16 16 L17.4 17.4 M17.4 4.6 L16 6 M6 16 L4.6 17.4" />
    </>
  ),
  hand: (c) => <Line c={c} d="M7 11.5 V5.5 A1.4 1.4 0 0 1 9.8 5.5 V10 V3.8 A1.4 1.4 0 0 1 12.6 3.8 V10 V5 A1.4 1.4 0 0 1 15.4 5 V11 V7.5 A1.4 1.4 0 0 1 18.2 7.5 V13 C18.2 17.5 15.5 20 12.3 20 C9.5 20 8.2 18.6 7 16.6 L4 12.2 C3.3 10.8 5 9.6 6 10.6 Z" />,
};

function Line({ d, c, w = 2 }: { d: string; c: string; w?: number }) {
  return <Path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
}

export default function Glyph({ name, size = 22, color }: { name: GlyphName; size?: number; color: string }) {
  return <Svg width={size} height={size} viewBox="0 0 22 22">{DRAW[name](color)}</Svg>;
}

/** The ACADIA mark: the A with its amber dot. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Rect x={0} y={0} width={40} height={40} rx={12} fill="#FFFFFF" fillOpacity={0.22} />
      <Line c="#FFFFFF" w={4.6} d="M11 31 L20 9 L29 31" />
      <Line c="#FFFFFF" w={4} d="M14.8 23.5 H25.2" />
      <Circle cx={29.5} cy={10.5} r={3.6} fill="#F2A93B" />
    </Svg>
  );
}
