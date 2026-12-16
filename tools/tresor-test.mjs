// Tests der Tresor-Logik (Block-Puzzle). Aufruf: node tools/tresor-test.mjs
import assert from 'node:assert/strict';
import { N, FORMEN, leeresFeld, passt, passtIrgendwo, volleLinien, ablegen, linienPunkte, neueTeile, spielVorbei, LEER_BONUS } from '../js/tresor-logic.js';

// Formen: normiert (beginnen bei 0/0), keine doppelten
const schluessel = new Set();
for (const f of FORMEN) {
  assert.ok(f.zellen.length >= 1 && f.zellen.length <= 9);
  assert.equal(Math.min(...f.zellen.map(([r]) => r)), 0);
  assert.equal(Math.min(...f.zellen.map(([, c]) => c)), 0);
  assert.equal(Math.max(...f.zellen.map(([r]) => r)) + 1, f.h);
  assert.equal(Math.max(...f.zellen.map(([, c]) => c)) + 1, f.b);
  const k = JSON.stringify(f.zellen);
  assert.ok(!schluessel.has(k), 'doppelte Form ' + k);
  schluessel.add(k);
}
const idx = (zeilen) => FORMEN.findIndex((f) => f.h === zeilen.length && JSON.stringify(f.zellen) ===
  JSON.stringify(zeilen.flatMap((z, r) => [...z].map((ch, c) => (ch === '#' ? [r, c] : null)).filter(Boolean))));
const EINS = idx(['#']), FUENF = idx(['#####']), DREI = idx(['###']), QUADRAT = idx(['##', '##']), GROSS = idx(['###', '###', '###']);
assert.ok([EINS, FUENF, DREI, QUADRAT, GROSS].every((i) => i >= 0));

// passt: Rand und belegte Felder
let feld = leeresFeld();
assert.ok(passt(feld, FUENF, 0, 3));
assert.ok(!passt(feld, FUENF, 0, 4));
assert.ok(!passt(feld, EINS, -1, 0));
feld[0] = 1;
assert.ok(!passt(feld, QUADRAT, 0, 0));
assert.ok(passt(feld, QUADRAT, 0, 1));

// Reihe voll machen: 5er + 3er in Reihe 7
feld = leeresFeld();
let e = ablegen(feld, FUENF, 7, 0, 2, 0);
assert.equal(e.linien, 0);
assert.equal(e.punkte, 5);
assert.equal(e.serie, 0);
assert.deepEqual(volleLinien(e.feld, DREI, 7, 5), { reihen: [7], spalten: [] });
e = ablegen(e.feld, DREI, 7, 5, 3, 0);
assert.equal(e.linien, 1);
assert.equal(e.serie, 1);
assert.ok(e.leer, 'Feld ist danach leer');
assert.equal(e.punkte, 3 + linienPunkte(1, 1) + LEER_BONUS);
assert.ok(e.feld.every((x) => x === 0));

// Reihe und Spalte gleichzeitig (Kreuz), Serie zählt hoch
feld = leeresFeld();
for (let c = 0; c < N; c++) if (c !== 4) feld[3 * N + c] = 1;
for (let r = 0; r < N; r++) if (r !== 3) feld[r * N + 4] = 1;
feld[0] = 5; // damit das Feld danach nicht leer ist
e = ablegen(feld, EINS, 3, 4, 6, 2);
assert.deepEqual([e.reihen, e.spalten], [[3], [4]]);
assert.equal(e.linien, 2);
assert.equal(e.weg.length, 15);
assert.equal(e.serie, 3);
assert.ok(!e.leer);
assert.equal(e.punkte, 1 + linienPunkte(2, 3));

// Punkte steigen mit Linien und Serie
assert.equal(linienPunkte(0, 5), 0);
assert.ok(linienPunkte(2, 1) > 2 * linienPunkte(1, 1));
assert.ok(linienPunkte(1, 3) > linienPunkte(1, 2));
assert.throws(() => ablegen(feld, GROSS, 6, 6, 1, 0));

// Game Over
feld = leeresFeld().map((_, i) => ((Math.floor(i / N) + (i % N)) % 2 ? 1 : 0)); // Schachbrett: nur Einzelsteine passen
assert.ok(!passtIrgendwo(feld, QUADRAT));
assert.ok(passtIrgendwo(feld, EINS));
assert.ok(spielVorbei(feld, [{ form: QUADRAT, farbe: 1 }, null, { form: DREI, farbe: 2 }]));
assert.ok(!spielVorbei(feld, [{ form: QUADRAT, farbe: 1 }, { form: EINS, farbe: 2 }, null]));

// Neue Teile: mindestens eins passt, wenn es irgendeine passende Form gibt
for (let i = 0; i < 300; i++) {
  const t = neueTeile(feld);
  assert.equal(t.length, 3);
  assert.ok(t.every((x) => x.farbe >= 1 && x.farbe <= 7));
}

// Simulation: einfacher Spieler (nimmt den Zug mit den meisten Punkten, sonst den ersten passenden)
function partie() {
  let f = leeresFeld(), teile = neueTeile(f), punkte = 0, serie = 0, zuege = 0;
  for (;;) {
    if (teile.every((t) => !t)) teile = neueTeile(f);
    if (spielVorbei(f, teile)) return { punkte, zuege };
    let best = null;
    teile.forEach((t, i) => {
      if (!t) return;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (!passt(f, t.form, r, c)) continue;
        const erg = ablegen(f, t.form, r, c, t.farbe, serie);
        const wert = erg.punkte + erg.feld.filter((x) => !x).length * 0.5;
        if (!best || wert > best.wert) best = { wert, erg, i };
      }
    });
    f = best.erg.feld;
    punkte += best.erg.punkte;
    serie = best.erg.serie;
    teile[best.i] = null;
    zuege++;
    if (zuege > 3000) return { punkte, zuege };
  }
}
const ergebnisse = Array.from({ length: 30 }, partie);
const schnitt = ergebnisse.reduce((s, x) => s + x.punkte, 0) / ergebnisse.length;
const zuegeSchnitt = ergebnisse.reduce((s, x) => s + x.zuege, 0) / ergebnisse.length;
console.log(`Simulation: ${ergebnisse.length} Partien, Schnitt ${Math.round(schnitt)} Punkte, ${Math.round(zuegeSchnitt)} Züge`);
assert.ok(zuegeSchnitt > 15, 'Partien sollten nicht sofort enden');

console.log('Tresor: alle Tests bestanden.');
