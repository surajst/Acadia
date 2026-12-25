import { useThemePicker } from '@/context/ThemeContext';
import { DEFAULT_PALETTE_ID, PALETTES, type PaletteId } from '../../constants/palettes';

/**
 * The colours of the student and parent screens.
 *
 * The brand colour follows the palette a person picked in Settings. The default
 * palette is the exception: on these screens it means the ACADIA violet they
 * were designed in, not the ink and amber the staff screens use. Everything
 * else (teal for done, coral for due, pink for home...) means something, so it
 * never changes with the palette.
 */
export type Look = {
  /** Solid brand: buttons, selected tabs. White text passes AA on it. */
  brand: string;
  /** Brand-coloured text on a light background. */
  ink: string;
  /** A pale wash of the brand. */
  soft: string;
  softLine: string;
  /** The header gradient, light to dark. White text passes AA on both ends. */
  gradient: readonly [string, string];
};

const VIOLET: Look = {
  brand: '#5B5BD6', ink: '#4A48BF', soft: '#EEEEFD', softLine: '#DCDCFA', gradient: ['#7657F5', '#5B5BD6'],
};

export function lookFor(id: PaletteId): Look {
  if (id === DEFAULT_PALETTE_ID) return VIOLET;
  const p = PALETTES[id];
  return { brand: p.brand, ink: p.brandInk, soft: p.brand50, softLine: p.brand100, gradient: [p.brand, p.brand700] };
}

export function useLook(): Look {
  const { paletteId } = useThemePicker();
  return lookFor(paletteId);
}

/** Text and surfaces. */
export const C = {
  page: '#F5F6FB',
  card: '#FFFFFF',
  ink: '#0A0B0E',
  text2: '#3A4052',
  muted: '#5F6579',
  line: '#EEF0F6',
  rule: '#E6E8F0',
  track: '#E7E9F2',
  segment: '#E9EAF4',
  white: '#FFFFFF',
} as const;

/**
 * One family per meaning: `solid` fills icons and bars, `ink` is for text (it
 * passes AA on `soft` and on white), `soft` and `line` make a tinted card.
 */
export const TONES = {
  teal: { solid: '#14A38B', ink: '#0B6F5E', soft: '#E8F7F3', line: '#CBEDE3' },
  coral: { solid: '#E5675A', ink: '#B23A2D', soft: '#FFF1F0', line: '#F8D6D2' },
  amber: { solid: '#F2A93B', ink: '#855108', soft: '#FFF7EC', line: '#FBE5C5' },
  blue: { solid: '#3B8BEB', ink: '#1D5FB4', soft: '#EEF3FF', line: '#D7E2FB' },
  pink: { solid: '#D6589A', ink: '#A6306D', soft: '#FFF2F7', line: '#F8D8E6' },
  violet: { solid: '#5B5BD6', ink: '#4A48BF', soft: '#EEEEFD', line: '#DCDCFA' },
} as const;
export type Tone = keyof typeof TONES;
