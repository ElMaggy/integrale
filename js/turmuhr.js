// Turmuhr: Darstellung, Steuerung (Tasten, Steuerkreuz), Spielablauf, Ton und Speicherstand.
import { LEVELS } from './turmuhr-levels.js?v=mxrj9wv8';
import { W, H, DT, FINA, SCHILD_ZEIT, neueWelt, schritt, flaeche, bandTempo } from './turmuhr-logic.js?v=mxrj9wv8';

const KEY = 'integrale.turmuhr';
const START_LEBEN = 3;
const EXTRA_LEBEN = 10000;
const $ = (id) => document.getElementById(id);
const el = {
  buehne: $('tu-buehne'), canvas: $('tu-canvas'),
  punkte: $('tu-punkte'), rekord: $('tu-rekord'), bonus: $('tu-bonus'), leben: $('tu-leben'),
  nr: $('tu-nr'), name: $('tu-name'), schluessel: $('tu-schluessel'), banner: $('tu-banner'),
  menueKnopf: $('tu-menue-knopf'), pauseKnopf: $('tu-pause'), ton: $('tu-ton'),
  menue: $('tu-menue'), weiter: $('tu-weiter'), levels: $('tu-levels'), liste: $('tu-liste'),
  pause: $('tu-pausefenster'), fortsetzen: $('tu-fortsetzen'), aufgeben: $('tu-aufgeben'),
  ende: $('tu-ende'), endeTitel: $('tu-ende-titel'), endeText: $('tu-ende-text'), endePunkte: $('tu-ende-punkte'),
  endeRekord: $('tu-ende-rekord'), endeMenue: $('tu-ende-menue'), endeNochmal: $('tu-ende-nochmal'),
  kreuz: $('tu-kreuz'), sprung: $('tu-sprung'),
};
const ctx = el.canvas.getContext('2d');

// ---------- Speicherstand (wird vom Konto mit abgeglichen) ----------
function laden() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return s && typeof s === 'object' ? s : {};
  } catch {
    return {};
  }
}
const stand = Object.assign({ frei: 1, liste: [], ton: true, spiele: 0, gerettet: 0 }, laden());
function pruefeStand() {
  stand.frei = Math.min(LEVELS.length, Math.max(1, Number(stand.frei) || 1));
  if (!Array.isArray(stand.liste)) stand.liste = [];
}
pruefeStand();
const speichern = () => localStorage.setItem(KEY, JSON.stringify(stand));
const rekord = () => stand.liste[0]?.punkte ?? 0;
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  Object.assign(stand, laden());
  pruefeStand();
  zeigeMenueInhalt();
  hudAktualisieren(true);
});

// ---------- Ton ----------
let audio = null;
function ton(f1, f2, dauer, laut = 0.07, typ = 'square', start = 0) {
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
    g.gain.exponentialRampToValueAtTime(laut, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dauer + 0.02);
  } catch {
    /* kein Ton */
  }
}
const TOENE = {
  sprung: () => ton(330, 660, 0.12, 0.04, 'square'),
  landung: () => ton(140, 90, 0.05, 0.03, 'triangle'),
  punkte: () => [880, 1320].forEach((f, i) => ton(f, f, 0.07, 0.04, 'square', i * 0.06)),
  item: () => [660, 990, 1320].forEach((f, i) => ton(f, f * 1.02, 0.08, 0.05, 'triangle', i * 0.05)),
  schluessel: () => [1047, 1568].forEach((f, i) => ton(f, f, 0.14, 0.06, 'sine', i * 0.07)),
  schild: () => ton(200, 1600, 0.5, 0.06, 'sawtooth'),
  zerstoert: () => ton(900, 120, 0.18, 0.06, 'square'),
  wurf: () => {
    ton(820, 380, 0.16, 0.05, 'sawtooth');
    ton(700, 300, 0.14, 0.04, 'sawtooth', 0.17);
  },
  feder: () => ton(160, 520, 0.12, 0.025, 'sine'),
  aufprall: () => ton(110, 60, 0.06, 0.03, 'triangle'),
  ofen: () => ton(90, 50, 0.2, 0.04, 'sawtooth'),
  tot: () => [520, 440, 370, 300, 220].forEach((f, i) => ton(f, f * 0.94, 0.14, 0.07, 'square', i * 0.12)),
  ziel: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => ton(f, f, 0.16, 0.06, 'square', i * 0.11)),
  glocke: () => [392, 523, 392, 523].forEach((f, i) => ton(f, f * 0.995, 0.9, 0.07, 'sine', i * 0.55)),
  tick: () => ton(2400, 1800, 0.02, 0.012, 'square'),
  fehlt: () => ton(220, 180, 0.2, 0.05, 'square'),
  leben: () => [784, 988, 1175, 1568].forEach((f, i) => ton(f, f, 0.1, 0.05, 'triangle', i * 0.08)),
};
const tonKnopf = () => (el.ton.textContent = stand.ton ? '🔊' : '🔇');

// ---------- Spielzustand ----------
let spiel = null; // { punkte, leben, nr, runde, naechstesLeben }
let level = LEVELS[0];
let welt = null;
let modus = 'menue'; // menue | bereit | laeuft | pause | tot | geschafft | vorbei
let modusZeit = 0;
let akku = 0;
let partikel = [];
let texte = [];
let letzterTick = 0;
let geschafftBonus = 0;

const ein = { links: false, rechts: false, hoch: false, runter: false, sprung: false };
const tasten = new Set();
const kreuzRichtung = { links: false, rechts: false, hoch: false, runter: false };
let sprungFinger = false;

function eingabe() {
  ein.links = tasten.has('links') || kreuzRichtung.links;
  ein.rechts = tasten.has('rechts') || kreuzRichtung.rechts;
  ein.hoch = tasten.has('hoch') || kreuzRichtung.hoch;
  ein.runter = tasten.has('runter') || kreuzRichtung.runter;
  ein.sprung = tasten.has('sprung') || sprungFinger;
  return ein;
}

function neuesSpiel(nr) {
  spiel = { punkte: 0, leben: START_LEBEN, nr, runde: 1, naechstesLeben: EXTRA_LEBEN };
  stand.spiele = (stand.spiele || 0) + 1;
  speichern();
  starteLevel(nr, true);
}

function starteLevel(nr, banner) {
  spiel.nr = nr;
  level = LEVELS[nr - 1];
  welt = neueWelt(level, { seed: crypto.getRandomValues(new Uint32Array(1))[0], runde: spiel.runde });
  partikel = [];
  texte = [];
  akku = 0;
  el.nr.textContent = nr;
  el.name.textContent = spiel.runde > 1 ? `${level.name} · Runde ${spiel.runde}` : level.name;
  modus = 'bereit';
  modusZeit = 0;
  for (const f of [el.menue, el.pause, el.ende]) f.hidden = true;
  zeigeBanner(banner ? `Stockwerk ${nr}<small>${level.name}<br>${level.tipp}</small>` : 'Los geht’s!', banner ? 2.2 : 1);
  hudAktualisieren(true);
}

let bannerBis = 0;
function zeigeBanner(html, sek) {
  el.banner.innerHTML = html;
  el.banner.hidden = false;
  bannerBis = performance.now() + sek * 1000;
}

