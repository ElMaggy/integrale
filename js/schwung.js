// Schwung: Darstellung, Steuerung (Finger, Maus, Leertaste), Levelauswahl und Speichern.
import { LEVELS } from './schwung-levels.js?v=mxrdo25k';
import { SCHRITT, RADIUS, REICHWEITE, neuerLauf, schritt, naechsterHaken, hakenPos, medaille } from './schwung-logic.js?v=mxrdo25k';

const KEY = 'integrale.schwung';
const $ = (id) => document.getElementById(id);
const el = {
  buehne: $('sw-buehne'), canvas: $('sw-canvas'),
  nr: $('sw-nr'), name: $('sw-name'), zeit: $('sw-zeit'), beste: $('sw-beste'),
  hinweis: $('sw-hinweis'), tipp: $('sw-tipp'),
  menueKnopf: $('sw-menue-knopf'), neu: $('sw-neu'), ton: $('sw-ton'),
  geschafft: $('sw-geschafft'), gMedaille: $('sw-g-medaille'), gZeit: $('sw-g-zeit'), gInfo: $('sw-g-info'),
  gNochmal: $('sw-g-nochmal'), gWeiter: $('sw-g-weiter'), gMenue: $('sw-g-menue'),
  menue: $('sw-menue'), levels: $('sw-levels'), summe: $('sw-summe'),
};
const ctx = el.canvas.getContext('2d');

// ---------- Speicherstand ----------
function laden() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return s && typeof s === 'object' ? s : {};
  } catch {
    return {};
  }
}
const stand = Object.assign({ frei: 1, level: 1, beste: {}, versuche: 0, geschafft: 0, ton: true }, laden());
if (typeof stand.beste !== 'object' || !stand.beste) stand.beste = {};
stand.frei = Math.min(LEVELS.length, Math.max(1, Number(stand.frei) || 1));
stand.level = Math.min(stand.frei, Math.max(1, Number(stand.level) || 1));
const speichern = () => localStorage.setItem(KEY, JSON.stringify(stand));

// Konto-Abgleich kann den Stand von außen ändern (anderes Gerät)
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  const neu = laden();
  Object.assign(stand, neu);
  if (!el.menue.hidden) zeigeMenue();
  zeigeBeste();
});

// ---------- Ton ----------
let audio = null;
function ton(f1, f2, dauer, laut = 0.08, typ = 'sine', start = 0) {
  if (!stand.ton) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + start;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = typ;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + dauer);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(laut, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dauer + 0.02);
  } catch {
    /* kein Ton verfügbar */
  }
}
const TOENE = {
  griff: () => ton(900, 1300, 0.08, 0.06, 'triangle'),
  los: () => ton(500, 300, 0.07, 0.03, 'sine'),
  polster: () => ton(180, 620, 0.22, 0.1, 'sine'),
  prall: () => ton(700, 1000, 0.09, 0.05, 'square'),
  stoss: () => ton(140, 90, 0.08, 0.07, 'triangle'),
  tot: () => ton(420, 70, 0.45, 0.09, 'sawtooth'),
  ziel: () => [523, 659, 784, 1047].forEach((f, i) => ton(f, f * 1.01, 0.25, 0.08, 'triangle', i * 0.08)),
};
const tonKnopf = () => (el.ton.textContent = stand.ton ? '🔊' : '🔇');

// ---------- Spielzustand ----------
let level = LEVELS[0];
let lauf = null;
let modus = 'bereit'; // bereit | laeuft | tot | ziel | menue
let totSeit = 0;
let akku = 0;
let schal = []; // letzte Positionen für den Schal
let partikel = [];
let treffer = new Map(); // Polster/Prallkugel -> Zeitpunkt des Treffers (für Wackeln)
let zeitSeitStart = 0;
const cam = { x: 0, y: 0, zoom: 1 };

const formatZeit = (t) => t.toFixed(2).replace('.', ',');

function zeigeBeste() {
  const b = stand.beste[level.nr];
  const m = medaille(level, b);
  el.beste.textContent = b != null ? `Bestzeit ${formatZeit(b)} ${['', '🥉', '🥈', '🥇'][m]}` : `Gold unter ${formatZeit(level.gold)}`;
}

