// Ansturm: Darstellung (Pseudo-3D auf Canvas), Steuerung, Lager-Menü und Speichern.
import * as A from './ansturm-logic.js?v=mxrj86u6';

const KEY = 'integrale.ansturm';
const $ = (id) => document.getElementById(id);
const el = {
  buehne: $('as-buehne'), canvas: $('as-canvas'),
  hud: $('as-hud'), level: $('as-level'), weg: $('as-weg'), wegZiel: $('as-weg-ziel'), beute: $('as-beute'),
  pauseKnopf: $('as-pause-knopf'), boss: $('as-boss'), bossBalken: $('as-boss-balken'), bossWert: $('as-boss-wert'),
  werte: $('as-werte'), tipp: $('as-tipp'),
  lager: $('as-lager'), muenzen: $('as-muenzen'), waffeName: $('as-waffe-name'), los: $('as-los'), losText: $('as-los-text'), losInfo: $('as-los-info'),
  upgrades: $('as-upgrades'), waffen: $('as-waffen'), kiste: $('as-kiste'), auto: $('as-auto'), skins: $('as-skins'), statistik: $('as-statistik'),
  ende: $('as-ende'), endeTitel: $('as-ende-titel'), endeUnter: $('as-ende-unter'), rechnung: $('as-rechnung'), endeMuenzen: $('as-ende-muenzen'),
  endeLager: $('as-ende-lager'), endeWeiter: $('as-ende-weiter'),
  pause: $('as-pause'), pauseWeiter: $('as-pause-weiter'), ton: $('as-ton'), aufgeben: $('as-aufgeben'),
};
let ctx = el.canvas.getContext('2d'); // wird für Vorschaubilder kurz umgehängt

// ---------- Profil ----------
function laden() {
  const p = A.neuesProfil();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') {
      if (Number.isInteger(s.level) && s.level >= 1) p.level = s.level;
      if (Number.isFinite(s.muenzen) && s.muenzen >= 0) p.muenzen = Math.floor(s.muenzen);
      if (s.upg) for (const k of Object.keys(p.upg)) if (Number.isInteger(s.upg[k])) p.upg[k] = Math.max(0, Math.min(A.UPGRADES[k].max, s.upg[k]));
      if (Array.isArray(s.waffen)) p.waffen = Array.from({ length: A.WAFFEN_PLAETZE }, (_, i) => (Number.isInteger(s.waffen[i]) && s.waffen[i] >= 1 ? Math.min(A.MAX_WAFFE, s.waffen[i]) : null));
      if (!p.waffen.some((w) => w)) p.waffen[0] = 1;
      if (Number.isInteger(s.kisten)) p.kisten = s.kisten;
      if (Array.isArray(s.skins)) p.skins = [...new Set(['blau', ...s.skins.filter((x) => A.SKINS.some((k) => k.id === x))])];
      if (p.skins.includes(s.skin)) p.skin = s.skin;
      if (s.stat) Object.assign(p.stat, s.stat);
      if (typeof s.ton === 'boolean') p.ton = s.ton;
    }
  } catch {
    /* kaputter Speicherstand: neu anfangen */
  }
  return p;
}
const profil = laden();
const speichern = () => localStorage.setItem(KEY, JSON.stringify(profil));
const skin = () => A.SKINS.find((k) => k.id === profil.skin) || A.SKINS[0];

// ---------- Ton ----------
let audio, rauschen;
function audioCtx() {
  if (!profil.ton) return null;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    return audio;
  } catch {
    return null;
  }
}
function ton(freq, dauer, laut = 0.06, typ = 'triangle', start = 0, ende = null) {
  const a = audioCtx();
  if (!a) return;
  const t = a.currentTime + start;
  const o = a.createOscillator(), g = a.createGain();
  o.type = typ;
  o.frequency.setValueAtTime(freq, t);
  if (ende) o.frequency.exponentialRampToValueAtTime(ende, t + dauer);
  g.gain.setValueAtTime(laut, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dauer + 0.02);
}
function knall(laut = 0.12, dauer = 0.25, hoch = 900) {
  const a = audioCtx();
  if (!a) return;
  if (!rauschen) {
    rauschen = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate);
    const d = rauschen.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const q = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  q.buffer = rauschen;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(hoch, a.currentTime);
  f.frequency.exponentialRampToValueAtTime(80, a.currentTime + dauer);
  g.gain.setValueAtTime(laut, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dauer);
  q.connect(f).connect(g).connect(a.destination);
  q.start();
  q.stop(a.currentTime + dauer);
}
const klang = {
  gut: () => [523, 659, 784].forEach((f, i) => ton(f, 0.18, 0.07, 'triangle', i * 0.05)),
  schlecht: () => ton(330, 0.35, 0.08, 'sawtooth', 0, 110),
  treffer: () => ton(1400 + Math.random() * 400, 0.04, 0.015, 'square'),
  platzen: () => { knall(0.14, 0.35, 1400); ton(180, 0.25, 0.06, 'sine', 0, 60); },
  muenze: () => { ton(988, 0.08, 0.05, 'square'); ton(1319, 0.2, 0.05, 'square', 0.07); },
  autsch: () => { knall(0.1, 0.18, 500); ton(140, 0.2, 0.08, 'square', 0, 70); },
  sieg: () => [523, 659, 784, 1047, 1319].forEach((f, i) => ton(f, 0.3, 0.07, 'triangle', i * 0.09)),
  verloren: () => [392, 330, 262, 196].forEach((f, i) => ton(f, 0.35, 0.07, 'sine', i * 0.15)),
  zone: (k) => ton(440 * Math.pow(2, k / 12), 0.15, 0.06, 'triangle'),
};
let letzterTreffer = 0, letzterTod = 0;

// ---------- Leinwand und Projektion ----------
const W = 4;          // halbe Brückenbreite in Metern
const D0 = 7.5;       // Abstand Kamera zur Truppe
let cw = 1, ch = 1, F = 1, yH = 1, camH = 6, camZ = 0, camX = 0;
function groesse() {
  const r = el.buehne.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  el.canvas.width = Math.round(r.width * dpr);
  el.canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cw = r.width; ch = r.height;
  F = (0.47 * cw * D0) / W;
  yH = ch * 0.26;
  camH = ((0.8 * ch - yH) * D0) / F;
}
new ResizeObserver(groesse).observe(el.buehne);
groesse();

/** Weltpunkt (x in Spurbreiten −1…1, y Höhe in m, z Strecke in m) → Bildschirm. */
function P(xl, y, z) {
  const d = z - camZ;
  if (d < 0.35) return null;
  const k = F / d;
  return { x: cw / 2 + (xl * W - camX) * k, y: yH + (camH - y) * k, k, d };
}

// ---------- Zustand ----------
let modus = 'lager';     // lager | lauf | pause | ende
let s = A.neueRunde(profil, profil.level);
let zeit = 0, acc = 0, wackeln = 0, endeTimer = 0;
const kugeln = [], partikel = [], popups = [];
let schussTakt = 0;
const blitzOffsets = new Map();

// Formation: Sonnenblumen-Muster, ruhig nachgezogen.
const GA = Math.PI * (3 - Math.sqrt(5));
const MAX_FIG = 90;
const formation = Array.from({ length: MAX_FIG }, () => ({ x: 0, z: 0, blitz: 0 }));
function formationZiel(i, nd, R) {
  const r = R * Math.sqrt((i + 0.5) / nd);
  const a = i * GA;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r * W * 0.75 };
}

