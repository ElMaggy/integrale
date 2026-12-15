import type { Card } from '../engine/types';
import { PREFLOP_STRENGTH } from './preflopTable';

/** Anteil aller Starthände (nach Kombinationen gewichtet), die stärker sind. 0 = beste Hand, 1 = schlechteste. */
const PERCENTILE: number[][] = (() => {
  const entries: { a: number; b: number; strength: number; combos: number }[] = [];
  for (let a = 0; a < 13; a++)
    for (let b = 0; b < 13; b++) entries.push({ a, b, strength: PREFLOP_STRENGTH[a][b], combos: a === b ? 6 : a > b ? 4 : 12 });
  entries.sort((x, y) => y.strength - x.strength);
  const out = Array.from({ length: 13 }, () => new Array<number>(13).fill(0));
  let seen = 0;
  for (const e of entries) {
    out[e.a][e.b] = (seen + e.combos / 2) / 1326;
    seen += e.combos;
  }
  return out;
})();

export function preflopPercentile(c1: Card, c2: Card): number {
  const r1 = c1 >> 2;
  const r2 = c2 >> 2;
  const hi = r1 > r2 ? r1 : r2;
  const lo = r1 > r2 ? r2 : r1;
  if (hi === lo) return PERCENTILE[hi][hi];
  return (c1 & 3) === (c2 & 3) ? PERCENTILE[hi][lo] : PERCENTILE[lo][hi];
}
