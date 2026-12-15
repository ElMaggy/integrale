import type { Card, Variant } from '../engine/types';
import { deckFor, holeCount, showdownScore } from '../engine/variants';
import { evaluate } from '../engine/evaluator';
import { preflopPercentile } from './preflop';

/**
 * Gewinnchance per Monte-Carlo-Simulation gegen `opponents` Gegner.
 * `rangeTop` begrenzt die Gegnerhände auf die besten x Prozent aller Starthände (1 = beliebige Hand).
 */
export function estimateEquity(hole: readonly Card[], board: readonly Card[], opponents: number, sims: number, rng: () => number, rangeTop = 1, variant: Variant = 'holdem'): number {
  if (variant !== 'holdem') return variantEquity(variant, hole, board, opponents, sims, rng);
  const rest: Card[] = [];
  for (let c = 0; c < 52; c++) if (!hole.includes(c) && !board.includes(c)) rest.push(c);
  const n = rest.length;
  const boardNeed = 5 - board.length;
  const mineCards: Card[] = [hole[0], hole[1], 0, 0, 0, 0, 0];
  const oppCards: Card[] = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < board.length; i++) {
    mineCards[2 + i] = board[i];
    oppCards[2 + i] = board[i];
  }
  let won = 0;
  for (let s = 0; s < sims; s++) {
    let pos = 0;
    const draw = (): Card => {
      const j = pos + Math.floor(rng() * (n - pos));
      const t = rest[pos];
      rest[pos] = rest[j];
      rest[j] = t;
      return rest[pos++];
    };
    // Gegnerhände zuerst (mit Range-Filter), danach das Board.
    const oppStart = pos;
    for (let o = 0; o < opponents; o++) {
      let tries = 0;
      for (;;) {
        const a = draw();
        const b = draw();
        if (rangeTop >= 1 || tries >= 6 || preflopPercentile(a, b) <= rangeTop) break;
        pos -= 2;
        tries++;
      }
    }
    for (let i = 0; i < boardNeed; i++) {
      const c = draw();
      mineCards[2 + board.length + i] = c;
      oppCards[2 + board.length + i] = c;
    }
    const mine = evaluate(mineCards);
    let best = 0;
    let ties = 0;
    for (let o = 0; o < opponents; o++) {
      oppCards[0] = rest[oppStart + 2 * o];
      oppCards[1] = rest[oppStart + 2 * o + 1];
      const v = evaluate(oppCards);
      if (v > best) best = v;
      if (v === mine) ties++;
    }
    if (mine > best) won += 1;
    else if (mine === best) won += 1 / (ties + 1);
  }
  return won / sims;
}

/** Gewinnchance in Short Deck und Omaha: gleiche Simulation, aber mit Kartenstapel, Kartenzahl und Handvergleich der Variante. */
function variantEquity(variant: Variant, hole: readonly Card[], board: readonly Card[], opponents: number, sims: number, rng: () => number): number {
  const rest = deckFor(variant).filter((c) => !hole.includes(c) && !board.includes(c));
  const n = rest.length;
  const perHand = holeCount(variant);
  const fullBoard = [...board, 0, 0, 0, 0, 0].slice(0, 5);
  const opp: Card[] = new Array(perHand).fill(0);
  let won = 0;
  for (let s = 0; s < sims; s++) {
    // Die ersten Karten des Rests zufällig bestimmen: erst die Gegnerhände, dann das Board.
    const need = opponents * perHand + (5 - board.length);
    for (let pos = 0; pos < need; pos++) {
      const j = pos + Math.floor(rng() * (n - pos));
      const tmp = rest[pos];
      rest[pos] = rest[j];
      rest[j] = tmp;
    }
    for (let i = board.length; i < 5; i++) fullBoard[i] = rest[opponents * perHand + i - board.length];
    const mine = showdownScore(variant, hole, fullBoard);
    let best = 0;
    let ties = 0;
    for (let o = 0; o < opponents; o++) {
      for (let k = 0; k < perHand; k++) opp[k] = rest[o * perHand + k];
      const v = showdownScore(variant, opp, fullBoard);
      if (v > best) best = v;
      if (v === mine) ties++;
    }
    if (mine > best) won += 1;
    else if (mine === best) won += 1 / (ties + 1);
  }
  return won / sims;
}
