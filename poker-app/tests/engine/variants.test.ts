import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { applyAction, bestCards, canStartHand, createGame, deckFor, describeVariantHand, evaluateShort, getLegalActions, getPlayerView, showdownScore, startHand, totalChips } from '../../src/engine';
import type { Action, GameState, Variant } from '../../src/engine';
import { parseCards, rankOf } from '../../src/engine/cards';
import { lineup } from '../../src/ai/profiles';
import { decide } from '../../src/ai/strategy';
import { createRng } from '../../src/engine/rng';

const short = (text: string) => evaluateShort(parseCards(text));

describe('Short Deck', () => {
  it('36 Karten ohne Zwei bis Fünf', () => {
    const deck = deckFor('shortdeck');
    expect(deck).toHaveLength(36);
    expect(Math.min(...deck.map(rankOf))).toBe(4);
    expect(deckFor('holdem')).toHaveLength(52);
  });

  it('Rangfolge: Flush schlägt Full House, sonst wie gewohnt', () => {
    const order = [
      short('Ah Kd 9c 8s 6d'), // High Card
      short('Ah Ad 9c 8s 6d'), // Paar
      short('Ah Ad 9c 9s 6d'), // Zwei Paare
      short('Ah Ad Ac 9s 6d'), // Drilling
      short('Th 9d 8c 7s 6d'), // Straße
      short('Ah Ad Ac 9s 9d'), // Full House
      short('Ah Jh 9h 8h 6h'), // Flush
      short('Ah Ad Ac As 6d'), // Vierling
      short('Th 9h 8h 7h 6h'), // Straight Flush
    ];
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1]);
  });

  it('A-6-7-8-9 ist die niedrigste Straße, auch als Straight Flush', () => {
    expect(describeVariantHand('shortdeck', parseCards('Ah 6d'), parseCards('7c 8s 9d Kh Qc'))).toBe('Straße bis Neun');
    expect(short('Ah 6d 7c 8s 9d')).toBeLessThan(short('Th 6d 7c 8s 9d'));
    expect(short('Ah 6d 7c 8s 9d')).toBeGreaterThan(short('Ah Ad Ac 8s 9d'));
    expect(describeVariantHand('shortdeck', parseCards('Ah 6h'), parseCards('7h 8h 9h Kd Qc'))).toBe('Straight Flush bis Neun');
  });

  it('mit sieben Karten zählt der Flush, wenn auch ein Full House möglich wäre', () => {
    const hole = parseCards('Ah Kh');
    const board = parseCards('9h 8h 6h 9d 9c'); // Flush für uns
    const full = parseCards('9s 8d'); // Vierling Neunen wäre stärker, hier: Full House 9 über 8
    expect(describeVariantHand('shortdeck', hole, board)).toBe('Flush, Ass hoch');
    expect(showdownScore('shortdeck', hole, board)).toBeGreaterThan(showdownScore('shortdeck', parseCards('8d 8s'), board));
    expect(describeVariantHand('shortdeck', parseCards('8d 8s'), board)).toBe('Full House, Neunen über Achten');
    expect(describeVariantHand('shortdeck', full, board)).toBe('Vierling Neunen');
  });
});

