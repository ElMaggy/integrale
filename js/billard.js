// Billard (8-Ball): Spielablauf, Eingabe, Bot, zu zweit an einem Gerät und online.
import { wallet, formatMuenzen } from './wallet.js?v=mxrg5o19';
import { randomInt } from './rng.js?v=mxrg5o19';
import { Simulation, R, W, H, kopie, platzFrei, zielLinie, gruppeVon } from './billard-physik.js?v=mxrg5o19';
import { neuesSpiel, auswerten, erlaubteZiele, restKugeln, GRUPPEN_NAME } from './billard-regeln.js?v=mxrg5o19';
import { botZug } from './billard-bot.js?v=mxrg5o19';
import { Zeichner, miniKugel } from './billard-zeichnen.js?v=mxrg5o19';
import { OnlineRaum, neuerCode, codeGueltig, onlineVerfuegbar } from './billard-online.js?v=mxrg5o19';
import { Chat } from './chat.js?v=mxrg5o19';
import { nameFeldMitKonto, NAME_MAX } from './kontoname.js?v=mxrg5o19';

const $ = (id) => document.getElementById(id);
const el = {
  lobby: $('bil-lobby'),
  spiel: $('bil-spiel'),
  canvas: $('bil-canvas'),
  box: $('bil-tisch-box'),
  overlay: $('bil-overlay'),
  meldung: $('bil-meldung'),
  sp: [$('bil-sp0'), $('bil-sp1')],
  kraft: $('bil-kraft'),
  kraftWert: $('bil-kraft-wert'),
  effet: $('bil-effet'),
  stoss: $('bil-stoss'),
  links: $('bil-links'),
  rechts: $('bil-rechts'),
  aufgeben: $('bil-aufgeben'),
  zurueck: $('bil-zurueck'),
  ton: $('bil-ton'),
  codeAnzeige: $('bil-code-anzeige'),
  onlinePanel: $('bil-online-panel'),
  onlineInfo: $('bil-online-info'),
  nameOnline: $('bil-name-online'),
  code: $('bil-code'),
};

const zufall = () => randomInt(0x40000000) / 0x40000000;
const zeichner = new Zeichner(el.canvas);

// ---------- Zustand ----------
let modus = null; // 'bot' | 'lokal' | 'online'
let stand = null;
let staerke = 'mittel';
let einsatz = 0;
let gesetzt = 0; // tatsächlich gezahlter Einsatz der laufenden Partie
let ausgezahlt = false;
let letzterAnstoss = randomInt(2);

let winkel = 0;
let kraft = 0.4;
let effet = 0;

let sim = null; // laufende Simulation
let nachSim = null; // Spielstand nach dem laufenden Stoß
let stossAnim = null; // { start, stoss } kurzer Queue-Vorstoß
let botAnim = null; // Bot zielt sichtbar
let botTimer = null;

let ziehtWeisse = false;
let letzteGueltige = null;
let weisseUngueltig = false;
let zielt = false;

// online
let raum = null;
let meinSitz = 0;
let meinName = '';
let gegnerName = '';
let gegnerOnline = false;
let gegnerZiel = null;
let zielGesendet = 0;
let erstellVersuche = 0;

// ---------- Hilfen ----------
const istMensch = (sitz) => modus !== 'bot' || sitz === 0;
const laeuft = () => !!(sim || stossAnim || botAnim);

function binDran() {
  if (!stand || stand.sieger !== null || laeuft()) return false;
  if (modus === 'online') return stand.amZug === meinSitz && gegnerOnline;
  return istMensch(stand.amZug);
}

function weisse() {
  return stand.kugeln.find((k) => k.n === 0);
}

