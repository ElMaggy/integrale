export type Difficulty = 'easy' | 'medium' | 'hard';
export type StyleId = 'fels' | 'station' | 'hai' | 'maniac' | 'profi';

export interface BotProfile {
  style: StyleId;
  styleName: string;
  difficulty: Difficulty;
  /** 0 = spielt fast jede Hand, 1 = nur die besten. */
  tightness: number;
  /** 0 = callt nur, 1 = setzt und erhöht ständig. */
  aggression: number;
  /** Anteil der Einsätze ohne starke Hand. */
  bluff: number;
  /** Call-Neigung: wie ungern gefoldet wird. */
  sticky: number;
  /** Tilt-Anfälligkeit: wie stark ein großer Verlust das Spiel durcheinanderbringt (0 bis 1). */
  tilt: number;
}

const STYLES: Record<StyleId, Omit<BotProfile, 'difficulty'>> = {
  fels: { style: 'fels', styleName: 'Fels', tightness: 0.9, aggression: 0.3, bluff: 0.03, sticky: 0.25, tilt: 0.2 },
  station: { style: 'station', styleName: 'Calling Station', tightness: 0.15, aggression: 0.15, bluff: 0.03, sticky: 0.95, tilt: 0.5 },
  hai: { style: 'hai', styleName: 'Hai', tightness: 0.75, aggression: 0.8, bluff: 0.2, sticky: 0.3, tilt: 0.3 },
  maniac: { style: 'maniac', styleName: 'Maniac', tightness: 0.1, aggression: 0.95, bluff: 0.45, sticky: 0.5, tilt: 0.8 },
  profi: { style: 'profi', styleName: 'Profi', tightness: 0.55, aggression: 0.7, bluff: 0.22, sticky: 0.4, tilt: 0.1 },
};

/** Tischbesetzung je Schwierigkeitsgrad; wird der Reihe nach auf die Gegner verteilt. */
const LINEUPS: Record<Difficulty, StyleId[]> = {
  easy: ['fels', 'station', 'station', 'fels', 'station', 'fels', 'station', 'fels'],
  medium: ['hai', 'station', 'fels', 'maniac', 'station', 'profi', 'fels', 'station'],
  hard: ['hai', 'profi', 'maniac', 'profi', 'hai', 'profi', 'hai', 'profi'],
};

export const BOT_NAMES = ['Anna', 'Ben', 'Carla', 'Deniz', 'Emil', 'Frieda', 'Goran', 'Hanna'];

export const makeProfile = (style: StyleId, difficulty: Difficulty): BotProfile => ({ ...STYLES[style], difficulty });

export function lineup(difficulty: Difficulty, opponents: number): BotProfile[] {
  return LINEUPS[difficulty].slice(0, opponents).map((style) => makeProfile(style, difficulty));
}
