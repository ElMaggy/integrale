// Erzeugt src/ai/preflopTable.ts: Stärke aller 169 Starthände per Monte-Carlo-Simulation.
import { writeFileSync } from 'node:fs';
import { createRng, evaluate, makeCard } from '../src/engine';

const rng = createRng(20261202);
function equity(c1: number, c2: number, opps: number, sims: number): number {
  const rest: number[] = [];
  for (let c = 0; c < 52; c++) if (c !== c1 && c !== c2) rest.push(c);
  let won = 0;
  const need = 5 + 2 * opps;
  for (let s = 0; s < sims; s++) {
    for (let i = 0; i < need; i++) {
      const j = i + Math.floor(rng() * (rest.length - i));
      const t = rest[i]; rest[i] = rest[j]; rest[j] = t;
    }
    const board = rest.slice(0, 5);
    const mine = evaluate([c1, c2, ...board]);
    let best = 0, ties = 0;
    for (let o = 0; o < opps; o++) {
      const v = evaluate([rest[5 + 2 * o], rest[6 + 2 * o], ...board]);
      if (v > best) { best = v; ties = 0; }
      if (v === mine) ties++;
    }
    if (mine > best) won += 1;
    else if (mine === best) won += 1 / (ties + 1);
  }
  return won / sims;
}
// Matrix [a][b]: a > b = suited (hoch, tief), a < b = offsuit (tief, hoch), a == b = Paar.
const table: number[][] = [];
for (let a = 0; a < 13; a++) {
  table.push([]);
  for (let b = 0; b < 13; b++) {
    const hi = Math.max(a, b), lo = Math.min(a, b);
    const c1 = makeCard(hi, 0);
    const c2 = a > b ? makeCard(lo, 0) : makeCard(lo, 1);
    const hu = equity(c1, c2, 1, 30000);
    const multi = equity(c1, c2, 4, 30000);
    // Mischung aus Heads-up und 5-Spieler-Stärke, jeweils relativ zum Durchschnitt (0.5 bzw. 0.2).
    table[a].push(Math.round((hu / 0.5 + multi / 0.2) * 500) / 1000);
  }
}
writeFileSync(
  'src/ai/preflopTable.ts',
  `// Automatisch erzeugt von scripts/gen-preflop.ts – nicht von Hand ändern.\n// Index [a][b] nach Rang (0 = Zwei … 12 = Ass): a > b suited, a < b offsuit, a == b Paar.\n// Wert: Stärke relativ zum Durchschnitt (1.0 = durchschnittliche Hand).\nexport const PREFLOP_STRENGTH: number[][] = ${JSON.stringify(table).replace(/\],/g, '],\n  ').replace('[[', '[\n  [').replace(']]', '],\n]')};\n`,
);
console.log('AA', table[12][12], 'AKs', table[12][11], 'AKo', table[11][12], '72o', table[0][5], '22', table[0][0], 'JTs', table[9][8]);
