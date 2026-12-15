import type { Card } from './types';

export enum HandCategory {
  HighCard = 0,
  Pair = 1,
  TwoPair = 2,
  Trips = 3,
  Straight = 4,
  Flush = 5,
  FullHouse = 6,
  Quads = 7,
  StraightFlush = 8,
}

const B = 13;
const B5 = B ** 5;

function pack(category: number, a = 0, b = 0, c = 0, d = 0, e = 0): number {
  return category * B5 + (((a * B + b) * B + c) * B + d) * B + e;
}

/** Höchste Karte einer Straße in der Rang-Bitmaske, -1 wenn keine. A-2-3-4-5 liefert 3 (die Fünf). */
function straightHigh(mask: number): number {
  for (let hi = 12; hi >= 4; hi--) {
    if (((mask >> (hi - 4)) & 31) === 31) return hi;
  }
  if ((mask & 0x100f) === 0x100f) return 3;
  return -1;
}

const counts = new Uint8Array(13);
const suitCounts = new Uint8Array(4);
const suitMasks = new Uint16Array(4);

/**
 * Bewertet 5 bis 7 Karten. Ergebnis ist eine Vergleichszahl:
 * höher gewinnt, gleich bedeutet geteilter Pot.
 */
export function evaluate(cards: readonly Card[]): number {
  counts.fill(0);
  suitCounts.fill(0);
  suitMasks.fill(0);
  let mask = 0;
  for (let i = 0; i < cards.length; i++) {
    const r = cards[i] >> 2;
    const s = cards[i] & 3;
    counts[r]++;
    suitCounts[s]++;
    suitMasks[s] |= 1 << r;
    mask |= 1 << r;
  }

  let flushMask = 0;
  for (let s = 0; s < 4; s++) if (suitCounts[s] >= 5) flushMask = suitMasks[s];

  if (flushMask) {
    const sf = straightHigh(flushMask);
    if (sf >= 0) return pack(HandCategory.StraightFlush, sf);
  }

  let quad = -1;
  let trip1 = -1;
  let trip2 = -1;
  let pair1 = -1;
  let pair2 = -1;
  for (let r = 12; r >= 0; r--) {
    const c = counts[r];
    if (c === 4) quad = r;
    else if (c === 3) {
      if (trip1 < 0) trip1 = r;
      else if (trip2 < 0) trip2 = r;
    } else if (c === 2) {
      if (pair1 < 0) pair1 = r;
      else if (pair2 < 0) pair2 = r;
    }
  }

  if (quad >= 0) {
    let k = 12;
    while (k === quad || counts[k] === 0) k--;
    return pack(HandCategory.Quads, quad, k);
  }

  if (trip1 >= 0 && (trip2 >= 0 || pair1 >= 0)) {
    return pack(HandCategory.FullHouse, trip1, Math.max(trip2, pair1));
  }

  if (flushMask) {
    const k = [0, 0, 0, 0, 0];
    let n = 0;
    for (let r = 12; r >= 0 && n < 5; r--) if (flushMask & (1 << r)) k[n++] = r;
    return pack(HandCategory.Flush, k[0], k[1], k[2], k[3], k[4]);
  }

  const st = straightHigh(mask);
  if (st >= 0) return pack(HandCategory.Straight, st);

  if (trip1 >= 0) {
    const k = [0, 0];
    let n = 0;
    for (let r = 12; r >= 0 && n < 2; r--) if (counts[r] > 0 && r !== trip1) k[n++] = r;
    return pack(HandCategory.Trips, trip1, k[0], k[1]);
  }

  if (pair1 >= 0 && pair2 >= 0) {
    let k = 12;
    while (k === pair1 || k === pair2 || counts[k] === 0) k--;
    return pack(HandCategory.TwoPair, pair1, pair2, k);
  }

  if (pair1 >= 0) {
    const k = [0, 0, 0];
    let n = 0;
    for (let r = 12; r >= 0 && n < 3; r--) if (counts[r] > 0 && r !== pair1) k[n++] = r;
    return pack(HandCategory.Pair, pair1, k[0], k[1], k[2]);
  }

  const k = [0, 0, 0, 0, 0];
  let n = 0;
  for (let r = 12; r >= 0 && n < 5; r--) if (counts[r] > 0) k[n++] = r;
  return pack(HandCategory.HighCard, k[0], k[1], k[2], k[3], k[4]);
}

export const categoryOf = (score: number): HandCategory => Math.floor(score / B5);

/** Die bis zu fünf Rang-Werte hinter der Kategorie (wichtigster zuerst). */
export function kickersOf(score: number): number[] {
  let rest = score % B5;
  const out = [0, 0, 0, 0, 0];
  for (let i = 4; i >= 0; i--) {
    out[i] = rest % B;
    rest = Math.floor(rest / B);
  }
  return out;
}

/** Die fünf Karten, die die beste Hand bilden (für die Anzeige am Showdown). */
export function bestFive(cards: readonly Card[], score: (cards: readonly Card[]) => number = evaluate): Card[] {
  if (cards.length <= 5) return [...cards];
  const target = score(cards);
  const n = cards.length;
  const pick: Card[] = [0, 0, 0, 0, 0];
  for (let a = 0; a < n - 4; a++)
    for (let b = a + 1; b < n - 3; b++)
      for (let c = b + 1; c < n - 2; c++)
        for (let d = c + 1; d < n - 1; d++)
          for (let e = d + 1; e < n; e++) {
            pick[0] = cards[a];
            pick[1] = cards[b];
            pick[2] = cards[c];
            pick[3] = cards[d];
            pick[4] = cards[e];
            if (score(pick) === target) return [...pick];
          }
  return cards.slice(0, 5);
}

const SINGULAR = ['Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Bube', 'Dame', 'König', 'Ass'];
const PLURAL = ['Zweien', 'Dreien', 'Vieren', 'Fünfen', 'Sechsen', 'Siebenen', 'Achten', 'Neunen', 'Zehnen', 'Buben', 'Damen', 'Könige', 'Asse'];

/** Deutscher Name der Hand, z. B. "Zwei Paare, Asse und Könige". */
export function describeScore(score: number): string {
  const k = kickersOf(score);
  switch (categoryOf(score)) {
    case HandCategory.StraightFlush:
      return k[0] === 12 ? 'Royal Flush' : `Straight Flush bis ${SINGULAR[k[0]]}`;
    case HandCategory.Quads:
      return `Vierling ${PLURAL[k[0]]}`;
    case HandCategory.FullHouse:
      return `Full House, ${PLURAL[k[0]]} über ${PLURAL[k[1]]}`;
    case HandCategory.Flush:
      return `Flush, ${SINGULAR[k[0]]} hoch`;
    case HandCategory.Straight:
      return `Straße bis ${SINGULAR[k[0]]}`;
    case HandCategory.Trips:
      return `Drilling ${PLURAL[k[0]]}`;
    case HandCategory.TwoPair:
      return `Zwei Paare, ${PLURAL[k[0]]} und ${PLURAL[k[1]]}`;
    case HandCategory.Pair:
      return `Ein Paar ${PLURAL[k[0]]}`;
    default:
      return `High Card ${SINGULAR[k[0]]}`;
  }
}

export const describeHand = (cards: readonly Card[]): string => describeScore(evaluate(cards));
