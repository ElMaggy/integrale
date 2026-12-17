// Typen für js/sudoku-logic.js (wird auch vom Cloudflare-Worker importiert).
export interface Kaefig {
  z: number[];
  s: number;
}
export interface Raetsel {
  v: string;
  s: string;
  regionen: number[];
  kaefige?: Kaefig[];
  rel?: [number, number, string][];
  par?: number[];
  vorgaben: number[];
  loesung: number[];
}
export interface Variante {
  id: string;
  name: string;
  kurz: string;
  n: number;
}
export interface Modell {
  n: number;
  rows: number;
  cols: number;
  aktiv: number[];
  peers: Int16Array[];
  start: Uint32Array;
}
export const VARIANTEN: Variante[];
export const STUFEN: { id: string; name: string }[];
export function variante(id: string): Variante;
export function modell(p: Raetsel): Modell;
export function raetselPruefen(p: unknown): boolean;
export function hinweisFinden(p: Raetsel, m: Modell, werte: number[], bevorzugt?: number): { i: number; w: number; text: string } | null;
