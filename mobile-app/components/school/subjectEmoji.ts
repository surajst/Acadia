const SUBJECT_EMOJI: [RegExp, string][] = [
  // Social before science: SOCIAL_SCIENCE would otherwise get the microscope.
  [/SOCIAL|HISTORY|GEOGRAPHY|CIVICS|ECONOMICS/, '🌍'],
  [/MATH/, '➗'], [/SCIENCE|PHYSICS|CHEM|BIO|EVS/, '🔬'], [/ENGLISH|LITERATURE/, '📖'], [/HINDI|KANNADA|TAMIL|TELUGU|MARATHI|SANSKRIT|FRENCH|LANGUAGE/, '🗣️'],
  [/COMPUTER|IT|CODING/, '💻'], [/ART|DRAW/, '🎨'], [/MUSIC/, '🎵'],
  [/SPORT|PHYSICAL|PE$/, '⚽'], [/GK|GENERAL/, '💡'],
];

/** A picture for a subject, by its code. */
export function subjectEmoji(code: string | null | undefined): string {
  const c = (code ?? '').toUpperCase();
  return SUBJECT_EMOJI.find(([re]) => re.test(c))?.[1] ?? '📘';
}