// ---------- Ton ----------
let audio = null;
let tonAn = localStorage.getItem('integrale.billard.ton') !== 'aus';
function tonKnopf() {
  el.ton.textContent = tonAn ? '🔊' : '🔇';
}
function ton(art, staerkeWert) {
  if (!tonAn) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime;
    const o = audio.createOscillator();
    const g = audio.createGain();
    const laut = Math.min(0.35, staerkeWert / (art === 'kugel' ? 900 : 1600));
    if (art === 'kugel') {
      o.type = 'triangle';
      o.frequency.setValueAtTime(2300, t);
      g.gain.setValueAtTime(Math.max(0.03, laut), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    } else if (art === 'bande') {
      o.type = 'sine';
      o.frequency.setValueAtTime(190, t);
      g.gain.setValueAtTime(Math.max(0.03, laut), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    } else {
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.18);
      g.gain.setValueAtTime(0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    }
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.22);
  } catch {
    // ohne Ton weiter
  }
}

// ---------- Layout ----------
function layout() {
  if (el.spiel.hidden) return;
  const breite = el.box.clientWidth;
  const gedreht = window.innerWidth < 640 && window.innerHeight > window.innerWidth * 1.15;
  // Platz zwischen Anzeige oben und Steuerung unten, damit alles ohne Scrollen sichtbar ist
  const kopf = document.querySelector('header.site')?.offsetHeight ?? 0;
  const oben = el.box.getBoundingClientRect().top - el.spiel.getBoundingClientRect().top;
  const unten = document.getElementById('bil-steuerung').offsetHeight;
  const frei = window.innerHeight - kopf - oben - unten - 40;
  const maxHoehe = Math.max(gedreht ? 300 : 220, frei);
  zeichner.anpassen(breite, maxHoehe, gedreht);
}
window.addEventListener('resize', layout);

// ---------- Anzeige ----------
function anzeigen() {
  if (!stand) return;
  for (const sitz of [0, 1]) {
    const box = el.sp[sitz];
    const g = stand.gruppen[sitz];
    let name = stand.namen[sitz];
    if (modus === 'online' && sitz === meinSitz) name += ' (du)';
    box.querySelector('.bil-name').textContent = name;
    box.querySelector('.bil-gruppe').textContent = g ? GRUPPEN_NAME[g] : stand.anstoss ? '' : 'Tisch offen';
    let kugeln = '';
    if (g) {
      const nummern = g === 'voll' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
      const rest = restKugeln(stand, g);
      kugeln = nummern.map((n) => miniKugel(n, !rest.includes(n))).join('');
      if (!rest.length) kugeln += miniKugel(8);
    }
    box.querySelector('.bil-kugeln').innerHTML = kugeln;
    box.classList.toggle('aktiv', stand.sieger === null && stand.amZug === sitz);
    box.classList.toggle('sieger', stand.sieger === sitz);
  }

  let text = stand.meldung;
  if (stand.sieger === null && !laeuft()) {
    if (modus === 'online' && !gegnerOnline) text = `${gegnerName || 'Dein Gegner'} ist nicht verbunden. Warte …`;
    else if (binDran() && stand.inDerHand) text += ' Zum Verschieben die Weiße ziehen.';
    else if (modus === 'online' && stand.amZug !== meinSitz) text = `${stand.namen[stand.amZug]} ist am Zug.`;
  }
  el.meldung.textContent = text;
  el.meldung.className = 'bj-meldung bil-meldung' + (stand.foul && stand.sieger === null ? ' fehler' : '');

  const dran = binDran();
  el.stoss.disabled = !dran;
  el.links.disabled = !dran;
  el.rechts.disabled = !dran;
  el.aufgeben.disabled = stand.sieger !== null || (modus === 'online' && !gegnerOnline);
}

