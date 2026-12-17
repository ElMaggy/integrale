// Tests für Wortschatz: Wörterbuch, Brett, Zugprüfung, Wertung, Spielende und Computer-Gegner.
// Aufruf: node tools/wortschatz-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ausBytes } from '../js/wortschatz-woerter.js';
import * as R from '../js/wortschatz-regeln.js';
import { botZug, zuegeFinden } from '../js/wortschatz-bot.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const wb = ausBytes(fs.readFileSync(path.join(root, 'daten', 'wortschatz.bin')));
let n = 0;
const test = (name, fn) => {
  fn();
  n++;
  console.log(`✓ ${name}`);
};

test('Wörterbuch kennt Grundformen, Beugungen und Umlaute', () => {
  for (const w of ['HAUS', 'HÄUSER', 'GEHT', 'GINGEN', 'ÄPFEL', 'STRASSE', 'ZOO', 'AXT', 'QUARK', 'SCHÖNSTEN', 'JA', 'AB']) assert.ok(wb.gueltig(w), w);
  for (const w of ['XYZ', 'HAUSX', 'QQ', 'KM', 'A', 'GEHTLIEF']) assert.ok(!wb.gueltig(w), w);
});

test('Zusammengesetzte Nomen', () => {
  for (const w of ['HAUSTÜR', 'ARBEITSZEIT', 'BLUMENTOPF', 'KINDERGARTEN', 'FUSSBALLSPIEL']) assert.ok(wb.gueltig(w), w);
});

test('Brett ist symmetrisch und hat die eigene Bonusverteilung', () => {
  const G = R.GROESSE;
  assert.equal(G, 13);
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      const b = R.BONUS[y * G + x];
      assert.equal(b, R.BONUS[x * G + y]);
      assert.equal(b, R.BONUS[y * G + (G - 1 - x)]);
      assert.equal(b, R.BONUS[(G - 1 - y) * G + x]);
    }
  const zahl = R.BONUS.reduce((m, b) => ((m[b] = (m[b] ?? 0) + 1), m), {});
  assert.deepEqual([zahl.B2, zahl.B3, zahl.W2, zahl.W3, zahl.S], [16, 16, 16, 8, 1]);
  assert.equal(R.BONUS[R.MITTE], 'S');
});

test('Beutel: 88 Steine mit 2 Jokern', () => {
  const b = R.neuerBeutel();
  assert.equal(b.length, 88);
  assert.equal(b.filter((x) => x === R.JOKER).length, 2);
});

const M = R.MITTE;
const leer = () => new Array(R.GROESSE * R.GROESSE).fill(null);
const wort = (w, start, schritt = 1) => [...w].map((b, k) => ({ i: start + k * schritt, b }));

test('Erstes Wort muss über die Mitte', () => {
  assert.equal(R.legungPruefen(leer(), wort('HAUS', 0), wb).ok, false);
  const p = R.legungPruefen(leer(), wort('HAUS', M - 1), wb);
  assert.ok(p.ok, p.fehler);
  // H(2) A(1) U(2) S(1): kein Bonus auf Feldern M-1..M+2
  assert.equal(p.punkte, 6);
});

test('Lücken, Diagonalen und lose Steine werden abgelehnt', () => {
  assert.equal(R.legungPruefen(leer(), [{ i: M, b: 'A' }, { i: M + 2, b: 'B' }], wb).ok, false);
  assert.equal(R.legungPruefen(leer(), [{ i: M, b: 'A' }, { i: M + 14, b: 'B' }], wb).ok, false);
  const b = leer();
  for (const s of wort('HAUS', M - 1)) b[s.i] = { b: s.b, j: false };
  assert.equal(R.legungPruefen(b, wort('ZOO', 0), wb).ok, false);
  // Zeilenumbruch zählt nicht als Nachbar
  assert.equal(R.legungPruefen(b, wort('AB', 12), wb).ok, false);
});

test('Anlegen mit Querwort und Bonusfeldern', () => {
  const b = leer();
  for (const s of wort('HAUS', M - 1)) b[s.i] = { b: s.b, j: false };
  // senkrecht unter das A von HAUS: AM
  const p = R.legungPruefen(b, [{ i: M + 13, b: 'M' }], wb);
  assert.ok(p.ok, p.fehler);
  assert.deepEqual(p.woerter.map((w) => w.wort), ['AM']);
  // Rubinfeld (Wort ×2) auf Zeile 4, Spalte 7: SOF über das A → SOFA = (1 + 3 + 4 + 1) × 2
  const q = R.legungPruefen(b, [{ i: 3 * 13 + 6, b: 'S' }, { i: 4 * 13 + 6, b: 'O' }, { i: 5 * 13 + 6, b: 'F' }], wb);
  assert.ok(q.ok, q.fehler);
  assert.equal(q.woerter[0].wort, 'SOFA');
  assert.equal(q.punkte, 18);
});

test('Unbekannte Wörter werden genannt', () => {
  const p = R.legungPruefen(leer(), wort('QXZ', M), wb);
  assert.equal(p.ok, false);
  assert.deepEqual(p.unbekannt, ['QXZ']);
});