// ---------- Hilfen ----------
const fmt = (n) => {
  n = Math.max(0, Math.ceil(n - 1e-9));
  if (n < 10000) return String(n);
  if (n < 1e6) return (n / 1000).toFixed(n < 1e5 ? 1 : 0).replace('.', ',') + 'k';
  return (n / 1e6).toFixed(1).replace('.', ',') + 'M';
};
const fmtGeld = (n) => Math.floor(n).toLocaleString('de-DE');
const zahl = (v, st = 1) => String(Math.round(v * 10 ** st) / 10 ** st).replace('.', ',');

function text(t, x, y, groesse, farbe = '#fff', rand = '#1d2440', ausr = 'center') {
  ctx.font = `900 ${groesse}px ui-rounded, "SF Pro Rounded", Nunito, "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = ausr;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, groesse * 0.2);
  ctx.strokeStyle = rand;
  ctx.strokeText(t, x, y);
  ctx.fillStyle = farbe;
  ctx.fillText(t, x, y);
}
function pille(t, x, y, groesse, farbe) {
  ctx.font = `900 ${groesse}px ui-rounded, "SF Pro Rounded", Nunito, "Segoe UI", system-ui, sans-serif`;
  const b = ctx.measureText(t).width + groesse * 0.9;
  const h = groesse * 1.35;
  ctx.fillStyle = '#0005';
  rundRect(x - b / 2, y - h / 2 + groesse * 0.12, b, h, h / 2);
  ctx.fill();
  ctx.fillStyle = farbe;
  rundRect(x - b / 2, y - h / 2, b, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = Math.max(1.5, groesse * 0.12);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(t, x, y + groesse * 0.04);
}
function rundRect(x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function quad(a, b, c, d) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath();
}
const SICHT = 95;
const nebel = (d) => Math.max(0, Math.min(1, (SICHT - d) / 30));

// ---------- Figuren ----------
/** Soldat von hinten (eigene Truppe) oder Gegner von vorne. (x,y) = Füße, k = Pixel je Meter. */
function figur(x, y, k, farbe, dunkel, vorne, phase, waffeFarbe, blitz, gross = 1) {
  const s = k * gross;
  if (s < 1.2) return;
  const bein = Math.sin(phase) * 0.09 * s;
  // Schatten
  ctx.fillStyle = '#0003';
  ctx.beginPath();
  ctx.ellipse(x, y, 0.3 * s, 0.09 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Beine
  ctx.fillStyle = dunkel;
  rundRect(x - 0.17 * s, y - 0.36 * s + bein, 0.13 * s, 0.36 * s - bein, 0.05 * s); ctx.fill();
  rundRect(x + 0.04 * s, y - 0.36 * s - bein, 0.13 * s, 0.36 * s + bein, 0.05 * s); ctx.fill();
  // Körper
  const g = ctx.createLinearGradient(x - 0.25 * s, 0, x + 0.25 * s, 0);
  g.addColorStop(0, farbe); g.addColorStop(1, dunkel);
  ctx.fillStyle = g;
  rundRect(x - 0.25 * s, y - 0.82 * s, 0.5 * s, 0.5 * s, 0.16 * s); ctx.fill();
  // Kopf
  ctx.fillStyle = vorne ? farbe : dunkel;
  ctx.beginPath(); ctx.arc(x, y - 0.98 * s, 0.2 * s, 0, Math.PI * 2); ctx.fill();
  if (vorne) {
    // Böse Augen
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x - 0.075 * s, y - 0.99 * s, 0.055 * s, 0, 7); ctx.arc(x + 0.075 * s, y - 0.99 * s, 0.055 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#1d2440';
    ctx.beginPath(); ctx.arc(x - 0.07 * s, y - 0.985 * s, 0.028 * s, 0, 7); ctx.arc(x + 0.07 * s, y - 0.985 * s, 0.028 * s, 0, 7); ctx.fill();
    if (s > 10) {
      ctx.strokeStyle = '#1d2440'; ctx.lineWidth = 0.03 * s;
      ctx.beginPath();
      ctx.moveTo(x - 0.14 * s, y - 1.07 * s); ctx.lineTo(x - 0.02 * s, y - 1.04 * s);
      ctx.moveTo(x + 0.14 * s, y - 1.07 * s); ctx.lineTo(x + 0.02 * s, y - 1.04 * s);
      ctx.stroke();
    }
  } else {
    // Helmrand
    ctx.fillStyle = farbe;
    ctx.beginPath(); ctx.ellipse(x, y - 0.93 * s, 0.22 * s, 0.07 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Waffe über der rechten Schulter nach vorne
    ctx.fillStyle = '#2b3245';
    rundRect(x + 0.16 * s, y - 1.18 * s, 0.1 * s, 0.5 * s, 0.03 * s); ctx.fill();
    ctx.fillStyle = waffeFarbe;
    rundRect(x + 0.16 * s, y - 1.24 * s, 0.1 * s, 0.1 * s, 0.03 * s); ctx.fill();
    if (blitz) {
      ctx.fillStyle = '#fff6b0';
      ctx.beginPath(); ctx.arc(x + 0.21 * s, y - 1.3 * s, 0.13 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffb703';
      ctx.beginPath(); ctx.arc(x + 0.21 * s, y - 1.3 * s, 0.07 * s, 0, 7); ctx.fill();
    }
  }
}

// ---------- Szene ----------
const wolken = Array.from({ length: 6 }, (_, i) => ({ x: (i * 0.37) % 1, y: 0.04 + ((i * 0.53) % 1) * 0.16, s: 0.6 + ((i * 0.71) % 1) * 0.7 }));

function himmelUndWasser() {
  const g = ctx.createLinearGradient(0, 0, 0, yH);
  g.addColorStop(0, '#3fa9ff'); g.addColorStop(1, '#bfe9ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, yH + 1);
  // Sonne
  ctx.fillStyle = '#fff7c2';
  ctx.beginPath(); ctx.arc(cw * 0.8, yH * 0.35, Math.min(cw, ch) * 0.06, 0, 7); ctx.fill();
  // Wolken
  ctx.fillStyle = '#ffffffd9';
  for (const w of wolken) {
    const x = (((w.x + zeit * 0.004 * w.s) % 1.3) - 0.15) * cw, y = w.y * ch, r = 18 * w.s * (cw / 400);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.6, r * 0.6, 0, 0, 7);
    ctx.ellipse(x - r * 0.7, y + r * 0.1, r * 0.8, r * 0.45, 0, 0, 7);
    ctx.ellipse(x + r * 0.6, y - r * 0.15, r, r * 0.55, 0, 0, 7);
    ctx.fill();
  }
  // Inseln am Horizont
  ctx.fillStyle = '#5cc98a';
  for (const [px, b, h] of [[0.08, 0.16, 0.03], [0.3, 0.1, 0.02], [0.86, 0.2, 0.035]]) {
    ctx.beginPath();
    ctx.ellipse(px * cw - camX * 2, yH + 1, b * cw, h * ch, 0, Math.PI, 0);
    ctx.fill();
  }
  // Wasser
  const wg = ctx.createLinearGradient(0, yH, 0, ch);
  wg.addColorStop(0, '#5fd4e6'); wg.addColorStop(1, '#1590c9');
  ctx.fillStyle = wg;
  ctx.fillRect(0, yH, cw, ch - yH);
  // Wellen
  ctx.strokeStyle = '#ffffff55';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    const z = camZ + 6 + ((i * 9 - (camZ % 9) + 900) % 126);
    for (const seite of [-1, 1]) {
      const p = P(seite * (1.6 + ((i * 0.37) % 1) * 2.5), -1.2, z);
      if (!p) continue;
      ctx.beginPath();
      ctx.moveTo(p.x - p.k * 0.8, p.y);
      ctx.quadraticCurveTo(p.x, p.y - p.k * 0.25, p.x + p.k * 0.8, p.y);
      ctx.stroke();
    }
  }
}

const ZONEN_FARBEN = ['#ffe066', '#ffd23f', '#ffb347', '#ff9a3c', '#ff7a59', '#ff5d8f', '#ef4fbf', '#c26bff', '#8b7bff', '#5f8bff'];

function bruecke() {
  const z0 = Math.floor((camZ + 0.4) / 4) * 4;
  const zMax = camZ + 125;
  // Seitenwand (unter der Fahrbahn)
  for (const seite of [-1, 1]) {
    const a = P(seite * 1.1, 0, camZ + 0.5), b = P(seite * 1.1, 0, zMax), c = P(seite * 1.1, -1.4, zMax), d = P(seite * 1.1, -1.4, camZ + 0.5);
    if (a && b && c && d) {
      ctx.fillStyle = '#d0663b';
      quad(a, b, c, d); ctx.fill();
    }
  }
  // Pfeiler im Wasser
  for (let z = Math.floor(camZ / 24) * 24 + 24; z < zMax; z += 24) {
    for (const seite of [-1, 1]) {
      const a = P(seite * 0.95, -1.4, z), b = P(seite * 0.7, -6, z);
      if (!a || !b) continue;
      ctx.fillStyle = '#b5532d';
      ctx.fillRect(Math.min(a.x, b.x) - a.k * 0.4, a.y, a.k * 0.8, b.y - a.y);
    }
  }
  // Fahrbahn in Platten
  for (let z = z0, i = Math.round(z0 / 4); z < zMax; z += 4, i++) {
    const za = Math.max(z, camZ + 0.4), zb = z + 4;
    const a = P(-1.1, 0, za), b = P(1.1, 0, za), c = P(1.1, 0, zb), d = P(-1.1, 0, zb);
    if (!a || !c) continue;
    let farbe = i % 2 ? '#ffe2b0' : '#ffd596';
    if (s.zone && z >= s.zEnde) {
      const k = Math.max(0, Math.min(9, Math.floor((z - s.zEnde - 3) / 6)));
      farbe = z < s.zEnde + 3 ? '#fff' : ZONEN_FARBEN[k] + (i % 2 ? 'cc' : 'ff');
    }
    ctx.fillStyle = farbe;
    quad(a, b, c, d); ctx.fill();
    // Mittelstreifen
    if (i % 2 === 0 && z < s.zEnde) {
      const m1 = P(-0.02, 0, za), m2 = P(0.02, 0, za), m3 = P(0.02, 0, zb - 1.5), m4 = P(-0.02, 0, zb - 1.5);
      if (m1 && m3) { ctx.fillStyle = '#ffffffb0'; quad(m1, m2, m3, m4); ctx.fill(); }
    }
    // Bordsteine rot/weiß
    for (const seite of [-1, 1]) {
      const e1 = P(seite * 1.1, 0, za), e2 = P(seite * 1.1, 0.3, za), e3 = P(seite * 1.1, 0.3, zb), e4 = P(seite * 1.1, 0, zb);
      const f1 = P(seite * 1.0, 0.3, za), f2 = P(seite * 1.0, 0.3, zb);
      if (!e1 || !e3) continue;
      ctx.fillStyle = i % 2 ? '#ff3b4f' : '#ffffff';
      quad(e2, e3, f2, f1); ctx.fill();
      ctx.fillStyle = i % 2 ? '#c41730' : '#d8dde8';
      quad(e1, e2, e3, e4); ctx.fill();
    }
  }
  // Ziellinie
  const zl = s.zEnde;
  if (zl > camZ + 0.5 && zl < zMax) {
    const n = 12;
    for (let j = 0; j < n; j++) {
      for (let r = 0; r < 2; r++) {
        const a = P(-1 + (2 * j) / n, 0.01, zl + r * 0.8), b = P(-1 + (2 * (j + 1)) / n, 0.01, zl + r * 0.8);
        const c = P(-1 + (2 * (j + 1)) / n, 0.01, zl + (r + 1) * 0.8), d = P(-1 + (2 * j) / n, 0.01, zl + (r + 1) * 0.8);
        if (!a || !c) continue;
        ctx.fillStyle = (j + r) % 2 ? '#1d2440' : '#fff';
        quad(a, b, c, d); ctx.fill();
      }
    }
  }
  // Dunst am Horizont
  const g = ctx.createLinearGradient(0, yH - 2, 0, yH + ch * 0.06);
  g.addColorStop(0, '#bfe9ff'); g.addColorStop(1, '#bfe9ff00');
  ctx.fillStyle = g;
  ctx.fillRect(0, yH - 2, cw, ch * 0.06 + 2);
}

// ---------- Objekte ----------
function zeichneTor(t) {
  const p0 = P(0, 0, t.z);
  if (!p0) return;
  ctx.globalAlpha = nebel(p0.d);
  for (let i = 0; i < 2; i++) {
    const sei = t.seiten[i];
    const gut = A.torGut(sei);
    const genommen = t.genommen === i;
    const x0 = sei.x0 + 0.04, x1 = sei.x1 - 0.04;
    const a = P(x0, 0, t.z), b = P(x1, 0, t.z), c = P(x1, 2.7, t.z), d = P(x0, 2.7, t.z);
    const farbe = gut ? (sei.stat === 'truppe' ? '#2f8bff' : '#14c8a0') : '#ff3b4f';
    if (genommen) ctx.fillStyle = farbe + '22';
    else {
      const g = ctx.createLinearGradient(0, d.y, 0, a.y);
      g.addColorStop(0, farbe + 'e0'); g.addColorStop(1, farbe + '80');
      ctx.fillStyle = g;
    }
    quad(a, b, c, d); ctx.fill();
    // Rahmen oben
    ctx.fillStyle = farbe;
    const r1 = P(x0, 2.45, t.z), r2 = P(x1, 2.45, t.z);
    quad(r1, r2, c, d); ctx.fill();
    // Pfosten
    ctx.lineWidth = Math.max(2, 0.12 * a.k);
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(d.x, d.y); ctx.moveTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    if (genommen) continue;
    const m = P((x0 + x1) / 2, 1.3, t.z);
    const gr = Math.max(10, Math.min(120, 0.95 * m.k));
    if (sei.stat !== 'truppe') text(A.STAT_NAMEN[sei.stat].toUpperCase(), m.x, m.y - gr * 0.72, gr * 0.36, '#fff', '#1d2440');
    text(A.torText(sei), m.x, m.y + (sei.stat !== 'truppe' ? gr * 0.12 : 0), gr, '#fff', gut ? '#123a8a' : '#7a0716');
    if (sei.beschiessbar) {
      const q = P((x0 + x1) / 2, 2.58, t.z);
      const gq = Math.max(8, 0.32 * q.k);
      text('⌖', q.x - gq * 1.4, q.y, gq, '#fff', '#1d2440');
      // Fortschritt bis zum nächsten +1
      const bw = (x1 - x0) * W * q.k * 0.45;
      ctx.fillStyle = '#0006';
      rundRect(q.x - bw / 2, q.y - gq * 0.22, bw, gq * 0.44, gq * 0.22); ctx.fill();
      ctx.fillStyle = '#ffe066';
      const anteil = sei.wert >= sei.grenze ? 1 : Math.min(1, sei.acc / sei.schritt);
      rundRect(q.x - bw / 2, q.y - gq * 0.22, bw * anteil, gq * 0.44, gq * 0.22); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function beuteIcon(art, x, y, r) {
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.15);
  ctx.strokeStyle = { waffe: '#c26bff', truppe: '#2f8bff', muenzen: '#e0a100', feuer: '#ff7a1a' }[art];
  ctx.stroke();
  if (art === 'muenzen') {
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, 7); ctx.fill();
    ctx.fillStyle = '#d99a0b'; ctx.beginPath(); ctx.arc(x, y, r * 0.32, 0, 7); ctx.fill();
  } else if (art === 'truppe') {
    figur(x, y + r * 0.62, r * 1.05, skin().farbe, skin().dunkel, false, 0, '#9be7ff', false);
  } else if (art === 'feuer') {
    ctx.fillStyle = '#ff9a1a';
    ctx.beginPath();
    ctx.moveTo(x + r * 0.15, y - r * 0.7); ctx.lineTo(x - r * 0.4, y + r * 0.1); ctx.lineTo(x - r * 0.02, y + r * 0.1);
    ctx.lineTo(x - r * 0.15, y + r * 0.7); ctx.lineTo(x + r * 0.4, y - r * 0.12); ctx.lineTo(x + r * 0.02, y - r * 0.12);
    ctx.closePath(); ctx.fill();
  } else {
    text('W+', x, y + r * 0.05, r * 0.85, '#c26bff', '#fff');
  }
}

function zeichneBlock(b) {
  const p = P(b.x, 0, b.z);
  if (!p) return;
  ctx.globalAlpha = nebel(p.d);
  const breite = b.w * W;
  const blitz = blitzOffsets.get(b) > zeit;
  if (b.form === 'fass') {
    const n = Math.max(1, Math.round(breite / 1.05));
    const bw = (breite / n) * 0.94, h = 1.35;
    for (let i = 0; i < n; i++) {
      const xc = b.x + ((-breite / 2 + (i + 0.5) * (breite / n)) / W);
      const u = P(xc, 0, b.z), o = P(xc, h, b.z);
      const w = bw * u.k;
      const g = ctx.createLinearGradient(u.x - w / 2, 0, u.x + w / 2, 0);
      g.addColorStop(0, blitz ? '#fff' : '#ff8f3a'); g.addColorStop(0.45, blitz ? '#ffe' : '#ffb067'); g.addColorStop(1, blitz ? '#fdd' : '#c2410c');
      ctx.fillStyle = g;
      ctx.fillRect(u.x - w / 2, o.y, w, u.y - o.y);
      ctx.fillStyle = '#7c2d12';
      for (const hh of [0.22, 0.68, 1.12]) {
        const r = P(xc, hh, b.z);
        ctx.fillRect(u.x - w / 2, r.y - 0.04 * u.k, w, 0.08 * u.k);
      }
      ctx.fillStyle = blitz ? '#fff' : '#ffa45c';
      ctx.beginPath(); ctx.ellipse(o.x, o.y, w / 2, w * 0.2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c2410c';
      ctx.beginPath(); ctx.ellipse(o.x, o.y, w * 0.32, w * 0.12, 0, 0, 7); ctx.fill();
    }
  } else {
    const h = 1.5, t = 1.4;
    const a = P(b.x - b.w / 2, 0, b.z), c = P(b.x + b.w / 2, h, b.z);
    const a2 = P(b.x - b.w / 2, h, b.z + t), c2 = P(b.x + b.w / 2, h, b.z + t);
    // Deckel
    ctx.fillStyle = blitz ? '#fff' : '#f2c27d';
    quad(P(b.x - b.w / 2, h, b.z), c, c2, a2); ctx.fill();
    // Vorderseite
    ctx.fillStyle = blitz ? '#fff' : '#d9a05b';
    ctx.fillRect(a.x, c.y, c.x - a.x, a.y - c.y);
    ctx.strokeStyle = '#a86b2d';
    ctx.lineWidth = Math.max(1, 0.08 * a.k);
    ctx.strokeRect(a.x, c.y, c.x - a.x, a.y - c.y);
    ctx.beginPath();
    for (let j = 1; j < 3; j++) { const yy = c.y + ((a.y - c.y) * j) / 3; ctx.moveTo(a.x, yy); ctx.lineTo(c.x, yy); }
    ctx.moveTo(a.x, c.y); ctx.lineTo(c.x, a.y);
    ctx.stroke();
  }
  const m = P(b.x, 0.75, b.z);
  const gr = Math.max(10, Math.min(110, 0.75 * m.k));
  text(fmt(b.leben), m.x, m.y, gr, '#fff', '#1d2440');
  const ic = P(b.x, 2.25, b.z);
  beuteIcon(b.beute, ic.x, ic.y + Math.sin(zeit * 4 + b.z) * 0.08 * ic.k, Math.max(7, 0.4 * ic.k));
  if (b.beute === 'truppe' || b.beute === 'muenzen') text(`+${b.wert}`, ic.x, ic.y - Math.max(7, 0.4 * ic.k) - Math.max(6, 0.3 * ic.k), Math.max(8, 0.32 * ic.k), '#fff', '#1d2440');
  ctx.globalAlpha = 1;
}

const gegnerPos = Array.from({ length: 60 }, (_, i) => formationZiel(i, 60, 1));
function zeichneGegner(g) {
  const p = P(g.x, 0, g.z);
  if (!p) return;
  ctx.globalAlpha = nebel(p.d);
  const nd = Math.min(g.m, 48);
  const R = g.r;
  const liste = [];
  for (let i = 0; i < nd; i++) {
    const o = gegnerPos[Math.floor((i * 60) / Math.max(nd, 1))];
    const f = Math.sqrt(nd / 60) || 1;
    liste.push({ x: g.x + (o.x * R) / f, z: g.z + ((o.z * R) / f) * 0.9, i });
  }
  liste.sort((a, b) => b.z - a.z);
  for (const e of liste) {
    const q = P(e.x, 0, e.z);
    if (!q) continue;
    figur(q.x, q.y, q.k * 0.95, '#ff4757', '#c0182c', true, zeit * 12 + e.i * 1.7, null, false);
  }
  const top = P(g.x, 1.9 + R * 0.6, g.z);
  if (top) pille(fmt(g.m), top.x, top.y, Math.max(10, Math.min(30, 0.42 * top.k)), '#e11d48');
  ctx.globalAlpha = 1;
}

function zeichneBoss(b) {
  const p = P(b.x, 0, b.z);
  if (!p) return;
  ctx.globalAlpha = nebel(p.d);
  const schlag = b.kontakt ? Math.abs(Math.sin(zeit * 7)) : 0;
  const k = p.k * 4.2;
  figur(p.x, p.y, k, '#ff4757', '#a3132a', true, zeit * 3, null, false, 1);
  // Hörner und Arme
  ctx.fillStyle = '#fff2d6';
  for (const s2 of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(p.x + s2 * 0.12 * k, p.y - 1.12 * k);
    ctx.lineTo(p.x + s2 * 0.28 * k, p.y - 1.38 * k);
    ctx.lineTo(p.x + s2 * 0.2 * k, p.y - 1.08 * k);
    ctx.fill();
  }
  ctx.fillStyle = '#c0182c';
  for (const s2 of [-1, 1]) {
    ctx.save();
    ctx.translate(p.x + s2 * 0.28 * k, p.y - 0.75 * k);
    ctx.rotate(s2 * (0.3 + schlag * 0.9));
    rundRect(-0.07 * k, 0, 0.14 * k, 0.45 * k, 0.06 * k); ctx.fill();
    ctx.restore();
  }
  const top = P(b.x, 5.9, b.z);
  if (top) pille(fmt(b.leben), top.x, top.y, Math.max(12, Math.min(34, 0.5 * top.k)), '#7f1d1d');
  ctx.globalAlpha = 1;
}

function zeichneZone() {
  for (let i = s.zone.length - 1; i >= 0; i--) {
    const b = s.zone[i];
    const p = P(0, 0, b.z);
    if (!p) continue;
    ctx.globalAlpha = nebel(p.d);
    const farbe = ZONEN_FARBEN[i];
    if (!b.weg) {
      const a = P(-1, 0, b.z), c = P(1, 1.2, b.z);
      const blitz = blitzOffsets.get(b) > zeit;
      ctx.fillStyle = blitz ? '#fff' : farbe;
      ctx.fillRect(a.x, c.y, c.x - a.x, a.y - c.y);
      ctx.fillStyle = '#0002';
      ctx.fillRect(a.x, a.y - (a.y - c.y) * 0.18, c.x - a.x, (a.y - c.y) * 0.18);
      const m = P(0, 0.6, b.z);
      const gr = Math.max(10, Math.min(90, 0.7 * m.k));
      text(`×${zahl(b.multi)}`, m.x - gr * 1.6, m.y, gr, '#fff', '#1d2440');
      text(fmt(b.leben), m.x + gr * 1.4, m.y, gr * 0.8, '#fff', '#1d2440');
    } else {
      const m = P(0, 0.05, b.z);
      text(`×${zahl(b.multi)}`, m.x, m.y, Math.max(8, 0.5 * m.k), farbe + 'cc', '#1d244066');
    }
    ctx.globalAlpha = 1;
  }
}

function zeichneTruppe() {
  const sk = skin();
  const wf = A.WAFFEN[s.waffe - 1].farbe;
  const nd = Math.min(s.n, MAX_FIG);
  const R = A.truppenRadius(s.n);
  const liste = [];
  for (let i = 0; i < nd; i++) {
    const f = formation[i];
    liste.push({ x: s.x + f.x, z: s.z + f.z, i, blitz: f.blitz > zeit });
  }
  liste.sort((a, b) => b.z - a.z);
  const lauf = modus === 'lauf' && (s.phase === 'lauf' || (s.phase === 'zone' && s.stopp <= 0));
  for (const e of liste) {
    const q = P(e.x, 0, e.z);
    if (!q) continue;
    figur(q.x, q.y, q.k * 0.95, sk.farbe, sk.dunkel, false, lauf ? zeit * 13 + e.i * 1.3 : 0, wf, e.blitz);
  }
  if (s.n > 0) {
    const top = P(s.x, 1.75, s.z + R * W * 0.75 + 0.5);
    if (top) pille(fmt(s.n), top.x, top.y, Math.max(14, Math.min(30, 0.5 * top.k)), '#1f6fe0');
  }
}

function zeichneKugeln() {
  ctx.lineCap = 'round';
  const wf = A.WAFFEN[s.waffe - 1].farbe;
  for (const k of kugeln) {
    const a = P(k.x, k.y, Math.max(k.z - 1.6, camZ + 0.5)), b = P(k.x, k.y, k.z);
    if (!a || !b) continue;
    ctx.strokeStyle = wf + '66';
    ctx.lineWidth = Math.max(3, 0.22 * b.k);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(1.2, 0.08 * b.k);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function zeichnePartikel() {
  for (const p of partikel) {
    const q = P(p.x, p.y, p.z);
    if (!q) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2.5));
    ctx.fillStyle = p.farbe;
    const r = Math.max(1, p.r * q.k);
    if (p.eckig) ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
    else { ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}

function zeichnePopups() {
  for (const p of popups) {
    const q = P(p.x, p.y, p.z);
    if (!q) continue;
    const t = 1 - p.life / p.dauer;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3));
    const gr = p.gross * (t < 0.15 ? 0.6 + t * 2.7 : 1);
    text(p.text, q.x, q.y, gr, p.farbe, p.rand || '#1d2440');
  }
  ctx.globalAlpha = 1;
}

function zeichne() {
  // Kamera
  camZ = s.z - D0 - (s.phase === 'boss' ? 2 : 0);
  camX += (s.x * W * 0.3 - camX) * 0.08;
  ctx.save();
  if (wackeln > 0) ctx.translate((Math.random() - 0.5) * wackeln * 14, (Math.random() - 0.5) * wackeln * 14);
  himmelUndWasser();
  bruecke();

  // Objekte von hinten nach vorne
  const objs = [];
  const zMax = camZ + SICHT;
  for (const t of s.tore) if (t.z > s.z - 1.5 && t.z < zMax) objs.push({ z: t.z, f: () => zeichneTor(t) });
  for (const b of s.bloecke) if (!b.weg && b.z > camZ && b.z < zMax) objs.push({ z: b.z, f: () => zeichneBlock(b) });
  for (const g of s.gegner) if (!g.weg && g.m > 0 && g.z > camZ && g.z < zMax) objs.push({ z: g.z, f: () => zeichneGegner(g) });
  if (s.boss && s.boss.leben > 0 && s.boss.z < zMax) objs.push({ z: s.boss.z, f: () => zeichneBoss(s.boss) });
  if (s.zone && s.zEnde < zMax) objs.push({ z: s.zEnde + 3, f: zeichneZone });
  objs.push({ z: s.z + 0.01, f: zeichneTruppe });
  objs.sort((a, b) => b.z - a.z);
  for (const o of objs) o.f();
  zeichneKugeln();
  zeichnePartikel();
  zeichnePopups();
  ctx.restore();
}

// ---------- Effekte ----------
function puff(x, z, farbe, n, staerke = 1, y = 0.7, eckig = false) {
  for (let i = 0; i < n && partikel.length < 500; i++) {
    const a = Math.random() * Math.PI * 2, v = (1.5 + Math.random() * 4) * staerke;
    partikel.push({
      x, y: y + Math.random() * 0.6, z,
      vx: (Math.cos(a) * v) / W, vy: 2 + Math.random() * 5 * staerke, vz: Math.sin(a) * v,
      r: 0.08 + Math.random() * 0.14 * staerke, farbe, life: 0.5 + Math.random() * 0.5, eckig,
    });
  }
}
function popup(textInhalt, x, z, farbe, gross = 30, y = 2.2, dauer = 1.1, rand) {
  popups.push({ text: textInhalt, x, y, z, farbe, gross: gross * Math.min(1.25, cw / 380), life: dauer, dauer, rand });
}

function effekteSchritt(dt) {
  wackeln = Math.max(0, wackeln - dt * 2.5);
  // Kugeln
  for (let i = kugeln.length - 1; i >= 0; i--) {
    const k = kugeln[i];
    k.z += 75 * dt;
    if (k.z >= k.zEnde) {
      if (k.treffer) puff(k.x, k.zEnde - 0.3, '#fff6b0', 1, 0.4, 0.9);
      kugeln.splice(i, 1);
    }
  }
  for (let i = partikel.length - 1; i >= 0; i--) {
    const p = partikel[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= 14 * dt;
    if (p.y < 0) { p.y = 0; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
    if (p.life <= 0) partikel.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt;
    p.y += dt * 1.2;
    if (p.life <= 0) popups.splice(i, 1);
  }
  // Formation nachziehen
  const nd = Math.min(s.n, MAX_FIG);
  const R = A.truppenRadius(s.n);
  for (let i = 0; i < nd; i++) {
    const z = formationZiel(i, nd, R), f = formation[i];
    f.x += (z.x - f.x) * Math.min(1, dt * 6);
    f.z += (z.z - f.z) * Math.min(1, dt * 6);
  }
  for (let i = nd; i < MAX_FIG; i++) { const z = formationZiel(i, MAX_FIG, R * 1.6); formation[i].x = z.x; formation[i].z = z.z; }

  // Schüsse (nur Optik; der Schaden wird in der Logik berechnet)
  if (modus === 'lauf' && s.n > 0 && (s.phase === 'lauf' || s.phase === 'boss' || s.phase === 'zone')) {
    schussTakt += dt * Math.min(70, 8 + s.n * s.rate * 0.7);
    while (schussTakt >= 1) {
      schussTakt -= 1;
      const i = Math.floor(Math.random() * nd);
      const f = formation[i];
      f.blitz = zeit + 0.06;
      let x = s.x + f.x, zEnde = s.z + s.reichweite, treffer = false;
      if (s.schuesse.length) {
        const ziel = s.schuesse[Math.floor(Math.random() * s.schuesse.length)];
        x = ziel.x; zEnde = ziel.z; treffer = true;
        blitzOffsets.set(ziel.ziel, zeit + 0.05);
      }
      if (kugeln.length < 160) kugeln.push({ x, y: 1.05, z: s.z + f.z + 0.4, zEnde, treffer });
    }
    if (s.schuesse.length && zeit - letzterTreffer > 0.09) { letzterTreffer = zeit; klang.treffer(); }
  }
}

function ereignisse() {
  for (const e of s.ereignisse) {
    switch (e.typ) {
      case 'tor': {
        const t = e.stat === 'truppe' ? (e.diff >= 0 ? `+${fmt(e.diff)}` : `−${fmt(-e.diff)}`) : `${A.STAT_NAMEN[e.stat]} ${e.text}`;
        popup(t, s.x, s.z + 2, e.gut ? '#7dffb0' : '#ff5a6b', e.stat === 'truppe' ? 40 : 26, 2.4);
        if (e.gut) klang.gut(); else klang.schlecht();
        if (e.diff < 0) puff(s.x, s.z + 1, skin().farbe, Math.min(20, -e.diff), 1);
        break;
      }
      case 'gegner-tot':
        if (zeit - letzterTod > 0.03) { letzterTod = zeit; puff(e.x, e.z, '#ff4757', Math.min(4, e.anzahl), 0.8); }
        break;
      case 'kontakt':
        popup(`−${fmt(e.verlust)}`, s.x, s.z + 1.5, '#ff5a6b', 34, 2.2);
        puff(e.x, e.z, '#ff4757', Math.min(25, e.verlust), 1.2);
        puff(s.x, s.z + 0.5, skin().farbe, Math.min(25, e.verlust), 1.2);
        wackeln = Math.min(1, wackeln + 0.4);
        klang.autsch();
        break;
      case 'rumms':
        popup(`−${fmt(e.verlust)}`, s.x, s.z + 1.5, '#ff5a6b', 34, 2.2);
        puff(e.x, e.z, '#c2410c', 18, 1.3, 0.7, true);
        puff(s.x, s.z + 0.5, skin().farbe, Math.min(25, e.verlust), 1.2);
        wackeln = Math.min(1, wackeln + 0.6);
        klang.autsch();
        break;
      case 'beute': {
        puff(e.x, e.z, '#ffb067', 26, 1.6, 0.7, true);
        puff(e.x, e.z, '#fff6b0', 12, 1.2);
        const t = e.art === 'waffe' ? `Waffe: ${A.WAFFEN[e.wert - 1].name}!`
          : e.art === 'truppe' ? `+${e.wert}` : e.art === 'muenzen' ? `+${e.wert} Münzen` : 'Feuerrate +30 %';
        popup(t, e.x, e.z, { waffe: '#e3b6ff', truppe: '#7dd3ff', muenzen: '#ffe066', feuer: '#ffb067' }[e.art], 28, 2.6, 1.4);
        klang.platzen();
        if (e.art === 'muenzen') klang.muenze(); else klang.gut();
        break;
      }
      case 'finale':
        popup(e.boss ? 'Boss!' : 'Zielzone!', 0, s.z + 9, e.boss ? '#ff5a6b' : '#ffe066', 46, 3, 1.6);
        break;
      case 'boss-schlag':
        popup(`−${fmt(e.verlust)}`, s.x, s.z + 1.5, '#ff5a6b', 30, 2.2, 0.8);
        puff(s.x, s.z + 0.5, skin().farbe, Math.min(10, e.verlust), 1);
        wackeln = Math.min(1, wackeln + 0.35);
        klang.autsch();
        break;
      case 'boss-tot':
        puff(s.boss.x, s.boss.z, '#ff4757', 80, 2.2, 1.5);
        puff(s.boss.x, s.boss.z, '#ffe066', 40, 2, 2);
        wackeln = 1;
        klang.platzen();
        break;
      case 'zone-bruch': {
        const k = A.ZONEN_MULTIS.indexOf(e.multi);
        puff(0, e.z, ZONEN_FARBEN[k], 30, 1.5, 0.6, true);
        popup(`×${zahl(e.multi)}`, 0, e.z, '#fff', 40, 2, 1);
        klang.zone(k * 2);
        break;
      }
      case 'ende':
        endeTimer = 1.3;
        if (e.sieg) klang.sieg(); else klang.verloren();
        break;
    }
  }
}

// ---------- HUD ----------
function hud() {
  el.weg.style.width = `${A.fortschritt(s) * 100}%`;
  el.beute.textContent = fmtGeld(s.gesammelt);
  const bossZeigen = s.boss && (s.phase === 'boss' || s.boss.z - s.z < 45) && s.phase !== 'verloren';
  el.boss.hidden = !bossZeigen;
  if (bossZeigen) {
    el.bossBalken.style.width = `${(s.boss.leben / s.boss.max) * 100}%`;
    el.bossWert.textContent = fmt(s.boss.leben);
  }
  const schaden = A.schadenJeSchuss(s);
  el.werte.innerHTML = `<span>⚔ ${zahl(schaden, schaden < 10 ? 1 : 0)}</span><span>⚡ ${zahl(s.rate)}/s</span><span>↟ ${Math.round(s.reichweite)} m</span><span>💥 ${fmt(A.dpsGesamt(s))}/s</span>`;
}

// ---------- Ablauf ----------
let tippWeg = false, tippTimer = 0;
function starte() {
  s = A.neueRunde(profil, profil.level);
  kugeln.length = partikel.length = popups.length = 0;
  modus = 'lauf';
  acc = 0; endeTimer = 0;
  el.lager.hidden = true; el.ende.hidden = true; el.pause.hidden = true;
  el.hud.hidden = false; el.werte.hidden = false;
  el.level.textContent = `Level ${s.D}`;
  el.wegZiel.textContent = s.boss ? '👹' : '🏁';
  el.tipp.hidden = tippWeg;
  clearTimeout(tippTimer);
  tippTimer = setTimeout(() => { tippWeg = true; el.tipp.hidden = true; }, 7000);
  ziehen = null;
  audioCtx();
  hud();
}

function rundeVorbei() {
  modus = 'ende';
  const r = A.abrechnung(s);
  A.rundeAbschliessen(profil, s);
  speichern();
  el.endeTitel.textContent = r.sieg ? (s.boss ? 'Boss besiegt!' : 'Geschafft!') : 'Truppe aufgerieben';
  el.endeTitel.classList.toggle('verloren', !r.sieg);
  el.endeUnter.textContent = r.sieg ? `Level ${s.D} · ${fmt(s.n)} Soldaten übrig` : `Level ${s.D} · ${Math.round(A.fortschritt(s) * 100)} % der Strecke`;
  const zeilen = [
    [r.sieg ? 'Levelprämie' : 'Strecke', fmtGeld(r.basis)],
    ['Beute unterwegs', fmtGeld(r.beute)],
  ];
  if (r.sieg) zeilen.push([s.boss ? 'Boss-Bonus' : 'Zielzone', `×${zahl(r.multi)}`]);
  if (r.einkommen > 1) zeilen.push(['Einkommen', `×${zahl(r.einkommen, 2)}`]);
  el.rechnung.innerHTML = zeilen.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  el.endeMuenzen.textContent = fmtGeld(r.summe);
  el.endeWeiter.textContent = r.sieg ? `Level ${profil.level}` : 'Nochmal';
  el.ende.hidden = false;
  el.werte.hidden = true;
  el.boss.hidden = true;
  klang.muenze();
}

function zumLager() {
  modus = 'lager';
  el.ende.hidden = true; el.pause.hidden = true; el.hud.hidden = true; el.werte.hidden = true; el.boss.hidden = true; el.tipp.hidden = true;
  s = A.neueRunde(profil, profil.level);
  kugeln.length = partikel.length = popups.length = 0;
  lagerZeichnen();
  el.lager.hidden = false;
}

function pause(an) {
  if (an && modus === 'lauf') {
    modus = 'pause';
    el.pause.hidden = false;
    el.ton.textContent = `Ton: ${profil.ton ? 'an' : 'aus'}`;
  } else if (!an && modus === 'pause') {
    modus = 'lauf';
    el.pause.hidden = true;
  }
}

// ---------- Steuerung ----------
let ziehen = null;
const tasten = { links: false, rechts: false };
el.buehne.addEventListener('pointerdown', (e) => {
  if (modus !== 'lauf' || e.target.closest('button')) return;
  ziehen = { id: e.pointerId, x0: e.clientX, ziel0: s.ziel };
  try { el.buehne.setPointerCapture(e.pointerId); } catch { /* egal */ }
  e.preventDefault();
});
el.buehne.addEventListener('pointermove', (e) => {
  if (!ziehen || e.pointerId !== ziehen.id || modus !== 'lauf') return;
  s.ziel = Math.max(-1, Math.min(1, ziehen.ziel0 + ((e.clientX - ziehen.x0) / cw) * 2.4));
  if (!tippWeg && Math.abs(e.clientX - ziehen.x0) > 20) { tippWeg = true; el.tipp.hidden = true; }
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  el.buehne.addEventListener(ev, (e) => { if (ziehen && e.pointerId === ziehen.id) ziehen = null; });
}
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea')) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') { tasten.links = true; e.preventDefault(); }
  else if (k === 'arrowright' || k === 'd') { tasten.rechts = true; e.preventDefault(); }
  else if (k === 'p' || k === 'escape') { if (modus === 'lauf') pause(true); else if (modus === 'pause') pause(false); }
  else if ((k === ' ' || k === 'enter') && modus === 'lager' && !e.target.closest('button')) { e.preventDefault(); starte(); }
  if (tasten.links || tasten.rechts) { tippWeg = true; el.tipp.hidden = true; }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') tasten.links = false;
  if (k === 'arrowright' || k === 'd') tasten.rechts = false;
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
window.addEventListener('blur', () => { tasten.links = tasten.rechts = false; });

el.los.addEventListener('click', starte);
el.pauseKnopf.addEventListener('click', () => pause(true));
el.pauseWeiter.addEventListener('click', () => pause(false));
el.ton.addEventListener('click', () => {
  profil.ton = !profil.ton;
  speichern();
  el.ton.textContent = `Ton: ${profil.ton ? 'an' : 'aus'}`;
});
el.aufgeben.addEventListener('click', () => {
  if (modus !== 'pause') return;
  s.phase = 'verloren';
  rundeVorbei();
  el.pause.hidden = true;
});
el.endeLager.addEventListener('click', zumLager);
el.endeWeiter.addEventListener('click', starte);

// ---------- Hauptschleife ----------
let letzte = performance.now();
const DT = 1 / 60;
function frame(jetzt) {
  // Ein Fehler in einem Bild darf die Schleife nie anhalten (sonst friert das Spiel ein).
  try {
    bild(jetzt);
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(frame);
}
function bild(jetzt) {
  const dt = Math.min(0.05, (jetzt - letzte) / 1000);
  letzte = jetzt;
  if (modus !== 'pause') zeit += dt;
  if (modus === 'lauf') {
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      if (tasten.links) s.ziel = Math.max(-1, s.ziel - 2.6 * DT);
      if (tasten.rechts) s.ziel = Math.min(1, s.ziel + 2.6 * DT);
      if (!tasten.links && !tasten.rechts && !ziehen && Math.abs(s.ziel - s.x) > 0.02 && (s.ziel > 1 - A.truppenRadius(s.n) || s.ziel < -1 + A.truppenRadius(s.n))) {
        s.ziel = s.x; // nicht über den Rand hinaus "vorhalten"
      }
      A.schritt(s, DT);
      ereignisse();
      s.ereignisse.length = 0;
    }
    hud();
    if (endeTimer > 0) {
      endeTimer -= dt;
      if (endeTimer <= 0) rundeVorbei();
    }
  }
  if (modus !== 'pause') effekteSchritt(dt);
  zeichne();
}

// ---------- Lager ----------
const UPG_ICON = { start: '👥', schaden: '⚔️', feuer: '⚡', einkommen: '💰' };
function upgWirkung(art) {
  const st = profil.upg[art];
  if (art === 'start') return `${3 + st} → ${4 + st} Soldaten`;
  if (art === 'schaden') return `+${st * 10} % → +${(st + 1) * 10} %`;
  if (art === 'feuer') return `${zahl(2 * (1 + 0.07 * st), 2)} → ${zahl(2 * (1 + 0.07 * (st + 1)), 2)} Schuss/s`;
  return `+${st * 10} % → +${(st + 1) * 10} %`;
}

function waffeSvg(lv) {
  const f = A.WAFFEN[lv - 1].farbe;
  const dick = 4 + Math.min(lv, 10);
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 ${34 - dick / 2}h30l6-6h8v${12 + dick}h-8l-6-6H10z" fill="#2b3245"/><rect x="40" y="${36 - dick / 2}" width="${8 + lv}" height="${dick}" rx="2" fill="${f}" stroke="#2b3245" stroke-width="2"/><path d="M18 ${40 + dick / 2}l-4 12h9l4-12z" fill="#2b3245"/>${lv >= 4 ? `<circle cx="26" cy="${34 - dick / 2}" r="4" fill="${f}"/>` : ''}${lv >= 7 ? `<path d="M30 ${30 - dick / 2}l8-8 3 3-8 8z" fill="${f}"/>` : ''}</svg>`;
}

