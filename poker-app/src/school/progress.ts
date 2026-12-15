import type { Chapter, Verdict } from './types';

/** 0 = noch nie gepokert, 1 = kennt die Regeln, 2 = spielt gelegentlich, 3 = spielt regelmäßig. */
export type Knowledge = 0 | 1 | 2 | 3;
/** Kapitel, in dem man je nach Vorwissen einsteigt. */
export const START_CHAPTER: Record<Knowledge, number> = { 0: 1, 1: 2, 2: 3, 3: 5 };
/** Spielchips beim ersten Bestehen einer Lektion. */
export const LESSON_REWARD = 50;

export interface LessonResult {
  passed: boolean;
  stars: number;
}

export interface SchoolData {
  /** null = Vorwissen noch nicht abgefragt. */
  knowledge: Knowledge | null;
  results: Record<string, LessonResult>;
  /** Nicht bestandene Lektionen in Folge, je Kapitel. */
  failStreak: Record<number, number>;
  /** Tipp sofort zeigen statt erst auf Knopfdruck. */
  autoTips: boolean;
}

export const defaultSchool = (): SchoolData => ({ knowledge: null, results: {}, failStreak: {}, autoTips: true });

/** Alle Lektionen in Reihenfolge, mit ihrem Kapitel. */
export const lessonList = (chapters: Chapter[]) => chapters.flatMap((c) => c.lessons.map((l) => ({ chapter: c.id, lesson: l })));

/**
 * Frei ist alles bis zum Einstiegskapitel und danach bis zur ersten noch nicht bestandenen Lektion.
 * Liefert die Kennungen der freien Lektionen.
 */
export function unlockedLessons(data: SchoolData, chapters: Chapter[]): Set<string> {
  const all = lessonList(chapters);
  const start = START_CHAPTER[data.knowledge ?? 0];
  let frontier = all.findIndex((x) => x.chapter >= start && !data.results[x.lesson.id]?.passed);
  if (frontier < 0) frontier = all.length - 1;
  return new Set(all.slice(0, frontier + 1).map((x) => x.lesson.id));
}

/** Die Lektion, mit der es weitergeht (erste freie, noch nicht bestandene ab dem Einstiegskapitel). */
export function nextLesson(data: SchoolData, chapters: Chapter[]): string | null {
  const start = START_CHAPTER[data.knowledge ?? 0];
  return lessonList(chapters).find((x) => x.chapter >= start && !data.results[x.lesson.id]?.passed)?.lesson.id ?? null;
}

export const chapterDone = (data: SchoolData, chapter: Chapter): boolean => chapter.lessons.every((l) => data.results[l.id]?.passed);

export interface LessonOutcome {
  data: SchoolData;
  mistakes: number;
  passed: boolean;
  stars: number;
  /** Zum ersten Mal bestanden (dann gibt es die Belohnung). */
  firstPass: boolean;
  /** Vorschlag, einen Schritt zurückzugehen. */
  suggestBack: boolean;
}

/** Wertet eine gespielte Lektion aus: höchstens ein Fehler = bestanden. */
export function finishLesson(data: SchoolData, lessonId: string, chapter: number, verdicts: Verdict[]): LessonOutcome {
  const mistakes = verdicts.filter((v) => v === 'bad').length;
  const passed = mistakes <= 1;
  const stars = !passed ? 0 : mistakes === 1 ? 1 : verdicts.every((v) => v === 'best') ? 3 : 2;
  const before = data.results[lessonId];
  const firstPass = passed && !before?.passed;
  const streak = passed ? 0 : (data.failStreak[chapter] ?? 0) + 1;
  const next: SchoolData = {
    ...data,
    failStreak: { ...data.failStreak, [chapter]: streak },
    results: { ...data.results, [lessonId]: { passed: passed || !!before?.passed, stars: Math.max(stars, before?.stars ?? 0) } },
  };
  const suggestBack = !passed && (mistakes >= 3 || streak >= 2);
  return { data: next, mistakes, passed, stars, firstPass, suggestBack };
}
