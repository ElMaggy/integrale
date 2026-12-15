// Kopfzeile mit Navigation und Guthaben, auf jeder Seite gleich.
import { wallet, formatMuenzen, START_GUTHABEN } from './wallet.js?v=mxol5911';

const LINKS = [
  { href: 'index.html', label: 'Start' },
  { href: 'slots.html', label: 'Slots' },
  { href: 'blackjack.html', label: 'Blackjack' },
  { href: 'roulette.html', label: 'Roulette' },
  { href: 'baccara.html', label: 'Baccara' },
];

export function renderHeader() {
  const header = document.querySelector('header.site');
  if (!header) return;
  const current = location.pathname.split('/').pop() || 'index.html';

  header.innerHTML = `
    <a class="logo" href="index.html">integrale</a>
    <nav>
      ${LINKS.map(
        (l) => `<a href="${l.href}"${l.href === current ? ' aria-current="page"' : ''}>${l.label}</a>`
      ).join('')}
    </nav>
    <div class="guthaben">
      <span class="label">Guthaben</span>
      <span class="coin" aria-hidden="true"></span><span class="wert" id="guthaben-wert"></span>
      <button type="button" class="btn klein gold" id="auffuellen" title="Auf ${formatMuenzen(START_GUTHABEN)} Chips auffüllen">Auffüllen</button>
    </div>
  `;

  const wert = header.querySelector('#guthaben-wert');
  const btn = header.querySelector('#auffuellen');
  const update = () => {
    wert.textContent = formatMuenzen(wallet.get());
    btn.hidden = !wallet.canRefill();
  };
  btn.addEventListener('click', () => wallet.refill());
  wallet.subscribe(update);
  update();
}

renderHeader();
