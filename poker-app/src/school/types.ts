/** Position am Tisch, im Uhrzeigersinn ab dem Button. */
export type Pos = 'BTN' | 'SB' | 'BB' | 'UTG' | 'MP' | 'CO';

/**
 * Ein fester Tisch in Kurzform. Blinds sind immer 50/100, also 100 Chips = 1 Big Blind.
 * Der Lernende sitzt auf `pos`; wer nicht in `in` steht, hat gefoldet.
 */
export interface Spot {
  /** Spieler am Tisch (2 bis 6), Standard 6. */
  seats?: number;
  pos: Pos;
  /** Eigene Karten, z. B. "As Kd". */
  hero: string;
  board?: string;
  /** Alle Chips in der Mitte, einschließlich der Einsätze der laufenden Runde. */
  pot: number;
  /** Einsätze der laufenden Setzrunde je Position (auch der eigene). */
  bets?: Partial<Record<Pos, number>>;
  /** Gegner, die noch in der Hand sind. */
  in?: Pos[];
  /** Eigener Stack hinter dem Einsatz, Standard 10.000. */
  stack?: number;
  stacks?: Partial<Record<Pos, number>>;
  /** Zusatz am Sitz, z. B. der Gegnertyp. */
  labels?: Partial<Record<Pos, string>>;
  /** Letzte Aktion als Sprechblase, z. B. "Raise 300". */
  actions?: Partial<Record<Pos, string>>;
  /** Aufgedeckte Karten von Gegnern. */
  shown?: Partial<Record<Pos, string>>;
}

/** best = der beste Zug, ok = vertretbar ("Geht auch"), bad = Fehler. */
export type Verdict = 'best' | 'ok' | 'bad';

export interface Option {
  label: string;
  verdict: Verdict;
  /** Ein bis zwei kurze Sätze: warum dieser Zug gut oder schlecht ist. */
  note: string;
}

export interface Scenario {
  spot: Spot;
  /** Ein Satz zur Lage. */
  intro: string;
  question: string;
  /** Denkrichtung, ohne die Lösung zu verraten. */
  tip: string;
  options: Option[];
  /** Name der eigenen Hand unter dem Tisch verbergen (wenn er die Antwort verriete). */
  hideHand?: boolean;
}

export interface Lesson {
  /** Kapitel.Lektion, z. B. "3.2". */
  id: string;
  title: string;
  goal: string;
  scenarios: Scenario[];
}

export interface Chapter {
  id: number;
  title: string;
  summary: string;
  lessons: Lesson[];
}

/** Kurzschreibweise für Antworten. */
export const best = (label: string, note: string): Option => ({ label, verdict: 'best', note });
export const ok = (label: string, note: string): Option => ({ label, verdict: 'ok', note });
export const bad = (label: string, note: string): Option => ({ label, verdict: 'bad', note });
