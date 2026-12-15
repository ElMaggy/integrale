import { describe, expect, it } from 'vitest';
import { bestFive, categoryOf, describeHand, evaluate, HandCategory, parseCards, createRng, freshDeck, rankOf, suitOf } from '../../src/engine';
import type { Card } from '../../src/engine';

const ev = (text: string) => evaluate(parseCards(text));

describe('Handbewertung: Kategorien', () => {
  const cases: [string, HandCategory, string][] = [
    ['As Ks Qs Js Ts 2d 3c', HandCategory.StraightFlush, 'Royal Flush'],
    ['5h 4h 3h 2h Ah Kd Kc', HandCategory.StraightFlush, 'Straight Flush bis Fünf'],
    ['9c 9d 9h 9s Kd 2c 3c', HandCategory.Quads, 'Vierling Neunen'],
    ['Kc Kd Kh 2s 2d 7c 8c', HandCategory.FullHouse, 'Full House, Könige über Zweien'],
    ['Ah Jh 9h 4h 2h Kd Kc', HandCategory.Flush, 'Flush, Ass hoch'],
    ['9c 8d 7h 6s 5d Ac Ad', HandCategory.Straight, 'Straße bis Neun'],
    ['Ac 2d 3h 4s 5d Kc Qd', HandCategory.Straight, 'Straße bis Fünf'],
    ['7c 7d 7h Ks 2d 9c 4c', HandCategory.Trips, 'Drilling Siebenen'],
    ['Ac Ad Kh Ks 2d 9c 4c', HandCategory.TwoPair, 'Zwei Paare, Asse und Könige'],
    ['Jc Jd 3h Ks 2d 9c 4c', HandCategory.Pair, 'Ein Paar Buben'],
    ['Ac Jd 3h Ks 2d 9c 4c', HandCategory.HighCard, 'High Card Ass'],
  ];
  for (const [cards, category, name] of cases) {
    it(name, () => {
      expect(categoryOf(ev(cards))).toBe(category);
      expect(describeHand(parseCards(cards))).toBe(name);
    });
  }
});

describe('Handbewertung: Vergleiche', () => {
  it('Kicker entscheidet beim Paar', () => {
    expect(ev('Ac Ad Kh 7s 2d 9c 4c')).toBeGreaterThan(ev('Ah As Qh 7d 2c 9d 4d'));
  });
  it('gleiche Hand in anderen Farben ist ein Split', () => {
    expect(ev('Ac Kd 9h 7s 2d Qc 4c')).toBe(ev('Ad Kh 9s 7c 2h Qd 4s'));
  });
  it('Board spielt: beide Spieler teilen', () => {
    const board = 'As Ks Qs Js Ts';
    expect(ev(`${board} 2d 3c`)).toBe(ev(`${board} 9h 9d`));
  });
  it('kleine Straße verliert gegen Straße bis Sechs', () => {
    expect(ev('2c 3d 4h 5s 6d Kc Qd')).toBeGreaterThan(ev('Ac 2d 3h 4s 5d Kc Qd'));
  });
  it('drei Paare: bestes Paar-Duo plus höchster Kicker', () => {
    expect(ev('Ac Ad Kh Ks Qd Qc 2c')).toBe(ev('Ah As Kc Kd Qh 3c 2d'));
  });
  it('zwei Drillinge ergeben ein Full House', () => {
    expect(categoryOf(ev('Ac Ad Ah Ks Kd Kc 2c'))).toBe(HandCategory.FullHouse);
    expect(ev('Ac Ad Ah Ks Kd Kc 2c')).toBe(ev('Ac Ad Ah Ks Kd 3c 2c'));
  });
  it('Flush schlägt Straße, Full House schlägt Flush', () => {
    expect(ev('Ah Jh 9h 4h 2h Kd Kc')).toBeGreaterThan(ev('9c 8d 7h 6s 5d Ac Ad'));
    expect(ev('Kc Kd Kh 2s 2d 7c 8c')).toBeGreaterThan(ev('Ah Jh 9h 4h 2h Kd Kc'));
  });
  it('bestFive liefert fünf Karten mit gleicher Wertung', () => {
    const cards = parseCards('Ac Ad Kh Ks 2d 9c 4c');
    const five = bestFive(cards);
    expect(five).toHaveLength(5);
    expect(evaluate(five)).toBe(evaluate(cards));
  });
});

/** Unabhängige, bewusst einfache Bewertung von genau fünf Karten als Gegenprobe. */
function naive5(cards: Card[]): number[] {
  const ranks = cards.map(rankOf).sort((a, b) => b - a);
  const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]));
  const uniq = [...new Set(ranks)];
  let straightHigh = -1;
  if (uniq.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks.join(',') === '12,3,2,1,0') straightHigh = 3;
  }
  const groups = uniq
    .map((r) => ({ r, n: ranks.filter((x) => x === r).length }))
    .sort((a, b) => b.n - a.n || b.r - a.r);
  const shape = groups.map((g) => g.n).join('');
  const order = groups.map((g) => g.r);
  if (flush && straightHigh >= 0) return [8, straightHigh];
  if (shape === '41') return [7, ...order];
  if (shape === '32') return [6, ...order];
  if (flush) return [5, ...ranks];
  if (straightHigh >= 0) return [4, straightHigh];
  if (shape === '311') return [3, ...order];
  if (shape === '221') return [2, ...order];
  if (shape === '2111') return [1, ...order];
  return [0, ...ranks];
}
const cmp = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
};
function naive7(cards: Card[]): number[] {
  let best: number[] | null = null;
  for (let i = 0; i < 7; i++)
    for (let j = i + 1; j < 7; j++) {
      const five = cards.filter((_, k) => k !== i && k !== j);
      const v = naive5(five);
      if (!best || cmp(v, best) > 0) best = v;
    }
  return best!;
}

describe('Handbewertung: Gegenprobe', () => {
  it('stimmt auf 20.000 zufälligen Paarungen mit der Brute-Force-Bewertung überein', () => {
    const rng = createRng(12345);
    for (let n = 0; n < 20000; n++) {
      const deck = freshDeck();
      for (let i = 0; i < 14; i++) {
        const j = i + Math.floor(rng() * (52 - i));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const a = deck.slice(0, 7);
      const b = deck.slice(7, 14);
      const fast = Math.sign(evaluate(a) - evaluate(b));
      const slow = cmp(naive7(a), naive7(b));
      if (fast !== slow) throw new Error(`Abweichung bei ${a} gegen ${b}`);
      expect(categoryOf(evaluate(a))).toBe(naive7(a)[0]);
    }
  });

  it('schafft mindestens 500.000 Bewertungen pro Sekunde', () => {
    const rng = createRng(7);
    const hands: Card[][] = [];
    for (let n = 0; n < 1000; n++) {
      const deck = freshDeck();
      for (let i = 0; i < 7; i++) {
        const j = i + Math.floor(rng() * (52 - i));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      hands.push(deck.slice(0, 7));
    }
    const t0 = performance.now();
    let sum = 0;
    for (let rep = 0; rep < 300; rep++) for (const h of hands) sum += evaluate(h);
    const perSecond = 300000 / ((performance.now() - t0) / 1000);
    expect(sum).toBeGreaterThan(0);
    expect(perSecond).toBeGreaterThan(500000);
  });
});
