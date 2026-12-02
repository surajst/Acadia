import type { PaletteId } from '../../constants/palettes';

/**
 * The kid screens' own look: a bright, rounded "game" style with a gradient
 * sky at the top, white cards and Nunito type. It sits beside the app's main
 * theme rather than inside it, because the grown-up screens stay calm while
 * the kid screens are meant to feel like a game.
 *
 * The colour the kid picked in their profile still matters: it sets the sky,
 * the buttons and the active tab, so unlocking a new colour at a higher level
 * still changes how their app looks.
 */

export const KF = {
  bold: 'Nunito_700Bold',
  heavy: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
} as const;

/** Neutral colours shared by every kid palette. */
export const K = {
  ink: '#1E1B3A',
  text2: '#4B4766',
  text3: '#5F5B78',
  bg: '#F4F2FB',
  card: '#FFFFFF',
  line: '#ECE9F6',
  track: '#E7E3F5',
  cream: '#FFF4E2',
  creamLine: '#F8DDB0',
  orange: '#F59E0B',
  orangeInk: '#9A4A00',
  sky: '#E6F0FF',
  skyLine: '#CFE0FF',
  skyInk: '#1E3A8A',
  mint: '#E5F8EE',
  mintLine: '#BFEBD2',
  green: '#16A34A',
  greenInk: '#13803D',
  coin: '#F5B700',
  xpBar: '#FFC93C',
  pillDark: 'rgba(20, 12, 60, 0.45)',
  glass: 'rgba(255, 255, 255, 0.22)',
  glassLine: 'rgba(255, 255, 255, 0.35)',
  white: '#FFFFFF',
  whiteSoft: 'rgba(255, 255, 255, 0.86)',
} as const;

export type KidPalette = {
  /** Top to bottom of the sky. */
  sky: [string, string, string];
  /** Buttons, the active tab and links: white text sits on it. */
  accent: string;
  /** A pale wash of the accent, for chips and selected tiles. */
  accentSoft: string;
  /** Accent-coloured text on white. */
  accentInk: string;
  /** The hills at the bottom of the sky. */
  hills: [string, string];
  /** The page behind the cards; a warm off-white for Ink & Amber, a pale lavender otherwise. */
  page?: string;
};

const KID_PALETTES: Record<PaletteId, KidPalette> = {
  // Ink & Amber, as the name says: a near-black ink sky warming to amber at
  // the bottom, with amber buttons. The app's own default colours.
  inkAmber: {
    sky: ['#141519', '#24252C', '#5A4220'], accent: '#B45309', accentSoft: '#FEF3C7', accentInk: '#92400E',
    hills: ['#8A6423', '#C4954A'], page: '#F6F4EF',
  },
  // The signature kids' look from the mockup: a purple sky. Children start
  // here until they choose (see AuthContext.startSession).
  currentPurple: {
    sky: ['#4A2FD0', '#7B4FE8', '#C78BE0'], accent: '#6D3FE0', accentSoft: '#EFE9FF', accentInk: '#5B2FCC',
    hills: ['#A98BF0', '#D9C6FA'],
  },
  originalBlue: {
    sky: ['#1D4ED8', '#3B82F6', '#93C5FD'], accent: '#2563EB', accentSoft: '#E6F0FF', accentInk: '#1D4ED8',
    hills: ['#7FB0F8', '#CFE2FD'],
  },
  deepNavy: {
    sky: ['#1E2A78', '#3730A3', '#818CF8'], accent: '#4338CA', accentSoft: '#E9E8FF', accentInk: '#3730A3',
    hills: ['#8C93F0', '#D3D6FB'],
  },
  deepTeal: {
    sky: ['#0F766E', '#14B8A6', '#99F6E4'], accent: '#0F766E', accentSoft: '#E2F7F3', accentInk: '#0F766E',
    hills: ['#6FD9C8', '#C8F3EA'],
  },
};

export function kidPalette(id: PaletteId): KidPalette {
  return KID_PALETTES[id] ?? KID_PALETTES.inkAmber;
}

/** A soft drop shadow for white cards, on every platform. */
export const cardShadow = {
  shadowColor: '#2A1B6B',
  shadowOpacity: 0.08,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
} as const;

/** Room left under scrolling content so the floating tab bar never covers it. */
export const TAB_BAR_SPACE = 112;

/**
 * A picture for a quest from its title: "Make your bed" gets a bed. Parents
 * type quests as plain words, so this is a best guess with a star to fall
 * back on.
 */
const QUEST_PICTURES: [RegExp, string][] = [
  [/\bbed\b/i, '🛏️'],
  [/read|book|story/i, '📚'],
  [/homework|study|math|spelling|write/i, '📚'],
  [/plant|water|garden/i, '🌱'],
  [/dish|plate|table|lunch|dinner|breakfast/i, '🍽️'],
  [/cook|bake|kitchen/i, '🍳'],
  [/sweep|clean|tidy|room|mop|dust/i, '🧹'],
  [/laundry|clothes|fold/i, '🧺'],
  [/dog|cat|pet|feed/i, '🐶'],
  [/shop|grocer/i, '🛒'],
  [/teeth|brush/i, '✨'],
  [/run|walk|cycle|bike|exercise|sport|football|cricket|swim|outdoor|play outside/i, '⚽'],
  [/draw|paint|art|colour|color/i, '🎨'],
  [/music|piano|guitar|practi[cs]e/i, '🎧'],
  [/grand|nani|dadi|help/i, '🙋'],
];

export function questPicture(title: string): string {
  for (const [re, emoji] of QUEST_PICTURES) if (re.test(title)) return emoji;
  return '⭐';
}
