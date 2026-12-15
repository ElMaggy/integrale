import type { Action, Card, GameEvent, GameState, PotResult, Seat, StepResult, Street, TableConfig } from './types';
import { shuffledDeck } from './cards';
import { deckFor, describeVariantScore, holeCount, showdownScore, variantOf } from './variants';
import { getLegalActions } from './betting';
import { buildPots, splitPot, uncalledBet } from './pots';

export interface PlayerSetup {
  name: string;
  stack: number;
  isHuman?: boolean;
}

export function createGame(config: TableConfig, players: PlayerSetup[], button = 0): GameState {
  if (players.length < 2 || players.length > 9) throw new Error('Ein Tisch braucht 2 bis 9 Spieler.');
  if (!Number.isInteger(config.smallBlind) || !Number.isInteger(config.bigBlind) || config.smallBlind <= 0 || config.bigBlind < config.smallBlind) {
    throw new Error('Ungültige Blinds.');
  }
  const seats: Seat[] = players.map((p, id) => ({
    id,
    name: p.name,
    isHuman: !!p.isHuman,
    stack: p.stack,
    holeCards: [],
    betThisStreet: 0,
    totalBet: 0,
    status: 'out',
    hasActed: false,
    canRaise: true,
  }));
  return {
    config,
    seats,
    button,
    smallBlindSeat: null,
    bigBlindSeat: null,
    sbPosition: null,
    deck: [],
    deckPos: 0,
    board: [],
    phase: 'waiting',
    currentBet: 0,
    lastRaiseSize: config.bigBlind,
    lastAggressor: null,
    preflopAggressor: null,
    toAct: null,
    handNumber: 0,
    seed: 0,
    lastResult: null,
    revealed: [],
  };
}

const clone = (state: GameState): GameState => structuredClone(state);

/** Nächster Sitz im Uhrzeigersinn ab `from` (exklusiv), der die Bedingung erfüllt. */
function nextSeat(state: GameState, from: number, pred: (s: Seat) => boolean): number | null {
  const n = state.seats.length;
  for (let i = 1; i <= n; i++) {
    const idx = (from + i) % n;
    if (pred(state.seats[idx])) return idx;
  }
  return null;
}

const inHand = (s: Seat) => s.status === 'active' || s.status === 'allIn';

/** Summe aller Chips am Tisch (Stacks plus Einsätze). Muss über die ganze Hand konstant bleiben. */
export function totalChips(state: GameState): number {
  return state.seats.reduce((sum, s) => sum + s.stack + s.totalBet, 0);
}

export const canStartHand = (state: GameState): boolean =>
  (state.phase === 'waiting' || state.phase === 'handEnd') && state.seats.filter((s) => s.stack > 0).length >= 2;

function pay(seat: Seat, amount: number): number {
  const paid = Math.min(amount, seat.stack);
  seat.stack -= paid;
  seat.betThisStreet += paid;
  seat.totalBet += paid;
  if (seat.stack === 0) seat.status = 'allIn';
  return paid;
}

