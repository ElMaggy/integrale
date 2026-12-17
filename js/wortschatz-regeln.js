// Wortschatz: Brett, Steine, Zugprüfung und Wertung.
// Reine Logik ohne Seite: wird von der Spielseite, vom Computer-Gegner und vom Online-Server benutzt.
// Spielstand als einfaches JSON-Objekt, damit er gespeichert und übers Netz geschickt werden kann.

export const GROESSE = 13;
export const MITTE = (GROESSE * GROESSE - 1) / 2;
export const BANK = 7;
/** Bonus, wenn alle Steine der Bank auf einmal gelegt werden. */
export const JACKPOT = 40;
export const JOKER = '*';

/**
 * Bonusfelder. Ein Achtel des Bretts wird festgelegt und auf alle acht Richtungen gespiegelt.
 * B2/B3: Buchstabe zählt doppelt/dreifach (Silber/Gold), W2/W3: ganzes Wort doppelt/dreifach (Rubin/Smaragd).
 */
const ACHTEL = [
  [0, 0, 'B3'],
  [0, 3, 'W3'],
  [0, 6, 'B2'],
  [1, 1, 'W2'],
  [1, 5, 'B3'],
  [2, 2, 'W2'],
  [2, 4, 'B2'],
  [3, 3, 'B3'],
  [3, 6, 'W2'],
  [4, 4, 'W2'],
  [5, 5, 'B2'],
];

export const BONUS = (() => {
  const b = new Array(GROESSE * GROESSE).fill('');
  const n = GROESSE - 1;
  for (const [r, c, art] of ACHTEL) {
    for (const [y, x] of [
      [r, c], [c, r], [r, n - c], [c, n - r],
      [n - r, c], [n - c, r], [n - r, n - c], [n - c, n - r],
    ]) b[y * GROESSE + x] = art;
  }
  b[MITTE] = 'S';
  return b;
})();

/** Anzahl und Punktwert je Buchstabe (eigene Verteilung für 13 × 13). */
export const STEINE = {
  E: [12, 1], N: [8, 1], S: [6, 1], I: [5, 1], R: [5, 1], A: [5, 1], T: [5, 1],
  D: [4, 2], U: [4, 2], H: [3, 2], L: [3, 2], G: [3, 3],
  C: [2, 3], M: [2, 3], O: [2, 3], B: [2, 4], F: [2, 4], K: [2, 5],
  W: [1, 4], Z: [1, 5], P: [1, 5], V: [1, 6], Ü: [1, 6], Ä: [1, 6], Ö: [1, 7],
  J: [1, 7], Y: [1, 9], X: [1, 9], Q: [1, 10],
  [JOKER]: [2, 0],
};

export const wert = (b) => STEINE[b]?.[1] ?? 0;

export function zufallInt(max) {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}

