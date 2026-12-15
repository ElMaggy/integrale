// Tests der Blackjack-Logik. Aufruf: node tools/blackjack-test.mjs
import assert from 'node:assert/strict';
import { Blackjack, handValue } from '../js/blackjack-logic.js';

const c = (r) => ({ rank: r, suit: '♠' });
// Karten in Zieh-Reihenfolge: Spieler, Dealer, Spieler, Dealer, danach weitere
const game = (...ranks) => {
  const filler = Array.from({ length: 300 }, () => c('2'));
  return new Blackjack({ shoe: [...filler, ...ranks.map(c).reverse()], shuffleFn: (a) => a });
};

assert.deepEqual(handValue([c('A'), c('6')]), { total: 17, soft: true });
assert.deepEqual(handValue([c('A'), c('6'), c('K')]), { total: 17, soft: false });
assert.equal(handValue([c('A'), c('A'), c('9')]).total, 21);

// Blackjack zahlt 3:2
let g = game('A', '9', 'K', '7');
g.deal(10);
assert.equal(g.phase, 'done');
assert.equal(g.result.outcomes[0].outcome, 'blackjack');
assert.equal(g.result.total, 25);

// Stehen mit 20 gegen Dealer 17 (steht auf 17)
g = game('K', '10', 'Q', '7');
g.deal(10);
g.stand();
assert.equal(handValue(g.dealer).total, 17);
assert.equal(g.result.total, 20);

// Dealer steht auch auf Soft 17
g = game('K', '6', '8', 'A');
g.deal(10);
g.stand();
assert.equal(g.dealer.length, 2);
assert.equal(g.result.outcomes[0].outcome, 'win'); // 18 gegen 17

// Überkauft
g = game('K', '9', '6', '8', 'Q');
g.deal(10);
g.hit();
assert.equal(g.result.outcomes[0].outcome, 'bust');
assert.equal(g.dealer.length, 2); // Dealer zieht nicht, wenn alle Hände überkauft

// Verdoppeln: 11 + 10 = 21 gegen Dealer 6+10+5 = 21 -> Push
g = game('6', '6', '5', '10', 'K', '5');
g.deal(10);
assert.ok(g.canDouble());
assert.equal(g.double(), 10);
assert.equal(g.hands[0].bet, 20);
assert.equal(handValue(g.dealer).total, 21);
assert.equal(g.result.outcomes[0].outcome, 'push');
assert.equal(g.result.total, 20);

// Teilen von 8ern: Hand 1: 8+3+K=21, Hand 2: 8+10=18 gegen Dealer 10+7
g = game('8', '10', '8', '7', '3', '10', 'K');
g.deal(10);
assert.ok(g.canSplit());
g.split();
assert.equal(g.hands.length, 2);
assert.equal(handValue(g.hands[0].cards).total, 11);
g.hit(); // 21 -> automatisch nächste Hand
assert.equal(g.active, 1);
g.stand();
assert.equal(g.phase, 'done');
assert.deepEqual(g.result.outcomes.map((o) => o.outcome), ['win', 'win']);
assert.equal(g.result.total, 40);

// Geteilte Asse: je eine Karte, 21 nach Teilen ist kein Blackjack (zahlt 1:1)
g = game('A', '9', 'A', '9', 'K', '5');
g.deal(10);
g.split();
assert.equal(g.phase, 'done');
assert.deepEqual(g.result.outcomes.map((o) => o.outcome), ['win', 'lose']); // 21 vs 18, 16 vs 18
assert.equal(g.result.total, 20);

// Versicherung bei Dealer-Ass mit Blackjack
g = game('10', 'A', '9', 'K');
g.deal(10);
assert.equal(g.phase, 'insurance');
assert.equal(g.insurance(true), 5);
assert.equal(g.phase, 'done');
assert.equal(g.result.outcomes[0].outcome, 'lose');
assert.equal(g.result.total, 15);

// Versicherung abgelehnt, Dealer hat keinen Blackjack
g = game('10', 'A', '9', '5', '2');
g.deal(10);
g.insurance(false);
assert.equal(g.phase, 'player');
g.stand(); // Dealer A+5=16 soft -> zieht 2 = 18 soft, steht
assert.equal(handValue(g.dealer).total, 18);
assert.equal(g.result.outcomes[0].outcome, 'win');

// Simulation einfacher Strategie zur Plausibilität
let bet = 0, back = 0;
const sim = new Blackjack();
for (let i = 0; i < 100000; i++) {
  sim.deal(10); bet += 10;
  if (sim.phase === 'insurance') sim.insurance(false);
  while (sim.phase === 'player') {
    const v = handValue(sim.activeHand.cards);
    const up = Math.min(10, ['J','Q','K'].includes(sim.dealerUp.rank) ? 10 : sim.dealerUp.rank === 'A' ? 11 : Number(sim.dealerUp.rank));
    if (sim.canDouble() && (v.total === 11 || (v.total === 10 && up < 10)) && !v.soft) { bet += sim.double(); continue; }
    if (v.total >= 17 || (v.total >= 13 && up <= 6 && !v.soft) || (v.soft && v.total >= 18)) sim.stand();
    else sim.hit();
  }
  back += sim.result.total;
}
console.log(`Simulierte Auszahlungsquote (einfache Strategie): ${((back / bet) * 100).toFixed(2)} %`);
console.log('Alle Blackjack-Tests bestanden.');
