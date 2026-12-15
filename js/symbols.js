// Klassische Slot-Symbole als SVG-Grafiken (selbst gezeichnet, keine fremden Assets).

// Farbverläufe liegen einmal zentral im Dokument, damit IDs nicht doppelt vorkommen.
const ALL_DEFS = [];
const defs = (gradients, body) => {
  ALL_DEFS.push(gradients);
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
};

export const SYMBOL_SVG = {
  cherry: defs(
    `<radialGradient id="gc" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#ff8a8a"/><stop offset=".45" stop-color="#e3172b"/><stop offset="1" stop-color="#7a0610"/></radialGradient>`,
    `<path d="M50 14 C46 30 34 44 30 58" stroke="#2f7d1f" stroke-width="5" fill="none" stroke-linecap="round"/>
     <path d="M50 14 C56 32 64 44 70 60" stroke="#2f7d1f" stroke-width="5" fill="none" stroke-linecap="round"/>
     <path d="M50 14 C62 6 80 10 84 20 C72 24 60 22 50 14Z" fill="#46a62c" stroke="#245c16" stroke-width="2"/>
     <circle cx="30" cy="68" r="18" fill="url(#gc)" stroke="#5a0309" stroke-width="2"/>
     <circle cx="70" cy="70" r="18" fill="url(#gc)" stroke="#5a0309" stroke-width="2"/>
     <ellipse cx="24" cy="61" rx="5" ry="3.5" fill="#fff" opacity=".75"/>
     <ellipse cx="64" cy="63" rx="5" ry="3.5" fill="#fff" opacity=".75"/>`
  ),
  lemon: defs(
    `<radialGradient id="gl" cx="38%" cy="35%" r="70%"><stop offset="0" stop-color="#fff7b0"/><stop offset=".5" stop-color="#ffd81a"/><stop offset="1" stop-color="#c08f00"/></radialGradient>`,
    `<path d="M10 52 C14 26 42 16 62 20 C76 22 88 34 92 48 C88 72 64 86 40 82 C24 80 12 68 10 52Z" fill="url(#gl)" stroke="#8a6400" stroke-width="2.5" transform="rotate(-18 50 50)"/>
     <path d="M86 30 l8 -6" stroke="#8a6400" stroke-width="4" stroke-linecap="round"/>
     <ellipse cx="36" cy="38" rx="11" ry="5" fill="#fff" opacity=".6" transform="rotate(-25 36 38)"/>`
  ),
  grape: defs(
    `<radialGradient id="gg" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#d9a4ff"/><stop offset=".5" stop-color="#8a2be2"/><stop offset="1" stop-color="#3d0a6b"/></radialGradient>`,
    `<path d="M50 8 L52 24" stroke="#6b4a1f" stroke-width="5" stroke-linecap="round"/>
     <path d="M52 18 C64 6 82 10 86 18 C74 26 62 24 52 18Z" fill="#46a62c" stroke="#245c16" stroke-width="2"/>
     ${[[34,34],[52,32],[70,36],[26,52],[44,50],[62,50],[78,54],[36,68],[54,68],[70,70],[46,84],[60,86]]
       .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="url(#gg)" stroke="#2c0750" stroke-width="1.5"/>`).join('')}`
  ),
  bell: defs(
    `<linearGradient id="gb" x1="0" x2="1"><stop offset="0" stop-color="#a86b00"/><stop offset=".35" stop-color="#ffe27a"/><stop offset=".6" stop-color="#f5b400"/><stop offset="1" stop-color="#8a5200"/></linearGradient>`,
    `<circle cx="50" cy="14" r="6" fill="url(#gb)" stroke="#5c3700" stroke-width="2"/>
     <path d="M50 18 C30 18 26 38 25 54 C24 66 16 72 12 76 L88 76 C84 72 76 66 75 54 C74 38 70 18 50 18Z" fill="url(#gb)" stroke="#5c3700" stroke-width="2.5"/>
     <rect x="10" y="74" width="80" height="8" rx="4" fill="url(#gb)" stroke="#5c3700" stroke-width="2"/>
     <circle cx="50" cy="88" r="7" fill="url(#gb)" stroke="#5c3700" stroke-width="2"/>
     <path d="M36 30 C32 40 31 52 31 62" stroke="#fff6c8" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>`
  ),
  bar: defs(
    `<linearGradient id="gbar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a3a"/><stop offset="1" stop-color="#050505"/></linearGradient>
     <linearGradient id="gbt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#f5c542"/><stop offset="1" stop-color="#b37a00"/></linearGradient>`,
    `<rect x="6" y="30" width="88" height="40" rx="8" fill="url(#gbar)" stroke="#f5c542" stroke-width="3"/>
     <text x="50" y="62" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="32" font-weight="900" fill="url(#gbt)" stroke="#5c3700" stroke-width="1" letter-spacing="2">BAR</text>`
  ),
  seven: defs(
    `<linearGradient id="g7" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6b6b"/><stop offset=".5" stop-color="#e00016"/><stop offset="1" stop-color="#7a0010"/></linearGradient>`,
    `<text x="50" y="86" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="96" font-weight="900" fill="url(#g7)" stroke="#ffd34d" stroke-width="4" paint-order="stroke">7</text>`
  ),
  wild: defs(
    `<radialGradient id="gw" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="#fff6c0"/><stop offset=".55" stop-color="#ffc21a"/><stop offset="1" stop-color="#b56b00"/></radialGradient>`,
    `<path d="M50 4 L61 36 L95 36 L67 56 L78 90 L50 70 L22 90 L33 56 L5 36 L39 36Z" fill="url(#gw)" stroke="#8a4a00" stroke-width="2.5" stroke-linejoin="round"/>
     <rect x="14" y="44" width="72" height="22" rx="5" fill="#b0001c" stroke="#ffe27a" stroke-width="2"/>
     <text x="50" y="61" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="18" font-weight="900" fill="#fff" letter-spacing="1.5">WILD</text>`
  ),
};

/** Fügt die gemeinsamen Farbverläufe einmal in die Seite ein. */
export function installSymbolDefs() {
  if (document.getElementById('symbol-defs')) return;
  const holder = document.createElement('div');
  holder.innerHTML = `<svg id="symbol-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${ALL_DEFS.join('')}</defs></svg>`;
  document.body.prepend(holder.firstChild);
}
