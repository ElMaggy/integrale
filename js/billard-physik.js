// Physik für Billard (8-Ball-Pool): Tisch, Kugeln, Banden, Taschen.
// Reines JavaScript ohne DOM, damit es im Browser, im Bot und in den Tests gleich rechnet.
// Einheiten: Zentimeter und Sekunden. Spielfläche eines 9-Fuß-Tischs: 254 × 127 cm.

export const W = 254;
export const H = 127;
export const R = 2.86; // Kugelradius
export const DT = 1 / 1000; // Zeitschritt der Simulation in Sekunden
export const MAX_V = 720; // Geschwindigkeit bei voller Stoßkraft (cm/s)
export const MIN_V = 30;

const E_BALL = 0.95; // Elastizität Kugel gegen Kugel
const E_BANDE = 0.76; // Elastizität Kugel gegen Bande
const ROLL = 45; // konstante Rollreibung (cm/s²)
const DAEMPF = 0.12; // geschwindigkeitsabhängige Reibung (1/s)
const STOP_V = 1.2; // darunter steht die Kugel
const MAX_STEPS = 25000;

export const KOPFPUNKT = { x: W / 4, y: H / 2 }; // Aufsetzpunkt der Weißen
export const FUSSPUNKT = { x: (W * 3) / 4, y: H / 2 }; // Spitze des Dreiecks

const C = 7; // Abstand der Bandenenden von den Ecken
const S = 6.2; // halbe Öffnung der Mitteltaschen

/** Taschen: Mittelpunkt und Fangradius. */
export const TASCHEN = [
  { x: -1.6, y: -1.6, r: 6.4 },
  { x: W / 2, y: -3.2, r: 5.5 },
  { x: W + 1.6, y: -1.6, r: 6.4 },
  { x: -1.6, y: H + 1.6, r: 6.4 },
  { x: W / 2, y: H + 3.2, r: 5.5 },
  { x: W + 1.6, y: H + 1.6, r: 6.4 },
];

/**
 * Banden als Polygone (für die Zeichnung). Die Kanten zur Spielfläche hin und die schrägen
 * Taschenbacken sind gleichzeitig die Kollisionsstrecken.
 */
export const BANDEN = [
  // oben links und oben rechts
  [{ x: C - 2.5, y: -3.5 }, { x: C, y: 0 }, { x: W / 2 - S, y: 0 }, { x: W / 2 - S + 1.2, y: -3.5 }],
  [{ x: W / 2 + S - 1.2, y: -3.5 }, { x: W / 2 + S, y: 0 }, { x: W - C, y: 0 }, { x: W - C + 2.5, y: -3.5 }],
  // unten links und unten rechts
  [{ x: C - 2.5, y: H + 3.5 }, { x: C, y: H }, { x: W / 2 - S, y: H }, { x: W / 2 - S + 1.2, y: H + 3.5 }],
  [{ x: W / 2 + S - 1.2, y: H + 3.5 }, { x: W / 2 + S, y: H }, { x: W - C, y: H }, { x: W - C + 2.5, y: H + 3.5 }],
  // links und rechts
  [{ x: -3.5, y: C - 2.5 }, { x: 0, y: C }, { x: 0, y: H - C }, { x: -3.5, y: H - C + 2.5 }],
  [{ x: W + 3.5, y: C - 2.5 }, { x: W, y: C }, { x: W, y: H - C }, { x: W + 3.5, y: H - C + 2.5 }],
];