function zeichnen() {
  if (!stand || el.spiel.hidden) return;
  let ansicht;
  if (sim) {
    ansicht = { kugeln: sim.k, zielen: null };
  } else {
    let z = null;
    const w = weisse();
    if (stossAnim) {
      const t = Math.min(1, (performance.now() - stossAnim.start) / 110);
      z = { winkel: stossAnim.stoss.winkel, kraft: stossAnim.stoss.kraft, zurueck: stossAnim.stoss.kraft * 18 * (1 - t) };
    } else if (botAnim) {
      z = { winkel: botAnim.jetzt, kraft: botAnim.kraft, hilfe: false };
    } else if (stand.sieger === null) {
      if (binDran()) z = { winkel, kraft, hilfe: !ziehtWeisse };
      else if (modus === 'online' && gegnerZiel) z = { ...gegnerZiel, hilfe: true };
      else if (modus === 'lokal' || modus === 'online') z = null;
    }
    if (z && z.hilfe && w?.drin) {
      z.treffer = zielLinie(stand.kugeln, z.winkel);
      z.falsch = z.treffer.art === 'kugel' && !erlaubteZiele(stand).includes(z.treffer.kugel.n);
    }
    ansicht = {
      kugeln: stand.kugeln,
      zielen: z,
      inDerHand: stand.inDerHand && stand.sieger === null && (binDran() || (modus === 'online' && !laeuft())),
      weisseUngueltig,
      markiert: binDran() && !stand.anstoss ? new Set(erlaubteZiele(stand)) : null,
    };
  }
  zeichner.zeichnen(ansicht);
}

// ---------- Hauptschleife ----------
let letzteZeit = performance.now();
function schleife(jetzt) {
  const dt = Math.min(60, jetzt - letzteZeit);
  letzteZeit = jetzt;

  if (botAnim) {
    const t = Math.min(1, (jetzt - botAnim.start) / botAnim.dauer);
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    botAnim.jetzt = botAnim.von + botAnim.diff * e;
    if (t >= 1) {
      const zug = botAnim.zug;
      botAnim = null;
      winkel = zug.stoss.winkel;
      stossen(zug.stoss, true);
    }
  }
  if (stossAnim && jetzt - stossAnim.start >= 110) {
    const { kugeln, stoss } = stossAnim;
    stossAnim = null;
    sim = new Simulation(kugeln, stoss);
    ton('kugel', 200 + stoss.kraft * 500);
  }
  if (sim) {
    sim.schritt(Math.max(1, Math.round(dt)));
    const g = sim.geraeusche.splice(0);
    for (const x of g.slice(0, 3)) ton(x.art, x.staerke);
    if (sim.fertig) {
      sim = null;
      stand = nachSim;
      nachSim = null;
      nachZug();
    }
  }
  zeichnen();
  requestAnimationFrame(schleife);
}
requestAnimationFrame(schleife);

// ---------- Stoßen ----------
function stossen(stoss, vomBot = false) {
  if (!vomBot && !binDran()) return;
  if (stand.inDerHand && !platzFrei(stand.kugeln, weisse().x, weisse().y, 0)) {
    el.meldung.textContent = 'Die Weiße liegt nicht frei. Leg sie woanders hin.';
    return;
  }
  const kugeln = kopie(stand.kugeln);
  const vorher = { ...stand, kugeln };
  const ergebnis = new Simulation(kugeln, stoss).bisZumEnde();
  const neu = auswerten(vorher, ergebnis.kugeln(), ergebnis.ergebnis);
  if (modus === 'online') raum.senden({ t: 'stoss', kugeln, stoss, stand: neu });
  abspielen(kugeln, stoss, neu);
}

function abspielen(kugeln, stoss, neu) {
  stand = { ...stand, kugeln: kopie(kugeln) };
  gegnerZiel = null;
  nachSim = neu;
  stossAnim = { start: performance.now(), kugeln, stoss };
  anzeigen();
}

function nachZug() {
  weisseUngueltig = false;
  anzeigen();
  if (stand.sieger !== null) {
    ende();
    return;
  }
  if (modus === 'bot' && stand.amZug === 1) botPlanen();
}