/** Startet eine neue Hand: Button weiterrücken, Blinds setzen, Karten austeilen. */
export function startHand(prev: GameState, seed: number): StepResult {
  if (!canStartHand(prev)) throw new Error('Es kann keine neue Hand gestartet werden.');
  const state = clone(prev);
  const events: GameEvent[] = [];

  for (const s of state.seats) {
    s.holeCards = [];
    s.betThisStreet = 0;
    s.totalBet = 0;
    s.hasActed = false;
    s.canRaise = true;
    s.status = s.stack > 0 ? 'active' : 'out';
  }
  state.handNumber += 1;
  state.seed = seed >>> 0;
  state.deck = shuffledDeck(state.seed, deckFor(variantOf(state.config)));
  state.deckPos = 0;
  state.board = [];
  state.lastResult = null;
  state.revealed = [];
  state.lastAggressor = null;
  state.preflopAggressor = null;

  const live = (s: Seat) => s.status === 'active';
  const players = state.seats.filter(live).length;
  let sb: number | null;
  let bb: number;
  if (state.config.deadButton && prev.bigBlindSeat !== null && prev.sbPosition !== null) {
    // Dead-Button-Regel: Der Big Blind rückt immer einen Spieler weiter. Small Blind und Button
    // folgen den Positionen der Vorhand, auch wenn dort inzwischen niemand mehr sitzt.
    bb = nextSeat(state, prev.bigBlindSeat, live)!;
    if (players === 2) {
      // Heads-up: Wer nicht Big Blind ist, hat Button und Small Blind.
      sb = nextSeat(state, bb, live)!;
      state.button = sb;
      state.sbPosition = sb;
    } else {
      state.button = prev.sbPosition;
      state.sbPosition = prev.bigBlindSeat;
      sb = live(state.seats[prev.bigBlindSeat]) ? prev.bigBlindSeat : null; // sonst "toter" Small Blind
    }
  } else {
    // Moving Button: in der ersten Hand bleibt er, falls der Sitz Chips hat; danach rückt er zum nächsten Spieler.
    if (state.handNumber > 1 || !live(state.seats[state.button])) {
      state.button = nextSeat(state, state.button, live)!;
    }
    sb = players === 2 ? state.button : nextSeat(state, state.button, live)!;
    bb = nextSeat(state, sb, live)!;
    state.sbPosition = sb;
  }
  state.smallBlindSeat = sb;
  state.bigBlindSeat = bb;
  events.push({ type: 'handStarted', handNumber: state.handNumber, button: state.button, smallBlindSeat: sb, bigBlindSeat: bb });

  if (sb !== null) {
    const sbPaid = pay(state.seats[sb], state.config.smallBlind);
    events.push({ type: 'blindPosted', seat: sb, amount: sbPaid, kind: 'small' });
  }
  const bbPaid = pay(state.seats[bb], state.config.bigBlind);
  events.push({ type: 'blindPosted', seat: bb, amount: bbPaid, kind: 'big' });

  // Karten einzeln im Uhrzeigersinn, beginnend links vom Button.
  const order: number[] = [];
  let idx = state.button;
  for (let i = 0; i < players; i++) {
    idx = nextSeat(state, idx, inHand)!;
    order.push(idx);
  }
  for (let round = 0; round < holeCount(variantOf(state.config)); round++) {
    for (const i of order) state.seats[i].holeCards.push(state.deck[state.deckPos++]);
  }
  events.push({ type: 'holeCardsDealt', seats: order });

  state.phase = 'preflop';
  state.currentBet = state.config.bigBlind;
  state.lastRaiseSize = state.config.bigBlind;
  advance(state, bb, events);
  return { state, events };
}

/** Muss dieser Sitz in der laufenden Setzrunde noch handeln? */
function needsToAct(state: GameState, s: Seat): boolean {
  if (s.status !== 'active') return false;
  if (s.betThisStreet < state.currentBet) return true;
  const activeCount = state.seats.filter((x) => x.status === 'active').length;
  return !s.hasActed && activeCount >= 2;
}

/** Wendet die Aktion des Spielers am Zug an. Ungültige Aktionen lösen einen Fehler aus. */
export function applyAction(prev: GameState, action: Action): StepResult {
  const legal = getLegalActions(prev);
  if (!legal) throw new Error('Niemand ist am Zug.');
  const state = clone(prev);
  const events: GameEvent[] = [];
  const seat = state.seats[legal.seat];
  let paid = 0;

  switch (action.type) {
    case 'fold':
      seat.status = 'folded';
      break;
    case 'check':
      if (!legal.canCheck) throw new Error('Check ist nicht erlaubt, es steht ein Einsatz offen.');
      break;
    case 'call':
      if (legal.canCheck) throw new Error('Es gibt nichts zu callen.');
      paid = pay(seat, legal.callAmount);
      break;
    case 'bet':
    case 'raise': {
      const r = legal.raise;
      if (!r) throw new Error('Erhöhen ist nicht erlaubt.');
      if (r.type !== action.type) throw new Error(`Erwartet wird "${r.type}", nicht "${action.type}".`);
      if (!Number.isInteger(action.amount) || action.amount < r.min || action.amount > r.max) {
        throw new Error(`Betrag ${action.amount} liegt außerhalb von ${r.min} bis ${r.max}.`);
      }
      const raiseSize = action.amount - state.currentBet;
      const full = raiseSize >= state.lastRaiseSize;
      paid = pay(seat, action.amount - seat.betThisStreet);
      state.currentBet = action.amount;
      state.lastAggressor = seat.id;
      if (full) state.lastRaiseSize = raiseSize;
      for (const other of state.seats) {
        if (other.id === seat.id || other.status !== 'active') continue;
        if (full) {
          other.hasActed = false;
          other.canRaise = true;
        } else if (other.hasActed) {
          // Unvollständiges All-in: wer schon gehandelt hat, darf nur noch callen oder folden.
          other.hasActed = false;
          other.canRaise = false;
        }
      }
      break;
    }
  }
  seat.hasActed = true;
  events.push({
    type: 'action',
    seat: seat.id,
    action: action.type,
    paid,
    betTo: seat.betThisStreet,
    allIn: seat.status === 'allIn',
  });

  advance(state, seat.id, events);
  return { state, events };
}

