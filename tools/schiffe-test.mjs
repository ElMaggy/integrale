// Tests für Schiffe versenken: Regeln, Flottenprüfung und Bot-Partien.
// Aufruf: node tools/schiffe-test.mjs
import assert from 'node:assert/strict';
import {
  FLOTTE, flotteGueltig, zufallsFlotte, neuesBrett, schiessen, sicht, naechsterAmZug, passt, uebrig, sicherFrei,
} from '../js/schiffe-regeln.js';
import { botSchuss } from '../js/schiffe-bot.js';

let seed = 7;
const zufall = (n) => Math.floor(((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * n);
let ok = 0;
const test = (name, fn) => { fn(); ok++; console.log('ok', name); };

test('Zufallsflotte ist gültig (mit und ohne Abstand)', () => {
  for (let i = 0; i < 300; i++) {
    assert.ok(flotteGueltig(zufallsFlotte(zufall, true), true));
    assert.ok(flotteGueltig(zufallsFlotte(zufall, false), false));
  }
});

test('Ungültige Flotten werden abgelehnt', () => {
  const f = zufallsFlotte(zufall, true);
  assert.equal(flotteGueltig(f.slice(1), true), false);
  assert.equal(flotteGueltig([{ ...f[0], x: 9, quer: true }, ...f.slice(1)], true), false);
  assert.equal(flotteGueltig([{ ...f[0], laenge: 2 }, ...f.slice(1)], true), false);
  assert.equal(flotteGueltig([{ ...f[0], x: 1.5 }, ...f.slice(1)], true), false);
  assert.equal(flotteGueltig(null, true), false);
});

test('Abstand: Berühren an der Ecke nur ohne Abstandsregel', () => {
  const a = { x: 0, y: 0, laenge: 2, quer: true };
  const b = { x: 2, y: 1, laenge: 3, quer: true };
  assert.equal(passt(b, [a], true), false);
  assert.equal(passt(b, [a], false), true);
  assert.equal(passt({ x: 1, y: 0, laenge: 2, quer: false }, [a], false), false); // Überlappung
});

test('Schießen: Wasser, Treffer, versenkt, Ende', () => {
  const schiffe = FLOTTE.map((t, i) => ({ x: 0, y: i * 2, laenge: t.laenge, quer: true }));
  const b = neuesBrett(schiffe);
  assert.equal(schiessen(b, 9, 9).ergebnis, 'wasser');
  assert.equal(schiessen(b, 9, 9).ergebnis, 'ungueltig');
  assert.equal(schiessen(b, 0, 8).ergebnis, 'treffer');
  const r = schiessen(b, 1, 8);
  assert.equal(r.ergebnis, 'versenkt');
  assert.equal(r.schiff, 4);
  assert.equal(uebrig(b), 4);
  const s = sicht(b);
  assert.equal(s.versenkt.filter(Boolean).length, 1);
  assert.equal(sicherFrei(s, { abstand: true }).size > 0, true);
  let letzter;
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if (b.schuesse[y * 10 + x] === 0) letzter = schiessen(b, x, y);
  assert.equal(letzter.ende || uebrig(b) === 0, true);
  assert.equal(uebrig(b), 0);
});

test('Nach Treffer nochmal nur mit der Regel', () => {
  assert.equal(naechsterAmZug(0, 'treffer', { nochmal: true }), 0);
  assert.equal(naechsterAmZug(0, 'treffer', { nochmal: false }), 1);
  assert.equal(naechsterAmZug(1, 'wasser', { nochmal: true }), 0);
});

function partie(staerke, regeln) {
  const b = neuesBrett(zufallsFlotte(zufall, regeln.abstand));
  for (let n = 1; n <= 100; n++) {
    const z = botSchuss(sicht(b), regeln, staerke, zufall);
    const r = schiessen(b, z.x, z.y);
    assert.notEqual(r.ergebnis, 'ungueltig', `${staerke} schießt doppelt`);
    if (r.ende) return n;
  }
  throw new Error('Bot wird nicht fertig');
}

for (const regeln of [{ abstand: true, nochmal: true }, { abstand: false, nochmal: false }]) {
  test(`Bot-Stärken spürbar verschieden (abstand=${regeln.abstand})`, () => {
    const schnitt = {};
    for (const st of ['leicht', 'mittel', 'schwer']) {
      let summe = 0;
      for (let i = 0; i < 150; i++) summe += partie(st, regeln);
      schnitt[st] = summe / 150;
    }
    console.log('   Schüsse bis zum Sieg im Schnitt:', Object.entries(schnitt).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
    assert.ok(schnitt.leicht > schnitt.mittel + 5);
    assert.ok(schnitt.mittel > schnitt.schwer + 3);
  });
}

console.log(`${ok} Tests bestanden.`);