function ladeLevel(nr) {
  level = LEVELS[nr - 1];
  stand.level = nr;
  speichern();
  el.nr.textContent = nr;
  el.name.textContent = level.name;
  el.tipp.textContent = level.tipp;
  zeigeBeste();
  neuStart(true);
}

function neuStart(sofort = false) {
  lauf = neuerLauf(level);
  modus = 'bereit';
  brauchtNeuenDruck = halten();
  schal = [];
  partikel = sofort ? [] : partikel;
  akku = 0;
  el.zeit.textContent = formatZeit(0);
  el.hinweis.classList.remove('weg');
  el.geschafft.hidden = true;
  if (sofort) {
    cam.x = lauf.x + sichtBreite() * 0.12;
    cam.y = zielKameraY();
  }
}

// ---------- Eingabe ----------
const zeiger = new Set();
let tasteGedrueckt = false;
let brauchtNeuenDruck = false;
// Vorführung (nur zum Testen): ?vorfuehren=Level:0101… spielt eine Eingabefolge ab (je Zeichen 0,1 s)
const vorfuehrung = new URLSearchParams(location.search).get('vorfuehren')?.split(':');
const halten = () => {
  if (vorfuehrung && lauf) return !lauf.gestartet || vorfuehrung[1][Math.floor(Math.round(lauf.t / SCHRITT - 1) / 24)] === '1';
  return zeiger.size > 0 || tasteGedrueckt;
};

function druck() {
  if (audio?.state === 'suspended') audio.resume();
  if (modus === 'bereit' && !brauchtNeuenDruck) {
    modus = 'laeuft';
    el.hinweis.classList.add('weg');
  }
}
function loslassen() {
  if (!halten()) brauchtNeuenDruck = false;
}

el.buehne.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .sw-fenster')) return;
  e.preventDefault();
  zeiger.add(e.pointerId);
  try {
    el.buehne.setPointerCapture(e.pointerId);
  } catch {
    /* egal */
  }
  druck();
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  el.buehne.addEventListener(ev, (e) => {
    zeiger.delete(e.pointerId);
    loslassen();
  });
}
el.buehne.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', () => {
  zeiger.clear();
  tasteGedrueckt = false;
  loslassen();
});
window.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea, select')) return;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    if (!el.geschafft.hidden && !e.repeat) return el.gWeiter.click();
    if (!el.menue.hidden) return;
    if (!e.repeat) {
      tasteGedrueckt = true;
      druck();
    }
  } else if (e.code === 'KeyR') {
    if (el.menue.hidden) neuStart();
  } else if (e.code === 'Escape') {
    if (el.menue.hidden) zeigeMenue();
    else schliesseMenue();
  } else if (e.code === 'Enter' && !el.geschafft.hidden) {
    el.gWeiter.click();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    tasteGedrueckt = false;
    loslassen();
  }
});

el.neu.addEventListener('click', () => neuStart());
el.ton.addEventListener('click', () => {
  stand.ton = !stand.ton;
  speichern();
  tonKnopf();
});
el.menueKnopf.addEventListener('click', () => (el.menue.hidden ? zeigeMenue() : schliesseMenue()));
el.gNochmal.addEventListener('click', () => neuStart());
el.gWeiter.addEventListener('click', () => {
  if (level.nr < LEVELS.length) ladeLevel(level.nr + 1);
  else zeigeMenue();
});
el.gMenue.addEventListener('click', () => zeigeMenue());
el.menue.addEventListener('click', (e) => {
  if (e.target === el.menue) schliesseMenue();
});

