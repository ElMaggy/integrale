// Sudoku: Varianten, Löser und Rätsel-Erzeugung. Reine Logik ohne DOM (läuft im Worker und in Node).
//
// Ein Rätsel besteht aus Zellen eines Rechteckrasters (rows × cols). Inaktive Zellen (Samurai-Lücken)
// haben die Region -1. Jede "Einheit" (Zeile, Spalte, Block, Diagonale, Fenster) enthält genau n Zellen
// und damit jede Ziffer 1..n genau einmal. Dazu kommen je nach Variante Käfige (Killer), Beziehungen
// zwischen Nachbarzellen (Größer/Kleiner, Kropki) und Paritäten (Gerade/Ungerade).

export const ZEICHEN = '123456789ABCDEFG';
export const zeichen = (v) => (v ? ZEICHEN[v - 1] : '');

export const STUFEN = [
  { id: 'leicht', name: 'Leicht' },
  { id: 'mittel', name: 'Mittel' },
  { id: 'schwer', name: 'Schwer' },
  { id: 'experte', name: 'Experte' },
];

// Anteil der Vorgaben je Stufe (Leicht, Mittel, Schwer). Experte entfernt so viele wie möglich.
// "logik": bis zu dieser Stufe muss das Rätsel ohne Raten (nur mit Einzelschritten) lösbar bleiben.
export const VARIANTEN = [
  { id: 'klassisch', name: 'Klassisch', kurz: '9×9, das Original', n: 9, bh: 3, bb: 3, anteil: [0.48, 0.38, 0.31] },
  { id: 'mini4', name: 'Mini 4×4', kurz: 'Zum Aufwärmen', n: 4, bh: 2, bb: 2, anteil: [0.5, 0.38, 0.32] },
  { id: 'mini6', name: 'Mini 6×6', kurz: 'Klein, aber knifflig', n: 6, bh: 2, bb: 3, anteil: [0.5, 0.4, 0.33] },
  { id: 'mega', name: 'Mega 16×16', kurz: 'Zahlen und Buchstaben', n: 16, bh: 4, bb: 4, anteil: [0.55, 0.47, 0.42] },
  { id: 'samurai', name: 'Samurai', kurz: 'Fünf überlappende Gitter', n: 9, bh: 3, bb: 3, samurai: true, anteil: [0.42, 0.35, 0.3] },
  { id: 'x', name: 'X-Sudoku', kurz: 'Mit beiden Diagonalen', n: 9, bh: 3, bb: 3, diagonalen: true, anteil: [0.44, 0.34, 0.28] },
  { id: 'chaos', name: 'Chaos', kurz: 'Unregelmäßige Blöcke', n: 9, bh: 3, bb: 3, chaos: true, anteil: [0.46, 0.37, 0.3] },
  { id: 'hyper', name: 'Hyper', kurz: 'Vier Zusatzfenster', n: 9, bh: 3, bb: 3, fenster: true, anteil: [0.42, 0.33, 0.27] },
  { id: 'killer', name: 'Killer', kurz: 'Summen-Käfige', n: 9, bh: 3, bb: 3, killer: true, anteil: [0.22, 0.1, 0.03] },
  { id: 'groesser', name: 'Größer/Kleiner', kurz: 'Zeichen zwischen Feldern', n: 9, bh: 3, bb: 3, groesser: true, anteil: [0.2, 0.1, 0.04] },
  { id: 'kropki', name: 'Kropki', kurz: 'Weiße und schwarze Punkte', n: 9, bh: 3, bb: 3, kropki: true, anteil: [0.22, 0.12, 0.05] },
  { id: 'geradeungerade', name: 'Gerade/Ungerade', kurz: 'Markierte Paritäten', n: 9, bh: 3, bb: 3, paritaet: true, anteil: [0.36, 0.28, 0.22] },
];
export const variante = (id) => VARIANTEN.find((v) => v.id === id) || VARIANTEN[0];

// Samurai: fünf 9×9-Gitter auf einem 21×21-Raster.
export const SAMURAI_GITTER = [[0, 0], [0, 12], [12, 0], [12, 12], [6, 6]];

