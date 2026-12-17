// Oberfläche, Kessel-Animation und Spieltisch für Roulette.
import { wallet, formatMuenzen } from './wallet.js?v=mxrcqcc2';
import { WHEEL_ORDER, BETS, colorOf, spinResult, settle } from './roulette-logic.js?v=mxrcqcc2';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const el = {
  kessel: $('kessel'),
  tisch: $('tisch'),
  chips: $('chips-wahl'),
  zahl: $('ergebnis-zahl'),
  text: $('ergebnis-text'),
  summe: $('einsatz-summe'),
  gewinn: $('gewinn-anzeige'),
  verlauf: $('verlauf'),
  drehen: $('drehen'),
  rueck: $('rueckgaengig'),
  loeschen: $('loeschen'),
  radierer: $('radierer'),
  doppelt: $('verdoppeln'),
  wieder: $('wiederholen'),
};

const CHIP_VALUES = [1, 5, 10, 25, 100, 500];
const CHIP_KEY = 'integrale.roulette.chip';
const HIST_KEY = 'integrale.roulette.verlauf';
const OFFEN_KEY = 'integrale.roulette.offen'; // Runde, deren Ball noch rollt
let chipValue = Number(localStorage.getItem(CHIP_KEY));
if (!CHIP_VALUES.includes(chipValue)) chipValue = 10;

let bets = {};          // betId -> Betrag
let history = [];       // Liste von [betId, betrag] zum Rückgängigmachen
let lastBets = null;    // Einsätze der letzten Runde
let spinning = false;
let settled = false;
let radieren = false;   // Einzeln-löschen-Modus    // Ergebnis der letzten Runde wird noch angezeigt
let verlauf = JSON.parse(localStorage.getItem(HIST_KEY) || '[]').filter((n) => Number.isInteger(n) && n >= 0 && n <= 36);

const totalBets = (b = bets) => Object.values(b).reduce((s, v) => s + v, 0);

// Verrechnet Einsatz und Auszahlung einer Runde in einem Schritt.
// Erst wenn der Ball liegt, damit das Guthaben das Ergebnis nicht vorher verrät.
function verrechnen(einsatz, auszahlung) {
  const netto = auszahlung - einsatz;
  if (netto > 0) wallet.add(netto);
  else if (netto < 0 && !wallet.take(-netto)) wallet.take(wallet.get());
  localStorage.removeItem(OFFEN_KEY);
}

// Wurde die Seite während einer Drehung verlassen, wird die Runde jetzt verrechnet.
try {
  const offen = JSON.parse(localStorage.getItem(OFFEN_KEY) || 'null');
  if (offen && Number.isFinite(offen.einsatz) && Number.isFinite(offen.auszahlung)) {
    verrechnen(offen.einsatz, offen.auszahlung);
  } else {
    localStorage.removeItem(OFFEN_KEY);
  }
} catch {
  localStorage.removeItem(OFFEN_KEY);
}

// =====================================================================
// Kessel (SVG)
// =====================================================================
const NS = 'http://www.w3.org/2000/svg';
const C = 200;
const STEP = 360 / 37;
const R = { rand: 198, bahnAussen: 188, bahnInnen: 168, zahlAussen: 166, zahlInnen: 138, fachInnen: 112, kegel: 100 };
const FARBEN = { rot: '#c8102e', schwarz: '#151515', gruen: '#0f7a3a' };

const pt = (r, deg) => {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
};
function ringSegment(r1, r2, a1, a2) {
  const [x1, y1] = pt(r2, a1), [x2, y2] = pt(r2, a2), [x3, y3] = pt(r1, a2), [x4, y4] = pt(r1, a1);
  return `M${x1} ${y1} A${r2} ${r2} 0 0 1 ${x2} ${y2} L${x3} ${y3} A${r1} ${r1} 0 0 0 ${x4} ${y4}Z`;
}