export function mischen(liste) {
  for (let i = liste.length - 1; i > 0; i--) {
    const j = zufallInt(i + 1);
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  return liste;
}

export function neuerBeutel() {
  const beutel = [];
  for (const [b, [n]] of Object.entries(STEINE)) for (let i = 0; i < n; i++) beutel.push(b);
  return mischen(beutel);
}

export const feldName = (i) => `${String.fromCharCode(65 + (i % GROESSE))}${Math.floor(i / GROESSE) + 1}`;

/** Neues Spiel. namen: Liste der Spielernamen (2–4). */
export function neuesSpiel(namen, anfang = 0) {
  const beutel = neuerBeutel();
  const spieler = namen.map((name) => ({ name, punkte: 0, bank: beutel.splice(0, BANK) }));
  return {
    brett: new Array(GROESSE * GROESSE).fill(null),
    beutel,
    spieler,
    amZug: anfang % namen.length,
    nullZuege: 0,
    zugNr: 0,
    letzter: null,
    ende: false,
    sieger: [],
    aufgegeben: namen.map(() => false),
  };
}

export const brettLeer = (brett) => brett.every((f) => !f);

/**
 * Prüft eine Legung. legung: [{ i, b, j }] (Feld, Buchstabe, Joker ja/nein).
 * woerterbuch: Objekt mit gueltig(wort) oder null (dann wird kein Wort geprüft).
 * Ergebnis: { ok, fehler?, woerter: [{ wort, felder, punkte, gueltig }], punkte, jackpot, unbekannt: [] }
 */
export function legungPruefen(brett, legung, woerterbuch) {
  const nein = (fehler) => ({ ok: false, fehler, woerter: [], punkte: 0, jackpot: false, unbekannt: [] });
  if (!Array.isArray(legung) || legung.length === 0) return nein('Leg mindestens einen Stein.');
  if (legung.length > BANK) return nein('Zu viele Steine.');
  const neu = new Map();
  for (const s of legung) {
    if (!s || !Number.isInteger(s.i) || s.i < 0 || s.i >= brett.length) return nein('Ungültiges Feld.');
    if (typeof s.b !== 'string' || !(s.b in STEINE) || s.b === JOKER) return nein('Ungültiger Buchstabe.');
    if (brett[s.i] || neu.has(s.i)) return nein('Das Feld ist schon belegt.');
    neu.set(s.i, { b: s.b, j: !!s.j });
  }
  const zeilen = new Set(legung.map((s) => Math.floor(s.i / GROESSE)));
  const spalten = new Set(legung.map((s) => s.i % GROESSE));
  let richtung; // 1 = waagrecht, GROESSE = senkrecht
  if (zeilen.size === 1 && spalten.size === 1) richtung = 0;
  else if (zeilen.size === 1) richtung = 1;
  else if (spalten.size === 1) richtung = GROESSE;
  else return nein('Alle Steine müssen in einer Reihe oder Spalte liegen.');

  const leer = brettLeer(brett);
  if (leer && !neu.has(MITTE)) return nein('Das erste Wort muss über den Chip in der Mitte gehen.');

  const stein = (i) => neu.get(i) ?? brett[i];
  const x = (i) => i % GROESSE;
  const schritt = (i, d) => {
    const n = i + d;
    if (d === 1 && x(n) === 0) return -1;
    if (d === -1 && x(i) === 0) return -1;
    return n >= 0 && n < brett.length ? n : -1;
  };
  /** Ganzes Wort durch Feld i in Richtung d (1 oder GROESSE). */
  const wortDurch = (i, d) => {
    let a = i;
    for (let p = schritt(a, -d); p >= 0 && stein(p); p = schritt(a, -d)) a = p;
    const felder = [];
    for (let p = a; p >= 0 && stein(p); p = schritt(p, d)) felder.push(p);
    return felder;
  };

  // Hauptrichtung bestimmen (bei einem einzelnen Stein: die Richtung, in der ein Wort entsteht).
  const erster = legung[0].i;
  if (richtung === 0) richtung = wortDurch(erster, 1).length > 1 ? 1 : GROESSE;
  const haupt = wortDurch(erster, richtung);
  for (const i of neu.keys()) if (!haupt.includes(i)) return nein('Die Steine müssen lückenlos liegen.');

  const woerter = [];
  if (haupt.length > 1) woerter.push(haupt);
  const quer = richtung === 1 ? GROESSE : 1;
  for (const i of neu.keys()) {
    const w = wortDurch(i, quer);
    if (w.length > 1) woerter.push(w);
  }
  if (woerter.length === 0) return nein(leer ? 'Das erste Wort braucht mindestens zwei Buchstaben.' : 'Leg an ein Wort an.');
  if (!leer && !woerter.some((w) => w.some((i) => brett[i]))) return nein('Die Steine müssen an ein liegendes Wort anschließen.');

  let punkte = 0;
  const unbekannt = [];
  const liste = woerter.map((felder) => {
    let summe = 0;
    let faktor = 1;
    for (const i of felder) {
      const s = stein(i);
      let w = s.j ? 0 : wert(s.b);
      if (neu.has(i)) {
        const bo = BONUS[i];
        if (bo === 'B2') w *= 2;
        else if (bo === 'B3') w *= 3;
        else if (bo === 'W2') faktor *= 2;
        else if (bo === 'W3') faktor *= 3;
      }
      summe += w;
    }
    const wort = felder.map((i) => stein(i).b).join('');
    const gueltig = woerterbuch ? woerterbuch.gueltig(wort) : true;
    if (!gueltig) unbekannt.push(wort);
    punkte += summe * faktor;
    return { wort, felder, punkte: summe * faktor, gueltig };
  });
  const jackpot = legung.length === BANK;
  if (jackpot) punkte += JACKPOT;
  if (unbekannt.length) {
    return { ok: false, fehler: `Nicht im Wörterbuch: ${unbekannt.join(', ')}`, woerter: liste, punkte, jackpot, unbekannt };
  }
  return { ok: true, woerter: liste, punkte, jackpot, unbekannt };
}

/** Hat die Bank diese Steine? (Joker als '*') */
export function bankHat(bank, steine) {
  const rest = [...bank];
  for (const s of steine) {
    const k = rest.indexOf(s);
    if (k < 0) return false;
    rest.splice(k, 1);
  }
  return true;
}

function entfernen(bank, steine) {
  for (const s of steine) bank.splice(bank.indexOf(s), 1);
}

function nachziehen(spiel, sitz) {
  const bank = spiel.spieler[sitz].bank;
  while (bank.length < BANK && spiel.beutel.length) bank.push(spiel.beutel.pop());
}

const aktive = (spiel) => spiel.spieler.map((_, k) => k).filter((k) => !spiel.aufgegeben[k]);

function weiter(spiel) {
  const n = spiel.spieler.length;
  for (let k = 1; k <= n; k++) {
    const s = (spiel.amZug + k) % n;
    if (!spiel.aufgegeben[s]) {
      spiel.amZug = s;
      return;
    }
  }
}

/** Ende: wer zuletzt alle Steine los ist, bekommt die Reste der anderen; alle anderen verlieren ihre Reste. */
function beenden(spiel, ausgespielt) {
  spiel.ende = true;
  let rest = 0;
  spiel.spieler.forEach((sp, k) => {
    if (k === ausgespielt || spiel.aufgegeben[k]) return;
    const minus = sp.bank.reduce((s, b) => s + wert(b), 0);
    sp.rest = -minus;
    sp.punkte -= minus;
    rest += minus;
  });
  if (ausgespielt !== null && ausgespielt !== undefined) {
    spiel.spieler[ausgespielt].rest = rest;
    spiel.spieler[ausgespielt].punkte += rest;
  }
  const im = aktive(spiel);
  const best = Math.max(...im.map((k) => spiel.spieler[k].punkte));
  spiel.sieger = im.filter((k) => spiel.spieler[k].punkte === best);
}

/** Alle müssen zweimal hintereinander ohne Punkte bleiben, dann ist Schluss. */
const nullGrenze = (spiel) => 2 * aktive(spiel).length;

/** Legen. Gibt die Prüfung zurück; bei ok ist der Spielstand weitergezogen. */
export function legen(spiel, sitz, legung, woerterbuch) {
  if (spiel.ende || spiel.amZug !== sitz) return { ok: false, fehler: 'Du bist nicht am Zug.' };
  const p = legungPruefen(spiel.brett, legung, woerterbuch);
  if (!p.ok) return p;
  const steine = legung.map((s) => (s.j ? JOKER : s.b));
  const sp = spiel.spieler[sitz];
  if (!bankHat(sp.bank, steine)) return { ok: false, fehler: 'Diese Steine hast du nicht.' };
  entfernen(sp.bank, steine);
  for (const s of legung) spiel.brett[s.i] = { b: s.b, j: !!s.j, von: sitz, nr: spiel.zugNr + 1 };
  sp.punkte += p.punkte;
  nachziehen(spiel, sitz);
  spiel.zugNr++;
  spiel.nullZuege = p.punkte > 0 ? 0 : spiel.nullZuege + 1;
  spiel.letzter = { sitz, art: 'legen', woerter: p.woerter.map((w) => ({ wort: w.wort, punkte: w.punkte })), punkte: p.punkte, jackpot: p.jackpot, felder: legung.map((s) => s.i), nr: spiel.zugNr };
  if (sp.bank.length === 0 && spiel.beutel.length === 0) beenden(spiel, sitz);
  else if (spiel.nullZuege >= nullGrenze(spiel)) beenden(spiel, null);
  else weiter(spiel);
  return p;
}

export const tauschenMoeglich = (spiel) => spiel.beutel.length >= BANK;

export function tauschen(spiel, sitz, steine) {
  if (spiel.ende || spiel.amZug !== sitz) return { ok: false, fehler: 'Du bist nicht am Zug.' };
  if (!tauschenMoeglich(spiel)) return { ok: false, fehler: `Tauschen geht nur mit mindestens ${BANK} Steinen im Beutel.` };
  const sp = spiel.spieler[sitz];
  if (!Array.isArray(steine) || !steine.length || !bankHat(sp.bank, steine)) return { ok: false, fehler: 'Wähl Steine zum Tauschen.' };
  entfernen(sp.bank, steine);
  nachziehen(spiel, sitz);
  spiel.beutel.push(...steine);
  mischen(spiel.beutel);
  spiel.zugNr++;
  spiel.nullZuege++;
  spiel.letzter = { sitz, art: 'tauschen', anzahl: steine.length, punkte: 0, nr: spiel.zugNr };
  if (spiel.nullZuege >= nullGrenze(spiel)) beenden(spiel, null);
  else weiter(spiel);
  return { ok: true };
}

export function passen(spiel, sitz) {
  if (spiel.ende || spiel.amZug !== sitz) return { ok: false, fehler: 'Du bist nicht am Zug.' };
  spiel.zugNr++;
  spiel.nullZuege++;
  spiel.letzter = { sitz, art: 'passen', punkte: 0, nr: spiel.zugNr };
  if (spiel.nullZuege >= nullGrenze(spiel)) beenden(spiel, null);
  else weiter(spiel);
  return { ok: true };
}

/** Spieler steigt aus (online oder Aufgeben). Bleibt nur einer übrig, gewinnt er. */
export function aufgeben(spiel, sitz) {
  if (spiel.ende || spiel.aufgegeben[sitz]) return { ok: false };
  spiel.aufgegeben[sitz] = true;
  spiel.beutel.push(...spiel.spieler[sitz].bank);
  spiel.spieler[sitz].bank = [];
  mischen(spiel.beutel);
  spiel.zugNr++;
  spiel.letzter = { sitz, art: 'aufgeben', punkte: 0, nr: spiel.zugNr };
  const im = aktive(spiel);
  if (im.length <= 1) {
    spiel.ende = true;
    spiel.sieger = im;
  } else if (spiel.amZug === sitz) weiter(spiel);
  return { ok: true };
}

/** Was ein Spieler sehen darf: eigene Bank, von den anderen nur die Anzahl. */
export function sicht(spiel, sitz) {
  return {
    brett: spiel.brett,
    beutel: spiel.beutel.length,
    spieler: spiel.spieler.map((sp, k) => ({
      name: sp.name,
      punkte: sp.punkte,
      rest: sp.rest,
      steine: sp.bank.length,
      bank: k === sitz || spiel.ende ? sp.bank : null,
    })),
    amZug: spiel.amZug,
    zugNr: spiel.zugNr,
    letzter: spiel.letzter,
    ende: spiel.ende,
    sieger: spiel.sieger,
    aufgegeben: spiel.aufgegeben,
    nullZuege: spiel.nullZuege,
  };
}
