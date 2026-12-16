// Typen für js/schiffe-regeln.js (wird auch vom Cloudflare-Worker importiert).
export interface Schiff {
  x: number;
  y: number;
  laenge: number;
  quer: boolean;
}
export interface Brett {
  schiffe: Schiff[];
  schuesse: number[];
}
export interface Regeln {
  abstand: boolean;
  nochmal: boolean;
}
export interface Sicht {
  schuesse: number[];
  versenkt: ((Schiff & { versenkt: boolean }) | null)[];
}
export interface SchussErgebnis {
  ergebnis: 'wasser' | 'treffer' | 'versenkt' | 'ungueltig';
  schiff?: number;
  ende: boolean;
}
export const GROESSE: number;
export const SPALTEN: string;
export const FLOTTE: { name: string; laenge: number }[];
export const STANDARD_REGELN: Regeln;
export function felder(s: Schiff): [number, number][];
export function imFeld(x: unknown, y: unknown): boolean;
export function rand(s: Schiff): number[];
export function passt(s: Schiff, andere: Schiff[], abstand: boolean): boolean;
export function flotteGueltig(schiffe: unknown, abstand: boolean): schiffe is Schiff[];
export function flotteSauber(schiffe: Schiff[]): Schiff[];
export function zufallsFlotte(zufall: (n: number) => number, abstand: boolean): Schiff[];
export function neuesBrett(schiffe: Schiff[]): Brett;
export function schiffIndexAn(brett: Brett, x: number, y: number): number;
export function istVersenkt(brett: Brett, i: number): boolean;
export function alleVersenkt(brett: Brett): boolean;
export function schiessen(brett: Brett, x: number, y: number): SchussErgebnis;
export function naechsterAmZug(amZug: number, ergebnis: string, regeln: Regeln): number;
export function sicht(brett: Brett, offen?: boolean): Sicht;
export function uebrig(s: Sicht | Brett): number;
export function sicherFrei(s: Sicht, regeln: Regeln): Set<number>;
export function feldName(x: number, y: number): string;