describe('Omaha', () => {
  it('genau zwei eigene und drei Tischkarten', () => {
    // Vier Herz auf dem Tisch, nur ein Herz auf der Hand: kein Flush.
    expect(describeVariantHand('omaha', parseCards('Ah Kd 9c 8s'), parseCards('Th Jh Qh 2h 3d'))).toBe('Straße bis Ass');
    // Vier Karten zur Straße auf der Hand, aber nur zwei dürfen zählen.
    expect(describeVariantHand('omaha', parseCards('Ah Kd Qc Js'), parseCards('2h 5h 9h Th 3d'))).toBe('High Card Ass');
    // Vier Asse auf der Hand zählen nur als Paar.
    expect(describeVariantHand('omaha', parseCards('Ah Ad Ac As'), parseCards('2h 5d 9c Th 3d'))).toBe('Ein Paar Asse');
    // Tisch-Straße allein reicht nicht.
    expect(describeVariantHand('omaha', parseCards('2c 2d 3c 3d'), parseCards('Th Jd Qc Kh As'))).toBe('Ein Paar Dreien');
    const cards = bestCards('omaha', parseCards('Ah Kh Qc Js'), parseCards('2h 5h 9h Th 3d'));
    expect(cards).toHaveLength(5);
    expect(cards.filter((c) => parseCards('Ah Kh Qc Js').includes(c))).toHaveLength(2);
  });

  it('Pot-Limit: höchstens um den Pot erhöhen', () => {
    const g = createGame({ smallBlind: 10, bigBlind: 20, variant: 'omaha' }, [0, 1, 2].map((i) => ({ name: `P${i}`, stack: 2000, isHuman: false })), 0);
    let { state } = startHand(g, 1);
    expect(state.seats.every((s) => s.holeCards.length === 4)).toBe(true);
    // Erster Spieler: Pot 30, Call 20 -> Erhöhung auf höchstens 20 + 30 + 20 = 70.
    expect(getLegalActions(state)!.raise).toEqual({ type: 'raise', min: 40, max: 70 });
    expect(() => applyAction(state, { type: 'raise', amount: 71 })).toThrow();
    state = applyAction(state, { type: 'raise', amount: 70 }).state;
    // Small Blind: Pot 100, Call 60 -> höchstens 70 + 100 + 60 = 230.
    expect(getLegalActions(state)!.raise!.max).toBe(230);
  });
});

/** Spielt mit den Bots ganze Hände in der Variante; jeder Zug muss gültig sein, die Chips bleiben erhalten. */
function playVariant(variant: Variant, seed: number, hands: number): GameState {
  const rng = createRng(seed);
  const profiles = lineup('medium', 5);
  let state = createGame({ smallBlind: 10, bigBlind: 20, variant }, profiles.map((_, i) => ({ name: `Bot${i}`, stack: 2000, isHuman: false })), 0);
  const total = totalChips(state);
  for (let h = 0; h < hands && canStartHand(state); h++) {
    state = startHand(state, Math.floor(rng() * 2 ** 31)).state;
    while (state.toAct !== null) {
      const seat = state.toAct;
      const { action } = decide({ view: getPlayerView(state, seat), legal: getLegalActions(state)!, profile: profiles[seat], sims: 40 }, rng);
      state = applyAction(state, action).state;
      expect(totalChips(state)).toBe(total);
    }
  }
  return state;
}

describe('Bots in den Varianten', () => {
  it('Short Deck: ganze Partien ohne ungültigen Zug', () => {
    const end = playVariant('shortdeck', 11, 25);
    expect(end.handNumber).toBeGreaterThan(5);
  });
  it('Omaha: ganze Partien ohne ungültigen Zug', () => {
    const end = playVariant('omaha', 12, 12);
    expect(end.handNumber).toBeGreaterThan(5);
  });
});

describe('Zufallspartien in den Varianten', () => {
  it('Chips bleiben erhalten, jede Hand endet', () => {
    fc.assert(
      fc.property(fc.constantFrom<Variant>('shortdeck', 'omaha'), fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 2, max: 9 }), (variant, seed, players) => {
        const rng = createRng(seed);
        let state = createGame({ smallBlind: 10, bigBlind: 20, variant }, Array.from({ length: players }, (_, i) => ({ name: `P${i}`, stack: 500 + i * 100, isHuman: false })), 0);
        const total = totalChips(state);
        for (let h = 0; h < 4 && canStartHand(state); h++) {
          state = startHand(state, seed + h).state;
          let steps = 0;
          while (state.toAct !== null) {
            const legal = getLegalActions(state)!;
            const options: Action[] = [{ type: 'fold' }, legal.canCheck ? { type: 'check' } : { type: 'call' }];
            if (legal.raise) options.push({ type: legal.raise.type, amount: legal.raise.min + Math.floor(rng() * (legal.raise.max - legal.raise.min + 1)) });
            state = applyAction(state, options[Math.floor(rng() * options.length)]).state;
            expect(++steps).toBeLessThan(500);
          }
          expect(state.phase).toBe('handEnd');
          expect(totalChips(state)).toBe(total);
        }
      }),
      { numRuns: 60 },
    );
  });
});
