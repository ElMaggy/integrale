// Reine Spiellogik für den Slot-Automaten (ohne DOM), damit sie testbar ist.
import { weightedPick } from './rng.js?v=mxom4fh4';

export const REELS = 5;
export const ROWS = 3;

// Symbole mit Gewicht (Häufigkeit) und Auszahlung als Vielfaches des Linieneinsatzes
// für 3, 4 bzw. 5 gleiche Symbole von links. Wild ist Joker und ersetzt jedes Symbol.
export const SYMBOLS = [
  { id: 'cherry', name: 'Kirsche', weight: 30, pays: [5, 15, 50] },
  { id: 'lemon', name: 'Zitrone', weight: 27, pays: [6, 20, 60] },
  { id: 'grape', name: 'Trauben', weight: 22, pays: [10, 30, 100] },
  { id: 'bell', name: 'Glocke', weight: 16, pays: [15, 50, 180] },
  { id: 'bar', name: 'BAR', weight: 11, pays: [25, 100, 375] },
  { id: 'seven', name: 'Sieben', weight: 7, pays: [50, 200, 1000] },
  { id: 'wild', name: 'Wild (Joker)', weight: 4, pays: [100, 500, 2500], wild: true },
];

const BY_ID = Object.fromEntries(SYMBOLS.map((s) => [s.id, s]));
export const symbolById = (id) => BY_ID[id];

// 10 Gewinnlinien: für jede Walze die Zeile (0 = oben, 1 = Mitte, 2 = unten).
export const PAYLINES = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 2, 1],
];

export const LINE_BETS = [1, 2, 5, 10, 25, 50];

/** Erzeugt ein Raster grid[walze][zeile] mit Symbol-IDs. */
export function spinGrid(pick = weightedPick) {
  const grid = [];
  for (let r = 0; r < REELS; r++) {
    const col = [];
    for (let row = 0; row < ROWS; row++) col.push(pick(SYMBOLS).id);
    grid.push(col);
  }
  return grid;
}

/** Bewertet eine einzelne Linie. Gibt {symbol, count, multiplier} oder null zurück. */
export function evaluateLine(ids) {
  // Reine Joker-Kette von links
  let wildRun = 0;
  while (wildRun < ids.length && BY_ID[ids[wildRun]].wild) wildRun++;

  // Erstes Nicht-Joker-Symbol bestimmt die Linie
  const base = ids.find((id) => !BY_ID[id].wild);
  let symCount = 0;
  if (base) {
    while (symCount < ids.length && (ids[symCount] === base || BY_ID[ids[symCount]].wild)) symCount++;
  }

  const payFor = (id, count) => (count >= 3 ? BY_ID[id].pays[count - 3] : 0);
  const wildPay = payFor('wild', wildRun);
  const symPay = base ? payFor(base, symCount) : 0;

  if (wildPay === 0 && symPay === 0) return null;
  if (wildPay >= symPay) return { symbol: 'wild', count: wildRun, multiplier: wildPay };
  return { symbol: base, count: symCount, multiplier: symPay };
}

/** Bewertet alle Linien. Gibt Gewinne und Gesamtgewinn in Münzen zurück. */
export function evaluateGrid(grid, lineBet) {
  const wins = [];
  PAYLINES.forEach((line, i) => {
    const ids = line.map((row, reel) => grid[reel][row]);
    const res = evaluateLine(ids);
    if (res) {
      wins.push({
        line: i + 1,
        ...res,
        amount: res.multiplier * lineBet,
        cells: line.slice(0, res.count).map((row, reel) => [reel, row]),
      });
    }
  });
  return { wins, total: wins.reduce((s, w) => s + w.amount, 0) };
}
