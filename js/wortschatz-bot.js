// Computer-Gegner für Wortschatz: findet alle legbaren Wörter mit dem Wortgraphen
// (Anker-Verfahren: an jedes freie Feld neben einem liegenden Stein wird links ein Anfang
// und rechts eine Fortsetzung gebaut, die zu den Querwörtern passt) und wählt je nach Stärke.
import { ALPHABET } from './wortschatz-woerter.js?v=mxrdh7oh';
import { GROESSE, MITTE, BANK, JOKER, legungPruefen, brettLeer, wert, tauschenMoeglich, zufallInt } from './wortschatz-regeln.js?v=mxrdh7oh';

const N = GROESSE;
const ALLE = (1 << ALPHABET.length) - 1;
/** Kindliste einer Kante; -1 = keine Kinder (0 ist die Wurzel). */
const kind = (e) => (e >>> 8) || -1;

/**
 * Alle möglichen Legungen. brett: Spielbrett, bank: Liste der Steine, wb: Woerterbuch.
 * Ergebnis: [{ legung, punkte, woerter }]
 */
export function zuegeFinden(brett, bank, wb, grenze = 40000) {
  const zaehler = new Array(ALPHABET.length).fill(0);
  let joker = 0;
  for (const s of bank) {
    if (s === JOKER) joker++;
    else zaehler[ALPHABET.indexOf(s)]++;
  }
  const leer = brettLeer(brett);
  const gefunden = new Map();

  for (const quer of [false, true]) {
    // Feld (Zeile r, Spalte c) in Leserichtung; bei quer sind Zeilen und Spalten vertauscht.
    const idx = quer ? (r, c) => c * N + r : (r, c) => r * N + c;
    const st = (r, c) => (r < 0 || c < 0 || r >= N || c >= N ? null : brett[idx(r, c)]);

    for (let r = 0; r < N; r++) {
      // Querprüfung: welche Buchstaben dürfen auf ein freies Feld, damit das Wort senkrecht dazu gilt?
      const pruef = new Array(N).fill(ALLE);
      const anker = new Array(N).fill(false);
      for (let c = 0; c < N; c++) {
        if (st(r, c)) continue;
        const oben = st(r - 1, c);
        const unten = st(r + 1, c);
        if (leer) anker[c] = idx(r, c) === MITTE;
        else anker[c] = !!(oben || unten || st(r, c - 1) || st(r, c + 1));
        if (!oben && !unten) continue;
        let vor = '';
        for (let k = r - 1; st(k, c); k--) vor = st(k, c).b + vor;
        let nach = '';
        for (let k = r + 1; st(k, c); k++) nach += st(k, c).b;
        let maske = 0;
        for (let b = 0; b < ALPHABET.length; b++) if (wb.istWort(vor + ALPHABET[b] + nach)) maske |= 1 << b;
        pruef[c] = maske;
      }

      const zeile = [];
      const merken = (endeSpalte, buchstaben) => {
        // buchstaben: [{ c, b, j }] nur neu gelegte
        const legung = buchstaben.map(({ c, b, j }) => ({ i: idx(r, c), b: ALPHABET[b], j }));
        const key = legung
          .map((s) => `${s.i}${s.b}${s.j ? '*' : ''}`)
          .sort()
          .join('|');
        if (!gefunden.has(key)) gefunden.set(key, legung);
        void endeSpalte;
      };

      const rechts = (liste, ende, c, neu, ankerDrin) => {
        if (gefunden.size >= grenze) return;
        const s = st(r, c);
        if (c >= N || !s) {
          if (ende && ankerDrin && neu.length) merken(c, neu);
          if (c >= N || liste < 0) return;
          const maske = pruef[c];
          for (let i = liste; ; i++) {
            const e = wb.d[i];
            const b = e & 31;
            if (maske & (1 << b)) {
              if (zaehler[b] > 0) {
                zaehler[b]--;
                neu.push({ c, b, j: false });
                rechts(kind(e), (e & 64) !== 0, c + 1, neu, true);
                neu.pop();
                zaehler[b]++;
              }
              if (joker > 0) {
                joker--;
                neu.push({ c, b, j: true });
                rechts(kind(e), (e & 64) !== 0, c + 1, neu, true);
                neu.pop();
                joker++;
              }
            }
            if (e & 32) break;
          }
        } else {
          if (liste < 0) return;
          const e = wb.kante(liste, ALPHABET.indexOf(s.b));
          if (e < 0) return;
          rechts(kind(e), (e & 64) !== 0, c + 1, neu, ankerDrin);
        }
      };

      // Linker Teil aus der Bank, auf Feldern links vom Anker (ohne Querwörter, da keine Anker).
      const links = (liste, links_, anker_, grenzeL, start) => {
        // links_: bisher gelegte Buchstaben (Indizes) des linken Teils, Startspalte = anker_ - links_.length
        const neu = links_.map((x, k) => ({ c: anker_ - links_.length + k, b: x.b, j: x.j }));
        rechts(liste, false, anker_, neu, false);
        if (grenzeL <= 0 || liste < 0) return;
        for (let i = liste; ; i++) {
          const e = wb.d[i];
          const b = e & 31;
          if (zaehler[b] > 0) {
            zaehler[b]--;
            links(kind(e), [...links_, { b, j: false }], anker_, grenzeL - 1, start);
            zaehler[b]++;
          }
          if (joker > 0) {
            joker--;
            links(kind(e), [...links_, { b, j: true }], anker_, grenzeL - 1, start);
            joker++;
          }
          if (e & 32) break;
        }
      };

      for (let c = 0; c < N; c++) {
        if (!anker[c]) continue;
        if (st(r, c - 1)) {
          // Links liegt schon ein Wortanfang: ihn im Graphen ablaufen.
          let a = c - 1;
          while (st(r, a - 1)) a--;
          let liste = 0;
          let ok = true;
          for (let k = a; k < c; k++) {
            if (liste < 0) {
              ok = false;
              break;
            }
            const e = wb.kante(liste, ALPHABET.indexOf(st(r, k).b));
            if (e < 0) {
              ok = false;
              break;
            }
            liste = kind(e);
          }
          if (ok && liste >= 0) rechts(liste, false, c, [], false);
        } else {
          let frei = 0;
          for (let k = c - 1; k >= 0 && !st(r, k) && !anker[k]; k--) frei++;
          links(0, [], c, Math.min(frei, BANK - 1), c);
        }
      }
      void zeile;
    }
  }

  const zuege = [];
  for (const legung of gefunden.values()) {
    const p = legungPruefen(brett, legung, wb);
    if (p.ok) zuege.push({ legung, punkte: p.punkte, woerter: p.woerter });
  }
  return zuege;
}