function botPlanen() {
  clearTimeout(botTimer);
  botTimer = setTimeout(() => {
    if (modus !== 'bot' || !stand || stand.sieger !== null || stand.amZug !== 1) return;
    const zug = botZug(stand, staerke, zufall);
    if (zug.weisse) Object.assign(weisse(), { x: zug.weisse.x, y: zug.weisse.y, drin: true });
    let diff = zug.stoss.winkel - winkel;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    botAnim = { start: performance.now(), dauer: 500 + Math.abs(diff) * 300, von: winkel, diff, jetzt: winkel, kraft: zug.stoss.kraft, zug };
    anzeigen();
  }, 650);
}

// ---------- Spielende ----------
function ende() {
  let titel = `${stand.namen[stand.sieger]} gewinnt!`;
  let zusatz = '';
  let klasse = '';
  if (modus === 'bot') {
    if (stand.sieger === 0) {
      titel = 'Du gewinnst!';
      klasse = 'gewinn';
      if (gesetzt && !ausgezahlt) {
        wallet.add(gesetzt * 2);
        zusatz = `+${formatMuenzen(gesetzt * 2)} Chips`;
      }
    } else {
      titel = 'Der Bot gewinnt.';
      klasse = 'verlust';
      if (gesetzt) zusatz = `Einsatz von ${formatMuenzen(gesetzt)} Chips verloren`;
    }
    ausgezahlt = true;
  } else if (modus === 'online') {
    titel = stand.sieger === meinSitz ? 'Du gewinnst!' : `${stand.namen[stand.sieger]} gewinnt.`;
    klasse = stand.sieger === meinSitz ? 'gewinn' : 'verlust';
  } else {
    klasse = 'gewinn';
  }
  const knopf = modus === 'online' ? 'Revanche' : 'Nochmal';
  zeigeOverlay(`
    <div class="bil-ende ${klasse}">
      <div class="titel">${esc(titel)}</div>
      <div class="text">${esc(stand.meldung)}</div>
      ${zusatz ? `<div class="zusatz">${esc(zusatz)}</div>` : ''}
      <div class="knoepfe">
        <button type="button" class="btn gold" data-aktion="nochmal">${knopf}</button>
        <button type="button" class="btn" data-aktion="menue">Menü</button>
      </div>
    </div>`);
}

function zeigeOverlay(html) {
  el.overlay.innerHTML = html;
  el.overlay.hidden = false;
}
function overlayWeg() {
  el.overlay.hidden = true;
  el.overlay.innerHTML = '';
}

el.overlay.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-aktion]');
  if (!b) return;
  const a = b.dataset.aktion;
  if (a === 'menue') zurLobby();
  if (a === 'nochmal') {
    if (modus === 'bot') starteBot();
    if (modus === 'lokal') starteLokal();
    if (modus === 'online') {
      if (meinSitz === 0) onlineNeuePartie();
      else {
        raum.senden({ t: 'revanche' });
        zeigeOverlay(`<div class="bil-ende"><div class="text">Revanche angefragt. Warte auf ${esc(gegnerName)} …</div></div>`);
      }
    }
  }
  if (a === 'kopieren') {
    const link = b.dataset.link;
    try {
      await navigator.clipboard.writeText(link);
      b.textContent = 'Kopiert!';
    } catch {
      b.textContent = 'Bitte von Hand kopieren';
    }
  }
});

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// ---------- Start der Modi ----------
function zeigeSpiel() {
  el.lobby.hidden = true;
  el.spiel.hidden = false;
  overlayWeg();
  layout();
  window.scrollTo(0, 0);
}

function zurLobby() {
  if (raum) {
    raum.schliessen();
    raum = null;
  }
  chatWeg();
  clearTimeout(botTimer);
  sim = null;
  stossAnim = null;
  botAnim = null;
  stand = null;
  modus = null;
  el.codeAnzeige.hidden = true;
  overlayWeg();
  el.spiel.hidden = true;
  el.lobby.hidden = false;
  history.replaceState(null, '', location.pathname);
  sessionStorage.removeItem('integrale.billard.raum');
}

