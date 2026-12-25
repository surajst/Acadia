import type { GlyphName } from '@/components/brand/Glyph';

/** One tab in the bar along the bottom of a school student's or parent's app. */
export type BottomTab = {
  key: string;
  label: string;
  glyph: GlyphName;
  /** The tab's own screen, as the address bar shows it. */
  route: string;
  /** Where pressing it goes, when that is not the same (Home; see studentTabs.ts). */
  href?: string;
};
