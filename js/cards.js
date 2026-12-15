// Gemeinsame Spielkarten-Grafik und Austeil-Animation (Blackjack, Baccara).

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const RED_SUITS = new Set(['♥', '♦']);

export function cardFace(card) {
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

export function cardEl(card, hidden = false) {
  const wrap = document.createElement('div');
  wrap.className = 'karte-bj' + (hidden ? ' verdeckt' : '');
  wrap.innerHTML = `<div class="karte-innen">${cardFace(card)}<div class="karte-ruecken hinten"></div></div>`;
  return wrap;
}

/** Hängt eine Karte an und lässt sie vom Schlitten (fromEl) herüberfliegen. */
export async function dealCard(container, card, fromEl, { hidden = false, animate = true } = {}) {
  const node = cardEl(card, hidden);
  container.appendChild(node);
  if (!animate || reduceMotion || !fromEl) return node;
  const from = fromEl.getBoundingClientRect();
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
  return node;
}
