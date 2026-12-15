import { describe, expect, it } from 'vitest';
import { makeProfile } from '../../src/ai/profiles';
import { findSayings, SAYINGS } from '../../src/ai/sayings';
import { TILT_SHOWN, applyTilt, isBigLoss, nextTilt } from '../../src/ai/tilt';
import type { GameEvent } from '../../src/engine';

describe('Tilt', () => {
  it('großer Verlust: ab 20 BB oder 40 % des Stacks', () => {
    expect(isBigLoss(400, 2000, 20)).toBe(true);
    expect(isBigLoss(390, 2000, 20)).toBe(false);
    expect(isBigLoss(200, 500, 20)).toBe(true);
    expect(isBigLoss(0, 0, 20)).toBe(false);
  });

  it('der Maniac tiltet sofort sichtbar, der Profi praktisch nie', () => {
    expect(nextTilt(0, makeProfile('maniac', 'medium').tilt, true)).toBeGreaterThanOrEqual(TILT_SHOWN);
    let profi = 0;
    for (let i = 0; i < 20; i++) profi = nextTilt(profi, makeProfile('profi', 'medium').tilt, true);
    expect(profi).toBeLessThan(TILT_SHOWN);
  });

  it('klingt ohne weiteren Verlust ab und endet bei 0', () => {
    let level = 0.48;
    const seen: number[] = [];
    for (let i = 0; i < 12; i++) seen.push((level = nextTilt(level, 0.8, false)));
    expect(seen[0]).toBeLessThan(0.48);
    expect(seen[seen.length - 1]).toBe(0);
    expect(nextTilt(1, 1, true)).toBeLessThanOrEqual(1);
  });

  it('unter Tilt spielt ein Bot lockerer und aggressiver, ohne Tilt unverändert', () => {
    const base = makeProfile('fels', 'medium');
    expect(applyTilt(base, 0)).toBe(base);
    const hot = applyTilt(base, 1);
    expect(hot.tightness).toBeLessThan(base.tightness);
    expect(hot.aggression).toBeGreaterThan(base.aggression);
    expect(hot.bluff).toBeGreaterThan(base.bluff);
    expect(hot.sticky).toBeGreaterThan(base.sticky);
    for (const v of [hot.tightness, hot.aggression, hot.bluff, hot.sticky]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe('Sprüche der Bots', () => {
  const allIn: GameEvent = { type: 'action', seat: 1, action: 'raise', paid: 1000, betTo: 1000, allIn: true } as GameEvent;
  const win: GameEvent = { type: 'potAwarded', potIndex: 0, amount: 900, winners: [{ seat: 2, amount: 900 }] } as GameEvent;
  const ctx = () => ({ bigBlind: 20, isBot: (s: number) => s !== 0, spoke: new Set<number>() });

  it('jede Nummer hat einen deutschen und einen englischen Text', () => {
    for (const s of SAYINGS) {
      expect(s.de.length).toBeGreaterThan(0);
      expect(s.en.length).toBeGreaterThan(0);
    }
  });

  it('All-in sofort, Gewinn und Verlust erst mit dem Ergebnis; passender Anlass', () => {
    const cues = findSayings([allIn, win], { ...ctx(), losers: [{ seat: 3, tilt: true }] }, () => 0);
    expect(cues.map((c) => [c.seat, SAYINGS[c.saying].occasion, c.atResult])).toEqual([
      [1, 'allIn', false],
      [2, 'win', true],
      [3, 'tilt', true],
    ]);
  });

  it('höchstens ein Spruch je Bot und Hand, Menschen sagen nichts, kleine Pots auch nicht', () => {
    const c = ctx();
    expect(findSayings([allIn], c, () => 0)).toHaveLength(1);
    expect(findSayings([allIn], c, () => 0)).toHaveLength(0);
    expect(findSayings([{ type: 'handStarted' } as GameEvent, allIn], c, () => 0)).toHaveLength(1);
    expect(findSayings([{ ...allIn, seat: 0 } as GameEvent], ctx(), () => 0)).toHaveLength(0);
    expect(findSayings([{ ...win, winners: [{ seat: 2, amount: 100 }] } as GameEvent], ctx(), () => 0)).toHaveLength(0);
  });

  it('meistens bleibt es still', () => {
    expect(findSayings([allIn], ctx(), () => 0.9)).toHaveLength(0);
  });
});
