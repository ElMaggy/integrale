// Tests der Roulette-Logik. Aufruf: node tools/roulette-test.mjs
import assert from 'node:assert/strict';
import { BETS, WHEEL_ORDER, RED, settle, colorOf } from '../js/roulette-logic.js';

assert.equal(WHEEL_ORDER.length, 37);
assert.equal(new Set(WHEEL_ORDER).size, 37);
assert.equal(RED.size, 18);
// Im Kessel wechseln sich Rot und Schwarz ab
for (let i = 1; i < 36; i++) assert.notEqual(colorOf(WHEEL_ORDER[i]), colorOf(WHEEL_ORDER[i + 1]));

const byType = {};
for (const b of Object.values(BETS)) {
  // Jede Wette hat exakt 36/37 Auszahlungsquote
  const ev = (b.numbers.length / 37) * (b.payout + 1);
  assert.ok(Math.abs(ev - 36 / 37) < 1e-12, b.id);
  assert.ok(b.numbers.every((n) => n >= 0 && n <= 36), b.id);
  const t = b.id.replace(/[\d-]+$/, '');
  byType[t] = (byType[t] || 0) + 1;
}
// Anzahl Wetten je Art (Standardtisch)
assert.equal(byType.n, 37);
assert.equal(Object.keys(BETS).filter((k) => /^s\d+-\d+$/.test(k) && !k.startsWith('s0-')).length, 57);
assert.equal(byType.c, 22);
assert.equal(byType.t, 12);
assert.equal(byType.six, 11);

assert.deepEqual(BETS['s2-3'].numbers, [2, 3]);
assert.deepEqual(BETS['s1-4'].numbers, [1, 4]);
assert.deepEqual(BETS['c1'].numbers, [1, 2, 4, 5]);
assert.deepEqual(BETS['t1'].numbers, [1, 2, 3]);
assert.deepEqual(BETS['k1'].numbers.slice(0, 3), [1, 4, 7]);
assert.deepEqual(BETS['k3'].numbers.slice(0, 3), [3, 6, 9]);

const r = settle({ n17: 10, rot: 20, schwarz: 5, d2: 10 }, 17);
assert.equal(r.total, 10 * 36 + 5 * 2 + 10 * 3); // 17 ist schwarz
const z = settle({ rot: 10, n0: 1 }, 0);
assert.equal(z.total, 36);
console.log('Alle Roulette-Tests bestanden.');