// ---------- Levelauswahl ----------
function zeigeMenue() {
  modus = 'menue';
  el.geschafft.hidden = true;
  el.menue.hidden = false;
  const medaillen = ['', '🥉', '🥈', '🥇'];
  el.levels.innerHTML = LEVELS.map((l) => {
    const b = stand.beste[l.nr];
    const m = medaille(l, b);
    const zu = l.nr > stand.frei;
    return `<button type="button" class="sw-level${l.nr === level.nr ? ' aktuell' : ''}" data-nr="${l.nr}"${zu ? ' disabled' : ''}>
      ${m ? `<span class="sw-l-med">${medaillen[m]}</span>` : ''}
      <b>${zu ? '🔒' : l.nr}</b><span class="sw-l-name">${l.name}</span>
      <span class="sw-l-zeit">${b != null ? formatZeit(b) + ' s' : zu ? 'gesperrt' : 'noch offen'}</span>
    </button>`;
  }).join('');
  const gold = LEVELS.filter((l) => medaille(l, stand.beste[l.nr]) === 3).length;
  const fertig = LEVELS.filter((l) => stand.beste[l.nr] != null).length;
  el.summe.textContent = `${fertig} von ${LEVELS.length} Levels geschafft · ${gold} × Gold · ${stand.versuche} Versuche insgesamt`;
}
function schliesseMenue() {
  el.menue.hidden = true;
  neuStart();
}
el.levels.addEventListener('click', (e) => {
  const b = e.target.closest('.sw-level');
  if (!b || b.disabled) return;
  el.menue.hidden = true;
  ladeLevel(Number(b.dataset.nr));
});

// ---------- Ziel / Absturz ----------
function geschafft() {
  modus = 'ziel';
  const t = lauf.t;
  const alt = stand.beste[level.nr];
  const neuRekord = alt == null || t < alt;
  if (neuRekord) stand.beste[level.nr] = Math.round(t * 100) / 100;
  stand.geschafft++;
  if (level.nr < LEVELS.length) stand.frei = Math.max(stand.frei, level.nr + 1);
  speichern();
  zeigeBeste();
  const m = medaille(level, t);
  const namen = ['', 'Bronze', 'Silber', 'Gold'];
  el.gMedaille.innerHTML = `${['', '🥉', '🥈', '🥇'][m]}<small>${namen[m]}</small>`;
  el.gZeit.textContent = `${formatZeit(t)} s`;
  let info = neuRekord && alt != null ? '<b>Neue Bestzeit!</b> ' : alt != null ? `Bestzeit ${formatZeit(alt)} s. ` : '';
  if (m === 1) info += `Silber unter ${formatZeit(level.silber)} s`;
  else if (m === 2) info += `Gold unter ${formatZeit(level.gold)} s`;
  else info += 'Stark geschwungen!';
  el.gInfo.innerHTML = info;
  el.gWeiter.textContent = level.nr < LEVELS.length ? 'Nächstes Level' : 'Levelauswahl';
  setTimeout(() => {
    if (modus === 'ziel') el.geschafft.hidden = false;
  }, 650);
}

function absturz() {
  modus = 'tot';
  totSeit = 0;
  stand.versuche++;
  speichern();
}

// ---------- Effekte ----------
function funken(x, y, farbe, n = 12, tempo = 380, groesse = 5) {
  for (let i = 0; i < n; i++) {
    const w = Math.random() * Math.PI * 2;
    const v = tempo * (0.35 + Math.random() * 0.65);
    partikel.push({ x, y, vx: Math.cos(w) * v, vy: Math.sin(w) * v, leben: 0.5 + Math.random() * 0.4, max: 0.9, farbe, g: groesse * (0.6 + Math.random() * 0.8) });
  }
}
function verarbeiteEreignisse() {
  for (const e of lauf.ereignisse) {
    TOENE[e.art]?.();
    if (e.art === 'griff') funken(e.x, e.y, '#ffffff', 6, 160, 4);
    else if (e.art === 'polster') funken(e.x, e.y, '#34c38f', 14, 320);
    else if (e.art === 'prall') funken(e.x, e.y, '#7fb0ff', 10, 300);
    else if (e.art === 'tot') {
      funken(e.x, e.y, '#ff7a59', 22, 520, 7);
      funken(e.x, e.y, '#17a398', 8, 360, 5);
    } else if (e.art === 'ziel') {
      for (const f of ['#ff7a59', '#8b5cf6', '#34c38f', '#ffc83d', '#4c8dff']) funken(e.x, e.y, f, 10, 620, 6);
    }
    if (e.art === 'polster' || e.art === 'prall') treffer.set(`${e.art}:${Math.round(e.x / 40)}`, performance.now());
  }
  lauf.ereignisse.length = 0;
}

