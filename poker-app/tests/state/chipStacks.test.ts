import { describe, expect, it } from 'vitest';
import { chipStacks } from '../../src/state/chipStacks';

const show = (amount: number, maxStacks?: number, maxHigh?: number) => chipStacks(amount, maxStacks, maxHigh).map((s) => [s.value, s.count]);

describe('Chip-Stapel', () => {
  it('zerlegt Beträge in möglichst wenige Chips, große Werte zuerst', () => {
    expect(show(20)).toEqual([[5, 4]]);
    expect(show(59)).toEqual([[25, 2], [5, 1], [1, 4]]);
    expect(show(560)).toEqual([[500, 1], [25, 2], [5, 2]]);
    expect(show(2000)).toEqual([[1000, 2]]);
  });

  it('nichts bei 0 oder negativem Betrag', () => {
    expect(show(0)).toEqual([]);
    expect(show(-50)).toEqual([]);
  });

  it('begrenzt die Darstellung: höchstens vier Stapel, die wertvollsten, mit je höchstens fünf Chips', () => {
    expect(show(5754)).toEqual([[5000, 1], [500, 1], [100, 2], [25, 2]]);
    expect(show(4000)).toEqual([[1000, 4]]);
    expect(show(900000)[0]).toEqual([25000, 5]);
    expect(show(5754, 5, 6)).toHaveLength(5);
  });
});
