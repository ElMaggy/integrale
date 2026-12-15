import { chapter1 } from './chapter1';
import { chapter2 } from './chapter2';
import { chapter3 } from './chapter3';
import { chapter4 } from './chapter4';
import { chapter5 } from './chapter5';
import { chapter6 } from './chapter6';
import type { Chapter } from './types';

/** Alle Kapitel der Pokerschule in der gewählten Sprache. */
export const chapters = (): Chapter[] => [chapter1(), chapter2(), chapter3(), chapter4(), chapter5(), chapter6()];
