// SVG-Grafiken der Chipfabrik (eigene Zeichnungen).

const G = '#f5c542';
const GD = '#a8740d';
const R = '#c8102e';

const defs = `
<defs>
  <linearGradient id="cf-gold" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#f5c542"/><stop offset=".55" stop-color="#c48a12"/><stop offset="1" stop-color="#ffe08a"/>
  </linearGradient>
  <radialGradient id="cf-rot" cx=".4" cy=".35" r=".75">
    <stop offset="0" stop-color="#ff4d5e"/><stop offset=".6" stop-color="#c8102e"/><stop offset="1" stop-color="#6a0518"/>
  </radialGradient>
  <radialGradient id="cf-gruen" cx=".4" cy=".35" r=".8">
    <stop offset="0" stop-color="#7dff9e"/><stop offset=".55" stop-color="#1fa64f"/><stop offset="1" stop-color="#0b4d24"/>
  </radialGradient>
  <radialGradient id="cf-portal" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#b46bff"/><stop offset=".75" stop-color="#3a0e6b"/><stop offset="1" stop-color="#12041f"/>
  </radialGradient>
</defs>`;

/** Einmal pro Seite einfügen, damit alle Grafiken die Verläufe nutzen können. */
export function installiereDefs() {
  if (document.getElementById('cf-defs')) return;
  const d = document.createElement('div');
  d.id = 'cf-defs';
  d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML = `<svg width="0" height="0" aria-hidden="true">${defs}</svg>`;
  document.body.prepend(d);
}

const svg = (inhalt, vb = '0 0 48 48') => `<svg viewBox="${vb}" aria-hidden="true">${inhalt}</svg>`;

const chipScheibe = (cx, cy, rx, ry, farbe) => `
  <ellipse cx="${cx}" cy="${cy + 3}" rx="${rx}" ry="${ry}" fill="#000" opacity=".35"/>
  <ellipse cx="${cx}" cy="${cy + 2}" rx="${rx}" ry="${ry}" fill="${GD}"/>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${farbe}" stroke="${G}" stroke-width="1.2"/>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx * 0.6}" ry="${ry * 0.6}" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray="3 2"/>`;

