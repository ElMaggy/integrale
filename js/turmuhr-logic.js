// Turmuhr: Spiellogik ohne Darstellung (fester Zeitschritt, eigener Zufallsgenerator im Zustand,
// damit sich der Zustand für Tests und den Such-Bot einfach kopieren lässt).
export const W = 448;
export const H = 512;
export const DT = 1 / 60;
const G = 640;

export const FINA = {
  halb: 5, // halbe Breite der Trefferbox
  hoehe: 19,
  lauf: 66,
  klettern: 46,
  sprungV: 205,
  sprungVx: 74,
  fallTod: 50, // tiefer als das (vom höchsten Punkt gemessen) überlebt Fina nicht
};
export const SCHILD_ZEIT = 7;
export const PUNKTE = { rad: 300, feder: 500, funke: 500, oel: 300, lupe: 500, uhr: 800, schluessel: 200 };

// ---------- Zufall (mulberry32, Zustand liegt in der Welt) ----------
function zufall(w) {
  w.z = (w.z + 0x6d2b79f5) | 0;
  let t = Math.imul(w.z ^ (w.z >>> 15), 1 | w.z);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------- Flächen ----------
export const flaeche = (p, x) => (p.x2 === p.x1 ? p.y1 : p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1));
const ueber = (p, x) => x >= p.x1 && x <= p.x2;

/** Fläche, auf der etwas landet, das sich von yVon nach yBis bewegt (nur von oben). */
function landeFlaeche(w, x, yVon, yBis) {
  let best = -1;
  let bestY = Infinity;
  for (let i = 0; i < w.pl.length; i++) {
    const p = w.pl[i];
    if (!ueber(p, x)) continue;
    const s = flaeche(p, x);
    const tol = p.lift ? 2.5 : 0.5;
    if (s >= yVon - tol && s <= yBis + 0.001 && s < bestY) {
      best = i;
      bestY = s;
    }
  }
  return best;
}
/** Fläche direkt an (x, y), z. B. am Ende einer Leiter oder beim Weiterlaufen über eine Stufe. */
function naheFlaeche(w, x, y, tol) {
  let best = -1;
  let bestD = tol;
  for (let i = 0; i < w.pl.length; i++) {
    const p = w.pl[i];
    if (!ueber(p, x)) continue;
    const d = Math.abs(flaeche(p, x) - y);
    if (d <= bestD) {
      best = i;
      bestD = d;
    }
  }
  return best;
}
function weiterAuf(w, i, x, y) {
  if (i >= 0 && ueber(w.pl[i], x)) return i;
  return naheFlaeche(w, x, y, 5);
}
export function bandTempo(w, p) {
  if (!p.band) return 0;
  if (!p.wechsel) return p.band;
  return Math.floor(w.t / p.wechsel) % 2 === 0 ? p.band : -p.band;
}
const bergab = (p) => (Math.abs(p.y2 - p.y1) < 1 ? 0 : p.y2 > p.y1 ? 1 : -1);

// ---------- Aufbau ----------
export function neueWelt(level, { seed = 1, runde = 1 } = {}) {
  const f = 1 + 0.14 * (runde - 1);
  const w = {
    t: 0,
    z: seed | 0,
    runde,
    f,
    pl: level.plattformen.map((p) => ({ ...p, y1: p.y1, y2: p.y2, dy: 0, v: p.lift ? p.lift.v : 0 })),
    fina: {
      x: level.start.x,
      y: level.start.y,
      vx: 0,
      vy: 0,
      zustand: 'boden',
      p: -1,
      l: -1,
      blick: level.start.blick || 1,
      minY: level.start.y,
      ueber: [],
      sperre: false,
      laeuft: false,
      klettert: false,
    },
    gegner: [],
    id: 1,
    items: level.items.map((it) => ({ ...it, weg: false })),
    schluessel: 0,
    schluesselNoetig: level.items.filter((it) => it.typ === 'schluessel').length,
    schild: 0,
    bonus: level.bonus,
    bonusTakt: 0,
    punkte: 0,
    kraechz: { timer: 1.2, seitWurf: 9, richtung: typeof level.wurf.richtung === 'number' ? level.wurf.richtung : 1 },
    ende: null,
    grund: '',
    ereignisse: [],
  };
  w.fina.p = naheFlaeche(w, w.fina.x, w.fina.y, 3);
  w.fina.y = flaeche(w.pl[w.fina.p], w.fina.x);
  for (const f0 of level.funken || []) neuerGegner(w, level, 'funke', f0.x, f0.y);
  return w;
}