// ---------- Zufall ----------
let zufall = (max) => Math.floor(Math.random() * max);
/** Setzt die Zufallsquelle (z. B. randomInt aus rng.js). */
export function setzeZufall(fn) { zufall = fn; }
function mischen(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = zufall(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- Bits ----------
const bit = (v) => 1 << v;
function anzahlBits(x) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}
const bitIndex = (b) => 31 - Math.clz32(b);
const kleinstes = (m) => bitIndex(m & -m);
const groesstes = (m) => bitIndex(m);

// ---------- Raster und Einheiten ----------

/** Standard-Regionen (Blöcke) für ein Raster; -1 = inaktiv. */
export function standardRegionen(v) {
  if (v.samurai) {
    const rows = 21, cols = 21;
    const reg = new Array(rows * cols).fill(-1);
    for (const [r0, c0] of SAMURAI_GITTER)
      for (let r = 0; r < 9; r++)
        for (let c = 0; c < 9; c++) {
          const R = r0 + r, C = c0 + c;
          reg[R * cols + C] = Math.floor(R / 3) * 7 + Math.floor(C / 3);
        }
    return reg;
  }
  const n = v.n;
  const reg = new Array(n * n);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) reg[r * n + c] = Math.floor(r / v.bh) * (n / v.bb) + Math.floor(c / v.bb);
  return reg;
}

export const rasterMasse = (v) => (v.samurai ? { rows: 21, cols: 21 } : { rows: v.n, cols: v.n });

/** Fenster beim Hyper-Sudoku: Zellen der vier Zusatzblöcke. */
export function hyperFenster() {
  const f = [];
  for (const [r0, c0] of [[1, 1], [1, 5], [5, 1], [5, 5]]) {
    const z = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) z.push((r0 + r) * 9 + c0 + c);
    f.push(z);
  }
  return f;
}

export function diagonalen() {
  const a = [], b = [];
  for (let i = 0; i < 9; i++) { a.push(i * 9 + i); b.push(i * 9 + 8 - i); }
  return [a, b];
}

/** Alle Einheiten (Mengen von n Zellen mit lauter verschiedenen Ziffern). */
export function einheiten(v, regionen) {
  const { cols } = rasterMasse(v);
  const liste = [];
  const schon = new Set();
  const add = (z) => {
    const k = [...z].sort((a, b) => a - b).join(',');
    if (!schon.has(k)) { schon.add(k); liste.push(z); }
  };
  const gitter = v.samurai ? SAMURAI_GITTER : [[0, 0]];
  const n = v.n;
  for (const [r0, c0] of gitter) {
    for (let r = 0; r < n; r++) add(Array.from({ length: n }, (_, c) => (r0 + r) * cols + c0 + c));
    for (let c = 0; c < n; c++) add(Array.from({ length: n }, (_, r) => (r0 + r) * cols + c0 + c));
  }
  const blöcke = new Map();
  regionen.forEach((g, i) => { if (g >= 0) { if (!blöcke.has(g)) blöcke.set(g, []); blöcke.get(g).push(i); } });
  for (const z of blöcke.values()) add(z);
  if (v.diagonalen) diagonalen().forEach(add);
  if (v.fenster) hyperFenster().forEach(add);
  return liste;
}

// ---------- Chaos-Regionen ----------
function zusammenhaengend(zellen, n) {
  const set = new Set(zellen);
  const start = zellen[0];
  const gesehen = new Set([start]);
  const stapel = [start];
  while (stapel.length) {
    const i = stapel.pop();
    const r = Math.floor(i / n), c = i % n;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const R = r + dr, C = c + dc;
      if (R < 0 || C < 0 || R >= n || C >= n) continue;
      const j = R * n + C;
      if (set.has(j) && !gesehen.has(j)) { gesehen.add(j); stapel.push(j); }
    }
  }
  return gesehen.size === zellen.length;
}

