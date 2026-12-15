// Oberfläche und Animation für Blackjack.
import { wallet, formatMuenzen } from './wallet.js?v=mxokzwqe';
import { Blackjack, handValue } from './blackjack-logic.js?v=mxokzwqe';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const el = {
  tisch: $('bj-tisch'),
  schlitten: $('schlitten'),
  dealerHand: $('dealer-hand'),
  dealerWert: $('dealer-wert'),
  spieler: $('spieler-haende'),
  meldung: $('bj-meldung'),
  kreis: $('einsatz-kreis'),
  einsatzfeld: $('einsatzfeld'),
  chips: $('bj-chips'),
  loeschen: $('bj-loeschen'),
  x2: $('bj-verdoppeln-einsatz'),
  austeilen: $('austeilen'),
  gSetzen: $('gruppe-setzen'),
  gSpielen: $('gruppe-spielen'),
  gVers: $('gruppe-versicherung'),
  versBetrag: $('vers-betrag'),
  ziehen: $('ziehen'),
  halten: $('halten'),
  verdoppeln: $('verdoppeln'),
  teilen: $('teilen'),
  versJa: $('vers-ja'),
  versNein: $('vers-nein'),
};

const CHIP_VALUES = [1, 5, 10, 25, 100, 500];
const CHIP_KEY = 'integrale.blackjack.chip';
const BET_KEY = 'integrale.blackjack.einsatz';
let chipValue = Number(localStorage.getItem(CHIP_KEY));
if (!CHIP_VALUES.includes(chipValue)) chipValue = 10;
let bet = Number(localStorage.getItem(BET_KEY)) || 0;

const game = new Blackjack();
let busy = false;             // Animation läuft
const shown = new Set();      // bereits sichtbare Karten (Objekt-Identität)
let holeRevealed = false;
let handEls = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
const RED_SUITS = new Set(['♥', '♦']);

// ---------- Karten ----------

function cardFace(card) {
  const red = RED_SUITS.has(card.suit) ? ' rot' : '';
  const face = ['J', 'Q', 'K'].includes(card.rank);
  const label = { J: 'B', Q: 'D', K: 'K', A: 'A' }[card.rank] || card.rank; // Bube, Dame, König
  const center = face
    ? `<div class="bild-karte"><span class="bild-buchstabe">${label}</span><span class="bild-farbe">${card.suit}</span></div>`
    : card.rank === 'A'
      ? `<span class="mitte gross">${card.suit}</span>`
      : `<span class="mitte">${card.suit}</span>`;
  return `<div class="spielkarte-bj vorne${red}">
      <span class="ecke oben"><b>${label}</b>${card.suit}</span>
      ${center}
      <span class="ecke unten"><b>${label}</b>${card.suit}</span>
    </div>`;
}

function cardEl(card, hidden = false) {
  const wrap = document.createElement('div');
  wrap.className = 'karte-bj' + (hidden ? ' verdeckt' : '');
  wrap.innerHTML = `<div class="karte-innen">${cardFace(card)}<div class="karte-ruecken hinten"></div></div>`;
  return wrap;
}

