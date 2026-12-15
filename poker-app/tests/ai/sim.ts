import { applyAction, createGame, createRng, getLegalActions, getPlayerView, startHand } from '../../src/engine';
import type { GameState } from '../../src/engine';
import { emptyStats, updateStats } from '../../src/ai/opponentModel';
import type { BotProfile } from '../../src/ai/profiles';
import { decide } from '../../src/ai/strategy';

export interface SimResult {
  /** Gewinn je Sitz in Big Blinds pro 100 Hände. */
  bb100: number[];
  actions: { fold: number; check: number; call: number; raise: number }[];
  vpip: number[];
}

/** Lässt Bots gegeneinander spielen. Vor jeder Hand werden alle Stacks auf 100 BB gesetzt. */
export function simulate(profiles: BotProfile[], hands: number, seed: number, sims = 120): SimResult {
  const rng = createRng(seed);
  const bb = 20;
  let state: GameState = createGame({ smallBlind: 10, bigBlind: bb }, profiles.map((_, i) => ({ name: `B${i}`, stack: 100 * bb })));
  const profit = profiles.map(() => 0);
  const actions = profiles.map(() => ({ fold: 0, check: 0, call: 0, raise: 0 }));
  const stats = profiles.map(emptyStats);
  const flags = profiles.map(() => ({ vpip: false, pfr: false }));
  for (let h = 0; h < hands; h++) {
    for (const s of state.seats) s.stack = 100 * bb;
    let step = startHand(state, Math.floor(rng() * 2 ** 32));
    updateStats(stats, flags, null, step.events);
    state = step.state;
    let guard = 0;
    while (state.toAct !== null) {
      if (++guard > 400) throw new Error('Hand endet nicht');
      const seat = state.toAct;
      const { action } = decide({ view: getPlayerView(state, seat), legal: getLegalActions(state)!, profile: profiles[seat], stats, sims }, rng);
      actions[seat][action.type === 'bet' ? 'raise' : action.type]++;
      step = applyAction(state, action); // wirft bei ungültiger Aktion
      updateStats(stats, flags, state, step.events);
      state = step.state;
    }
    state.seats.forEach((s, i) => (profit[i] += s.stack - 100 * bb));
  }
  return { bb100: profit.map((p) => (p / bb / hands) * 100), actions, vpip: stats.map((s) => s.vpip / Math.max(1, s.hands)) };
}
