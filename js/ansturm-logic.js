// Ansturm: Spiellogik ohne Darstellung (läuft auch in Node für Tests).
// Die Truppe läuft automatisch eine Brücke entlang und schießt nach vorne,
// gesteuert wird nur die seitliche Position. Alles deterministisch:
// ein Level sieht bei jedem Versuch gleich aus.

// ---------- Grundwerte ----------
export const TEMPO = 8;            // Laufgeschwindigkeit (Meter pro Sekunde)
export const ZONEN_TEMPO = 6;      // Tempo in der Zielzone
export const GEGNER_TEMPO = 2.5;   // Gegner laufen entgegen
export const BOSS_TEMPO = 2.2;
export const MAX_TRUPPE = 999;
export const ZONEN_MULTIS = [1.2, 1.4, 1.6, 1.8, 2, 2.5, 3, 3.5, 4, 5];

// Waffen: Stufe 1 bis 12, je Stufe 30 % mehr Schaden. Zwei gleiche verschmelzen zur nächsten Stufe.
export const WAFFEN = [
  { name: 'Spritzer', farbe: '#9be7ff' },
  { name: 'Knaller', farbe: '#b6ff7a' },
  { name: 'Zischer', farbe: '#ffe066' },
  { name: 'Blitzer', farbe: '#ffb347' },
  { name: 'Donner', farbe: '#ff7a7a' },
  { name: 'Orkan', farbe: '#ff6bd6' },
  { name: 'Komet', farbe: '#c08bff' },
  { name: 'Polarlicht', farbe: '#6bf0ff' },
  { name: 'Vulkan', farbe: '#ff5a1f' },
  { name: 'Sonnenwind', farbe: '#fff27a' },
  { name: 'Supernova', farbe: '#ffffff' },
  { name: 'Urknall', farbe: '#ffd1f7' },
];
export const MAX_WAFFE = WAFFEN.length;
export const waffenSchaden = (lv) => Math.pow(1.3, lv - 1);

export const UPGRADES = {
  start: { name: 'Starttruppe', text: '+1 Soldat zu Beginn', basis: 25, faktor: 1.17, max: 60 },
  schaden: { name: 'Grundschaden', text: '+10 % Schaden', basis: 35, faktor: 1.17, max: 80 },
  feuer: { name: 'Feuerrate', text: '+7 % Schüsse pro Sekunde', basis: 35, faktor: 1.19, max: 50 },
  einkommen: { name: 'Einkommen', text: '+10 % Münzen', basis: 50, faktor: 1.3, max: 40 },
};
export function upgradeKosten(art, stufe) {
  const u = UPGRADES[art];
  return Math.round(u.basis * Math.pow(u.faktor, stufe));
}
/** Waffenkiste: Stufe hängt vom erreichten Level ab, der Preis steigt mit jedem Kauf. */
export const kistenStufe = (level) => Math.min(MAX_WAFFE - 2, 1 + Math.floor((level - 1) / 8));
export const kistenPreis = (gekauft, level) =>
  Math.round(100 * Math.pow(1.6, kistenStufe(level) - 1) * Math.pow(1.08, Math.min(gekauft, 60)));
export const WAFFEN_PLAETZE = 8;

export const SKINS = [
  { id: 'blau', name: 'Himmelblau', farbe: '#2f8bff', dunkel: '#1b5bc4', preis: 0 },
  { id: 'gruen', name: 'Smaragd', farbe: '#22c55e', dunkel: '#14843f', preis: 150 },
  { id: 'tuerkis', name: 'Lagune', farbe: '#14c8c8', dunkel: '#0c8b8b', preis: 300 },
  { id: 'violett', name: 'Amethyst', farbe: '#8b5cf6', dunkel: '#5b34c2', preis: 600 },
  { id: 'gold', name: 'Goldjunge', farbe: '#f5c542', dunkel: '#b8860b', preis: 1200 },
  { id: 'weiss', name: 'Schneesturm', farbe: '#eef4ff', dunkel: '#a8b8d8', preis: 2500 },
  { id: 'schwarz', name: 'Mitternacht', farbe: '#3b4252', dunkel: '#1d222c', preis: 5000 },
];