export const ICONS = {
  stapler: svg(`${chipScheibe(24, 36, 15, 6, R)}${chipScheibe(24, 28, 15, 6, '#1d4fd1')}${chipScheibe(24, 20, 15, 6, '#111')}${chipScheibe(24, 12, 15, 6, 'url(#cf-rot)')}`),
  becher: svg(`
    <path d="M10 8h22l-3 30H13z" fill="url(#cf-rot)" stroke="${G}" stroke-width="1.5"/>
    <path d="M10 8h22" stroke="url(#cf-gold)" stroke-width="4" stroke-linecap="round"/>
    <path d="M13 31h16" stroke="${G}" stroke-width="1.5"/>
    <g transform="rotate(14 35 36)"><rect x="27" y="28" width="15" height="15" rx="3" fill="#fbf7ee" stroke="#333"/>
    <circle cx="31" cy="32" r="1.6"/><circle cx="34.5" cy="35.5" r="1.6"/><circle cx="38" cy="39" r="1.6"/></g>`),
  geber: svg(`
    <g transform="rotate(-24 24 40)"><rect x="15" y="8" width="18" height="26" rx="2.5" fill="#fbf7ee" stroke="#333"/><text x="19" y="18" font-size="8" font-weight="700" fill="${R}">♥</text></g>
    <g transform="rotate(0 24 40)"><rect x="15" y="7" width="18" height="26" rx="2.5" fill="#fbf7ee" stroke="#333"/><text x="18.5" y="17" font-size="8" font-weight="700">♠</text></g>
    <g transform="rotate(24 24 40)"><rect x="15" y="8" width="18" height="26" rx="2.5" fill="url(#cf-rot)" stroke="${G}"/><path d="M18 11h12v20H18z" fill="none" stroke="${G}" stroke-width=".8"/></g>
    <path d="M8 40q16-6 32 0v4H8z" fill="url(#cf-gold)"/>`),
  automat: svg(`
    <rect x="7" y="6" width="28" height="36" rx="5" fill="url(#cf-rot)" stroke="${G}" stroke-width="1.5"/>
    <rect x="10" y="10" width="22" height="5" rx="2" fill="url(#cf-gold)"/>
    <rect x="10" y="18" width="22" height="12" rx="2" fill="#fbf7ee" stroke="#333"/>
    <text x="11.5" y="27.5" font-size="8" font-weight="900" fill="${R}">7</text><text x="18.5" y="27.5" font-size="8" font-weight="900" fill="${R}">7</text><text x="25.5" y="27.5" font-size="8" font-weight="900" fill="${R}">7</text>
    <rect x="12" y="34" width="18" height="4" rx="2" fill="#111"/>
    <path d="M35 24h4V12" stroke="#ccc" stroke-width="2.4" fill="none"/><circle cx="39" cy="10" r="3.4" fill="url(#cf-rot)" stroke="${G}"/>`),
  roulette: svg(`
    <circle cx="24" cy="24" r="19" fill="#5c3a08" stroke="${G}" stroke-width="1.5"/>
    <circle cx="24" cy="24" r="15" fill="none" stroke="${R}" stroke-width="6" stroke-dasharray="3.9 3.9"/>
    <circle cx="24" cy="24" r="15" fill="none" stroke="#111" stroke-width="6" stroke-dasharray="3.9 3.9" stroke-dashoffset="3.9"/>
    <circle cx="24" cy="24" r="10" fill="url(#cf-gold)"/>
    <path d="M24 16v16M16 24h16" stroke="#5c3a08" stroke-width="2"/><circle cx="24" cy="24" r="3" fill="#5c3a08"/>
    <circle cx="34" cy="13" r="2.3" fill="#fff"/>`),
  poker: svg(`
    <ellipse cx="24" cy="28" rx="21" ry="13" fill="#5c3a08"/>
    <ellipse cx="24" cy="27" rx="18" ry="10.5" fill="url(#cf-gruen)"/>
    <rect x="15" y="20" width="8" height="11" rx="1.4" fill="#fbf7ee" transform="rotate(-10 19 25)"/>
    <rect x="23" y="20" width="8" height="11" rx="1.4" fill="#fbf7ee" transform="rotate(8 27 25)"/>
    <text x="16.5" y="28" font-size="6" font-weight="700">♠</text><text x="25" y="28.5" font-size="6" font-weight="700" fill="${R}">♦</text>
    <path d="M24 4c5 5 9 7 9 11a4.5 4.5 0 0 1-8 2.5l1.5 3.5h-5l1.5-3.5a4.5 4.5 0 0 1-8-2.5c0-4 4-6 9-11z" fill="url(#cf-gold)" stroke="#3a2200" stroke-width=".6"/>`),
  rennbahn: svg(`
    <path d="M12 8c-4 10-4 22 4 30l6-3c-6-6-6-17-2-25z" fill="url(#cf-gold)" stroke="#3a2200"/>
    <path d="M36 8c4 10 4 22-4 30l-6-3c6-6 6-17 2-25z" fill="url(#cf-gold)" stroke="#3a2200"/>
    <path d="M12 8q12-8 24 0l-8 2q-4-2-8 0z" fill="url(#cf-gold)" stroke="#3a2200"/>
    <g fill="#3a2200"><circle cx="13" cy="16" r="1.3"/><circle cx="12" cy="24" r="1.3"/><circle cx="14" cy="32" r="1.3"/><circle cx="35" cy="16" r="1.3"/><circle cx="36" cy="24" r="1.3"/><circle cx="34" cy="32" r="1.3"/></g>`),
  schiff: svg(`
    <path d="M4 34h40l-6 8H10z" fill="url(#cf-rot)" stroke="${G}" stroke-width="1.2"/>
    <rect x="10" y="24" width="28" height="10" fill="#fbf7ee" stroke="#555"/>
    <rect x="14" y="16" width="20" height="8" fill="#fbf7ee" stroke="#555"/>
    <g fill="${G}"><circle cx="14" cy="29" r="1.6"/><circle cx="19" cy="29" r="1.6"/><circle cx="24" cy="29" r="1.6"/><circle cx="29" cy="29" r="1.6"/><circle cx="34" cy="29" r="1.6"/><rect x="17" y="19" width="3" height="3"/><rect x="22.5" y="19" width="3" height="3"/><rect x="28" y="19" width="3" height="3"/></g>
    <rect x="25" y="7" width="6" height="9" fill="url(#cf-rot)" stroke="${G}"/><rect x="25" y="9" width="6" height="2" fill="#111"/>
    <path d="M2 44q4-3 8 0t8 0 8 0 8 0 8 0 8 0" stroke="#4aa3ff" stroke-width="2" fill="none"/>`),
  palast: svg(`
    <rect x="6" y="24" width="36" height="18" fill="url(#cf-rot)" stroke="${G}" stroke-width="1.2"/>
    <path d="M14 24a10 10 0 0 1 20 0z" fill="url(#cf-gold)"/>
    <path d="M24 9v5" stroke="${G}" stroke-width="1.5"/><circle cx="24" cy="8" r="1.6" fill="${G}"/>
    <path d="M6 24a5 5 0 0 1 9 0zM33 24a5 5 0 0 1 9 0z" fill="url(#cf-gold)"/>
    <path d="M20 42v-9a4 4 0 0 1 8 0v9z" fill="#111" stroke="${G}"/>
    <g fill="#ffe9a3"><rect x="10" y="30" width="4" height="5" rx="2"/><rect x="34" y="30" width="4" height="5" rx="2"/></g>
    <path d="M2 44h44" stroke="#d9a75a" stroke-width="3"/>`),
  mond: svg(`
    <path d="M30 4a18 18 0 1 0 14 28A15 15 0 0 1 30 4z" fill="#e9e3d0" stroke="#bcb39b"/>
    <circle cx="16" cy="18" r="2.5" fill="#cfc6ad"/><circle cx="12" cy="30" r="3.5" fill="#cfc6ad"/><circle cx="24" cy="38" r="2" fill="#cfc6ad"/>
    <path d="M30 28h10v8H30z" fill="url(#cf-rot)" stroke="${G}"/><path d="M29 28l6-5 6 5z" fill="url(#cf-gold)"/>
    <rect x="34" y="31" width="2.5" height="5" fill="#111"/>
    <circle cx="40" cy="9" r="1" fill="${G}"/><circle cx="44" cy="17" r=".8" fill="${G}"/>`),
  dimension: svg(`
    <circle cx="24" cy="24" r="20" fill="url(#cf-portal)"/>
    <path d="M24 6a18 18 0 0 1 0 36M24 12a12 12 0 0 0 0 24M24 18a6 6 0 0 1 0 12" stroke="#fff3c4" stroke-width="1.2" fill="none" opacity=".7"/>
    <text x="24" y="30" font-size="16" font-weight="900" text-anchor="middle" fill="url(#cf-gold)" stroke="#3a2200" stroke-width=".7">7</text>`),
};

