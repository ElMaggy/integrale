// Oberfläche und Animation für Plinko.
import { wallet, formatMuenzen } from './wallet.js?v=mxrj86u6';
import { REIHEN, RISIKEN, multiplikatoren, gewinn } from './plinko-logic.js?v=mxrj86u6';
import { PHYSIK, neueKugel, schritt, fachOben } from './plinko-physik.js?v=mxrj86u6';

const $ = (id) => document.getElementById(id);
const el = {
  box: $('pl-brett-box'),
  canvas: $('pl-brett'),
  verlauf: $('pl-verlauf'),
  halb: $('pl-halb'),
  doppelt: $('pl-doppelt'),
  einsatz: $('pl-einsatz'),
  chips: $('pl-chips'),
  risiko: $('pl-risiko'),
  reihen: $('pl-reihen'),
  los: $('pl-los'),
  serie: $('pl-serie'),
  meldung: $('pl-meldung'),
  ton: $('pl-ton'),
  st: { kugeln: $('st-kugeln'), einsatz: $('st-einsatz'), gewinn: $('st-gewinn'), best: $('st-best') },
};
const ctx = el.canvas.getContext('2d');

const KEY = 'integrale.plinko';
const CHIP_VALUES = [1, 5, 10, 25, 100, 500];
const MAX_EINSATZ = 10000;
const gespeichert = JSON.parse(localStorage.getItem(KEY) || '{}');
let einsatz = Number.isInteger(gespeichert.einsatz) && gespeichert.einsatz > 0 ? Math.min(gespeichert.einsatz, MAX_EINSATZ) : 10;
let risiko = RISIKEN.includes(gespeichert.risiko) ? gespeichert.risiko : 'mittel';
let reihen = REIHEN.includes(gespeichert.reihen) ? gespeichert.reihen : 12;
let tonAn = gespeichert.ton !== false;
const speichern = () => localStorage.setItem(KEY, JSON.stringify({ einsatz, risiko, reihen, ton: tonAn }));

let multis = multiplikatoren(reihen, risiko);
const kugeln = [];
const pegLicht = new Map(); // "r,j" -> Zeitpunkt des Treffers
const fachLicht = new Map(); // k -> Zeitpunkt
let serie = null; // { rest, timer }
const stat = { kugeln: 0, einsatz: 0, gewinn: 0, best: 0 };

const zahl = (m) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(m);
const chipClass = (v) => `chip-${[...CHIP_VALUES].reverse().find((c) => v >= c) || 1}`;

function setMessage(text, kind = '') {
  el.meldung.textContent = text;
  el.meldung.className = 'bj-meldung pl-meldung' + (kind ? ' ' + kind : '');
}

// ---------- Ton ----------
let audio = null;
let letzterTick = 0;
function ton(freq, dauer, lautstaerke, typ = 'sine') {
  if (!tonAn) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = typ;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(lautstaerke, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dauer);
  } catch {
    /* kein Ton verfügbar */
  }
}
function tick(staerke) {
  const jetzt = performance.now();
  if (jetzt - letzterTick < 35) return;
  letzterTick = jetzt;
  ton(1400 + Math.random() * 600, 0.03, Math.min(0.06, 0.012 * staerke), 'triangle');
}
function landeTon(m) {
  if (m >= 10) [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => ton(f, 0.25, 0.12, 'triangle'), i * 90));
  else if (m >= 1) ton(660 + m * 40, 0.18, 0.1, 'triangle');
  else ton(260, 0.15, 0.07, 'sine');
}
function tonKnopf() {
  el.ton.textContent = tonAn ? '🔊' : '🔇';
}