/** Schnelle tiefe Kopie des Zustands (für Tests und Such-Bot). */
export function kopie(w) {
  return {
    ...w,
    pl: w.pl.map((p) => ({ ...p })),
    fina: { ...w.fina, ueber: w.fina.ueber.slice() },
    gegner: w.gegner.map((g) => ({ ...g })),
    items: w.items.map((i) => ({ ...i })),
    kraechz: { ...w.kraechz },
    ereignisse: [],
  };
}

function neuerGegner(w, level, art, x, y, extra = {}) {
  const g = { id: w.id++, art, x, y, vx: 0, vy: 0, zustand: 'faellt', p: -1, l: -1, dir: 1, dreh: 0, letzteLeiter: -1, ...extra };
  if (art === 'rad') g.r = 7;
  else if (art === 'feder') g.r = 7;
  else {
    g.r = 6;
    g.dir = zufall(w) < 0.5 ? -1 : 1;
  }
  const i = naheFlaeche(w, x, y, 3);
  if (i >= 0 && g.zustand !== 'stuerzt') {
    g.zustand = art === 'feder' ? 'faellt' : 'rollt';
    g.p = i;
    g.y = flaeche(w.pl[i], x);
  }
  w.gegner.push(g);
  return g;
}

// ---------- Ein Zeitschritt ----------
/** ein = { links, rechts, hoch, runter, sprung } */
export function schritt(level, w, ein) {
  if (w.ende) return;
  w.t += DT;
  liftsBewegen(w);
  finaBewegen(level, w, ein);
  if (w.ende) return;
  kraechzWirft(level, w);
  for (const g of w.gegner) gegnerBewegen(level, w, g);
  w.gegner = w.gegner.filter((g) => !g.weg);
  beruehrungen(level, w);
  if (w.schild > 0) w.schild = Math.max(0, w.schild - DT);
  w.bonusTakt += DT;
  if (w.bonusTakt >= 2) {
    w.bonusTakt -= 2;
    w.bonus = Math.max(0, w.bonus - 100);
    if (w.bonus === 0) sterben(w, 'Die Zeit ist abgelaufen');
  }
}

function liftsBewegen(w) {
  for (const p of w.pl) {
    if (!p.lift) continue;
    let y = p.y1 + p.v * DT;
    if (y < p.lift.min) {
      y = p.lift.min;
      p.v = Math.abs(p.v);
    } else if (y > p.lift.max) {
      y = p.lift.max;
      p.v = -Math.abs(p.v);
    }
    p.dy = y - p.y1;
    p.y1 = p.y2 = y;
  }
}

function sterben(w, grund) {
  if (w.ende) return;
  w.ende = 'tot';
  w.grund = grund;
  w.ereignisse.push({ art: 'tot', x: w.fina.x, y: w.fina.y });
}

function leiterBei(level, x, y, ende) {
  for (let i = 0; i < level.leitern.length; i++) {
    const l = level.leitern[i];
    if (l.kaputt) continue;
    if (Math.abs(x - l.x) <= 5 && Math.abs(y - l[ende]) <= 3) return i;
  }
  return -1;
}

