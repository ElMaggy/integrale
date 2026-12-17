// Ansturm: Logik-Tests und Balancing-Simulation mit einem einfachen Bot.
// Aufruf: node tools/ansturm-test.mjs
import assert from 'node:assert/strict';
import * as A from '../js/ansturm-logic.js';

let ok = 0;
const test = (name, fn) => { if (process.env.NUR_BOT) return; fn(); ok++; console.log('✓', name); };

// ---------- Bot ----------
/** Wert einer Torseite als "Truppen-Äquivalent" (Truppe × Schaden). */
function torWert(s, sei, abstand) {
  const n = s.n;
  let v = sei.wert;
  if (sei.beschiessbar && v < 0) {
    // grob: was Dauerfeuer bis zum Tor schafft
    const zeit = Math.min(abstand, s.reichweite) / A.TEMPO;
    v += Math.floor((A.dpsGesamt(s) * zeit) / sei.schritt);
  }
  if (sei.stat === 'truppe') {
    if (sei.op === '+') return n + v;
    if (sei.op === '−') return n - v;
    if (sei.op === '×') return n * v;
    return Math.max(1, Math.floor(n / v));
  }
  if (sei.stat === 'reichweite') return n * (1 + v / 40);
  return sei.op === '×' ? n * v : n / v;
}

let fehlerQuote = 0, fehlerZufall = 1;
const zufallBot = () => ((fehlerZufall = (fehlerZufall * 16807) % 2147483647) / 2147483647);
const fehlerWahl = new WeakMap();
export function bot(s) {
  const vor = (o) => o.z - s.z;
  const tor = s.tore.find((t) => t.genommen < 0 && vor(t) > -0.1 && vor(t) < 45);
  const r = A.truppenRadius(s.n);
  const gefahr = s.bloecke.find((b) => !b.weg && vor(b) > 0 && vor(b) < 26 && (!tor || b.z < tor.z) &&
    A.dpsGesamt(s) * (vor(b) / A.TEMPO) < b.leben * 1.1);
  if (gefahr) {
    // Ausweichen: auf die Seite mit mehr Platz
    const links = gefahr.x - gefahr.w / 2 - r - 0.05, rechts = gefahr.x + gefahr.w / 2 + r + 0.05;
    s.ziel = links > -1 + r ? (rechts < 1 - r && Math.abs(rechts - s.x) < Math.abs(links - s.x) ? rechts : links) : rechts;
    return;
  }
  if (tor) {
    const [a, b] = tor.seiten.map((x) => torWert(s, x, vor(tor)));
    if (!fehlerWahl.has(tor)) fehlerWahl.set(tor, zufallBot() < fehlerQuote);
    const links = a >= b ? !fehlerWahl.get(tor) : fehlerWahl.get(tor);
    s.ziel = links ? -0.55 : 0.55;
    return;
  }
  const g = s.gegner.filter((g) => !g.weg && g.aktiv && vor(g) > 0 && vor(g) < 35).sort((a, b) => a.z - b.z)[0];
  const bl = s.bloecke.filter((b) => !b.weg && vor(b) > 0 && vor(b) < 30).sort((a, b) => a.z - b.z)[0];
  if (bl && (!g || bl.z < g.z)) {
    const zeit = vor(bl) / A.TEMPO;
    if (A.dpsGesamt(s) * zeit > bl.leben * 1.1) s.ziel = bl.x;
    else s.ziel = bl.x > 0 ? bl.x - bl.w / 2 - 0.5 : bl.x + bl.w / 2 + 0.5;
    return;
  }
  if (g) { s.ziel = g.x; return; }
  if (s.boss && s.phase === 'boss') s.ziel = s.boss.x;
}

export function spiele(profil, D, steuerung = bot) {
  const s = A.neueRunde(profil, D);
  let schritte = 0;
  while (s.phase !== 'gewonnen' && s.phase !== 'verloren' && schritte < 60 * 400) {
    steuerung(s);
    A.schritt(s, 1 / 60);
    s.ereignisse.length = 0;
    schritte++;
  }
  return s;
}

function kaufeGierig(p) {
  for (let i = 0; i < 200; i++) {
    const opts = Object.keys(A.UPGRADES)
      .filter((a) => p.upg[a] < A.UPGRADES[a].max)
      .map((a) => ({ a, k: A.upgradeKosten(a, p.upg[a]) }));
    const kiste = p.waffen.includes(null) ? A.kistenPreis(p.kisten, p.level) : Infinity;
    const billig = opts.sort((x, y) => x.k - y.k)[0];
    if (kiste < billig.k * 1.6 && p.muenzen >= kiste) { A.kaufeKiste(p); A.allesVerschmelzen(p); continue; }
    if (!billig || p.muenzen < billig.k) break;
    A.kaufeUpgrade(p, billig.a);
  }
}

// ---------- Tests ----------
test('Level sind deterministisch', () => {
  assert.deepEqual(A.erzeugeLevel(7), A.erzeugeLevel(7));
  assert.notDeepEqual(A.erzeugeLevel(7), A.erzeugeLevel(8));
});