// ---------- Geometrie ----------
let G = null;
function geometrie() {
  const breite = el.box.clientWidth;
  const maxHoehe = Math.max(380, Math.min(640, window.innerHeight - 150));
  const s = Math.min(breite / (reihen + 2.4), 58, maxHoehe / ((reihen - 1) * 0.86 + 2.9));
  const zeile = s * 0.86;
  const oben = s * 1.3;
  const fachY = oben + fachOben(reihen) * s;
  const fachH = Math.max(22, s * 0.78);
  const hoehe = fachY + fachH + s * 0.35;
  const dpr = window.devicePixelRatio || 1;
  el.canvas.width = Math.round(breite * dpr);
  el.canvas.height = Math.round(hoehe * dpr);
  el.canvas.style.height = `${hoehe}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  G = {
    breite, hoehe, s, zeile, oben, fachY, fachH,
    cx: breite / 2,
    pegR: Math.max(2.2, s * 0.09),
    kugelR: s * PHYSIK.kugelR,
  };
}
const pegX = (r, j) => G.cx + (j - (r + 2) / 2) * G.s;
const rowY = (r) => G.oben + r * G.zeile;
const fachX = (k) => G.cx + (k - reihen / 2) * G.s;

// ---------- Kugeln ----------
// Die Physik läuft schneller als Echtzeit, damit eine Kugel nicht zu lange unterwegs ist.
const TEMPO = 2.6;
const MAX_SCHRITTE = 120; // pro Bild und Kugel, falls der Tab kurz hing

function physikSchritt(kugel, jetzt, echtMs) {
  kugel.rest += (echtMs / 1000) * TEMPO;
  let n = 0;
  while (kugel.rest >= PHYSIK.dt && n++ < MAX_SCHRITTE) {
    kugel.rest -= PHYSIK.dt;
    const fach = schritt(kugel.k, reihen, undefined, (r, j, staerke) => treffer(r, j, staerke, jetzt));
    if (fach !== null) {
      landen(kugel, fach, jetzt);
      return;
    }
  }
  if (n >= MAX_SCHRITTE) kugel.rest = 0;
}

function treffer(r, j, staerke, jetzt) {
  if (staerke < 0.8) return; // Rollen ohne echten Aufprall
  pegLicht.set(`${r},${j}`, jetzt);
  tick(staerke);
}

function landen(kugel, fach, jetzt) {
  kugel.gelandet = true;
  fachLicht.set(fach, jetzt);
  const m = multis[fach];
  const g = gewinn(kugel.einsatz, m);
  if (g > 0) wallet.add(g);
  stat.gewinn += g;
  stat.best = Math.max(stat.best, m);
  landeTon(m);
  const li = document.createElement('li');
  li.className = `pl-pille ${stufe(m)}`;
  li.textContent = `${zahl(m)}×`;
  li.title = `Einsatz ${formatMuenzen(kugel.einsatz)}, Auszahlung ${formatMuenzen(g)}`;
  el.verlauf.prepend(li);
  while (el.verlauf.children.length > 12) el.verlauf.lastChild.remove();
  if (m >= 10) setMessage(`Volltreffer! ${zahl(m)}× bringt ${formatMuenzen(g)} Chips.`, 'gewinn');
  else if (!serie && kugeln.filter((k) => !k.gelandet).length === 0) {
    setMessage(m >= 1 ? `${zahl(m)}×: ${formatMuenzen(g)} Chips zurück.` : `${zahl(m)}×: nur ${formatMuenzen(g)} Chips zurück.`, m > 1 ? 'gewinn' : '');
  }
  updateStat();
}

const stufe = (m) => (m >= 10 ? 'top' : m >= 2 ? 'gut' : m >= 1 ? 'mittel' : 'schwach');

function abwerfen() {
  if (!wallet.take(einsatz)) {
    setMessage('Nicht genug Guthaben für diesen Einsatz.', 'verlust');
    stoppeSerie();
    updateButtons();
    return false;
  }
  kugeln.push({ k: neueKugel(), einsatz, rest: 0, gelandet: false });
  stat.kugeln++;
  stat.einsatz += einsatz;
  updateStat();
  updateButtons();
  starteSchleife();
  return true;
}

// ---------- Zeichnen ----------
let laeuft = false;
function starteSchleife() {
  if (laeuft) return;
  laeuft = true;
  letztesBild = performance.now();
  requestAnimationFrame(frame);
}
let letztesBild = 0;
function frame(jetzt) {
  const echtMs = Math.min(50, Math.max(0, jetzt - letztesBild));
  letztesBild = jetzt;
  for (const kugel of kugeln) if (!kugel.gelandet) physikSchritt(kugel, jetzt, echtMs);
  zeichnen(jetzt);
  for (let i = kugeln.length - 1; i >= 0; i--) {
    if (kugeln[i].gelandet) kugeln.splice(i, 1);
  }
  const lichtAktiv = [...pegLicht.values(), ...fachLicht.values()].some((t) => jetzt - t < 400);
  if (kugeln.length || lichtAktiv) requestAnimationFrame(frame);
  else {
    laeuft = false;
    pegLicht.clear();
    fachLicht.clear();
    zeichnen(jetzt);
    updateButtons();
  }
}

function fachFarbe(k) {
  const t = Math.abs(k - reihen / 2) / (reihen / 2); // 0 Mitte, 1 Rand
  const mix = (a, b) => Math.round(a + (b - a) * t);
  // Mitte Gold, außen leuchtendes Rot
  return `rgb(${mix(245, 220)}, ${mix(197, 24)}, ${mix(66, 52)})`;
}

function rundRechteck(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function zeichnen(jetzt) {
  const { breite, hoehe, s, pegR, kugelR, fachY, fachH } = G;
  ctx.clearRect(0, 0, breite, hoehe);

  // Nägel
  for (let r = 0; r < reihen; r++) {
    for (let j = 0; j < r + 3; j++) {
      const x = pegX(r, j);
      const y = rowY(r);
      const t = pegLicht.get(`${r},${j}`);
      const glanz = t === undefined ? 0 : Math.max(0, 1 - (jetzt - t) / 350);
      if (glanz > 0) {
        ctx.fillStyle = `rgba(245, 197, 66, ${0.45 * glanz})`;
        ctx.beginPath();
        ctx.arc(x, y, pegR * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = glanz > 0 ? '#ffe9a3' : '#e9dcc4';
      ctx.beginPath();
      ctx.arc(x, y, pegR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fächer
  const w = s * 0.9;
  const schrift = Math.max(8, Math.min(15, s * 0.3));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${schrift}px 'Segoe UI', Roboto, system-ui, sans-serif`;
  for (let k = 0; k <= reihen; k++) {
    const t = fachLicht.get(k);
    const p = t === undefined ? 0 : Math.max(0, 1 - (jetzt - t) / 400);
    const x = fachX(k) - w / 2;
    const y = fachY + Math.sin(p * Math.PI) * fachH * 0.25;
    ctx.fillStyle = '#00000080';
    rundRechteck(x, fachY + 3, w, fachH, 5);
    ctx.fill();
    ctx.fillStyle = fachFarbe(k);
    rundRechteck(x, y, w, fachH, 5);
    ctx.fill();
    if (p > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.5 * p})`;
      ctx.fill();
    }
    const m = multis[k];
    ctx.fillStyle = Math.abs(k - reihen / 2) / (reihen / 2) > 0.55 ? '#fff' : '#3a1a00';
    const text = s < 34 ? zahl(m) : `${zahl(m)}×`;
    ctx.fillText(text, fachX(k), y + fachH / 2 + 1, w - 2);
  }

  // Kugeln
  for (const kugel of kugeln) {
    if (kugel.gelandet) continue;
    const x = G.cx + kugel.k.x * s;
    const y = G.oben + kugel.k.y * s;
    const grad = ctx.createRadialGradient(x - kugelR * 0.35, y - kugelR * 0.4, kugelR * 0.1, x, y, kugelR);
    grad.addColorStop(0, '#fff3c4');
    grad.addColorStop(0.5, '#ff4d5e');
    grad.addColorStop(1, '#8b0a1e');
    ctx.fillStyle = grad;
    ctx.shadowColor = '#ff4d5e';
    ctx.shadowBlur = kugelR;
    ctx.beginPath();
    ctx.arc(x, y, kugelR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

// ---------- Steuerung ----------
function fliegend() {
  return kugeln.some((k) => !k.gelandet);
}

function updateButtons() {
  const gesperrt = fliegend() || !!serie;
  for (const b of el.risiko.querySelectorAll('button')) {
    b.classList.toggle('aktiv', b.dataset.wert === risiko);
    b.disabled = gesperrt && b.dataset.wert !== risiko;
  }
  for (const b of el.reihen.querySelectorAll('button')) {
    b.classList.toggle('aktiv', Number(b.dataset.wert) === reihen);
    b.disabled = gesperrt && Number(b.dataset.wert) !== reihen;
  }
  el.los.disabled = !!serie || einsatz > wallet.get();
  for (const b of el.serie.querySelectorAll('button[data-wert]')) {
    b.disabled = !!serie || einsatz > wallet.get();
    b.classList.remove('aktiv');
  }
  el.serieStopp.hidden = !serie;
  el.halb.disabled = !!serie || einsatz <= 1;
  el.doppelt.disabled = !!serie || einsatz >= MAX_EINSATZ;
  for (const c of el.chips.querySelectorAll('.chip')) c.disabled = !!serie;
}

function renderEinsatz() {
  el.einsatz.textContent = formatMuenzen(einsatz);
  for (const c of el.chips.querySelectorAll('.chip')) c.classList.toggle('gewaehlt', Number(c.dataset.wert) === einsatz);
  speichern();
  updateButtons();
}

function updateStat() {
  el.st.kugeln.textContent = formatMuenzen(stat.kugeln);
  el.st.einsatz.textContent = formatMuenzen(stat.einsatz);
  el.st.gewinn.textContent = formatMuenzen(stat.gewinn);
  el.st.best.textContent = stat.best ? `${zahl(stat.best)}×` : '–';
}

function setzeTabelle() {
  multis = multiplikatoren(reihen, risiko);
  speichern();
  geometrie();
  zeichnen(performance.now());
  updateButtons();
}

function starteSerie(anzahl) {
  if (serie) return;
  serie = { rest: anzahl };
  setMessage(`Serie läuft: ${anzahl} Kugeln.`);
  const naechste = () => {
    if (!serie) return;
    if (serie.rest <= 0 || !abwerfen()) return stoppeSerie();
    serie.rest--;
    if (serie.rest > 0) setMessage(`Serie läuft: noch ${serie.rest} Kugeln.`);
    serie.timer = setTimeout(naechste, 230);
  };
  naechste();
  updateButtons();
}
function stoppeSerie() {
  if (!serie) return;
  clearTimeout(serie.timer);
  const fertig = serie.rest <= 0;
  serie = null;
  if (fertig) setMessage('Serie abgeworfen. Viel Glück!');
  updateButtons();
}

// Stopp-Knopf für Serien
el.serieStopp = document.createElement('button');
el.serieStopp.type = 'button';
el.serieStopp.className = 'btn klein pl-stopp';
el.serieStopp.textContent = 'Stopp';
el.serieStopp.hidden = true;
el.serie.appendChild(el.serieStopp);

el.chips.innerHTML = CHIP_VALUES.map((v) => `<button type="button" class="chip ${chipClass(v)}" data-wert="${v}">${v}</button>`).join('');
el.chips.addEventListener('click', (e) => {
  const v = Number(e.target.closest('[data-wert]')?.dataset.wert);
  if (!v || serie) return;
  einsatz = v;
  renderEinsatz();
});
el.halb.addEventListener('click', () => {
  einsatz = Math.max(1, Math.floor(einsatz / 2));
  renderEinsatz();
});
el.doppelt.addEventListener('click', () => {
  einsatz = Math.min(MAX_EINSATZ, einsatz * 2);
  renderEinsatz();
});
el.risiko.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  risiko = b.dataset.wert;
  setzeTabelle();
});
el.reihen.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  reihen = Number(b.dataset.wert);
  setzeTabelle();
});
el.los.addEventListener('click', () => abwerfen());
el.serie.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b === el.serieStopp) {
    setMessage('Serie gestoppt.');
    return stoppeSerie();
  }
  starteSerie(Number(b.dataset.wert));
});
el.ton.addEventListener('click', () => {
  tonAn = !tonAn;
  tonKnopf();
  speichern();
});
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat && document.activeElement?.tagName !== 'INPUT') {
    e.preventDefault();
    if (!el.los.disabled) abwerfen();
  }
});
wallet.subscribe(updateButtons);
new ResizeObserver(() => {
  const alt = G?.breite;
  if (alt !== el.box.clientWidth) {
    geometrie();
    zeichnen(performance.now());
  }
}).observe(el.box);

tonKnopf();
geometrie();
renderEinsatz();
updateStat();
zeichnen(performance.now());
