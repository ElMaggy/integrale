import { getLegalActions } from './betting';
import type { Card, GameState, LegalActions, Phase, PotResult, SeatStatus, Variant } from './types';

export interface SeatView {
  id: number;
  name: string;
  stack: number;
  betThisStreet: number;
  totalBet: number;
  status: SeatStatus;
  /** Nur die eigenen Karten oder am Showdown aufgedeckte; sonst null. */
  holeCards: Card[] | null;
}

/** Was ein Spieler am Tisch sehen darf. Enthält weder Deck noch Seed noch fremde Karten. */
export interface PlayerView {
  seat: number;
  holeCards: Card[];
  board: Card[];
  phase: Phase;
  button: number;
  variant: Variant;
  smallBlind: number;
  bigBlind: number;
  currentBet: number;
  lastRaiseSize: number;
  pot: number;
  toAct: number | null;
  lastAggressor: number | null;
  preflopAggressor: number | null;
  handNumber: number;
  /** Erlaubte Aktionen, nur wenn dieser Spieler am Zug ist. */
  legal: LegalActions | null;
  /** Ergebnis der abgeschlossenen Hand (Pots und Gewinner). */
  lastResult: PotResult[] | null;
  /** Sitze, die am Showdown aufgedeckt haben. */
  revealed: number[];
  seats: SeatView[];
}

export function getPlayerView(state: GameState, seat: number): PlayerView {
  return {
    seat,
    holeCards: [...state.seats[seat].holeCards],
    board: [...state.board],
    phase: state.phase,
    button: state.button,
    variant: state.config.variant ?? 'holdem',
    smallBlind: state.config.smallBlind,
    bigBlind: state.config.bigBlind,
    currentBet: state.currentBet,
    lastRaiseSize: state.lastRaiseSize,
    pot: state.seats.reduce((sum, s) => sum + s.totalBet, 0),
    toAct: state.toAct,
    lastAggressor: state.lastAggressor,
    preflopAggressor: state.preflopAggressor,
    handNumber: state.handNumber,
    legal: state.toAct === seat ? getLegalActions(state) : null,
    lastResult: state.lastResult ? structuredClone(state.lastResult) : null,
    revealed: [...state.revealed],
    seats: state.seats.map((s) => ({
      id: s.id,
      name: s.name,
      stack: s.stack,
      betThisStreet: s.betThisStreet,
      totalBet: s.totalBet,
      status: s.status,
      holeCards: s.id === seat || state.revealed.includes(s.id) ? [...s.holeCards] : null,
    })),
  };
}