let gewaehlt = -1, neuPlatz = -1;
function lagerZeichnen() {
  el.muenzen.textContent = fmtGeld(profil.muenzen);
  const bw = A.besteWaffe(profil);
  el.waffeName.textContent = `${A.WAFFEN[bw - 1].name} Lv ${bw}`;
  el.losText.textContent = `Level ${profil.level} starten`;
  el.losInfo.textContent = A.istBossLevel(profil.level) ? '👹 Mit Boss am Ende' : '🏁 Mit Zielzone am Ende';

  el.upgrades.innerHTML = '';
  for (const art of Object.keys(A.UPGRADES)) {
    const u = A.UPGRADES[art], st = profil.upg[art];
    const voll = st >= u.max;
    const k = A.upgradeKosten(art, st);
    const d = document.createElement('div');
    d.className = 'as-upg';
    d.innerHTML = `<span class="as-upg-icon">${UPG_ICON[art]}</span><b>${u.name}</b><span class="stufe">Stufe ${st}</span>
      <span class="wirkung">${voll ? 'Maximum erreicht' : upgWirkung(art)}</span>
      <button type="button" class="as-btn"${voll || profil.muenzen < k ? ' disabled' : ''}>${voll ? 'Voll' : `<i class="as-muenze"></i>${fmtGeld(k)}`}</button>`;
    d.querySelector('button').addEventListener('click', () => {
      if (A.kaufeUpgrade(profil, art)) { speichern(); klang.muenze(); lagerZeichnen(); }
    });
    el.upgrades.appendChild(d);
  }

  el.waffen.innerHTML = '';
  profil.waffen.forEach((w, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'as-platz' + (w ? ' voll' : '') + (i === gewaehlt ? ' gewaehlt' : '') + (i === neuPlatz ? ' neu' : '') +
      (gewaehlt >= 0 && i !== gewaehlt && w && w === profil.waffen[gewaehlt] && w < A.MAX_WAFFE ? ' passt' : '') +
      (w && w === bw && profil.waffen.indexOf(bw) === i ? ' beste' : '');
    if (w) {
      b.style.setProperty('--wf', A.WAFFEN[w - 1].farbe);
      b.innerHTML = `${waffeSvg(w)}<span class="lv">${A.WAFFEN[w - 1].name} ${w}</span>`;
      b.title = `${A.WAFFEN[w - 1].name}, Stufe ${w}: Schaden ×${zahl(A.waffenSchaden(w), 2)}`;
    } else {
      b.disabled = true;
      b.setAttribute('aria-label', 'Leerer Platz');
    }
    b.addEventListener('click', () => waffeAntippen(i));
    el.waffen.appendChild(b);
  });
  neuPlatz = -1;
  const preis = A.kistenPreis(profil.kisten, profil.level);
  const ks = A.kistenStufe(profil.level);
  el.kiste.innerHTML = `Kiste (Stufe ${ks}) <i class="as-muenze"></i>${fmtGeld(preis)}`;
  el.kiste.disabled = profil.muenzen < preis || !profil.waffen.includes(null);
  const zahlen = profil.waffen.filter((w) => w && w < A.MAX_WAFFE);
  el.auto.disabled = zahlen.length === new Set(zahlen).size;

  el.skins.innerHTML = '';
  for (const k of A.SKINS) {
    const hat = profil.skins.includes(k.id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'as-skin' + (profil.skin === k.id ? ' aktiv' : '');
    b.disabled = !hat && profil.muenzen < k.preis;
    b.innerHTML = `<canvas width="92" height="112"></canvas><span>${k.name}</span><span class="preis">${hat ? (profil.skin === k.id ? 'Aktiv' : 'Anziehen') : `<i class="as-muenze"></i>${fmtGeld(k.preis)}`}</span>`;
    skinVorschau(b.querySelector('canvas').getContext('2d'), k);
    b.addEventListener('click', () => {
      if (!profil.skins.includes(k.id)) {
        if (profil.muenzen < k.preis) return;
        profil.muenzen -= k.preis;
        profil.skins.push(k.id);
        klang.muenze();
      }
      profil.skin = k.id;
      speichern();
      lagerZeichnen();
    });
    el.skins.appendChild(b);
  }

  const st = profil.stat;
  el.statistik.textContent = `Runden ${st.runden} · Siege ${st.siege} · Größte Truppe ${fmt(st.besteTruppe)} · Verdient ${fmtGeld(st.verdient)} Münzen`;
}

function skinVorschau(c, k) {
  // Figur mit derselben Zeichenfunktion auf einer kleinen Leinwand
  const alt = ctx;
  ctx = c;
  try { figur(46, 104, 76, k.farbe, k.dunkel, false, 0, '#9be7ff', false); } finally { ctx = alt; }
}

function waffeAntippen(i) {
  const w = profil.waffen[i];
  if (!w) return;
  if (gewaehlt < 0) { gewaehlt = i; lagerZeichnen(); return; }
  if (gewaehlt === i) { gewaehlt = -1; lagerZeichnen(); return; }
  if (A.verschmelze(profil, gewaehlt, i)) {
    speichern();
    neuPlatz = i;
    gewaehlt = -1;
    klang.gut();
  } else {
    gewaehlt = i;
  }
  lagerZeichnen();
}
el.kiste.addEventListener('click', () => {
  const i = A.kaufeKiste(profil);
  if (i >= 0) { speichern(); neuPlatz = i; gewaehlt = -1; klang.muenze(); lagerZeichnen(); }
});
el.auto.addEventListener('click', () => {
  if (A.allesVerschmelzen(profil)) { speichern(); gewaehlt = -1; klang.gut(); lagerZeichnen(); }
});
for (const b of document.querySelectorAll('.as-reiter button')) {
  b.addEventListener('click', () => {
    for (const x of document.querySelectorAll('.as-reiter button')) x.classList.toggle('aktiv', x === b);
    for (const t of document.querySelectorAll('.as-tab')) t.hidden = t.dataset.tab !== b.dataset.reiter;
    gewaehlt = -1;
  });
}

// Andere Tabs (Konto-Abgleich) können das Profil ändern.
window.addEventListener('storage', (e) => {
  if (e.key === KEY && modus === 'lager') { Object.assign(profil, laden()); lagerZeichnen(); }
});

lagerZeichnen();
requestAnimationFrame(frame);
