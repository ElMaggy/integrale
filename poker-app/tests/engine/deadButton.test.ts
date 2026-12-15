import { describe, expect, it } from 'vitest';
import { applyAction, canStartHand, createGame, createRng, getLegalActions, restoreTable, startHand, totalChips } from '../../src/engine';
import type { GameState } from '../../src/engine';

const config = { smallBlind: 10, bigBlind: 20, deadButton: true };
const table = (stacks: number[], button = 0) => createGame(config, stacks.map((stack, i) => ({ name: `S${i}`, stack })), button);

/** Alle folden bis zum Big Blind: schnellster Weg zur nächsten Hand. */
function foldAround(state: GameState): GameState {
  while (state.toAct !== null) state = applyAction(state, { type: 'fold' }).state;
  return state;
}
const positions = (s: GameState) => ({ button: s.button, sb: s.smallBlindSeat, bb: s.bigBlindSeat });

describe('Dead-Button-Regel', () => {
  it('ohne Ausscheiden rücken Button und Blinds wie gewohnt weiter', () => {
    let s = startHand(table([1000, 1000, 1000, 1000]), 1).state;
    expect(positions(s)).toEqual({ button: 0, sb: 1, bb: 2 });
    s = startHand(foldAround(s), 2).state;
    expect(positions(s)).toEqual({ button: 1, sb: 2, bb: 3 });
    s = startHand(foldAround(s), 3).state;
    expect(positions(s)).toEqual({ button: 2, sb: 3, bb: 0 });
  });

  it('Big Blind scheidet aus: toter Small Blind, danach toter Button', () => {
    // Sitze 0 (Button), 1 (SB), 2 (BB), 3. Sitz 2 scheidet aus.
    let s = foldAround(startHand(table([1000, 1000, 1000, 1000]), 1).state);
    s.seats[2].stack = 0;
    s = startHand(s, 2).state;
    expect(positions(s)).toEqual({ button: 1, sb: null, bb: 3 }); // kein Small Blind
    expect(s.seats.reduce((sum, x) => sum + x.totalBet, 0)).toBe(20);
    expect(s.toAct).toBe(0); // links vom Big Blind

    s = startHand(foldAround(s), 3).state;
    expect(positions(s)).toEqual({ button: 2, sb: 3, bb: 0 }); // Button liegt auf dem leeren Sitz 2
    expect(s.seats[2].status).toBe('out');
    // Nach dem Flop beginnt der erste Spieler links vom toten Button.
    s = applyAction(s, { type: 'call' }).state; // Sitz 1
    s = applyAction(s, { type: 'call' }).state; // Sitz 3 (SB)
    s = applyAction(s, { type: 'check' }).state; // Sitz 0 (BB)
    expect(s.phase).toBe('flop');
    expect(s.toAct).toBe(3);

    s = startHand(foldAround(s), 4).state;
    expect(positions(s)).toEqual({ button: 3, sb: 0, bb: 1 });
  });

  it('Small Blind scheidet aus: der Button bleibt auf dem leeren Sitz liegen', () => {
    let s = foldAround(startHand(table([1000, 1000, 1000, 1000]), 1).state);
    s.seats[1].stack = 0;
    s = startHand(s, 2).state;
    expect(positions(s)).toEqual({ button: 1, sb: 2, bb: 3 });
    s = startHand(foldAround(s), 3).state;
    expect(positions(s)).toEqual({ button: 2, sb: 3, bb: 0 });
  });

  it('Heads-up: wer nicht Big Blind ist, hat Button und Small Blind und beginnt vor dem Flop', () => {
    // Drei Spieler, der Small Blind (Sitz 1) scheidet aus.
    let s = foldAround(startHand(table([1000, 1000, 1000]), 1).state);
    expect(positions(s)).toEqual({ button: 0, sb: 1, bb: 2 });
    s.seats[1].stack = 0;
    s = startHand(s, 2).state;
    expect(positions(s)).toEqual({ button: 2, sb: 2, bb: 0 });
    expect(s.toAct).toBe(2);
    s = startHand(foldAround(s), 3).state;
    expect(positions(s)).toEqual({ button: 0, sb: 0, bb: 2 });
  });

  it('Positionen überstehen Speichern und Laden', () => {
    let s = foldAround(startHand(table([1000, 1000, 1000, 1000]), 1).state);
    s.seats[2].stack = 0;
    const restored = restoreTable(config, s.seats.map((x) => ({ name: x.name, stack: x.stack })), s.button, s.handNumber, { sbPosition: s.sbPosition, bigBlindSeat: s.bigBlindSeat });
    expect(positions(startHand(restored, 2).state)).toEqual(positions(startHand(s, 2).state));
  });

  it('Turnier mit Zufallsaktionen: niemand zahlt zweimal hintereinander den Big Blind, Chips bleiben erhalten', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = createRng(seed);
      const n = 3 + (seed % 7);
      let s = table(Array.from({ length: n }, () => 400), Math.floor(rng() * n));
      const total = totalChips(s);
      let lastBB = -1;
      let hands = 0;
      while (canStartHand(s)) {
        const alive = s.seats.filter((x) => x.stack > 0).length;
        s = startHand(s, Math.floor(rng() * 2 ** 32)).state;
        if (alive > 2) expect(s.bigBlindSeat).not.toBe(lastBB);
        expect(s.bigBlindSeat).not.toBe(s.smallBlindSeat);
        if (alive > 2) expect(s.button).not.toBe(s.bigBlindSeat);
        lastBB = s.bigBlindSeat!;
        while (s.toAct !== null) {
          const legal = getLegalActions(s)!;
          const roll = rng();
          s = applyAction(s, legal.raise && roll < 0.35 ? { type: legal.raise.type, amount: roll < 0.2 ? legal.raise.max : legal.raise.min } : legal.canCheck ? { type: 'check' } : roll < 0.8 ? { type: 'call' } : { type: 'fold' }).state;
        }
        expect(totalChips(s)).toBe(total);
        if (++hands > 3000) throw new Error('endet nicht');
      }
      expect(s.seats.filter((x) => x.stack > 0)).toHaveLength(1);
    }
  });
});