function hudAktualisieren(alles = false) {
  const p = spiel ? spiel.punkte + (welt?.punkte ?? 0) : 0;
  el.punkte.textContent = p.toLocaleString('de-DE');
  el.rekord.textContent = Math.max(rekord(), p).toLocaleString('de-DE');
  const b = welt ? (modus === 'geschafft' ? Math.max(0, welt.bonus - geschafftBonus) : welt.bonus) : level.bonus;
  el.bonus.textContent = b;
  el.bonus.parentElement.classList.toggle('knapp', modus === 'laeuft' && b <= 1000);
  if (welt && welt.schluesselNoetig) {
    el.schluessel.hidden = false;
    el.schluessel.textContent = `🗝 ${welt.schluessel}/${welt.schluesselNoetig}`;
  } else el.schluessel.hidden = true;
  if (alles || el.leben.childElementCount !== (spiel?.leben ?? 0)) {
    el.leben.innerHTML = '<i></i>'.repeat(Math.max(0, Math.min(6, spiel?.leben ?? 0)));
  }
}

function punkteDazu() {
  // Extraleben
  const gesamt = spiel.punkte + welt.punkte;
  if (gesamt >= spiel.naechstesLeben) {
    spiel.naechstesLeben += EXTRA_LEBEN;
    if (spiel.leben < 6) {
      spiel.leben++;
      TOENE.leben();
      texte.push({ x: welt.fina.x, y: welt.fina.y - 40, text: '+1 Leben', t: 0, farbe: '#7dffa0' });
      hudAktualisieren(true);
    }
  }
}

function spielVorbei(gewonnen) {
  modus = 'vorbei';
  const p = spiel.punkte;
  const alt = rekord();
  stand.liste.push({ punkte: p, level: spiel.nr, runde: spiel.runde, datum: new Date().toISOString().slice(0, 10) });
  stand.liste.sort((a, b) => b.punkte - a.punkte);
  stand.liste = stand.liste.slice(0, 8);
  speichern();
  el.endeTitel.textContent = gewonnen ? 'Herzfeder gerettet!' : 'Spiel vorbei';
  el.endeText.textContent = gewonnen
    ? 'Die Turmuhr schlägt wieder. Krächz ist davongeflattert, aber er kommt bestimmt zurück …'
    : `Fina hat es bis Stockwerk ${spiel.nr}${spiel.runde > 1 ? ` in Runde ${spiel.runde}` : ''} geschafft.`;
  el.endePunkte.textContent = p.toLocaleString('de-DE');
  el.endeRekord.hidden = !(p > alt && p > 0);
  el.ende.hidden = false;
}

// ---------- Ablauf je Bild ----------
function ereignisse() {
  for (const e of welt.ereignisse) {
    switch (e.art) {
      case 'sprung':
        TOENE.sprung();
        break;
      case 'landung':
        TOENE.landung();
        staub(e.x, e.y, 4);
        break;
      case 'punkte':
        TOENE.punkte();
        texte.push({ x: e.x, y: e.y, text: String(e.n), t: 0 });
        break;
      case 'item':
        TOENE.item();
        texte.push({ x: e.x, y: e.y, text: String(e.n), t: 0 });
        funken(e.x, e.y, '#ffe08a', 12);
        break;
      case 'schluessel':
        TOENE.schluessel();
        texte.push({ x: e.x, y: e.y, text: `🗝 ${welt.schluessel}/${welt.schluesselNoetig}`, t: 0 });
        funken(e.x, e.y, '#ffe08a', 14);
        if (welt.schluessel === welt.schluesselNoetig) zeigeBanner('Alle Schlüssel!<small>Die Luke oben ist offen.</small>', 1.6);
        break;
      case 'schluesselFehlen':
        TOENE.fehlt();
        texte.push({ x: e.x, y: e.y, text: `Noch ${welt.schluesselNoetig - welt.schluessel} Schlüssel!`, t: 0, farbe: '#ff9b6b' });
        break;
      case 'schild':
        TOENE.schild();
        funken(e.x, e.y - 10, '#ffd34d', 20);
        break;
      case 'zerstoert':
        TOENE.zerstoert();
        texte.push({ x: e.x, y: e.y - 10, text: String(e.n), t: 0 });
        funken(e.x, e.y, e.was === 'funke' ? '#9be7ff' : '#ffb347', 16);
        break;
      case 'wurf':
        TOENE.wurf();
        break;
      case 'feder':
        if (Math.abs(e.y - welt.fina.y) < 90) TOENE.feder();
        break;
      case 'aufprall':
        if (Math.abs(e.y - welt.fina.y) < 70) TOENE.aufprall();
        staub(e.x, e.y, 3);
        break;
      case 'ofen':
        TOENE.ofen();
        funken(e.x, e.y - 12, '#ff7a2a', 10);
        break;
      case 'tot':
        TOENE.tot();
        break;
      case 'ziel':
        TOENE.ziel();
        break;
    }
  }
  welt.ereignisse.length = 0;
}

function update(dt) {
  modusZeit += dt;
  if (bannerBis && performance.now() > bannerBis) {
    el.banner.hidden = true;
    bannerBis = 0;
  }
  if (modus === 'bereit' && modusZeit > (bannerBis ? 0.9 : 0.3)) {
    modus = 'laeuft';
    modusZeit = 0;
  }
  if (modus === 'laeuft') {
    akku += dt;
    while (akku >= DT && modus === 'laeuft') {
      akku -= DT;
      schritt(level, welt, eingabe());
      ereignisse();
      punkteDazu();
      if (welt.ende === 'tot') {
        modus = 'tot';
        modusZeit = 0;
      } else if (welt.ende === 'ziel') {
        modus = 'geschafft';
        modusZeit = 0;
        geschafftBonus = 0;
      }
    }
    if (Math.floor(welt.t) !== letzterTick) {
      letzterTick = Math.floor(welt.t);
      TOENE.tick();
    }
    hudAktualisieren();
  } else if (modus === 'tot') {
    if (modusZeit > 1.9) {
      spiel.punkte += welt.punkte;
      spiel.leben--;
      if (spiel.leben <= 0) {
        hudAktualisieren(true);
        spielVorbei(false);
      } else {
        const grund = welt.grund;
        starteLevel(spiel.nr, false);
        zeigeBanner(`${grund}<small>Noch ${spiel.leben} ${spiel.leben === 1 ? 'Leben' : 'Leben'}</small>`, 1.4);
      }
    }
  } else if (modus === 'geschafft') {
    // Bonus hochzählen, Krächz flattert davon
    const vorher = geschafftBonus;
    geschafftBonus = Math.min(welt.bonus, Math.floor(Math.max(0, modusZeit - 0.6) / 1.2 * welt.bonus / 100) * 100);
    if (geschafftBonus !== vorher && Math.floor(geschafftBonus / 500) !== Math.floor(vorher / 500)) TOENE.tick();
    hudAktualisieren();
    el.punkte.textContent = (spiel.punkte + welt.punkte + geschafftBonus).toLocaleString('de-DE');
    if (level.herzfeder && modusZeit > 0.2 && modusZeit - dt <= 0.2) {
      TOENE.glocke();
      zeigeBanner('Herzfeder gerettet!<small>Die Turmuhr schlägt wieder.</small>', 2.6);
    }
    if (modusZeit > (level.herzfeder ? 3.2 : 2.6)) {
      spiel.punkte += welt.punkte + welt.bonus;
      const naechste = spiel.nr + 1;
      if (naechste <= LEVELS.length) {
        if (spiel.runde === 1 && naechste > stand.frei) stand.frei = naechste;
        speichern();
        starteLevel(naechste, true);
      } else {
        stand.gerettet = (stand.gerettet || 0) + 1;
        speichern();
        spiel.runde++;
        starteLevel(1, true);
        zeigeBanner(`Runde ${spiel.runde}<small>Krächz hat sich eine neue Feder geholt. Alles wird schneller!</small>`, 2.6);
      }
    }
  }
  for (const p of partikel) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.g ?? 300) * dt;
  }
  partikel = partikel.filter((p) => p.t < p.dauer);
  for (const t of texte) t.t += dt;
  texte = texte.filter((t) => t.t < 1.1);
}

