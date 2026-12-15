import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { applyAction, canStartHand, createGame, createRng, getLegalActions, getPlayerView, startHand, totalChips } from '../../src/engine';
import type { Action, GameEvent, GameState } from '../../src/engine';

const table = (stacks: number[], button = 0) =>
  createGame({ smallBlind: 10, bigBlind: 20 }, stacks.map((stack, i) => ({ name: `S${i}`, stack })), button);

function play(state: GameState, actions: Action[]): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (const a of actions) {
    const r = applyAction(state, a);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

describe('Start einer Hand', () => {
  it('setzt Blinds links vom Button und gibt UTG das Wort', () => {
    const { state, events } = startHand(table([1000, 1000, 1000, 1000]), 1);
    expect(state.button).toBe(0);
    expect(state.smallBlindSeat).toBe(1);
    expect(state.bigBlindSeat).toBe(2);
    expect(state.seats[1].stack).toBe(990);
    expect(state.seats[2].stack).toBe(980);
    expect(state.toAct).toBe(3);
    expect(state.seats.every((s) => s.holeCards.length === 2)).toBe(true);
    expect(events[0].type).toBe('handStarted');
  });
  it('Heads-up: Button ist Small Blind und handelt preflop zuerst, postflop zuletzt', () => {
    let { state } = startHand(table([1000, 1000]), 1);
    expect(state.smallBlindSeat).toBe(0);
    expect(state.bigBlindSeat).toBe(1);
    expect(state.toAct).toBe(0);
    state = play(state, [{ type: 'call' }, { type: 'check' }]).state;
    expect(state.phase).toBe('flop');
    expect(state.toAct).toBe(1);
  });
  it('Button rückt jede Hand weiter und überspringt Spieler ohne Chips', () => {
    let state = table([1000, 0, 1000, 1000]);
    state = startHand(state, 1).state;
    expect(state.button).toBe(0);
    state = play(state, [{ type: 'fold' }, { type: 'fold' }]).state;
    expect(state.phase).toBe('handEnd');
    state = startHand(state, 2).state;
    expect(state.button).toBe(2);
    expect(state.seats[1].status).toBe('out');
  });
});

describe('Setzlogik', () => {
  it('Big-Blind-Option: nach Calls darf der Big Blind checken oder erhöhen', () => {
    let { state } = startHand(table([1000, 1000, 1000]), 1);
    state = play(state, [{ type: 'call' }, { type: 'call' }]).state;
    expect(state.phase).toBe('preflop');
    expect(state.toAct).toBe(2);
    const legal = getLegalActions(state)!;
    expect(legal.canCheck).toBe(true);
    expect(legal.raise).toEqual({ type: 'raise', min: 40, max: 1000 });
    state = applyAction(state, { type: 'check' }).state;
    expect(state.phase).toBe('flop');
  });
  it('Mindest-Raise entspricht der letzten Erhöhung', () => {
    let { state } = startHand(table([5000, 5000, 5000]), 1);
    state = play(state, [{ type: 'call' }, { type: 'call' }, { type: 'check' }]).state; // Flop
    state = applyAction(state, { type: 'bet', amount: 100 }).state;
    state = applyAction(state, { type: 'raise', amount: 300 }).state;
    expect(getLegalActions(state)!.raise!.min).toBe(500);
    expect(() => applyAction(state, { type: 'raise', amount: 450 })).toThrow();
  });
  it('Mindest-Bet ist ein Big Blind, Check bei offenem Einsatz ist verboten', () => {
    let { state } = startHand(table([5000, 5000, 5000]), 1);
    expect(() => applyAction(state, { type: 'check' })).toThrow();
    state = play(state, [{ type: 'call' }, { type: 'call' }, { type: 'check' }]).state;
    expect(getLegalActions(state)!.raise).toEqual({ type: 'bet', min: 20, max: 4980 });
    expect(() => applyAction(state, { type: 'bet', amount: 10 })).toThrow();
    expect(() => applyAction(state, { type: 'call' })).toThrow();
  });
  it('unvollständiges All-in öffnet die Runde nicht neu', () => {
    // Sitz 0 Button, 1 SB, 2 BB. Sitz 0 hat nur 250 Chips.
    let { state } = startHand(table([250, 5000, 5000]), 1);
    state = play(state, [{ type: 'call' }, { type: 'call' }, { type: 'check' }]).state; // Flop, Sitz 1 beginnt
    state = applyAction(state, { type: 'bet', amount: 100 }).state; // Sitz 1
    state = applyAction(state, { type: 'raise', amount: 200 }).state; // Sitz 2, volle Erhöhung um 100
    state = applyAction(state, { type: 'raise', amount: 230 }).state; // Sitz 0 All-in, nur +30
    expect(state.seats[0].status).toBe('allIn');
    expect(state.toAct).toBe(1);
    // Sitz 1 hat die volle Erhöhung von Sitz 2 noch nicht beantwortet und darf erhöhen.
    expect(getLegalActions(state)!.raise).not.toBeNull();
    state = applyAction(state, { type: 'call' }).state;
    // Sitz 2 hatte bereits gehandelt: nur Call oder Fold.
    expect(state.toAct).toBe(2);
    const legal = getLegalActions(state)!;
    expect(legal.raise).toBeNull();
    expect(legal.callAmount).toBe(30);
  });
  it('alle folden: Gewinner bekommt den Pot und den nicht gecallten Einsatz zurück', () => {
    let { state } = startHand(table([1000, 1000, 1000]), 1);
    const r = play(state, [{ type: 'raise', amount: 100 }, { type: 'fold' }, { type: 'fold' }]);
    state = r.state;
    expect(state.phase).toBe('handEnd');
    expect(state.seats.map((s) => s.stack)).toEqual([1030, 990, 980]);
    expect(r.events.some((e) => e.type === 'uncalledReturned' && e.amount === 80)).toBe(true);
    expect(r.events.some((e) => e.type === 'showdown')).toBe(false);
  });
  it('alle All-in: Board wird ohne weitere Setzrunde ausgeteilt', () => {
    let { state } = startHand(table([500, 800, 1000]), 3);
    const r = play(state, [{ type: 'raise', amount: 500 }, { type: 'call' }, { type: 'call' }]);
    state = r.state;
    // Sitz 0 ist All-in, Sitz 1 und 2 spielen weiter.
    expect(state.phase).toBe('flop');
    const r2 = play(state, [{ type: 'bet', amount: 300 }, { type: 'call' }]);
    expect(r2.state.phase).toBe('handEnd');
    expect(r2.state.board).toHaveLength(5);
    expect(r2.events.filter((e) => e.type === 'streetDealt')).toHaveLength(2);
    expect(totalChips(r2.state)).toBe(2300);
  });
  it('kurzer Big Blind ist All-in', () => {
    const { state } = startHand(table([1000, 1000, 15]), 1);
    expect(state.seats[2].status).toBe('allIn');
    expect(state.currentBet).toBe(20);
    expect(state.toAct).toBe(0);
  });
});

describe('Showdown und Auszahlung', () => {
  it('Side Pot: kleiner Stack kann nur den Hauptpot gewinnen', () => {
    // Viele Seeds durchprobieren und die Regel allgemein prüfen.
    for (let seed = 1; seed <= 200; seed++) {
      let { state } = startHand(table([100, 1000, 1000]), seed);
      const r = play(state, [{ type: 'raise', amount: 100 }, { type: 'raise', amount: 400 }, { type: 'call' }]);
      state = r.state;
      while (state.toAct !== null) state = applyAction(state, { type: 'check' }).state;
      expect(state.phase).toBe('handEnd');
      expect(state.seats[0].stack === 0 || state.seats[0].stack === 300 || state.seats[0].stack === 150 || state.seats[0].stack === 100).toBe(true);
      expect(state.lastResult![0].amount).toBe(300);
      expect(state.lastResult![1].amount).toBe(600);
      expect(totalChips(state)).toBe(2100);
    }
  });
  it('gleiche Seeds ergeben gleiche Hände', () => {
    const a = startHand(table([1000, 1000, 1000]), 42).state;
    const b = startHand(table([1000, 1000, 1000]), 42).state;
    expect(a.seats.map((s) => s.holeCards)).toEqual(b.seats.map((s) => s.holeCards));
    expect(startHand(table([1000, 1000, 1000]), 43).state.deck).not.toEqual(a.deck);
  });
});

describe('Spielersicht', () => {
  it('enthält keine fremden Karten, kein Deck und keinen Seed', () => {
    const { state } = startHand(table([1000, 1000, 1000]), 9);
    const view = getPlayerView(state, 1);
    expect(view.holeCards).toEqual(state.seats[1].holeCards);
    expect(view.seats[0].holeCards).toBeNull();
    expect(view.seats[2].holeCards).toBeNull();
    const json = JSON.stringify(view);
    expect(json).not.toContain('deck');
    expect(json).not.toContain('seed');
  });
  it('liefert erlaubte Aktionen nur dem Spieler am Zug und deckt Karten erst am Showdown auf', () => {
    let { state } = startHand(table([1000, 1000, 1000]), 9);
    const turn = state.toAct!;
    expect(getPlayerView(state, turn).legal).toEqual(getLegalActions(state));
    expect(getPlayerView(state, (turn + 1) % 3).legal).toBeNull();
    while (state.toAct !== null) {
      const legal = getLegalActions(state)!;
      state = applyAction(state, legal.canCheck ? { type: 'check' } : { type: 'call' }).state;
    }
    const view = getPlayerView(state, 0);
    expect(view.revealed.length).toBeGreaterThan(0);
    for (const s of view.seats) expect(s.holeCards !== null).toBe(s.id === 0 || view.revealed.includes(s.id));
    expect(view.lastResult).toEqual(state.lastResult);
  });
});

/** Spielt eine komplette Sitzung mit zufälligen erlaubten Aktionen. */
function randomSession(seed: number, stacks: number[], hands: number): number {
  const rng = createRng(seed);
  let state = table(stacks, Math.floor(rng() * stacks.length));
  const total = totalChips(state);
  let played = 0;
  for (let h = 0; h < hands && canStartHand(state); h++) {
    state = startHand(state, Math.floor(rng() * 2 ** 32)).state;
    let steps = 0;
    while (state.toAct !== null) {
      if (++steps > 500) throw new Error('Hand endet nicht');
      const legal = getLegalActions(state)!;
      const roll = rng();
      let action: Action;
      if (legal.raise && roll < 0.3) {
        const { min, max, type } = legal.raise;
        const pick = rng();
        const amount = pick < 0.15 ? max : min + Math.floor(rng() * Math.min(max - min + 1, 200));
        action = { type, amount };
      } else if (legal.canCheck) {
        action = { type: 'check' };
      } else if (roll < 0.8) {
        action = { type: 'call' };
      } else {
        action = { type: 'fold' };
      }
      state = applyAction(state, action).state;
      if (totalChips(state) !== total) throw new Error('Chip-Summe verändert');
      if (state.seats.some((s) => s.stack < 0 || s.betThisStreet < 0)) throw new Error('Negativer Stack');
    }
    if (state.phase !== 'handEnd') throw new Error('Hand nicht beendet');
    played++;
  }
  return played;
}

describe('Simulation', () => {
  it('100.000 Zufallshände: Chips bleiben erhalten, jede Hand endet', () => {
    let played = 0;
    let seed = 1;
    while (played < 100000) {
      const players = 2 + (seed % 8);
      const stacks = Array.from({ length: players }, (_, i) => 200 + ((seed * 31 + i * 977) % 3000));
      played += randomSession(seed++, stacks, 60);
    }
    expect(played).toBeGreaterThanOrEqual(100000);
  }, 120000);

  it('Eigenschaftstest: beliebige Stacks und Seeds', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 5000 }), { minLength: 2, maxLength: 9 }), fc.integer({ min: 1, max: 2 ** 31 }), (stacks, seed) => {
        randomSession(seed, stacks, 15);
      }),
      { numRuns: 300 },
    );
  });

  it('ungültige Aktionen werden immer abgelehnt', () => {
    const { state } = startHand(table([1000, 1000, 1000]), 5);
    expect(() => applyAction(state, { type: 'raise', amount: 39 })).toThrow();
    expect(() => applyAction(state, { type: 'raise', amount: 1001 })).toThrow();
    expect(() => applyAction(state, { type: 'raise', amount: 50.5 })).toThrow();
    expect(() => applyAction(state, { type: 'bet', amount: 100 })).toThrow();
  });
});