/** Unregelmäßige, zusammenhängende Regionen aus je n Zellen (Tausch von Randzellen). */
export function chaosRegionen(n = 9, schritte = 260) {
  const reg = standardRegionen(variante('klassisch'));
  let erfolg = 0, versuche = 0;
  while (erfolg < schritte && versuche < schritte * 40) {
    versuche++;
    const a = zufall(n * n);
    const r = Math.floor(a / n), c = a % n;
    const nach = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dr, dc]) => [r + dr, c + dc])
      .filter(([R, C]) => R >= 0 && C >= 0 && R < n && C < n).map(([R, C]) => R * n + C)
      .filter((j) => reg[j] !== reg[a]);
    if (!nach.length) continue;
    const b = nach[zufall(nach.length)];
    const A = reg[a], B = reg[b];
    // Eine andere Zelle aus B, die an A grenzt, wandert nach A, damit beide Größen gleich bleiben.
    const kand = [];
    for (let j = 0; j < n * n; j++) {
      if (reg[j] !== B || j === b) continue;
      const jr = Math.floor(j / n), jc = j % n;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => {
        const R = jr + dr, C = jc + dc;
        return R >= 0 && C >= 0 && R < n && C < n && reg[R * n + C] === A && R * n + C !== a;
      })) kand.push(j);
    }
    if (!kand.length) continue;
    const d = kand[zufall(kand.length)];
    reg[a] = B; reg[d] = A;
    const zA = [], zB = [];
    reg.forEach((g, i) => { if (g === A) zA.push(i); else if (g === B) zB.push(i); });
    if (zusammenhaengend(zA, n) && zusammenhaengend(zB, n)) erfolg++;
    else { reg[a] = A; reg[d] = B; }
  }
  return reg;
}

// ---------- Modell für den Löser ----------

// Kombinationen für Käfige: KOMBI[k][s] = Bitmasken aller k-elementigen Ziffernmengen aus 1..9 mit Summe s
const KOMBI = (() => {
  const t = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
  for (let m = 0; m < 512; m++) {
    let k = 0, s = 0;
    for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) { k++; s += d; }
    t[k][s].push(m << 1);
  }
  return t;
})();

/** Erlaubte Werte von a, wenn b einen der Werte in maske hat (Beziehungstyp t). */
function passendeMaske(t, maske, n, aLinks) {
  let erg = 0;
  for (let w = 1; w <= n; w++) {
    if (!(maske & bit(w))) continue;
    for (let v = 1; v <= n; v++) if (erfuellt(t, aLinks ? v : w, aLinks ? w : v)) erg |= bit(v);
  }
  return erg;
}
/** Beziehung t zwischen a und b: '<' (a<b), 'w' (Differenz 1), 's' (doppelt), 'o' (keins von beiden). */
export function erfuellt(t, a, b) {
  switch (t) {
    case '<': return a < b;
    case 'w': return Math.abs(a - b) === 1;
    case 's': return a === 2 * b || b === 2 * a;
    case 'o': return Math.abs(a - b) !== 1 && a !== 2 * b && b !== 2 * a;
    default: return true;
  }
}

/** Baut das Löser-Modell aus einer Rätselbeschreibung. */
export function modell(p) {
  const v = variante(p.v);
  const { rows, cols } = rasterMasse(v);
  const n = v.n;
  const zahl = rows * cols;
  const aktiv = [];
  for (let i = 0; i < zahl; i++) if (p.regionen[i] >= 0) aktiv.push(i);
  const units = einheiten(v, p.regionen);
  const kaefige = (p.kaefige || []).map((k) => ({ z: k.z, s: k.s }));
  const peerSets = Array.from({ length: zahl }, () => new Set());
  for (const u of units) for (const a of u) for (const b of u) if (a !== b) peerSets[a].add(b);
  for (const k of kaefige) for (const a of k.z) for (const b of k.z) if (a !== b) peerSets[a].add(b);
  const peers = peerSets.map((s) => Int16Array.from(s));
  // Vorberechnete Masken für Beziehungen
  const rel = (p.rel || []).map(([a, b, t]) => ({ a, b, t, fuerA: relTabelle(t, n, 'a'), fuerB: relTabelle(t, n, 'b') }));
  const voll = (bit(n + 1) - 1) & ~1;
  const start = new Uint32Array(zahl);
  for (const i of aktiv) start[i] = voll;
  if (p.par) for (const i of aktiv) {
    if (p.par[i] === 1) start[i] &= 0b0101010100; // gerade: 2, 4, 6, 8
    else if (p.par[i] === 2) start[i] &= 0b1010101010; // ungerade: 1, 3, 5, 7, 9
  }
  const zelleKaefig = new Int16Array(zahl).fill(-1);
  kaefige.forEach((k, ki) => k.z.forEach((i) => { zelleKaefig[i] = ki; }));
  return { v, n, rows, cols, zahl, aktiv, units, peers, kaefige, rel, voll, start, zelleKaefig };
}

