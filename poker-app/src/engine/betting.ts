import type { GameState, LegalActions } from './types';

/** Erlaubte Aktionen für den Spieler am Zug. Oberfläche und Bots benutzen nur diese Funktion. */
export function getLegalActions(state: GameState): LegalActions | null {
  if (state.toAct === null) return null;
  const seat = state.seats[state.toAct];
  const owed = Math.max(0, state.currentBet - seat.betThisStreet);
  const callAmount = Math.min(owed, seat.stack);
  const canCheck = owed === 0;

  let max = seat.betThisStreet + seat.stack;
  // Pot-Limit (Omaha): höchstens um den Pot erhöhen, wie er nach dem eigenen Call wäre.
  if (state.config.variant === 'omaha') {
    const pot = state.seats.reduce((sum, s) => sum + s.totalBet, 0);
    max = Math.min(max, state.currentBet + pot + owed);
  }
  const othersCanRespond = state.seats.some((s) => s.id !== seat.id && s.status === 'active');
  let raise: LegalActions['raise'] = null;
  if (seat.canRaise && othersCanRespond && max > state.currentBet) {
    const fullMin = state.currentBet === 0 ? state.config.bigBlind : state.currentBet + state.lastRaiseSize;
    raise = {
      type: state.currentBet === 0 ? 'bet' : 'raise',
      min: Math.min(fullMin, max), // weniger als das Minimum nur als All-in
      max,
    };
  }
  return { seat: seat.id, canFold: true, canCheck, callAmount, raise };
}
