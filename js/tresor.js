// Tresor: Block-Puzzle. Darstellung, Ziehen per Finger/Maus, Speichern.
import { N, FORMEN, leeresFeld, passt, passtIrgendwo, volleLinien, ablegen, neueTeile, spielVorbei } from './tresor-logic.js?v=mxq6320g';

const KEY = 'integrale.tresor';
const $ = (id) => document.getElementById(id);
const el = {
  feld: $('tr-feld'), effekte: $('tr-effekte'), ablage: $('tr-ablage'),
  punkte: $('tr-punkte'), rekord: $('tr-rekord'), serie: $('tr-serie'),
  ende: $('tr-ende'), endePunkte: $('tr-ende-punkte'), endeRekord: $('tr-ende-rekord'),
  nochmal: $('tr-nochmal'), neu: $('tr-neu'), ton: $('tr-ton'),
  stPartien: $('st-partien'), stLinien: $('st-linien'), stSerie: $('st-serie'), stSchnitt: $('st-schnitt'),
};
const plaetze = [...el.ablage.querySelectorAll('.tr-platz')];

// ---------- Speicherstand ----------
function laden() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return s && typeof s === 'object' ? s : {};
  } catch {
    return {};
  }
}
const stand = Object.assign({ rekord: 0, partien: 0, linien: 0, besteSerie: 0, summe: 0, ton: true, spiel: null }, laden());

function gueltigesSpiel(s) {
  return s && Array.isArray(s.feld) && s.feld.length === N * N && Array.isArray(s.teile) && s.teile.length === 3 &&
    s.teile.every((t) => t === null || (t && FORMEN[t.form] && t.farbe >= 1));
}
let spiel = gueltigesSpiel(stand.spiel) ? stand.spiel : null;
const speichern = () => {
  stand.spiel = spiel && !spiel.vorbei ? spiel : null;
  localStorage.setItem(KEY, JSON.stringify(stand));
};

function neuesSpiel() {
  const feld = leeresFeld();
  spiel = { feld, teile: neueTeile(feld), punkte: 0, serie: 0, vorbei: false };
  speichern();
  el.ende.hidden = true;
  zeichneFeld();
  zeichneAblage(true);
  anzeige();
}

// ---------- Ton ----------
let audio;
function ton(freq, dauer, laut = 0.08, typ = 'triangle', start = 0) {
  if (!stand.ton) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + start;
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = typ;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(laut, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dauer + 0.02);
  } catch {
    /* kein Ton verfügbar */
  }
}
const setzTon = () => { ton(180, 0.08, 0.12, 'square'); ton(520, 0.06, 0.05, 'triangle', 0.01); };
function knackTon(linien, serie) {
  const basis = 523 * Math.pow(2, Math.min(serie - 1, 6) / 12);
  const n = Math.min(3 + linien, 7);
  for (let i = 0; i < n; i++) ton(basis * Math.pow(2, [0, 4, 7, 12, 16, 19, 24][i] / 12), 0.22, 0.09, 'triangle', i * 0.06);
}
const endeTon = () => [392, 330, 262, 196].forEach((f, i) => ton(f, 0.35, 0.1, 'sine', i * 0.16));
const tonKnopf = () => (el.ton.textContent = stand.ton ? '🔊' : '🔇');

// ---------- Zeichnen ----------
const zellen = [];
for (let i = 0; i < N * N; i++) {
  const z = document.createElement('div');
  z.className = 'tr-zelle';
  el.feld.appendChild(z);
  zellen.push(z);
}

function zeichneFeld() {
  spiel.feld.forEach((f, i) => {
    zellen[i].className = 'tr-zelle' + (f ? ` stein f${f}` : '');
  });
}

/** Baut ein Teil aus Steinen mit Kantenlänge `zelle` und Abstand `spalt` (in px). */
function teilElement(t, zelle, spalt, klasse = 'tr-teil') {
  const form = FORMEN[t.form];
  const d = document.createElement('div');
  d.className = klasse;
  const schritt = zelle + spalt;
  d.style.width = `${form.b * schritt - spalt}px`;
  d.style.height = `${form.h * schritt - spalt}px`;
  for (const [r, c] of form.zellen) {
    const s = document.createElement('div');
    s.className = `stein f${t.farbe}`;
    Object.assign(s.style, { left: `${c * schritt}px`, top: `${r * schritt}px`, width: `${zelle}px`, height: `${zelle}px` });
    d.appendChild(s);
  }
  return d;
}