const REL_TABELLEN = new Map();
function relTabelle(t, n, seite) {
  const k = t + n + seite;
  if (!REL_TABELLEN.has(k)) REL_TABELLEN.set(k, new Uint32Array(1 << (n + 1)));
  return REL_TABELLEN.get(k);
}
function relMaske(r, n, fuerA, maske) {
  const tab = fuerA ? r.fuerA : r.fuerB;
  let m = tab[maske];
  if (!m) { m = passendeMaske(r.t, maske, n, fuerA) | 1; tab[maske] = m; }
  return m & ~1;
}

// ---------- Propagation ----------
function setze(m, dom, val, i, w) {
  const b = bit(w);
  if (!(dom[i] & b)) return false;
  val[i] = w;
  dom[i] = b;
  const ps = m.peers[i];
  for (let k = 0; k < ps.length; k++) {
    const p = ps[k];
    if (dom[p] & b) {
      if (val[p]) return false;
      dom[p] &= ~b;
      if (!dom[p]) return false;
    }
  }
  return true;
}

/** Schließt so viel wie ohne Raten möglich. Gibt false bei Widerspruch zurück. */
function propagieren(m, dom, val) {
  let geaendert = true;
  while (geaendert) {
    geaendert = false;
    // Nackte Einer
    for (const i of m.aktiv) {
      if (val[i]) continue;
      const d = dom[i];
      if (!d) return false;
      if ((d & (d - 1)) === 0) {
        if (!setze(m, dom, val, i, bitIndex(d))) return false;
        geaendert = true;
      }
    }
    // Versteckte Einer
    for (const u of m.units) {
      let einmal = 0, mehr = 0;
      for (const c of u) { const d = dom[c]; mehr |= einmal & d; einmal |= d; }
      if (einmal !== m.voll) return false;
      let nur = einmal & ~mehr;
      while (nur) {
        const b = nur & -nur;
        nur ^= b;
        for (const c of u) {
          if (dom[c] & b) {
            if (!val[c]) {
              if (!setze(m, dom, val, c, bitIndex(b))) return false;
              geaendert = true;
            }
            break;
          }
        }
      }
    }
    // Beziehungen
    for (const r of m.rel) {
      const da = dom[r.a], db = dom[r.b];
      let na, nb;
      if (r.t === '<') {
        na = da & (bit(groesstes(db)) - 1);
        nb = db & ~(bit(kleinstes(da) + 1) - 1);
      } else {
        na = da & relMaske(r, m.n, true, db);
        nb = db & relMaske(r, m.n, false, da);
      }
      if (!na || !nb) return false;
      if (na !== da || nb !== db) { dom[r.a] = na; dom[r.b] = nb; geaendert = true; }
    }
    // Käfige
    for (const k of m.kaefige) {
      let rest = k.s, offen = 0, belegt = 0, vereinigung = 0;
      for (const c of k.z) {
        if (val[c]) { rest -= val[c]; belegt |= bit(val[c]); }
        else { offen++; vereinigung |= dom[c]; }
      }
      if (offen === 0) { if (rest !== 0) return false; continue; }
      if (rest < 1 || rest > 45) return false;
      let erlaubt = 0;
      for (const s of KOMBI[offen][rest]) {
        if (s & belegt || (s & vereinigung) !== s) continue;
        let ok = true;
        for (const c of k.z) if (!val[c] && !(dom[c] & s)) { ok = false; break; }
        if (ok) erlaubt |= s;
      }
      if (!erlaubt) return false;
      for (const c of k.z) {
        if (val[c]) continue;
        const nd = dom[c] & erlaubt;
        if (!nd) return false;
        if (nd !== dom[c]) { dom[c] = nd; geaendert = true; }
      }
    }
  }
  return true;
}

function anfang(m, werte) {
  const dom = m.start.slice();
  const val = new Int8Array(m.zahl);
  for (const i of m.aktiv) if (werte[i] && !setze(m, dom, val, i, werte[i])) return null;
  return { dom, val };
}

/**
 * Sucht Lösungen. Rückgabe { anzahl, loesung, abgebrochen }.
 * grenze: nach so vielen Lösungen aufhören; knoten: Suchbudget; zufaellig: Ziffern zufällig probieren;
 * verbot: [zelle, wert] darf nicht vorkommen (für den Eindeutigkeits-Test).
 */