function grundstellung() {
  clearTimeout(botTimer);
  sim = null;
  stossAnim = null;
  botAnim = null;
  nachSim = null;
  gegnerZiel = null;
  winkel = 0;
  weisseUngueltig = false;
}

function starteBot() {
  grundstellung();
  if (einsatz > 0 && !wallet.take(einsatz)) {
    zeigeSpiel();
    zeigeOverlay(`<div class="bil-ende verlust"><div class="titel">Zu wenig Guthaben</div><div class="text">Für ${formatMuenzen(einsatz)} Chips reicht dein Guthaben nicht. Wähle einen kleineren Einsatz oder fülle oben auf.</div><div class="knoepfe"><button type="button" class="btn" data-aktion="menue">Menü</button></div></div>`);
    return;
  }
  modus = 'bot';
  gesetzt = einsatz;
  ausgezahlt = false;
  letzterAnstoss = 1 - letzterAnstoss;
  const name = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' }[staerke];
  stand = neuesSpiel(['Du', `Bot (${name})`], letzterAnstoss, randomInt, 0);
  zeigeSpiel();
  nachZug();
}

function starteLokal() {
  grundstellung();
  modus = 'lokal';
  gesetzt = 0;
  const n1 = $('bil-name1').value.trim() || 'Spieler 1';
  const n2 = $('bil-name2').value.trim() || 'Spieler 2';
  letzterAnstoss = 1 - letzterAnstoss;
  stand = neuesSpiel([n1, n2], letzterAnstoss, randomInt);
  zeigeSpiel();
  nachZug();
}

// ---------- Online ----------
function starteOnline(code, neu) {
  meinName = el.nameOnline.value.trim().slice(0, NAME_MAX);
  if (!meinName) {
    el.onlineInfo.textContent = 'Bitte gib zuerst deinen Namen ein.';
    el.nameOnline.focus();
    return;
  }
  if (!el.nameOnline.readOnly) localStorage.setItem('integrale.billard.name', meinName); // Kontoname nicht als eigenen Namen merken
  grundstellung();
  modus = 'online';
  stand = null;
  gegnerName = '';
  gegnerOnline = false;
  if (raum) raum.schliessen();
  raum = new OnlineRaum(code, meinName, neu, { nachricht: onlineNachricht, status: onlineStatus });
  chatWeg();
  chat = new Chat({
    senden: (text) => raum?.senden({ t: 'chat', text }),
    loeschen: (id) => raum?.senden({ t: 'chatLoeschen', id }),
  }).einhaengen();
  history.replaceState(null, '', `${location.pathname}?raum=${code}`);
  sessionStorage.setItem('integrale.billard.raum', JSON.stringify({ code, neu }));
  el.codeAnzeige.textContent = `Raum ${code}`;
  el.codeAnzeige.hidden = false;
  zeigeSpiel();
  warteAnzeige();
}

function warteAnzeige() {
  const link = `${location.origin}${location.pathname}?raum=${raum.code}`;
  zeigeOverlay(`
    <div class="bil-ende">
      <div class="text">Raumcode</div>
      <div class="bil-grosscode">${raum.code}</div>
      <div class="text">Schick deinem Mitspieler den Code oder diesen Link:</div>
      <div class="bil-link">${esc(link)}</div>
      <div class="knoepfe">
        <button type="button" class="btn gold" data-aktion="kopieren" data-link="${esc(link)}">Link kopieren</button>
        <button type="button" class="btn" data-aktion="menue">Abbrechen</button>
      </div>
      <div class="text klein">Warte auf Mitspieler …</div>
    </div>`);
  el.meldung.textContent = 'Warte auf Mitspieler …';
  el.meldung.className = 'bj-meldung bil-meldung';
  for (const b of [el.stoss, el.links, el.rechts, el.aufgeben]) b.disabled = true;
}