test('Joker zählt 0, Jackpot bei 7 Steinen', () => {
  const p = R.legungPruefen(leer(), [{ i: M, b: 'Z', j: true }, { i: M + 1, b: 'O' }, { i: M + 2, b: 'O' }], wb);
  assert.ok(p.ok);
  assert.equal(p.punkte, 6);
  const q = R.legungPruefen(leer(), wort('GARTENS', M - 3), wb);
  assert.ok(q.ok, q.fehler);
  assert.ok(q.jackpot);
  assert.ok(q.punkte >= R.JACKPOT);
});

test('Spielablauf: Legen nimmt Steine aus der Bank und zieht nach', () => {
  const s = R.neuesSpiel(['A', 'B'], 0);
  s.spieler[0].bank = ['H', 'A', 'U', 'S', 'E', 'N', '*'];
  const r = R.legen(s, 0, wort('HAUS', M - 1), wb);
  assert.ok(r.ok, r.fehler);
  assert.equal(s.spieler[0].bank.length, 7);
  assert.equal(s.amZug, 1);
  assert.equal(s.beutel.length, 88 - 14 - 4);
  assert.equal(R.legen(s, 0, wort('EN', M + 3), wb).ok, false, 'nicht am Zug');
  assert.equal(R.legen(s, 1, [{ i: M + 3, b: 'Q' }], wb).ok, false);
});

test('Ende: wer ausspielt, bekommt die Reste der anderen', () => {
  const s = R.neuesSpiel(['A', 'B'], 0);
  s.beutel = [];
  s.spieler[0].bank = ['Z', 'O', 'O'];
  s.spieler[1].bank = ['Q', 'E'];
  const r = R.legen(s, 0, wort('ZOO', M), wb);
  assert.ok(r.ok);
  assert.ok(s.ende);
  assert.equal(s.spieler[1].punkte, -11);
  assert.equal(s.spieler[0].punkte, r.punkte + 11);
  assert.deepEqual(s.sieger, [0]);
});

test('Ende nach zwei Runden ohne Punkte', () => {
  const s = R.neuesSpiel(['A', 'B', 'C'], 0);
  for (let k = 0; k < 6; k++) R.passen(s, s.amZug);
  assert.ok(s.ende);
});

test('Tauschen und Aufgeben', () => {
  const s = R.neuesSpiel(['A', 'B', 'C'], 0);
  const vorher = [...s.spieler[0].bank];
  assert.ok(R.tauschen(s, 0, vorher.slice(0, 3)).ok);
  assert.equal(s.spieler[0].bank.length, 7);
  assert.equal(s.beutel.length, 88 - 21);
  assert.ok(R.aufgeben(s, 1).ok);
  assert.equal(s.amZug, 2, 'B wird übersprungen');
  R.passen(s, 2);
  assert.equal(s.amZug, 0);
  assert.ok(R.aufgeben(s, 0).ok);
  assert.ok(s.ende);
  assert.deepEqual(s.sieger, [2]);
});

test('Sicht verrät keine fremden Steine', () => {
  const s = R.neuesSpiel(['A', 'B'], 0);
  const v = R.sicht(s, 1);
  assert.equal(v.spieler[0].bank, null);
  assert.deepEqual(v.spieler[1].bank, s.spieler[1].bank);
  assert.equal(typeof v.beutel, 'number');
});

test('Zugsuche findet nur gültige Züge', () => {
  const s = R.neuesSpiel(['A', 'B'], 0);
  const zuege = zuegeFinden(s.brett, s.spieler[0].bank, wb);
  for (const z of zuege.slice(0, 300)) assert.ok(R.legungPruefen(s.brett, z.legung, wb).ok);
  assert.ok(zuegeFinden(R.neuesSpiel(['A', 'B']).brett, ['H', 'A', 'U', 'S', 'X', 'Q', 'Y'], wb).some((z) => z.woerter[0].wort === 'HAUS'));
});

test('Bot-Partien laufen fehlerfrei durch, Schwer schlägt Leicht', () => {
  const summe = { leicht: 0, schwer: 0 };
  for (let g = 0; g < 4; g++) {
    const s = R.neuesSpiel(['L', 'S'], g % 2);
    const st = ['leicht', 'schwer'];
    let zuege = 0;
    while (!s.ende && zuege++ < 300) {
      const z = botZug(s, s.amZug, wb, st[s.amZug]);
      const r = z.art === 'legen' ? R.legen(s, s.amZug, z.legung, wb) : z.art === 'tauschen' ? R.tauschen(s, s.amZug, z.steine) : R.passen(s, s.amZug);
      assert.ok(r.ok, r.fehler);
    }
    assert.ok(s.ende, 'Partie endet');
    summe.leicht += s.spieler[0].punkte;
    summe.schwer += s.spieler[1].punkte;
  }
  console.log(`  Durchschnitt Leicht ${summe.leicht / 4}, Schwer ${summe.schwer / 4}`);
  assert.ok(summe.schwer > summe.leicht);
});

console.log(`\n${n} Tests bestanden.`);
