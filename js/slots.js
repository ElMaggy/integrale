// Oberfläche und Animation des Slot-Automaten.
import { wallet, formatMuenzen } from './wallet.js?v=mxq1o0ex';
import { weightedPick } from './rng.js?v=mxq1o0ex';
import { SYMBOL_SVG, installSymbolDefs } from './symbols.js?v=mxq1o0ex';
import {
  REELS, ROWS, SYMBOLS, PAYLINES, LINE_BETS, LINE_COUNTS, lineFactor,
  spinGrid, evaluateGrid, symbolById,
} from './slots-logic.js?v=mxq1o0ex';

installSymbolDefs();

const BET_KEY = 'integrale.slots.linieneinsatz';
const LINES_KEY = 'integrale.slots.linien';
const LINE_COLORS = ['#ffd23f', '#ff4d6d', '#4dd2ff', '#7cff6b', '#ff9f1c', '#c77dff', '#ff66c4', '#3cffd0', '#fff36b', '#ff7b54'];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (id) => document.getElementById(id);
const el = {
  automat: $('automat'),
  walzen: $('walzen'),
  overlay: $('linien-overlay'),
  meldung: $('meldung'),
  letzter: $('letzter-gewinn'),
  knoepfe: $('einsatz-knoepfe'),
  linienKnoepfe: $('linien-knoepfe'),
  zeile: $('automat-zeile'),
  faktor: $('faktor-text'),
  gesamt: $('gesamteinsatz'),
  drehen: $('drehen'),
  auto: $('auto'),
  liste: $('gewinnliste'),
  tabelle: $('gewinntabelle'),
  linien: $('linien'),
  gg: $('grossgewinn'),
  ggTitel: $('gg-titel'),
  ggBetrag: $('gg-betrag'),
};

let lineBet = Number(localStorage.getItem(BET_KEY));
if (!LINE_BETS.includes(lineBet)) lineBet = LINE_BETS[0];
let lines = Number(localStorage.getItem(LINES_KEY));
if (!LINE_COUNTS.includes(lines)) lines = PAYLINES.length;
let spinning = false;
let autoplay = false;
let lineCycleTimer = null;

const totalBet = () => lineBet * lines;
const symbolHtml = (id) => `<div class="symbol" data-id="${id}" title="${symbolById(id).name}">${SYMBOL_SVG[id]}</div>`;
const randomId = () => weightedPick(SYMBOLS).id;

// ---------- Aufbau ----------

const strips = [];
const startGrid = spinGrid();
for (let r = 0; r < REELS; r++) {
  const walze = document.createElement('div');
  walze.className = 'walze';
  const strip = document.createElement('div');
  strip.className = 'streifen';
  strip.innerHTML = startGrid[r].map(symbolHtml).join('');
  walze.appendChild(strip);
  el.walzen.appendChild(walze);
  strips.push(strip);
}

function renderBetButtons() {
  el.knoepfe.innerHTML = LINE_BETS.map(
    (b) => `<button type="button" class="btn klein${b === lineBet ? ' aktiv' : ''}" data-bet="${b}">${b}</button>`
  ).join('');
  el.gesamt.textContent = formatMuenzen(totalBet());
}
function renderLineButtons() {
  el.linienKnoepfe.innerHTML = LINE_COUNTS.map(
    (n) => `<button type="button" class="btn klein${n === lines ? ' aktiv' : ''}" data-lines="${n}">${n}</button>`
  ).join('');
  el.gesamt.textContent = formatMuenzen(totalBet());
  el.zeile.textContent = `★ 5 Walzen · ${lines} ${lines === 1 ? 'Linie' : 'Linien'} ★`;
  renderPaytable();
  for (const [i, mini] of [...el.linien.children].entries()) mini.classList.toggle('aus', i >= lines);
}
el.linienKnoepfe.addEventListener('click', (e) => {
  const n = Number(e.target.dataset.lines);
  if (!n || spinning || autoplay) return;
  lines = n;
  localStorage.setItem(LINES_KEY, String(n));
  clearWinDisplay();
  el.liste.innerHTML = '';
  renderLineButtons();
  updateButtons();
});

el.knoepfe.addEventListener('click', (e) => {
  const b = Number(e.target.dataset.bet);
  if (!b || spinning || autoplay) return;
  lineBet = b;
  localStorage.setItem(BET_KEY, String(b));
  renderBetButtons();
  updateButtons();
});

