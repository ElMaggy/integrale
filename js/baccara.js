// Oberfläche und Animation für Baccara.
import { wallet, formatMuenzen } from './wallet.js?v=mxrdh7oh';
import { dealCard } from './cards.js?v=mxrdh7oh';
import { Baccara, BET_TYPES, total, settle } from './baccara-logic.js?v=mxrdh7oh';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
const $ = (id) => document.getElementById(id);
const el = {
  tisch: $('bac-tisch'),
  schlitten: $('schlitten'),
  hand: { spieler: $('hand-spieler'), bank: $('hand-bank') },
  wert: { spieler: $('wert-spieler'), bank: $('wert-bank') },
  seite: { spieler: $('seite-spieler'), bank: $('seite-bank') },
  meldung: $('bac-meldung'),
  felder: $('bac-felder'),
  chips: $('bac-chips'),
  summe: $('bac-summe'),
  rueck: $('bac-rueck'),
  loeschen: $('bac-loeschen'),
  wieder: $('bac-wieder'),
  austeilen: $('bac-austeilen'),
  tafel: $('bac-tafel'),
  zaehler: $('bac-zaehler'),
};

const CHIP_VALUES = [1, 5, 10, 25, 100, 500];
const CHIP_KEY = 'integrale.baccara.chip';
const HIST_KEY = 'integrale.baccara.verlauf';
let chipValue = Number(localStorage.getItem(CHIP_KEY));
if (!CHIP_VALUES.includes(chipValue)) chipValue = 10;

const game = new Baccara();
let bets = {};
let history = [];
let lastBets = null;
let busy = false;
let verlauf = JSON.parse(localStorage.getItem(HIST_KEY) || '[]').filter((x) => ['S', 'B', 'U'].includes(x));

