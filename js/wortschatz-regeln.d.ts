// Typen für js/wortschatz-regeln.js (wird auch vom Cloudflare-Worker importiert).
export interface Feld {
  b: string;
  j: boolean;
  von?: number;
  nr?: number;
}
export interface Lege {
  i: number;
  b: string;
  j?: boolean;
}
export interface SpielerStand {
  name: string;
  punkte: number;
  bank: string[];
  rest?: number;
}
export interface Letzter {
  sitz: number;
  art: 'legen' | 'tauschen' | 'passen' | 'aufgeben';
  punkte: number;
  nr: number;
  woerter?: { wort: string; punkte: number }[];
  jackpot?: boolean;
  felder?: number[];
  anzahl?: number;
}
export interface Spiel {
  brett: (Feld | null)[];
  beutel: string[];
  spieler: SpielerStand[];
  amZug: number;
  nullZuege: number;
  zugNr: number;
  letzter: Letzter | null;
  ende: boolean;
  sieger: number[];
  aufgegeben: boolean[];
}
export interface Pruefung {
  ok: boolean;
  fehler?: string;
  punkte?: number;
}
export interface WortPruefer {
  gueltig(wort: string): boolean;
}
export const GROESSE: number;
export const BANK: number;
export const JOKER: string;
export function neuesSpiel(namen: string[], anfang?: number): Spiel;
export function legen(spiel: Spiel, sitz: number, legung: Lege[], woerterbuch: WortPruefer | null): Pruefung;
export function tauschen(spiel: Spiel, sitz: number, steine: string[]): Pruefung;
export function passen(spiel: Spiel, sitz: number): Pruefung;
export function aufgeben(spiel: Spiel, sitz: number): Pruefung;
export function sicht(spiel: Spiel, sitz: number): unknown;
