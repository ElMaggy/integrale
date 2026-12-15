import type { Action, Card, LegalActions, Variant } from '../engine/types';
import type { PlayerView } from '../engine/view';
import { estimateEquity } from './equity';
import type { PlayerStats } from './opponentModel';
import { preflopPercentile } from './preflop';
import type { BotProfile } from './profiles';

export interface DecisionInput {
  view: PlayerView;
  legal: LegalActions;
  profile: BotProfile;
  /** Statistik je Sitz (Index = Sitz-ID), nur von "Schwer" genutzt. */
  stats?: PlayerStats[];
  /** Anzahl Simulationen für die Gewinnchance. */
  sims?: number;
}

export interface Decision {
  action: Action;
  /** 0 = klare, 1 = knappe Entscheidung; steuert die Denkpause. */
  difficulty: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Entscheidet für den Spieler am Zug. Nutzt ausschließlich die Spielersicht. */
/**
 * Stärke einer Starthand in Short Deck und Omaha als Rangplatz (0 = beste, 1 = schlechteste):
 * geschätzt über die Gewinnchance gegen eine Zufallshand, weil die Hold'em-Tabelle hier nicht gilt.
 */
function variantPercentile(variant: Variant, hole: readonly Card[], rng: () => number): number {
  const equity = estimateEquity(hole, [], 1, variant === 'omaha' ? 120 : 250, rng, 1, variant);
  // Spanne der Gewinnchancen: Omaha-Hände liegen enger beieinander als Short-Deck-Hände.
  const [low, high] = variant === 'omaha' ? [0.38, 0.64] : [0.36, 0.74];
  return clamp01((high - equity) / (high - low));
}

export function decide(input: DecisionInput, rng: () => number): Decision {
  const { view, legal, profile } = input;
  const me = view.seats[view.seat];
  const opponents = view.seats.filter((s) => s.id !== view.seat && (s.status === 'active' || s.status === 'allIn'));
  const pot = view.pot;
  const toCall = legal.callAmount;
  const bb = view.bigBlind;

  const passive = (): Action => (legal.canCheck ? { type: 'check' } : { type: 'call' });
  const giveUp = (): Action => (legal.canCheck ? { type: 'check' } : { type: 'fold' });
  /** Erhöhen auf einen Zielbetrag; nahe am All-in wird direkt alles gesetzt. */
  const raiseToAmount = (target: number): Action | null => {
    const r = legal.raise;
    if (!r) return null;
    let amount = Math.max(r.min, Math.min(r.max, Math.round(target)));
    if (r.max - amount < 0.25 * (r.max - me.betThisStreet)) amount = r.max;
    return { type: r.type, amount };
  };
  const raiseFraction = (fraction: number) => raiseToAmount(view.currentBet + fraction * (pot + toCall));

  // Anpassung an den Menschen ("Schwer"): Bluff- und Call-Verhalten nach beobachteter Statistik.
  let bluffFactor = 1;
  let callShift = 0;
  let valueShift = 0;
  if (profile.difficulty === 'hard' && input.stats) {
    const watched = opponents.map((o) => input.stats![o.id]).filter((s) => s && s.facedBet >= 8);
    if (watched.length > 0) {
      const foldRate = watched.reduce((sum, s) => sum + s.foldedToBet / s.facedBet, 0) / watched.length;
      if (foldRate > 0.6) bluffFactor = 1.6;
      else if (foldRate < 0.35) {
        bluffFactor = 0.4;
        valueShift = -0.05;
      }
      const aggr = watched.reduce((sum, s) => sum + s.bets / Math.max(1, s.bets + s.calls), 0) / watched.length;
      if (aggr > 0.55) callShift = -0.04;
    }
  }

  // ---------- Vor dem Flop ----------
  if (view.board.length === 0) {
    let pct = view.variant === 'holdem' ? preflopPercentile(view.holeCards[0], view.holeCards[1]) : variantPercentile(view.variant, view.holeCards, rng);
    if (profile.difficulty === 'easy') pct = clamp01(pct + (rng() - 0.5) * 0.3); // schätzt die eigene Hand ungenau ein

    // Position: 0 = früh, 1 = Button.
    const inHand = view.seats.filter((s) => s.status === 'active' || s.status === 'allIn');
    let behind = 0;
    for (let i = 1; i < view.seats.length; i++) {
      const s = view.seats[(view.seat + i) % view.seats.length];
      if (s.id === view.button) break;
      if (s.status === 'active') behind++;
    }
    const position = view.seat === view.button ? 1 : clamp01(1 - (behind + 1) / Math.max(2, inHand.length - 1));
    const posFactor = profile.difficulty === 'easy' ? 1 : 0.7 + 0.6 * position;

    let open = lerp(0.48, 0.13, profile.tightness) * posFactor;
    if (inHand.length === 2) open = Math.min(0.9, open * 2.2);
    else if (inHand.length === 3) open = Math.min(0.8, open * 1.5);

    const raises = view.currentBet <= bb ? 0 : view.currentBet <= 4.5 * bb ? 1 : view.currentBet <= 14 * bb ? 2 : 3;
    const stackBB = (me.stack + me.betThisStreet) / bb;
    const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
    const closeness = (range: number) => clamp01(1 - Math.abs(pct - range) / 0.15);

    // Kleiner Stack ("Schwer"): Push oder Fold.
    if (profile.difficulty === 'hard' && stackBB <= 12 && legal.raise) {
      const push = raises === 0 ? 0.14 + (12 - stackBB) * 0.03 + position * 0.15 : 0.09 + (12 - stackBB) * 0.01;
      if (pct < push) return { action: { type: legal.raise.type, amount: legal.raise.max }, difficulty: closeness(push) };
      return { action: giveUp(), difficulty: closeness(push) };
    }

    if (raises === 0) {
      const limpers = Math.max(0, Math.round((pot - 1.5 * bb) / bb));
      if (pct < open) {
        if (rng() < lerp(0.45, 0.97, profile.aggression)) {
          const size = profile.difficulty === 'easy' ? 3 : 2.5 + rng() * 0.7;
          return { action: raiseToAmount((size + limpers) * bb) ?? passive(), difficulty: closeness(open) };
        }
        return { action: passive(), difficulty: closeness(open) };
      }
      // Blind-Steal aus später Position.
      if (profile.difficulty !== 'easy' && position > 0.7 && limpers === 0 && pct < 0.75 && rng() < profile.bluff * 0.5 * bluffFactor) {
        return { action: raiseToAmount(2.5 * bb) ?? giveUp(), difficulty: 0.6 };
      }
      const limpRange = open * (1 + profile.sticky * 1.2);
      if (legal.canCheck || (pct < limpRange && potOdds < 0.34)) return { action: passive(), difficulty: closeness(limpRange) };
      return { action: giveUp(), difficulty: closeness(limpRange) };
    }

    if (raises === 1) {
      const threeBet = open * 0.22 * (0.5 + profile.aggression);
      let callRange = open * (0.55 + profile.sticky * 0.9);
      if (potOdds < 0.25) callRange *= 1.3;
      if (pct < threeBet && rng() < 0.6 + profile.aggression * 0.35) {
        return { action: raiseToAmount(view.currentBet * 3) ?? passive(), difficulty: closeness(threeBet) };
      }
      if (profile.difficulty !== 'easy' && pct > 0.3 && pct < 0.6 && rng() < profile.bluff * 0.12 * bluffFactor) {
        return { action: raiseToAmount(view.currentBet * 3) ?? giveUp(), difficulty: 0.8 }; // leichter 3-Bet-Bluff
      }
      if (pct < callRange) return { action: passive(), difficulty: closeness(callRange) };
      return { action: giveUp(), difficulty: closeness(callRange) };
    }

    // Zwei oder mehr Erhöhungen: nur noch sehr starke Hände.
    const premium = 0.025 + 0.02 * (1 - profile.tightness);
    const continueRange = (raises === 2 ? 0.07 : 0.035) + profile.sticky * 0.05 + (1 - profile.tightness) * 0.03;
    if (pct < premium && legal.raise && rng() < 0.5 + profile.aggression * 0.4) {
      return { action: raiseToAmount(raises === 2 ? view.currentBet * 2.5 : legal.raise.max) ?? passive(), difficulty: 0.3 };
    }
    if (pct < continueRange && !(toCall > me.stack * 0.5 && pct > premium * 2)) return { action: passive(), difficulty: closeness(continueRange) };
    return { action: giveUp(), difficulty: closeness(continueRange) };
  }

  // ---------- Nach dem Flop ----------
  const n = opponents.length;
  const facingBet = toCall > 0;
  const betSize = facingBet ? toCall / Math.max(1, pot - toCall) : 0;
  let simOpponents = n;
  let rangeTop = 1;
  if (profile.difficulty === 'easy') {
    simOpponents = 1; // ignoriert, dass mehrere Gegner im Pot sind
  } else if (facingBet) {
    // Wer setzt, hat im Schnitt eine bessere Hand: Gegner-Range verengen.
    rangeTop = profile.difficulty === 'hard' ? clamp01(0.75 - betSize * 0.35) : 0.7;
    rangeTop = Math.max(0.2, rangeTop);
  } else if (profile.difficulty === 'hard') {
    rangeTop = 0.8;
  }
  const sims = input.sims ?? (profile.difficulty === 'easy' ? 200 : 500);
  const equity = estimateEquity(view.holeCards, view.board, simOpponents, view.variant === 'omaha' ? Math.min(sims, 150) : sims, rng, rangeTop, view.variant);
  const river = view.board.length === 5;
  const bluff = profile.bluff * bluffFactor * (profile.difficulty === 'easy' ? 0.3 : 1);

  if (facingBet) {
    const potOdds = toCall / (pot + toCall);
    let need = potOdds + 0.05 + profile.tightness * 0.05 - profile.sticky * 0.14 + callShift;
    if (toCall > 0.5 * me.stack) need = Math.max(need, 0.5 - profile.sticky * 0.12);
    const raiseAt = 0.8 - profile.aggression * 0.1 + valueShift;
    const close = clamp01(1 - Math.abs(equity - need) / 0.12);

    if (equity > raiseAt && legal.raise && rng() < 0.45 + profile.aggression * 0.45) {
      return { action: raiseFraction(0.6 + rng() * 0.4) ?? passive(), difficulty: 0.3 };
    }
    if (equity >= need) {
      // Semi-Bluff mit Draw.
      if (!river && legal.raise && equity < 0.5 && equity > 0.3 && profile.difficulty !== 'easy' && rng() < profile.aggression * bluff * 0.6) {
        return { action: raiseFraction(0.7) ?? passive(), difficulty: 0.8 };
      }
      return { action: passive(), difficulty: close };
    }
    if (legal.raise && n === 1 && betSize < 0.7 && rng() < bluff * (river ? 0.06 : 0.1)) {
      return { action: raiseFraction(0.8) ?? giveUp(), difficulty: 0.9 };
    }
    return { action: giveUp(), difficulty: close };
  }

  // Niemand hat gesetzt.
  const valueAt = 0.62 - profile.aggression * 0.12 + Math.max(0, n - 1) * 0.03 + valueShift;
  if (equity > valueAt) {
    if (rng() < 0.55 + profile.aggression * 0.4) {
      const fraction = equity > 0.85 ? 0.6 + rng() * 0.4 : 0.35 + rng() * 0.3;
      return { action: raiseFraction(profile.difficulty === 'easy' ? 0.5 : fraction) ?? passive(), difficulty: 0.2 };
    }
    return { action: passive(), difficulty: 0.4 }; // Slowplay
  }
  // Continuation Bet oder Bluff.
  const wasAggressor = view.preflopAggressor === view.seat && view.board.length === 3;
  const crowd = n === 1 ? 1 : n === 2 ? 0.45 : 0.12;
  const bluffChance = (wasAggressor && profile.difficulty !== 'easy' ? 0.35 + profile.aggression * 0.4 : bluff * (river ? 0.5 : 0.8)) * crowd * (wasAggressor ? Math.min(1.2, bluffFactor) : 1);
  if (legal.raise && rng() < bluffChance) {
    return { action: raiseFraction(0.45 + rng() * 0.25) ?? passive(), difficulty: 0.7 };
  }
  return { action: passive(), difficulty: clamp01(1 - Math.abs(equity - valueAt) / 0.15) * 0.6 };
}
