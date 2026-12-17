// Tests für Turmuhr: Grundregeln der Logik, Erreichbarkeit jedes Levels (Suche ohne Gegner)
// und ein Bot, der jedes Level mit Gegnern und drei Leben schaffen muss.
// Aufruf: node tools/turmuhr-test.mjs [levelNr] [--schnell]
import assert from 'node:assert/strict';
import { LEVELS } from '../js/turmuhr-levels.js';
import { neueWelt, schritt, kopie, FINA, DT, W } from '../js/turmuhr-logic.js';

const args = process.argv.slice(2);
const nurLevel = Number(args.find((a) => /^\d+$/.test(a))) || 0;
const schnell = args.includes('--schnell');
const LEER = {};

function laufe(level, w, ein, n) {
  for (let i = 0; i < n && !w.ende; i++) schritt(level, w, ein);
}

// ---------- Grundregeln ----------
{
  const L = LEVELS[0];
  const w = neueWelt(L, { seed: 5 });
  w.kraechz.timer = 1e9;
  const x0 = w.fina.x;
  laufe(L, w, { rechts: true }, 60);
  assert.ok(Math.abs(w.fina.x - x0 - FINA.lauf) < 1.5, 'eine Sekunde laufen = Lauftempo');
  // springen: landet wieder auf derselben Höhe, Sprungweite passt zu Lücken von 32
  const y0 = w.fina.y;
  schritt(L, w, { sprung: true, rechts: true });
  assert.equal(w.fina.zustand, 'luft');
  let n = 0;
  while (w.fina.zustand === 'luft' && n++ < 200) schritt(L, w, LEER);
  assert.equal(w.fina.zustand, 'boden');
  assert.ok(Math.abs(w.fina.y - y0) < 0.01);
  assert.ok(y0 - w.fina.minY > 28 && y0 - w.fina.minY < 36, 'Sprunghöhe rund 32');
  // Leiter hoch
  const l = L.leitern[0];
  w.fina.x = l.x;
  laufe(L, w, { hoch: true }, 5);
  assert.equal(w.fina.zustand, 'leiter');
  laufe(L, w, { hoch: true }, 200);
  assert.equal(w.fina.zustand, 'boden');
  assert.ok(Math.abs(w.fina.y - l.oben) < 0.5, 'oben angekommen');
  // kaputte Leiter geht nicht
  const k = L.leitern.find((x) => x.kaputt);
  const w2 = neueWelt(L, { seed: 1 });
  w2.fina.x = k.x;
  w2.fina.y = k.unten;
  laufe(L, w2, { hoch: true }, 30);
  assert.notEqual(w2.fina.zustand, 'leiter', 'kaputte Leiter ist gesperrt');
  // zu tief fallen
  const w3 = neueWelt(L, { seed: 1 });
  w3.kraechz.timer = 1e9;
  w3.fina.x = 300;
  w3.fina.y = L.leitern[1].oben; // auf Träger 1
  w3.fina.p = 1;
  w3.fina.y = 436 + (424 - 436) * (300 - 48) / 400;
  // vom linken Ende des Trägers 1 fallen (60 tiefer)
  laufe(L, w3, { links: true }, 600);
  w3.ende ??= null;
  assert.equal(w3.ende, 'tot');
  assert.equal(w3.grund, 'Zu tief gefallen');
  console.log('Grundregeln ok');
}
{
  // Zahnräder rollen von Krächz bis in den Ofen
  const L = LEVELS[0];
  const w = neueWelt(L, { seed: 3 });
  w.fina.x = 440;
  w.fina.y = 496;
  let imOfen = 0;
  let max = 0;
  for (let i = 0; i < 60 * 60; i++) {
    w.fina.x = 440; // Fina schwebt außer Reichweite (keine Berührung)
    w.fina.y = -100;
    w.fina.zustand = 'leiter';
    w.fina.l = 0;
    schritt(L, w, LEER);
    if (w.ende) break;
    imOfen += w.ereignisse.filter((e) => e.art === 'ofen').length;
    w.ereignisse.length = 0;
    max = Math.max(max, w.gegner.length);
  }
  assert.ok(imOfen >= 8, `Räder erreichen den Ofen (${imOfen})`);
  assert.ok(max <= 14);
  console.log(`Rollen ok: ${imOfen} Räder im Ofen in 60 s, höchstens ${max} gleichzeitig`);
}