const NEXT_STREET: Record<Street, Street | null> = { preflop: 'flop', flop: 'turn', turn: 'river', river: null };

/** Bestimmt den nächsten Spieler oder führt die Hand weiter (nächste Straße, Showdown, Auszahlung). */
function advance(state: GameState, from: number, events: GameEvent[]): void {
  for (;;) {
    if (state.seats.filter(inHand).length === 1) {
      finishHand(state, events, false);
      return;
    }
    const next = nextSeat(state, from, (s) => needsToAct(state, s));
    if (next !== null) {
      state.toAct = next;
      return;
    }
    // Setzrunde beendet.
    const street = NEXT_STREET[state.phase as Street];
    if (!street) {
      finishHand(state, events, true);
      return;
    }
    for (const s of state.seats) {
      s.betThisStreet = 0;
      s.hasActed = false;
      s.canRaise = true;
    }
    state.currentBet = 0;
    state.lastRaiseSize = state.config.bigBlind;
    if (state.phase === 'preflop') state.preflopAggressor = state.lastAggressor;
    state.lastAggressor = null;
    state.deckPos++; // Burn Card
    const count = street === 'flop' ? 3 : 1;
    const cards: Card[] = state.deck.slice(state.deckPos, state.deckPos + count);
    state.deckPos += count;
    state.board.push(...cards);
    state.phase = street;
    events.push({ type: 'streetDealt', street: street as Exclude<Street, 'preflop'>, cards });
    from = state.button;
  }
}

function finishHand(state: GameState, events: GameEvent[], showdown: boolean): void {
  state.toAct = null;

  const refund = uncalledBet(state.seats.map((s) => ({ seat: s.id, totalBet: s.totalBet, folded: s.status === 'folded' || s.status === 'out' })));
  if (refund) {
    const s = state.seats[refund.seat];
    s.totalBet -= refund.amount;
    s.betThisStreet = Math.max(0, s.betThisStreet - refund.amount);
    s.stack += refund.amount;
    if (s.status === 'allIn') s.status = 'active';
    events.push({ type: 'uncalledReturned', seat: s.id, amount: refund.amount });
  }

  const pots = buildPots(state.seats.map((s) => ({ seat: s.id, totalBet: s.totalBet, folded: !inHand(s) })));

  // Reihenfolge links vom Button: für Rest-Chips und für das Aufdecken.
  const order: number[] = [];
  for (let i = 1; i <= state.seats.length; i++) order.push((state.button + i) % state.seats.length);

  const scores = new Map<number, number>();
  if (showdown) {
    const contenders = state.seats.filter(inHand);
    for (const s of contenders) scores.set(s.id, showdownScore(variantOf(state.config), s.holeCards, state.board));
    const first = state.lastAggressor !== null && scores.has(state.lastAggressor) ? state.lastAggressor : order.find((id) => scores.has(id))!;
    const showOrder = [...order.slice(order.indexOf(first)), ...order.slice(0, order.indexOf(first))].filter((id) => scores.has(id));
    state.revealed = showOrder;
    events.push({
      type: 'showdown',
      hands: showOrder.map((id) => ({
        seat: id,
        cards: [...state.seats[id].holeCards],
        score: scores.get(id)!,
        name: describeVariantScore(variantOf(state.config), scores.get(id)!),
      })),
    });
  }

  const results: PotResult[] = [];
  pots.forEach((pot, potIndex) => {
    let winners: number[];
    if (showdown) {
      const best = Math.max(...pot.eligible.map((id) => scores.get(id)!));
      winners = pot.eligible.filter((id) => scores.get(id) === best);
    } else {
      winners = pot.eligible;
    }
    const shares = splitPot(pot.amount, winners, order);
    for (const w of shares) state.seats[w.seat].stack += w.amount;
    results.push({ ...pot, winners: shares });
    events.push({ type: 'potAwarded', potIndex, amount: pot.amount, winners: shares });
  });

  for (const s of state.seats) {
    s.betThisStreet = 0;
    s.totalBet = 0;
  }
  state.currentBet = 0;
  state.lastResult = results;
  state.phase = 'handEnd';
  events.push({ type: 'handEnded', handNumber: state.handNumber });
}

/** Stellt einen Tisch zwischen zwei Händen wieder her (Speicherstand, Replayer). */
export function restoreTable(
  config: TableConfig,
  players: PlayerSetup[],
  button: number,
  handsPlayed: number,
  positions?: { sbPosition: number | null; bigBlindSeat: number | null },
): GameState {
  const state = createGame(config, players, button);
  state.handNumber = handsPlayed;
  if (positions) {
    state.sbPosition = positions.sbPosition;
    state.bigBlindSeat = positions.bigBlindSeat;
  }
  return state;
}
