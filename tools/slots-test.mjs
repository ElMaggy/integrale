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

// Mittlere Reihe komplett Glocke -> Linie 1 gewinnt 180 x Linieneinsatz
const grid = Array.from({ length: 5 }, (_, i) => ['cherry', 'bell', i % 2 ? 'lemon' : 'grape']);
const res = evaluateGrid(grid, 2);
const l1 = res.wins.find((w) => w.line === 1);
assert.equal(l1.amount, 360);
assert.deepEqual(l1.cells, [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]);
console.log('Alle Slot-Tests bestanden.');
