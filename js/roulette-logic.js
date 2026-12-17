// Reine Spiellogik für europäisches Roulette (eine Null), ohne DOM.
import { randomInt } from './rng.js?v=mxrese5a';

// Reihenfolge der Fächer im Kessel, im Uhrzeigersinn ab der Null.
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5,
  24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export function colorOf(n) {
  if (n === 0) return 'gruen';
  return RED.has(n) ? 'rot' : 'schwarz';
}

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Auszahlung (x:1) abhängig von der Anzahl abgedeckter Zahlen. */
export function payoutFor(count) {
  return 36 / count - 1;
}

function bet(id, label, numbers) {
  return { id, label, numbers: [...numbers].sort((a, b) => a - b), payout: payoutFor(numbers.length) };
}

/** Alle erlaubten Wetten, nach ID. */
export const BETS = (() => {
  const all = {};
  const add = (b) => (all[b.id] = b);

  // Plein
  for (let n = 0; n <= 36; n++) add(bet(`n${n}`, `Plein ${n}`, [n]));

  // Tischraster: Spalte c (0..11), Zeile r (0 oben .. 2 unten) -> Zahl
  const at = (c, r) => 3 * (c + 1) - r;
  for (let c = 0; c < 12; c++) {
    for (let r = 0; r < 3; r++) {
      const n = at(c, r);
      if (c < 11) { const m = at(c + 1, r); add(bet(`s${n}-${m}`, `Cheval ${n}/${m}`, [n, m])); }
      if (r < 2) { const m = at(c, r + 1); add(bet(`s${m}-${n}`, `Cheval ${m}/${n}`, [m, n])); }
      if (c < 11 && r < 2) {
        const nums = [at(c, r), at(c, r + 1), at(c + 1, r), at(c + 1, r + 1)].sort((a, b) => a - b);
        add(bet(`c${nums[0]}`, `Carré ${nums.join('/')}`, nums));
      }
    }
    const street = [at(c, 2), at(c, 1), at(c, 0)];
    add(bet(`t${street[0]}`, `Transversale ${street[0]}–${street[2]}`, street));
    if (c < 11) add(bet(`six${street[0]}`, `Sixain ${street[0]}–${street[0] + 5}`, range(street[0], street[0] + 5)));
  }

  // Null-Kombinationen
  for (const n of [1, 2, 3]) add(bet(`s0-${n}`, `Cheval 0/${n}`, [0, n]));
  add(bet('tr0-1-2', 'Dreier 0/1/2', [0, 1, 2]));
  add(bet('tr0-2-3', 'Dreier 0/2/3', [0, 2, 3]));

  // Außenwetten
  add(bet('rot', 'Rot', [...RED]));
  add(bet('schwarz', 'Schwarz', range(1, 36).filter((n) => !RED.has(n))));
  add(bet('gerade', 'Gerade', range(1, 36).filter((n) => n % 2 === 0)));
  add(bet('ungerade', 'Ungerade', range(1, 36).filter((n) => n % 2 === 1)));
  add(bet('tief', '1–18', range(1, 18)));
  add(bet('hoch', '19–36', range(19, 36)));
  for (let d = 0; d < 3; d++) add(bet(`d${d + 1}`, `${d + 1}. Dutzend`, range(12 * d + 1, 12 * d + 12)));
  for (let k = 0; k < 3; k++) add(bet(`k${k + 1}`, `${k + 1}. Kolonne`, range(1, 36).filter((n) => n % 3 === (k + 1) % 3)));

  return all;
})();

export function spinResult() {
  return randomInt(37);
}

/**
 * Wertet Einsätze aus. bets: { betId: betrag }.
 * Gibt { result, total (Rückzahlung inkl. Einsatz), wins: [{id, amount, payout}] } zurück.
 */
export function settle(bets, result) {
  const wins = [];
  let total = 0;
  for (const [id, amount] of Object.entries(bets)) {
    const b = BETS[id];
    if (!b || amount <= 0) continue;
    if (b.numbers.includes(result)) {
      const back = amount * (b.payout + 1);
      wins.push({ id, label: b.label, amount, back });
      total += back;
    }
  }
  return { result, total, wins };
}
