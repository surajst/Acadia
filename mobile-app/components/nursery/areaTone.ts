import type { Tone } from '../brand/look';

/** One colour per NCF Foundational Stage area, the same on every nursery screen. */
export const AREA_TONE: Record<string, Tone> = {
  PHYSICAL: 'teal',
  SOCIO_EMOTIONAL: 'coral',
  COGNITIVE: 'blue',
  LANGUAGE: 'violet',
  AESTHETIC: 'amber',
  LEARNING_HABITS: 'teal',
};

export const PROGRESS_TONE: Record<string, Tone> = { BEGINNING: 'amber', DEVELOPING: 'blue', CONFIDENT: 'teal' };