// ---------- Suche ohne Gegner ----------
const AKTIONEN = [
  { rechts: true },
  { links: true },
  { hoch: true },
  { runter: true },
  { sprung: true, rechts: true },
  { sprung: true, links: true },
  LEER,
  { sprung: true },
];
const MAKRO = 6;
function mach(level, w, a) {
  if (a.sprung) {
    schritt(level, w, a);
    for (let i = 0; i < 150 && !w.ende && w.fina.zustand === 'luft'; i++) schritt(level, w, LEER);
    // einen Schritt ohne Sprung, damit der nächste Sprung wieder geht
    if (!w.ende) schritt(level, w, LEER);
  } else {
    for (let i = 0; i < MAKRO && !w.ende; i++) schritt(level, w, a);
  }
}
function schluessel(level, w) {
  const s = w.fina;
  let k = `${s.zustand[0]}${Math.round(s.x / 3)},${Math.round(s.y / 3)}|${w.items.map((i) => (i.weg ? 1 : 0)).join('')}`;
  for (const p of w.pl) {
    if (p.lift && s.x > p.x1 - 60 && s.x < p.x2 + 60) k += `|${Math.round(p.y1 / 12)}${p.v > 0 ? '+' : '-'}`;
    if (p.wechsel) k += `|${Math.floor(w.t / p.wechsel) % 2}`;
  }
  return k;
}
function ohneGegner(level) {
  return { ...level, wurf: { ...level.wurf, min: 1e9, max: 1e9 }, ofen: null, funken: [] };
}
/** Breitensuche bis ziel(w) erfüllt ist. Gibt die Aktionsfolge zurück oder null. */
function suche(level, start, ziel, maxKnoten = 120000) {
  const w0 = kopie(start);
  w0.gegner = [];
  w0.kraechz.timer = 1e9;
  w0.bonus = 1e9;
  const gesehen = new Set([schluessel(level, w0)]);
  let ebene = [{ w: w0, weg: [] }];
  let knoten = 0;
  while (ebene.length) {
    const neu = [];
    for (const { w, weg } of ebene) {
      for (const a of AKTIONEN) {
        const w2 = kopie(w);
        mach(level, w2, a);
        if (w2.ende === 'tot') continue;
        if (ziel(w2)) return [...weg, a];
        if (w2.ende) continue;
        const k = schluessel(level, w2);
        if (gesehen.has(k)) continue;
        gesehen.add(k);
        if (++knoten > maxKnoten) return null;
        neu.push({ w: w2, weg: [...weg, a] });
      }
    }
    ebene = neu;
  }
  return null;
}
function planen(level, w) {
  const L = ohneGegner(level);
  const weg = [];
  let cur = kopie(w);
  cur.gegner = [];
  cur.kraechz.timer = 1e9;
  cur.bonus = 1e9;
  for (;;) {
    const genommen = cur.items.filter((i) => i.weg).length;
    const fehlen = cur.schluessel < cur.schluesselNoetig;
    const plan = fehlen
      ? suche(L, cur, (x) => x.schluessel > cur.schluessel)
      : suche(L, cur, (x) => x.ende === 'ziel');
    if (!plan) return null;
    weg.push(...plan);
    for (const a of plan) mach(L, cur, a);
    if (cur.ende === 'ziel') return weg;
    if (cur.items.filter((i) => i.weg).length === genommen && !fehlen) return null;
  }
}

