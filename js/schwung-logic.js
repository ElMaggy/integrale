// Schwung: Physik und Spielregeln (ohne Darstellung, auch im Test-Bot genutzt).
// Weltkoordinaten in Pixeln, y zeigt nach unten.

export const SCHRITT = 1 / 240; // feste Physik-Schrittweite in Sekunden
export const RADIUS = 18; // Flix
export const REICHWEITE = 430; // so weit reicht das Seil
export const SCHWERKRAFT = 1600;
export const SCHWUNG = 520; // Beschleunigung entlang der Bahn, solange Flix am Seil hängt
export const SCHWUNG_BIS = 1050; // nur bis zu diesem Tempo holt Flix selbst Schwung
export const MAX_TEMPO = 2300;
export const MIN_SEIL = 40;
const POLSTER_TEMPO = 1150; // so stark wirft ein Sprungpolster mindestens zurück
const PRALL_TEMPO = 950; // Prallkugeln
const BLOCK_ELASTIZITAET = 0.3;

/** Position eines Hakens zur Zeit t (bewegte Haken pendeln auf einer Sinusbahn). */
export function hakenPos(h, t) {
  if (!h.weg) return { x: h.x, y: h.y, vx: 0, vy: 0 };
  const { dx = 0, dy = 0, dauer = 3, phase = 0 } = h.weg;
  const w = (2 * Math.PI) / dauer;
  const s = Math.sin(w * t + phase);
  const c = Math.cos(w * t + phase);
  return { x: h.x + dx * s, y: h.y + dy * s, vx: dx * w * c, vy: dy * w * c };
}

export function neuerLauf(level) {
  return {
    t: 0,
    x: level.start.x,
    y: level.start.y,
    vx: 0,
    vy: 0,
    haken: -1, // Index des gegriffenen Hakens
    seil: 0,
    gestartet: false,
    tot: false,
    ziel: false,
    gegriffen: 0, // Anzahl Griffe (für Statistik)
    ereignisse: [], // für Töne/Effekte: {art, x, y}
  };
}

/** Haken, den Flix beim Festhalten jetzt greifen würde (oder -1). */
export function naechsterHaken(level, s) {
  // Haken hinter Flix zählen etwas weiter weg, damit man eher nach vorne greift
  let best = -1;
  let bestD = Infinity;
  level.haken.forEach((h, i) => {
    const p = hakenPos(h, s.t);
    const d = (p.x - s.x) ** 2 + (p.y - s.y) ** 2;
    if (d > REICHWEITE * REICHWEITE) return;
    const wert = p.x < s.x - 40 ? d * 1.8 : d;
    if (wert < bestD) {
      bestD = wert;
      best = i;
    }
  });
  return best;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Kreis gegen achsenparalleles Rechteck. Liefert Normale und Eindringtiefe oder null.
function kreisRechteck(x, y, r, b) {
  const cx = clamp(x, b.x, b.x + b.w);
  const cy = clamp(y, b.y, b.y + b.h);
  const dx = x - cx;
  const dy = y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    return { nx: dx / d, ny: dy / d, tiefe: r - d };
  }
  // Mittelpunkt im Rechteck: zur nächsten Kante hinaus
  const links = x - b.x;
  const rechts = b.x + b.w - x;
  const oben = y - b.y;
  const unten = b.y + b.h - y;
  const m = Math.min(links, rechts, oben, unten);
  if (m === links) return { nx: -1, ny: 0, tiefe: links + r };
  if (m === rechts) return { nx: 1, ny: 0, tiefe: rechts + r };
  if (m === oben) return { nx: 0, ny: -1, tiefe: oben + r };
  return { nx: 0, ny: 1, tiefe: unten + r };
}

function abprallen(s, nx, ny, tiefe, art) {
  s.x += nx * tiefe;
  s.y += ny * tiefe;
  const vn = s.vx * nx + s.vy * ny;
  if (art === 'block') {
    if (vn < 0) {
      s.vx -= (1 + BLOCK_ELASTIZITAET) * vn * nx;
      s.vy -= (1 + BLOCK_ELASTIZITAET) * vn * ny;
      // etwas Reibung entlang der Fläche
      s.vx *= 0.985;
      s.vy *= 0.985;
      if (vn < -250) s.ereignisse.push({ art: 'stoss', x: s.x, y: s.y, staerke: -vn });
    }
    return;
  }
  // Polster und Prallkugeln werfen mit Mindesttempo zurück
  const min = art === 'polster' ? POLSTER_TEMPO : PRALL_TEMPO;
  if (vn < 0 || art === 'polster') {
    const raus = Math.max(-vn, min);
    s.vx += (raus - vn) * nx;
    s.vy += (raus - vn) * ny;
    s.ereignisse.push({ art, x: s.x - nx * RADIUS, y: s.y - ny * RADIUS });
  }
}