function finaBewegen(level, w, ein) {
  const s = w.fina;
  if (!ein.sprung) s.sperre = false;
  s.laeuft = false;
  s.klettert = false;

  if (s.zustand === 'boden') {
    const p = w.pl[s.p];
    if (p.lift) s.y = flaeche(p, s.x);
    let dx = 0;
    if (ein.links && !ein.rechts) dx = -1;
    else if (ein.rechts && !ein.links) dx = 1;
    if (dx) s.blick = dx;
    if (ein.hoch && !ein.sprung) {
      const l = leiterBei(level, s.x, s.y, 'unten');
      if (l >= 0) return aufLeiter(level, s, l, -1);
    }
    if (ein.runter && !ein.sprung) {
      const l = leiterBei(level, s.x, s.y, 'oben');
      if (l >= 0) return aufLeiter(level, s, l, 1);
    }
    const band = bandTempo(w, p);
    if (ein.sprung && !s.sperre) {
      s.sperre = true;
      s.zustand = 'luft';
      s.vy = -FINA.sprungV;
      s.vx = dx * FINA.sprungVx + band;
      s.minY = s.y;
      s.ueber = [];
      w.ereignisse.push({ art: 'sprung', x: s.x, y: s.y });
      return;
    }
    s.laeuft = dx !== 0;
    s.x = Math.max(FINA.halb, Math.min(W - FINA.halb, s.x + (dx * FINA.lauf + band) * DT));
    const i = weiterAuf(w, s.p, s.x, s.y);
    if (i < 0) {
      s.zustand = 'luft';
      s.vy = 0;
      s.vx = dx * FINA.lauf * 0.6;
      s.minY = s.y;
      s.ueber = [];
    } else {
      s.p = i;
      s.y = flaeche(w.pl[i], s.x);
    }
    return;
  }

  if (s.zustand === 'leiter') {
    const l = level.leitern[s.l];
    const dy = (ein.hoch ? -1 : 0) + (ein.runter ? 1 : 0);
    s.klettert = dy !== 0;
    s.y += dy * FINA.klettern * DT;
    if (dy < 0 && s.y <= l.oben) {
      s.y = l.oben;
      const i = naheFlaeche(w, s.x, s.y, 3);
      if (i >= 0) {
        s.zustand = 'boden';
        s.p = i;
      }
    } else if (dy > 0 && s.y >= l.unten) {
      s.y = l.unten;
      const i = naheFlaeche(w, s.x, s.y, 3);
      if (i >= 0) {
        s.zustand = 'boden';
        s.p = i;
      }
    }
    s.y = Math.max(l.oben, Math.min(l.unten, s.y));
    return;
  }

  // in der Luft (feste Sprungkurve)
  s.vy = Math.min(s.vy + G * DT, 420);
  s.x += s.vx * DT;
  if (s.x < FINA.halb || s.x > W - FINA.halb) {
    s.x = Math.max(FINA.halb, Math.min(W - FINA.halb, s.x));
    s.vx = 0;
  }
  const yAlt = s.y;
  s.y += s.vy * DT;
  s.minY = Math.min(s.minY, s.y);
  if (s.vy > 0) {
    const i = landeFlaeche(w, s.x, yAlt, s.y);
    if (i >= 0) {
      s.y = flaeche(w.pl[i], s.x);
      s.p = i;
      s.zustand = 'boden';
      s.vx = 0;
      s.vy = 0;
      if (s.y - s.minY > FINA.fallTod) return sterben(w, 'Zu tief gefallen');
      w.ereignisse.push({ art: 'landung', x: s.x, y: s.y });
    }
  }
  if (s.y > H + 40) sterben(w, 'Abgestürzt');
}

function aufLeiter(level, s, l, richtung) {
  const L = level.leitern[l];
  s.zustand = 'leiter';
  s.l = l;
  s.x = L.x;
  s.y = richtung < 0 ? L.unten : L.oben;
  s.vx = 0;
  s.vy = 0;
}

