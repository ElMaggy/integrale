// Spiellogik für Plinko: Auszahlungstabellen und Trefferwahrscheinlichkeiten.
// Wo die Kugel landet, entscheidet die Physik-Simulation (plinko-physik.js).
// Die Wahrscheinlichkeiten unten sind mit genau dieser Simulation gemessen
// (1,2 Millionen Kugeln je Reihenzahl, links/rechts gemittelt) und dienen nur dazu,
// die Auszahlungstabellen fair einzustellen. tools/plinko-test.mjs prüft, dass Physik und Tabelle zusammenpassen.

export const REIHEN = [8, 12, 16];
export const RISIKEN = ['niedrig', 'mittel', 'hoch'];

// Linke Hälfte inklusive Mitte, von außen nach innen. Die rechte Seite ist gespiegelt.
const VERTEILUNG = {
  8: [0.002716, 0.03328, 0.1144, 0.2171, 0.2651],
  12: [0.0004029, 0.005027, 0.02226, 0.06153, 0.1227, 0.1834, 0.2096],
  16: [0.00006042, 0.0007717, 0.004154, 0.01422, 0.03649, 0.07393, 0.1205, 0.1609, 0.1781],
};

// Auszahlungsquote je Tabelle zwischen 97,5 % und 98,5 %.
const HAELFTEN = {
  8: {
    niedrig: [5.6, 2, 1.1, 1, 0.5],
    mittel: [13, 3, 1.3, 0.7, 0.42],
    hoch: [29, 4.5, 1.5, 0.3, 0.2],
  },
  12: {
    niedrig: [7, 2.5, 1.3, 1.2, 1.1, 1, 0.5],
    mittel: [18, 7, 3, 1.7, 1.1, 0.6, 0.3],
    hoch: [80, 14, 6, 2, 0.6, 0.2, 0.2],
  },
  16: {
    niedrig: [12, 5, 1.7, 1.3, 1.1, 1.1, 1.1, 1, 0.5],
    mittel: [50, 18, 6, 3.5, 2.3, 1.2, 1, 0.5, 0.3],
    hoch: [250, 40, 12, 5, 2.8, 2, 0.2, 0.2, 0.2],
  },
};

const spiegeln = (h) => [...h, ...h.slice(0, -1).reverse()];

/** Multiplikatoren aller Fächer von links nach rechts (Länge reihen + 1). */
export function multiplikatoren(reihen, risiko) {
  const h = HAELFTEN[reihen]?.[risiko];
  if (!h) throw new RangeError('Unbekannte Reihen/Risiko-Kombination');
  return spiegeln(h);
}

/** Gemessene Wahrscheinlichkeit, in Fach k zu landen. */
export function wahrscheinlichkeit(reihen, k) {
  return spiegeln(VERTEILUNG[reihen])[k];
}

/** Erwartete Auszahlungsquote (1 = 100 %). */
export function auszahlungsquote(reihen, risiko) {
  return multiplikatoren(reihen, risiko).reduce((s, m, k) => s + m * wahrscheinlichkeit(reihen, k), 0);
}

/** Gewinn in ganzen Münzen (abgerundet). */
export function gewinn(einsatz, multiplikator) {
  return Math.floor(einsatz * multiplikator + 1e-9);
}