const totalBets = (b = bets) => Object.values(b).reduce((s, v) => s + v, 0);
const chipClass = (v) => `chip-${[...CHIP_VALUES].reverse().find((c) => v >= c) || 1}`;
const kurz = (v) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1).replace('.0', '').replace('.', ',')}k` : String(v));

function setMessage(text, kind = '') {
  el.meldung.textContent = text;
  el.meldung.className = 'bj-meldung' + (kind ? ' ' + kind : '');
}

// ---------- Chips und Einsätze ----------

function renderChipSelector() {
  el.chips.innerHTML = CHIP_VALUES.map(
    (v) => `<button type="button" class="chip ${chipClass(v)}${v === chipValue ? ' gewaehlt' : ''}" data-wert="${v}">${v}</button>`
  ).join('');
}
el.chips.addEventListener('click', (e) => {
  const v = Number(e.target.closest('[data-wert]')?.dataset.wert);
  if (!v) return;
  chipValue = v;
  localStorage.setItem(CHIP_KEY, String(v));
  renderChipSelector();
});

function renderBets() {
  for (const n of el.felder.querySelectorAll('.chip.gesetzt')) n.remove();
  for (const [type, amount] of Object.entries(bets)) {
    const feld = el.felder.querySelector(`[data-bet="${type}"]`);
    const chip = document.createElement('span');
    chip.className = `chip gesetzt ${chipClass(amount)}`;
    chip.textContent = kurz(amount);
    feld.appendChild(chip);
  }
  el.summe.textContent = formatMuenzen(totalBets());
  updateButtons();
}

function updateButtons() {
  const sum = totalBets();
  el.austeilen.disabled = busy || sum <= 0 || sum > wallet.get();
  el.rueck.disabled = busy || !history.length;
  el.loeschen.disabled = busy || !sum;
  el.wieder.disabled = busy || !lastBets || sum > 0;
  el.felder.classList.toggle('gesperrt', busy);
}

function clearRoundDisplay() {
  for (const n of el.tisch.querySelectorAll('.sieger, .treffer')) n.classList.remove('sieger', 'treffer');
}

el.felder.addEventListener('click', (e) => {
  const feld = e.target.closest('[data-bet]');
  if (!feld || busy) return;
  clearRoundDisplay();
  const type = feld.dataset.bet;
  const a = Math.min(chipValue, wallet.get() - totalBets());
  if (a <= 0) {
    setMessage(wallet.canRefill() ? 'Zu wenig Chips. Oben auffüllen!' : 'Dein Guthaben ist komplett gesetzt.', 'fehler');
    return;
  }
  bets[type] = (bets[type] || 0) + a;
  history.push([type, a]);
  setMessage(`${BET_TYPES[type].label}: ${formatMuenzen(bets[type])}`);
  renderBets();
});
el.felder.addEventListener('contextmenu', (e) => {
  const feld = e.target.closest('[data-bet]');
  if (!feld || busy || !bets[feld.dataset.bet]) return;
  e.preventDefault();
  delete bets[feld.dataset.bet];
  history = history.filter(([t]) => t !== feld.dataset.bet);
  renderBets();
});
el.rueck.addEventListener('click', () => {
  if (busy || !history.length) return;
  const [t, a] = history.pop();
  bets[t] -= a;
  if (bets[t] <= 0) delete bets[t];
  renderBets();
});
el.loeschen.addEventListener('click', () => {
  bets = {};
  history = [];
  renderBets();
});
el.wieder.addEventListener('click', () => {
  if (busy || !lastBets) return;
  if (totalBets(lastBets) > wallet.get()) {
    setMessage('Für die letzten Einsätze reicht das Guthaben nicht.', 'fehler');
    return;
  }
  clearRoundDisplay();
  bets = { ...lastBets };
  history = Object.entries(bets);
  renderBets();
});

// ---------- Ergebnistafel ----------

function renderTafel() {
  const cells = verlauf.slice(-72);
  el.tafel.innerHTML = cells.map((x, i) => `<span class="perle ${x}${i === cells.length - 1 ? ' neu' : ''}">${x === 'U' ? 'U' : x}</span>`).join('');
  const count = (k) => verlauf.filter((x) => x === k).length;
  el.zaehler.innerHTML = `<span><span class="perle S">S</span> Spieler ${count('S')}</span><span><span class="perle B">B</span> Bank ${count('B')}</span><span><span class="perle U">U</span> Unentschieden ${count('U')}</span>`;
}

// ---------- Runde ----------

function updateValue(side, cards) {
  el.wert[side].textContent = cards.length ? String(total(cards)) : '';
}

async function deal() {
  const sum = totalBets();
  if (busy || sum <= 0) return;
  if (!wallet.take(sum)) {
    setMessage('Zu wenig Chips für diesen Einsatz.', 'fehler');
    return;
  }
  busy = true;
  clearRoundDisplay();
  updateButtons();
  const r = game.play();
  const res = settle(bets, r);
  wallet.add(res.back); // sofort gutschreiben, Anzeige folgt

  el.hand.spieler.innerHTML = '';
  el.hand.bank.innerHTML = '';
  updateValue('spieler', []);
  updateValue('bank', []);
  if (game.reshuffled) {
    setMessage('Der Schlitten wird neu gemischt …');
    await sleep(800);
  }
  setMessage('Karten werden ausgeteilt …');

  const shown = { spieler: [], bank: [] };
  for (let i = 0; i < r.order.length; i++) {
    const { to, card } = r.order[i];
    if (i === 4) {
      setMessage(to === 'spieler' ? 'Der Spieler zieht eine dritte Karte.' : 'Die Bank zieht eine dritte Karte.');
      await sleep(700);
    } else if (i === 5) {
      setMessage('Die Bank zieht eine dritte Karte.');
      await sleep(700);
    }
    const node = await dealCard(el.hand[to], card, el.schlitten);
    if (i >= 4) node.classList.add('dritte');
    shown[to].push(card);
    updateValue(to, shown[to]);
    await sleep(i < 4 ? 120 : 250);
  }
  await sleep(300);

  // Ergebnis
  const name = { spieler: 'Spieler', bank: 'Bank' };
  let text;
  if (r.winner === 'unentschieden') {
    text = `Unentschieden ${r.spielerPunkte}:${r.bankPunkte}.`;
    el.seite.spieler.classList.add('sieger');
    el.seite.bank.classList.add('sieger');
  } else {
    const p = r.winner === 'spieler' ? r.spielerPunkte : r.bankPunkte;
    text = `${name[r.winner]} gewinnt mit ${p}${r.natural ? ' (Natural)' : ''}.`;
    el.seite[r.winner].classList.add('sieger');
  }
  const winFelder = [r.winner, r.spielerPaar && 'spielerPaar', r.bankPaar && 'bankPaar'].filter(Boolean);
  for (const t of winFelder) el.felder.querySelector(`[data-bet="${t}"]`)?.classList.add('treffer');

  const netto = res.back - sum;
  if (netto > 0) setMessage(`${text} Du gewinnst ${formatMuenzen(netto)}!`, 'gewinn');
  else if (netto === 0) setMessage(`${text} Du bekommst deinen Einsatz zurück.`);
  else if (res.back > 0) setMessage(`${text} Du bekommst ${formatMuenzen(res.back)} zurück.`, 'verlust');
  else setMessage(`${text} Du verlierst ${formatMuenzen(sum)}.`, 'verlust');

  verlauf.push(r.winner === 'spieler' ? 'S' : r.winner === 'bank' ? 'B' : 'U');
  verlauf = verlauf.slice(-72);
  localStorage.setItem(HIST_KEY, JSON.stringify(verlauf));
  renderTafel();

  // Chips: verlorene verschwinden, danach Tisch abräumen
  const won = new Set(res.lines.filter((l) => l.back > 0).map((l) => l.type));
  for (const chip of el.felder.querySelectorAll('.chip.gesetzt')) {
    chip.classList.add(won.has(chip.parentElement.dataset.bet) ? 'gewonnen' : 'verloren');
  }
  lastBets = { ...bets };
  await sleep(1600);
  bets = {};
  history = [];
  busy = false;
  renderBets();
}

el.austeilen.addEventListener('click', deal);
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat && e.target === document.body) {
    e.preventDefault();
    if (!totalBets() && lastBets) el.wieder.click();
    deal();
  }
});
wallet.subscribe(() => updateButtons());

renderChipSelector();
renderTafel();
renderBets();