const fmtFaktor = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
function renderPaytable() {
  const f = lineFactor(lines);
  el.tabelle.innerHTML = [...SYMBOLS]
    .reverse()
    .map((s) => `<tr><td><span class="sym" title="${s.name}">${SYMBOL_SVG[s.id]}</span></td>${s.pays.map((p) => `<td>${fmtFaktor.format(p * f)}</td>`).join('')}</tr>`)
    .join('');
  el.faktor.textContent = `Auszahlung bei ${lines} ${lines === 1 ? 'Linie' : 'Linien'}: ${Math.round(f * 100)} % (Werte schon eingerechnet, Gewinne werden gerundet).`;
}

el.linien.innerHTML = PAYLINES.map((line, i) => {
  const cells = [];
  for (let row = 0; row < ROWS; row++) {
    for (let reel = 0; reel < REELS; reel++) cells.push(`<span${line[reel] === row ? ' class="an"' : ''}></span>`);
  }
  return `<div class="linie-mini" style="--farbe:${LINE_COLORS[i]}" title="Linie ${i + 1}"><span class="nr">${i + 1}</span>${cells.join('')}</div>`;
}).join('');

// ---------- Anzeige ----------

function setMessage(text, kind = 'info') {
  el.meldung.textContent = text;
  el.meldung.className = 'wert' + (kind ? ' ' + kind : '');
}

function updateButtons() {
  const affordable = wallet.canAfford(totalBet());
  el.drehen.disabled = spinning || autoplay || !affordable;
  el.auto.disabled = !affordable && !autoplay;
  el.auto.classList.toggle('aktiv', autoplay);
  el.auto.textContent = autoplay ? 'Stopp' : 'Auto';
  for (const b of el.automat.querySelectorAll('.einsatz-knoepfe button')) b.disabled = spinning || autoplay;
  if (!spinning && !affordable) {
    setMessage(wallet.canRefill() ? 'Zu wenig Chips. Oben auffüllen!' : 'Zu wenig Chips. Kleineren Einsatz wählen.', 'fehler');
  }
}