test('Tore rechnen richtig', () => {
  const p = A.neuesProfil();
  const s = A.neueRunde(p, 1);
  s.tore = [{ z: 1, seiten: [{ stat: 'truppe', op: '×', wert: 3, x0: -1, x1: 0 }, { stat: 'truppe', op: '−', wert: 2, x0: 0, x1: 1 }], genommen: -1 }];
  s.gegner = []; s.bloecke = [];
  s.ziel = -1; s.x = -0.5;
  for (let i = 0; i < 20; i++) A.schritt(s, 1 / 60);
  assert.equal(s.n, 9);
  assert.equal(A.torText({ stat: 'truppe', op: '+', wert: -8 }), '−8');
  assert.equal(A.torText({ stat: 'feuer', op: '×', wert: 1.5 }), '×1,5');
});

test('Beschießbares Tor steigt mit Treffern', () => {
  const p = A.neuesProfil(); p.upg.start = 10;
  const s = A.neueRunde(p, 1);
  const sei = { stat: 'truppe', op: '+', wert: -8, beschiessbar: true, grenze: 8, schritt: 1, acc: 0, x0: 0, x1: 1 };
  s.tore = [{ z: 20, seiten: [{ stat: 'truppe', op: '+', wert: 1, x0: -1, x1: 0 }, sei], genommen: -1 }];
  s.gegner = []; s.bloecke = []; s.zone = null; s.boss = null;
  s.ziel = 0.5; s.x = 0.5;
  for (let i = 0; i < 60; i++) A.schritt(s, 1 / 60);
  assert.ok(sei.wert > -8, `Wert ${sei.wert}`);
});

test('Gegner kosten 1 zu 1', () => {
  const p = A.neuesProfil(); p.upg.start = 7; // 10 Soldaten
  const s = A.neueRunde(p, 1);
  s.tore = []; s.bloecke = [];
  s.gegner = [{ z: 1.5, x: 0, m: 4, leben: 4 * 1000, hE: 1000, r: 0.2, aktiv: true, weg: false, id: 0 }];
  for (let i = 0; i < 30; i++) A.schritt(s, 1 / 60);
  assert.equal(s.n, 6);
});

test('Waffen verschmelzen', () => {
  const p = A.neuesProfil();
  p.waffen = [1, 1, 2, null, null, null, null, null];
  assert.equal(A.allesVerschmelzen(p), 2);
  assert.equal(A.besteWaffe(p), 3);
});

test('Ohne Steuerung verliert man bald, mit Bot gewinnt man Level 1', () => {
  const p = A.neuesProfil();
  const s = spiele(p, 1);
  assert.equal(s.phase, 'gewonnen', `Bot verliert Level 1 (z ${s.z.toFixed(0)}/${s.zEnde.toFixed(0)})`);
  let verloren = 0;
  for (let D = 1; D <= 6; D++) if (spiele(p, D, (s) => (s.ziel = 0.9)).phase === 'verloren') verloren++;
  assert.ok(verloren >= 2, `Stur am Rand verliert nur ${verloren}/6`);
});

// ---------- Fortschritt über viele Level ----------
function kampagne(quote, bis, maxRunden) {
  fehlerQuote = quote; fehlerZufall = 12345;
  const p = A.neuesProfil();
  const versuche = [], zeiten = [];
  let runden = 0;
  while (p.level <= bis && runden < maxRunden) {
    const D = p.level;
    const s = spiele(p, D);
    runden++;
    A.rundeAbschliessen(p, s);
    zeiten.push(s.t);
    versuche[D] = (versuche[D] || 0) + 1;
    kaufeGierig(p);
    if (process.env.LOG) console.log(quote, D, s.phase, 'proSoldat', (A.schadenJeSchuss(A.neueRunde(p, D)) * A.startWerte(p).rate / 2).toFixed(1), 'n', s.n, 'max', s.maxN, 'multi', s.multi, 't', s.t.toFixed(0), 'münzen', p.muenzen, JSON.stringify(p.upg), 'waffe', A.besteWaffe(p));
  }
  const schnitt = zeiten.reduce((a, b) => a + b, 0) / zeiten.length;
  console.log(`Bot mit ${quote * 100} % falschen Toren: Level ${p.level - 1} in ${runden} Runden, Ø ${schnitt.toFixed(0)} s, Versuche: ${versuche.slice(1).join(' ')}`);
  return { p, versuche: versuche.slice(1), runden, schnitt };
}
if (!process.env.NUR_BOT) {
  const gut = kampagne(0, 40, 400);
  test('Guter Bot schafft 40 Level ohne Hänger', () => {
    assert.ok(gut.p.level > 40, `nur bis Level ${gut.p.level}`);
    assert.ok(Math.max(...gut.versuche) <= 4, 'ein Level braucht mehr als 4 Versuche');
  });
  test('Runden dauern 30 bis 100 Sekunden', () => assert.ok(gut.schnitt > 30 && gut.schnitt < 100, `Ø ${gut.schnitt}`));
  const mittel = kampagne(0.3, 25, 400);
  test('Bot mit Fehlern kommt voran, braucht aber manchmal mehrere Versuche', () => {
    assert.ok(mittel.p.level > 25, `nur bis Level ${mittel.p.level}`);
    assert.ok(mittel.versuche.filter((v) => v > 1).length >= 3, 'zu leicht');
    assert.ok(Math.max(...mittel.versuche) <= 12, 'harte Wand');
  });
  console.log(`\n${ok} Tests bestanden.`);
}
