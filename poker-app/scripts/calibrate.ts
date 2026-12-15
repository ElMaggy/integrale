import { makeProfile } from '../src/ai/profiles';
import type { Difficulty, StyleId } from '../src/ai/profiles';
import { simulate } from '../tests/ai/sim';

const fmt = (x: number) => x.toFixed(1).padStart(7);
const styles: StyleId[] = ['fels', 'station', 'hai', 'maniac', 'profi'];
for (const d of ['easy', 'medium', 'hard'] as Difficulty[]) {
  const r = simulate(styles.map((s) => makeProfile(s, d)), 3000, 11);
  console.log(d, styles.map((s, i) => `${s}:${fmt(r.bb100[i])} vpip ${(r.vpip[i] * 100).toFixed(0)}%`).join(' | '));
}
// Schwierigkeitsgrade gegeneinander, gleicher Stil.
const mix: [StyleId, Difficulty][] = [['profi', 'easy'], ['profi', 'medium'], ['profi', 'hard'], ['profi', 'easy'], ['profi', 'medium'], ['profi', 'hard']];
const t0 = Date.now();
const r = simulate(mix.map(([s, d]) => makeProfile(s, d)), 6000, 5);
console.log('profi e/m/h:', r.bb100.map(fmt).join(' '), `${Date.now() - t0} ms`);
const mix2: [StyleId, Difficulty][] = [['hai', 'easy'], ['hai', 'medium'], ['hai', 'hard'], ['station', 'easy'], ['station', 'medium'], ['station', 'hard']];
const r2 = simulate(mix2.map(([s, d]) => makeProfile(s, d)), 6000, 6);
console.log('hai e/m/h, station e/m/h:', r2.bb100.map(fmt).join(' '));
console.log(JSON.stringify(r.actions[2]));