function staub(x, y, n) {
  for (let i = 0; i < n; i++) {
    partikel.push({ x, y: y - 1, vx: (Math.random() - 0.5) * 50, vy: -Math.random() * 30, t: 0, dauer: 0.35, farbe: '#c9a27a', r: 1.6, g: 80 });
  }
}
function funken(x, y, farbe, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 40 + Math.random() * 110;
    partikel.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, t: 0, dauer: 0.4 + Math.random() * 0.4, farbe, r: 1.3 + Math.random() * 1.4, g: 260 });
  }
}

// ---------- Eingabe ----------
const TASTEN = {
  ArrowLeft: 'links', KeyA: 'links', ArrowRight: 'rechts', KeyD: 'rechts',
  ArrowUp: 'hoch', KeyW: 'hoch', ArrowDown: 'runter', KeyS: 'runter',
  Space: 'sprung', KeyJ: 'sprung', KeyK: 'sprung', ShiftLeft: 'sprung',
};
window.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea, select')) return;
  const t = TASTEN[e.code];
  if (t && (modus === 'laeuft' || modus === 'bereit')) {
    e.preventDefault();
    tasten.add(t);
    weckeTon();
    return;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    if (modus === 'pause') fortsetzen();
    else if (['laeuft', 'bereit'].includes(modus)) pausieren(e.code === 'Escape');
    else if (modus === 'menue' && spiel && e.code === 'Escape' && !el.weiter.hidden) fortsetzen();
  } else if (e.code === 'Enter' || e.code === 'Space') {
    if (modus === 'vorbei') {
      e.preventDefault();
      el.endeNochmal.click();
    } else if (modus === 'pause') {
      e.preventDefault();
      fortsetzen();
    }
  }
});
window.addEventListener('keyup', (e) => {
  const t = TASTEN[e.code];
  if (t) tasten.delete(t);
});
window.addEventListener('blur', () => {
  tasten.clear();
  kreuzLoslassen();
  sprungFinger = false;
  if (['laeuft', 'bereit'].includes(modus)) pausieren(false);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ['laeuft', 'bereit'].includes(modus)) pausieren(false);
});
function weckeTon() {
  if (audio?.state === 'suspended') audio.resume();
}

// Steuerkreuz: ein Finger, Richtung aus dem Winkel zur Mitte (auch Schräg = laufen + klettern)
let kreuzFinger = null;
function kreuzSetzen(e) {
  const r = el.kreuz.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2);
  const dy = e.clientY - (r.top + r.height / 2);
  const tot = r.width * 0.1;
  const a = Math.atan2(dy, dx);
  const weit = Math.hypot(dx, dy) > tot;
  kreuzRichtung.rechts = weit && Math.abs(a) < Math.PI * 0.36;
  kreuzRichtung.links = weit && Math.abs(a) > Math.PI * 0.64;
  kreuzRichtung.runter = weit && a > Math.PI * 0.18 && a < Math.PI * 0.82;
  kreuzRichtung.hoch = weit && a < -Math.PI * 0.18 && a > -Math.PI * 0.82;
  for (const [k, cl] of [['hoch', 'k-hoch'], ['runter', 'k-runter'], ['links', 'k-links'], ['rechts', 'k-rechts']]) {
    el.kreuz.querySelector('.' + cl).classList.toggle('an', kreuzRichtung[k]);
  }
}
function kreuzLoslassen() {
  kreuzFinger = null;
  for (const k of Object.keys(kreuzRichtung)) kreuzRichtung[k] = false;
  el.kreuz.querySelectorAll('i').forEach((i) => i.classList.remove('an'));
}
el.kreuz.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  kreuzFinger = e.pointerId;
  try {
    el.kreuz.setPointerCapture(e.pointerId);
  } catch {
    /* egal */
  }
  weckeTon();
  kreuzSetzen(e);
});
el.kreuz.addEventListener('pointermove', (e) => {
  if (e.pointerId === kreuzFinger) kreuzSetzen(e);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  el.kreuz.addEventListener(ev, (e) => {
    if (e.pointerId === kreuzFinger) kreuzLoslassen();
  });
}
el.sprung.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sprungFinger = true;
  el.sprung.classList.add('an');
  weckeTon();
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
  el.sprung.addEventListener(ev, () => {
    sprungFinger = false;
    el.sprung.classList.remove('an');
  });
}
el.buehne.addEventListener('contextmenu', (e) => e.preventDefault());
// Touch-Steuerung zeigen, sobald ein Finger benutzt wird (oder das Gerät grob zeigt)
function setzeTouch(an) {
  el.buehne.classList.toggle('touch', an);
  groesse();
}
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && !el.buehne.classList.contains('touch')) setzeTouch(true);
});

