// Spiellogik für Plinko: Auszahlungstabellen und Trefferwahrscheinlichkeiten.
// Wo die Kugel landet, entscheidet die Physik-Simulation (plinko-physik.js).
// Die Wahrscheinlichkeiten unten sind mit genau dieser Simulation gemessen
// (1,2 Millionen Kugeln je Reihenzahl, links/rechts gemittelt) und dienen nur dazu,
// die Auszahlungstabellen fair einzustellen. tools/plinko-test.mjs prüft, dass Physik und Tabelle zusammenpassen.

export const REIHEN = [8, 12, 16];
export const RISIKEN = ['niedrig', 'mittel', 'hoch'];

// Linke Hälfte inklusive Mitte, von außen nach innen. Die rechte Seite ist gespiegelt.
const VERTEILUNG = {
  8: [0.001062, 0.03855, 0.1179, 0.2118, 0.2613],
  12: [0.0001417, 0.005497, 0.02473, 0.06609, 0.1249, 0.1788, 0.1997],
  16: [0.00001583, 0.0007446, 0.004515, 0.01587, 0.03986, 0.07688, 0.1205, 0.1565, 0.1702],
};

// Auszahlungsquote je Tabelle zwischen 97,5 % und 98,5 %.
const HAELFTEN = {
  8: {
    niedrig: [5.6, 2, 1.1, 1, 0.5],
    mittel: [13, 3.1, 1.3, 0.7, 0.42],
    hoch: [36, 4.8, 1.5, 0.3, 0.2],
  },
  12: {
    niedrig: [7, 2.5, 1.3, 1.2, 1.1, 1, 0.5],
    mittel: [18, 6, 2.8, 1.7, 1.1, 0.6, 0.3],
    hoch: [100, 12, 6, 2, 0.6, 0.2, 0.2],
  },
  16: {
    niedrig: [12, 5, 1.7, 1.3, 1.1, 1.1, 1.1, 1, 0.5],
    mittel: [50, 14, 5, 3.1, 2.3, 1.2, 1, 0.5, 0.3],
    hoch: [400, 30, 10, 5, 2.8, 2, 0.2, 0.2, 0.2],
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
