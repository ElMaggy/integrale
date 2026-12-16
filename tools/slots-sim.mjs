// Simuliert viele Drehungen und gibt die Auszahlungsquote (RTP) aus.
// Aufruf: node tools/slots-sim.mjs [anzahl] [einsatz-pro-linie]
import { spinGrid, evaluateGrid, LINE_COUNTS } from '../js/slots-logic.js';

const N = Number(process.argv[2] || 1_000_000);
const BET = Number(process.argv[3] || 1);
console.log(`Drehungen: ${N} je Linienanzahl, Einsatz pro Linie ${BET}`);
for (const lines of LINE_COUNTS) {
  let paid = 0;
  let hits = 0;
  for (let i = 0; i < N; i++) {
    const { total } = evaluateGrid(spinGrid(), BET, lines);
    paid += total;
    if (total > 0) hits++;
  }
  const rtp = ((paid / (N * lines * BET)) * 100).toFixed(2);
  console.log(`${String(lines).padStart(2)} Linien: Auszahlungsquote ${rtp} %, Trefferquote ${((hits / N) * 100).toFixed(2)} %`);
}
