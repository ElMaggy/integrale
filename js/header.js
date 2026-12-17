// Kopfzeile mit Navigation und Guthaben, auf jeder Seite gleich.
import { wallet, formatMuenzen, START_GUTHABEN } from './wallet.js?v=mxrj1xk0';
import { kontoKnopf, start as kontoStart } from './konto.js?v=mxrj1xk0';

// Konto-Abgleich so früh wie möglich starten (beobachtet ab jetzt alle Spielstand-Änderungen).
kontoStart();

const LINKS = [
  { href: 'index.html', label: 'Start' },
  { href: 'slots.html', label: 'Slots' },
  { href: 'blackjack.html', label: 'Blackjack' },
  { href: 'roulette.html', label: 'Roulette' },
  { href: 'baccara.html', label: 'Baccara' },
  { href: 'poker/', label: 'Poker' },
  { href: 'billard.html', label: 'Billard' },
  { href: 'plinko.html', label: 'Plinko' },
  { href: 'schiffe.html', label: 'Schiffe' },
  { href: 'chipfabrik.html', label: 'Chipfabrik' },
  { href: 'tresor.html', label: 'Tresor' },
  { href: 'sudoku.html', label: 'Sudoku' },
  { href: 'wortschatz.html', label: 'Wortschatz' },
  { href: 'schwung.html', label: 'Schwung' },
  { href: 'ansturm.html', label: 'Ansturm' },
  { href: 'turmuhr.html', label: 'Turmuhr' },
];

// Links relativ zum Wurzelordner der Seite, damit die Kopfzeile auch unter /poker/ stimmt.
const ROOT = new URL('../', import.meta.url);
const norm = (path) => path.replace(/index\.html$/, '');

export function renderHeader() {
  const header = document.querySelector('header.site');
  if (!header) return;
  const here = norm(location.pathname);
  const url = (href) => new URL(href, ROOT);

  header.innerHTML = `
    <a class="logo" href="${url('index.html').href}">integrale</a>
    <nav>
      ${LINKS.map(
        (l) => `<a href="${url(l.href).href}"${norm(url(l.href).pathname) === here ? ' aria-current="page"' : ''}>${l.label}</a>`
      ).join('')}
    </nav>
    <div class="guthaben">
      <span class="label">Guthaben</span>
      <span class="coin" aria-hidden="true"></span><span class="wert" id="guthaben-wert"></span>
      <button type="button" class="auffuellen-knopf" id="auffuellen" title="Auf ${formatMuenzen(START_GUTHABEN)} Chips auffüllen">Auffüllen</button>
    </div>
  `;

  // Aktuelles Spiel in der wischbaren Navigation sichtbar machen.
  const nav = header.querySelector('nav');
  const aktiv = nav.querySelector('[aria-current]');
  if (aktiv && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = aktiv.offsetLeft - nav.offsetLeft - nav.clientWidth / 2 + aktiv.offsetWidth / 2;

  const wert = header.querySelector('#guthaben-wert');
  const btn = header.querySelector('#auffuellen');
  const update = () => {
    wert.textContent = formatMuenzen(wallet.get());
    btn.hidden = !wallet.canRefill();
  };
  btn.addEventListener('click', () => wallet.refill());
  kontoKnopf(header);
  wallet.subscribe(update);
  update();
}

renderHeader();