/** Ein fester Physik-Schritt. halten = Finger/Taste gedrückt. */
export function schritt(level, s, halten, dt = SCHRITT) {
  if (s.tot || s.ziel) return s;
  if (!s.gestartet) {
    if (!halten) return s;
    s.gestartet = true;
    // Absprung vom Startsockel
    s.vx = level.start.vx ?? 420;
    s.vy = level.start.vy ?? -520;
  }
  s.t += dt;

  // Greifen / Loslassen
  if (!halten) {
    if (s.haken >= 0) s.ereignisse.push({ art: 'los', x: s.x, y: s.y });
    s.haken = -1;
  } else if (s.haken < 0) {
    const i = naechsterHaken(level, s);
    if (i >= 0) {
      const p = hakenPos(level.haken[i], s.t);
      s.haken = i;
      s.seil = Math.max(MIN_SEIL, Math.hypot(p.x - s.x, p.y - s.y));
      s.gegriffen++;
      s.ereignisse.push({ art: 'griff', x: p.x, y: p.y });
    }
  }

  // Kräfte
  s.vy += SCHWERKRAFT * dt;
  let a = null;
  if (s.haken >= 0) {
    a = hakenPos(level.haken[s.haken], s.t);
    const dx = s.x - a.x;
    const dy = s.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= s.seil - 1) {
      // Schwung holen: entlang der aktuellen Bewegungsrichtung auf der Kreisbahn
      const tx = -dy / d;
      const ty = dx / d;
      const vt = (s.vx - a.vx) * tx + (s.vy - a.vy) * ty;
      if (Math.abs(vt) > 30 && Math.hypot(s.vx, s.vy) < SCHWUNG_BIS) {
        const r = Math.sign(vt) * SCHWUNG * dt;
        s.vx += tx * r;
        s.vy += ty * r;
      }
    }
  }
  const v = Math.hypot(s.vx, s.vy);
  if (v > MAX_TEMPO) {
    s.vx *= MAX_TEMPO / v;
    s.vy *= MAX_TEMPO / v;
  }

  s.x += s.vx * dt;
  s.y += s.vy * dt;

  // Seil: darf durchhängen, aber nicht länger werden
  if (a) {
    a = hakenPos(level.haken[s.haken], s.t);
    const dx = s.x - a.x;
    const dy = s.y - a.y;
    const d = Math.hypot(dx, dy);
    if (d > s.seil) {
      const nx = dx / d;
      const ny = dy / d;
      s.x = a.x + nx * s.seil;
      s.y = a.y + ny * s.seil;
      const vr = (s.vx - a.vx) * nx + (s.vy - a.vy) * ny;
      if (vr > 0) {
        s.vx -= vr * nx;
        s.vy -= vr * ny;
      }
    }
  }

  // Hindernisse
  for (const b of level.bloecke || []) {
    const k = kreisRechteck(s.x, s.y, RADIUS, b);
    if (k) abprallen(s, k.nx, k.ny, k.tiefe, 'block');
  }
  for (const b of level.polster || []) {
    const k = kreisRechteck(s.x, s.y, RADIUS, b);
    if (k) abprallen(s, k.nx, k.ny, k.tiefe, 'polster');
  }
  for (const p of level.prall || []) {
    const dx = s.x - p.x;
    const dy = s.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < p.r + RADIUS && d > 0) abprallen(s, dx / d, dy / d, p.r + RADIUS - d, 'prall');
  }
  for (const b of level.stacheln || []) {
    // Stacheln sind etwas nachsichtig: kleinerer Trefferradius
    if (kreisRechteck(s.x, s.y, RADIUS - 5, b)) {
      s.tot = true;
      s.ereignisse.push({ art: 'tot', x: s.x, y: s.y });
      return s;
    }
  }
  if (s.y > level.boden) {
    s.tot = true;
    s.ereignisse.push({ art: 'tot', x: s.x, y: level.boden });
    return s;
  }
  const z = level.ziel;
  if ((s.x - z.x) ** 2 + (s.y - z.y) ** 2 < (z.r + RADIUS * 0.5) ** 2) {
    s.ziel = true;
    s.haken = -1;
    s.ereignisse.push({ art: 'ziel', x: z.x, y: z.y });
  }
  return s;
}

/** Kopie für den Bot (ohne Ereignisliste). */
export function kopie(s) {
  return { ...s, ereignisse: [] };
}

/** Medaille für eine Zeit: 3 Gold, 2 Silber, 1 Bronze (geschafft), 0 nichts. */
export function medaille(level, zeit) {
  if (zeit == null) return 0;
  if (zeit <= level.gold) return 3;
  if (zeit <= level.silber) return 2;
  return 1;
}
