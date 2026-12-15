// Tests der Baccara-Logik. Aufruf: node tools/baccara-test.mjs
import assert from 'node:assert/strict';
import { Baccara, bankerDraws, total, settle, newShoe } from '../js/baccara-logic.js';

const c = (r) => ({ rank: r, suit: '♠' });
const game = (...ranks) => new Baccara({ shoe: [...Array.from({ length: 100 }, () => c('2')), ...ranks.map(c).reverse()], shuffleFn: (a) => a });

assert.equal(total([c('K'), c('9')]), 9);
assert.equal(total([c('7'), c('8')]), 5);
assert.equal(total([c('A'), c('10'), c('Q')]), 1);

// Tabelle der Bank (Zeilen 3-6)
assert.equal(bankerDraws(3, 8), false);
assert.equal(bankerDraws(3, 9), true);
assert.equal(bankerDraws(4, 1), false);
assert.equal(bankerDraws(4, 2), true);
assert.equal(bankerDraws(5, 3), false);
assert.equal(bankerDraws(5, 4), true);
assert.equal(bankerDraws(6, 5), false);
assert.equal(bankerDraws(6, 6), true);
assert.equal(bankerDraws(7, 0), false);
assert.equal(bankerDraws(5, null), true);
assert.equal(bankerDraws(6, null), false);

// Natural: Spieler 8 -> niemand zieht
let r = game('3', 'K', '5', '7').play();
assert.equal(r.natural, true);
assert.equal(r.order.length, 4);
assert.equal(r.winner, 'spieler');

// Spieler 6 steht, Bank 5 zieht
r = game('3', '2', '3', '3', '4').play();
assert.equal(r.spieler.length, 2);
assert.equal(r.bank.length, 3);
assert.equal(r.bankPunkte, 9);
assert.equal(r.winner, 'bank');

// Spieler zieht (Summe 2), dritte Karte 8, Bank hat 3 -> steht
r = game('A', 'A', 'A', '2', '8').play();
assert.equal(r.spieler.length, 3);
assert.equal(r.bank.length, 2);
assert.equal(r.spielerPunkte, 0);
assert.equal(r.winner, 'bank');
assert.equal(r.spielerPaar, true);

// Auszahlung
const tie = { winner: 'unentschieden', spielerPaar: false, bankPaar: true };
assert.equal(settle({ spieler: 10, bank: 10, unentschieden: 5, bankPaar: 2 }, tie).back, 10 + 10 + 45 + 24);
assert.equal(settle({ bank: 20 }, { winner: 'bank' }).back, 39);
assert.equal(settle({ spieler: 20 }, { winner: 'bank' }).back, 0);

// Simulation: Hausvorteil Bank ~1,06 %, Spieler ~1,24 %
const g = new Baccara();
const N = 400000;
let sp = 0, bk = 0, ti = 0;
for (let i = 0; i < N; i++) {
  const res = g.play();
  sp += settle({ spieler: 100 }, res).back;
  bk += settle({ bank: 100 }, res).back;
  ti += settle({ unentschieden: 100 }, res).back;
}
console.log(`Quote Spieler ${(sp / N).toFixed(2)} %, Bank ${(bk / N).toFixed(2)} %, Unentschieden ${(ti / N).toFixed(2)} %`);
assert.ok(Math.abs(sp / N - 98.76) < 0.6);
assert.ok(Math.abs(bk / N - 98.94) < 0.6);
assert.equal(newShoe().length, 416);
console.log('Alle Baccara-Tests bestanden.');