function onlineStatus(text, verbunden) {
  if (!verbunden) {
    el.meldung.textContent = text;
    el.meldung.className = 'bj-meldung bil-meldung fehler';
  } else if (stand) anzeigen();
}

function onlineNeuePartie() {
  grundstellung();
  letzterAnstoss = 1 - letzterAnstoss;
  stand = neuesSpiel([meinName, gegnerName], letzterAnstoss, randomInt);
  raum.senden({ t: 'start', stand });
  overlayWeg();
  nachZug();
}

// ---------- Chat (nur online) ----------
let chat = null;

function chatWeg() {
  chat?.entfernen();
  chat = null;
}

function chatNachricht(n) {
  return { id: n.id, von: n.name, text: n.text, zeit: n.zeit, eigen: n.sitz === meinSitz };
}

function onlineNachricht(msg) {
  switch (msg.t) {
    case 'chat':
      chat?.hinzufuegen(chatNachricht(msg.nachricht));
      return;
    case 'chatWeg':
      chat?.weg(msg.id);
      return;
    case 'chatFehler':
      chat?.hinweis(msg.text);
      return;
    case 'platz': {
      meinSitz = msg.sitz;
      chat?.setzen((msg.chat ?? []).map(chatNachricht));
      const andere = msg.namen?.[1 - meinSitz];
      if (andere) gegnerName = andere;
      gegnerOnline = !!msg.gegnerOnline;
      if (msg.stand) {
        stand = msg.stand;
        overlayWeg();
        nachZug();
      } else if (meinSitz === 0 && gegnerOnline) {
        onlineNeuePartie();
      }
      break;
    }
    case 'gegner':
      gegnerName = msg.name || gegnerName;
      gegnerOnline = msg.online;
      if (msg.online && meinSitz === 0 && !stand) onlineNeuePartie();
      else if (stand) anzeigen();
      if (!msg.online && stand) {
        el.meldung.textContent = `${gegnerName} hat die Verbindung verloren. Warte …`;
        el.meldung.className = 'bj-meldung bil-meldung fehler';
      }
      break;
    case 'start':
      grundstellung();
      stand = msg.stand;
      overlayWeg();
      nachZug();
      break;
    case 'ziel':
      if (stand && !laeuft()) {
        gegnerZiel = { winkel: msg.winkel, kraft: msg.kraft };
        if (msg.weisse && stand.inDerHand) Object.assign(weisse(), msg.weisse);
      }
      break;
    case 'stoss':
      abspielen(msg.kugeln, msg.stoss, msg.stand);
      break;
    case 'stand':
      if (laeuft()) nachSim = msg.stand;
      else {
        stand = msg.stand;
        nachZug();
      }
      break;
    case 'revanche':
      if (meinSitz === 0 && stand && stand.sieger !== null) onlineNeuePartie();
      break;
    case 'fehler':
      if (msg.code === 'besetzt' && erstellVersuche < 5) {
        erstellVersuche++;
        starteOnline(neuerCode(), true);
        return;
      }
      zurLobby();
      el.onlineInfo.textContent = msg.text || 'Das hat nicht geklappt.';
      break;
  }
}

function zielSenden() {
  if (modus !== 'online' || !binDran()) return;
  const jetzt = performance.now();
  if (jetzt - zielGesendet < 90) return;
  zielGesendet = jetzt;
  const w = weisse();
  raum.senden({ t: 'ziel', winkel, kraft, weisse: stand.inDerHand ? { x: w.x, y: w.y } : null });
}

// ---------- Eingabe am Tisch ----------
function weltPunkt(e) {
  const r = el.canvas.getBoundingClientRect();
  return zeichner.inWelt(e.clientX - r.left, e.clientY - r.top);
}

function zielenAuf(p) {
  const w = weisse();
  if (Math.hypot(p.x - w.x, p.y - w.y) < 0.5) return;
  winkel = Math.atan2(p.y - w.y, p.x - w.x);
  zielSenden();
}