// ---------- Krächz ----------
function kraechzWirft(level, w) {
  const k = w.kraechz;
  const wu = level.wurf;
  k.seitWurf += DT;
  k.timer -= DT;
  if (k.timer > 0) return;
  k.timer = (wu.min + zufall(w) * (wu.max - wu.min)) / w.f;
  if (w.gegner.length >= 14) return;
  k.seitWurf = 0;
  let dir = k.richtung;
  if (wu.richtung === 'wechsel') k.richtung = -k.richtung;
  else if (wu.richtung === 'zufall') dir = zufall(w) < 0.5 ? -1 : 1;
  const kx = level.kraechz.x;
  const ky = level.kraechz.y;
  const feder = wu.art === 'feder' || (wu.art === 'mix' && zufall(w) < (wu.federAnteil ?? 0.3));
  w.ereignisse.push({ art: 'wurf', x: kx, y: ky });
  if (feder) {
    neuerGegner(w, level, 'feder', kx + dir * 16, ky - 4, { vx: dir * (wu.federTempo ?? 70) * w.f, vy: -120, zustand: 'faellt', p: -1 });
    return;
  }
  if (zufall(w) < (wu.fallend ?? 0)) {
    w.gegner.push({ id: w.id++, art: 'rad', r: 7, x: kx + dir * 16, y: ky, vx: dir * (12 + zufall(w) * 26), vy: -60, zustand: 'stuerzt', p: -1, l: -1, dir, dreh: 0, durch: -1, schwer: true });
    return;
  }
  const g = neuerGegner(w, level, 'rad', kx + dir * 16, ky, { dir });
  g.dir = dir;
}

// ---------- Gegner ----------
function gegnerBewegen(level, w, g) {
  const wu = level.wurf;
  const tempo = (wu.tempo ?? 56) * w.f;
  const s = w.fina;
  if (g.art === 'rad') {
    if (g.zustand === 'rollt') {
      const p = w.pl[g.p];
      const band = bandTempo(w, p);
      const b = bergab(p);
      if (band) g.dir = Math.sign(band);
      else if (b) g.dir = b;
      const vx = band ? band + g.dir * tempo * 0.5 : g.dir * tempo;
      const xAlt = g.x;
      g.x += vx * DT;
      g.dreh += (vx * DT) / g.r;
      // Leiter hinunter?
      for (let i = 0; i < level.leitern.length; i++) {
        const l = level.leitern[i];
        if (i === g.letzteLeiter || !ueber(p, l.x) || Math.abs(flaeche(p, l.x) - l.oben) > 3) continue;
        if ((xAlt - l.x) * (g.x - l.x) > 0) continue;
        g.letzteLeiter = i;
        if (s.zustand === 'leiter' && s.l === i) continue; // fair: nicht auf Fina herunterrollen
        const unten = s.y > g.y + 20;
        const chance = Math.min(0.85, (wu.leiter ?? 0.25) * (unten ? 1.6 : 0.5));
        if (zufall(w) < chance) {
          g.zustand = 'leiter';
          g.l = i;
          g.x = l.x;
          return;
        }
      }
      const i = weiterAuf(w, g.p, g.x, g.y);
      if (i < 0) {
        g.zustand = 'faellt';
        g.vx = vx * 0.6;
        g.vy = 0;
      } else {
        g.p = i;
        g.y = flaeche(w.pl[i], g.x);
      }
    } else if (g.zustand === 'leiter') {
      const l = level.leitern[g.l];
      g.y += tempo * 0.75 * DT;
      g.dreh += 0.05;
      if (g.y >= l.unten) {
        g.y = l.unten;
        const i = naheFlaeche(w, g.x, g.y, 3);
        if (i >= 0) {
          g.zustand = 'rollt';
          g.p = i;
          const b = bergab(w.pl[i]);
          g.dir = b || (zufall(w) < 0.5 ? -1 : 1);
          g.letzteLeiter = g.l;
        } else {
          g.zustand = 'faellt';
          g.vy = 0;
          g.vx = 0;
        }
      }
    } else if (g.zustand === 'faellt') {
      fallen(w, g, () => {
        g.zustand = 'rollt';
        const b = bergab(w.pl[g.p]);
        g.dir = b || Math.sign(g.vx) || g.dir;
        g.letzteLeiter = -1;
        w.ereignisse.push({ art: 'aufprall', x: g.x, y: g.y });
      });
      g.dreh += (g.vx * DT) / g.r;
    } else if (g.zustand === 'stuerzt') {
      // schweres Rad: fällt durch alle Träger, hüpft nur kurz auf
      g.vy = Math.min(g.vy + G * DT, 150);
      g.x += g.vx * DT;
      if (g.x < 10 || g.x > W - 10) g.vx = -g.vx;
      const yAlt = g.y;
      g.y += g.vy * DT;
      g.dreh += 0.12;
      if (g.vy > 0) {
        const i = landeFlaeche(w, g.x, yAlt, g.y);
        if (i >= 0 && i !== g.durch) {
          g.durch = i;
          g.y = flaeche(w.pl[i], g.x);
          g.vy = -70;
          if (zufall(w) < 0.5) g.vx = -g.vx;
          w.ereignisse.push({ art: 'aufprall', x: g.x, y: g.y });
        }
      }
    }
  } else if (g.art === 'feder') {
    g.vy = Math.min(g.vy + G * DT, 420);
    g.x += g.vx * DT;
    const yAlt = g.y;
    g.y += g.vy * DT;
    if (g.vy > 0) {
      const i = landeFlaeche(w, g.x, yAlt, g.y);
      if (i >= 0) {
        g.y = flaeche(w.pl[i], g.x);
        g.vy = -(level.wurf.federSprung ?? 230);
        g.p = i;
        g.quetsch = 1;
        w.ereignisse.push({ art: 'feder', x: g.x, y: g.y });
      }
    }
    g.quetsch = Math.max(0, (g.quetsch || 0) - DT * 5);
  } else {
    funkeBewegen(level, w, g);
  }

  if (level.ofen && g.art !== 'funke' && Math.abs(g.x - level.ofen.x) < 16 && g.y >= level.ofen.y - 4 && g.zustand !== 'leiter') {
    g.weg = true;
    w.ereignisse.push({ art: 'ofen', x: level.ofen.x, y: level.ofen.y });
    const anzahl = w.gegner.filter((x) => x.art === 'funke' && !x.weg).length;
    if (anzahl < (level.ofen.funken ?? 0) && zufall(w) < (level.ofen.chance ?? 0.35)) {
      const f = neuerGegner(w, level, 'funke', level.ofen.x, level.ofen.y);
      f.dir = level.ofen.x < W / 2 ? 1 : -1;
      f.y = level.ofen.y;
    }
  }
  if (g.x < -14 || g.x > W + 14 || g.y > H + 30) g.weg = true;
}