function buildWheel() {
  const seg = WHEEL_ORDER.map((n, i) => {
    const a = i * STEP;
    const [tx, ty] = pt((R.zahlAussen + R.zahlInnen) / 2 + 2, a);
    return `
      <path d="${ringSegment(R.zahlInnen, R.zahlAussen, a - STEP / 2, a + STEP / 2)}" fill="${FARBEN[colorOf(n)]}" stroke="#d9b45a" stroke-width="0.8"/>
      <path d="${ringSegment(R.fachInnen, R.zahlInnen, a - STEP / 2, a + STEP / 2)}" fill="${i % 2 ? '#2a1a0a' : '#33200d'}" stroke="#d9b45a" stroke-width="0.8"/>
      <text x="${tx}" y="${ty}" transform="rotate(${a} ${tx} ${ty})" text-anchor="middle" dominant-baseline="central" class="kessel-zahl">${n}</text>`;
  }).join('');

  const kreuz = [0, 90, 180, 270].map((a) => {
    const [x, y] = pt(70, a);
    return `<line x1="${C}" y1="${C}" x2="${x}" y2="${y}" stroke="url(#kgold)" stroke-width="7" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="7" fill="url(#kgold)"/>`;
  }).join('');

  el.kessel.innerHTML = `
    <defs>
      <radialGradient id="kholz" cx="50%" cy="50%" r="50%"><stop offset=".85" stop-color="#5a2a0c"/><stop offset=".95" stop-color="#8a4a1c"/><stop offset="1" stop-color="#3a1806"/></radialGradient>
      <radialGradient id="kbahn" cx="50%" cy="50%" r="50%"><stop offset=".84" stop-color="#1a0d05"/><stop offset=".95" stop-color="#4a2a12"/></radialGradient>
      <radialGradient id="kkegel" cx="45%" cy="40%" r="60%"><stop offset="0" stop-color="#7a4a20"/><stop offset="1" stop-color="#2a1404"/></radialGradient>
      <linearGradient id="kgold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".5" stop-color="#d9a52a"/><stop offset="1" stop-color="#7a5200"/></linearGradient>
      <radialGradient id="kkugel" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#ddd"/><stop offset="1" stop-color="#888"/></radialGradient>
    </defs>
    <circle cx="${C}" cy="${C}" r="${R.rand}" fill="url(#kholz)" stroke="#d9a52a" stroke-width="2"/>
    <circle cx="${C}" cy="${C}" r="${R.bahnAussen}" fill="url(#kbahn)" stroke="#d9a52a" stroke-width="1.5"/>
    <g id="kessel-rad">
      ${seg}
      <circle cx="${C}" cy="${C}" r="${R.fachInnen}" fill="url(#kkegel)" stroke="#d9a52a" stroke-width="2"/>
      <circle cx="${C}" cy="${C}" r="${R.kegel - 30}" fill="none" stroke="#d9a52a55" stroke-width="1"/>
      ${kreuz}
      <circle cx="${C}" cy="${C}" r="16" fill="url(#kgold)" stroke="#5c3a08" stroke-width="2"/>
    </g>
    <circle id="kugel" cx="${C}" cy="${C - (R.bahnAussen + R.bahnInnen) / 2}" r="6.5" fill="url(#kkugel)" style="filter:drop-shadow(0 1px 1.5px #000)"/>
  `;
}
buildWheel();

const rad = $('kessel-rad');
const kugel = $('kugel');
let wheelAngle = 0;
let ballAngle = 0;
let ballRadius = (R.bahnAussen + R.bahnInnen) / 2;

function drawWheel() {
  rad.setAttribute('transform', `rotate(${wheelAngle} ${C} ${C})`);
  const [x, y] = pt(ballRadius, ballAngle);
  kugel.setAttribute('cx', x);
  kugel.setAttribute('cy', y);
}
drawWheel();

// Langsames Leerlaufdrehen des Kessels
let idleRaf = null;
let idleLast = 0;
function idle(now) {
  if (idleLast) {
    const dt = now - idleLast;
    wheelAngle = (wheelAngle + dt * 0.012) % 360;
    if (settledPocket !== null) ballAngle = wheelAngle + settledPocket * STEP;
    drawWheel();
  }
  idleLast = now;
  idleRaf = requestAnimationFrame(idle);
}
let settledPocket = null;
if (!reduceMotion) idleRaf = requestAnimationFrame(idle);

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInQuad = (t) => t * t;