async function dealCardTo(container, card, { hidden = false, animate = true } = {}) {
  const node = cardEl(card, hidden);
  container.appendChild(node);
  shown.add(card);
  if (!animate || reduceMotion) return;
  const from = el.schlitten.getBoundingClientRect();
  const to = node.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  await node.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) rotate(-25deg) scale(.8)`, opacity: 0.6 },
      { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 },
    ],
    { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' }
  ).finished;
}

function valueText(cards, isDealerHidden = false, split = false) {
  if (isDealerHidden) return String(handValue([cards[0]]).total);
  const v = handValue(cards);
  if (cards.length === 2 && v.total === 21 && !split) return 'BJ';
  if (v.soft && v.total < 21) return `${v.total - 10}/${v.total}`;
  return String(v.total);
}

// ---------- Spieler-Hände ----------

function rebuildHands() {
  el.spieler.innerHTML = '';
  handEls = game.hands.map((h, i) => {
    const box = document.createElement('div');
    box.className = 'bj-spielerhand';
    box.innerHTML = `
      <div class="bj-hand"></div>
      <div class="bj-hand-info"><span class="bj-wert"></span><span class="bj-handeinsatz"><span class="coin"></span> <span class="betrag"></span></span></div>
      <div class="bj-ergebnis" hidden></div>`;
    const handNode = box.querySelector('.bj-hand');
    for (const c of h.cards) if (shown.has(c)) handNode.appendChild(cardEl(c));
    el.spieler.appendChild(box);
    return box;
  });
  updateHandInfo();
}

function updateHandInfo() {
  game.hands.forEach((h, i) => {
    const box = handEls[i];
    if (!box) return;
    const visible = h.cards.filter((c) => shown.has(c));
    const v = box.querySelector('.bj-wert');
    v.textContent = visible.length ? valueText(visible, false, h.split) : '';
    v.classList.toggle('bust', handValue(visible).total > 21);
    box.querySelector('.betrag').textContent = formatMuenzen(h.bet) + (h.doubled ? ' (×2)' : '');
    box.classList.toggle('aktiv', game.phase === 'player' && i === game.active && game.hands.length > 1);
  });
}

function updateDealerValue() {
  const visible = game.dealer.filter((c) => shown.has(c));
  if (!visible.length) {
    el.dealerWert.hidden = true;
    return;
  }
  el.dealerWert.hidden = false;
  el.dealerWert.textContent = holeRevealed ? valueText(visible) : valueText(visible, true);
  el.dealerWert.classList.toggle('bust', holeRevealed && handValue(visible).total > 21);
}

/** Bringt die Anzeige auf den Stand der Spiellogik, Karte für Karte. */
async function sync() {
  if (handEls.length !== game.hands.length) rebuildHands();
  for (let i = 0; i < game.hands.length; i++) {
    const handNode = handEls[i].querySelector('.bj-hand');
    for (const c of game.hands[i].cards) {
      if (!shown.has(c)) {
        await dealCardTo(handNode, c);
        updateHandInfo();
        await sleep(120);
      }
    }
  }
  updateHandInfo();

  if (game.phase === 'done' || game.phase === 'dealer') {
    if (!holeRevealed) {
      holeRevealed = true;
      const hole = el.dealerHand.children[1];
      if (hole) {
        hole.classList.remove('verdeckt');
        await sleep(450);
      }
      updateDealerValue();
    }
    for (const c of game.dealer) {
      if (!shown.has(c)) {
        await sleep(350);
        await dealCardTo(el.dealerHand, c);
        updateDealerValue();
      }
    }
  }
}

// ---------- Einsatz ----------

const chipClass = (v) => `chip-${[...CHIP_VALUES].reverse().find((c) => v >= c) || 1}`;

function renderChipSelector() {
  el.chips.innerHTML = CHIP_VALUES.map(
    (v) => `<button type="button" class="chip ${chipClass(v)}${v === chipValue ? ' gewaehlt' : ''}" data-wert="${v}" title="${v} setzen">${v}</button>`
  ).join('');
}

function chipStack(amount) {
  const chips = [];
  let rest = amount;
  for (const v of [...CHIP_VALUES].reverse()) {
    while (rest >= v && chips.length < 8) {
      chips.push(v);
      rest -= v;
    }
  }
  return chips.reverse();
}

function renderBet() {
  const amount = game.phase === 'betting' || game.phase === 'done' ? bet : game.hands.reduce((s, h) => s + h.bet, 0);
  el.kreis.innerHTML = amount
    ? `<div class="stapel">${chipStack(amount).map((v, i) => `<span class="chip gesetzt-bj ${chipClass(v)}" style="--i:${i}"></span>`).join('')}</div><span class="bj-kreis-betrag">${formatMuenzen(amount)}</span>`
    : '<span class="bj-kreis-label">Einsatz</span>';
  updateButtons();
}

function setMessage(text, kind = '') {
  el.meldung.textContent = text;
  el.meldung.className = 'bj-meldung' + (kind ? ' ' + kind : '');
}

function updateButtons() {
  const betting = (game.phase === 'betting' || game.phase === 'done') && !busy;
  el.gSetzen.hidden = !betting;
  el.gSpielen.hidden = game.phase !== 'player';
  el.gVers.hidden = game.phase !== 'insurance';
  el.einsatzfeld.classList.toggle('klickbar', betting && !busy);

  el.austeilen.disabled = busy || !betting || bet <= 0 || bet > wallet.get();
  el.loeschen.disabled = busy || !bet;
  el.x2.disabled = busy || !bet || bet * 2 > wallet.get();
  for (const b of el.chips.querySelectorAll('button')) b.disabled = busy;

  const h = game.activeHand;
  const playing = game.phase === 'player' && !busy;
  el.ziehen.disabled = !playing || !game.canHit();
  el.halten.disabled = !playing;
  el.verdoppeln.disabled = !playing || !game.canDouble() || !wallet.canAfford(h?.bet);
  el.teilen.disabled = !playing || !game.canSplit() || !wallet.canAfford(h?.bet);
  el.versJa.disabled = busy;
  el.versNein.disabled = busy;
}

el.chips.addEventListener('click', (e) => {
  const v = Number(e.target.closest('[data-wert]')?.dataset.wert);
  if (!v || busy) return;
  chipValue = v;
  localStorage.setItem(CHIP_KEY, String(v));
  renderChipSelector();
  addToBet(v);
});
el.einsatzfeld.addEventListener('click', () => addToBet(chipValue));

function addToBet(v) {
  if (busy || !(game.phase === 'betting' || game.phase === 'done')) return;
  if (bet + v > wallet.get()) {
    setMessage(wallet.canRefill() ? 'Zu wenig Chips. Oben auffüllen!' : 'Mehr Chips hast du nicht.', 'fehler');
    return;
  }
  bet += v;
  localStorage.setItem(BET_KEY, String(bet));
  setMessage(`Einsatz: ${formatMuenzen(bet)}`);
  renderBet();
}
el.loeschen.addEventListener('click', () => {
  bet = 0;
  localStorage.setItem(BET_KEY, '0');
  renderBet();
});
el.x2.addEventListener('click', () => {
  if (bet * 2 <= wallet.get()) {
    bet *= 2;
    localStorage.setItem(BET_KEY, String(bet));
    renderBet();
  }
});

// ---------- Spielablauf ----------

async function run(action) {
  if (busy) return;
  busy = true;
  updateButtons();
  try {
    await action();
    await sync();
    if (game.phase === 'done') showResult();
    else if (game.phase === 'insurance') {
      el.versBetrag.textContent = formatMuenzen(game.maxInsurance());
      setMessage('Versicherung gegen einen Dealer-Blackjack?');
    } else if (game.phase === 'player') {
      const multi = game.hands.length > 1 ? ` (Hand ${game.active + 1} von ${game.hands.length})` : '';
      setMessage(`Dein Zug${multi}: Karte ziehen oder halten?`);
    }
  } finally {
    busy = false;
    renderBet();
    updateHandInfo();
  }
}

function clearTable() {
  shown.clear();
  holeRevealed = false;
  el.dealerHand.innerHTML = '';
  el.dealerWert.hidden = true;
  el.spieler.innerHTML = '';
  handEls = [];
}

el.austeilen.addEventListener('click', () => deal());

function deal() {
  if (busy || bet <= 0 || !(game.phase === 'betting' || game.phase === 'done')) return;
  if (!wallet.take(bet)) {
    setMessage('Zu wenig Chips für diesen Einsatz.', 'fehler');
    return;
  }
  run(async () => {
    clearTable();
    setMessage('Karten werden ausgeteilt …');
    game.deal(bet);
    if (game.phase === 'done') wallet.add(game.result.total);
    if (game.reshuffled) {
      setMessage('Der Schlitten wird neu gemischt …');
      await sleep(700);
    }
    rebuildHands();
    renderBet();
    const handNode = handEls[0].querySelector('.bj-hand');
    const [p1, p2] = game.hands[0].cards;
    const [d1, d2] = game.dealer;
    await dealCardTo(handNode, p1);
    updateHandInfo();
    await sleep(80);
    await dealCardTo(el.dealerHand, d1);
    updateDealerValue();
    await sleep(80);
    await dealCardTo(handNode, p2);
    updateHandInfo();
    await sleep(80);
    await dealCardTo(el.dealerHand, d2, { hidden: true });
    if (game.phase === 'done' && game.result.dealerBJ) await sleep(400);
  });
}

el.versJa.addEventListener('click', () => {
  const cost = game.maxInsurance();
  if (!wallet.take(cost)) {
    setMessage('Für die Versicherung reicht das Guthaben nicht.', 'fehler');
    return;
  }
  run(async () => {
    game.insurance(true);
    if (game.phase === 'done') wallet.add(game.result.total);
  });
});
el.versNein.addEventListener('click', () =>
  run(async () => {
    game.insurance(false);
    if (game.phase === 'done') wallet.add(game.result.total);
  })
);

function playerAction(fn, costFn) {
  if (busy || game.phase !== 'player') return;
  const cost = costFn ? costFn() : 0;
  if (cost && !wallet.take(cost)) {
    setMessage('Dafür reicht das Guthaben nicht.', 'fehler');
    return;
  }
  run(async () => {
    fn();
    if (game.phase === 'done') wallet.add(game.result.total);
  });
}
el.ziehen.addEventListener('click', () => game.canHit() && playerAction(() => game.hit()));
el.halten.addEventListener('click', () => playerAction(() => game.stand()));
el.verdoppeln.addEventListener('click', () => game.canDouble() && playerAction(() => game.double(), () => game.activeHand.bet));
el.teilen.addEventListener('click', () => game.canSplit() && playerAction(() => game.split(), () => game.activeHand.bet));

const OUTCOME_TEXT = {
  blackjack: ['BLACKJACK!', 'gewinn'],
  win: ['Gewonnen', 'gewinn'],
  push: ['Unentschieden', 'push'],
  lose: ['Verloren', 'verlust'],
  bust: ['Überkauft', 'verlust'],
};

function showResult() {
  const r = game.result;
  r.outcomes.forEach((o, i) => {
    const box = handEls[i]?.querySelector('.bj-ergebnis');
    if (!box) return;
    const [text, cls] = OUTCOME_TEXT[o.outcome];
    const delta = o.back - o.bet;
    box.innerHTML = `${text}${delta > 0 ? ` <b>+${formatMuenzen(delta)}</b>` : ''}`;
    box.className = `bj-ergebnis ${cls}`;
    box.hidden = false;
  });
  const einsatz = r.outcomes.reduce((s, o) => s + o.bet, 0) + game.insuranceBet;
  const netto = r.total - einsatz;
  let text;
  if (r.outcomes.every((o) => o.outcome === 'bust')) text = 'Überkauft!';
  else if (r.dealerBJ) text = 'Der Dealer hat Blackjack.';
  else if (handValue(game.dealer).total > 21) text = 'Der Dealer hat sich überkauft!';
  else text = `Der Dealer hat ${handValue(game.dealer).total}.`;
  if (r.insuranceBack) text += ` Die Versicherung zahlt ${formatMuenzen(r.insuranceBack)}.`;
  if (netto > 0) setMessage(`${text} Du gewinnst ${formatMuenzen(netto)}!`, 'gewinn');
  else if (netto === 0) setMessage(`${text} Du bekommst deinen Einsatz zurück.`);
  else setMessage(`${text} Du verlierst ${formatMuenzen(-netto)}.`, 'verlust');
  if (r.outcomes.some((o) => o.outcome === 'blackjack')) el.tisch.classList.add('feiern');
  setTimeout(() => el.tisch.classList.remove('feiern'), 1800);
  if (bet > wallet.get()) {
    bet = Math.max(0, Math.min(bet, wallet.get()));
    localStorage.setItem(BET_KEY, String(bet));
  }
}

document.addEventListener('keydown', (e) => {
  if (e.target !== document.body || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space') {
    e.preventDefault();
    if (game.phase === 'player') el.halten.click();
    else deal();
  } else if (k === 'z') el.ziehen.click();
  else if (k === 'h') el.halten.click();
  else if (k === 'v') el.verdoppeln.click();
  else if (k === 't') el.teilen.click();
});

wallet.subscribe(() => updateButtons());
// Gespeicherten Einsatz an aktuelles Guthaben anpassen
if (bet > wallet.get()) bet = 0;
renderChipSelector();
renderBet();