function fallen(w, g, gelandet) {
  g.vy = Math.min(g.vy + G * DT, 420);
  g.x += g.vx * DT;
  const yAlt = g.y;
  g.y += g.vy * DT;
  if (g.vy > 0) {
    const i = landeFlaeche(w, g.x, yAlt, g.y);
    if (i >= 0) {
      g.p = i;
      g.y = flaeche(w.pl[i], g.x);
      g.vy = 0;
      gelandet();
      g.vx = 0;
    }
  }
}

function funkeBewegen(level, w, g) {
  const tempo = (level.funkeTempo ?? 28) * w.f;
  const s = w.fina;
  g.dreh += DT;
  if (g.zustand === 'faellt') {
    fallen(w, g, () => (g.zustand = 'rollt'));
    return;
  }
  if (g.zustand === 'leiter') {
    const l = level.leitern[g.l];
    g.y += g.ldir * tempo * 0.8 * DT;
    if ((g.ldir > 0 && g.y >= l.unten) || (g.ldir < 0 && g.y <= l.oben)) {
      g.y = g.ldir > 0 ? l.unten : l.oben;
      const i = naheFlaeche(w, g.x, g.y, 3);
      if (i >= 0) {
        g.zustand = 'rollt';
        g.p = i;
        g.letzteLeiter = g.l;
        g.dir = zufall(w) < 0.5 ? -1 : 1;
      }
    }
    return;
  }
  const p = w.pl[g.p];
  // gelegentlich die Richtung wechseln, eher zu Fina hin, wenn sie auf derselben Höhe ist
  if (zufall(w) < 0.006) g.dir = Math.abs(s.y - g.y) < 12 && zufall(w) < 0.7 ? Math.sign(s.x - g.x) || 1 : -g.dir;
  const xAlt = g.x;
  let x = g.x + (g.dir * tempo + bandTempo(w, p) * 0.5) * DT;
  for (let i = 0; i < level.leitern.length; i++) {
    const l = level.leitern[i];
    if (i === g.letzteLeiter || (xAlt - l.x) * (x - l.x) > 0) continue;
    const obenHier = ueber(p, l.x) && Math.abs(flaeche(p, l.x) - l.oben) <= 3;
    const untenHier = ueber(p, l.x) && Math.abs(flaeche(p, l.x) - l.unten) <= 3;
    if (!obenHier && !untenHier) continue;
    g.letzteLeiter = i;
    const zuFina = (untenHier && s.y < g.y - 20) || (obenHier && s.y > g.y + 20);
    if (zufall(w) < (zuFina ? 0.6 : 0.25)) {
      g.zustand = 'leiter';
      g.l = i;
      g.x = l.x;
      g.ldir = untenHier ? -1 : 1;
      return;
    }
  }
  const i = weiterAuf(w, g.p, x, g.y);
  if (i < 0) {
    g.dir = -g.dir;
    x = g.x;
  } else {
    g.p = i;
    g.y = flaeche(w.pl[i], x);
  }
  g.x = x;
}