function masse() {
  const a = zellen[0].getBoundingClientRect(), b = zellen[1].getBoundingClientRect();
  return { zelle: a.width, schritt: b.left - a.left, spalt: b.left - a.right };
}

function zeichneAblage(neu = false) {
  const { zelle, spalt } = masse();
  const klein = zelle * 0.5, kleinSpalt = Math.max(1.5, spalt * 0.6);
  plaetze.forEach((p, i) => {
    p.innerHTML = '';
    const t = spiel.teile[i];
    p.classList.toggle('leer', !t);
    p.classList.remove('gezogen');
    p.classList.toggle('passt-nicht', !!t && !passtIrgendwo(spiel.feld, t.form));
    if (!t) return;
    const e = teilElement(t, klein, kleinSpalt);
    if (neu) {
      e.classList.add('kommt');
      e.style.animationDelay = `${i * 70}ms`;
    }
    p.appendChild(e);
  });
}

function anzeige(plus = false) {
  el.punkte.textContent = spiel.punkte.toLocaleString('de-DE');
  el.rekord.textContent = Math.max(stand.rekord, spiel.punkte).toLocaleString('de-DE');
  if (plus) {
    el.punkte.classList.remove('plus');
    void el.punkte.offsetWidth;
    el.punkte.classList.add('plus');
  }
  el.serie.hidden = spiel.serie < 2;
  el.serie.querySelector('strong').textContent = `×${spiel.serie}`;
  el.stPartien.textContent = stand.partien;
  el.stLinien.textContent = stand.linien.toLocaleString('de-DE');
  el.stSerie.textContent = stand.besteSerie;
  el.stSchnitt.textContent = stand.partien ? Math.round(stand.summe / stand.partien).toLocaleString('de-DE') : '–';
}

function textEffekt(html, xAnteil, yAnteil, gross = false) {
  const t = document.createElement('div');
  t.className = 'tr-text' + (gross ? ' gross' : '');
  t.innerHTML = html;
  t.style.left = `${Math.min(80, Math.max(20, xAnteil * 100))}%`;
  t.style.top = `${Math.min(85, Math.max(15, yAnteil * 100))}%`;
  el.effekte.appendChild(t);
  setTimeout(() => t.remove(), 1200);
}

// ---------- Vorschau ----------
let vorschau = [];
function vorschauWeg() {
  for (const i of vorschau) zellen[i].classList.remove('vorschau', 'linie', 'stein', ...[1, 2, 3, 4, 5, 6, 7].map((f) => `f${f}`));
  vorschau = [];
  zeichneFeld();
}
function zeigeVorschau(t, r0, c0) {
  vorschauWeg();
  if (r0 === null) return;
  for (const [r, c] of FORMEN[t.form].zellen) {
    const i = (r0 + r) * N + c0 + c;
    zellen[i].className = `tr-zelle stein f${t.farbe} vorschau`;
    vorschau.push(i);
  }
  const { reihen, spalten } = volleLinien(spiel.feld, t.form, r0, c0);
  const linie = new Set();
  for (const r of reihen) for (let c = 0; c < N; c++) linie.add(r * N + c);
  for (const c of spalten) for (let r = 0; r < N; r++) linie.add(r * N + c);
  for (const i of linie) {
    zellen[i].classList.add('linie');
    // Die ganze Linie in der Farbe des Teils zeigen, wie sie gleich geknackt wird.
    if (spiel.feld[i]) zellen[i].className = zellen[i].className.replace(/\bf\d\b/, `f${t.farbe}`);
    vorschau.push(i);
  }
}

// ---------- Ziehen ----------
let zug = null;
let beschaeftigt = false;

function zielFeld(px, py) {
  // px/py: linke obere Ecke des schwebenden Teils (Bildschirmkoordinaten)
  const fr = zellen[0].getBoundingClientRect();
  const { schritt } = masse();
  const c = Math.round((px - fr.left) / schritt);
  const r = Math.round((py - fr.top) / schritt);
  return passt(spiel.feld, zug.teil.form, r, c) ? [r, c] : [null, null];
}

