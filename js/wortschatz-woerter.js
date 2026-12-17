// Wörterbuch für Wortschatz: ein kompakter Wortgraph (DAWG) aus daten/wortschatz.bin.
// Läuft im Browser, in Node (Tests) und im Cloudflare-Worker (Online-Räume prüfen jeden Zug).
// Aufbau der Datei: siehe tools/wortschatz-woerterbuch.mjs.

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ';

/** Kleinste Teillänge bei zusammengesetzten Wörtern (HAUS + TÜR). */
const TEIL_MIN = 3;

export class Woerterbuch {
  /** daten: Uint32Array mit den Kanten. */
  constructor(daten) {
    this.d = daten;
    this.cache = new Map();
  }

  /** Kante für einen Buchstaben-Index in der Kantenliste ab `liste`, sonst -1. */
  kante(liste, b) {
    const d = this.d;
    for (let i = liste; ; i++) {
      const e = d[i];
      if ((e & 31) === b) return e;
      if (e & 32) return -1;
    }
  }

  /** 0 = unbekannt, 1 = Wort, 3 = Wort und Nomen(form). */
  art(wort) {
    let liste = 0;
    let e = -1;
    for (let i = 0; i < wort.length; i++) {
      if (i > 0) {
        liste = e >>> 8;
        if (!liste) return 0;
      }
      const b = ALPHABET.indexOf(wort[i]);
      if (b < 0) return 0;
      e = this.kante(liste, b);
      if (e < 0) return 0;
    }
    if (e < 0) return 0;
    return (e & 64 ? 1 : 0) | (e & 128 ? 2 : 0);
  }

  istWort(wort) {
    return (this.art(wort) & 1) === 1;
  }

  /**
   * Gültig für das Spiel: steht im Wörterbuch oder ist aus Nomen zusammengesetzt
   * (HAUS+TÜR, ARBEIT+S+ZEIT, BLUMEN+TOPF, auch dreiteilig).
   */
  gueltig(wort) {
    if (wort.length < 2) return false;
    if (this.istWort(wort)) return true;
    return this.zusammengesetzt(wort, 0);
  }

  zusammengesetzt(wort, tiefe) {
    const schluessel = wort;
    if (tiefe === 0 && this.cache.has(schluessel)) return this.cache.get(schluessel);
    let ok = false;
    if (tiefe < 2) {
      for (let i = TEIL_MIN; i <= wort.length - TEIL_MIN && !ok; i++) {
        const rest = wort.slice(i);
        if (!(this.art(rest) & 2) && !this.zusammengesetzt(rest, tiefe + 1)) continue;
        const vorne = wort.slice(0, i);
        if (this.art(vorne) & 2) ok = true;
        else if (vorne.endsWith('S') && vorne.length > TEIL_MIN && this.art(vorne.slice(0, -1)) & 2) ok = true;
      }
    }
    if (tiefe === 0) {
      if (this.cache.size > 5000) this.cache.clear();
      this.cache.set(schluessel, ok);
    }
    return ok;
  }
}

export function ausBytes(buffer) {
  const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const kopie = new Uint8Array(u8.length);
  kopie.set(u8);
  return new Woerterbuch(new Uint32Array(kopie.buffer));
}

let laden = null;
/** Lädt das Wörterbuch einmal von der Seite (Browser). */
export function woerterbuchLaden(url) {
  if (!laden) {
    laden = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`Wörterbuch nicht gefunden (${r.status})`);
        return r.arrayBuffer();
      })
      .then(ausBytes)
      .catch((e) => {
        laden = null;
        throw e;
      });
  }
  return laden;
}
