// Simuliert viele Drehungen und gibt die Auszahlungsquote (RTP) aus.
// Aufruf: node tools/slots-sim.mjs [anzahl]
import { spinGrid, evaluateGrid, PAYLINES } from '../js/slots-logic.js';

const N = Number(process.argv[2] || 1_000_000);
let paid = 0;
let hits = 0;
for (let i = 0; i < N; i++) {
  const { total } = evaluateGrid(spinGrid(), 1);
  paid += total;
  if (total > 0) hits++;
}
const bet = N * PAYLINES.length;
console.log(`Drehungen: ${N}`);
console.log(`Auszahlungsquote: ${((paid / bet) * 100).toFixed(2)} %`);
console.log(`Trefferquote: ${((hits / N) * 100).toFixed(2)} %`);
