// Kleine Tests der Linienbewertung. Aufruf: node tools/slots-test.mjs
import assert from 'node:assert/strict';
import { evaluateLine, evaluateGrid } from '../js/slots-logic.js';

assert.equal(evaluateLine(['pi', 'e', 'pi', 'pi', 'pi']), null);
assert.deepEqual(evaluateLine(['pi', 'pi', 'pi', 'e', 'e']), { symbol: 'pi', count: 3, multiplier: 15 });
assert.deepEqual(evaluateLine(['inf', 'pi', 'pi', 'pi', 'e']), { symbol: 'pi', count: 4, multiplier: 50 });
assert.deepEqual(evaluateLine(['inf', 'inf', 'inf', 'sqrt', 'e']), { symbol: 'inf', count: 3, multiplier: 100 });
assert.deepEqual(evaluateLine(['inf', 'inf', 'inf', 'inf', 'inf']), { symbol: 'inf', count: 5, multiplier: 2500 });
assert.deepEqual(evaluateLine(['sqrt', 'inf', 'inf', 'sqrt', 'sqrt']), { symbol: 'sqrt', count: 5, multiplier: 50 });
assert.deepEqual(evaluateLine(['inf', 'inf', 'e', 'pi', 'pi']), { symbol: 'e', count: 3, multiplier: 6 });
assert.equal(evaluateLine(['inf', 'e', 'pi', 'pi', 'pi']), null);

// Mittlere Reihe komplett π -> Linie 1 gewinnt 180 x Linieneinsatz
const grid = Array.from({ length: 5 }, (_, i) => ['sqrt', 'pi', i % 2 ? 'e' : 'phi']);
const res = evaluateGrid(grid, 2);
const l1 = res.wins.find((w) => w.line === 1);
assert.equal(l1.amount, 360);
assert.deepEqual(l1.cells, [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]);
console.log('Alle Slot-Tests bestanden.');
