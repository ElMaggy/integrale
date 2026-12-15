// Oberfläche des Slot-Automaten.
import { wallet, formatMuenzen } from './wallet.js';
import { weightedPick } from './rng.js';
import {
  REELS, ROWS, SYMBOLS, PAYLINES, LINE_BETS,
  spinGrid, evaluateGrid, symbolById,
} from './slots-logic.js';

const BET_KEY = 'integrale.slots.linieneinsatz';
const FILLER = 18; // Zusatzsymbole, die beim Drehen vorbeilaufen
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const el = {
  walzen: document.getElementById('walzen'),
  meldung: document.getElementById('meldung'),
  letzter: document.getElementById('letzter-gewinn'),
  knoepfe: document.getElementById('einsatz-knoepfe'),
  gesamt: document.getElementById('gesamteinsatz'),
  drehen: document.getElementById('drehen'),
  auto: document.getElementById('auto'),
  liste: document.getElementById('gewinnliste'),
  tabelle: document.getElementById('gewinntabelle'),
  linien: document.getElementById('linien'),
};

let lineBet = Number(localStorage.getItem(BET_KEY));
if (!LINE_BETS.includes(lineBet)) lineBet = LINE_BETS[0];
let spinning = false;
let autoplay = false;
let grid = spinGrid();

const totalBet = () => lineBet * PAYLINES.length;

// ---------- Aufbau ----------

function symbolHtml(id) {
  const s = symbolById(id);
  return `<div class="symbol" data-id="${id}" aria-label="${s.name}">${s.glyph}</div>`;
}

const strips = [];
for (let r = 0; r < REELS; r++) {
  const walze = document.createElement('div');
  walze.className = 'walze';
  const strip = document.createElement('div');
  strip.className = 'streifen';
  strip.innerHTML = grid[r].map(symbolHtml).join('');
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
el.knoepfe.addEventListener('click', (e) => {
  const b = Number(e.target.dataset.bet);
  if (!b || spinning) return;
  lineBet = b;
  localStorage.setItem(BET_KEY, String(b));
  renderBetButtons();
  updateButtons();
});

el.tabelle.innerHTML = [...SYMBOLS]
  .reverse()
  .map((s) => `<tr><td><span class="sym" title="${s.name}">${s.glyph}</span></td>${s.pays.map((p) => `<td>${p}</td>`).join('')}</tr>`)
  .join('');

el.linien.innerHTML = PAYLINES.map((line, i) => {
  const cells = [];
  for (let row = 0; row < ROWS; row++) {
    for (let reel = 0; reel < REELS; reel++) cells.push(`<span${line[reel] === row ? ' class="an"' : ''}></span>`);
  }
  return `<div class="linie-mini" title="Linie ${i + 1}"><span class="nr">${i + 1}</span>${cells.join('')}</div>`;
}).join('');

// ---------- Drehen ----------

function setMessage(text, kind = '') {
  el.meldung.textContent = text;
  el.meldung.className = 'meldung' + (kind ? ' ' + kind : '');
}

function updateButtons() {
  const affordable = wallet.canAfford(totalBet());
  el.drehen.disabled = spinning || !affordable;
  el.auto.disabled = !affordable && !autoplay;
  el.auto.classList.toggle('aktiv', autoplay);
  el.auto.textContent = autoplay ? 'Auto stoppen' : 'Auto';
  for (const b of el.knoepfe.querySelectorAll('button')) b.disabled = spinning;
  if (!spinning && !affordable) {
    setMessage(wallet.canRefill() ? 'Guthaben reicht nicht. Oben auf „Auffüllen“ klicken.' : 'Guthaben reicht nicht. Wähle einen kleineren Einsatz.', 'fehler');
  }
}

function animateReel(r, finalCol, duration) {
  const strip = strips[r];
  const current = [...strip.querySelectorAll('.symbol')].slice(-ROWS).map((n) => n.dataset.id);
  const filler = Array.from({ length: FILLER }, () => weightedPick(SYMBOLS).id);
  const ids = [...finalCol, ...filler, ...current];
  strip.innerHTML = ids.map(symbolHtml).join('');

  if (reduceMotion) {
    strip.innerHTML = finalCol.map(symbolHtml).join('');
    return Promise.resolve();
  }

  const startPct = -((ids.length - ROWS) / ids.length) * 100;
  const anim = strip.animate(
    [{ transform: `translateY(${startPct}%)` }, { transform: 'translateY(0)' }],
    { duration, easing: 'cubic-bezier(.25,.75,.3,1.04)', fill: 'forwards' }
  );
  return anim.finished.then(() => {
    strip.innerHTML = finalCol.map(symbolHtml).join('');
    anim.cancel();
  });
}

function highlight(wins) {
  for (const w of wins) {
    for (const [reel, row] of w.cells) {
      strips[reel].children[row]?.classList.add('gewinn');
    }
  }
}

async function spin() {
  if (spinning) return;
  const bet = totalBet();
  if (!wallet.take(bet)) {
    autoplay = false;
    updateButtons();
    return;
  }
  spinning = true;
  el.liste.innerHTML = '';
  setMessage('Die Walzen drehen …');
  updateButtons();

  grid = spinGrid();
  const result = evaluateGrid(grid, lineBet);

  await Promise.all(grid.map((col, r) => animateReel(r, col, 650 + r * 220)));

  if (result.total > 0) {
    wallet.add(result.total);
    highlight(result.wins);
    const faktor = result.total / bet;
    setMessage(`Gewinn: ${formatMuenzen(result.total)} ◈${faktor >= 10 ? ' – großartig!' : ''}`, 'gewinn');
    el.letzter.textContent = `Letzter Gewinn: ${formatMuenzen(result.total)} ◈`;
    el.liste.innerHTML = result.wins
      .map((w) => `<li>Linie ${w.line}: ${w.count}× <span class="sym">${symbolById(w.symbol).glyph}</span> = ${formatMuenzen(w.amount)} ◈</li>`)
      .join('');
  } else {
    setMessage('Diesmal nichts. Nochmal?');
  }

  spinning = false;
  updateButtons();

  if (autoplay) {
    if (wallet.canAfford(totalBet())) {
      setTimeout(() => autoplay && spin(), result.total > 0 ? 1100 : 450);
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
  if (e.code === 'Space' && !e.repeat && e.target === document.body) {
    e.preventDefault();
    spin();
  }
});
wallet.subscribe(() => {
  if (!spinning) {
    updateButtons();
    if (wallet.canAfford(totalBet()) && el.meldung.classList.contains('fehler')) setMessage('Viel Spaß!');
  }
});

renderBetButtons();
updateButtons();