function animateSpin(result) {
  const idx = WHEEL_ORDER.indexOf(result);
  if (reduceMotion) {
    settledPocket = idx;
    ballRadius = (R.zahlInnen + R.fachInnen) / 2;
    ballAngle = wheelAngle + idx * STEP;
    drawWheel();
    return Promise.resolve();
  }
  cancelAnimationFrame(idleRaf);
  idleLast = 0;
  settledPocket = null;

  const D = 6500;
  const TL = D * 0.8; // Zeitpunkt, an dem die Kugel im Fach liegt
  const W0 = wheelAngle;
  const wTotal = 360 * 2 + Math.random() * 360;
  const W = (t) => W0 + wTotal * easeOutCubic(Math.min(1, t / D));
  const B0 = ballAngle;
  const target = W(TL) + idx * STEP;
  let delta = (((target - B0) % 360) + 360) % 360 - 360 * 7; // Kugel läuft gegen den Uhrzeigersinn
  const R1 = (R.bahnAussen + R.bahnInnen) / 2;
  const Rp = (R.zahlInnen + R.fachInnen) / 2;

  return new Promise((resolve) => {
    const start = performance.now();
    const frame = (now) => {
      const t = now - start;
      wheelAngle = W(t);
      if (t < TL) {
        const p = t / TL;
        ballAngle = B0 + delta * (1 - Math.pow(1 - p, 2.2));
        if (p < 0.55) {
          ballRadius = R1;
        } else {
          const q = (p - 0.55) / 0.45;
          const bounce = q > 0.6 ? Math.abs(Math.sin((q - 0.6) * Math.PI * 5)) * 9 * (1 - q) : 0;
          ballRadius = R1 - (R1 - Rp) * easeInQuad(Math.min(1, q * 1.15)) + bounce;
        }
      } else {
        ballAngle = wheelAngle + idx * STEP;
        ballRadius = Rp;
      }
      drawWheel();
      if (t < D) requestAnimationFrame(frame);
      else {
        settledPocket = idx;
        wheelAngle %= 360;
        idleRaf = requestAnimationFrame(idle);
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

// =====================================================================
// Spieltisch
// =====================================================================
const cellsByNumber = {};
const targetsByBet = {};

const vertikalQuery = window.matchMedia('(max-width: 640px)');

function buildTable() {
  const t = el.tisch;
  const V = vertikalQuery.matches; // Handy: Tisch hochkant
  t.classList.toggle('vertikal', V);
  // Platzierung: horizontal (Spalte c 0..11, Zeile r 0..2) bzw. hochkant gedreht
  const posNum = (c, r) => (V ? `grid-column:${5 - r};grid-row:${c + 2}` : `grid-column:${c + 2};grid-row:${r + 1}`);
  const parts = [];
  parts.push(`<button type="button" class="feld zahl gruen null" data-bet="n0" style="${V ? 'grid-column:3/6;grid-row:1' : 'grid-column:1;grid-row:1/4'}"><span class="nr">0</span></button>`);
  for (let c = 0; c < 12; c++) {
    for (let r = 0; r < 3; r++) {
      const n = 3 * (c + 1) - r;
      parts.push(`<button type="button" class="feld zahl ${colorOf(n)}" data-bet="n${n}" style="${posNum(c, r)}"><span class="nr">${n}</span></button>`);
    }
  }
  ['k3', 'k2', 'k1'].forEach((id, r) => parts.push(`<button type="button" class="feld aussen" data-bet="${id}" style="${V ? `grid-column:${5 - r};grid-row:14` : `grid-column:14;grid-row:${r + 1}`}">2:1</button>`));
  ['1. 12', '2. 12', '3. 12'].forEach((label, d) => parts.push(`<button type="button" class="feld aussen" data-bet="d${d + 1}" style="${V ? `grid-column:2;grid-row:${2 + d * 4}/span 4` : `grid-column:${2 + d * 4}/span 4;grid-row:4`}"><span class="txt">${label}</span></button>`));
  const outside = [['tief', '1–18'], ['gerade', 'Gerade'], ['rot', '<span class="raute rot"></span>'], ['schwarz', '<span class="raute schwarz"></span>'], ['ungerade', 'Ungerade'], ['hoch', '19–36']];
  outside.forEach(([id, label], i) => parts.push(`<button type="button" class="feld aussen" data-bet="${id}" aria-label="${BETS[id].label}" style="${V ? `grid-column:1;grid-row:${2 + i * 2}/span 2` : `grid-column:${2 + i * 2}/span 2;grid-row:5`}"><span class="txt">${label}</span></button>`));
  parts.push(`<div class="zahlen-overlay" id="zahlen-overlay" style="${V ? 'grid-column:3/6;grid-row:2/14' : 'grid-column:2/14;grid-row:1/4'}"></div>`);
  t.innerHTML = parts.join('');

  // Hotspots für Cheval, Carré, Transversale, Sixain und Null-Kombis
  const ov = $('zahlen-overlay');
  const spots = [];
  const at = (c, r) => 3 * (c + 1) - r;
  const spot = (id, x, y, kind) => {
    if (V) { [x, y] = [100 - y, x]; kind = kind === 'v' ? 'h' : kind === 'h' ? 'v' : kind; }
    spots.push(`<button type="button" class="hotspot ${kind}" data-bet="${id}" style="left:${x}%;top:${y}%" aria-label="${BETS[id].label}"></button>`);
  };
  const X = (c) => (c / 12) * 100;
  const Y = (r) => (r / 3) * 100;
  for (let c = 0; c < 12; c++) {
    for (let r = 0; r < 3; r++) {
      if (c < 11) spot(`s${at(c, r)}-${at(c + 1, r)}`, X(c + 1), Y(r + 0.5), 'v');
      if (r < 2) spot(`s${at(c, r + 1)}-${at(c, r)}`, X(c + 0.5), Y(r + 1), 'h');
      if (c < 11 && r < 2) spot(`c${Math.min(at(c, r + 1), at(c + 1, r + 1))}`, X(c + 1), Y(r + 1), 'p');
    }
    spot(`t${at(c, 2)}`, X(c + 0.5), 100, 'h');
    if (c < 11) spot(`six${at(c, 2)}`, X(c + 1), 100, 'p');
  }
  spot('s0-3', 0, Y(0.5), 'v');
  spot('s0-2', 0, Y(1.5), 'v');
  spot('s0-1', 0, Y(2.5), 'v');
  spot('tr0-2-3', 0, Y(1), 'p');
  spot('tr0-1-2', 0, Y(2), 'p');
  ov.innerHTML = spots.join('');

  for (const k of Object.keys(targetsByBet)) delete targetsByBet[k];
  for (const node of t.querySelectorAll('[data-bet]')) targetsByBet[node.dataset.bet] = node;
  for (const node of t.querySelectorAll('.zahl')) cellsByNumber[node.dataset.bet.slice(1)] = node;
}
buildTable();

function markNumbers(betId, on) {
  const b = BETS[betId];
  if (!b) return;
  for (const n of b.numbers) cellsByNumber[n]?.classList.toggle('markiert', on);
}
el.tisch.addEventListener('pointerover', (e) => {
  const t = e.target.closest('[data-bet]');
  if (t) markNumbers(t.dataset.bet, true);
});
el.tisch.addEventListener('pointerout', (e) => {
  const t = e.target.closest('[data-bet]');
  if (t) markNumbers(t.dataset.bet, false);
});

// ---------- Chips ----------
const chipClass = (v) => `chip-${[...CHIP_VALUES].reverse().find((c) => v >= c) || 1}`;
const kurz = (v) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1).replace('.0', '').replace('.', ',')}k` : String(v));

function renderChipSelector() {
  el.chips.innerHTML = CHIP_VALUES.map(
    (v) => `<button type="button" class="chip ${chipClass(v)}${v === chipValue ? ' gewaehlt' : ''}" role="radio" aria-checked="${v === chipValue}" data-wert="${v}">${v}</button>`
  ).join('');
}
el.chips.addEventListener('click', (e) => {
  const v = Number(e.target.closest('[data-wert]')?.dataset.wert);
  if (!v) return;
  chipValue = v;
  setRadieren(false);
  localStorage.setItem(CHIP_KEY, String(v));
  renderChipSelector();
});

function renderBets() {
  for (const node of el.tisch.querySelectorAll('.chip.gesetzt')) node.remove();
  for (const [id, amount] of Object.entries(bets)) {
    const target = targetsByBet[id];
    if (!target) continue;
    const chip = document.createElement('span');
    chip.className = `chip gesetzt ${chipClass(amount)}`;
    chip.textContent = kurz(amount);
    chip.dataset.bet = id;
    target.appendChild(chip);
  }
  el.summe.textContent = formatMuenzen(totalBets());
  updateButtons();
}

function clearResultState() {
  if (!settled) return;
  settled = false;
  for (const n of el.tisch.querySelectorAll('.treffer')) n.classList.remove('treffer');
  el.gewinn.textContent = '0';
}

function placeBet(id, amount) {
  if (spinning) return;
  clearResultState();
  const free = wallet.get() - totalBets();
  const a = Math.min(amount, free);
  if (a <= 0) {
    el.text.textContent = wallet.canRefill() ? 'Zu wenig Chips. Oben auffüllen!' : 'Dein Guthaben ist komplett gesetzt.';
    el.text.className = 'ergebnis-text fehler';
    return;
  }
  bets[id] = (bets[id] || 0) + a;
  history.push([id, a]);
  el.text.textContent = `${BETS[id].label} · ${formatMuenzen(bets[id])}`;
  el.text.className = 'ergebnis-text';
  renderBets();
}

function removeBet(id) {
  if (spinning || !bets[id]) return;
  clearResultState();
  delete bets[id];
  history = history.filter(([h]) => h !== id);
  renderBets();
}

function setRadieren(on) {
  radieren = on;
  el.radierer.classList.toggle('aktiv', on);
  el.radierer.setAttribute('aria-pressed', String(on));
  el.tisch.classList.toggle('radieren', on);
  if (on) {
    el.text.textContent = 'Tippe auf einen Chip, um ihn zu entfernen.';
    el.text.className = 'ergebnis-text';
  }
}
el.radierer.addEventListener('click', () => setRadieren(!radieren));

el.tisch.addEventListener('click', (e) => {
  const t = e.target.closest('[data-bet]');
  if (!t) return;
  if (radieren) {
    removeBet(t.dataset.bet);
    if (!totalBets()) setRadieren(false);
  } else {
    placeBet(t.dataset.bet, chipValue);
  }
});
el.tisch.addEventListener('contextmenu', (e) => {
  const t = e.target.closest('[data-bet]');
  if (t && bets[t.dataset.bet]) {
    e.preventDefault();
    removeBet(t.dataset.bet);
  }
});

el.rueck.addEventListener('click', () => {
  if (spinning || !history.length) return;
  const [id, a] = history.pop();
  bets[id] -= a;
  if (bets[id] <= 0) delete bets[id];
  renderBets();
});
el.loeschen.addEventListener('click', () => {
  if (spinning) return;
  bets = {};
  history = [];
  renderBets();
});
el.doppelt.addEventListener('click', () => {
  if (spinning || !totalBets()) return;
  if (totalBets() * 2 > wallet.get()) {
    el.text.textContent = 'Für das Verdoppeln reicht das Guthaben nicht.';
    el.text.className = 'ergebnis-text fehler';
    return;
  }
  for (const id of Object.keys(bets)) {
    history.push([id, bets[id]]);
    bets[id] *= 2;
  }
  renderBets();
});
el.wieder.addEventListener('click', () => {
  if (spinning || !lastBets) return;
  if (totalBets(lastBets) > wallet.get()) {
    el.text.textContent = 'Für die letzten Einsätze reicht das Guthaben nicht.';
    el.text.className = 'ergebnis-text fehler';
    return;
  }
  clearResultState();
  bets = { ...lastBets };
  history = Object.entries(bets);
  renderBets();
});

function updateButtons() {
  const sum = totalBets();
  el.drehen.disabled = spinning || sum <= 0 || sum > wallet.get();
  el.rueck.disabled = spinning || !history.length;
  el.loeschen.disabled = spinning || !sum;
  el.radierer.disabled = spinning || !sum;
  if (el.radierer.disabled && radieren) setRadieren(false);
  el.doppelt.disabled = spinning || !sum;
  el.wieder.disabled = spinning || !lastBets || sum > 0;
  el.tisch.classList.toggle('gesperrt', spinning);
}

// ---------- Verlauf und Ergebnis ----------
function renderVerlauf() {
  el.verlauf.innerHTML = verlauf.map((n, i) => `<span class="kugel-zahl ${colorOf(n)}${i === 0 ? ' neu' : ''}">${n}</span>`).join('');
}

function showResult(n) {
  el.zahl.textContent = n;
  el.zahl.className = `ergebnis-zahl ${colorOf(n)} pop`;
  const farbe = { rot: 'Rot', schwarz: 'Schwarz', gruen: 'Grün' }[colorOf(n)];
  const extra = n === 0 ? '' : ` · ${n % 2 ? 'Ungerade' : 'Gerade'} · ${n <= 18 ? '1–18' : '19–36'}`;
  return `${n} ${farbe}${extra}`;
}

// ---------- Drehen ----------
async function spin() {
  const sum = totalBets();
  if (spinning || sum <= 0) return;
  if (!wallet.canAfford(sum)) {
    el.text.textContent = 'Zu wenig Chips für diesen Einsatz.';
    el.text.className = 'ergebnis-text fehler';
    return;
  }
  spinning = true;
  clearResultState();
  updateButtons();
  el.zahl.textContent = '…';
  el.zahl.className = 'ergebnis-zahl';
  el.text.textContent = 'Rien ne va plus – nichts geht mehr!';
  el.text.className = 'ergebnis-text';

  const result = spinResult();
  const res = settle(bets, result);
  // Runde vormerken (falls die Seite während der Drehung geschlossen wird),
  // das Guthaben ändert sich aber erst, wenn der Ball liegt.
  localStorage.setItem(OFFEN_KEY, JSON.stringify({ einsatz: sum, auszahlung: res.total }));

  await animateSpin(result);
  verrechnen(sum, res.total);

  const beschreibung = showResult(result);
  verlauf = [result, ...verlauf].slice(0, 14);
  localStorage.setItem(HIST_KEY, JSON.stringify(verlauf));
  renderVerlauf();

  settled = true;
  cellsByNumber[result]?.classList.add('treffer');
  const winIds = new Set(res.wins.map((w) => w.id));
  for (const chip of el.tisch.querySelectorAll('.chip.gesetzt')) {
    chip.classList.add(winIds.has(chip.dataset.bet) ? 'gewonnen' : 'verloren');
  }

  if (res.total > 0) {
    el.gewinn.textContent = formatMuenzen(res.total);
    el.text.textContent = `${beschreibung} · Gewinn ${formatMuenzen(res.total)}`;
    el.text.className = 'ergebnis-text gewinn';
  } else {
    el.text.textContent = `${beschreibung} · Leider kein Treffer`;
    el.text.className = 'ergebnis-text';
  }

  lastBets = { ...bets };
  setTimeout(() => {
    for (const chip of el.tisch.querySelectorAll('.chip.verloren')) chip.remove();
  }, 1200);
  setTimeout(() => {
    bets = {};
    history = [];
    spinning = false;
    renderBets();
  }, 2600);
  // Tisch bleibt bis zum Abräumen gesperrt
}

el.drehen.addEventListener('click', spin);
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat && e.target === document.body) {
    e.preventDefault();
    spin();
  }
});
wallet.subscribe(() => updateButtons());

vertikalQuery.addEventListener('change', () => {
  const treffer = el.tisch.querySelector('.treffer')?.dataset.bet;
  buildTable();
  renderBets();
  if (treffer) targetsByBet[treffer]?.classList.add('treffer');
});

renderChipSelector();
renderVerlauf();
renderBets();