function bewegen(x, y) {
  const px = x - zug.breite / 2;
  const py = y - zug.hoehe - zug.abhebung;
  zug.schwebe.style.transform = `translate(${px}px, ${py}px)`;
  const [r, c] = zielFeld(px, py);
  if (r !== zug.r || c !== zug.c) {
    zug.r = r;
    zug.c = c;
    zeigeVorschau(zug.teil, r, c);
  }
}

function zugStart(e) {
  if (zug || beschaeftigt || !spiel || spiel.vorbei) return;
  const platz = e.currentTarget;
  const i = Number(platz.dataset.i);
  const teil = spiel.teile[i];
  if (!teil) return;
  e.preventDefault();
  const { zelle, spalt } = masse();
  const schwebe = teilElement(teil, zelle, spalt, 'tr-schwebe');
  document.body.appendChild(schwebe);
  const form = FORMEN[teil.form];
  const schritt = zelle + spalt;
  // Beim Finger das Teil deutlich über den Finger heben, damit man sieht, wo es landet.
  const finger = e.pointerType !== 'mouse';
  zug = {
    i, teil, schwebe, platz, id: e.pointerId, r: null, c: null,
    breite: form.b * schritt - spalt, hoehe: form.h * schritt - spalt,
    abhebung: finger ? Math.max(40, zelle * 1.1) : -(form.h * schritt - spalt) / 2,
  };
  platz.classList.add('gezogen');
  document.body.classList.add('tr-zieht');
  try { platz.setPointerCapture(e.pointerId); } catch { /* egal */ }
  bewegen(e.clientX, e.clientY);
}

function zugBewegen(e) {
  if (!zug || e.pointerId !== zug.id) return;
  e.preventDefault();
  bewegen(e.clientX, e.clientY);
}

function zugEnde(e) {
  if (!zug || e.pointerId !== zug.id) return;
  const { i, r, c, schwebe, platz, teil } = zug;
  zug = null;
  document.body.classList.remove('tr-zieht');
  vorschauWeg();
  if (r === null || e.type === 'pointercancel') {
    // zurück in die Ablage
    const ziel = platz.getBoundingClientRect();
    const b = schwebe.getBoundingClientRect();
    schwebe.style.transition = 'transform 0.18s ease-in, opacity 0.18s';
    schwebe.style.transform = `translate(${ziel.left + ziel.width / 2 - b.width / 2}px, ${ziel.top + ziel.height / 2 - b.height / 2}px) scale(0.5)`;
    schwebe.style.opacity = '0.4';
    setTimeout(() => {
      schwebe.remove();
      platz.classList.remove('gezogen');
    }, 180);
    return;
  }
  schwebe.remove();
  setzen(i, teil, r, c);
}

// ---------- Ablegen ----------
function setzen(i, teil, r0, c0) {
  const vorher = spiel.feld;
  const erg = ablegen(vorher, teil.form, r0, c0, teil.farbe, spiel.serie);
  spiel.teile[i] = null;
  spiel.punkte += erg.punkte;
  spiel.serie = erg.serie;

  // gesetzte Steine zeigen, dann geknackte Linien platzen lassen
  for (const z of erg.gesetzt) zellen[z].className = `tr-zelle stein f${teil.farbe} neu`;
  setzTon();

  if (erg.linien) {
    stand.linien += erg.linien;
    stand.besteSerie = Math.max(stand.besteSerie, erg.serie);
    beschaeftigt = true;
    for (const z of erg.weg) {
      zellen[z].className = `tr-zelle stein f${teil.farbe} platzt`;
      zellen[z].style.animationDelay = `${linienAbstand(z, erg) * 25}ms`;
    }
    knackTon(erg.linien, erg.serie);
    const linienPkt = erg.punkte - erg.gesetzt.length - (erg.leer ? 300 : 0);
    const mitte = schwerpunkt(erg.weg);
    const titel = erg.linien >= 4 ? 'Volltreffer!' : erg.linien === 3 ? 'Klasse!' : erg.linien === 2 ? 'Doppelt!' : '';
    textEffekt(`+${linienPkt}${titel ? `<small>${titel}</small>` : ''}${erg.serie >= 2 ? `<small>Serie ×${erg.serie}</small>` : ''}`, mitte.x, mitte.y, erg.linien >= 3);
    if (erg.leer) setTimeout(() => textEffekt('Tresor leer!<small>+300</small>', 0.5, 0.5, true), 450);
    setTimeout(() => {
      for (const z of erg.weg) zellen[z].style.animationDelay = '';
      spiel.feld = erg.feld;
      zeichneFeld();
      beschaeftigt = false;
      weiter();
    }, 460);
  } else {
    spiel.feld = erg.feld;
    weiter();
  }
  anzeige(true);
  speichern();
}