/** Kleines Symbol für nicht gebäudebezogene Upgrades. */
export const UPGRADE_ICONS = {
  klick: svg(`<path d="M18 40V20a3 3 0 0 1 6 0v8-12a3 3 0 0 1 6 0v12-9a3 3 0 0 1 6 0v12c0 7-3 11-10 11h-2c-5 0-7-3-10-8l-4-7a3 3 0 0 1 5-3l3 4z" fill="url(#cf-gold)" stroke="#3a2200" stroke-width="1.2"/>`),
  klickCps: svg(`<circle cx="24" cy="24" r="18" fill="url(#cf-rot)" stroke="${G}" stroke-width="2"/><path d="M26 8l-10 18h8l-2 14 10-18h-8z" fill="url(#cf-gold)" stroke="#3a2200"/>`),
  global: svg(`<path d="M24 4l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z" fill="url(#cf-gold)" stroke="#3a2200" stroke-width="1.2"/>`),
  ruhm: svg(`<path d="M14 6h20v8a10 10 0 0 1-20 0z" fill="url(#cf-gold)" stroke="#3a2200"/><path d="M14 9H8a6 6 0 0 0 7 8M34 9h6a6 6 0 0 1-7 8" stroke="${G}" stroke-width="2" fill="none"/><path d="M22 24h4v8h-4zM15 34h18v6H15z" fill="url(#cf-gold)" stroke="#3a2200"/>`),
  klee: '',
  diamant: svg(`<path d="M12 8h24l8 10-20 24L4 18z" fill="#bfe9ff" stroke="#fff" stroke-width="1.2"/><path d="M4 18h40M12 8l6 10 6-10 6 10 6-10M18 18l6 24 6-24" stroke="#5fb4e6" fill="none"/>`),
};

export const KLEE = svg(
  `<g transform="translate(32 30)">
    ${[0, 90, 180, 270]
      .map(
        (w) => `<path transform="rotate(${w})" d="M0 0C-4-6-14-8-15-16c-1-6 5-10 9-7 3 2 4 4 6 6 2-2 3-4 6-6 4-3 10 1 9 7C14-8 4-6 0 0z" fill="url(#cf-gruen)" stroke="#f5c542" stroke-width="1.6"/>`
      )
      .join('')}
    <circle r="3" fill="#f5c542"/>
  </g>
  <path d="M33 31q6 14 2 26" stroke="#1fa64f" stroke-width="3.4" fill="none" stroke-linecap="round"/>`,
  '0 0 64 64'
);
UPGRADE_ICONS.klee = KLEE;

/** Der große Jeton zum Klicken. */
export const JETON = (() => {
  const einsatz = Array.from({ length: 8 }, (_, i) => `<rect x="94" y="2" width="12" height="26" rx="2" fill="#fbf7ee" transform="rotate(${i * 45} 100 100)"/>`).join('');
  const punkte = Array.from({ length: 24 }, (_, i) => `<circle cx="100" cy="36" r="2.4" fill="#f5c542" transform="rotate(${i * 15} 100 100)"/>`).join('');
  return `<svg viewBox="0 0 200 200" aria-hidden="true">
    <circle cx="100" cy="100" r="97" fill="url(#cf-rot)" stroke="#5c0010" stroke-width="3"/>
    ${einsatz}
    <circle cx="100" cy="100" r="72" fill="#7a0a1e" stroke="url(#cf-gold)" stroke-width="6"/>
    ${punkte}
    <circle cx="100" cy="100" r="54" fill="url(#cf-gold)" stroke="#3a2200" stroke-width="2"/>
    <circle cx="100" cy="100" r="46" fill="none" stroke="#3a2200" stroke-width="1.5" stroke-dasharray="4 3"/>
    <path d="M100 66l25 34-25 34-25-34z" fill="url(#cf-rot)" stroke="#3a2200" stroke-width="2.5"/>
    <path d="M100 66l-25 34h50z" fill="#ffffff22"/>
    <ellipse cx="72" cy="54" rx="30" ry="14" fill="#fff" opacity=".12" transform="rotate(-35 72 54)"/>
  </svg>`;
})();
