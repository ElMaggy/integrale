// Schiffe versenken: Spielregeln ohne Anzeige.
// Wird im Browser (Bot, zu zweit) und auf dem Cloudflare-Server (Online-Räume) benutzt,
// deshalb ohne Abhängigkeiten.

export const GROESSE = 10;
export const SPALTEN = 'ABCDEFGHIJ';

/** Die Flotte jedes Spielers. */
export const FLOTTE = [
  { name: 'Flugzeugträger', laenge: 5 },
  { name: 'Schlachtschiff', laenge: 4 },
  { name: 'Kreuzer', laenge: 3 },
  { name: 'U-Boot', laenge: 3 },
  { name: 'Zerstörer', laenge: 2 },
];

export const STANDARD_REGELN = { abstand: true, nochmal: true };

/** Felder eines Schiffs { x, y, laenge, quer } (quer = waagerecht). */
export function felder(s) {
  const f = [];
  for (let i = 0; i < s.laenge; i++) f.push(s.quer ? [s.x + i, s.y] : [s.x, s.y + i]);
  return f;
}

export function imFeld(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < GROESSE && y < GROESSE;
}

/** Nachbarfelder (auch diagonal) eines Schiffs, ohne die Schiffsfelder selbst. */
export function rand(s) {
  const eigen = new Set(felder(s).map(([x, y]) => y * GROESSE + x));
  const r = new Set();
  for (const [x, y] of felder(s)) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (imFeld(nx, ny) && !eigen.has(ny * GROESSE + nx)) r.add(ny * GROESSE + nx);
      }
    }
  }
  return [...r];
}

/**
 * Darf das Schiff s hier liegen, wenn schon die Schiffe andere liegen?
 * Mit abstand dürfen sich Schiffe auch an den Ecken nicht berühren.
 */
export function passt(s, andere, abstand) {
  for (const [x, y] of felder(s)) if (!imFeld(x, y)) return false;
  const belegt = new Set();
  for (const a of andere) {
    for (const [x, y] of felder(a)) belegt.add(y * GROESSE + x);
    if (abstand) for (const i of rand(a)) belegt.add(i);
  }
  return felder(s).every(([x, y]) => !belegt.has(y * GROESSE + x));
}

/** Prüft eine ganze Flotte (Daten aus dem Netz: alles misstrauisch prüfen). */
export function flotteGueltig(schiffe, abstand) {
  if (!Array.isArray(schiffe) || schiffe.length !== FLOTTE.length) return false;
  const gesetzt = [];
  for (let i = 0; i < FLOTTE.length; i++) {
    const s = schiffe[i];
    if (!s || typeof s !== 'object') return false;
    if (s.laenge !== FLOTTE[i].laenge || typeof s.quer !== 'boolean' || !imFeld(s.x, s.y)) return false;
    const sauber = { x: s.x, y: s.y, laenge: s.laenge, quer: s.quer };
    if (!passt(sauber, gesetzt, abstand)) return false;
    gesetzt.push(sauber);
  }
  return true;
}

/** Nur die erlaubten Felder übernehmen. */
export function flotteSauber(schiffe) {
  return schiffe.map((s) => ({ x: s.x, y: s.y, laenge: s.laenge, quer: s.quer }));
}

/** Legt die Flotte zufällig aus. zufall(n) liefert eine ganze Zahl in [0, n). */
export function zufallsFlotte(zufall, abstand) {
  for (;;) {
    const gesetzt = [];
    let ok = true;
    for (const t of FLOTTE) {
      let gefunden = false;
      for (let versuch = 0; versuch < 200; versuch++) {
        const quer = zufall(2) === 0;
        const s = {
          x: zufall(quer ? GROESSE - t.laenge + 1 : GROESSE),
          y: zufall(quer ? GROESSE : GROESSE - t.laenge + 1),
          laenge: t.laenge,
          quer,
        };
        if (passt(s, gesetzt, abstand)) {
          gesetzt.push(s);
          gefunden = true;
          break;
        }
      }
      if (!gefunden) {
        ok = false;
        break;
      }
    }
    if (ok) return gesetzt;
  }
}

// ---------- Bretter ----------
// Ein Brett ist die eigene Flotte plus die Schüsse, die der Gegner darauf abgegeben hat.
// schuesse[y * 10 + x]: 0 = noch nicht beschossen, 1 = Wasser, 2 = Treffer.

export function neuesBrett(schiffe) {
  return { schiffe: flotteSauber(schiffe), schuesse: new Array(GROESSE * GROESSE).fill(0) };
}

export function schiffIndexAn(brett, x, y) {
  return brett.schiffe.findIndex((s) => felder(s).some(([fx, fy]) => fx === x && fy === y));
}

export function istVersenkt(brett, i) {
  return felder(brett.schiffe[i]).every(([x, y]) => brett.schuesse[y * GROESSE + x] === 2);
}

export function alleVersenkt(brett) {
  return brett.schiffe.every((_, i) => istVersenkt(brett, i));
}

/**
 * Ein Schuss auf das Brett. Ergebnis:
 * { ergebnis: 'wasser' | 'treffer' | 'versenkt' | 'ungueltig', schiff?: Index, ende: boolean }
 */
export function schiessen(brett, x, y) {
  if (!imFeld(x, y) || brett.schuesse[y * GROESSE + x] !== 0) return { ergebnis: 'ungueltig', ende: false };
  const i = schiffIndexAn(brett, x, y);
  if (i < 0) {
    brett.schuesse[y * GROESSE + x] = 1;
    return { ergebnis: 'wasser', ende: false };
  }
  brett.schuesse[y * GROESSE + x] = 2;
  if (istVersenkt(brett, i)) return { ergebnis: 'versenkt', schiff: i, ende: alleVersenkt(brett) };
  return { ergebnis: 'treffer', schiff: i, ende: false };
}

/** Wer ist nach diesem Schuss dran? */
export function naechsterAmZug(amZug, ergebnis, regeln) {
  if (regeln.nochmal && (ergebnis === 'treffer' || ergebnis === 'versenkt')) return amZug;
  return 1 - amZug;
}

/**
 * Was der Schütze vom gegnerischen Brett sehen darf: seine Schüsse und die schon versenkten Schiffe.
 * Mit offen = true (Partie zu Ende) auch alle übrigen Schiffe.
 */
export function sicht(brett, offen = false) {
  return {
    schuesse: brett.schuesse.slice(),
    versenkt: brett.schiffe.map((s, i) => (offen || istVersenkt(brett, i) ? { ...s, versenkt: istVersenkt(brett, i) } : null)),
  };
}

/** Wie viele Schiffe sind noch nicht versenkt? */
export function uebrig(sichtOderBrett) {
  if (sichtOderBrett.versenkt) return sichtOderBrett.versenkt.filter((s) => !s || !s.versenkt).length;
  return sichtOderBrett.schiffe.filter((_, i) => !istVersenkt(sichtOderBrett, i)).length;
}

/** Felder, auf denen nach den Regeln kein Schiff mehr liegen kann (um versenkte Schiffe herum). */
export function sicherFrei(s, regeln) {
  const frei = new Set();
  if (!regeln.abstand) return frei;
  for (const v of s.versenkt) if (v && v.versenkt) for (const i of rand(v)) if (s.schuesse[i] === 0) frei.add(i);
  return frei;
}

export function feldName(x, y) {
  return `${SPALTEN[x]}${y + 1}`;
}