function linienAbstand(z, erg) {
  // für eine kleine Welle beim Platzen: Abstand zum gesetzten Teil
  const r = Math.floor(z / N), c = z % N;
  return Math.min(...erg.gesetzt.map((g) => Math.abs(Math.floor(g / N) - r) + Math.abs((g % N) - c)));
}

function schwerpunkt(liste) {
  let x = 0, y = 0;
  for (const z of liste) { x += (z % N) + 0.5; y += Math.floor(z / N) + 0.5; }
  return { x: x / liste.length / N, y: y / liste.length / N };
}

function weiter() {
  let neu = false;
  if (spiel.teile.every((t) => !t)) {
    spiel.teile = neueTeile(spiel.feld);
    neu = true;
  }
  zeichneAblage(neu);
  if (spielVorbei(spiel.feld, spiel.teile)) {
    beschaeftigt = true;
    setTimeout(spielEnde, neu ? 900 : 500);
  }
  speichern();
}

function spielEnde() {
  beschaeftigt = false;
  spiel.vorbei = true;
  const neuerRekord = spiel.punkte > stand.rekord;
  stand.partien += 1;
  stand.summe += spiel.punkte;
  if (neuerRekord) stand.rekord = spiel.punkte;
  speichern();
  endeTon();
  el.endePunkte.textContent = spiel.punkte.toLocaleString('de-DE');
  el.endeRekord.textContent = neuerRekord && spiel.punkte > 0 ? '♛ Neuer Rekord!' : `Rekord: ${stand.rekord.toLocaleString('de-DE')}`;
  el.endeRekord.classList.toggle('neu', neuerRekord && spiel.punkte > 0);
  el.ende.hidden = false;
  anzeige();
}

// ---------- Ereignisse ----------
for (const p of plaetze) {
  p.addEventListener('pointerdown', zugStart);
  p.addEventListener('pointermove', zugBewegen);
  p.addEventListener('pointerup', zugEnde);
  p.addEventListener('pointercancel', zugEnde);
  p.addEventListener('lostpointercapture', (e) => zug && e.pointerId === zug.id && zugEnde(e));
}
// iOS: Scrollen und Lupen-Geste während des Ziehens verhindern
document.addEventListener('touchmove', (e) => { if (zug) e.preventDefault(); }, { passive: false });
el.ablage.addEventListener('contextmenu', (e) => e.preventDefault());

el.nochmal.addEventListener('click', neuesSpiel);
el.neu.addEventListener('click', () => {
  if (spiel && !spiel.vorbei && spiel.punkte > 0 && !confirmNeu()) return;
  if (spiel && !spiel.vorbei && spiel.punkte > 0) {
    // abgebrochene Partie zählt mit ihrem Stand
    stand.partien += 1;
    stand.summe += spiel.punkte;
    stand.rekord = Math.max(stand.rekord, spiel.punkte);
  }
  neuesSpiel();
});
let neuBestaetigt = 0;
function confirmNeu() {
  // zweimal tippen statt Dialogfenster
  if (Date.now() - neuBestaetigt < 2500) return true;
  neuBestaetigt = Date.now();
  el.neu.textContent = 'Wirklich neu?';
  setTimeout(() => (el.neu.textContent = 'Neues Spiel'), 2500);
  return false;
}
el.ton.addEventListener('click', () => {
  stand.ton = !stand.ton;
  tonKnopf();
  speichern();
});

let groesse = 0;
window.addEventListener('resize', () => {
  const w = el.feld.clientWidth;
  if (w !== groesse && spiel) {
    groesse = w;
    zeichneAblage();
  }
});

// ---------- Start ----------
tonKnopf();
if (spiel) {
  spiel.vorbei = false;
  zeichneFeld();
  zeichneAblage(true);
  anzeige();
  if (spielVorbei(spiel.feld, spiel.teile)) spielEnde();
} else {
  neuesSpiel();
}
groesse = el.feld.clientWidth;