el.canvas.addEventListener('pointerdown', (e) => {
  if (!binDran()) return;
  const p = weltPunkt(e);
  const w = weisse();
  el.canvas.setPointerCapture(e.pointerId);
  if (stand.inDerHand && Math.hypot(p.x - w.x, p.y - w.y) < R * 3) {
    ziehtWeisse = true;
    letzteGueltige = { x: w.x, y: w.y };
  } else {
    zielt = true;
    zielenAuf(p);
  }
  e.preventDefault();
});

el.canvas.addEventListener('pointermove', (e) => {
  if (!binDran()) return;
  const p = weltPunkt(e);
  if (ziehtWeisse) {
    const w = weisse();
    w.x = Math.max(R, Math.min(W - R, p.x));
    w.y = Math.max(R, Math.min(H - R, p.y));
    weisseUngueltig = !platzFrei(stand.kugeln, w.x, w.y, 0);
    if (!weisseUngueltig) letzteGueltige = { x: w.x, y: w.y };
    zielSenden();
  } else if (zielt) {
    zielenAuf(p);
  }
});

function loslassen() {
  if (ziehtWeisse && weisseUngueltig && letzteGueltige) {
    Object.assign(weisse(), letzteGueltige);
    weisseUngueltig = false;
  }
  ziehtWeisse = false;
  zielt = false;
}
el.canvas.addEventListener('pointerup', loslassen);
el.canvas.addEventListener('pointercancel', loslassen);

// Kraft
function kraftSetzen(v) {
  kraft = Math.max(0.03, Math.min(1, v));
  el.kraft.value = Math.round(kraft * 100);
  el.kraftWert.textContent = Math.round(kraft * 100);
  zielSenden();
}
el.kraft.addEventListener('input', () => kraftSetzen(el.kraft.value / 100));

// Effet
const effetPunkt = el.effet.querySelector('span');
function effetSetzen(v) {
  effet = Math.max(-1, Math.min(1, v));
  if (Math.abs(effet) < 0.12) effet = 0;
  effetPunkt.style.transform = `translateY(${-effet * 15}px)`;
  el.effet.title = effet > 0 ? 'Nachläufer' : effet < 0 ? 'Rückläufer' : 'Mitte';
}
let effetZieht = false;
function effetAus(e) {
  const r = el.effet.getBoundingClientRect();
  effetSetzen(-((e.clientY - r.top) / r.height - 0.5) * 2.4);
}
el.effet.addEventListener('pointerdown', (e) => {
  effetZieht = true;
  el.effet.setPointerCapture(e.pointerId);
  effetAus(e);
});
el.effet.addEventListener('pointermove', (e) => effetZieht && effetAus(e));
el.effet.addEventListener('pointerup', () => (effetZieht = false));

// Feinjustierung mit Wiederholung beim Gedrückthalten
function feinKnopf(knopf, richtung) {
  let t = null;
  const schritt = (gross) => {
    if (!binDran()) return;
    winkel += richtung * (gross ? 0.02 : 0.003);
    zielSenden();
  };
  knopf.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    schritt(false);
    let n = 0;
    t = setInterval(() => schritt(++n > 12), 60);
  });
  const stop = () => clearInterval(t);
  knopf.addEventListener('pointerup', stop);
  knopf.addEventListener('pointerleave', stop);
  knopf.addEventListener('pointercancel', stop);
}
feinKnopf(el.links, -1);
feinKnopf(el.rechts, 1);

el.stoss.addEventListener('click', () => stossen({ winkel, kraft, effet }));

document.addEventListener('keydown', (e) => {
  if (el.spiel.hidden || e.target.closest('input')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (!binDran()) return;
    winkel += (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.03 : 0.003);
    zielSenden();
    e.preventDefault();
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    kraftSetzen(kraft + (e.key === 'ArrowUp' ? 0.05 : -0.05));
    e.preventDefault();
  } else if (e.key === ' ') {
    stossen({ winkel, kraft, effet });
    e.preventDefault();
  }
});

