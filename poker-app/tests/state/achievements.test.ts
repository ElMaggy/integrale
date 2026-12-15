import { describe, expect, it } from 'vitest';
import { evaluate } from '../../src/engine';
import { parseCards } from '../../src/engine/cards';
import { DAILY_REWARD, achievements, award, dailyFor, dailyState, dayKey } from '../../src/state/achievements';
import type { HandFacts } from '../../src/state/achievements';
import { defaultProfile } from '../../src/state/persistence';

const facts = (patch: Partial<HandFacts> = {}): HandFacts => ({ net: -20, won: 0, bigBlind: 20, showdown: false, winningScore: null, allInWon: false, bluffWon: false, variant: 'holdem', tournament: false, ...patch });
const day = new Date(2026, 11, 3, 12);

describe('Erfolge', () => {
  it('Kennungen sind eindeutig', () => {
    const ids = achievements().map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(20);
  });

  it('eine verlorene Hand schaltet nichts frei', () => {
    const r = award(defaultProfile(), facts(), day);
    expect(r.unlocked).toHaveLength(0);
    expect(r.profile.streak).toBe(0);
  });

  it('Zähl-Erfolg, Hand-Erfolg und Spielzug werden einmal freigeschaltet', () => {
    const p = { ...defaultProfile(), handsPlayed: 10 };
    const royal = evaluate(parseCards('As Ks Qs Js Ts'));
    const r = award(p, facts({ net: 500, won: 700, showdown: true, winningScore: royal, allInWon: true }), day);
    expect(r.unlocked.map((a) => a.id).filter((id) => !id.startsWith('daily')).sort()).toEqual(['allin', 'hands10', 'royal', 'straightflush']);
    const again = award(r.profile, facts({ net: 500, won: 700, showdown: true, winningScore: royal, allInWon: true }), day).unlocked.map((a) => a.id);
    for (const id of ['allin', 'hands10', 'royal', 'straightflush']) expect(again).not.toContain(id);
  });

  it('fünf Siege in Folge; eine Niederlage setzt die Serie zurück', () => {
    let p = defaultProfile();
    for (let i = 0; i < 4; i++) p = award(p, facts({ net: 40, won: 60 }), day).profile;
    p = award(p, facts(), day).profile;
    expect(p.streak).toBe(0);
    let last = award(p, facts({ net: 40, won: 60 }), day);
    for (let i = 0; i < 4; i++) last = award(last.profile, facts({ net: 40, won: 60 }), day);
    expect(last.unlocked.map((a) => a.id)).toContain('streak5');
  });

  it('Varianten und Turnier', () => {
    expect(award(defaultProfile(), facts({ net: 40, won: 60, variant: 'omaha' }), day).unlocked.map((a) => a.id)).toContain('omaha');
    const flushShort = 6 * 13 ** 5; // Short-Deck-Zahl: zählt nicht für die Hand-Erfolge
    expect(award(defaultProfile(), facts({ net: 40, won: 60, variant: 'shortdeck', showdown: true, winningScore: flushShort }), day).unlocked.map((a) => a.id).filter((id) => !id.startsWith('daily'))).toEqual(['shortdeck']);
    const after = award({ ...defaultProfile(), tournaments: 1, tournamentWins: 1, tournamentCashes: 1 }, null, day);
    expect(after.unlocked.map((a) => a.id).sort()).toEqual(['sng1', 'sngcash', 'sngwin']);
  });
});

describe('Tägliche Herausforderung', () => {
  it('die Aufgabe hängt nur vom Datum ab', () => {
    expect(dayKey(day)).toBe('2026-12-03');
    expect(dailyFor('2026-12-03').id).toBe(dailyFor('2026-12-03').id);
    const seen = new Set(Array.from({ length: 60 }, (_, i) => dailyFor(dayKey(new Date(2026, 0, 1 + i))).id));
    expect(seen.size).toBeGreaterThan(3);
  });

  it('Fortschritt, Belohnung genau einmal, neuer Tag beginnt bei 0', () => {
    const task = dailyFor(dayKey(day));
    // Eine Hand, die bei jeder Aufgabe zählt.
    const good = facts({ net: 2000, won: 2400, showdown: false });
    const strong = facts({ net: 2000, won: 2400, showdown: true, winningScore: evaluate(parseCards('As Ks Qs Js Ts')) });
    const step = (f: HandFacts) => task.step(f);
    const pick = step(good) > 0 ? good : strong;
    let p = defaultProfile();
    let completed = 0;
    for (let i = 0; i < task.goal + 3; i++) {
      const r = award(p, pick, day);
      p = r.profile;
      if (r.dailyCompleted) completed++;
    }
    expect(completed).toBe(1);
    expect(p.bankroll).toBe(defaultProfile().bankroll + DAILY_REWARD);
    expect(p.dailyDone).toBe(1);
    expect(dailyState(p, dayKey(day)).done).toBe(true);
    expect(dailyState(p, '2026-12-04')).toMatchObject({ progress: 0, done: false });
  });
});