export function loesen(m, werte, { grenze = 2, knoten = 200000, zufaellig = false, verbot = null } = {}) {
  const ctx = { anzahl: 0, loesung: null, knoten: 0, abgebrochen: false };
  const s = anfang(m, werte);
  if (!s) return ctx;
  if (verbot) { s.dom[verbot[0]] &= ~bit(verbot[1]); if (!s.dom[verbot[0]]) return ctx; }
  const suche = (dom, val) => {
    if (!propagieren(m, dom, val)) return;
    let best = -1, bestZahl = 99;
    for (const i of m.aktiv) {
      if (val[i]) continue;
      const z = anzahlBits(dom[i]);
      if (z < bestZahl) { bestZahl = z; best = i; if (z === 2) break; }
    }
    if (best < 0) {
      ctx.anzahl++;
      if (!ctx.loesung) ctx.loesung = Array.from(val);
      return;
    }
    if (++ctx.knoten > knoten) { ctx.abgebrochen = true; return; }
    const ziffern = [];
    for (let w = 1; w <= m.n; w++) if (dom[best] & bit(w)) ziffern.push(w);
    if (zufaellig) mischen(ziffern);
    for (const w of ziffern) {
      const d2 = dom.slice(), v2 = val.slice();
      if (setze(m, d2, v2, best, w)) suche(d2, v2);
      if (ctx.anzahl >= grenze || ctx.abgebrochen) return;
    }
  };
  suche(s.dom, s.val);
  return ctx;
}

/** Ist das Rätsel nur mit Einzelschritten (ohne Raten) lösbar? */
export function logischLoesbar(m, werte) {
  const s = anfang(m, werte);
  if (!s || !propagieren(m, s.dom, s.val)) return false;
  return m.aktiv.every((i) => s.val[i]);
}

/** Kandidaten jeder Zelle nach einfacher Ausschlussrechnung (für Hinweise). */
export function kandidaten(m, werte) {
  const s = anfang(m, werte);
  if (!s) return null;
  propagieren(m, s.dom, s.val);
  return s;
}

// ---------- Prüfen ----------
/** Prüft eine vollständige Belegung gegen alle Regeln des Rätsels. */
export function gueltigeLoesung(p, werte) {
  const m = modell(p);
  for (const i of m.aktiv) if (!(werte[i] >= 1 && werte[i] <= m.n)) return false;
  for (const u of m.units) {
    const s = new Set(u.map((i) => werte[i]));
    if (s.size !== m.n) return false;
  }
  for (const k of m.kaefige) {
    if (k.z.reduce((a, i) => a + werte[i], 0) !== k.s) return false;
    if (new Set(k.z.map((i) => werte[i])).size !== k.z.length) return false;
  }
  for (const [a, b, t] of p.rel || []) if (!erfuellt(t, werte[a], werte[b])) return false;
  if (p.par) for (const i of m.aktiv) {
    if (p.par[i] === 1 && werte[i] % 2) return false;
    if (p.par[i] === 2 && werte[i] % 2 === 0) return false;
  }
  return true;
}

/** Zellen, die mit einer anderen Eingabe derselben Einheit/Käfig kollidieren. */
export function konflikte(p, werte) {
  const v = variante(p.v);
  const units = einheiten(v, p.regionen);
  const k = (p.kaefige || []).map((x) => x.z);
  const fehler = new Set();
  for (const u of [...units, ...k]) {
    const gesehen = new Map();
    for (const i of u) {
      const w = werte[i];
      if (!w) continue;
      if (gesehen.has(w)) { fehler.add(i); fehler.add(gesehen.get(w)); } else gesehen.set(w, i);
    }
  }
  for (const [a, b, t] of p.rel || []) {
    if (werte[a] && werte[b] && !erfuellt(t, werte[a], werte[b])) { fehler.add(a); fehler.add(b); }
  }
  if (p.par) p.par.forEach((q, i) => {
    if (werte[i] && ((q === 1 && werte[i] % 2) || (q === 2 && werte[i] % 2 === 0))) fehler.add(i);
  });
  for (const kf of p.kaefige || []) {
    const ws = kf.z.map((i) => werte[i]);
    const summe = ws.reduce((a, b) => a + (b || 0), 0);
    if (ws.every(Boolean) ? summe !== kf.s : summe >= kf.s) kf.z.forEach((i) => werte[i] && fehler.add(i));
  }
  return fehler;
}

// ---------- Erzeugung ----------

