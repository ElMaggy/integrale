// Tresor: Spiellogik des Block-Puzzles (ohne Darstellung, damit sie testbar bleibt).
// Feld: 8×8, als flaches Array mit 64 Einträgen (0 = leer, sonst Steinfarbe 1..FARBEN).
import { randomInt } from './rng.js?v=mxrcqcc2';

export const N = 8;
export const FARBEN = 7;

// Alle Formen als Liste von [zeile, spalte]. Gewicht = wie oft sie ungefähr kommen.
const F = (gewicht, ...zeilen) => {
  const zellen = [];
  zeilen.forEach((z, r) => [...z].forEach((ch, c) => ch === '#' && zellen.push([r, c])));
  return { zellen, gewicht, h: zeilen.length, b: Math.max(...zeilen.map((z) => z.length)) };
};

export const FORMEN = [
  F(4, '#'),
  F(5, '##'), F(5, '#', '#'),
  F(5, '###'), F(5, '#', '#', '#'),
  F(4, '####'), F(4, '#', '#', '#', '#'),
  F(2, '#####'), F(2, '#', '#', '#', '#', '#'),
  F(6, '##', '##'),
  F(2, '###', '###', '###'),
  F(3, '###', '###'), F(3, '##', '##', '##'),
  // kleine Ecken
  F(4, '##', '#.'), F(4, '##', '.#'), F(4, '#.', '##'), F(4, '.#', '##'),
  // L-Formen aus vier Steinen
  F(2, '#.', '#.', '##'), F(2, '.#', '.#', '##'), F(2, '##', '#.', '#.'), F(2, '##', '.#', '.#'),
  F(2, '###', '#..'), F(2, '###', '..#'), F(2, '#..', '###'), F(2, '..#', '###'),
  // T-Formen
  F(2, '###', '.#.'), F(2, '.#.', '###'), F(2, '#.', '##', '#.'), F(2, '.#', '##', '.#'),
  // Treppen
  F(2, '##.', '.##'), F(2, '.##', '##.'), F(2, '#.', '##', '.#'), F(2, '.#', '##', '#.'),
  // große Ecken
  F(1, '###', '#..', '#..'), F(1, '###', '..#', '..#'), F(1, '#..', '#..', '###'), F(1, '..#', '..#', '###'),
  // Diagonale
  F(1, '#.', '.#'), F(1, '.#', '#.'),
];

export const leeresFeld = () => Array(N * N).fill(0);

export function passt(feld, form, r0, c0) {
  for (const [r, c] of FORMEN[form].zellen) {
    const r1 = r0 + r, c1 = c0 + c;
    if (r1 < 0 || c1 < 0 || r1 >= N || c1 >= N || feld[r1 * N + c1]) return false;
  }
  return true;
}

export function passtIrgendwo(feld, form) {
  const { h, b } = FORMEN[form];
  for (let r = 0; r <= N - h; r++) for (let c = 0; c <= N - b; c++) if (passt(feld, form, r, c)) return true;
  return false;
}

/** Welche Reihen und Spalten wären nach dem Ablegen voll? (ohne das Feld zu ändern) */
export function volleLinien(feld, form, r0, c0) {
  const f = feld.slice();
  for (const [r, c] of FORMEN[form].zellen) f[(r0 + r) * N + c0 + c] = 1;
  const reihen = [], spalten = [];
  for (let i = 0; i < N; i++) {
    let rv = true, sv = true;
    for (let j = 0; j < N; j++) {
      if (!f[i * N + j]) rv = false;
      if (!f[j * N + i]) sv = false;
    }
    if (rv) reihen.push(i);
    if (sv) spalten.push(i);
  }
  return { reihen, spalten };
}

/** Punkte für das Räumen von `linien` Linien auf einmal bei Serie `serie` (1 = erste Räumung). */
export function linienPunkte(linien, serie) {
  if (!linien) return 0;
  const basis = 10 * linien * (linien + 1) / 2 * 2; // 1 → 20, 2 → 60, 3 → 120, 4 → 200 …
  return Math.round(basis * (1 + 0.5 * (serie - 1)));
}
export const LEER_BONUS = 300;

/**
 * Legt ein Teil ab. Gibt den neuen Zustand und was passiert ist zurück.
 * `serie` zählt Züge mit Räumung in Folge; ein Zug ohne Räumung setzt sie zurück.
 */
export function ablegen(feld, form, r0, c0, farbe, serie) {
  if (!passt(feld, form, r0, c0)) throw new Error('Teil passt dort nicht');
  const f = feld.slice();
  const gesetzt = FORMEN[form].zellen.map(([r, c]) => (r0 + r) * N + c0 + c);
  for (const i of gesetzt) f[i] = farbe;
  const { reihen, spalten } = volleLinien(feld, form, r0, c0);
  const weg = new Set();
  for (const r of reihen) for (let c = 0; c < N; c++) weg.add(r * N + c);
  for (const c of spalten) for (let r = 0; r < N; r++) weg.add(r * N + c);
  for (const i of weg) f[i] = 0;
  const linien = reihen.length + spalten.length;
  const neueSerie = linien ? serie + 1 : 0;
  const leer = linien > 0 && f.every((x) => !x);
  const punkte = gesetzt.length + linienPunkte(linien, neueSerie) + (leer ? LEER_BONUS : 0);
  return { feld: f, gesetzt, weg: [...weg], reihen, spalten, linien, serie: neueSerie, leer, punkte };
}

/** Würfelt eine Form nach Gewicht. */
function zufallsForm() {
  const summe = FORMEN.reduce((s, f) => s + f.gewicht, 0);
  let x = randomInt(summe);
  for (let i = 0; i < FORMEN.length; i++) {
    if (x < FORMEN[i].gewicht) return i;
    x -= FORMEN[i].gewicht;
  }
  return 0;
}

/**
 * Drei neue Teile. Damit es fair bleibt, passt mindestens eins davon irgendwo hin
 * (sofern es überhaupt eine passende Form gibt).
 */
export function neueTeile(feld) {
  let teile;
  for (let versuch = 0; versuch < 30; versuch++) {
    teile = [0, 1, 2].map(() => ({ form: zufallsForm(), farbe: 1 + randomInt(FARBEN) }));
    if (teile.some((t) => passtIrgendwo(feld, t.form))) return teile;
  }
  return teile;
}

/** Game Over: keins der übrigen Teile passt noch irgendwo. */
export function spielVorbei(feld, teile) {
  const rest = teile.filter(Boolean);
  return rest.length > 0 && !rest.some((t) => passtIrgendwo(feld, t.form));
}
