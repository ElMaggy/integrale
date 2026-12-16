// Tests für Billard: Physik-Grundlagen, 8-Ball-Regeln und ganze Bot-Partien.
// Aufruf: node tools/billard-test.mjs
import assert from 'node:assert/strict';
import { Simulation, aufbauen, R, W, H } from '../js/billard-physik.js';
import { neuesSpiel, auswerten, erlaubteZiele } from '../js/billard-regeln.js';
import { botZug } from '../js/billard-bot.js';

let seed = 42;
const zufall = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const rand = (n) => Math.floor(zufall() * n);
let ok = 0;
const test = (name, fn) => { fn(); ok++; console.log('ok', name); };

const kugel = (n, x, y) => ({ n, x, y, drin: true });
const stand = (kugeln, extra = {}) => ({
  kugeln, namen: ['A', 'B'], amZug: 0, gruppen: [null, null], inDerHand: false, anstoss: false,
  sieger: null, meldung: '', foul: false, stossNr: 5, ...extra,
});
const erg = (e) => ({ ersteBeruehrung: null, versenkt: [], bandeNachKontakt: false, weisseVersenkt: false, ...e });

test('Dreieck: 15 Kugeln, 8 in der Mitte, keine Überlappung', () => {
  const k = aufbauen(rand);
  assert.equal(k.length, 16);
  for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++) assert.ok(Math.hypot(k[i].x - k[j].x, k[i].y - k[j].y) >= 2 * R);
  const reihe2 = k.filter((b) => Math.abs(b.x - k[8].x) < 0.01);
  assert.equal(reihe2.length, 3);
});

test('Gerader Stoß versenkt in der Ecke', () => {
  const s = new Simulation([kugel(0, 50, 50), kugel(1, 30, 30)], { winkel: Math.atan2(-1, -1), kraft: 0.3 }).bisZumEnde();
  assert.deepEqual(s.ergebnis.versenkt, [1]);
  assert.equal(s.ergebnis.ersteBeruehrung, 1);
});

test('Kugel an der Bande entlang fällt nicht in die Mitteltasche', () => {
  const s = new Simulation([kugel(0, 30, R + 0.01)], { winkel: 0, kraft: 0.35 }).bisZumEnde();
  assert.ok(s.k[0].drin || s.k[0].x > W - 20, 'nicht in der Mitte versenkt');
});

test('Rückläufer zieht die Weiße zurück', () => {
  const s = new Simulation([kugel(0, 50, 60), kugel(1, 100, 60)], { winkel: 0, kraft: 0.4, effet: -1 }).bisZumEnde();
  assert.ok(s.k[0].x < 60);
});

test('Foul: Weiße versenkt gibt Gegner Ball in der Hand', () => {
  const st = stand([kugel(0, 10, 10), kugel(1, 100, 60), kugel(8, 150, 60)]);
  const k = st.kugeln.map((b) => (b.n === 0 ? { ...b, drin: false } : b));
  const neu = auswerten(st, k, erg({ ersteBeruehrung: 1, weisseVersenkt: true }));
  assert.equal(neu.amZug, 1);
  assert.equal(neu.inDerHand, true);
  assert.ok(neu.kugeln[0].drin, 'Weiße wieder auf dem Tisch');
});

test('Erste versenkte Kugel bestimmt die Gruppe', () => {
  const st = stand([kugel(0, 10, 10), kugel(3, 100, 60), kugel(8, 150, 60), kugel(12, 120, 30)]);
  const k = st.kugeln.map((b) => (b.n === 3 ? { ...b, drin: false } : b));
  const neu = auswerten(st, k, erg({ ersteBeruehrung: 3, versenkt: [3] }));
  assert.deepEqual(neu.gruppen, ['voll', 'halb']);
  assert.equal(neu.amZug, 0);
});

test('Fremde Kugel zuerst getroffen ist Foul', () => {
  const st = stand([kugel(0, 10, 10), kugel(3, 100, 60), kugel(8, 150, 60), kugel(12, 120, 30)], { gruppen: ['voll', 'halb'] });
  const neu = auswerten(st, st.kugeln, erg({ ersteBeruehrung: 12, bandeNachKontakt: true }));
  assert.equal(neu.foul, true);
  assert.equal(neu.amZug, 1);
});

test('Keine Bande nach dem Treffer ist Foul', () => {
  const st = stand([kugel(0, 10, 10), kugel(3, 100, 60), kugel(8, 150, 60)], { gruppen: ['voll', 'halb'] });
  const neu = auswerten(st, st.kugeln, erg({ ersteBeruehrung: 3 }));
  assert.equal(neu.foul, true);
});

test('8 zu früh versenkt verliert', () => {
  const st = stand([kugel(0, 10, 10), kugel(3, 100, 60), kugel(8, 150, 60)], { gruppen: ['voll', 'halb'] });
  const k = st.kugeln.map((b) => (b.n === 8 ? { ...b, drin: false } : b));
  const neu = auswerten(st, k, erg({ ersteBeruehrung: 3, versenkt: [8] }));
  assert.equal(neu.sieger, 1);
});

test('8 nach der eigenen Gruppe gewinnt, mit Weißer versenkt verliert', () => {
  const st = stand([kugel(0, 10, 10), kugel(8, 150, 60), kugel(12, 120, 30)], { gruppen: ['voll', 'halb'] });
  assert.deepEqual(erlaubteZiele(st), [8]);
  const k = st.kugeln.map((b) => (b.n === 8 ? { ...b, drin: false } : b));
  assert.equal(auswerten(st, k, erg({ ersteBeruehrung: 8, versenkt: [8] })).sieger, 0);
  assert.equal(auswerten(st, k, erg({ ersteBeruehrung: 8, versenkt: [8], weisseVersenkt: true })).sieger, 1);
});

test('8 beim Anstoß wird wieder aufgesetzt', () => {
  const st = stand([kugel(0, 10, 10), kugel(1, 100, 60), kugel(8, 150, 60)], { anstoss: true });
  const k = st.kugeln.map((b) => (b.n === 8 ? { ...b, drin: false } : b));
  const neu = auswerten(st, k, erg({ ersteBeruehrung: 1, versenkt: [8] }));
  assert.equal(neu.sieger, null);
  assert.ok(neu.kugeln.find((b) => b.n === 8).drin);
});

test('Bot gegen Bot: Partien enden mit einem Sieger', () => {
  for (const staerke of ['leicht', 'schwer']) {
    let zuege = 0;
    let st = neuesSpiel(['A', 'B'], 0, rand);
    const t0 = performance.now();
    let langsamster = 0;
    while (st.sieger === null && zuege < 400) {
      const z0 = performance.now();
      const { weisse, stoss } = botZug(st, staerke, zufall);
      langsamster = Math.max(langsamster, performance.now() - z0);
      let kugeln = st.kugeln;
      if (weisse) kugeln = kugeln.map((b) => (b.n === 0 ? { ...b, x: weisse.x, y: weisse.y } : b));
      const sim = new Simulation(kugeln, stoss).bisZumEnde();
      st = auswerten({ ...st, kugeln }, sim.kugeln(), sim.ergebnis);
      zuege++;
    }
    console.log(`   ${staerke}: ${zuege} Stöße, ${((performance.now() - t0) / 1000).toFixed(1)} s, langsamster Zug ${langsamster.toFixed(0)} ms, ${st.meldung}`);
    assert.notEqual(st.sieger, null);
  }
});

console.log(`${ok} Tests bestanden.`);