function nachbarn(i, cols, rows) {
  const r = Math.floor(i / cols), c = i % cols;
  const out = [];
  if (c + 1 < cols) out.push(i + 1);
  if (r + 1 < rows) out.push(i + cols);
  if (c > 0) out.push(i - 1);
  if (r > 0) out.push(i - cols);
  return out;
}

/** Teilt das Raster in Käfige auf (Ziffern innerhalb eines Käfigs verschieden). */
function killerKaefige(loesung, regionen, stufe) {
  const cols = 9, rows = 9;
  const groessen = { leicht: [2, 2, 2, 3, 3], mittel: [2, 2, 3, 3, 4], schwer: [2, 3, 3, 4, 4, 5], experte: [3, 3, 4, 4, 5] }[stufe];
  const frei = new Set(Array.from({ length: 81 }, (_, i) => i));
  const kaefige = [];
  const reihenfolge = mischen(Array.from({ length: 81 }, (_, i) => i));
  for (const start of reihenfolge) {
    if (!frei.has(start)) continue;
    const ziel = groessen[zufall(groessen.length)];
    const z = [start];
    frei.delete(start);
    const ziffern = new Set([loesung[start]]);
    while (z.length < ziel) {
      const rand = [];
      for (const c of z) for (const nb of nachbarn(c, cols, rows)) if (frei.has(nb) && !ziffern.has(loesung[nb]) && !rand.includes(nb)) rand.push(nb);
      if (!rand.length) break;
      const nb = rand[zufall(rand.length)];
      z.push(nb); frei.delete(nb); ziffern.add(loesung[nb]);
    }
    kaefige.push(z);
  }
  // Einzelzellen möglichst an einen Nachbarkäfig hängen
  for (let ki = 0; ki < kaefige.length; ki++) {
    const z = kaefige[ki];
    if (z.length !== 1) continue;
    const c = z[0];
    const ziele = kaefige.map((k, j) => j).filter((j) => j !== ki && kaefige[j].length > 0 && kaefige[j].length < 6 &&
      kaefige[j].some((x) => nachbarn(c, cols, rows).includes(x)) && !kaefige[j].some((x) => loesung[x] === loesung[c]));
    if (ziele.length) { kaefige[ziele[zufall(ziele.length)]].push(c); kaefige[ki] = []; }
  }
  return kaefige.filter((k) => k.length).map((z) => ({ z: z.sort((a, b) => a - b), s: z.reduce((a, i) => a + loesung[i], 0) }));
}

function beziehungen(v, loesung, regionen) {
  const rel = [];
  for (let i = 0; i < 81; i++) {
    for (const j of [i + 1, i + 9]) {
      if (j === i + 1 && i % 9 === 8) continue;
      if (j >= 81) continue;
      const a = loesung[i], b = loesung[j];
      if (v.groesser) {
        if (regionen[i] !== regionen[j]) continue;
        rel.push(a < b ? [i, j, '<'] : [j, i, '<']);
      } else if (v.kropki) {
        if (a === 2 * b || b === 2 * a) rel.push([i, j, 's']);
        else if (Math.abs(a - b) === 1) rel.push([i, j, 'w']);
        else rel.push([i, j, 'o']);
      }
    }
  }
  return rel;
}

/**
 * Erzeugt ein Rätsel mit genau einer Lösung.
 * Rückgabe: { v, s, regionen, kaefige?, rel?, par?, vorgaben, loesung }
 */
