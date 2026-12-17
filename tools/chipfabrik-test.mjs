// Tests und Balancing-Simulation der Chipfabrik. Aufruf: node tools/chipfabrik-test.mjs
import assert from 'node:assert/strict';
import * as L from '../js/chipfabrik-logic.js';

let seed = 42;
L.setRandom(() => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31));

// Zahlenformat
assert.equal(L.formatZahl(999), '999');
assert.equal(L.formatZahl(12345), '12.345');
assert.equal(L.formatZahl(1e6), '1 Million');
assert.equal(L.formatZahl(2.5e9), '2,5 Milliarden');
assert.equal(L.formatZahl(1.2345e24), '1,234 Quadrillionen');

// Preise: +15 % pro Stück, Summenformel stimmt mit Einzelkäufen überein
const s = L.neuerZustand(0);
assert.equal(L.gebaeudePreis(s, 'stapler'), 15);
s.chips = 1e9;
let summe = 0;
for (let i = 0; i < 10; i++) {
  const p = L.gebaeudePreis(s, 'stapler');
  summe += p;
  L.kaufeGebaeude(s, 'stapler');
}
const s2 = L.neuerZustand(0);
assert.ok(Math.abs(L.gebaeudePreis(s2, 'stapler', 10) - summe) <= 10);
s2.chips = L.gebaeudePreis(s2, 'stapler', 7);
assert.equal(L.maxKaufbar(s2, 'stapler'), 7);

// Produktion und Upgrades
const s3 = L.neuerZustand(0);
s3.gebaeude.becher = 10;
assert.ok(Math.abs(L.basisCps(s3) - 12) < 1e-9);
s3.chips = 1e6;
assert.ok(L.kaufeUpgrade(s3, 'becher-1'));
assert.ok(Math.abs(L.basisCps(s3) - 24) < 1e-9);
assert.equal(L.kaufeUpgrade(s3, 'becher-3'), false); // braucht 25 Becher

// Klick
const s4 = L.neuerZustand(0);
assert.equal(L.klick(s4, 0), 1);
s4.gebaeude.stapler = 1;
s4.chips = 1000;
L.kaufeUpgrade(s4, 'klick-1');
assert.equal(L.klickWert(s4, 0), 2);

// Buffs: Glückssträhne ×7, stapelt mit Gezinkten Würfeln
const s5 = L.neuerZustand(0);
s5.gebaeude.becher = 10;
s5.buffs.push({ id: 'straehne', ende: 5000 }, { id: 'gezinkt', ende: 5000 });
assert.ok(Math.abs(L.cps(s5, 1000) - 12 * 21) < 1e-9);
assert.ok(Math.abs(L.cps(s5, 6000) - 12) < 1e-9);

// Klee
const s6 = L.neuerZustand(0);
L.spawneKlee(s6, 0);
const r = L.klickeKlee(s6, 100);
assert.ok(r && r.titel);
assert.equal(s6.kleeGeklickt, 1);
assert.equal(L.klickeKlee(s6, 200), null);

// Neueröffnung
const s7 = L.neuerZustand(0);
s7.gesamtVerdient = 8e12 * 1.0001; // Wurzel 3 -> 2 Diamanten
s7.gebaeude.becher = 50;
s7.erfolge.push('klicks-0');
assert.equal(L.diamantenGewinn(s7), 2);
assert.equal(L.neueroeffnung(s7, 0), 2);
assert.equal(s7.prestige, 2);
assert.equal(s7.diamanten, 2);
assert.equal(s7.gebaeude.becher, undefined);
assert.deepEqual(s7.erfolge, ['klicks-0']);
assert.equal(L.diamantenGewinn(s7), 0);
assert.ok(L.kaufeDiamantUpgrade(s7, 'pfennig'));
assert.equal(s7.diamanten, 1);

// Börse
const s8 = L.neuerZustand(0);
s8.gebaeude.automat = 1;
s8.hoechsteCps = 100;
s8.chips = 1e6;
const kurs = s8.aktien.GLZ.kurs;
assert.ok(L.kaufeAktie(s8, 'GLZ', 5));
assert.ok(Math.abs(1e6 - s8.chips - kurs * 100 * 5 * 1.02) < 1e-6);
assert.ok(L.verkaufeAktie(s8, 'GLZ', 5));
assert.ok(s8.boerseGewinn < 0); // Gebühr
for (let i = 0; i < 2000; i++) L.boersenTakt(s8);
for (const a of L.AKTIEN) assert.ok(s8.aktien[a.id].kurs >= 1 && s8.aktien[a.id].kurs < a.mittel * 6, a.id);

// Speichern/Laden
const json = JSON.parse(JSON.stringify(s7));
const geladen = L.ladeZustand(json, 0);
assert.equal(geladen.prestige, 2);
assert.equal(L.ladeZustand(null, 0).chips, 0);

// Keine Produktion während einer Pause
const s9 = L.neuerZustand(0);
s9.gebaeude.becher = 10;
L.fortsetzen(s9, 3600 * 1000);
assert.equal(s9.chips, 0);
assert.equal(s9.zuletzt, 3600 * 1000);
L.tick(s9, 1, 3601 * 1000);
assert.ok(Math.abs(s9.chips - 12) < 1e-9);
assert.equal(s9.offenSekunden, 1);

console.log('Alle Chipfabrik-Tests bestanden.');

// ---------------- Balancing: gieriger Spieler mit 3 Klicks/s, kauft immer das Beste pro Chip
const sim = L.neuerZustand(0);
let t = 0;
const marken = [1e3, 1e6, 1e9, 1e12, 1e15];
const erreicht = [];
while (t < 3600 * 24 * 3) {
  const now = t * 1000;
  for (let i = 0; i < 3; i++) L.klick(sim, now);
  L.tick(sim, 1, now);
  for (;;) {
    const ups = L.verfuegbareUpgrades(sim).filter((u) => u.preis <= sim.chips);
    if (ups.length) {
      L.kaufeUpgrade(sim, ups[0].id);
      continue;
    }
    let best = null;
    for (const g of L.GEBAEUDE) {
      if (!L.gebaeudeSichtbar(sim, g.id)) continue;
      const p = L.gebaeudePreis(sim, g.id);
      const wert = L.proStueck(sim, g.id) / p;
      if (!best || wert > best.wert) best = { id: g.id, p, wert };
    }
    if (best && best.p <= sim.chips) L.kaufeGebaeude(sim, best.id);
    else break;
  }
  L.pruefeErfolge(sim);
  while (marken.length && sim.gesamtVerdient >= marken[0]) erreicht.push(`${L.formatZahl(marken.shift())} nach ${L.formatDauer(t)}`);
  t++;
}
console.log('Simulation (aktiv, 3 Klicks/s, ohne Klee):');
for (const e of erreicht) console.log('  ' + e);
console.log(`  nach 3 Tagen: ${L.formatZahl(L.basisCps(sim))}/s, ${L.gebaeudeSumme(sim)} Gebäude, ${sim.upgrades.length} Upgrades, ${sim.erfolge.length} Erfolge, ${L.diamantenGewinn(sim)} Diamanten möglich`);
