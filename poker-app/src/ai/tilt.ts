import type { BotProfile } from './profiles';

/** Ab diesem Wert ist der Tilt am Tisch sichtbar ("auf Tilt"). */
export const TILT_SHOWN = 0.35;
/** Ein Verlust ab so vielen Big Blinds oder diesem Anteil des Stacks in einer Hand löst Tilt aus. */
export const TILT_LOSS_BB = 20;
export const TILT_LOSS_SHARE = 0.4;

/** true, wenn der Verlust einer Hand groß genug ist, um Tilt auszulösen. */
export const isBigLoss = (lost: number, startStack: number, bigBlind: number): boolean =>
  lost > 0 && (lost >= TILT_LOSS_BB * bigBlind || lost >= TILT_LOSS_SHARE * startStack);

/**
 * Neuer Tilt-Wert (0 bis 1) nach einer Hand: klingt pro Hand um ein Viertel ab
 * und steigt nach einem großen Verlust je nach Anfälligkeit des Spielstils.
 */
export function nextTilt(level: number, trait: number, bigLoss: boolean): number {
  let next = level * 0.75;
  if (bigLoss) next = Math.min(1, next + 0.6 * trait);
  return next < 0.05 ? 0 : next;
}

/** Profil unter Tilt: spielt mehr Hände, setzt und blufft häufiger und foldet ungern. */
export function applyTilt(profile: BotProfile, level: number): BotProfile {
  if (level <= 0) return profile;
  const l = Math.min(1, level);
  return {
    ...profile,
    tightness: profile.tightness * (1 - 0.5 * l),
    aggression: profile.aggression + (1 - profile.aggression) * 0.5 * l,
    bluff: Math.min(0.7, profile.bluff + 0.25 * l),
    sticky: profile.sticky + (1 - profile.sticky) * 0.5 * l,
  };
}
