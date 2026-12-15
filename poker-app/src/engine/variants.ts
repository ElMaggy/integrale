import { freshDeck, rankOf } from './cards';
import { HandCategory, bestFive, categoryOf, describeScore, evaluate } from './evaluator';
import type { Card, TableConfig, Variant } from './types';

export const variantOf = (config: Pick<TableConfig, 'variant'>): Variant => config.variant ?? 'holdem';

/** Anzahl der eigenen Karten. */
export const holeCount = (variant: Variant): number => (variant === 'omaha' ? 4 : 2);

/** Kartenstapel der Variante: Short Deck spielt ohne Zwei bis Fünf (36 Karten). */
export function deckFor(variant: Variant): Card[] {
  const deck = freshDeck();
  return variant === 'shortdeck' ? deck.filter((c) => rankOf(c) >= 4) : deck;
}

const B = 13;
const B4 = B ** 4;
const B5 = B ** 5;
// Im Short Deck schlägt der Flush das Full House: In der Vergleichszahl tauschen die beiden ihre Plätze.
const SHORT_FULL_HOUSE = 5;
const SHORT_FLUSH = 6;
/** Ass, Sechs, Sieben, Acht, Neun: die niedrigste Straße im Short Deck. */
const SHORT_WHEEL = (1 << 12) | (1 << 4) | (1 << 5) | (1 << 6) | (1 << 7);

function shortStraightHigh(mask: number): number {
  for (let hi = 12; hi >= 8; hi--) {
    if (((mask >> (hi - 4)) & 31) === 31) return hi;
  }
  return (mask & SHORT_WHEEL) === SHORT_WHEEL ? 7 : -1;
}

/** Bewertet 5 bis 7 Karten nach Short-Deck-Regeln (Flush über Full House, A-6-7-8-9 als Straße). */
export function evaluateShort(cards: readonly Card[]): number {
  let mask = 0;
  const suitMasks = [0, 0, 0, 0];
  const suitCounts = [0, 0, 0, 0];
  for (const c of cards) {
    mask |= 1 << (c >> 2);
    suitMasks[c & 3] |= 1 << (c >> 2);
    suitCounts[c & 3]++;
  }
  const flushSuit = suitCounts.findIndex((n) => n >= 5);
  if (flushSuit >= 0) {
    const high = shortStraightHigh(suitMasks[flushSuit]);
    if (high >= 0) return HandCategory.StraightFlush * B5 + high * B4;
  }
  const base = evaluate(cards);
  const category = categoryOf(base);
  if (category === HandCategory.Quads) return base;
  if (flushSuit >= 0) {
    let kickers = 0;
    let n = 0;
    for (let r = 12; r >= 0 && n < 5; r--) {
      if (suitMasks[flushSuit] & (1 << r)) {
        kickers = kickers * B + r;
        n++;
      }
    }
    return SHORT_FLUSH * B5 + kickers;
  }
  if (category === HandCategory.FullHouse) return SHORT_FULL_HOUSE * B5 + (base % B5);
  const high = shortStraightHigh(mask);
  if (high >= 0) return HandCategory.Straight * B5 + high * B4;
  return base;
}

/** Short-Deck-Vergleichszahl in die übliche Kategorien-Nummerierung zurückführen (für Namen und Erfolge). */
function shortToStandard(score: number): number {
  const category = Math.floor(score / B5);
  if (category === SHORT_FLUSH) return HandCategory.Flush * B5 + (score % B5);
  if (category === SHORT_FULL_HOUSE) return HandCategory.FullHouse * B5 + (score % B5);
  return score;
}

const five: Card[] = [0, 0, 0, 0, 0];

/** Omaha: genau zwei der vier eigenen Karten und genau drei Tischkarten. Liefert Vergleichszahl und die fünf Karten. */
function omahaBest(hole: readonly Card[], board: readonly Card[]): { score: number; cards: Card[] } {
  let best = -1;
  let bestCards: Card[] = [];
  const n = board.length;
  for (let a = 0; a < hole.length - 1; a++)
    for (let b = a + 1; b < hole.length; b++) {
      five[0] = hole[a];
      five[1] = hole[b];
      for (let x = 0; x < n - 2; x++)
        for (let y = x + 1; y < n - 1; y++)
          for (let z = y + 1; z < n; z++) {
            five[2] = board[x];
            five[3] = board[y];
            five[4] = board[z];
            const v = evaluate(five);
            if (v > best) {
              best = v;
              bestCards = [...five];
            }
          }
    }
  return { score: best, cards: bestCards };
}

/** Vergleichszahl einer Hand am Showdown (höher gewinnt). Braucht mindestens drei Tischkarten. */
export function showdownScore(variant: Variant, hole: readonly Card[], board: readonly Card[]): number {
  if (variant === 'omaha') return omahaBest(hole, board).score;
  const cards = [...hole, ...board];
  return variant === 'shortdeck' ? evaluateShort(cards) : evaluate(cards);
}

/** Die fünf Karten, die die Hand bilden. */
export function bestCards(variant: Variant, hole: readonly Card[], board: readonly Card[]): Card[] {
  if (variant === 'omaha') return omahaBest(hole, board).cards;
  const cards = [...hole, ...board];
  return variant === 'shortdeck' ? bestFive(cards, evaluateShort) : bestFive(cards);
}

/** Deutscher Name einer Vergleichszahl der Variante. */
export const describeVariantScore = (variant: Variant, score: number): string =>
  describeScore(variant === 'shortdeck' ? shortToStandard(score) : score);

/** Deutscher Name der Hand aus eigenen Karten und Tischkarten. */
export const describeVariantHand = (variant: Variant, hole: readonly Card[], board: readonly Card[]): string =>
  describeVariantScore(variant, showdownScore(variant, hole, board));

/** Übliche Kategorie einer Vergleichszahl, unabhängig von der Variante. */
export const standardCategory = (variant: Variant, score: number): HandCategory =>
  categoryOf(variant === 'shortdeck' ? shortToStandard(score) : score);
