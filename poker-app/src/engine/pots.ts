import type { Pot } from './types';

export interface Contribution {
  seat: number;
  totalBet: number;
  folded: boolean;
}

/**
 * Nicht gecallter Überschuss: Hat genau ein Spieler mehr gesetzt als alle anderen,
 * bekommt er die Differenz zum zweithöchsten Einsatz zurück.
 */
export function uncalledBet(contribs: readonly Contribution[]): { seat: number; amount: number } | null {
  let top: Contribution | null = null;
  let second = 0;
  for (const c of contribs) {
    if (!top || c.totalBet > top.totalBet) {
      if (top) second = Math.max(second, top.totalBet);
      top = c;
    } else {
      second = Math.max(second, c.totalBet);
    }
  }
  if (!top || top.folded || top.totalBet <= second) return null;
  return { seat: top.seat, amount: top.totalBet - second };
}

/**
 * Bildet Haupt- und Side Pots aus den Gesamteinsätzen (nach Rückgabe des nicht gecallten Überschusses).
 * Gefoldete Spieler zahlen ein, können aber nichts gewinnen.
 */
export function buildPots(contribs: readonly Contribution[]): Pot[] {
  const levels = [...new Set(contribs.filter((c) => !c.folded && c.totalBet > 0).map((c) => c.totalBet))].sort(
    (a, b) => a - b,
  );
  const pots: Pot[] = [];
  let prev = 0;
  for (const level of levels) {
    let amount = 0;
    for (const c of contribs) amount += Math.min(c.totalBet, level) - Math.min(c.totalBet, prev);
    const eligible = contribs.filter((c) => !c.folded && c.totalBet >= level).map((c) => c.seat);
    const last = pots[pots.length - 1];
    if (last && last.eligible.length === eligible.length && last.eligible.every((s, i) => s === eligible[i])) {
      last.amount += amount;
    } else if (amount > 0) {
      pots.push({ amount, eligible });
    }
    prev = level;
  }
  // Sicherheitsnetz: Einsätze gefoldeter Spieler oberhalb der höchsten Stufe gehen in den letzten Pot.
  let rest = 0;
  for (const c of contribs) rest += Math.max(0, c.totalBet - prev);
  if (rest > 0 && pots.length > 0) pots[pots.length - 1].amount += rest;
  return pots;
}

/**
 * Teilt einen Pot unter den Gewinnern. Unteilbare Rest-Chips gehen einzeln
 * an die Gewinner in der Reihenfolge von `order` (erster Platz links vom Button zuerst).
 */
export function splitPot(amount: number, winners: readonly number[], order: readonly number[]): { seat: number; amount: number }[] {
  const share = Math.floor(amount / winners.length);
  let odd = amount - share * winners.length;
  const sorted = [...winners].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return sorted.map((seat) => {
    const extra = odd > 0 ? 1 : 0;
    odd -= extra;
    return { seat, amount: share + extra };
  });
}
