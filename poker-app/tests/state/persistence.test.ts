import { describe, expect, it } from 'vitest';
import { applyAction, createGame, createRng, getLegalActions, startHand } from '../../src/engine';
import type { Action } from '../../src/engine';
import { replayHand } from '../../src/state/persistence';
import type { HandRecord } from '../../src/state/persistence';

describe('Hand-Verlauf', () => {
  it('eine gespeicherte Hand lässt sich aus Seed und Aktionen exakt nachspielen', () => {
    const rng = createRng(77);
    let state = createGame({ smallBlind: 10, bigBlind: 20 }, [1500, 2000, 800, 2600].map((stack, i) => ({ name: `S${i}`, stack, isHuman: i === 0 })), 2);
    for (let h = 0; h < 200; h++) {
      for (const s of state.seats) if (s.stack === 0) s.stack = 1000;
      const seed = Math.floor(rng() * 2 ** 32);
      const record: HandRecord = {
        handNumber: state.handNumber + 1,
        time: 0,
        seed,
        config: state.config,
        button: state.button,
        players: state.seats.map((s) => ({ name: s.name, stack: s.stack, isHuman: s.isHuman })),
        actions: [],
        lines: [],
        humanCards: [],
        board: [],
        humanNet: 0,
      };
      state = startHand(state, seed).state;
      while (state.toAct !== null) {
        const legal = getLegalActions(state)!;
        const roll = rng();
        const action: Action = legal.raise && roll < 0.25 ? { type: legal.raise.type, amount: legal.raise.min } : legal.canCheck ? { type: 'check' } : roll < 0.75 ? { type: 'call' } : { type: 'fold' };
        record.actions.push(action);
        state = applyAction(state, action).state;
      }
      // Über JSON, wie im Browser-Speicher.
      const replayed = replayHand(JSON.parse(JSON.stringify(record)) as HandRecord);
      expect(replayed.seats.map((s) => s.stack)).toEqual(state.seats.map((s) => s.stack));
      expect(replayed.board).toEqual(state.board);
      expect(replayed.button).toBe(state.button);
      expect(replayed.lastResult).toEqual(state.lastResult);
    }
  });
});
