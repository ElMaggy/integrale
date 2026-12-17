// Spiellogik für Plinko: Auszahlungstabellen und Trefferwahrscheinlichkeiten.
// Wo die Kugel landet, entscheidet die Physik-Simulation (plinko-physik.js).
// Die Wahrscheinlichkeiten unten sind mit genau dieser Simulation gemessen
// (1,2 Millionen Kugeln je Reihenzahl, links/rechts gemittelt) und dienen nur dazu,
// die Auszahlungstabellen fair einzustellen. tools/plinko-test.mjs prüft, dass Physik und Tabelle zusammenpassen.

export const REIHEN = [8, 12, 16];
export const RISIKEN = ['niedrig', 'mittel', 'hoch'];

// Linke Hälfte inklusive Mitte, von außen nach innen. Die rechte Seite ist gespiegelt.
const VERTEILUNG = {
  8: [0.004148, 0.0323, 0.1104, 0.2178, 0.2709],
  12: [0.0002954, 0.003318, 0.01739, 0.05565, 0.1211, 0.1914, 0.2216],
  16: [0.00002208, 0.0003125, 0.002208, 0.009373, 0.02955, 0.06846, 0.122, 0.1718, 0.1926],
};

// Auszahlungsquote je Tabelle zwischen 97,5 % und 98,5 %.
const HAELFTEN = {
  8: {
    niedrig: [5.2, 1.9, 1.1, 1, 0.5],
    mittel: [11, 2.9, 1.3, 0.7, 0.4],
    hoch: [25, 4, 1.5, 0.3, 0.2],
  },
  12: {
    niedrig: [8, 2.8, 1.4, 1.3, 1.1, 1, 0.5],
    mittel: [25, 9, 3.5, 2, 1.1, 0.6, 0.3],
    hoch: [140, 22, 7.6, 2, 0.6, 0.2, 0.2],
  },
  16: {
    niedrig: [15, 7, 2, 1.4, 1.2, 1.2, 1.1, 1, 0.5],
    mittel: [80, 30, 9, 4.5, 2.9, 1.4, 1, 0.5, 0.3],
    hoch: [600, 100, 22, 8, 3.6, 2, 0.2, 0.2, 0.2],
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