const VOKALE = new Set(['A', 'E', 'I', 'O', 'U', 'Ä', 'Ö', 'Ü']);

/** Wie gut sind die Steine, die nach dem Zug übrig bleiben? (für die starke Stufe) */
function restWert(rest) {
  let v = 0;
  const vok = rest.filter((b) => VOKALE.has(b)).length;
  const kon = rest.filter((b) => b !== JOKER && !VOKALE.has(b)).length;
  v -= Math.abs(vok - kon) * 1.5;
  const zahl = {};
  for (const b of rest) zahl[b] = (zahl[b] ?? 0) + 1;
  for (const [b, n] of Object.entries(zahl)) if (n > 1 && b !== JOKER) v -= (n - 1) * 2.5;
  for (const b of rest) {
    if (b === JOKER) v += 9;
    else if ('ENSRI'.includes(b)) v += 1.2;
    else if ('QXYÖJV'.includes(b)) v -= 3;
  }
  return v;
}

function bankNach(bank, legung) {
  const rest = [...bank];
  for (const s of legung) rest.splice(rest.indexOf(s.j ? JOKER : s.b), 1);
  return rest;
}

/**
 * Zug des Computers. Ergebnis: { art: 'legen', legung } | { art: 'tauschen', steine } | { art: 'passen' }
 */
export function botZug(spiel, sitz, wb, staerke = 'mittel') {
  const bank = spiel.spieler[sitz].bank;
  let zuege = zuegeFinden(spiel.brett, bank, wb);
  if (staerke === 'leicht') zuege = zuege.filter((z) => z.woerter[0].wort.length <= 6 && z.legung.length <= 4);

  if (!zuege.length) {
    if (tauschenMoeglich(spiel)) {
      const sortiert = [...bank].filter((b) => b !== JOKER).sort((a, b) => wert(b) - wert(a));
      const steine = sortiert.slice(0, Math.max(1, Math.min(sortiert.length, staerke === 'leicht' ? 3 : 4)));
      if (steine.length) return { art: 'tauschen', steine };
    }
    return { art: 'passen' };
  }

  if (staerke === 'leicht') {
    zuege.sort((a, b) => a.punkte - b.punkte);
    const von = Math.floor(zuege.length * 0.2);
    const bis = Math.max(von + 1, Math.floor(zuege.length * 0.6));
    return { art: 'legen', legung: zuege[von + zufallInt(bis - von)].legung };
  }
  if (staerke === 'mittel') {
    zuege.sort((a, b) => b.punkte - a.punkte);
    const k = zufallInt(100) < 55 ? 0 : zufallInt(Math.min(6, zuege.length));
    return { art: 'legen', legung: zuege[k].legung };
  }
  // schwer: Punkte plus Wert der übrigen Steine; Joker nur für viel Gewinn hergeben.
  const spaet = spiel.beutel.length === 0;
  let best = null;
  let bestWert = -Infinity;
  for (const z of zuege) {
    let v = z.punkte;
    if (!spaet) v += restWert(bankNach(bank, z.legung));
    if (v > bestWert) {
      bestWert = v;
      best = z;
    }
  }
  if (!spaet && bestWert < 6 && tauschenMoeglich(spiel)) {
    const sortiert = [...bank].sort((a, b) => restWert([b]) - restWert([a]));
    return { art: 'tauschen', steine: sortiert.filter((b) => b !== JOKER).slice(-4) };
  }
  return { art: 'legen', legung: best.legung };
}