// ---------- Menü, Pause ----------
function pausieren(menue) {
  if (!spiel) return;
  modus = 'pause';
  tasten.clear();
  kreuzLoslassen();
  if (menue) zeigeMenue();
  else el.pause.hidden = false;
}
function fortsetzen() {
  if (!spiel || !welt) return;
  el.pause.hidden = true;
  el.menue.hidden = true;
  modus = welt.ende ? modus : 'bereit';
  modusZeit = 0.2;
  akku = 0;
}
function zeigeMenue() {
  zeigeMenueInhalt();
  el.menue.hidden = false;
  el.pause.hidden = true;
  if (modus !== 'pause' && modus !== 'vorbei') modus = 'menue';
}
function zeigeMenueInhalt() {
  el.weiter.hidden = !(spiel && modus === 'pause');
  el.levels.innerHTML = LEVELS.map(
    (L) => `<button type="button" class="tu-level" data-nr="${L.nr}" ${L.nr > stand.frei ? 'disabled' : ''}>
      <b>${L.nr > stand.frei ? '🔒' : L.nr}</b><span>${L.name}</span><small>${L.nr > stand.frei ? 'gesperrt' : L.nr === 1 ? 'Start' : 'Start hier'}</small></button>`
  ).join('');
  el.liste.innerHTML = stand.liste.length
    ? stand.liste
        .map((e) => `<li><b>${e.punkte.toLocaleString('de-DE')}</b> <span>Stockwerk ${e.level}${e.runde > 1 ? ` · Runde ${e.runde}` : ''} · ${e.datum.split('-').reverse().join('.')}</span></li>`)
        .join('')
    : '<li class="leer">Noch keine Einträge. Viel Glück!</li>';
}
el.levels.addEventListener('click', (e) => {
  const b = e.target.closest('.tu-level');
  if (!b || b.disabled) return;
  weckeTon();
  neuesSpiel(Number(b.dataset.nr));
});
el.weiter.addEventListener('click', fortsetzen);
el.menueKnopf.addEventListener('click', () => {
  if (['laeuft', 'bereit'].includes(modus)) pausieren(true);
  else if (modus === 'pause') zeigeMenue();
  else if (modus !== 'menue') zeigeMenue();
});
el.pauseKnopf.addEventListener('click', () => {
  if (modus === 'pause') fortsetzen();
  else if (['laeuft', 'bereit'].includes(modus)) pausieren(false);
});
el.fortsetzen.addEventListener('click', fortsetzen);
el.aufgeben.addEventListener('click', () => {
  spiel.punkte += welt.punkte;
  welt.punkte = 0;
  el.pause.hidden = true;
  spielVorbei(false);
});
el.endeMenue.addEventListener('click', () => {
  el.ende.hidden = true;
  spiel = null;
  modus = 'menue';
  zeigeMenue();
});
el.endeNochmal.addEventListener('click', () => neuesSpiel(1));
el.ton.addEventListener('click', () => {
  stand.ton = !stand.ton;
  speichern();
  tonKnopf();
});

// ---------- Größe ----------
const ansicht = { s: 1, ox: 0, oy: 0, dpr: 1 };
function groesse() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = el.canvas.clientWidth;
  const h = el.canvas.clientHeight;
  el.canvas.width = Math.round(w * dpr);
  el.canvas.height = Math.round(h * dpr);
  ansicht.dpr = dpr;
  const touch = el.buehne.classList.contains('touch');
  const oben = 82; // Kopfleiste + Stockwerk
  let breite = w - 8;
  let hoehe = h - oben - 6;
  if (touch) {
    const hoch = h > w * 1.15;
    if (hoch) {
      const kreuz = Math.min(160, Math.max(120, w * 0.36));
      el.buehne.style.setProperty('--tu-kreuz', `${kreuz}px`);
      el.buehne.style.setProperty('--tu-sprungknopf', `${Math.round(kreuz * 0.68)}px`);
      hoehe = h - oben - kreuz - 26;
    } else {
      const kreuz = Math.min(170, Math.max(120, h * 0.3));
      el.buehne.style.setProperty('--tu-kreuz', `${kreuz}px`);
      el.buehne.style.setProperty('--tu-sprungknopf', `${Math.round(kreuz * 0.7)}px`);
      breite = w - 2 * (kreuz + 26);
      if (breite < 260) breite = w - 8; // sehr schmal: Knöpfe liegen über dem Spielfeld
    }
  }
  ansicht.s = Math.max(0.3, Math.min(breite / W, hoehe / H));
  ansicht.ox = (w - W * ansicht.s) / 2;
  ansicht.oy = oben + Math.max(0, (hoehe - H * ansicht.s) / 2);
  hintergrund = null;
}
new ResizeObserver(groesse).observe(el.canvas);

// ---------- Zeichnen ----------
const F = {
  traeger: '#b5562a', traegerHell: '#e8894a', traegerDunkel: '#6e2a12', niete: '#ffd27a',
  messing: '#e2b04a', messingHell: '#ffe3a0', messingDunkel: '#8a5a14',
  band: '#2b2226', bandHell: '#4a3a40',
  fina: { haut: '#ffd9b3', haar: '#e8642c', anzug: '#1fa39a', anzugDunkel: '#137269', hemd: '#fff3dc', stiefel: '#5a3416', brille: '#f5c542' },
};
let hintergrund = null; // vorgezeichnete Wand

function baueHintergrund() {
  const c = document.createElement('canvas');
  const s = ansicht.s * ansicht.dpr;
  c.width = Math.ceil(W * s);
  c.height = Math.ceil(H * s);
  const g = c.getContext('2d');
  g.scale(s, s);
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2a0d16');
  grad.addColorStop(1, '#170609');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // Ziegel
  g.strokeStyle = '#ffffff08';
  g.lineWidth = 1;
  for (let y = 0; y < H; y += 12) {
    g.beginPath();
    g.moveTo(0, y + 0.5);
    g.lineTo(W, y + 0.5);
    g.stroke();
    const v = (y / 12) % 2 ? 12 : 0;
    for (let x = v; x < W; x += 24) {
      g.beginPath();
      g.moveTo(x + 0.5, y);
      g.lineTo(x + 0.5, y + 12);
      g.stroke();
    }
  }
  // Fenster (Spitzbögen) mit Nachthimmel
  for (const [fx, fy] of [[40, 30], [380, 250], [24, 330]]) {
    g.save();
    g.beginPath();
    g.moveTo(fx, fy + 50);
    g.lineTo(fx, fy + 16);
    g.quadraticCurveTo(fx + 16, fy - 6, fx + 32, fy + 16);
    g.lineTo(fx + 32, fy + 50);
    g.closePath();
    g.fillStyle = '#0e1430';
    g.fill();
    g.clip();
    g.fillStyle = '#ffffffaa';
    for (let i = 0; i < 6; i++) g.fillRect(fx + ((i * 13) % 30), fy + 8 + ((i * 17) % 38), 1, 1);
    g.restore();
    g.strokeStyle = '#5a2a18';
    g.lineWidth = 3;
    g.stroke();
    g.beginPath();
    g.moveTo(fx + 16, fy + 4);
    g.lineTo(fx + 16, fy + 50);
    g.moveTo(fx, fy + 30);
    g.lineTo(fx + 32, fy + 30);
    g.lineWidth = 1.5;
    g.stroke();
  }
  // großes Zifferblatt hinten
  const cx = 300;
  const cy = 330;
  const r = 120;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = '#f5c5420c';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = '#f5c54220';
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
    g.lineTo(cx + Math.cos(a) * (r - (i % 3 ? 16 : 26)), cy + Math.sin(a) * (r - (i % 3 ? 16 : 26)));
    g.lineWidth = i % 3 ? 2 : 4;
    g.strokeStyle = '#f5c54230';
    g.stroke();
  }
  // statische Bauteile: Leitern und Träger ohne Band/Lift
  for (const l of level.leitern) zeichneLeiter(g, l);
  level.plattformen.forEach((p) => {
    if (!p.lift && !p.band) zeichneTraeger(g, p);
  });
  hintergrund = { c, nr: level.nr };
}