/** Kollisionsstrecken: die drei inneren Kanten jedes Bandenpolygons. */
const STRECKEN = [];
for (const p of BANDEN) {
  for (let i = 0; i < 3; i++) {
    const a = p[i];
    const b = p[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    STRECKEN.push({ ax: a.x, ay: a.y, dx, dy, len2: dx * dx + dy * dy });
  }
}

export const VOLLE = [1, 2, 3, 4, 5, 6, 7];
export const HALBE = [9, 10, 11, 12, 13, 14, 15];

/** Gruppe einer Kugelnummer: 'voll', 'halb', 'acht' oder 'weiss'. */
export function gruppeVon(n) {
  if (n === 0) return 'weiss';
  if (n === 8) return 'acht';
  return n < 8 ? 'voll' : 'halb';
}

/**
 * Baut das Dreieck auf. rand(n) liefert eine ganze Zufallszahl in [0, n).
 * Die 8 liegt in der Mitte, in den hinteren Ecken je eine Volle und eine Halbe.
 */
export function aufbauen(rand) {
  const mischen = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const volle = mischen([...VOLLE]);
  const halbe = mischen([...HALBE]);
  const eckeVoll = rand(2) === 0;
  // Positionen im Dreieck: Reihe 0 (Spitze) bis 4
  const plaetze = [];
  const gap = 0.02;
  const dx = Math.sqrt(3) * (R + gap);
  for (let reihe = 0; reihe < 5; reihe++) {
    for (let k = 0; k <= reihe; k++) {
      plaetze.push({ x: FUSSPUNKT.x + reihe * dx, y: FUSSPUNKT.y + (k - reihe / 2) * 2 * (R + gap), reihe, k });
    }
  }
  const nummern = new Array(15).fill(0);
  const mitte = plaetze.findIndex((p) => p.reihe === 2 && p.k === 1);
  const eckeA = plaetze.findIndex((p) => p.reihe === 4 && p.k === 0);
  const eckeB = plaetze.findIndex((p) => p.reihe === 4 && p.k === 4);
  nummern[mitte] = 8;
  nummern[eckeA] = eckeVoll ? volle.pop() : halbe.pop();
  nummern[eckeB] = eckeVoll ? halbe.pop() : volle.pop();
  const rest = mischen([...volle, ...halbe]);
  for (let i = 0; i < 15; i++) if (nummern[i] === 0) nummern[i] = rest.pop();

  const kugeln = [{ n: 0, x: KOPFPUNKT.x, y: KOPFPUNKT.y, drin: true }];
  plaetze.forEach((p, i) => kugeln.push({ n: nummern[i], x: p.x, y: p.y, drin: true }));
  kugeln.sort((a, b) => a.n - b.n);
  return kugeln;
}

/** Kopie der Kugeln (nur die Felder, die zum Spielstand gehören). */
export function kopie(kugeln) {
  return kugeln.map((k) => ({ n: k.n, x: k.x, y: k.y, drin: k.drin }));
}

/** Ist dort Platz für eine Kugel (auf der Fläche, keine Überlappung)? */
export function platzFrei(kugeln, x, y, ohne = 0) {
  if (x < R || x > W - R || y < R || y > H - R) return false;
  for (const k of kugeln) {
    if (!k.drin || k.n === ohne) continue;
    if ((k.x - x) ** 2 + (k.y - y) ** 2 < (2 * R + 0.05) ** 2) return false;
  }
  return true;
}

/** Nächster freier Platz in der Nähe von (x, y), etwa zum Wiederaufsetzen der 8. */
export function freierPlatzNahe(kugeln, x, y, ohne = -1) {
  if (platzFrei(kugeln, x, y, ohne)) return { x, y };
  for (let d = 1; d < W; d += 1) {
    for (const sx of [1, -1]) {
      const px = x + sx * d;
      if (platzFrei(kugeln, px, y, ohne)) return { x: px, y };
    }
  }
  return { x, y };
}

/**
 * Ein Stoß in Bewegung. stoss = { winkel (Bogenmaß), kraft (0..1), effet (-1 Rückläufer .. +1 Nachläufer) }.
 * Nach dem Durchlauf stehen die Ereignisse für die Regeln in this.ergebnis.
 */
export class Simulation {
  constructor(kugeln, stoss) {
    this.k = kugeln.map((b) => ({ n: b.n, x: b.x, y: b.y, drin: b.drin, vx: 0, vy: 0 }));
    this.weisse = this.k.find((b) => b.n === 0);
    const v = MIN_V + (MAX_V - MIN_V) * Math.min(1, Math.max(0, stoss.kraft));
    this.richtung = { x: Math.cos(stoss.winkel), y: Math.sin(stoss.winkel) };
    this.weisse.vx = this.richtung.x * v;
    this.weisse.vy = this.richtung.y * v;
    this.effet = Math.max(-1, Math.min(1, stoss.effet || 0));
    this.effetOffen = this.effet !== 0;
    this.schritte = 0;
    this.fertig = false;
    this.ergebnis = { ersteBeruehrung: null, versenkt: [], bandeNachKontakt: false, weisseVersenkt: false, kontakte: 0 };
    /** Ereignisse für Geräusche: { art: 'kugel' | 'bande' | 'tasche', staerke } */
    this.geraeusche = [];
  }

  /** Rechnet bis zu n Zeitschritte. Gibt true zurück, wenn alle Kugeln stehen. */
  schritt(n = 1) {
    for (let i = 0; i < n && !this.fertig; i++) this.einSchritt();
    return this.fertig;
  }

  bisZumEnde() {
    while (!this.fertig) this.einSchritt();
    return this;
  }

  einSchritt() {
    const ks = this.k;
    const erg = this.ergebnis;
    let bewegt = false;
    // Tempo der Weißen kurz vor dem ersten Kontakt merken (für das Effet)
    if (this.effetOffen) this.letzteGeschwindigkeit = Math.hypot(this.weisse.vx, this.weisse.vy);

    // Bewegen und Reibung
    for (const b of ks) {
      if (!b.drin) continue;
      const v2 = b.vx * b.vx + b.vy * b.vy;
      if (v2 === 0) continue;
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      const v = Math.sqrt(v2);
      const nv = v - (ROLL + DAEMPF * v) * DT;
      if (nv <= STOP_V) {
        b.vx = 0;
        b.vy = 0;
      } else {
        b.vx *= nv / v;
        b.vy *= nv / v;
        bewegt = true;
      }
    }

    // Kugel gegen Kugel (zwei Durchgänge für dichte Haufen wie beim Anstoß)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < ks.length; i++) {
        const a = ks[i];
        if (!a.drin) continue;
        for (let j = i + 1; j < ks.length; j++) {
          const b = ks[j];
          if (!b.drin) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R || d2 === 0) continue;
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (vn > 0) {
            const imp = ((1 + E_BALL) / 2) * vn;
            a.vx -= imp * nx;
            a.vy -= imp * ny;
            b.vx += imp * nx;
            b.vy += imp * ny;
            bewegt = true;
            if (pass === 0 && vn > 8) this.geraeusche.push({ art: 'kugel', staerke: vn });
            if (a.n === 0 || b.n === 0) {
              const andere = a.n === 0 ? b : a;
              if (erg.ersteBeruehrung === null) erg.ersteBeruehrung = andere.n;
              if (this.effetOffen) this.effetAnwenden();
            }
            erg.kontakte++;
          }
          // auseinanderschieben
          const tief = (2 * R - d) / 2 + 1e-4;
          a.x -= nx * tief;
          a.y -= ny * tief;
          b.x += nx * tief;
          b.y += ny * tief;
        }
      }
    }

    // Banden und Taschen
    for (const b of ks) {
      if (!b.drin) continue;
      if (b.y < R + 4 || b.y > H - R - 4 || b.x < R + 4 || b.x > W - R - 4) {
        for (const s of STRECKEN) this.bande(b, s);
      }
      for (const t of TASCHEN) {
        if ((b.x - t.x) ** 2 + (b.y - t.y) ** 2 < t.r * t.r) {
          this.versenken(b);
          break;
        }
      }
      // Sicherheitsnetz: was die Fläche verlässt, fällt in die nächste Tasche
      if (b.drin && (b.x < -5 || b.x > W + 5 || b.y < -5 || b.y > H + 5)) this.versenken(b);
    }

    this.schritte++;
    if (!bewegt || this.schritte >= MAX_STEPS) {
      for (const b of ks) {
        b.vx = 0;
        b.vy = 0;
      }
      this.fertig = true;
    }
  }

  /** Nachläufer/Rückläufer: beim ersten Kontakt bekommt die Weiße Schwung in Stoßrichtung dazu. */
  effetAnwenden() {
    this.effetOffen = false;
    const w = this.weisse;
    const v = Math.hypot(w.vx, w.vy);
    // Ursprüngliches Tempo grob über die getroffene Kugel abschätzen: die Weiße hat ihren Schwung abgegeben.
    const ref = this.letzteGeschwindigkeit ?? v;
    const zusatz = this.effet * ref * (this.effet > 0 ? 0.45 : 0.6);
    w.vx += this.richtung.x * zusatz;
    w.vy += this.richtung.y * zusatz;
  }

  bande(b, s) {
    let t = ((b.x - s.ax) * s.dx + (b.y - s.ay) * s.dy) / s.len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = s.ax + s.dx * t;
    const py = s.ay + s.dy * t;
    const dx = b.x - px;
    const dy = b.y - py;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R || d2 === 0) return;
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const ny = dy / d;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + E_BANDE) * vn * nx;
      b.vy -= (1 + E_BANDE) * vn * ny;
      if (this.ergebnis.ersteBeruehrung !== null) this.ergebnis.bandeNachKontakt = true;
      if (-vn > 8) this.geraeusche.push({ art: 'bande', staerke: -vn });
    }
    b.x = px + nx * (R + 1e-4);
    b.y = py + ny * (R + 1e-4);
  }

  versenken(b) {
    b.drin = false;
    b.vx = 0;
    b.vy = 0;
    this.geraeusche.push({ art: 'tasche', staerke: 1 });
    if (b.n === 0) this.ergebnis.weisseVersenkt = true;
    else this.ergebnis.versenkt.push(b.n);
  }

  /** Aktuelle Kugeln ohne Geschwindigkeiten. */
  kugeln() {
    return kopie(this.k);
  }
}