function countUp(node, target, duration) {
  if (reduceMotion || duration <= 0) {
    node.textContent = formatMuenzen(target);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      node.textContent = formatMuenzen(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

// ---------- Gewinnlinien ----------

function linePoints(lineIdx, count = REELS) {
  return PAYLINES[lineIdx]
    .slice(0, count)
    .map((row, reel) => `${reel * 100 + 50},${row * 100 + 50}`)
    .join(' ');
}

function showLines(wins) {
  el.overlay.innerHTML = wins
    .map((w) => `<polyline points="${linePoints(w.line - 1)}" stroke="${LINE_COLORS[w.line - 1]}" />`)
    .join('');
}

function clearWinDisplay() {
  clearInterval(lineCycleTimer);
  lineCycleTimer = null;
  el.overlay.innerHTML = '';
  el.automat.classList.remove('gewinnt');
  for (const s of el.walzen.querySelectorAll('.symbol.gewinn')) s.classList.remove('gewinn');
}

function highlightCells(wins) {
  for (const s of el.walzen.querySelectorAll('.symbol.gewinn')) s.classList.remove('gewinn');
  for (const w of wins) for (const [reel, row] of w.cells) strips[reel].children[row]?.classList.add('gewinn');
}

function presentWins(wins) {
  el.automat.classList.add('gewinnt');
  showLines(wins);
  highlightCells(wins);
  if (wins.length > 1 && !reduceMotion) {
    // Nach dem Überblick einzeln durch die Gewinnlinien schalten
    let i = -1;
    lineCycleTimer = setInterval(() => {
      i = (i + 1) % (wins.length + 1);
      const shown = i === wins.length ? wins : [wins[i]];
      showLines(shown);
      highlightCells(shown);
    }, 1100);
  }
}

// ---------- Großer Gewinn ----------

let ggResolve = null;
function closeBigWin() {
  el.gg.classList.remove('sichtbar');
  for (const m of el.gg.querySelectorAll('.muenze')) m.remove();
  if (ggResolve) { ggResolve(); ggResolve = null; }
}
el.gg.addEventListener('click', closeBigWin);

function bigWin(amount, factor) {
  el.ggTitel.textContent = factor >= 50 ? 'MEGA WIN' : 'BIG WIN';
  el.gg.classList.add('sichtbar');
  if (!reduceMotion) {
    const h = el.automat.offsetHeight + 60;
    for (let i = 0; i < 40; i++) {
      const m = document.createElement('span');
      m.className = 'muenze';
      m.style.left = `${Math.random() * 100}%`;
      m.style.setProperty('--fall', `${h}px`);
      m.style.animationDuration = `${1.4 + Math.random() * 1.6}s`;
      m.style.animationDelay = `${Math.random() * 1.8}s`;
      el.gg.appendChild(m);
    }
  }
  countUp(el.ggBetrag, amount, 2200);
  return new Promise((resolve) => {
    ggResolve = resolve;
    setTimeout(closeBigWin, 4200);
  });
}

// ---------- Walzen-Animation ----------

function animateReel(r, finalCol, duration) {
  const strip = strips[r];
  const current = [...strip.children].slice(-ROWS).map((n) => n.dataset.id);

  if (reduceMotion) {
    strip.innerHTML = finalCol.map(symbolHtml).join('');
    return Promise.resolve();
  }

  // Streifen: Endergebnis oben, viele Zufallssymbole, aktuelles Bild unten.
  const filler = Array.from({ length: 22 + r * 6 }, randomId);
  const ids = [...finalCol, ...filler, ...current];
  strip.innerHTML = ids.map(symbolHtml).join('');

  const n = ids.length;
  const pct = (cells) => (cells / n) * 100;
  const start = -pct(n - ROWS);
  const anim = strip.animate(
    [
      { transform: `translateY(${start}%)`, easing: 'ease-in' },
      { transform: `translateY(${start - pct(0.25)}%)`, offset: 0.06, easing: 'cubic-bezier(.35,.1,.25,1)' }, // Ausholen
      { transform: `translateY(${pct(0.22)}%)`, offset: 0.93, easing: 'ease-in-out' }, // Überschwingen
      { transform: 'translateY(0%)' },
    ],
    { duration, fill: 'forwards' }
  );
  strip.classList.add('unscharf');
  const blurOff = setTimeout(() => strip.classList.remove('unscharf'), duration * 0.72);

  return anim.finished.then(() => {
    clearTimeout(blurOff);
    strip.classList.remove('unscharf');
    strip.innerHTML = finalCol.map(symbolHtml).join('');
    anim.cancel();
    strip.parentElement.animate(
      [{ transform: 'translateY(0)' }, { transform: 'translateY(2px)' }, { transform: 'translateY(0)' }],
      { duration: 120 }
    );
  });
}

// ---------- Spielablauf ----------

async function spin() {
  if (spinning) return;
  const bet = totalBet();
  if (!wallet.take(bet)) {
    autoplay = false;
    updateButtons();
    return;
  }
  spinning = true;
  clearWinDisplay();
  el.liste.innerHTML = '';
  setMessage('Viel Glück!');
  updateButtons();

  const grid = spinGrid();
  const result = evaluateGrid(grid, lineBet, lines);
  wallet.add(result.total); // sofort gutschreiben, die Anzeige zieht nach

  await Promise.all(grid.map((col, r) => animateReel(r, col, 1100 + r * 280)));

  if (result.total > 0) {
    const factor = result.total / bet;
    presentWins(result.wins);
    el.liste.innerHTML = result.wins
      .map((w) => `<li><span class="punkt" style="background:${LINE_COLORS[w.line - 1]}"></span>Linie ${w.line}: ${w.count}× ${symbolById(w.symbol).name} = ${formatMuenzen(w.amount)}</li>`)
      .join('');
    setMessage('0', '');
    if (factor >= 15) await bigWin(result.total, factor);
    await countUp(el.meldung, result.total, Math.min(1500, 300 + factor * 60));
    el.letzter.textContent = formatMuenzen(result.total);
  } else {
    setMessage('Kein Gewinn');
  }

  spinning = false;
  updateButtons();

  if (autoplay) {
    if (wallet.canAfford(totalBet())) {
      setTimeout(() => autoplay && spin(), result.total > 0 ? 1400 : 500);
    } else {
      autoplay = false;
      updateButtons();
    }
  }
}

el.drehen.addEventListener('click', spin);
el.auto.addEventListener('click', () => {
  autoplay = !autoplay;
  updateButtons();
  if (autoplay && !spinning) spin();
});
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat && (e.target === document.body || e.target === el.drehen)) {
    e.preventDefault();
    if (el.gg.classList.contains('sichtbar')) closeBigWin();
    else if (!autoplay) spin();
  }
});
wallet.subscribe(() => {
  if (!spinning) {
    updateButtons();
    if (wallet.canAfford(totalBet()) && el.meldung.classList.contains('fehler')) setMessage('Viel Glück!');
  }
});

renderBetButtons();
renderLineButtons();
updateButtons();
