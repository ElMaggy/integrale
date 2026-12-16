// Computergegner für 8-Ball. Sucht Stöße über Geisterkugel-Geometrie und prüft die besten
// Kandidaten mit der echten Physik-Simulation. Je nach Stärke zielt er ungenauer.
import { Simulation, TASCHEN, R, W, H, KOPFPUNKT, FUSSPUNKT, platzFrei } from './billard-physik.js?v=mxpymq7u';
import { auswerten, erlaubteZiele, restKugeln } from './billard-regeln.js?v=mxpymq7u';

export const STAERKEN = {
  leicht: { streuung: 0.02, kandidaten: 5, auswahl: 3 },
  mittel: { streuung: 0.008, kandidaten: 10, auswahl: 1 },
  schwer: { streuung: 0.0025, kandidaten: 16, auswahl: 1 },
};

/** Abstand von Punkt p zur Strecke a-b. */
function abstandStrecke(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

function wegFrei(kugeln, ax, ay, bx, by, ohne) {
  for (const k of kugeln) {
    if (!k.drin || ohne.includes(k.n)) continue;
    if (abstandStrecke(k.x, k.y, ax, ay, bx, by) < 2 * R - 0.1) return false;
  }
  return true;
}

/** Zielpunkt in der Tasche: etwas in die Öffnung hinein, damit die Kugel nicht an die Backe läuft. */
function taschenZiel(t) {
  return { x: Math.max(1.5, Math.min(W - 1.5, t.x)), y: Math.max(1.5, Math.min(H - 1.5, t.y)) };
}

/** Geometrische Kandidaten für eine Position der Weißen, beste zuerst. */
function kandidaten(stand, wx, wy) {
  const ziele = erlaubteZiele(stand);
  const liste = [];
  for (const n of ziele) {
    const k = stand.kugeln.find((b) => b.n === n);
    if (!k || !k.drin) continue;
    for (const t of TASCHEN) {
      const p = taschenZiel(t);
      const tx = p.x - k.x;
      const ty = p.y - k.y;
      const tl = Math.hypot(tx, ty);
      const gx = k.x - (tx / tl) * 2 * R;
      const gy = k.y - (ty / tl) * 2 * R;
      const sx = gx - wx;
      const sy = gy - wy;
      const sl = Math.hypot(sx, sy);
      if (sl < 0.5) continue;
      const cos = (sx * tx + sy * ty) / (sl * tl);
      if (cos < 0.25) continue; // zu dünn
      if (!wegFrei(stand.kugeln, wx, wy, gx, gy, [0, n])) continue;
      if (!wegFrei(stand.kugeln, k.x, k.y, p.x, p.y, [0, n])) continue;
      const seite = t.y === -3.2 || t.y === H + 3.2;
      // Mitteltaschen nehmen schräge Kugeln schlecht an
      const taschenWinkel = seite ? Math.abs(ty / tl) : 1;
      if (taschenWinkel < 0.55) continue;
      const schwierigkeit = (sl + tl * 1.4) / (cos * cos) / taschenWinkel;
      const kraft = Math.min(0.85, 0.12 + (sl + tl * 1.6) / 700 / Math.max(cos, 0.4));
      liste.push({ winkel: Math.atan2(sy, sx), kraft, schwierigkeit, n });
    }
  }
  return liste.sort((a, b) => a.schwierigkeit - b.schwierigkeit);
}

/** Bewertet einen Stoß mit der Simulation. Höher ist besser. */
function bewerte(stand, kugeln, stoss) {
  const sim = new Simulation(kugeln, stoss).bisZumEnde();
  const neu = auswerten({ ...stand, kugeln }, sim.kugeln(), sim.ergebnis);
  const ich = stand.amZug;
  if (neu.sieger === ich) return 10000;
  if (neu.sieger === 1 - ich) return -10000;
  let punkte = 0;
  if (neu.foul) punkte -= 600;
  if (neu.amZug === ich) {
    punkte += 500;
    // Bleibt danach ein guter Stoß übrig?
    const w = neu.kugeln.find((k) => k.n === 0);
    const naechste = kandidaten(neu, w.x, w.y);
    if (naechste.length) punkte += 200 - Math.min(200, naechste[0].schwierigkeit / 3);
  } else if (!neu.foul) {
    // Gegner am Zug: lieber wenig für ihn liegen lassen
    const w = neu.kugeln.find((k) => k.n === 0);
    const fuerGegner = kandidaten(neu, w.x, w.y);
    punkte -= fuerGegner.length ? 120 - Math.min(100, fuerGegner[0].schwierigkeit / 4) : 0;
  }
  const g = stand.gruppen[ich];
  if (g) punkte -= restKugeln(neu, g).length * 15;
  return punkte;
}

function gauss(zufall) {
  const u = Math.max(1e-9, zufall());
  const v = zufall();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Entscheidet den nächsten Stoß des Bots.
 * Gibt { weisse: {x, y} | null, stoss: { winkel, kraft, effet } } zurück.
 * zufall() liefert eine Zahl in [0, 1).
 */
export function botZug(stand, staerke = 'mittel', zufall = Math.random) {
  const cfg = STAERKEN[staerke] ?? STAERKEN.mittel;
  const weisse = stand.kugeln.find((k) => k.n === 0);

  if (stand.anstoss) {
    let pos = null;
    if (stand.inDerHand) pos = { x: KOPFPUNKT.x, y: KOPFPUNKT.y + (zufall() - 0.5) * 20 };
    const von = pos ?? weisse;
    const winkel = Math.atan2(FUSSPUNKT.y - von.y, FUSSPUNKT.x - von.x) + gauss(zufall) * 0.004;
    return { weisse: pos, stoss: { winkel, kraft: 0.92 + zufall() * 0.08, effet: 0 } };
  }

  // Mögliche Positionen der Weißen
  const positionen = [];
  if (stand.inDerHand) {
    for (const n of erlaubteZiele(stand)) {
      const k = stand.kugeln.find((b) => b.n === n);
      for (const t of TASCHEN) {
        const p = taschenZiel(t);
        const tl = Math.hypot(p.x - k.x, p.y - k.y);
        for (const abstand of [18, 35]) {
          const x = k.x - ((p.x - k.x) / tl) * abstand;
          const y = k.y - ((p.y - k.y) / tl) * abstand;
          if (platzFrei(stand.kugeln, x, y, 0)) positionen.push({ x, y });
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = R + zufall() * (W - 2 * R);
      const y = R + zufall() * (H - 2 * R);
      if (platzFrei(stand.kugeln, x, y, 0)) positionen.push({ x, y });
    }
  } else {
    positionen.push({ x: weisse.x, y: weisse.y });
  }

  // Kandidaten über alle Positionen sammeln
  const alle = [];
  for (const pos of positionen) {
    for (const k of kandidaten(stand, pos.x, pos.y).slice(0, 3)) alle.push({ ...k, pos });
  }
  alle.sort((a, b) => a.schwierigkeit - b.schwierigkeit);

  const geprueft = [];
  for (const c of alle.slice(0, cfg.kandidaten)) {
    const kugeln = verschoben(stand.kugeln, stand.inDerHand ? c.pos : null);
    for (const [kraftFaktor, effet] of [[1, 0], [1.25, -0.4], [0.85, 0.3]]) {
      const stoss = { winkel: c.winkel, kraft: Math.min(1, c.kraft * kraftFaktor), effet };
      geprueft.push({ stoss, pos: c.pos, punkte: bewerte(stand, kugeln, stoss) });
    }
  }

  // Kein guter Stoß gefunden: sicher anspielen (eigene Kugel direkt treffen)
  if (!geprueft.length || Math.max(...geprueft.map((g) => g.punkte)) < 0) {
    const pos = stand.inDerHand ? positionen[0] ?? { x: weisse.x, y: weisse.y } : { x: weisse.x, y: weisse.y };
    const kugeln = verschoben(stand.kugeln, stand.inDerHand ? pos : null);
    for (const n of erlaubteZiele(stand)) {
      const k = stand.kugeln.find((b) => b.n === n);
      for (const versatz of [0, 0.03, -0.03, 0.07, -0.07]) {
        const stoss = { winkel: Math.atan2(k.y - pos.y, k.x - pos.x) + versatz, kraft: 0.3, effet: 0 };
        geprueft.push({ stoss, pos, punkte: bewerte(stand, kugeln, stoss) });
      }
      if (geprueft.length > 30) break;
    }
  }

  geprueft.sort((a, b) => b.punkte - a.punkte);
  const top = geprueft.slice(0, Math.max(1, cfg.auswahl));
  const wahl = top[Math.floor(zufall() * top.length)];
  const stoss = { ...wahl.stoss, winkel: wahl.stoss.winkel + gauss(zufall) * cfg.streuung };
  return { weisse: stand.inDerHand ? wahl.pos : null, stoss };
}

function verschoben(kugeln, pos) {
  if (!pos) return kugeln;
  return kugeln.map((k) => (k.n === 0 ? { ...k, x: pos.x, y: pos.y, drin: true } : k));
}
