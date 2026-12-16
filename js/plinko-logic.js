// Spiellogik für Plinko: Auszahlungstabellen und Fallweg der Kugel.
// Der Weg wird vorab mit dem Zufallsgenerator des Geräts bestimmt (pro Reihe 50 % links, 50 % rechts),
// die Animation zeichnet ihn danach nur nach. Dadurch ist jede Kugel fair und unabhängig.
import { randomInt } from './rng.js?v=mxq118za';

export const REIHEN = [8, 12, 16];
export const RISIKEN = ['niedrig', 'mittel', 'hoch'];

// Linke Hälfte inklusive Mitte, von außen nach innen. Die rechte Seite ist gespiegelt.
// Auszahlungsquote je Tabelle zwischen 97,5 % und 98,5 % (siehe tools/plinko-test.mjs).
const HAELFTEN = {
  8: {
    niedrig: [5.5, 2, 1.1, 1, 0.5],
    mittel: [12, 3, 1.3, 0.7, 0.4],
    hoch: [27, 4, 1.5, 0.3, 0.2],
  },
  12: {
    niedrig: [9, 3, 1.5, 1.4, 1.1, 1, 0.5],
    mittel: [30, 10, 4, 2, 1.1, 0.6, 0.3],
    hoch: [160, 24, 8, 2, 0.7, 0.2, 0.2],
  },
  16: {
    niedrig: [16, 8, 2, 1.4, 1.3, 1.2, 1.1, 1, 0.5],
    mittel: [100, 40, 10, 5, 3, 1.4, 1, 0.5, 0.3],
    hoch: [800, 120, 25, 9, 4, 2, 0.2, 0.2, 0.2],
  },
};

/** Multiplikatoren aller Fächer von links nach rechts (Länge reihen + 1). */
export function multiplikatoren(reihen, risiko) {
  const h = HAELFTEN[reihen]?.[risiko];
  if (!h) throw new RangeError('Unbekannte Reihen/Risiko-Kombination');
  return [...h, ...h.slice(0, -1).reverse()];
}

function binom(n, k) {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** Wahrscheinlichkeit, in Fach k zu landen. */
export function wahrscheinlichkeit(reihen, k) {
  return binom(reihen, k) / 2 ** reihen;
}

/** Erwartete Auszahlungsquote (1 = 100 %). */
export function auszahlungsquote(reihen, risiko) {
  return multiplikatoren(reihen, risiko).reduce((s, m, k) => s + m * wahrscheinlichkeit(reihen, k), 0);
}

/** Zufälliger Fallweg: Array aus 0 (links) und 1 (rechts), eins pro Reihe. */
export function fallweg(reihen, zufall = randomInt) {
  return Array.from({ length: reihen }, () => zufall(2));
}

/** Fach, in dem ein Weg endet (= Anzahl der Rechts-Abpraller). */
export function fachAusWeg(weg) {
  return weg.reduce((s, d) => s + d, 0);
}

/** Gewinn in ganzen Münzen (abgerundet). */
export function gewinn(einsatz, multiplikator) {
  return Math.floor(einsatz * multiplikator + 1e-9);
}
