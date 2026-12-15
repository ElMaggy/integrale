/** Karte als Ganzzahl 0..51. Rang = card >> 2 (0 = Zwei … 12 = Ass), Farbe = card & 3. */
export type Card = number;

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export type Phase = 'waiting' | Street | 'handEnd';

/** active = kann noch handeln, allIn = alle Chips gesetzt, folded = ausgestiegen, out = nicht in dieser Hand. */
export type SeatStatus = 'active' | 'allIn' | 'folded' | 'out';

export interface Seat {
  id: number;
  name: string;
  isHuman: boolean;
  stack: number;
  holeCards: Card[];
  /** Einsatz in der laufenden Setzrunde. */
  betThisStreet: number;
  /** Einsatz in der gesamten Hand. */
  totalBet: number;
  status: SeatStatus;
  /** Hat in dieser Setzrunde seit der letzten Erhöhung gehandelt. */
  hasActed: boolean;
  /** Darf erhöhen (false nach unvollständigem All-in eines Gegners). */
  canRaise: boolean;
}

export interface TableConfig {
  smallBlind: number;
  bigBlind: number;
  /** Turnier-Regel: Button und Blinds folgen festen Positionen, auch über leere Sitze ("Dead Button"). */
  deadButton?: boolean;
  /** Spielvariante; fehlt = Texas Hold'em. */
  variant?: Variant;
}

/** holdem = No-Limit Texas Hold'em, shortdeck = Short Deck (6+), omaha = Pot-Limit Omaha. */
export type Variant = 'holdem' | 'shortdeck' | 'omaha';

export interface Pot {
  amount: number;
  /** Sitz-IDs, die diesen Pot gewinnen können. */
  eligible: number[];
}

export interface PotResult extends Pot {
  winners: { seat: number; amount: number }[];
}

export interface GameState {
  config: TableConfig;
  seats: Seat[];
  /** Sitz-Index des Dealer-Buttons. */
  button: number;
  /** Sitz, der in dieser Hand den Small Blind gesetzt hat; null bei "totem" Small Blind. */
  smallBlindSeat: number | null;
  bigBlindSeat: number | null;
  /** Small-Blind-Position als Sitz, auch wenn dort niemand mehr sitzt (für die Dead-Button-Regel). */
  sbPosition: number | null;
  deck: Card[];
  deckPos: number;
  board: Card[];
  phase: Phase;
  /** Höchster Einsatz der laufenden Setzrunde. */
  currentBet: number;
  /** Größe der letzten vollen Erhöhung (bestimmt das Mindest-Raise). */
  lastRaiseSize: number;
  lastAggressor: number | null;
  /** Letzter Erhöher vor dem Flop (für Continuation Bets). */
  preflopAggressor: number | null;
  /** Sitz-Index des Spielers am Zug, null wenn niemand handeln muss. */
  toAct: number | null;
  handNumber: number;
  seed: number;
  /** Ergebnis der letzten abgeschlossenen Hand. */
  lastResult: PotResult[] | null;
  /** Sitze, deren Karten am Showdown aufgedeckt wurden. */
  revealed: number[];
}

export type Action =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  /** amount = Gesamteinsatz in dieser Setzrunde ("setzen/erhöhen auf"). */
  | { type: 'bet'; amount: number }
  | { type: 'raise'; amount: number };

export interface LegalActions {
  seat: number;
  canFold: boolean;
  canCheck: boolean;
  /** Zu zahlender Betrag für einen Call (0 wenn Check möglich); bereits auf den Stack begrenzt. */
  callAmount: number;
  /** null, wenn weder Bet noch Raise erlaubt ist. */
  raise: { type: 'bet' | 'raise'; min: number; max: number } | null;
}

export type GameEvent =
  | { type: 'handStarted'; handNumber: number; button: number; smallBlindSeat: number | null; bigBlindSeat: number }
  | { type: 'blindPosted'; seat: number; amount: number; kind: 'small' | 'big' }
  | { type: 'holeCardsDealt'; seats: number[] }
  | { type: 'action'; seat: number; action: Action['type']; /** eingezahlte Chips */ paid: number; /** Einsatz der Runde danach */ betTo: number; allIn: boolean }
  | { type: 'streetDealt'; street: Exclude<Street, 'preflop'>; cards: Card[] }
  | { type: 'uncalledReturned'; seat: number; amount: number }
  | { type: 'showdown'; hands: { seat: number; cards: Card[]; score: number; name: string }[] }
  | { type: 'potAwarded'; potIndex: number; amount: number; winners: { seat: number; amount: number }[] }
  | { type: 'handEnded'; handNumber: number };

export interface StepResult {
  state: GameState;
  events: GameEvent[];
}
