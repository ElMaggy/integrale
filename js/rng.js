// Zufallszahlen aus dem kryptografischen Zufallsgenerator des Geräts.
// Alles wird lokal im Browser berechnet, es gibt keinen Server.

const cryptoObj = globalThis.crypto;

/** Gleichverteilte ganze Zahl in [0, max) ohne Modulo-Verzerrung. */
export function randomInt(max) {
  if (!Number.isInteger(max) || max <= 0) throw new RangeError('max muss > 0 sein');
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let x;
  do {
    cryptoObj.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % max;
}

/** Wählt einen Eintrag anhand seines Gewichts (Feld `weight`). */
export function weightedPick(items) {
  const total = items.reduce((s, it) => s + it.weight, 0);
  let r = randomInt(total);
  for (const it of items) {
    if (r < it.weight) return it;
    r -= it.weight;
  }
  return items[items.length - 1];
}

/** Fisher-Yates-Mischung (für Blackjack später). */
export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