// ---------- Berührungen, Punkte, Ziel ----------
function beruehrungen(level, w) {
  const s = w.fina;
  const links = s.x - FINA.halb;
  const rechts = s.x + FINA.halb;
  const oben = s.y - FINA.hoehe;
  for (const g of w.gegner) {
    const cx = g.x;
    const cy = g.y - g.r;
    const r = g.r * 0.8;
    const nx = Math.max(links, Math.min(rechts, cx));
    const ny = Math.max(oben, Math.min(s.y, cy));
    if ((nx - cx) ** 2 + (ny - cy) ** 2 < r * r) {
      if (w.schild > 0) {
        g.weg = true;
        const n = PUNKTE[g.art];
        w.punkte += n;
        w.ereignisse.push({ art: 'zerstoert', x: cx, y: cy, n, was: g.art });
      } else {
        sterben(w, g.art === 'funke' ? 'Vom Funken erwischt' : g.art === 'feder' ? 'Von der Sprungfeder getroffen' : 'Vom Zahnrad überrollt');
        return;
      }
    }
    // übersprungen?
    if (s.zustand === 'luft' && !s.ueber.includes(g.id) && Math.abs(g.x - s.x) < 9 && g.y - 2 * g.r >= s.y - 3 && g.y - s.y < 46) {
      s.ueber.push(g.id);
      const n = s.ueber.length === 1 ? 100 : s.ueber.length === 2 ? 200 : 400;
      w.punkte += n;
      w.ereignisse.push({ art: 'punkte', x: s.x, y: s.y - 24, n });
    }
  }
  w.gegner = w.gegner.filter((g) => !g.weg);

  for (const it of w.items) {
    if (it.weg) continue;
    if (Math.abs(it.x - s.x) < 11 && it.y - s.y > -8 && it.y - s.y < 22) {
      it.weg = true;
      if (it.typ === 'schild') {
        w.schild = SCHILD_ZEIT;
        w.ereignisse.push({ art: 'schild', x: it.x, y: it.y });
      } else {
        if (it.typ === 'schluessel') w.schluessel++;
        const n = PUNKTE[it.typ] ?? 300;
        w.punkte += n;
        w.ereignisse.push({ art: it.typ === 'schluessel' ? 'schluessel' : 'item', x: it.x, y: it.y - 16, n });
      }
    }
  }

  const z = level.ziel;
  if (s.zustand === 'boden' && s.x >= z.x1 && s.x <= z.x2 && s.y >= z.y1 && s.y <= z.y2) {
    if (w.schluessel >= w.schluesselNoetig) {
      w.ende = 'ziel';
      w.ereignisse.push({ art: 'ziel', x: s.x, y: s.y });
    } else if (!w.zielHinweis) {
      w.zielHinweis = true;
      w.ereignisse.push({ art: 'schluesselFehlen', x: s.x, y: s.y - 30 });
    }
  } else {
    w.zielHinweis = false;
  }
}
