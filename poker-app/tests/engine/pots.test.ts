import { describe, expect, it } from 'vitest';
import { buildPots, splitPot, uncalledBet } from '../../src/engine';

const c = (seat: number, totalBet: number, folded = false) => ({ seat, totalBet, folded });

describe('Pots', () => {
  it('ein Pot ohne All-in', () => {
    expect(buildPots([c(0, 100), c(1, 100), c(2, 100)])).toEqual([{ amount: 300, eligible: [0, 1, 2] }]);
  });
  it('ein All-in erzeugt Haupt- und Side Pot', () => {
    expect(buildPots([c(0, 50), c(1, 200), c(2, 200)])).toEqual([
      { amount: 150, eligible: [0, 1, 2] },
      { amount: 300, eligible: [1, 2] },
    ]);
  });
  it('drei All-ins in unterschiedlicher Höhe', () => {
    expect(buildPots([c(0, 25), c(1, 75), c(2, 150), c(3, 150)])).toEqual([
      { amount: 100, eligible: [0, 1, 2, 3] },
      { amount: 150, eligible: [1, 2, 3] },
      { amount: 150, eligible: [2, 3] },
    ]);
  });
  it('gefoldete Beiträge bleiben im Pot, ohne Anspruch', () => {
    expect(buildPots([c(0, 40, true), c(1, 100), c(2, 100)])).toEqual([{ amount: 240, eligible: [1, 2] }]);
  });
  it('gefoldeter Beitrag über dem All-in landet im Side Pot', () => {
    expect(buildPots([c(0, 30), c(1, 80, true), c(2, 200), c(3, 200)])).toEqual([
      { amount: 120, eligible: [0, 2, 3] },
      { amount: 390, eligible: [2, 3] },
    ]);
  });
  it('Summe der Pots entspricht der Summe der Einsätze', () => {
    const contribs = [c(0, 13), c(1, 77, true), c(2, 150), c(3, 150), c(4, 5, true), c(5, 99)];
    const total = buildPots(contribs).reduce((s, p) => s + p.amount, 0);
    expect(total).toBe(13 + 77 + 150 + 150 + 5 + 99);
  });
  it('nicht gecallter Überschuss geht zurück', () => {
    expect(uncalledBet([c(0, 300), c(1, 100, true), c(2, 120)])).toEqual({ seat: 0, amount: 180 });
    expect(uncalledBet([c(0, 300), c(1, 300), c(2, 120)])).toBeNull();
  });
  it('Rest-Chip geht an den ersten Gewinner links vom Button', () => {
    expect(splitPot(101, [0, 2], [1, 2, 3, 0])).toEqual([
      { seat: 2, amount: 51 },
      { seat: 0, amount: 50 },
    ]);
    expect(splitPot(100, [0, 1, 2], [0, 1, 2])).toEqual([
      { seat: 0, amount: 34 },
      { seat: 1, amount: 33 },
      { seat: 2, amount: 33 },
    ]);
  });
});
