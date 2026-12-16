// Schiffe versenken: der Computergegner.
// Er sieht nur, was ein Mensch auch sieht: seine Schüsse und die versenkten Schiffe.
import { GROESSE, FLOTTE, sicherFrei } from './schiffe-regeln.js?v=mxq2f7mz';

const N = GROESSE * GROESSE;
const xy = (i) => [i % GROESSE, Math.floor(i / GROESSE)];
const idx = (x, y) => y * GROESSE + x;
const drin = (x, y) => x >= 0 && y >= 0 && x < GROESSE && y < GROESSE;

/** Felder: 0 offen, 1 Wasser, 2 Treffer (Schiff noch nicht versenkt), 3 versenkt, 4 sicher frei. */
function karte(s, regeln) {
  const k = s.schuesse.slice();
  for (const v of s.versenkt) {
    if (!v || !v.versenkt) continue;
    for (let j = 0; j < v.laenge; j++) k[v.quer ? idx(v.x + j, v.y) : idx(v.x, v.y + j)] = 3;
  }
  for (const i of sicherFrei(s, regeln)) k[i] = 4;
  return k;
}

function zufallsAus(liste, zufall) {
  return liste[zufall(liste.length)];
}

/** Offene Nachbarfelder der Treffer, bei mehreren Treffern in einer Reihe nur die Enden der Reihe. */
function zielFelder(k) {
  const treffer = [];
  for (let i = 0; i < N; i++) if (k[i] === 2) treffer.push(i);
  if (!treffer.length) return [];
  // Reihen aus mindestens zwei Treffern zuerst verlängern
  const enden = new Set();
  for (const t of treffer) {
    const [x, y] = xy(t);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      if (!(drin(x + dx, y + dy) && k[idx(x + dx, y + dy)] === 2)) continue;
      if (drin(x - dx, y - dy) && k[idx(x - dx, y - dy)] === 2) continue; // nicht der Anfang der Reihe
      let ex = x;
      let ey = y;
      while (drin(ex + dx, ey + dy) && k[idx(ex + dx, ey + dy)] === 2) {
        ex += dx;
        ey += dy;
      }
      if (drin(ex + dx, ey + dy) && k[idx(ex + dx, ey + dy)] === 0) enden.add(idx(ex + dx, ey + dy));
      if (drin(x - dx, y - dy) && k[idx(x - dx, y - dy)] === 0) enden.add(idx(x - dx, y - dy));
    }
  }
  if (enden.size) return [...enden];
  const nachbarn = new Set();
  for (const t of treffer) {
    const [x, y] = xy(t);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (drin(x + dx, y + dy) && k[idx(x + dx, y + dy)] === 0) nachbarn.add(idx(x + dx, y + dy));
    }
  }
  return [...nachbarn];
}

/** Wahrscheinlichkeitskarte: In wie vielen möglichen Lagen der übrigen Schiffe liegt jedes Feld? */
function dichte(k, s) {
  const laengen = FLOTTE.filter((_, i) => !(s.versenkt[i] && s.versenkt[i].versenkt)).map((t) => t.laenge);
  const offeneTreffer = k.some((v) => v === 2);
  const wert = new Array(N).fill(0);
  for (const L of laengen) {
    for (const quer of [true, false]) {
      for (let y = 0; y < GROESSE - (quer ? 0 : L - 1); y++) {
        for (let x = 0; x < GROESSE - (quer ? L - 1 : 0); x++) {
          let geht = true;
          let treffer = 0;
          for (let j = 0; j < L; j++) {
            const v = k[quer ? idx(x + j, y) : idx(x, y + j)];
            if (v === 2) treffer++;
            else if (v !== 0) {
              geht = false;
              break;
            }
          }
          if (!geht || (offeneTreffer && treffer === 0)) continue;
          const gewicht = offeneTreffer ? 30 ** treffer : 1;
          for (let j = 0; j < L; j++) {
            const i = quer ? idx(x + j, y) : idx(x, y + j);
            if (k[i] === 0) wert[i] += gewicht;
          }
        }
      }
    }
  }
  return wert;
}

/**
 * Nächster Schuss des Bots: { x, y }.
 * s: Sicht auf das Brett des Gegners (aus sicht()), staerke: 'leicht' | 'mittel' | 'schwer',
 * zufall(n): ganze Zahl in [0, n).
 */
export function botSchuss(s, regeln, staerke, zufall) {
  const k = karte(s, regeln);
  const offen = [];
  for (let i = 0; i < N; i++) if (k[i] === 0) offen.push(i);
  if (!offen.length) return null;

  let wahl;
  if (staerke === 'leicht') {
    const ziele = zielFelder(k);
    wahl = ziele.length && zufall(10) < 4 ? zufallsAus(ziele, zufall) : zufallsAus(offen, zufall);
  } else if (staerke === 'mittel') {
    const ziele = zielFelder(k);
    if (ziele.length) wahl = zufallsAus(ziele, zufall);
    else {
      // Schachbrettmuster: das kleinste Schiff ist mindestens 2 lang
      const muster = offen.filter((i) => (i % GROESSE + Math.floor(i / GROESSE)) % 2 === 0);
      wahl = zufallsAus(muster.length ? muster : offen, zufall);
    }
  } else {
    const w = dichte(k, s);
    let max = -1;
    let beste = [];
    for (const i of offen) {
      if (w[i] > max) {
        max = w[i];
        beste = [i];
      } else if (w[i] === max) beste.push(i);
    }
    wahl = zufallsAus(max > 0 ? beste : offen, zufall);
  }
  const [x, y] = xy(wahl);
  return { x, y };
}