const levels = nurLevel ? [LEVELS[nurLevel - 1]] : LEVELS;
for (const level of levels) {
  const w = neueWelt(level, { seed: 1 });
  // Leitern liegen auf Plattformen
  for (const l of level.leitern) assert.ok(l.unten - l.oben > 30, `Level ${level.nr}: Leiter bei x=${l.x} zu kurz`);
  const t0 = Date.now();
  const plan = planen(level, w);
  assert.ok(plan, `Level ${level.nr} (${level.name}) ist ohne Gegner nicht lösbar`);
  const sim = kopie(w);
  for (const a of plan) mach(ohneGegner(level), sim, a);
  console.log(`Level ${level.nr} ${level.name}: Weg gefunden, ${plan.length} Züge, ${sim.t.toFixed(1)} s (Bonus übrig ${level.bonus - Math.floor(sim.t / 2) * 100}), ${Date.now() - t0} ms`);
}

// ---------- Bot mit Gegnern ----------
function ueberlebt(level, w, folge) {
  const s = kopie(w);
  for (const a of folge) {
    mach(level, s, a);
    if (s.ende === 'tot') return false;
    if (s.ende) return true;
  }
  return true;
}
function botVersuch(level, seed) {
  const w = neueWelt(level, { seed });
  let plan = planen(level, w);
  if (process.env.DBG) console.log('start', seed, !!plan);
  let i = 0;
  let zuege = 0;
  while (!w.ende && zuege++ < 3000) {
    if (!plan || i >= plan.length) {
      plan = planen(level, w);
      i = 0;
      if (!plan) { if (process.env.DBG) console.log('steckt', JSON.stringify(w.fina), w.t.toFixed(1)); return { ende: 'steckt', t: w.t }; }
    }
    const vor = plan.slice(i, i + 14);
    const gegen = plan[i].links ? { rechts: true } : plan[i].rechts ? { links: true } : null;
    const kandidaten = [
      [plan[i], true],
      [LEER, false],
      [{ sprung: true }, false],
      ...(gegen ? [[gegen, false]] : []),
      [{ sprung: true, ...(plan[i].links ? { links: true } : plan[i].rechts ? { rechts: true } : {}) }, false],
    ];
    let wahl = null;
    for (const [k, imPlan] of kandidaten) {
      const folge = imPlan ? vor : [k, ...vor];
      if (ueberlebt(level, w, folge)) {
        wahl = [k, imPlan];
        break;
      }
    }
    if (!wahl) wahl = [plan[i], true];
    mach(level, w, wahl[0]);
    if (wahl[1]) i++;
    else if (wahl[0] !== LEER) plan = null; // abgewichen: neu planen
  }
  if (process.env.DBG && w.ende === 'tot') console.log('tod', w.grund, w.fina.zustand, w.fina.p, Math.round(w.fina.x), Math.round(w.fina.y), w.t.toFixed(1));
  return { ende: w.ende, t: w.t, grund: w.grund, punkte: w.punkte };
}

const SEEDS = schnell ? 4 : 12;
for (const level of levels) {
  let geschafft = 0;
  let tode = 0;
  const gruende = {};
  const t0 = Date.now();
  for (let s = 0; s < SEEDS; s++) {
    let leben = 3;
    let ok = false;
    while (leben > 0) {
      const r = botVersuch(level, 1000 * level.nr + s * 17 + leben);
      if (r.ende === 'ziel') {
        ok = true;
        break;
      }
      tode++;
      gruende[r.grund || r.ende] = (gruende[r.grund || r.ende] || 0) + 1;
      leben--;
    }
    if (ok) geschafft++;
  }
  const quote = geschafft / SEEDS;
  console.log(`Level ${level.nr} Bot: ${geschafft}/${SEEDS} mit 3 Leben geschafft, ${tode} Tode ${JSON.stringify(gruende)} (${Date.now() - t0} ms)`);
  assert.ok(quote >= 0.6, `Level ${level.nr}: Bot schafft es zu selten`);
}
console.log('Alle Turmuhr-Tests bestanden.');
