// Regeln für 8-Ball (vereinfacht, ohne Taschenansage).
// Reine Funktionen: aus Spielstand und Stoßergebnis wird der neue Spielstand.
import { aufbauen, kopie, freierPlatzNahe, gruppeVon, FUSSPUNKT, KOPFPUNKT } from './billard-physik.js?v=mxq300j2';

export const GRUPPEN_NAME = { voll: 'Volle', halb: 'Halbe' };

/**
 * Neuer Spielstand. namen: zwei Spielernamen. anstoss: wer anstößt (0 oder 1).
 */
export function neuesSpiel(namen, anstoss, rand, du = null) {
  const st = {
    kugeln: aufbauen(rand),
    namen: [...namen],
    amZug: anstoss,
    gruppen: [null, null],
    inDerHand: false,
    anstoss: true,
    sieger: null,
    meldung: '',
    foul: false,
    stossNr: 0,
    du, // Index des Spielers, der mit "Du" angesprochen wird (gegen den Bot), sonst null
  };
  st.meldung = `${satz(st, anstoss, 'stößt', 'stößt')} an.`;
  return st;
}

/** Name plus Verb, für "Du" in der zweiten Person: satz(s, 0, 'ist', 'bist'). */
export function satz(s, i, dritte, zweite) {
  return s.du === i ? `Du ${zweite}` : `${s.namen[i]} ${dritte}`;
}

/** Kugeln einer Gruppe, die noch auf dem Tisch liegen. */
export function restKugeln(stand, gruppe) {
  return stand.kugeln.filter((k) => k.drin && gruppeVon(k.n) === gruppe).map((k) => k.n);
}

/** Welche Kugeln darf der Spieler am Zug zuerst treffen? */
export function erlaubteZiele(stand) {
  const g = stand.gruppen[stand.amZug];
  if (stand.anstoss) return stand.kugeln.filter((k) => k.drin && k.n !== 0).map((k) => k.n);
  if (!g) return stand.kugeln.filter((k) => k.drin && k.n !== 0 && k.n !== 8).map((k) => k.n);
  const rest = restKugeln(stand, g);
  return rest.length ? rest : [8];
}

/**
 * Wertet einen Stoß aus.
 * vorher: Spielstand vor dem Stoß. kugeln: Kugeln nach dem Stoß. erg: Simulation.ergebnis.
 * Gibt den neuen Spielstand zurück (vorher bleibt unverändert).
 */
export function auswerten(vorher, kugeln, erg) {
  const s = { ...vorher, kugeln: kopie(kugeln), gruppen: [...vorher.gruppen], stossNr: vorher.stossNr + 1 };
  const ich = vorher.amZug;
  const du = 1 - ich;
  const ziele = erlaubteZiele(vorher);
  const aufAcht = ziele.length === 1 && ziele[0] === 8;

  // Fouls
  let foul = null;
  if (erg.weisseVersenkt) foul = 'Weiße versenkt';
  else if (erg.ersteBeruehrung === null) foul = 'keine Kugel getroffen';
  else if (!ziele.includes(erg.ersteBeruehrung)) {
    foul = erg.ersteBeruehrung === 8 ? 'zuerst die 8 getroffen' : 'zuerst eine fremde Kugel getroffen';
  } else if (!vorher.anstoss && erg.versenkt.length === 0 && !erg.bandeNachKontakt) foul = 'keine Bande nach dem Treffer';

  const achtDrin = erg.versenkt.includes(8);

  // Die 8 beim Anstoß: wird wieder aufgesetzt, das Spiel geht weiter.
  if (achtDrin && vorher.anstoss) {
    const acht = s.kugeln.find((k) => k.n === 8);
    const p = freierPlatzNahe(s.kugeln, FUSSPUNKT.x, FUSSPUNKT.y, 8);
    Object.assign(acht, { x: p.x, y: p.y, drin: true });
  } else if (achtDrin) {
    s.anstoss = false;
    if (foul || !aufAcht) {
      s.sieger = du;
      s.meldung = foul
        ? `${satz(s, ich, 'versenkt', 'versenkst')} die 8 mit Foul (${foul}). ${satz(s, du, 'gewinnt', 'gewinnst')}!`
        : `${satz(s, ich, 'versenkt', 'versenkst')} die 8 zu früh. ${satz(s, du, 'gewinnt', 'gewinnst')}!`;
    } else {
      s.sieger = ich;
      s.meldung = `${satz(s, ich, 'versenkt', 'versenkst')} die 8 und ${s.du === ich ? 'gewinnst' : 'gewinnt'}!`;
    }
    s.foul = !!foul;
    s.inDerHand = false;
    weissZurueck(s);
    return s;
  }

  // Gruppen vergeben: auf offenem Tisch nach dem Anstoß bestimmt die erste versenkte Kugel die Gruppe.
  let neueGruppe = null;
  if (!vorher.gruppen[ich] && !vorher.anstoss && !foul) {
    const erste = erg.versenkt.find((n) => n !== 8);
    if (erste !== undefined) {
      const g = gruppeVon(erste);
      s.gruppen[ich] = g;
      s.gruppen[du] = g === 'voll' ? 'halb' : 'voll';
      neueGruppe = g;
    }
  }

  const meine = s.gruppen[ich];
  const eigeneVersenkt = erg.versenkt.filter((n) => n !== 8 && (vorher.anstoss || !meine || gruppeVon(n) === meine));
  const weiter = !foul && eigeneVersenkt.length > 0;

  s.anstoss = false;
  s.foul = !!foul;
  if (foul) {
    s.amZug = du;
    s.inDerHand = true;
    s.meldung = `Foul: ${foul}. ${satz(s, du, 'hat', 'hast')} die Weiße in der Hand.`;
  } else if (weiter) {
    s.inDerHand = false;
    s.meldung = neueGruppe
      ? `${satz(s, ich, 'spielt', 'spielst')} die ${GRUPPEN_NAME[neueGruppe]} und ${s.du === ich ? 'bist' : 'ist'} weiter am Zug.`
      : `${satz(s, ich, 'versenkt', 'versenkst')} ${eigeneVersenkt.length === 1 ? 'eine Kugel' : eigeneVersenkt.length + ' Kugeln'} und ${s.du === ich ? 'bleibst' : 'bleibt'} am Zug.`;
  } else {
    s.amZug = du;
    s.inDerHand = false;
    s.meldung = `${satz(s, du, 'ist', 'bist')} am Zug.`;
  }
  weissZurueck(s);
  return s;
}

/** Ist die Weiße gefallen, kommt sie wieder auf den Tisch (der Gegner darf sie dann verschieben). */
function weissZurueck(s) {
  const w = s.kugeln.find((k) => k.n === 0);
  if (!w.drin) {
    const p = freierPlatzNahe(s.kugeln, KOPFPUNKT.x, KOPFPUNKT.y, 0);
    Object.assign(w, { x: p.x, y: p.y, drin: true });
  }
}

/** Kurze Beschreibung, was der Spieler am Zug spielen muss. */
export function zielText(stand) {
  if (stand.anstoss) return 'Anstoß';
  const g = stand.gruppen[stand.amZug];
  if (!g) return 'Tisch offen';
  const rest = restKugeln(stand, g);
  return rest.length ? GRUPPEN_NAME[g] : 'Die 8';
}
