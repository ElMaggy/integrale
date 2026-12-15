// Sit & Go-Turnier: feste Startchips, steigende Blinds, kein Nachkaufen.

export const SNG_STACK = 1500;
/** Startgeld in Spielchips aus der Bankroll; alle Startgelder bilden den Preistopf. */
export const SNG_ENTRY = 250;
export const HANDS_PER_LEVEL = 10;

const LEVELS: [number, number][] = [
  [10, 20],
  [15, 30],
  [25, 50],
  [50, 100],
  [75, 150],
  [100, 200],
  [150, 300],
  [200, 400],
];

export interface BlindLevel {
  /** Stufe ab 1. */
  level: number;
  smallBlind: number;
  bigBlind: number;
  /** Hände bis zur nächsten Stufe (inklusive der kommenden Hand). */
  handsLeft: number;
}

/** Blind-Stufe für die Hand nach `handsPlayed` gespielten Händen. Nach der letzten Stufe wird verdoppelt. */
export function blindLevel(handsPlayed: number): BlindLevel {
  const index = Math.floor(handsPlayed / HANDS_PER_LEVEL);
  let [smallBlind, bigBlind] = LEVELS[Math.min(index, LEVELS.length - 1)];
  for (let i = LEVELS.length; i <= index; i++) {
    smallBlind *= 2;
    bigBlind *= 2;
  }
  return { level: index + 1, smallBlind, bigBlind, handsLeft: HANDS_PER_LEVEL - (handsPlayed % HANDS_PER_LEVEL) };
}

/** Anteile am Preistopf je Platz (Platz 1 zuerst). */
export function payoutShares(players: number): number[] {
  if (players <= 2) return [1];
  if (players <= 6) return [0.65, 0.35];
  return [0.5, 0.3, 0.2];
}

/** Gewinn in Spielchips für eine Platzierung. */
export function prizeFor(place: number, players: number): number {
  const shares = payoutShares(players);
  if (place < 1 || place > shares.length) return 0;
  const pot = SNG_ENTRY * players;
  const rounded = shares.map((share) => Math.round(share * pot));
  // Rundungsrest geht an den letzten bezahlten Platz, damit der Topf genau aufgeht.
  if (place === shares.length) return pot - rounded.slice(0, -1).reduce((a, b) => a + b, 0);
  return rounded[place - 1];
}

export interface TournamentResult {
  place: number;
  players: number;
  prize: number;
  hands: number;
}
