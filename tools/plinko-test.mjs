// Tests für Plinko: Auszahlungstabellen und Physik. Aufruf: node tools/plinko-test.mjs
import assert from 'node:assert/strict';
import { REIHEN, RISIKEN, multiplikatoren, auszahlungsquote, wahrscheinlichkeit, gewinn } from '../js/plinko-logic.js';
import { simuliere, neueKugel, schritt, PHYSIK } from '../js/plinko-physik.js';

for (const n of REIHEN) {
  let p = 0;
  for (let k = 0; k <= n; k++) p += wahrscheinlichkeit(n, k);
  assert.ok(Math.abs(p - 1) < 1e-3, `Verteilung ${n} summiert zu ${p}`);
  for (const r of RISIKEN) {
    const m = multiplikatoren(n, r);
    assert.equal(m.length, n + 1);
    assert.deepEqual(m, [...m].reverse(), 'symmetrisch');
    const q = auszahlungsquote(n, r);
    console.log(`${n} Reihen, ${r}: Auszahlungsquote ${(q * 100).toFixed(2)} %, höchster Multiplikator ${m[0]}`);
    assert.ok(q > 0.975 && q < 0.985, `Quote ${n}/${r} = ${q}`);
  }
}

assert.equal(gewinn(10, 0.2), 2);
assert.equal(gewinn(10, 1.1), 11);
assert.equal(gewinn(3, 0.3), 0);

// Die Kugel bleibt im Brett und kommt immer unten an.
for (const n of REIHEN) {
  for (let i = 0; i < 300; i++) {
    const k = neueKugel(Math.random);
    let s = 0;
    let fach = null;
    while (fach === null) {
      fach = schritt(k, n, Math.random);
      assert.ok(Math.abs(k.x) < n / 2 + 1.5, 'Kugel verlässt das Brett');
      assert.ok(++s < 20 / PHYSIK.dt, 'Kugel bleibt hängen');
    }
    assert.ok(fach >= 0 && fach <= n);
  }
}

// Die Physik passt noch zur gemessenen Verteilung (sonst stimmen die Quoten nicht mehr).
for (const n of [8, 12]) {
  const N = 30000;
  const z = Array(n + 1).fill(0);
  for (let i = 0; i < N; i++) z[simuliere(n, Math.random)]++;
  for (let k = 0; k <= n; k++) {
    const erwartet = wahrscheinlichkeit(n, k) * N;
    assert.ok(Math.abs(z[k] - erwartet) < 5 * Math.sqrt(erwartet) + 5, `${n} Reihen, Fach ${k}: ${z[k]} statt ${erwartet.toFixed(0)}`);
  }
}
console.log('Plinko-Tests bestanden.');