function zeichneTraeger(g, p) {
  const d = 7;
  g.beginPath();
  g.moveTo(p.x1, p.y1);
  g.lineTo(p.x2, p.y2);
  g.lineTo(p.x2, p.y2 + d);
  g.lineTo(p.x1, p.y1 + d);
  g.closePath();
  const grad = g.createLinearGradient(0, Math.min(p.y1, p.y2), 0, Math.max(p.y1, p.y2) + d);
  grad.addColorStop(0, F.traegerHell);
  grad.addColorStop(0.35, F.traeger);
  grad.addColorStop(1, F.traegerDunkel);
  g.fillStyle = grad;
  g.fill();
  // Fachwerk
  g.strokeStyle = '#00000055';
  g.lineWidth = 1;
  g.beginPath();
  const len = p.x2 - p.x1;
  const n = Math.max(1, Math.round(len / 14));
  for (let i = 0; i < n; i++) {
    const xa = p.x1 + (len * i) / n;
    const xb = p.x1 + (len * (i + 1)) / n;
    const ya = flaeche(p, xa) + 1.5;
    const yb = flaeche(p, xb) + 1.5;
    if (i % 2) {
      g.moveTo(xa, ya);
      g.lineTo(xb, yb + d - 3);
    } else {
      g.moveTo(xa, ya + d - 3);
      g.lineTo(xb, yb);
    }
  }
  g.stroke();
  // Oberkante + Nieten
  g.beginPath();
  g.moveTo(p.x1, p.y1 + 0.5);
  g.lineTo(p.x2, p.y2 + 0.5);
  g.strokeStyle = '#ffd59a';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = F.niete;
  for (let x = p.x1 + 5; x < p.x2 - 2; x += 14) {
    g.beginPath();
    g.arc(x, flaeche(p, x) + d / 2 + 0.5, 1, 0, Math.PI * 2);
    g.fill();
  }
}

function zeichneBand(g, p, t) {
  const d = 7;
  const y = p.y1;
  g.fillStyle = F.band;
  g.beginPath();
  g.roundRect(p.x1, y, p.x2 - p.x1, d, 3.5);
  g.fill();
  // Pfeile, die sich mitbewegen
  const v = bandTempo(welt, p);
  const off = ((t * v) % 16 + 16) % 16;
  g.save();
  g.beginPath();
  g.rect(p.x1 + 3, y, p.x2 - p.x1 - 6, d);
  g.clip();
  g.strokeStyle = '#f5c54299';
  g.lineWidth = 1.3;
  const dir = Math.sign(v) || 1;
  for (let x = p.x1 - 16 + off; x < p.x2 + 16; x += 16) {
    g.beginPath();
    g.moveTo(x - 2 * dir, y + 1.5);
    g.lineTo(x + 2 * dir, y + d / 2);
    g.lineTo(x - 2 * dir, y + d - 1.5);
    g.stroke();
  }
  g.restore();
  // Rollen an den Enden
  for (const x of [p.x1 + 3.5, p.x2 - 3.5]) {
    g.beginPath();
    g.arc(x, y + d / 2, 4.2, 0, Math.PI * 2);
    g.fillStyle = F.messing;
    g.fill();
    g.save();
    g.translate(x, y + d / 2);
    g.rotate((t * v) / 4);
    g.strokeStyle = F.messingDunkel;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-3, 0);
    g.lineTo(3, 0);
    g.moveTo(0, -3);
    g.lineTo(0, 3);
    g.stroke();
    g.restore();
  }
}

function zeichneLift(g, p) {
  const y = p.y1;
  const mx = (p.x1 + p.x2) / 2;
  // Seile bis zur Decke
  g.strokeStyle = '#8a6a4a';
  g.lineWidth = 1;
  g.setLineDash([2, 2]);
  g.beginPath();
  g.moveTo(p.x1 + 6, 0);
  g.lineTo(p.x1 + 6, y);
  g.moveTo(p.x2 - 6, 0);
  g.lineTo(p.x2 - 6, y);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = F.messing;
  g.beginPath();
  g.roundRect(p.x1, y, p.x2 - p.x1, 6, 2);
  g.fill();
  g.fillStyle = F.messingDunkel;
  g.fillRect(p.x1 + 2, y + 4, p.x2 - p.x1 - 4, 2);
  g.strokeStyle = F.messingHell;
  g.beginPath();
  g.moveTo(p.x1 + 1, y + 0.5);
  g.lineTo(p.x2 - 1, y + 0.5);
  g.stroke();
  g.fillStyle = '#6e2a12';
  g.beginPath();
  g.arc(mx, y + 3, 1.6, 0, Math.PI * 2);
  g.fill();
}

function zeichneLeiter(g, l) {
  const breite = 5;
  g.strokeStyle = l.kaputt ? '#8a6a3a' : F.messing;
  g.lineWidth = 1.6;
  g.beginPath();
  if (l.kaputt) {
    const mitte = (l.oben + l.unten) / 2;
    const luecke = (l.unten - l.oben) * 0.18;
    g.moveTo(l.x - breite, l.oben);
    g.lineTo(l.x - breite, mitte - luecke);
    g.moveTo(l.x + breite, l.oben);
    g.lineTo(l.x + breite, mitte - luecke * 0.6);
    g.moveTo(l.x - breite - 1, mitte + luecke * 0.7);
    g.lineTo(l.x - breite, l.unten);
    g.moveTo(l.x + breite + 1.5, mitte + luecke);
    g.lineTo(l.x + breite, l.unten);
  } else {
    g.moveTo(l.x - breite, l.oben - 1);
    g.lineTo(l.x - breite, l.unten);
    g.moveTo(l.x + breite, l.oben - 1);
    g.lineTo(l.x + breite, l.unten);
  }
  g.stroke();
  g.lineWidth = 1.2;
  g.beginPath();
  for (let y = l.oben + 5; y < l.unten - 1; y += 7) {
    if (l.kaputt && Math.abs(y - (l.oben + l.unten) / 2) < (l.unten - l.oben) * 0.2) continue;
    g.moveTo(l.x - breite, y);
    g.lineTo(l.x + breite, y);
  }
  g.stroke();
}

function zahnrad(g, x, y, r, dreh, farbe, dunkel) {
  g.save();
  g.translate(x, y);
  g.rotate(dreh);
  g.beginPath();
  const z = 8;
  for (let i = 0; i < z * 2; i++) {
    const a = (i / (z * 2)) * Math.PI * 2;
    const rr = i % 2 ? r * 0.78 : r;
    g.lineTo(Math.cos(a - 0.12) * rr, Math.sin(a - 0.12) * rr);
    g.lineTo(Math.cos(a + 0.12) * rr, Math.sin(a + 0.12) * rr);
  }
  g.closePath();
  g.fillStyle = farbe;
  g.fill();
  g.strokeStyle = dunkel;
  g.lineWidth = 0.8;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, r * 0.45, 0, Math.PI * 2);
  g.strokeStyle = dunkel;
  g.lineWidth = 1;
  g.stroke();
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    const a = (i / 4) * Math.PI * 2;
    g.lineTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, r * 0.16, 0, Math.PI * 2);
  g.fillStyle = dunkel;
  g.fill();
  g.restore();
}

