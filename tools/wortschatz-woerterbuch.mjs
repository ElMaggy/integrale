// Baut das Wörterbuch für Wortschatz (daten/wortschatz.bin) aus dem deutschen Hunspell-Wörterbuch
// (igerman98 / npm-Paket "dictionary-de", Lizenz GPL-2.0 oder GPL-3.0).
//
//   npm pack dictionary-de@3.0.0 && tar xzf dictionary-de-3.0.0.tgz
//   unmunch package/index.dic package/index.aff > formen.txt     (Paket hunspell-tools)
//   node tools/wortschatz-woerterbuch.mjs formen.txt
//
// Aufgenommen werden alle Wortformen aus 2 bis 15 Buchstaben (A–Z, Ä, Ö, Ü; ß wird zu SS), ohne
// Abkürzungen (keine Großbuchstaben im Wortinneren, mindestens ein Vokal). Großgeschriebene Formen
// werden als Nomen markiert: daraus setzt js/wortschatz-woerter.js zusammengesetzte Wörter zusammen.
//
// Format: ein minimaler Wortgraph (DAWG) als Uint32-Liste von Kanten, Little Endian.
//   Bits 0–4 Buchstabe (Index in ALPHABET), Bit 5 letzte Kante der Liste, Bit 6 Wortende,
//   Bit 7 Nomenende, Bits 8–31 Index der Kantenliste des Kindknotens (0 = keine Kinder).
// Die Kantenliste des Wurzelknotens beginnt bei Index 0.
import fs from 'node:fs';
import path from 'node:path';
import { ALPHABET } from '../js/wortschatz-woerter.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const quelle = process.argv[2];
if (!quelle) {
  console.error('Aufruf: node tools/wortschatz-woerterbuch.mjs formen.txt');
  process.exit(1);
}

const woerter = new Map(); // Wort -> 1 (Wort) | 3 (Wort und Nomen)
for (let w of fs.readFileSync(quelle, 'utf8').split('\n')) {
  w = w.trim();
  if (!/^[A-Za-zÄÖÜäöüß]+$/.test(w)) continue;
  if (/[A-ZÄÖÜ]/.test(w.slice(1))) continue;
  const nomen = /^[A-ZÄÖÜ]/.test(w);
  w = w.toUpperCase().replace(/ß/g, 'SS');
  if (w.length < 2 || w.length > 15 || !/[AEIOUYÄÖÜ]/.test(w)) continue;
  woerter.set(w, (woerter.get(w) ?? 1) | (nomen ? 2 : 0));
}
const idx = (c) => ALPHABET.indexOf(c);
const liste = [...woerter.keys()].map((w) => [...w].map(idx));
liste.sort((a, b) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
});

// Daciuk: minimaler Automat aus sortierten Wörtern. Ein Knoten: { kanten: [[buchstabe, flags, kind]] }
const register = new Map();
const neu = () => ({ kanten: [], id: -1, sig: '' });
const wurzel = neu();
let vorher = [];
const pfad = [wurzel]; // pfad[i] = Knoten nach i Buchstaben des vorherigen Worts

function signatur(k) {
  return k.kanten.map(([b, f, kind]) => `${b},${f},${kind.id}`).join(';');
}
function minimieren(bis) {
  for (let i = pfad.length - 1; i > bis; i--) {
    const kind = pfad[i];
    const eltern = pfad[i - 1];
    const sig = signatur(kind);
    let gleich = register.get(sig);
    if (!gleich) {
      kind.id = register.size + 1;
      register.set(sig, kind);
      gleich = kind;
    }
    eltern.kanten[eltern.kanten.length - 1][2] = gleich;
    pfad.pop();
  }
}
for (const w of liste) {
  let gemeinsam = 0;
  while (gemeinsam < w.length && gemeinsam < vorher.length && w[gemeinsam] === vorher[gemeinsam]) gemeinsam++;
  minimieren(gemeinsam);
  for (let i = gemeinsam; i < w.length; i++) {
    const kind = neu();
    pfad[i].kanten.push([w[i], 0, kind]);
    pfad.push(kind);
  }
  const art = woerter.get(w.map((i) => ALPHABET[i]).join(''));
  const k = pfad[w.length - 1].kanten;
  k[k.length - 1][1] = art;
  vorher = w;
}
minimieren(0);

// Ausgeben: Kantenlisten hintereinander, Wurzel zuerst.
const start = new Map();
const reihenfolge = [];
let n = wurzel.kanten.length;
const besuchen = (k) => {
  for (const [, , kind] of k.kanten) {
    if (kind.kanten.length && !start.has(kind)) {
      start.set(kind, n);
      n += kind.kanten.length;
      reihenfolge.push(kind);
      besuchen(kind);
    }
  }
};
besuchen(wurzel);
const daten = new Uint32Array(n);
const schreiben = (k, ab) => {
  k.kanten.forEach(([b, f, kind], i) => {
    const ziel = kind.kanten.length ? start.get(kind) : 0;
    daten[ab + i] = b | (i === k.kanten.length - 1 ? 32 : 0) | (f & 1 ? 64 : 0) | (f & 2 ? 128 : 0) | (ziel << 8);
  });
};
schreiben(wurzel, 0);
for (const k of reihenfolge) schreiben(k, start.get(k));
if (n >= 1 << 24) throw new Error('Zu viele Kanten');
const ziel = path.join(root, 'daten', 'wortschatz.bin');
fs.writeFileSync(ziel, Buffer.from(daten.buffer));
const nomen = [...woerter.values()].filter((v) => v & 2).length;
console.log(`${woerter.size} Wörter (${nomen} Nomenformen), ${n} Kanten, ${(n * 4 / 1024).toFixed(0)} KB -> ${path.relative(root, ziel)}`);
