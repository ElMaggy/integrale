// Tests für Schwung: Physik-Grundregeln und ein Such-Bot, der jedes Level lösen muss.
// Aufruf: node tools/schwung-test.mjs [levelNr]
import assert from 'node:assert/strict';
import { LEVELS } from '../js/schwung-levels.js';
import { neuerLauf, schritt, kopie, naechsterHaken, hakenPos, SCHRITT, REICHWEITE, medaille } from '../js/schwung-logic.js';

// ---------- Grundregeln ----------
{
  const L = { ...LEVELS[0], bloecke: [] };
  const s = neuerLauf(L);
  for (let i = 0; i < 100; i++) schritt(L, s, false);
  assert.equal(s.gestartet, false, 'ohne Tippen startet nichts');
  assert.equal(s.t, 0);
  schritt(L, s, true);
  assert.equal(s.gestartet, true);
  assert.equal(s.haken, 0, 'erster Haken wird gegriffen');
  const seil = s.seil;
  for (let i = 0; i < 480; i++) {
    schritt(L, s, true);
    const p = hakenPos(L.haken[0], s.t);
    assert.ok(Math.hypot(s.x - p.x, s.y - p.y) <= seil + 0.01, 'Seil wird nie länger');
  }
  schritt(L, s, false);
  assert.equal(s.haken, -1, 'loslassen löst das Seil');
  for (let i = 0; i < 2000 && !s.tot; i++) schritt(L, s, false);
  assert.ok(s.tot, 'wer nur fällt, stürzt ab');
}
{
  // Reichweite
  const L = { ...LEVELS[0], haken: [{ x: 0, y: 150 - REICHWEITE - 5 }] };
  const s = neuerLauf(L);
  assert.equal(naechsterHaken(L, s), -1, 'Haken außer Reichweite');
}
{
  // Polster wirft hoch
  const L = { ...LEVELS[0], start: { x: 0, y: 150, vx: 0, vy: 0 }, haken: [], bloecke: [], polster: [{ x: -100, y: 400, w: 200, h: 20 }] };
  const s = neuerLauf(L);
  schritt(L, s, true);
  let hoch = false;
  for (let i = 0; i < 600; i++) {
    schritt(L, s, false);
    if (s.vy < -1000) hoch = true;
  }
  assert.ok(hoch, 'Polster schleudert nach oben');
  assert.ok(!s.tot);
}
{
  // Stacheln
  const L = { ...LEVELS[0], start: { x: 0, y: 150, vx: 0, vy: 0 }, haken: [], bloecke: [], stacheln: [{ x: -100, y: 300, w: 200, h: 20 }] };
  const s = neuerLauf(L);
  for (let i = 0; i < 600 && !s.tot; i++) schritt(L, s, true);
  assert.ok(s.tot && s.y < 320, 'Stacheln beenden den Versuch');
}
assert.equal(medaille({ gold: 5, silber: 8 }, 4.9), 3);
assert.equal(medaille({ gold: 5, silber: 8 }, 7), 2);
assert.equal(medaille({ gold: 5, silber: 8 }, 30), 1);
console.log('Grundregeln ok');

// ---------- Bot: Strahlsuche über Halten/Loslassen alle 0,1 s ----------
const TAKT = 24; // Schritte je Entscheidung (0,1 s)
function loese(L, { breite = Number(process.env.BREITE) || 400, maxZeit = 70 } = {}) {
  const z = L.ziel;
  const wert = (s) => (s.ziel ? 1e9 - s.t : -Math.hypot(s.x - z.x, s.y - z.y));
  const s0 = neuerLauf(L);
  schritt(L, s0, true);
  let strahl = [{ s: s0, weg: '' }];
  for (let k = 0; k < maxZeit * 10; k++) {
    const kinder = [];
    for (const { s, weg } of strahl) {
      for (const halten of [true, false]) {
        const n = kopie(s);
        for (let i = 0; i < TAKT && !n.tot && !n.ziel; i++) schritt(L, n, halten);
        if (n.tot) continue;
        const w = weg + (halten ? '1' : '0');
        if (n.ziel) return { zeit: n.t, weg: w };
        kinder.push({ s: n, weg: w, wert: wert(n) });
      }
    }
    // Vielfalt: pro Zelle (Ort, Haken, Richtung) nur den besten behalten
    const zellen = new Map();
    for (const c of kinder) {
      const key = `${Math.floor(c.s.x / 45)},${Math.floor(c.s.y / 45)},${c.s.haken},${Math.sign(c.s.vx)},${Math.floor(Math.hypot(c.s.vx, c.s.vy) / 350)}`;
      const alt = zellen.get(key);
      if (!alt || alt.wert < c.wert) zellen.set(key, c);
    }
    strahl = [...zellen.values()].sort((a, b) => b.wert - a.wert).slice(0, breite);
    if (!strahl.length) return null;
  }
  return null;
}

const nur = Number(process.argv[2]) || 0;
let fehler = 0;
for (const L of LEVELS) {
  if (nur && L.nr !== nur) continue;
  const t0 = Date.now();
  const r = loese(L);
  const dauer = ((Date.now() - t0) / 1000).toFixed(1);
  if (!r) {
    console.log(`Level ${L.nr} ${L.name}: NICHT gelöst (${dauer} s)`);
    fehler++;
    continue;
  }
  // Wiederholung des gefundenen Wegs muss exakt dasselbe ergeben (deterministisch)
  const s = neuerLauf(L);
  schritt(L, s, true);
  for (const c of r.weg) for (let i = 0; i < TAKT && !s.ziel; i++) schritt(L, s, c === '1');
  assert.ok(s.ziel, 'Wiederholung erreicht das Ziel');
  const info = L.gold ? ` | Gold ≤ ${L.gold} s, Silber ≤ ${L.silber} s` : '';
  console.log(`Level ${L.nr} ${L.name}: Bot ${r.zeit.toFixed(2)} s, ${r.weg.length} Entscheidungen (${dauer} s Rechenzeit)${info}`);
  if (process.env.WEGE) console.log(`  weg ${L.nr}:${r.weg}`);
  if (r.zeit > L.gold) {
    console.log(`  Level ${L.nr}: Gold-Zeit ist für den Bot nicht erreichbar`);
    fehler++;
  }
}
if (fehler) {
  console.log(`${fehler} Fehler`);
  process.exit(1);
}
console.log('Alle Level lösbar');
