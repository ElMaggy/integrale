import { applyAction, restoreTable, startHand } from '../engine';
import type { Action, Card, GameState, TableConfig } from '../engine';
import type { PlayerStats } from '../ai/opponentModel';
import type { Difficulty, StyleId } from '../ai/profiles';
import { readWallet, writeWallet, WALLET_START, WALLET_REFILL_BELOW } from './wallet';

const VERSION = 1;
/** Bankroll = gemeinsames integrale-Guthaben. */
export const START_BANKROLL = WALLET_START;
export const REFILL_BELOW = WALLET_REFILL_BELOW;
export const HISTORY_LIMIT = 200;

export interface Profile {
  bankroll: number;
  handsPlayed: number;
  handsWon: number;
  /** Summe aller Gewinne und Verluste in Big Blinds. */
  netBB: number;
  biggestPot: number;
  refills: number;
  /** Hände, für die die folgenden Zähler geführt wurden (ab Version 1.1). */
  tracked: number;
  vpip: number;
  pfr: number;
  bets: number;
  calls: number;
  showdowns: number;
  showdownsWon: number;
  /** Vergleichszahl der besten am Showdown gezeigten Hand, 0 = noch keine. */
  bestHand: number;
  tournaments: number;
  tournamentWins: number;
  /** Die letzten 50 Platzierungen als [Platz, Teilnehmer]. */
  tournamentPlaces: [number, number][];
  /** Turniere mit Preisgeld. */
  tournamentCashes: number;
  /** Freigeschaltete Erfolge: Kennung -> Zeitpunkt. */
  achievements: Record<string, number>;
  /** Gewonnene Hände in Folge. */
  streak: number;
  /** Stand der täglichen Herausforderung. */
  daily: { day: string; progress: number; done: boolean } | null;
  /** Geschaffte tägliche Herausforderungen. */
  dailyDone: number;
  /** Pokerschule: abgeschlossene Kapitel (für die Erfolge). */
  schoolChapters: number;
}

export interface GameOptionsData {
  opponents: number;
  difficulty: Difficulty;
  bigBlind: number;
  buyInBB: number;
  /** 'cash' = Cash Game, 'sng' = Sit & Go-Turnier. Fehlt bei alten Speicherständen (= cash). */
  mode?: 'cash' | 'sng';
  /** Spielvariante im Cash Game; fehlt = Texas Hold'em. */
  variant?: 'holdem' | 'shortdeck' | 'omaha';
}

export interface SessionData {
  options: GameOptionsData;
  seats: { name: string; stack: number; isHuman: boolean }[];
  styles: (StyleId | null)[];
  button: number;
  handsPlayed: number;
  stats: PlayerStats[];
  /** Blind-Positionen der letzten Hand (nur für die Dead-Button-Regel im Turnier nötig). */
  positions?: { sbPosition: number | null; bigBlindSeat: number | null };
}

/** Eine gespielte Hand: Ausgangslage, Seed und Aktionen genügen, um sie exakt nachzuspielen. */
export interface HandRecord {
  handNumber: number;
  time: number;
  seed: number;
  config: TableConfig;
  button: number;
  /** Blind-Positionen der Vorhand (Dead-Button-Regel). */
  positions?: { sbPosition: number | null; bigBlindSeat: number | null };
  players: { name: string; stack: number; isHuman: boolean }[];
  actions: Action[];
  // Zusammenfassung für die Liste:
  lines: string[];
  humanCards: Card[];
  board: Card[];
  humanNet: number;
  /** true bei Turnierhänden (Chips sind dann keine Bankroll-Chips). */
  tournament?: boolean;
}

export const defaultProfile = (): Profile => ({
  bankroll: START_BANKROLL,
  handsPlayed: 0,
  handsWon: 0,
  netBB: 0,
  biggestPot: 0,
  refills: 0,
  tracked: 0,
  vpip: 0,
  pfr: 0,
  bets: 0,
  calls: 0,
  showdowns: 0,
  showdownsWon: 0,
  bestHand: 0,
  tournaments: 0,
  tournamentWins: 0,
  tournamentCashes: 0,
  achievements: {},
  streak: 0,
  daily: null,
  dailyDone: 0,
  schoolChapters: 0,
  tournamentPlaces: [],
});

function read<T>(key: string): T | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
    return raw && raw.version === VERSION ? (raw.data as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, data: unknown): void {
  try {
    if (data === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ version: VERSION, data }));
  } catch {
    // Speicher voll oder gesperrt: Das Spiel läuft ohne Speicherstand weiter.
  }
}

export const loadProfile = (): Profile => ({ ...defaultProfile(), ...(read<Profile>('poker.profile') ?? {}), bankroll: readWallet() });
export const saveProfile = (p: Profile) => {
  write('poker.profile', p);
  writeWallet(p.bankroll);
};
export const loadSession = () => read<SessionData>('poker.session');
export const saveSession = (s: SessionData | null) => write('poker.session', s);
export const loadHistory = (): HandRecord[] => read<HandRecord[]>('poker.history') ?? [];
export const saveHistory = (h: HandRecord[]) => write('poker.history', h.slice(-HISTORY_LIMIT));

/** Spielt eine gespeicherte Hand über die Engine nach und liefert den Endzustand. */
export function replayHand(record: HandRecord): GameState {
  let state = restoreTable(record.config, record.players, record.button, record.handNumber - 1, record.positions);
  state = startHand(state, record.seed).state;
  for (const action of record.actions) state = applyAction(state, action).state;
  return state;
}

export interface ExportFile {
  app: 'poker-website';
  version: number;
  exportedAt: string;
  profile: Profile;
  history: HandRecord[];
  settings: unknown;
  /** Fortschritt der Pokerschule (fehlt in älteren Exportdateien). */
  school?: unknown;
}

export function buildExport(): ExportFile {
  let settings: unknown = null;
  try {
    settings = JSON.parse(localStorage.getItem('poker.settings') ?? 'null');
  } catch {
    settings = null;
  }
  let school: unknown = null;
  try {
    school = JSON.parse(localStorage.getItem('poker.school') ?? 'null');
  } catch {
    school = null;
  }
  return { app: 'poker-website', version: VERSION, exportedAt: new Date().toISOString(), profile: loadProfile(), history: loadHistory(), settings, school };
}

/** Übernimmt eine Exportdatei. Wirft einen Fehler, wenn die Datei nicht passt. */
export function applyImport(text: string): void {
  const data = JSON.parse(text) as Partial<ExportFile>;
  if (data.app !== 'poker-website' || data.version !== VERSION || !data.profile || typeof data.profile.bankroll !== 'number' || !Array.isArray(data.history)) {
    throw new Error('Das ist keine gültige Exportdatei dieser Seite.');
  }
  saveProfile({ ...defaultProfile(), ...data.profile });
  saveHistory(data.history);
  saveSession(null);
  if (data.settings || data.school) {
    try {
      if (data.school) localStorage.setItem('poker.school', JSON.stringify(data.school));
      if (data.settings) localStorage.setItem('poker.settings', JSON.stringify(data.settings));
    } catch {
      // ignorieren
    }
  }
}

export function resetAll(): void {
  for (const key of ['poker.profile', 'poker.session', 'poker.history', 'poker.settings', 'poker.school']) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignorieren
    }
  }
}