// ---------- Kamera ----------
function groesse() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = el.canvas.clientWidth;
  const h = el.canvas.clientHeight;
  el.canvas.width = Math.round(w * dpr);
  el.canvas.height = Math.round(h * dpr);
  // Querformat: rund 1300 Weltpixel breit; Hochformat: 720 breit sichtbar
  cam.zoom = w >= h ? Math.min(w / 1300, h / 720) : w / 720;
  cam.dpr = dpr;
}
const sichtBreite = () => el.canvas.clientWidth / cam.zoom;
const sichtHoehe = () => el.canvas.clientHeight / cam.zoom;
function zielKameraY() {
  // Spieler im Blick, aber nicht viel tiefer als das Wasser
  return Math.min(lauf.y + sichtHoehe() * 0.06, level.boden + 70 - sichtHoehe() / 2);
}
function kameraFolgen(dt) {
  const zx = lauf.x + sichtBreite() * 0.12 + Math.max(-200, Math.min(260, lauf.vx * 0.22));
  const zy = zielKameraY();
  const k = 1 - Math.exp(-dt * 4.5);
  cam.x += (zx - cam.x) * k;
  cam.y += (zy - cam.y) * k;
}

// ---------- Zeichnen ----------
const FARBEN = {
  tinte: '#23324a', block: '#6c7fa6', blockHell: '#93a6cc', blockDunkel: '#4e5f83',
  polster: '#34c38f', polsterDunkel: '#22926a', prall: '#4c8dff', stachel: '#ef4b5c', stachelDunkel: '#b8323f',
  ziel: '#8b5cf6', wasser: '#4fb9b6', flix: '#ff7a59', flixDunkel: '#e0573a', schal: '#17a398',
};

