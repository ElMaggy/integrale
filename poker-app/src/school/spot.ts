import { parseCards } from '../engine/cards';
import type { PlayerView } from '../engine/view';
import type { Pos, Spot } from './types';

export const SCHOOL_BLINDS = { small: 50, big: 100 };
const DEFAULT_STACK = 10000;
const NAMES = ['Du', 'Anna', 'Ben', 'Carla', 'Deniz', 'Emil'];

/** Positionen im Uhrzeigersinn ab dem Button, je nach Spielerzahl. */
export function positions(seats: number): Pos[] {
  switch (seats) {
    case 2:
      return ['BTN', 'BB'];
    case 3:
      return ['BTN', 'SB', 'BB'];
    case 4:
      return ['BTN', 'SB', 'BB', 'CO'];
    case 5:
      return ['BTN', 'SB', 'BB', 'UTG', 'CO'];
    default:
      return ['BTN', 'SB', 'BB', 'UTG', 'MP', 'CO'];
  }
}

export interface SpotTable {
  view: PlayerView;
  /** Position je Sitz (Sitz 0 = der Lernende). */
  seatPos: Pos[];
  seatLabels: (string | null)[];
  lastActions: Record<number, string>;
}

/** Baut aus der Kurzform die Spielersicht, die der Tisch anzeigt. `key` unterscheidet die Szenarien (für Animationen). */
export function buildSpot(spot: Spot, key: number): SpotTable {
  const count = spot.seats ?? 6;
  const order = positions(count);
  const heroIndex = order.indexOf(spot.pos);
  if (heroIndex < 0) throw new Error(`Position ${spot.pos} gibt es bei ${count} Spielern nicht.`);
  const seatPos = Array.from({ length: count }, (_, i) => order[(heroIndex + i) % count]);
  const board = parseCards(spot.board ?? '');
  const hero = parseCards(spot.hero);
  const alive = new Set<Pos>([spot.pos, ...(spot.in ?? [])]);
  const revealed: number[] = [];
  const seats = seatPos.map((pos, id) => {
    const bet = spot.bets?.[pos] ?? 0;
    const shown = spot.shown?.[pos];
    if (shown) revealed.push(id);
    return {
      id,
      name: NAMES[id],
      stack: id === 0 ? (spot.stack ?? DEFAULT_STACK) : (spot.stacks?.[pos] ?? DEFAULT_STACK),
      betThisStreet: bet,
      totalBet: bet,
      status: alive.has(pos) ? ('active' as const) : ('folded' as const),
      holeCards: id === 0 ? hero : shown ? parseCards(shown) : null,
    };
  });
  const view: PlayerView = {
    seat: 0,
    holeCards: hero,
    board,
    phase: board.length === 0 ? 'preflop' : board.length === 3 ? 'flop' : board.length === 4 ? 'turn' : 'river',
    button: seatPos.indexOf('BTN'),
    variant: 'holdem',
    smallBlind: SCHOOL_BLINDS.small,
    bigBlind: SCHOOL_BLINDS.big,
    currentBet: Math.max(0, ...seats.map((s) => s.betThisStreet)),
    lastRaiseSize: SCHOOL_BLINDS.big,
    pot: spot.pot,
    toAct: 0,
    lastAggressor: null,
    preflopAggressor: null,
    handNumber: key,
    legal: null,
    lastResult: null,
    revealed,
    seats,
  };
  const lastActions: Record<number, string> = {};
  seatPos.forEach((pos, id) => {
    const action = spot.actions?.[pos];
    if (action) lastActions[id] = action;
  });
  const seatLabels = seatPos.map((pos) => (spot.labels?.[pos] ? `${pos} · ${spot.labels[pos]}` : pos));
  return { view, seatPos, seatLabels, lastActions };
}