export function erzeugen(vid, stufe = 'mittel', { zeitBudget = 20000 } = {}) {
  const v = variante(vid);
  const sIdx = Math.max(0, STUFEN.findIndex((s) => s.id === stufe));
  const t0 = Date.now();
  for (let versuch = 0; versuch < 30; versuch++) {
    const regionen = v.chaos ? chaosRegionen() : standardRegionen(v);
    const p = { v: v.id, s: STUFEN[sIdx].id, regionen };
    const m0 = modell(p);
    // Zufällige vollständige Lösung
    const leer = new Array(m0.zahl).fill(0);
    let voll = loesen(m0, leer, { grenze: 1, knoten: v.samurai || v.n === 16 ? 20000 : 4000, zufaellig: true }).loesung;
    if (!voll && !v.chaos && !v.samurai) voll = zufallsLoesungSchnell(m0);
    if (!voll) continue;
    if (v.killer) p.kaefige = killerKaefige(voll, regionen, p.s);
    if (v.groesser || v.kropki) p.rel = beziehungen(v, voll, regionen);
    if (v.paritaet) {
      p.par = new Array(81).fill(0);
      const anteil = [0.5, 0.45, 0.4, 0.38][sIdx];
      for (const i of mischen(Array.from({ length: 81 }, (_, i) => i)).slice(0, Math.round(81 * anteil))) p.par[i] = voll[i] % 2 ? 2 : 1;
    }
    const m = modell(p);
    const werte = voll.slice();
    const aktiv = m.aktiv.length;
    const ziel = sIdx < 3 ? Math.round(aktiv * v.anteil[sIdx]) : 0;
    const nurLogik = sIdx < 2;
    // Grenze für den Eindeutigkeitstest; große Raster bekommen weniger Suchbudget je Versuch.
    const budget = v.n === 16 ? 1500 : v.samurai ? 3000 : 6000;
    let anzahl = aktiv;
    // Paritäts-Zellen zuerst leeren, damit die Markierungen wirklich gebraucht werden.
    const reihenfolge = mischen(m.aktiv.slice());
    if (p.par) reihenfolge.sort((a, b) => (p.par[b] ? 1 : 0) - (p.par[a] ? 1 : 0));
    for (const i of reihenfolge) {
      if (anzahl <= ziel) break;
      if (Date.now() - t0 > zeitBudget && sIdx >= 2) break;
      const w = werte[i];
      werte[i] = 0;
      let ok;
      if (nurLogik) ok = logischLoesbar(m, werte);
      else {
        const r = loesen(m, werte, { grenze: 1, knoten: budget, verbot: [i, w] });
        ok = r.anzahl === 0 && !r.abgebrochen;
      }
      if (ok) anzahl--;
      else werte[i] = w;
    }
    // Größer/Kleiner (Experte): überflüssige Zeichen weglassen, solange die Lösung eindeutig bleibt.
    if (v.groesser && sIdx === 3) {
      for (const r of mischen(p.rel.slice())) {
        if (p.rel.length <= 72) break;
        const ohne = p.rel.filter((x) => x !== r);
        const m2 = modell({ ...p, rel: ohne });
        const t = loesen(m2, werte, { grenze: 2, knoten: budget });
        if (t.anzahl === 1 && !t.abgebrochen) p.rel = ohne;
      }
    }
    // Experte soll spürbar schwerer sein als Schwer: nur annehmen, wenn ohne Raten nicht lösbar
    // (bei kleinen Rastern geht das nicht immer, dann bleibt es beim minimalen Rätsel).
    if (sIdx === 3 && v.n >= 9 && logischLoesbar(m, werte) && versuch < 4 && Date.now() - t0 < zeitBudget / 2) continue;
    p.vorgaben = werte;
    p.loesung = voll;
    return p;
  }
  throw new Error('Kein Rätsel gefunden');
}

/** Zufällige Lösung für Standard-Raster: Basismuster mit gemischten Zeilen, Spalten, Bändern und Ziffern. */
function zufallsLoesungSchnell(m) {
  const v = m.v, n = v.n, bh = v.bh, bb = v.bb;
  const muster = (r, c) => ((bb * (r % bh) + Math.floor(r / bh) + c) % n);
  const gruppenMischen = (anzahlGruppen, groesse) => {
    const g = mischen(Array.from({ length: anzahlGruppen }, (_, i) => i));
    return g.flatMap((gi) => mischen(Array.from({ length: groesse }, (_, i) => gi * groesse + i)));
  };
  for (let t = 0; t < 400; t++) {
    const zeilen = gruppenMischen(n / bh, bh);
    const spalten = gruppenMischen(n / bb, bb);
    const ziffern = mischen(Array.from({ length: n }, (_, i) => i + 1));
    const l = new Array(n * n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) l[r * n + c] = ziffern[muster(zeilen[r], spalten[c])];
    // Zusätzliche Einheiten (Diagonalen, Fenster) erfüllt das Muster selten: dann per Suche.
    if (m.units.every((u) => new Set(u.map((i) => l[i])).size === n)) return l;
    if (v.diagonalen || v.fenster) break;
  }
  const r = loesen(m, new Array(m.zahl).fill(0), { grenze: 1, knoten: 20000, zufaellig: true });
  return r.loesung;
}