function rundRechteck(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// deterministischer Zufall für Kulisse
const zufall = (n) => {
  const s = Math.sin(n * 127.1 + level.nr * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function zeichneHimmel(W, H, zeit) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#bfe8f2');
  g.addColorStop(0.55, '#e4f7ef');
  g.addColorStop(1, '#ffe4cf');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const z = cam.zoom * cam.dpr;
  // Sonne
  const sx = W * 0.78 - cam.x * 0.02 * z;
  const sy = H * 0.2 - (cam.y - level.boden) * 0.02 * z;
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 160 * z);
  sg.addColorStop(0, '#fff6d8');
  sg.addColorStop(0.35, '#ffe9b8aa');
  sg.addColorStop(1, '#ffe9b800');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff4cf';
  ctx.beginPath();
  ctx.arc(sx, sy, 48 * z, 0, Math.PI * 2);
  ctx.fill();
  // Wolken (Parallaxe 0.15)
  ctx.fillStyle = '#ffffffcc';
  const wb = 900;
  const off = cam.x * 0.15 + zeit * 8;
  const start = Math.floor((off - W / z) / wb) - 1;
  for (let i = start; i < start + Math.ceil((2 * W) / z / wb) + 3; i++) {
    const wx = (i * wb - off) * z * 0.9 + W / 2 + zufall(i) * 300 * z;
    const wy = H * (0.12 + zufall(i + 7) * 0.3) - (cam.y - level.boden) * 0.08 * z;
    const s = (0.7 + zufall(i + 3) * 0.6) * z;
    ctx.beginPath();
    ctx.ellipse(wx, wy, 70 * s, 26 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(wx + 45 * s, wy - 14 * s, 46 * s, 30 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(wx - 40 * s, wy - 8 * s, 38 * s, 22 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hügel in zwei Ebenen
  for (const [f, farbe, hoehe, wellen] of [[0.25, '#b9e3d6', 230, 0.0035], [0.5, '#98d5c3', 150, 0.006]]) {
    const basis = H / 2 + (level.boden - 120 - cam.y) * f * z + (H / 2) * (1 - f) * 0.35;
    ctx.fillStyle = farbe;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) {
      const u = (x - W / 2) / z + cam.x * f + level.nr * 1000;
      const y = basis - (Math.sin(u * wellen) * 0.5 + Math.sin(u * wellen * 2.3 + 1) * 0.3 + 0.8) * hoehe * z * 0.6;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }
}

function zeichneStacheln(b) {
  const zahn = 18;
  ctx.fillStyle = FARBEN.stachelDunkel;
  rundRechteck(b.x, b.y, b.w, b.h, 4);
  ctx.fill();
  ctx.fillStyle = FARBEN.stachel;
  ctx.beginPath();
  const reihe = (x0, y0, dx, dy, laenge, nx, ny) => {
    const n = Math.max(1, Math.round(laenge / zahn));
    const s = laenge / n;
    for (let i = 0; i < n; i++) {
      const ax = x0 + dx * s * i;
      const ay = y0 + dy * s * i;
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + dx * s / 2 + nx * 14, ay + dy * s / 2 + ny * 14);
      ctx.lineTo(ax + dx * s, ay + dy * s);
    }
  };
  reihe(b.x, b.y, 1, 0, b.w, 0, -1);
  reihe(b.x, b.y + b.h, 1, 0, b.w, 0, 1);
  reihe(b.x, b.y, 0, 1, b.h, -1, 0);
  reihe(b.x + b.w, b.y, 0, 1, b.h, 1, 0);
  ctx.fill();
  ctx.fillStyle = '#ffffff33';
  ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, Math.min(6, b.h / 3));
}

function wackel(art, x) {
  const t = treffer.get(`${art}:${Math.round(x / 40)}`);
  if (!t) return 0;
  const d = (performance.now() - t) / 1000;
  return d < 0.4 ? Math.sin(d * 40) * (1 - d / 0.4) : 0;
}

function zeichneWelt(zeit) {
  // Wasser
  ctx.fillStyle = FARBEN.wasser;
  const links = cam.x - sichtBreite();
  const rechts = cam.x + sichtBreite();
  ctx.beginPath();
  ctx.moveTo(links, level.boden + 600);
  for (let x = links; x <= rechts; x += 20) ctx.lineTo(x, level.boden + Math.sin(x * 0.018 + zeit * 2) * 7);
  ctx.lineTo(rechts, level.boden + 600);
  ctx.fill();
  ctx.strokeStyle = '#ffffff88';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = links; x <= rechts; x += 20) ctx.lineTo(x, level.boden + 16 + Math.sin(x * 0.02 - zeit * 1.6) * 5);
  ctx.stroke();

  // Bahnen bewegter Haken
  ctx.setLineDash([6, 10]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#23324a33';
  for (const h of level.haken) {
    if (!h.weg) continue;
    ctx.beginPath();
    ctx.moveTo(h.x - (h.weg.dx || 0), h.y - (h.weg.dy || 0));
    ctx.lineTo(h.x + (h.weg.dx || 0), h.y + (h.weg.dy || 0));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Blöcke
  for (const b of level.bloecke) {
    ctx.fillStyle = FARBEN.blockDunkel;
    rundRechteck(b.x, b.y + 5, b.w, b.h, 10);
    ctx.fill();
    ctx.fillStyle = FARBEN.block;
    rundRechteck(b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.fillStyle = FARBEN.blockHell;
    rundRechteck(b.x + 4, b.y + 3, b.w - 8, Math.min(9, b.h / 3), 5);
    ctx.fill();
  }
  // Polster
  for (const p of level.polster) {
    const w = wackel('polster', p.x + p.w / 2);
    const hoch = 6 * w;
    ctx.fillStyle = FARBEN.polsterDunkel;
    rundRechteck(p.x, p.y + 6, p.w, p.h, 10);
    ctx.fill();
    ctx.fillStyle = FARBEN.polster;
    rundRechteck(p.x, p.y - hoch, p.w, p.h + hoch, 10);
    ctx.fill();
    ctx.strokeStyle = '#ffffffcc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = p.x + 22; x < p.x + p.w - 14; x += 34) {
      ctx.moveTo(x - 8, p.y + p.h * 0.65 - hoch);
      ctx.lineTo(x, p.y + p.h * 0.3 - hoch);
      ctx.lineTo(x + 8, p.y + p.h * 0.65 - hoch);
    }
    ctx.stroke();
  }
  // Prallkugeln
  for (const p of level.prall) {
    const r = p.r * (1 + 0.12 * Math.abs(wackel('prall', p.x)));
    ctx.fillStyle = '#2f62c4';
    ctx.beginPath();
    ctx.arc(p.x, p.y + 4, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = FARBEN.prall;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffffaa';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffffcc';
    ctx.beginPath();
    ctx.ellipse(p.x - r * 0.35, p.y - r * 0.4, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of level.stacheln) zeichneStacheln(b);

  // Ziel
  const z = level.ziel;
  ctx.fillStyle = '#8b5cf622';
  ctx.beginPath();
  ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.rotate(zeit * 0.8);
  ctx.strokeStyle = FARBEN.ziel;
  ctx.lineWidth = 9;
  ctx.setLineDash([22, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, z.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(-zeit * 1.6);
  ctx.fillStyle = '#ffc83d';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 9 : 22;
    const w = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(w) * r, Math.sin(w) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Haken
  const ziel = modus === 'laeuft' || modus === 'bereit' ? (lauf.haken >= 0 ? -1 : naechsterHaken(level, lauf)) : -1;
  level.haken.forEach((h, i) => {
    const p = hakenPos(h, lauf.t);
    if (i === ziel) {
      ctx.strokeStyle = FARBEN.flix;
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24 + Math.sin(zeit * 8) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#23324a33';
    ctx.beginPath();
    ctx.arc(p.x, p.y + 4, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = FARBEN.tinte;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = i === lauf.haken ? FARBEN.flix : FARBEN.tinte;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  });
}

function zeichneFlix(zeit) {
  const s = lauf;
  // Reichweite andeuten, solange noch nicht gestartet
  if (modus === 'bereit') {
    ctx.strokeStyle = '#23324a22';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 12]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, REICHWEITE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Seil
  if (s.haken >= 0) {
    const p = hakenPos(level.haken[s.haken], s.t);
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    const durchhang = Math.max(0, s.seil - d) * 0.6;
    ctx.strokeStyle = FARBEN.tinte;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo((p.x + s.x) / 2, (p.y + s.y) / 2 + durchhang, s.x, s.y);
    ctx.stroke();
  }
  // Schal: höchstens 60 Weltpixel lang, egal wie schnell Flix fliegt
  if (schal.length > 1) {
    const punkte = [schal[0]];
    let rest = 60;
    for (let i = 1; i < schal.length && rest > 0; i++) {
      const a = punkte[punkte.length - 1];
      const b = schal[i];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 0.01) continue;
      const f = Math.min(1, rest / d);
      punkte.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
      rest -= d * f;
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < punkte.length; i++) {
      const a = punkte[i - 1];
      const b = punkte[i];
      ctx.strokeStyle = i % 2 ? FARBEN.schal : '#4fd1c5';
      ctx.lineWidth = 10 * (1 - (i - 1) / (punkte.length + 1));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // Körper
  const tempo = Math.hypot(s.vx, s.vy);
  const kipp = Math.max(-0.5, Math.min(0.5, s.vx / 2400));
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(kipp);
  const g = ctx.createRadialGradient(-6, -8, 3, 0, 0, RADIUS + 2);
  g.addColorStop(0, '#ffb199');
  g.addColorStop(0.6, FARBEN.flix);
  g.addColorStop(1, FARBEN.flixDunkel);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, RADIUS, 0, Math.PI * 2);
  ctx.fill();
  // Schalknoten
  ctx.fillStyle = FARBEN.schal;
  rundRechteck(-RADIUS + 2, 4, RADIUS * 2 - 4, 7, 3.5);
  ctx.fill();
  // Augen blicken in Flugrichtung
  const bx = tempo > 40 ? (s.vx / tempo) * 3 : 1.5;
  const by = tempo > 40 ? (s.vy / tempo) * 3 : 0;
  const blinzeln = Math.sin(zeit * 1.3) > 0.985 ? 0.2 : 1;
  for (const ax of [-6.5, 6.5]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(ax + bx * 0.5, -4 + by * 0.5, 5, 6 * blinzeln, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = FARBEN.tinte;
    ctx.beginPath();
    ctx.arc(ax + bx, -4 + by, 2.6 * Math.min(1, blinzeln * 2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff4f6d66';
  ctx.beginPath();
  ctx.arc(-11, 2, 3, 0, Math.PI * 2);
  ctx.arc(11, 2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function zeichnePartikel() {
  for (const p of partikel) {
    ctx.globalAlpha = Math.max(0, p.leben / p.max);
    ctx.fillStyle = p.farbe;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.g, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function zeichneZielPfeil(W, H) {
  const z = cam.zoom * cam.dpr;
  const zx = (level.ziel.x - cam.x) * z + W / 2;
  const zy = (level.ziel.y - cam.y) * z + H / 2;
  const rand = 34 * cam.dpr;
  if (zx > rand && zx < W - rand && zy > rand && zy < H - rand) return;
  const mx = W / 2;
  const my = H / 2;
  const w = Math.atan2(zy - my, zx - mx);
  const k = Math.min((W / 2 - rand) / Math.abs(Math.cos(w) || 1e-6), (H / 2 - rand) / Math.abs(Math.sin(w) || 1e-6));
  const px = mx + Math.cos(w) * k;
  const py = my + Math.sin(w) * k;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(w);
  ctx.fillStyle = '#8b5cf6dd';
  ctx.beginPath();
  const s = 14 * cam.dpr;
  ctx.moveTo(s, 0);
  ctx.lineTo(-s * 0.8, -s * 0.8);
  ctx.lineTo(-s * 0.4, 0);
  ctx.lineTo(-s * 0.8, s * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function zeichnen(zeit) {
  const W = el.canvas.width;
  const H = el.canvas.height;
  zeichneHimmel(W, H, zeit);
  const z = cam.zoom * cam.dpr;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(z, z);
  ctx.translate(-cam.x, -cam.y);
  zeichneWelt(zeit);
  if (modus !== 'tot') zeichneFlix(zeit);
  zeichnePartikel();
  ctx.restore();
  zeichneZielPfeil(W, H);
}

// ---------- Hauptschleife ----------
let letzte = performance.now();
let schalZeit = 0;
function bild(jetzt) {
  const dt = Math.min(0.1, (jetzt - letzte) / 1000);
  letzte = jetzt;
  zeitSeitStart += dt;

  if (modus === 'laeuft') {
    akku += dt;
    while (akku >= SCHRITT && modus === 'laeuft') {
      akku -= SCHRITT;
      schritt(level, lauf, halten());
      verarbeiteEreignisse();
      if (lauf.tot) absturz();
      else if (lauf.ziel) geschafft();
    }
    el.zeit.textContent = formatZeit(lauf.t);
  } else if (modus === 'tot') {
    totSeit += dt;
    if (totSeit > 0.75) neuStart();
  }

  // Schal hinterherziehen
  schalZeit += dt;
  if (schalZeit > 1 / 60) {
    schalZeit = 0;
    const ruhe = modus === 'bereit';
    schal.unshift({ x: lauf.x, y: lauf.y + 7 });
    if (ruhe) {
      // im Stand weht der Schal ein wenig nach links
      schal = Array.from({ length: 7 }, (_, i) => ({ x: lauf.x - 4 - i * 4.5, y: lauf.y + 7 + Math.sin(zeitSeitStart * 4 + i) * 1.5 + i * 0.8 }));
    }
    if (schal.length > 20) schal.length = 20;
  }
  for (const p of partikel) {
    p.leben -= dt;
    p.vy += 900 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  partikel = partikel.filter((p) => p.leben > 0);

  if (modus !== 'menue') kameraFolgen(dt);
  zeichnen(zeitSeitStart);
  requestAnimationFrame(bild);
}

// ---------- Start ----------
new ResizeObserver(() => groesse()).observe(el.canvas);
groesse();
tonKnopf();
ladeLevel(vorfuehrung ? Number(vorfuehrung[0]) : stand.level);
if (vorfuehrung) {
  modus = 'laeuft';
  el.hinweis.classList.add('weg');
}
requestAnimationFrame(bild);

// Wenig Höhe (Handy quer): Spielfeld ganz ins Bild holen
const einpassen = () => {
  if (innerHeight < 500 && innerWidth > innerHeight) el.buehne.scrollIntoView({ block: 'center' });
};
addEventListener('orientationchange', () => setTimeout(einpassen, 300));
setTimeout(einpassen, 50);