function zeichneGegner(g, e, t) {
  if (e.art === 'rad') {
    const cy = e.y - e.r;
    if (e.schwer) {
      g.save();
      g.shadowColor = '#ff6a2a';
      g.shadowBlur = 6;
      zahnrad(g, e.x, cy, e.r + 1, e.dreh, '#5a5f6e', '#22252e');
      g.restore();
      g.fillStyle = '#ff7a2a';
      g.beginPath();
      g.arc(e.x, cy, 1.6, 0, Math.PI * 2);
      g.fill();
    } else zahnrad(g, e.x, cy, e.r, e.dreh, F.messing, F.messingDunkel);
  } else if (e.art === 'feder') {
    const q = e.quetsch || 0;
    const h = 14 * (1 - q * 0.45) + Math.min(4, Math.max(0, -e.vy / 60));
    const b = 7;
    g.save();
    g.translate(e.x, e.y);
    g.strokeStyle = '#d9dde6';
    g.lineWidth = 1.6;
    g.beginPath();
    const n = 5;
    for (let i = 0; i <= n * 2; i++) {
      const y = -(i / (n * 2)) * h;
      const x = i % 2 ? b : -b;
      if (i === 0) g.moveTo(0, 0);
      g.lineTo(x * (i === 0 || i === n * 2 ? 0 : 1), y);
    }
    g.stroke();
    g.fillStyle = '#c8102e';
    g.beginPath();
    g.roundRect(-b - 1, -h - 3, 2 * b + 2, 3, 1.5);
    g.fill();
    g.fillStyle = '#7a7f8e';
    g.fillRect(-b - 1, -1.5, 2 * b + 2, 2);
    g.restore();
  } else {
    // Funke
    const cy = e.y - 6;
    const flacker = Math.sin(t * 40 + e.id) * 0.5 + 0.5;
    g.save();
    g.shadowColor = '#7fdcff';
    g.shadowBlur = 10;
    g.fillStyle = '#bff0ff';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + t * 6;
      const rr = i % 2 ? 3 : 7 + flacker * 2;
      g.lineTo(e.x + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
    g.restore();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(e.x, cy, 3.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1a2a6a';
    g.fillRect(e.x - 2 + e.dir, cy - 1.5, 1.2, 2);
    g.fillRect(e.x + 0.8 + e.dir, cy - 1.5, 1.2, 2);
  }
}

function zeichneItem(g, it, t) {
  const bob = Math.sin(t * 3 + it.x) * 1.5;
  const x = it.x;
  const y = it.y - 9 + bob;
  g.save();
  g.translate(x, y);
  if (it.typ === 'schild') {
    g.shadowColor = '#ffd34d';
    g.shadowBlur = 8 + Math.sin(t * 6) * 3;
    g.fillStyle = '#ffd34d';
    g.beginPath();
    g.moveTo(0, -7);
    g.lineTo(6, -4.5);
    g.lineTo(5, 2);
    g.lineTo(0, 7);
    g.lineTo(-5, 2);
    g.lineTo(-6, -4.5);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#7a3a06';
    g.beginPath();
    g.moveTo(1, -4.5);
    g.lineTo(-2, 1);
    g.lineTo(0.5, 1);
    g.lineTo(-1, 5);
    g.lineTo(2.5, -0.5);
    g.lineTo(0, -0.5);
    g.closePath();
    g.fill();
  } else if (it.typ === 'schluessel') {
    g.rotate(Math.sin(t * 2 + it.x) * 0.3);
    g.shadowColor = '#ffe08a';
    g.shadowBlur = 6;
    g.strokeStyle = '#ffd34d';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, -4, 3, 0, Math.PI * 2);
    g.moveTo(0, -1);
    g.lineTo(0, 7);
    g.moveTo(0, 4);
    g.lineTo(3, 4);
    g.moveTo(0, 6.5);
    g.lineTo(2.5, 6.5);
    g.stroke();
  } else if (it.typ === 'oel') {
    g.fillStyle = '#c8102e';
    g.beginPath();
    g.roundRect(-5, -3, 9, 9, 2);
    g.fill();
    g.strokeStyle = '#e2b04a';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(4, -1);
    g.lineTo(8, -6);
    g.moveTo(-3, -3);
    g.quadraticCurveTo(-0.5, -8, 2, -3);
    g.stroke();
  } else if (it.typ === 'lupe') {
    g.strokeStyle = '#e2b04a';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(-1, -2, 4, 0, Math.PI * 2);
    g.moveTo(2, 1);
    g.lineTo(6, 6);
    g.stroke();
    g.fillStyle = '#9be7ff55';
    g.beginPath();
    g.arc(-1, -2, 3, 0, Math.PI * 2);
    g.fill();
  } else if (it.typ === 'uhr') {
    g.fillStyle = '#e2b04a';
    g.beginPath();
    g.arc(0, 0, 6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff3dc';
    g.beginPath();
    g.arc(0, 0, 4.4, 0, Math.PI * 2);
    g.fill();
    g.fillRect(-1, -8.5, 2, 2.5);
    g.strokeStyle = '#3a1606';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(t * 2) * 3.4, Math.sin(t * 2) * 3.4);
    g.moveTo(0, 0);
    g.lineTo(0, -2.6);
    g.stroke();
  }
  g.restore();
}

function zeichneZiel(g, t) {
  const z = level.ziel;
  const mx = (z.x1 + z.x2) / 2;
  const y = z.y2 - 2;
  const offen = welt.schluessel >= welt.schluesselNoetig;
  if (level.herzfeder) {
    // Käfig mit der Herzfeder
    g.save();
    g.translate(mx, y);
    const glanz = Math.sin(t * 3) * 0.5 + 0.5;
    g.shadowColor = '#ffd34d';
    g.shadowBlur = 10 + glanz * 8;
    g.strokeStyle = '#ffd34d';
    g.lineWidth = 2;
    g.beginPath();
    for (let a = 0; a < Math.PI * 7; a += 0.2) {
      const r = 1 + a * 0.6;
      g.lineTo(Math.cos(a + t) * r * 0.9, -14 + Math.sin(a + t) * r * 0.9);
    }
    g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = offen ? '#8a6a3a' : '#c9ccd6';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let x = -16; x <= 16; x += 5.3) {
      if (offen && x > -6 && x < 6) continue;
      g.moveTo(x, 0);
      g.lineTo(x, -28 + Math.abs(x) * 0.25);
    }
    g.moveTo(-17, 0);
    g.lineTo(17, 0);
    g.stroke();
    g.beginPath();
    g.arc(0, -30, 17, Math.PI * 1.08, Math.PI * 1.92);
    g.stroke();
    g.restore();
  } else {
    // Luke / goldene Glocke als Ziel
    g.save();
    g.translate(mx, y);
    g.fillStyle = offen ? '#f5c542' : '#7a6a5a';
    g.beginPath();
    g.moveTo(-9, 0);
    g.quadraticCurveTo(-9, -16, 0, -17);
    g.quadraticCurveTo(9, -16, 9, 0);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffe9a3';
    g.fillRect(-10, -1.5, 20, 2);
    g.beginPath();
    g.arc(Math.sin(t * 4) * 1.5, 1.5, 1.8, 0, Math.PI * 2);
    g.fillStyle = '#8a5a14';
    g.fill();
    g.restore();
    if (welt.schluesselNoetig && !offen) {
      g.fillStyle = '#ff9b6b';
      g.font = '600 8px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(`🗝 ${welt.schluessel}/${welt.schluesselNoetig}`, mx, y - 22);
    }
  }
}