/** Wo trifft die Weiße in Richtung winkel zuerst? Für die Hilfslinie und den Bot. */
export function zielLinie(kugeln, winkel) {
  const w = kugeln.find((k) => k.n === 0);
  const dx = Math.cos(winkel);
  const dy = Math.sin(winkel);
  let best = null;
  for (const k of kugeln) {
    if (!k.drin || k.n === 0) continue;
    // Abstand des Mittelpunkts zur Linie
    const ox = k.x - w.x;
    const oy = k.y - w.y;
    const proj = ox * dx + oy * dy;
    if (proj <= 0) continue;
    const quer2 = ox * ox + oy * oy - proj * proj;
    if (quer2 >= 4 * R * R) continue;
    const t = proj - Math.sqrt(4 * R * R - quer2);
    if (!best || t < best.t) best = { t, kugel: k };
  }
  if (best) {
    const gx = w.x + dx * best.t;
    const gy = w.y + dy * best.t;
    const nx = (best.kugel.x - gx) / (2 * R);
    const ny = (best.kugel.y - gy) / (2 * R);
    return { art: 'kugel', x: gx, y: gy, kugel: best.kugel, nx, ny, t: best.t };
  }
  // Sonst bis zur Bande
  let t = Infinity;
  if (dx > 0) t = Math.min(t, (W - R - w.x) / dx);
  if (dx < 0) t = Math.min(t, (R - w.x) / dx);
  if (dy > 0) t = Math.min(t, (H - R - w.y) / dy);
  if (dy < 0) t = Math.min(t, (R - w.y) / dy);
  return { art: 'bande', x: w.x + dx * t, y: w.y + dy * t, t };
}
