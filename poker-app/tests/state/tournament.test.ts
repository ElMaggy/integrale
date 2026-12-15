import { describe, expect, it } from 'vitest';
import { applyAction, canStartHand, createGame, createRng, getLegalActions, getPlayerView, startHand, totalChips } from '../../src/engine';
import { lineup, makeProfile } from '../../src/ai/profiles';
import { decide } from '../../src/ai/strategy';
import { HANDS_PER_LEVEL, SNG_ENTRY, SNG_STACK, blindLevel, payoutShares, prizeFor } from '../../src/state/tournament';

describe('Sit & Go: Blind-Stufen', () => {
  it('steigen alle zehn Hände und verdoppeln sich nach der letzten Stufe', () => {
    expect(blindLevel(0)).toEqual({ level: 1, smallBlind: 10, bigBlind: 20, handsLeft: 10 });
    expect(blindLevel(9)).toMatchObject({ level: 1, bigBlind: 20, handsLeft: 1 });
    expect(blindLevel(10)).toMatchObject({ level: 2, smallBlind: 15, bigBlind: 30, handsLeft: 10 });
    expect(blindLevel(7 * HANDS_PER_LEVEL)).toMatchObject({ level: 8, smallBlind: 200, bigBlind: 400 });
    expect(blindLevel(8 * HANDS_PER_LEVEL)).toMatchObject({ level: 9, smallBlind: 400, bigBlind: 800 });
    expect(blindLevel(9 * HANDS_PER_LEVEL)).toMatchObject({ level: 10, smallBlind: 800, bigBlind: 1600 });
  });
});

describe('Sit & Go: Preise', () => {
  it('verteilen den ganzen Preistopf', () => {
    for (const players of [2, 3, 6, 9]) {
      const shares = payoutShares(players);
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
      const total = shares.reduce((sum, _, i) => sum + prizeFor(i + 1, players), 0);
      expect(total).toBe(SNG_ENTRY * players);
    }
    expect(prizeFor(1, 6)).toBe(975);
    expect(prizeFor(2, 6)).toBe(525);
    expect(prizeFor(3, 6)).toBe(0);
    expect(prizeFor(1, 9)).toBe(1125);
    expect(prizeFor(3, 9)).toBe(450);
    expect(prizeFor(4, 9)).toBe(0);
  });
});

describe('Sit & Go: Ablauf mit Bots', () => {
  it('endet mit genau einem Sieger, ohne Nachkaufen und mit steigenden Blinds', () => {
    for (const [players, seed] of [[6, 1], [9, 2]] as const) {
      const rng = createRng(seed);
      const profiles = [...lineup('medium', 8), makeProfile('profi', 'medium')].slice(0, players);
      expect(profiles).toHaveLength(players);
      let state = createGame({ smallBlind: 10, bigBlind: 20 }, profiles.map((_, i) => ({ name: `B${i}`, stack: SNG_STACK })));
      const total = totalChips(state);
      let hands = 0;
      while (canStartHand(state)) {
        const level = blindLevel(state.handNumber);
        state = { ...state, config: { smallBlind: level.smallBlind, bigBlind: level.bigBlind } };
        state = startHand(state, Math.floor(rng() * 2 ** 32)).state;
        expect(state.currentBet).toBe(level.bigBlind);
        while (state.toAct !== null) {
          const seat = state.toAct;
          const { action } = decide({ view: getPlayerView(state, seat), legal: getLegalActions(state)!, profile: profiles[seat], sims: 60 }, rng);
          state = applyAction(state, action).state;
        }
        expect(totalChips(state)).toBe(total);
        if (++hands > 2000) throw new Error('Turnier endet nicht');
      }
      const alive = state.seats.filter((s) => s.stack > 0);
      expect(alive).toHaveLength(1);
      expect(alive[0].stack).toBe(SNG_STACK * players);
      expect(hands).toBeGreaterThan(players - 1);
    }
  }, 60_000);
});
