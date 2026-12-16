// Nachrichten zwischen Browser und Server. Wird von beiden Seiten importiert.
import type { Action, GameEvent, PlayerView } from '../engine';
import type { DecisionInput } from '../ai/strategy';
import type { Difficulty } from '../ai/profiles';

export interface Identity {
  id: string;
  name: string;
  /** 0 bis 999, angezeigt dreistellig. */
  tag: number;
}

export const formatTag = (tag: number): string => String(tag).padStart(3, '0');
export const formatName = (p: { name: string; tag: number }): string => `${p.name}#${formatTag(p.tag)}`;

export interface TableSettings {
  /** Plätze am Tisch (Menschen plus Bots), 2 bis 9. */
  seats: number;
  difficulty: Difficulty;
  bigBlind: number;
  buyInBB: number;
}

export interface Member {
  id: string;
  label: string;
  connected: boolean;
  host: boolean;
  /** Sitzt am Tisch (false = wartet auf die nächste Hand). */
  seated: boolean;
}

export interface LobbyState {
  code: string;
  settings: TableSettings;
  members: Member[];
  started: boolean;
}

export interface GameUpdate {
  /** Laufende Nummer des Spielstands; Spielzüge müssen sie zurückschicken. */
  seq: number;
  events: GameEvent[];
  view: PlayerView;
  /** Kleine Zeile je Sitz, z. B. Spielstil eines Bots oder "setzt aus". */
  seatLabels: (string | null)[];
  /** Verbleibende Bedenkzeit des Spielers am Zug in Millisekunden, null wenn niemand am Zug ist. */
  turnMs: number | null;
  /** true bei komplettem Stand nach (Wieder-)Verbindung: Anzeige ohne Animation übernehmen. */
  snapshot: boolean;
  sittingOut: boolean;
}

/** Chatnachricht an einem Online-Tisch. */
export interface ChatMessage {
  id: string;
  /** Spieler-ID des Absenders (um eigene Nachrichten zu erkennen). */
  from: string;
  /** Name#123 des Absenders. */
  label: string;
  text: string;
  /** Zeitpunkt in Millisekunden. */
  time: number;
}
export const CHAT_MAX_LENGTH = 200;

export const REACTIONS = ['Gut gespielt', 'Puh', 'Glück gehabt', 'Schöne Hand', 'Autsch', 'Danke'];
/** Dieselben Kurzreaktionen auf Englisch (gleiche Reihenfolge). */
export const REACTIONS_EN = ['Well played', 'Phew', 'Got lucky', 'Nice hand', 'Ouch', 'Thanks'];

export type ClientMessage =
  | { type: 'hello'; id?: string; token?: string }
  | { type: 'register'; name: string }
  | { type: 'rename'; name: string }
  | { type: 'createTable'; settings: TableSettings }
  | { type: 'joinTable'; code: string }
  | { type: 'updateSettings'; settings: TableSettings }
  | { type: 'invite'; target: string }
  | { type: 'kick'; id: string }
  | { type: 'start' }
  | { type: 'leaveTable' }
  | { type: 'endTable' }
  | { type: 'action'; seq: number; action: Action }
  | { type: 'rebuy' }
  | { type: 'sitIn' }
  | { type: 'reaction'; reaction: number }
  | { type: 'chat'; text: string }
  /** Eigene Chatnachricht für alle löschen. */
  | { type: 'chatDelete'; id: string }
  /** Antwort auf eine Bot-Anfrage des Servers (nur wenn der Server die Bots auf einem Gerät rechnen lässt). */
  | { type: 'botAction'; id: number; action: Action }
  /** Lebenszeichen; der Server antwortet mit "pong". */
  | { type: 'ping' };

export type ServerMessage =
  | { type: 'welcome'; identity: Identity | null; tableCode: string | null }
  | { type: 'identity'; identity: Identity; token: string | null }
  | { type: 'error'; message: string }
  | { type: 'info'; message: string }
  | { type: 'invite'; from: string; code: string }
  | { type: 'lobby'; lobby: LobbyState }
  | { type: 'game'; update: GameUpdate }
  | { type: 'reaction'; seat: number; reaction: number }
  /** Alle gemerkten Chatnachrichten des Tisches (beim Betreten oder Wiederverbinden). */
  | { type: 'chatHistory'; messages: ChatMessage[] }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'chatDeleted'; id: string }
  /** Spruch eines Bots: Nummer aus der gemeinsamen Spruchliste. */
  | { type: 'saying'; seat: number; saying: number }
  | { type: 'left'; reason: string }
  /** Bitte an diesen Browser, den Zug eines Bots zu berechnen und als "botAction" zurückzuschicken. */
  | { type: 'botTurn'; id: number; input: DecisionInput }
  | { type: 'pong' };
