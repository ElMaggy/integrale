// Tests der Plinko-Logik. Aufruf: node tools/plinko-test.mjs
import assert from 'node:assert/strict';
import { REIHEN, RISIKEN, multiplikatoren, auszahlungsquote, wahrscheinlichkeit, fallweg, fachAusWeg, gewinn } from '../js/plinko-logic.js';

for (const n of REIHEN) {
  let p = 0;
  for (let k = 0; k <= n; k++) p += wahrscheinlichkeit(n, k);
  assert.ok(Math.abs(p - 1) < 1e-12);
  for (const r of RISIKEN) {
    const m = multiplikatoren(n, r);
    assert.equal(m.length, n + 1);
    assert.deepEqual(m, [...m].reverse(), 'symmetrisch');
    const q = auszahlungsquote(n, r);
    console.log(`${n} Reihen, ${r}: Auszahlungsquote ${(q * 100).toFixed(2)} %, höchster Multiplikator ${m[0]}`);
    assert.ok(q > 0.97 && q < 0.99, `Quote ${n}/${r} = ${q}`);
  }
}

assert.equal(fachAusWeg([0, 0, 0, 0, 0, 0, 0, 0]), 0);
assert.equal(fachAusWeg([1, 0, 1, 1, 0, 0, 0, 1]), 4);
assert.equal(gewinn(10, 0.2), 2);
assert.equal(gewinn(10, 1.1), 11);
assert.equal(gewinn(3, 0.3), 0);

// Zufallsweg: Verteilung der Fächer passt zur Binomialverteilung
const n = 8, N = 200000, zaehler = Array(n + 1).fill(0);
for (let i = 0; i < N; i++) {
  const w = fallweg(n);
  assert.equal(w.length, n);
  zaehler[fachAusWeg(w)]++;
}
for (let k = 0; k <= n; k++) {
  const erwartet = wahrscheinlichkeit(n, k) * N;
  assert.ok(Math.abs(zaehler[k] - erwartet) < 5 * Math.sqrt(erwartet) + 5, `Fach ${k}: ${zaehler[k]} statt ${erwartet}`);
}
console.log('Plinko-Tests bestanden.');
