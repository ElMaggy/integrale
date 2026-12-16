// Kleine Tests der Linienbewertung. Aufruf: node tools/slots-test.mjs
import assert from 'node:assert/strict';
import { evaluateLine, evaluateGrid } from '../js/slots-logic.js';

assert.equal(evaluateLine(['bell', 'lemon', 'bell', 'bell', 'bell']), null);
assert.deepEqual(evaluateLine(['bell', 'bell', 'bell', 'lemon', 'lemon']), { symbol: 'bell', count: 3, multiplier: 15 });
assert.deepEqual(evaluateLine(['wild', 'bell', 'bell', 'bell', 'lemon']), { symbol: 'bell', count: 4, multiplier: 50 });
assert.deepEqual(evaluateLine(['wild', 'wild', 'wild', 'cherry', 'lemon']), { symbol: 'wild', count: 3, multiplier: 100 });
assert.deepEqual(evaluateLine(['wild', 'wild', 'wild', 'wild', 'wild']), { symbol: 'wild', count: 5, multiplier: 2500 });
assert.deepEqual(evaluateLine(['cherry', 'wild', 'wild', 'cherry', 'cherry']), { symbol: 'cherry', count: 5, multiplier: 50 });
assert.deepEqual(evaluateLine(['wild', 'wild', 'lemon', 'bell', 'bell']), { symbol: 'lemon', count: 3, multiplier: 6 });
assert.equal(evaluateLine(['wild', 'lemon', 'bell', 'bell', 'bell']), null);

// Mittlere Reihe komplett Glocke -> Linie 1 gewinnt 180 x Linieneinsatz (bei 1 Linie voll)
const grid = Array.from({ length: 5 }, (_, i) => ['cherry', 'bell', i % 2 ? 'lemon' : 'grape']);
assert.equal(evaluateGrid(grid, 2, 1).wins[0].amount, 360);
const res = evaluateGrid(grid, 2);
const l1 = res.wins.find((w) => w.line === 1);
assert.equal(l1.amount, 342); // 10 Linien: 95 %

// Obere Reihe komplett Kirsche -> Linie 2 zählt nur, wenn mindestens 3 Linien gespielt werden
const top = Array.from({ length: 5 }, (_, i) => ['cherry', i % 2 ? 'lemon' : 'grape', 'bell']);
assert.equal(evaluateGrid(top, 1, 1).total, 0);
assert.equal(evaluateGrid(top, 10, 3).wins[0].amount, 490); // 50 x 10 x 0,98
assert.deepEqual(l1.cells, [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]);
console.log('Alle Slot-Tests bestanden.');
