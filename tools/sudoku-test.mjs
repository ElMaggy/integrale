// Tests der Sudoku-Logik: Für jede Variante und Stufe werden Rätsel erzeugt und geprüft
// (gültige Lösung, genau eine Lösung, Leicht/Mittel ohne Raten lösbar, Laufzeit).
// Aufruf: node tools/sudoku-test.mjs [Anzahl je Kombination, Standard 4]
import assert from 'node:assert/strict';
import {
  VARIANTEN, STUFEN, erzeugen, modell, loesen, logischLoesbar, gueltigeLoesung, konflikte,
  chaosRegionen, einheiten, variante, erfuellt,
} from '../js/sudoku-logic.js';

const ANZAHL = +process.argv[2] || 4;

// Beziehungen
assert.ok(erfuellt('<', 2, 5) && !erfuellt('<', 5, 2));
assert.ok(erfuellt('w', 4, 5) && erfuellt('w', 5, 4) && !erfuellt('w', 4, 6));
assert.ok(erfuellt('s', 3, 6) && erfuellt('s', 6, 3) && !erfuellt('s', 3, 7));
assert.ok(erfuellt('o', 3, 7) && !erfuellt('o', 3, 4) && !erfuellt('o', 4, 8));

// Chaos-Regionen: 9 zusammenhängende Regionen mit je 9 Zellen
for (let t = 0; t < 20; t++) {
  const reg = chaosRegionen();
  const zaehl = new Map();
  reg.forEach((g) => zaehl.set(g, (zaehl.get(g) || 0) + 1));
  assert.equal(zaehl.size, 9);
  for (const z of zaehl.values()) assert.equal(z, 9);
}

// Einheiten: jede hat n Zellen
for (const v of VARIANTEN) {
  const p = erzeugen(v.id, 'leicht');
  for (const u of einheiten(v, p.regionen)) assert.equal(u.length, v.n, v.id);
}

let langsamste = { ms: 0 };
for (const v of VARIANTEN) {
  for (const s of STUFEN) {
    let vorgabenSumme = 0;
    for (let k = 0; k < ANZAHL; k++) {
      const t = Date.now();
      const p = erzeugen(v.id, s.id);
      const ms = Date.now() - t;
      if (ms > langsamste.ms) langsamste = { ms, v: v.id, s: s.id };
      const m = modell(p);
      assert.ok(gueltigeLoesung(p, p.loesung), `${v.id}/${s.id}: Lösung verletzt Regeln`);
      for (const i of m.aktiv) if (p.vorgaben[i]) assert.equal(p.vorgaben[i], p.loesung[i]);
      const r = loesen(m, p.vorgaben, { grenze: 2, knoten: 2_000_000 });
      assert.ok(!r.abgebrochen, `${v.id}/${s.id}: Prüfung abgebrochen`);
      assert.equal(r.anzahl, 1, `${v.id}/${s.id}: nicht eindeutig`);
      assert.deepEqual(r.loesung.filter((_, i) => m.aktiv.includes(i)), p.loesung.filter((_, i) => m.aktiv.includes(i)));
      if (s.id === 'leicht' || s.id === 'mittel') assert.ok(logischLoesbar(m, p.vorgaben), `${v.id}/${s.id}: nicht ohne Raten lösbar`);
      assert.equal(konflikte(p, p.loesung).size, 0);
      assert.equal(konflikte(p, p.vorgaben).size, 0);
      vorgabenSumme += m.aktiv.filter((i) => p.vorgaben[i]).length;
    }
    console.log(`${variante(v.id).name.padEnd(16)} ${s.name.padEnd(8)} Ø Vorgaben ${(vorgabenSumme / ANZAHL).toFixed(1)}`);
  }
}

// Konflikte: doppelte Zahl in einer Zeile wird erkannt
{
  const p = erzeugen('klassisch', 'leicht');
  const w = p.loesung.slice();
  w[1] = w[0];
  const k = konflikte(p, w);
  assert.ok(k.has(0) && k.has(1));
}

console.log(`Alle Sudoku-Tests bestanden. Langsamste Erzeugung: ${langsamste.ms} ms (${langsamste.v}, ${langsamste.s}).`);
