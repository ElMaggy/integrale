import { describe, expect, it } from 'vitest';
import { createGame, createRng, getLegalActions, getPlayerView, parseCards, startHand } from '../../src/engine';
import { estimateEquity } from '../../src/ai/equity';
import { preflopPercentile } from '../../src/ai/preflop';
import { lineup, makeProfile } from '../../src/ai/profiles';
import type { Difficulty, StyleId } from '../../src/ai/profiles';
import { decide } from '../../src/ai/strategy';
import { simulate } from './sim';

describe('Starthände', () => {
  it('ordnet bekannte Hände plausibel ein', () => {
    const pct = (t: string) => preflopPercentile(...(parseCards(t) as [number, number]));
    expect(pct('As Ad')).toBeLessThan(0.01);
    expect(pct('Ks Kd')).toBeLessThan(pct('As Ks'));
    expect(pct('As Ks')).toBeLessThan(pct('As Kd'));
    expect(pct('As Kd')).toBeLessThan(0.08);
    expect(pct('7s 2d')).toBeGreaterThan(0.95);
    expect(pct('Js Ts')).toBeLessThan(pct('Jd 5c'));
  });
});

describe('Gewinnchance', () => {
  const rng = createRng(1);
  it('Asse gegen eine Zufallshand gewinnen rund 85 Prozent', () => {
    const eq = estimateEquity(parseCards('As Ad'), [], 1, 20000, rng);
    expect(eq).toBeGreaterThan(0.83);
    expect(eq).toBeLessThan(0.87);
  });
  it('mehr Gegner und engere Ranges senken die Gewinnchance', () => {
    const hole = parseCards('Kh Qh');
    const one = estimateEquity(hole, [], 1, 8000, rng);
    const four = estimateEquity(hole, [], 4, 8000, rng);
    const tight = estimateEquity(hole, [], 1, 8000, rng, 0.15);
    expect(four).toBeLessThan(one - 0.2);
    expect(tight).toBeLessThan(one - 0.08);
  });
  it('fertige Nuts am River sind 100 Prozent', () => {
    expect(estimateEquity(parseCards('As Ks'), parseCards('Qs Js Ts 2d 3c'), 3, 500, rng)).toBe(1);
  });
});

describe('Bots', () => {
  const styles: StyleId[] = ['fels', 'station', 'hai', 'maniac', 'profi'];

  it('spielen in jeder Stufe nur gültige Aktionen und unterscheiden sich im Stil', () => {
    for (const d of ['easy', 'medium', 'hard'] as Difficulty[]) {
      const r = simulate([...styles.map((s) => makeProfile(s, d)), makeProfile('hai', d)], 1500, 3);
      const [fels, station, , maniac] = r.vpip;
      expect(fels).toBeLessThan(0.3);
      expect(station).toBeGreaterThan(0.45);
      expect(maniac).toBeGreaterThan(0.45);
      const raiseShare = (i: number) => r.actions[i].raise / (r.actions[i].raise + r.actions[i].call + 1);
      expect(raiseShare(3)).toBeGreaterThan(raiseShare(1) * 2); // Maniac erhöht viel öfter als die Calling Station
    }
  }, 60000);

  it('Rangfolge der Schwierigkeitsgrade: Schwer schlägt Mittel schlägt Leicht', () => {
    const order: Difficulty[] = ['easy', 'medium', 'hard', 'easy', 'medium', 'hard'];
    const total = { easy: 0, medium: 0, hard: 0 };
    for (const [style, seed] of [['profi', 5], ['hai', 8]] as [StyleId, number][]) {
      const r = simulate(order.map((d) => makeProfile(style, d)), 6000, seed);
      order.forEach((d, i) => (total[d] += r.bb100[i]));
    }
    expect(total.hard).toBeGreaterThan(total.medium);
    expect(total.medium).toBeGreaterThan(total.easy + 20);
    expect(total.easy).toBeLessThan(0);
  }, 60000);

  it('antworten am vollen Tisch in unter 300 ms', () => {
    const profiles = lineup('hard', 8);
    let state = createGame({ smallBlind: 10, bigBlind: 20 }, Array.from({ length: 9 }, (_, i) => ({ name: `B${i}`, stack: 2000 })));
    state = startHand(state, 4).state;
    const rng = createRng(2);
    const view = { ...getPlayerView(state, state.toAct!), board: state.deck.slice(30, 33) };
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) decide({ view, legal: getLegalActions(state)!, profile: profiles[0] }, rng);
    expect((performance.now() - t0) / 10).toBeLessThan(300);
  });

  it('Tischbesetzung folgt dem Schwierigkeitsgrad', () => {
    expect(lineup('easy', 5).every((p) => p.style === 'fels' || p.style === 'station')).toBe(true);
    expect(lineup('medium', 5).filter((p) => p.style === 'hai')).toHaveLength(1);
    expect(lineup('hard', 5).filter((p) => p.style === 'maniac')).toHaveLength(1);
  });
});