function zeichneOfen(g, t) {
  const o = level.ofen;
  if (!o) return;
  g.save();
  g.translate(o.x, o.y);
  // Flammen
  for (let i = 0; i < 4; i++) {
    const h = 8 + Math.sin(t * 12 + i * 2) * 3;
    g.fillStyle = i % 2 ? '#ffb347' : '#ff5a1f';
    g.beginPath();
    g.moveTo(-10 + i * 6, -14);
    g.quadraticCurveTo(-8 + i * 6, -14 - h, -5 + i * 6, -14);
    g.fill();
  }
  // Tiegel
  const grad = g.createLinearGradient(0, -16, 0, 0);
  grad.addColorStop(0, '#6a6f7e');
  grad.addColorStop(1, '#2a2d36');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(-14, -15);
  g.lineTo(14, -15);
  g.lineTo(11, 0);
  g.lineTo(-11, 0);
  g.closePath();
  g.fill();
  g.fillStyle = '#ff7a2a';
  g.fillRect(-12, -16, 24, 2.5);
  g.fillStyle = '#ffd27a';
  g.font = 'bold 6px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('OFEN', 0, -6);
  g.restore();
}

// Krächz, der Uhrwerk-Rabe (rund 46 hoch)
function zeichneKraechz(g, t) {
  const k = welt.kraechz;
  let { x, y } = level.kraechz;
  let blick = level.kraechz.blick;
  let flug = 0;
  if (modus === 'geschafft') {
    flug = Math.max(0, modusZeit - 0.4);
    y -= flug * flug * 90;
    x += Math.sin(flug * 6) * 6;
  }
  const ausholen = modus !== 'geschafft' && k.timer < 0.55 ? 1 - k.timer / 0.55 : 0;
  const wurf = k.seitWurf < 0.3 ? 1 - k.seitWurf / 0.3 : 0;
  g.save();
  g.translate(x, y);
  g.scale(blick, 1);
  // Aufziehschlüssel auf dem Rücken
  g.save();
  g.translate(12, -30);
  g.rotate(t * 2);
  g.fillStyle = F.messing;
  g.fillRect(-1.2, -1.2, 2.4, 2.4);
  g.beginPath();
  g.ellipse(-5, 0, 4.5, 2.6, 0, 0, Math.PI * 2);
  g.ellipse(5, 0, 4.5, 2.6, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Beine
  g.strokeStyle = '#3a3f4a';
  g.lineWidth = 2;
  if (!flug) {
    g.beginPath();
    g.moveTo(-4, -10);
    g.lineTo(-5, 0);
    g.lineTo(-9, 0);
    g.moveTo(4, -10);
    g.lineTo(4, 0);
    g.lineTo(0, 0);
    g.stroke();
  }
  // Schwanz
  g.fillStyle = '#2b2f3a';
  g.beginPath();
  g.moveTo(10, -16);
  g.lineTo(24, -8);
  g.lineTo(22, -4);
  g.lineTo(8, -10);
  g.fill();
  // Körper
  const grad = g.createLinearGradient(0, -40, 0, -8);
  grad.addColorStop(0, '#4a5060');
  grad.addColorStop(1, '#1e2129');
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(0, -22, 14, 14, 0, 0, Math.PI * 2);
  g.fill();
  // Bauchplatte mit Zahnrad
  g.fillStyle = '#6a5030';
  g.beginPath();
  g.ellipse(-5, -18, 7, 9, 0, 0, Math.PI * 2);
  g.fill();
  zahnrad(g, -5, -18, 4.5, t * 1.5, F.messing, F.messingDunkel);
  // Kopf
  g.fillStyle = '#2b2f3a';
  g.beginPath();
  g.ellipse(-9, -38, 9, 8, 0, 0, Math.PI * 2);
  g.fill();
  // Federbüschel
  g.beginPath();
  g.moveTo(-6, -45);
  g.lineTo(-2, -52);
  g.lineTo(-3, -44);
  g.lineTo(2, -48);
  g.lineTo(-1, -41);
  g.fill();
  // Schnabel (offen beim Wurf)
  g.fillStyle = '#e2a23a';
  const auf = wurf * 4 + Math.max(0, Math.sin(t * 9)) * 0.6;
  g.beginPath();
  g.moveTo(-15, -41);
  g.lineTo(-27, -38 - auf * 0.3);
  g.lineTo(-15, -36);
  g.fill();
  g.fillStyle = '#b5761a';
  g.beginPath();
  g.moveTo(-15, -36);
  g.lineTo(-24, -35 + auf);
  g.lineTo(-14, -33);
  g.fill();
  // Auge
  g.save();
  g.shadowColor = '#ff2a2a';
  g.shadowBlur = 6;
  g.fillStyle = '#ff3a2a';
  g.beginPath();
  g.arc(-11, -40, 2.4, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.fillStyle = '#e2b04a';
  g.beginPath();
  g.arc(-11, -40, 3.6, 0, Math.PI * 2);
  g.lineWidth = 1;
  g.strokeStyle = '#e2b04a';
  g.stroke();
  // Flügel (holt aus, wirft)
  g.save();
  g.translate(4, -28);
  const winkel = flug ? Math.sin(flug * 18) * 1.1 - 0.4 : -ausholen * 1.4 + wurf * 0.9;
  g.rotate(winkel);
  g.fillStyle = '#3a404e';
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(-8, 6, -20, 12);
  g.lineTo(-14, 14);
  g.lineTo(-17, 17);
  g.lineTo(-8, 15);
  g.quadraticCurveTo(4, 10, 6, 2);
  g.closePath();
  g.fill();
  g.strokeStyle = F.messing;
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-2, 4);
  g.lineTo(-14, 12);
  g.moveTo(2, 6);
  g.lineTo(-8, 14);
  g.stroke();
  // Zahnrad in der Klaue beim Ausholen
  if (ausholen > 0.2 && level.wurf.art !== 'feder') zahnrad(g, -20, 12, 6, t * 4, F.messing, F.messingDunkel);
  g.restore();
  g.restore();
}

// Fina, die Uhrmacherin (rund 20 hoch)
function zeichneFina(g, t) {
  const s = welt.fina;
  const f = F.fina;
  g.save();
  g.translate(s.x, s.y);
  if (modus === 'tot') {
    const z = Math.min(1, modusZeit / 0.8);
    g.translate(0, -8);
    g.rotate(z * Math.PI * 4 * (1 - z * 0.5));
    g.translate(0, 8);
    if (modusZeit > 1.0) g.globalAlpha = Math.max(0, 1 - (modusZeit - 1) / 0.8);
  }
  const blick = s.blick;
  const leiter = s.zustand === 'leiter';
  g.scale(leiter ? 1 : blick, 1);
  // Schild
  if (welt.schild > 0 && modus !== 'tot') {
    const blink = welt.schild < 1.5 && Math.floor(t * 10) % 2;
    if (!blink) {
      g.save();
      g.shadowColor = '#ffd34d';
      g.shadowBlur = 12;
      g.strokeStyle = `rgba(255, 211, 77, ${0.6 + Math.sin(t * 12) * 0.3})`;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(0, -10, 12, 14, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  }
  const schritt = s.laeuft ? Math.sin(t * 16) : 0;
  const luft = s.zustand === 'luft';
  // Beine / Stiefel
  g.fillStyle = f.anzugDunkel;
  if (leiter) {
    const k = s.klettert ? Math.sin(t * 14) * 2 : 0;
    g.fillRect(-4, -8 + k, 3, 6);
    g.fillRect(1, -8 - k, 3, 6);
    g.fillStyle = f.stiefel;
    g.fillRect(-4.5, -2 + k, 4, 2.5);
    g.fillRect(0.5, -2 - k, 4, 2.5);
  } else if (luft) {
    g.fillRect(-4, -8, 3, 5);
    g.fillRect(1, -9, 3, 5);
    g.fillStyle = f.stiefel;
    g.fillRect(-5, -3.5, 4.5, 2.5);
    g.fillRect(1, -4.5, 4.5, 2.5);
  } else {
    g.save();
    g.translate(-2, -8);
    g.rotate(schritt * 0.5);
    g.fillRect(-1.5, 0, 3, 6);
    g.fillStyle = f.stiefel;
    g.fillRect(-2, 5.5, 4.5, 2.5);
    g.restore();
    g.fillStyle = f.anzugDunkel;
    g.save();
    g.translate(2, -8);
    g.rotate(-schritt * 0.5);
    g.fillRect(-1.5, 0, 3, 6);
    g.fillStyle = f.stiefel;
    g.fillRect(-2, 5.5, 4.5, 2.5);
    g.restore();
  }
  // Körper (Latzhose)
  g.fillStyle = f.hemd;
  g.beginPath();
  g.roundRect(-4.5, -15, 9, 8, 2);
  g.fill();
  g.fillStyle = f.anzug;
  g.beginPath();
  g.roundRect(-4.5, -12, 9, 5.5, 1.5);
  g.fill();
  g.fillRect(-3.5, -15, 1.5, 3);
  g.fillRect(2, -15, 1.5, 3);
  // Werkzeuggürtel
  g.fillStyle = '#7a4a1a';
  g.fillRect(-5, -8.5, 10, 1.8);
  g.fillStyle = F.messing;
  g.fillRect(2.5, -8.7, 1.6, 3);
  // Arme
  g.strokeStyle = f.haut;
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.beginPath();
  if (leiter) {
    const k = s.klettert ? Math.sin(t * 14) * 2 : 0;
    g.moveTo(-4, -14);
    g.lineTo(-5, -19 - k);
    g.moveTo(4, -14);
    g.lineTo(5, -19 + k);
  } else if (luft) {
    g.moveTo(-4, -14);
    g.lineTo(-7, -19);
    g.moveTo(4, -14);
    g.lineTo(7, -18);
  } else {
    g.moveTo(-4, -14);
    g.lineTo(-5 - schritt * 1.5, -9);
    g.moveTo(4, -14);
    g.lineTo(5 + schritt * 1.5, -9);
  }
  g.stroke();
  g.lineCap = 'butt';
  // Kopf
  g.fillStyle = f.haut;
  g.beginPath();
  g.arc(0, -19, 4.3, 0, Math.PI * 2);
  g.fill();
  // Haare + Zopf
  g.fillStyle = f.haar;
  g.beginPath();
  g.arc(0, -20, 4.6, Math.PI * 1.05, Math.PI * 2.05);
  g.fill();
  if (!leiter) {
    const wipp = s.laeuft ? Math.sin(t * 16) * 1.2 : 0;
    g.beginPath();
    g.ellipse(-5.5, -18 + wipp, 2, 3.4, 0.5, 0, Math.PI * 2);
    g.fill();
  } else {
    g.beginPath();
    g.ellipse(0, -15.5, 2, 3, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Schutzbrille
  g.fillStyle = f.brille;
  g.fillRect(-4.6, -23, 9.2, 1.6);
  if (!leiter) {
    g.fillStyle = '#9be7ff';
    g.beginPath();
    g.arc(2.2, -22.2, 1.5, 0, Math.PI * 2);
    g.fill();
    // Auge
    g.fillStyle = '#2a0e19';
    g.fillRect(2.2, -19.5, 1.2, 1.6);
  } else {
    g.fillStyle = '#9be7ff';
    g.beginPath();
    g.arc(-2, -22.2, 1.4, 0, Math.PI * 2);
    g.arc(2, -22.2, 1.4, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function zeichne(now) {
  const t = performance.now() / 1000;
  const w = el.canvas.width;
  const h = el.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#12050a';
  ctx.fillRect(0, 0, w, h);
  if (!welt) {
    welt = neueWelt(level, { seed: 7 });
  }
  if (!hintergrund || hintergrund.nr !== level.nr) baueHintergrund();
  const s = ansicht.s * ansicht.dpr;
  ctx.setTransform(s, 0, 0, s, ansicht.ox * ansicht.dpr, ansicht.oy * ansicht.dpr);
  // Rahmen
  ctx.fillStyle = '#5a1a10';
  ctx.fillRect(-4, -4, W + 8, H + 8);
  ctx.drawImage(hintergrund.c, 0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  const zeit = welt.t;
  for (const p of welt.pl) {
    if (p.lift) zeichneLift(ctx, p);
    else if (p.band) zeichneBand(ctx, p, zeit);
  }
  zeichneOfen(ctx, t);
  zeichneZiel(ctx, t);
  for (const it of welt.items) if (!it.weg) zeichneItem(ctx, it, t);
  zeichneKraechz(ctx, t);
  for (const g of welt.gegner) zeichneGegner(ctx, g, t);
  if (welt.fina) zeichneFina(ctx, t);
  for (const p of partikel) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.dauer);
    ctx.fillStyle = p.farbe;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const tx of texte) {
    ctx.globalAlpha = Math.max(0, 1 - tx.t / 1.1);
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#2a0e19';
    ctx.strokeText(tx.text, tx.x, tx.y - tx.t * 18);
    ctx.fillStyle = tx.farbe || '#ffe9a3';
    ctx.fillText(tx.text, tx.x, tx.y - tx.t * 18);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Messingrahmen
  ctx.strokeStyle = '#e2b04a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-1, -1, W + 2, H + 2);
}

let zuletzt = performance.now();
function bild(now) {
  const dt = Math.min(0.1, (now - zuletzt) / 1000);
  zuletzt = now;
  if (modus !== 'menue' && modus !== 'pause' && modus !== 'vorbei') update(dt);
  else if (bannerBis && performance.now() > bannerBis) {
    el.banner.hidden = true;
    bannerBis = 0;
  }
  zeichne(now);
  requestAnimationFrame(bild);
}

// ---------- Start ----------
tonKnopf();
if (matchMedia('(pointer: coarse)').matches) el.buehne.classList.add('touch');
groesse();
zeigeMenue();
hudAktualisieren(true);
requestAnimationFrame(bild);

// Nur für automatische Tests/Screenshots: ?test
if (new URLSearchParams(location.search).has('test')) {
  window.turmuhr = { get welt() { return welt; }, get modus() { return modus; }, neuesSpiel, LEVELS, stand };
}