// ---------- Profil ----------
export function neuesProfil() {
  return {
    level: 1, muenzen: 0, upg: { start: 0, schaden: 0, feuer: 0, einkommen: 0 },
    waffen: [1, null, null, null, null, null, null, null], kisten: 0,
    skins: ['blau'], skin: 'blau',
    stat: { runden: 0, siege: 0, besteTruppe: 0, verdient: 0 },
    ton: true,
  };
}
export const besteWaffe = (p) => Math.max(1, ...p.waffen.filter((w) => w));

/** Werte zu Beginn einer Runde. */
export function startWerte(p) {
  return {
    n: 3 + p.upg.start,
    waffe: besteWaffe(p),
    schadenFaktor: 1 + 0.1 * p.upg.schaden,
    rate: 2 * (1 + 0.07 * p.upg.feuer),
    reichweite: 24,
    einkommen: 1 + 0.1 * p.upg.einkommen,
  };
}

// ---------- Zufall mit Startwert (Level sehen immer gleich aus) ----------
function zufall(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Erwartete Stärke eines Spielers, der regelmäßig aufrüstet (für den Levelbau).
const erwSchaden = (D) => 1 + 0.45 * (D - 1) + 0.02 * (D - 1) ** 2;       // Schaden je Schuss
const erwStart = (D) => 3 + Math.min(30, 0.55 * (D - 1)); // Starttruppe
const gegnerLeben = (D) => 1.2 * erwSchaden(D);

export const istBossLevel = (D) => D % 4 === 0;

/** Baut Level D. Ergebnis: Liste von Objekten entlang der Strecke plus Finale. */
export function erzeugeLevel(D) {
  const r = zufall(D * 7919 + 13);
  const zw = (a, b) => a + (b - a) * r();
  const ganz = (a, b) => Math.floor(zw(a, b + 1));
  const wahl = (arr) => arr[Math.floor(r() * arr.length)];
  const hart = Math.min(1.6, 0.6 + 0.04 * (D - 1)); // Druck steigt langsam

  const S = 12 + Math.min(10, Math.floor(D * 0.6)); // Abschnitte
  const ABST = 26;
  const tore = [], bloecke = [], gegner = [];
  let E = erwStart(D);              // erwartete Truppe bei gutem Spiel
  const dps = () => E * 2 * erwSchaden(D); // erwarteter Gesamtschaden je Sekunde
  let z = 40;
  let statTore = 0;

  const truppenTor = (gut) => {
    if (gut) {
      const roll = r();
      if (roll < 0.35 && E < 120) return { stat: 'truppe', op: '×', wert: r() < 0.85 || E > 40 ? 2 : 3 };
      return { stat: 'truppe', op: '+', wert: Math.max(2, Math.round(E * zw(0.3, 0.7))) };
    }
    const roll = r();
    if (roll < 0.35 && E > 6) return { stat: 'truppe', op: '÷', wert: E > 30 && r() < 0.4 ? 3 : 2 };
    return { stat: 'truppe', op: '−', wert: Math.max(2, Math.round(E * zw(0.3, 0.6))) };
  };
  const wirkung = (s, n) => {
    if (s.stat !== 'truppe') return n;
    if (s.op === '+') return n + s.wert;
    if (s.op === '−') return n - s.wert;
    if (s.op === '×') return n * s.wert;
    return Math.max(1, Math.floor(n / s.wert));
  };
  const beschiessbar = (s) => {
    // Minus-Tor steigt je Treffer um 1; Treffer-Leben so, dass Dauerfeuer es etwa ins Plus dreht.
    s.schritt = Math.max(1, (dps() * 2.4) / (s.wert + Math.max(2, E * 0.3)));
    s.acc = 0;
    s.beschiessbar = true;
    s.grenze = s.wert; // höchstens so weit ins Plus, wie es anfangs im Minus war
    s.wert = -s.wert; s.op = '+';
  };

  for (let i = 0; i < S; i++) {
    const p = i / S;
    const wachstum = p < 0.45;
    const art = wachstum
      ? wahl(['tor', 'tor', 'block', 'tor', 'block', 'mix'])
      : wahl(['gegner', 'tor', 'gegner', 'falle', 'block', 'gegner']);

    if (art === 'tor' || art === 'falle' || art === 'mix') {
      let a, b;
      if (art === 'falle') {
        // Druckphase: zwei schlechte Tore oder ein beschießbares Minus gegen eine Teilung.
        a = truppenTor(false);
        b = r() < 0.5 ? truppenTor(false) : { stat: 'truppe', op: '−', wert: Math.max(2, Math.round(E * zw(0.5, 0.8))) };
        if (b.op === '−' && r() < 0.6) beschiessbar(b);
      } else if (statTore < 2 && r() < 0.3 && i > 1) {
        statTore++;
        const stat = wahl(['schaden', 'feuer', 'reichweite']);
        const g = stat === 'reichweite' ? { stat, op: '+', wert: 6 } : { stat, op: '×', wert: stat === 'feuer' ? 1.3 : 1.5 };
        a = g;
        b = truppenTor(r() < 0.5);
      } else {
        a = truppenTor(true);
        b = truppenTor(r() < 0.45);
        if (b.op === '−' && r() < 0.55) beschiessbar(b);
      }
      if (r() < 0.5) [a, b] = [b, a];
      a.x0 = -1; a.x1 = 0; b.x0 = 0; b.x1 = 1;
      tore.push({ z, seiten: [a, b], genommen: -1 });
      // E: bester Weg
      const na = wirkung(a, E), nb = wirkung(b, E);
      // nicht der bestmögliche, sondern ein ordentlicher Weg
      const best = Math.max(na, nb, a.beschiessbar || b.beschiessbar ? E * 1.1 : 0);
      E = Math.max(1, Math.min(MAX_TRUPPE * 0.6, 0.7 * best + 0.3 * Math.max(E * 0.8, Math.min(na, nb))));
      if (art === 'mix') {
        gegner.push({ z: z + 14, x: zw(-0.6, 0.6), m: Math.max(3, Math.round(E * zw(0.5, 1) * hart)) });
      }
    } else if (art === 'block') {
      const beute = wahl(['waffe', 'truppe', 'truppe', 'muenzen', 'feuer', 'muenzen']);
      // Immer an einem Rand, damit man auch mit großer Truppe ausweichen kann.
      const w = zw(0.4, 0.75);
      const x = wahl([-1, 1]) * (1 - w / 2);
      const leben = Math.max(5, Math.round(dps() * 3.0 * zw(0.35, 0.9) * hart));
      const wert = beute === 'truppe' ? Math.max(3, Math.round(E * zw(0.4, 0.8))) : beute === 'muenzen' ? Math.round(8 + 3 * D * zw(0.7, 1.4)) : 1;
      bloecke.push({ z, x, w, leben, max: leben, form: r() < 0.5 ? 'fass' : 'kiste', beute, wert });
      if (beute === 'truppe') E = Math.min(MAX_TRUPPE * 0.6, E + wert * 0.7);
      // Daneben manchmal ein kleiner Gegnertrupp
      if (r() < 0.5 && i > 0) gegner.push({ z: z + 6, x: -Math.sign(x) * zw(0.3, 0.6), m: Math.max(2, Math.round(E * zw(0.4, 0.8) * hart)) });
    } else {
      // Gegnerwelle: ein oder zwei Gruppen
      const gruppen = r() < 0.4 + 0.2 * p ? 2 : 1;
      for (let g = 0; g < gruppen; g++) {
        const m = Math.max(3, Math.round(E * zw(1.0, 1.8) * hart / gruppen));
        gegner.push({ z: z + g * 9, x: gruppen === 2 ? (g ? 0.5 : -0.5) * zw(0.6, 1.2) : zw(-0.5, 0.5), m });
      }
      E = Math.max(2, E * 0.9);
    }
    z += ABST * zw(0.85, 1.15);
  }
  const zEnde = z + 10;

  const boss = istBossLevel(D)
    ? { leben: Math.round(dps() * 11 * hart), angriff: Math.max(2, E * 0.22 * hart) }
    : null;
  const zone = boss ? null : { basis: dps() * 1.0 };

  return { D, tore, bloecke, gegner, zEnde, boss, zone, erwartet: E };
}

// ---------- Rundenzustand ----------
export function neueRunde(profil, D) {
  const lv = erzeugeLevel(D);
  const w = startWerte(profil);
  const hE = gegnerLeben(D);
  const s = {
    D, phase: 'lauf', t: 0, z: 0, x: 0, ziel: 0,
    n: w.n, maxN: w.n, waffe: w.waffe, schadenFaktor: w.schadenFaktor, rate: w.rate, reichweite: w.reichweite,
    einkommen: w.einkommen,
    zEnde: lv.zEnde,
    tore: lv.tore.map((t) => ({ ...t, seiten: t.seiten.map((x) => ({ ...x })) })),
    bloecke: lv.bloecke.map((b) => ({ ...b, weg: false })),
    gegner: lv.gegner.map((g, i) => ({ ...g, id: i, leben: g.m * hE, hE, r: gruppenRadius(g.m), aktiv: false, weg: false })),
    boss: lv.boss ? { ...lv.boss, max: lv.boss.leben, z: lv.zEnde + 24, x: 0, r: 0.55, kontakt: false, acc: 0 } : null,
    zone: lv.zone ? baueZone(lv.zEnde, lv.zone.basis) : null,
    multi: 1, kills: 0, gesammelt: 0, stopp: 0,
    ereignisse: [], schuesse: [],
  };
  return s;
}

function baueZone(zEnde, basis) {
  return ZONEN_MULTIS.map((m, k) => {
    const leben = Math.round(basis * 1.25 * Math.pow(1.42, k));
    return { z: zEnde + 6 + k * 6, multi: m, leben, max: leben, weg: false };
  });
}

export const gruppenRadius = (m) => Math.min(0.85, 0.07 + 0.045 * Math.sqrt(Math.max(1, m)));
export const truppenRadius = (n) => Math.min(0.55, 0.06 + 0.032 * Math.sqrt(Math.max(1, n)));
export const schadenJeSchuss = (s) => waffenSchaden(s.waffe) * s.schadenFaktor;
export const dpsGesamt = (s) => s.n * schadenJeSchuss(s) * s.rate;

/** Text für ein Tor, z. B. "+12", "×2", "÷3". */
export function torText(seite) {
  if (seite.stat === 'reichweite') return `${seite.wert >= 0 ? '+' : '−'}${Math.abs(seite.wert)} m`;
  if (seite.op === '+') return seite.wert >= 0 ? `+${seite.wert}` : `−${-seite.wert}`;
  return `${seite.op}${String(seite.wert).replace('.', ',')}`;
}
export function torGut(seite) {
  if (seite.op === '+') return seite.wert > 0;
  if (seite.op === '−') return false;
  if (seite.op === '÷') return false;
  return true;
}
export const STAT_NAMEN = { truppe: '', schaden: 'Schaden', feuer: 'Feuerrate', reichweite: 'Reichweite' };

function wendeTorAn(s, seite) {
  const alt = s.n;
  const v = seite.wert;
  if (seite.stat === 'truppe') {
    if (seite.op === '+') s.n += v;
    else if (seite.op === '−') s.n -= v;
    else if (seite.op === '×') s.n = Math.round(s.n * v);
    else s.n = Math.max(1, Math.floor(s.n / v));
    s.n = Math.max(0, Math.min(MAX_TRUPPE, s.n));
  } else if (seite.stat === 'schaden') {
    s.schadenFaktor = seite.op === '×' ? s.schadenFaktor * v : s.schadenFaktor / v;
  } else if (seite.stat === 'feuer') {
    s.rate = Math.min(20, seite.op === '×' ? s.rate * v : s.rate / v);
  } else if (seite.stat === 'reichweite') {
    s.reichweite = Math.max(12, Math.min(44, s.reichweite + v));
  }
  s.ereignisse.push({ typ: 'tor', text: torText(seite), stat: seite.stat, gut: torGut(seite), diff: s.n - alt });
}

// ---------- Ein Simulationsschritt ----------
const SPALTEN = 16;

/** Ein Schritt (dt in Sekunden). Die Steuerung setzt vorher s.ziel (−1 … 1). */
export function schritt(s, dt) {
  if (s.phase === 'gewonnen' || s.phase === 'verloren') return;
  s.t += dt;
  const rT = truppenRadius(s.n);
  // Seitliche Bewegung: schnell, aber nicht sofort.
  const zielX = Math.max(-1 + rT, Math.min(1 - rT, s.ziel));
  const dx = zielX - s.x;
  s.x += Math.sign(dx) * Math.min(Math.abs(dx), 5.5 * dt + Math.abs(dx) * 10 * dt);

  // Vorwärts
  let v = 0;
  if (s.phase === 'lauf') v = TEMPO;
  else if (s.phase === 'zone') v = ZONEN_TEMPO;
  if (s.stopp > 0) v = 0;
  const zAlt = s.z;
  s.z += v * dt;

  // Tore durchlaufen
  for (const t of s.tore) {
    if (t.genommen >= 0 || t.z > s.z || t.z <= zAlt - 0.001) continue;
    const i = s.x < 0 ? 0 : 1;
    t.genommen = i;
    wendeTorAn(s, t.seiten[i]);
  }

  // Gegner bewegen
  for (const g of s.gegner) {
    if (g.weg) continue;
    const abst = g.z - s.z;
    if (abst < 70) g.aktiv = true;
    if (!g.aktiv) continue;
    g.z -= GEGNER_TEMPO * dt;
    if (abst < 32) {
      const d = s.x - g.x;
      g.x += Math.sign(d) * Math.min(Math.abs(d), 0.32 * dt);
    }
    if (g.z < s.z - 6) g.weg = true;
  }

  schiessen(s, dt, rT);

  // Kontakt: Gegner (1 gegen 1)
  for (const g of s.gegner) {
    if (g.weg || g.m <= 0) continue;
    if (g.z - s.z <= 0.8 && g.z - s.z > -2 && Math.abs(g.x - s.x) < g.r + rT) {
      const k = Math.min(s.n, g.m);
      s.n -= k; g.m -= k; g.leben = g.m * g.hE;
      s.kills += k;
      s.ereignisse.push({ typ: 'kontakt', verlust: k, x: g.x, z: g.z });
      if (g.m <= 0) g.weg = true;
    }
  }
  // Kontakt: Hindernisse (wer reinläuft, verliert die Soldaten, die dagegen laufen)
  for (const b of s.bloecke) {
    if (b.weg || b.z > s.z || b.z <= zAlt - 0.001) continue;
    const ueber = Math.max(0, Math.min(s.x + rT, b.x + b.w / 2) - Math.max(s.x - rT, b.x - b.w / 2));
    b.weg = true;
    if (ueber > 0) {
      const k = Math.min(s.n, Math.max(1, Math.round(s.n * ueber / (2 * rT))));
      s.n -= k;
      s.ereignisse.push({ typ: 'rumms', verlust: k, x: b.x, z: b.z });
    } else {
      s.ereignisse.push({ typ: 'vorbei', x: b.x, z: b.z });
    }
  }

  s.maxN = Math.max(s.maxN, s.n);
  if (s.n <= 0) {
    s.n = 0;
    s.phase = 'verloren';
    s.ereignisse.push({ typ: 'ende', sieg: false });
    return;
  }

  // Finale
  if (s.phase === 'lauf' && s.z >= s.zEnde) {
    s.z = s.zEnde;
    s.phase = s.boss ? 'boss' : 'zone';
    s.ereignisse.push({ typ: 'finale', boss: !!s.boss });
  }
  if (s.phase === 'boss') {
    const b = s.boss;
    if (b.z - s.z > 1.6) b.z -= BOSS_TEMPO * dt;
    else {
      b.kontakt = true;
      b.acc += b.angriff * dt;
      const k = Math.min(s.n, Math.floor(b.acc));
      if (k > 0) {
        b.acc -= k; s.n -= k;
        s.ereignisse.push({ typ: 'boss-schlag', verlust: k });
        if (s.n <= 0) {
          s.n = 0; s.phase = 'verloren';
          s.ereignisse.push({ typ: 'ende', sieg: false });
          return;
        }
      }
    }
    b.x += Math.sign(s.x - b.x) * Math.min(Math.abs(s.x - b.x), 0.25 * dt);
    if (b.leben <= 0) {
      s.phase = 'gewonnen'; s.multi = 2.5;
      s.ereignisse.push({ typ: 'boss-tot' }, { typ: 'ende', sieg: true });
    }
  } else if (s.phase === 'zone') {
    if (s.stopp > 0) {
      s.stopp -= dt;
      if (s.stopp <= 0) {
        s.phase = 'gewonnen';
        s.ereignisse.push({ typ: 'ende', sieg: true });
      }
    } else {
      const naechste = s.zone.find((b) => !b.weg);
      if (!naechste) {
        s.stopp = 0.6;
      } else if (naechste.z - s.z <= 1) {
        s.z = naechste.z - 1;
        s.stopp = 0.9;
        s.ereignisse.push({ typ: 'zone-stopp', multi: s.multi });
      }
    }
  }
}

function schiessen(s, dt, rT) {
  s.schuesse.length = 0;
  if (s.n <= 0) return;
  const k = Math.min(SPALTEN, s.n);
  const jeSpalte = s.n / k;
  const schaden = schadenJeSchuss(s) * s.rate * jeSpalte * dt;
  const zMax = s.z + s.reichweite;
  for (let c = 0; c < k; c++) {
    const cx = k === 1 ? s.x : s.x - rT * 0.9 + (1.8 * rT * c) / (k - 1);
    let best = null, bz = Infinity, art = '';
    for (const g of s.gegner) {
      if (g.weg || !g.aktiv || g.z < s.z - 0.5 || g.z > zMax || g.z >= bz) continue;
      if (Math.abs(cx - g.x) < g.r) { best = g; bz = g.z; art = 'gegner'; }
    }
    for (const b of s.bloecke) {
      if (b.weg || b.z < s.z || b.z > zMax || b.z >= bz) continue;
      if (Math.abs(cx - b.x) < b.w / 2) { best = b; bz = b.z; art = 'block'; }
    }
    for (const t of s.tore) {
      if (t.genommen >= 0 || t.z < s.z || t.z > zMax || t.z >= bz) continue;
      const sei = t.seiten[cx < 0 ? 0 : 1];
      if (sei.beschiessbar) { best = sei; bz = t.z; art = 'tor'; }
    }
    if (s.boss) {
      const b = s.boss;
      if (b.leben > 0 && b.z <= zMax && b.z < bz && Math.abs(cx - b.x) < b.r) { best = b; bz = b.z; art = 'boss'; }
    }
    if (s.zone) {
      const bar = s.zone.find((b) => !b.weg);
      if (bar && bar.z <= zMax && bar.z < bz) { best = bar; bz = bar.z; art = 'zone'; }
    }
    if (!best) continue;
    s.schuesse.push({ x: cx, z: bz, art, ziel: best });
    treffe(s, best, art, schaden);
  }
}

function treffe(s, ziel, art, schaden) {
  if (art === 'gegner') {
    ziel.leben -= schaden;
    const rest = Math.max(0, Math.ceil(ziel.leben / ziel.hE - 1e-9));
    if (rest < ziel.m) {
      s.kills += ziel.m - rest;
      s.ereignisse.push({ typ: 'gegner-tot', anzahl: ziel.m - rest, x: ziel.x, z: ziel.z, id: ziel.id });
      ziel.m = rest;
      ziel.r = gruppenRadius(rest);
      if (rest <= 0) ziel.weg = true;
    }
  } else if (art === 'block') {
    ziel.leben -= schaden;
    if (ziel.leben <= 0) {
      ziel.weg = true;
      beute(s, ziel);
    }
  } else if (art === 'tor') {
    ziel.acc += schaden;
    let n = 0;
    while (ziel.acc >= ziel.schritt && n < 50 && ziel.wert < ziel.grenze) {
      ziel.acc -= ziel.schritt;
      ziel.wert += 1;
      n++;
    }
    if (n) s.ereignisse.push({ typ: 'tor-hoch', seite: ziel });
  } else if (art === 'boss') {
    ziel.leben = Math.max(0, ziel.leben - schaden);
  } else if (art === 'zone') {
    ziel.leben -= schaden;
    if (ziel.leben <= 0) {
      ziel.leben = 0;
      ziel.weg = true;
      s.multi = ziel.multi;
      s.ereignisse.push({ typ: 'zone-bruch', multi: ziel.multi, z: ziel.z });
    }
  }
}

function beute(s, b) {
  const e = { typ: 'beute', art: b.beute, wert: b.wert, x: b.x, z: b.z };
  if (b.beute === 'waffe') { s.waffe = Math.min(MAX_WAFFE, s.waffe + 1); e.wert = s.waffe; }
  else if (b.beute === 'truppe') s.n = Math.min(MAX_TRUPPE, s.n + b.wert);
  else if (b.beute === 'feuer') s.rate = Math.min(20, s.rate * 1.3);
  else if (b.beute === 'muenzen') s.gesammelt += b.wert;
  s.ereignisse.push(e);
}

/** Fortschritt 0 … 1 für die Anzeige. */
export const fortschritt = (s) => Math.min(1, s.z / s.zEnde);

/** Münzen am Ende einer Runde, mit Aufschlüsselung für die Anzeige. */
export function abrechnung(s) {
  const sieg = s.phase === 'gewonnen';
  const beute = s.gesammelt + Math.floor(Math.sqrt(s.kills) * 2);
  // Verloren: nur, was unterwegs eingesammelt wurde, plus etwas für die geschaffte Strecke.
  const basis = sieg ? 15 + 5 * s.D : Math.round((15 + 5 * s.D) * 0.3 * fortschritt(s));
  const multi = sieg ? s.multi : 1;
  const summe = Math.round((basis + beute) * multi * s.einkommen);
  return { sieg, basis, beute, multi, einkommen: s.einkommen, summe };
}
export const belohnung = (s) => abrechnung(s).summe;

// ---------- Fortschritt außerhalb der Runden ----------
export function kaufeUpgrade(p, art) {
  const st = p.upg[art];
  if (st >= UPGRADES[art].max) return false;
  const k = upgradeKosten(art, st);
  if (p.muenzen < k) return false;
  p.muenzen -= k;
  p.upg[art]++;
  return true;
}
export function kaufeKiste(p) {
  const frei = p.waffen.indexOf(null);
  const k = kistenPreis(p.kisten, p.level);
  if (frei < 0 || p.muenzen < k) return -1;
  p.muenzen -= k;
  p.kisten++;
  p.waffen[frei] = kistenStufe(p.level);
  return frei;
}
/** Verschmilzt Platz a in Platz b (gleiche Stufe). */
export function verschmelze(p, a, b) {
  if (a === b) return false;
  const wa = p.waffen[a], wb = p.waffen[b];
  if (!wa || wa !== wb || wa >= MAX_WAFFE) return false;
  p.waffen[a] = null;
  p.waffen[b] = wa + 1;
  return true;
}
/** Sortiert und verschmilzt automatisch alles, was geht. */
export function allesVerschmelzen(p) {
  let n = 0;
  for (;;) {
    let ok = false;
    for (let lv = 1; lv < MAX_WAFFE && !ok; lv++) {
      const idx = p.waffen.map((w, i) => (w === lv ? i : -1)).filter((i) => i >= 0);
      if (idx.length >= 2) { verschmelze(p, idx[0], idx[1]); ok = true; n++; }
    }
    if (!ok) return n;
  }
}

/** Rundenergebnis ins Profil übernehmen. */
export function rundeAbschliessen(p, s) {
  const m = belohnung(s);
  p.muenzen += m;
  p.stat.runden++;
  p.stat.verdient += m;
  p.stat.besteTruppe = Math.max(p.stat.besteTruppe, s.maxN);
  if (s.phase === 'gewonnen') {
    p.stat.siege++;
    if (s.D === p.level) p.level++;
  }
  return m;
}