// ---------- Hinweise ----------
/**
 * Sucht einen Hinweis: zuerst eine falsche Eingabe, sonst ein leeres Feld mit möglichst wenigen Kandidaten.
 * bevorzugt: Index der ausgewählten Zelle (wird genommen, wenn sie falsch oder leer ist).
 * Rückgabe { i, w, text } oder null, wenn nichts mehr zu tun ist.
 */
export function hinweisFinden(p, m, werte, bevorzugt = -1) {
  const L = p.loesung;
  const fehler = m.aktiv.filter((i) => werte[i] && werte[i] !== L[i]);
  if (fehler.length) {
    const i = fehler.includes(bevorzugt) ? bevorzugt : fehler[0];
    return { i, w: L[i], text: `Hier stand eine falsche Zahl. Richtig ist die ${zeichen(L[i])}.` };
  }
  const leer = m.aktiv.filter((i) => !werte[i]);
  if (!leer.length) return null;
  const kand = (i) => {
    let mask = m.start[i];
    for (const q of m.peers[i]) if (werte[q]) mask &= ~bit(werte[q]);
    return anzahlBits(mask);
  };
  let i;
  if (leer.includes(bevorzugt)) i = bevorzugt;
  else {
    let best = Infinity;
    const liste = [];
    for (const j of leer) {
      const c = kand(j);
      if (c < best) { best = c; liste.length = 0; }
      if (c === best) liste.push(j);
    }
    i = liste[zufall(liste.length)];
  }
  const text = kand(i) === 1 ? `In dieses Feld passt nur noch die ${zeichen(L[i])}.` : `Hier gehört die ${zeichen(L[i])} hin.`;
  return { i, w: L[i], text };
}

/** Prüft, ob ein übertragenes Rätsel in sich stimmig ist (für den Online-Server). */
export function raetselPruefen(p) {
  if (!p || typeof p !== 'object') return false;
  const v = VARIANTEN.find((x) => x.id === p.v);
  if (!v || !STUFEN.some((s) => s.id === p.s)) return false;
  const { rows, cols } = rasterMasse(v);
  const zahl = rows * cols;
  const ganz = (a, lo, hi) => Array.isArray(a) && a.length === zahl && a.every((x) => Number.isInteger(x) && x >= lo && x <= hi);
  if (!ganz(p.regionen, -1, 255) || !ganz(p.vorgaben, 0, v.n) || !ganz(p.loesung, 0, v.n)) return false;
  // Regionen: gleiche aktive Zellen wie das Standardraster, jede Region mit n Zellen
  const std = standardRegionen(v);
  if (p.regionen.some((g, i) => (g < 0) !== (std[i] < 0))) return false;
  const groesse = new Map();
  p.regionen.forEach((g) => g >= 0 && groesse.set(g, (groesse.get(g) || 0) + 1));
  if ([...groesse.values()].some((x) => x !== v.n)) return false;
  if (!v.chaos && p.regionen.some((g, i) => g !== std[i])) return false;
  if (v.killer) {
    if (!Array.isArray(p.kaefige) || p.kaefige.length > zahl) return false;
    const gesehen = new Set();
    for (const k of p.kaefige) {
      if (!k || !Array.isArray(k.z) || !k.z.length || k.z.length > 9 || !Number.isInteger(k.s)) return false;
      for (const i of k.z) { if (!Number.isInteger(i) || p.regionen[i] < 0 || gesehen.has(i)) return false; gesehen.add(i); }
    }
  } else if (p.kaefige) return false;
  if (v.groesser || v.kropki) {
    if (!Array.isArray(p.rel) || p.rel.length > 2 * zahl) return false;
    for (const r of p.rel) {
      if (!Array.isArray(r) || r.length !== 3) return false;
      const [a, b, t] = r;
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= zahl || b >= zahl) return false;
      if (!(v.groesser ? ['<'] : ['w', 's', 'o']).includes(t)) return false;
      const d = Math.abs(a - b);
      if (d !== 1 && d !== cols) return false;
    }
  } else if (p.rel) return false;
  if (v.paritaet) { if (!ganz(p.par, 0, 2)) return false; } else if (p.par) return false;
  const m = modell(p);
  for (const i of m.aktiv) if (p.vorgaben[i] && p.vorgaben[i] !== p.loesung[i]) return false;
  return gueltigeLoesung(p, p.loesung);
}