el.aufgeben.addEventListener('click', () => {
  if (!stand || stand.sieger !== null) return;
  if (modus === 'online') {
    raum.senden({ t: 'aufgeben' });
    return;
  }
  clearTimeout(botTimer);
  botAnim = null;
  const verlierer = modus === 'bot' ? 0 : stand.amZug;
  stand = { ...stand, sieger: 1 - verlierer, meldung: stand.du === verlierer ? 'Du gibst auf.' : `${stand.namen[verlierer]} gibt auf.` };
  if (sim) nachSim = stand;
  else nachZug();
});
el.zurueck.addEventListener('click', zurLobby);
el.ton.addEventListener('click', () => {
  tonAn = !tonAn;
  localStorage.setItem('integrale.billard.ton', tonAn ? 'an' : 'aus');
  tonKnopf();
});
tonKnopf();

// ---------- Lobby ----------
function auswahl(container, setzen) {
  container.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    for (const x of container.querySelectorAll('button')) x.classList.toggle('aktiv', x === b);
    setzen(b.dataset.wert);
  });
}
auswahl($('bil-staerke'), (v) => (staerke = v));
auswahl($('bil-einsatz'), (v) => (einsatz = Number(v)));
$('bil-start-bot').addEventListener('click', starteBot);
$('bil-start-lokal').addEventListener('click', starteLokal);
$('bil-raum-neu').addEventListener('click', () => {
  erstellVersuche = 0;
  starteOnline(neuerCode(), true);
});
function beitreten() {
  const code = el.code.value.trim().toUpperCase();
  if (!codeGueltig(code)) {
    el.onlineInfo.textContent = 'Der Raumcode hat 4 Zeichen, zum Beispiel K7PX.';
    return;
  }
  starteOnline(code, false);
}
$('bil-beitreten').addEventListener('click', beitreten);
el.code.addEventListener('keydown', (e) => e.key === 'Enter' && beitreten());
el.code.addEventListener('input', () => (el.code.value = el.code.value.toUpperCase()));

el.nameOnline.value = (() => localStorage.getItem('integrale.billard.name'))() ?? '';
nameFeldMitKonto(el.nameOnline, () => localStorage.getItem('integrale.billard.name'));
const raumAusLink = new URLSearchParams(location.search).get('raum')?.toUpperCase();

(async () => {
  el.onlinePanel.classList.add('laedt');
  const ok = await onlineVerfuegbar();
  el.onlinePanel.classList.remove('laedt');
  if (!ok) {
    el.onlinePanel.classList.add('aus');
    el.onlineInfo.textContent = 'Online-Spiele gibt es nur auf der Cloudflare-Fassung der Seite.';
    for (const b of el.onlinePanel.querySelectorAll('button, input')) b.disabled = true;
    return;
  }
  // Nach dem Neuladen derselben Seite direkt in den Raum zurück
  let gemerkt = null;
  try {
    gemerkt = JSON.parse(sessionStorage.getItem('integrale.billard.raum') ?? 'null');
  } catch {
    gemerkt = null;
  }
  if (gemerkt && gemerkt.code === raumAusLink && el.nameOnline.value) {
    starteOnline(gemerkt.code, !!gemerkt.neu);
    return;
  }
  if (raumAusLink && codeGueltig(raumAusLink)) {
    el.code.value = raumAusLink;
    el.onlineInfo.textContent = 'Du wurdest eingeladen: Name eingeben und „Beitreten“ drücken.';
    el.onlinePanel.scrollIntoView({ block: 'center' });
    if (el.nameOnline.value) el.onlineInfo.textContent = `Einladung in Raum ${raumAusLink}: „Beitreten“ drücken.`;
  }
})();

// Für Tests im Browser
window.__billard = {
  get stand() {
    return stand;
  },
  gruppeVon,
};
