// Wortschatz: Wortlegespiel gegen den Computer, an einem Gerät und online mit Chat.
import { wallet, formatMuenzen } from './wallet.js?v=mxrg5o19';
import { woerterbuchLaden, ALPHABET } from './wortschatz-woerter.js?v=mxrg5o19';
import {
  GROESSE, BANK, JOKER, BONUS, wert, neuesSpiel, legungPruefen, legen, tauschen, passen, aufgeben,
  tauschenMoeglich, mischen,
} from './wortschatz-regeln.js?v=mxrg5o19';
import { botZug } from './wortschatz-bot.js?v=mxrg5o19';
import { OnlineRaum, neuerCode, codeGueltig, onlineVerfuegbar } from './wortschatz-online.js?v=mxrg5o19';
import { Chat } from './chat.js?v=mxrg5o19';
import { nameFeldMitKonto, NAME_MAX } from './kontoname.js?v=mxrg5o19';

const SPEICHER = 'integrale.wortschatz';
const WB_URL = new URL('../daten/wortschatz.bin?v=1', import.meta.url);

const $ = (id) => document.getElementById(id);
const el = {
  lobby: $('ws-lobby'),
  spiel: $('ws-spiel'),
  fortsetzen: $('ws-fortsetzen'),
  fortsetzenText: $('ws-fortsetzen-text'),
  liste: $('ws-spielerliste'),
  codeAnzeige: $('ws-code-anzeige'),
  beutel: $('ws-beutel'),
  brett: $('ws-brett'),
  meldung: $('ws-meldung'),
  vorschau: $('ws-vorschau'),
  bank: $('ws-bank'),
  knoepfe: $('ws-knoepfe'),
  legen: $('ws-legen'),
  zurueckholen: $('ws-zurueckholen'),
  mischen: $('ws-mischen'),
  tauschen: $('ws-tauschen'),
  passen: $('ws-passen'),
  tauschKnoepfe: $('ws-tausch-knoepfe'),
  tauschOk: $('ws-tausch-ok'),
  tauschAbbruch: $('ws-tausch-abbruch'),
  onlineKnoepfe: $('ws-online-knoepfe'),
  verlauf: $('ws-verlauf'),
  ton: $('ws-ton'),
  aufgeben: $('ws-aufgeben'),
  zurueck: $('ws-zurueck'),
  overlay: $('ws-overlay'),
  onlinePanel: $('ws-online-panel'),
  onlineInfo: $('ws-online-info'),
  nameOnline: $('ws-name-online'),
  code: $('ws-code'),
  namen: $('ws-namen'),
};

const BONUS_TEXT = { B2: '2×B', B3: '3×B', W2: '2×W', W3: '3×W' };
const BONUS_NAME = { B2: 'Silber: Buchstabe ×2', B3: 'Gold: Buchstabe ×3', W2: 'Rubin: Wort ×2', W3: 'Smaragd: Wort ×3', S: 'Start' };
const STAERKE_NAME = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' };

let wb = null;
woerterbuchLaden(WB_URL)
  .then((w) => {
    wb = w;
    if (!el.spiel.hidden) anzeigen();
  })
  .catch(() => {
    el.meldung.textContent = 'Das Wörterbuch konnte nicht geladen werden. Lade die Seite neu.';
  });

// ---------- Zustand ----------
let modus = null; // 'bot' | 'lokal' | 'online'
let staerke = 'mittel';
let botAnzahl = 1;
let einsatz = 0;
let lokalAnzahl = 2;

/** Bot und lokal: { spiel, modus, staerke, gesetzt, ausgezahlt, verlauf, sicht } */
let lokal = null;
let botTimer = 0;
let anzeigeNr = -1; // welcher Zug zuletzt animiert wurde

// Online
let raum = null;
let z = null;
let meinName = '';
let erstellVersuche = 0;
let chat = null;

// Eigene Bank in Anzeigereihenfolge und die gerade gelegten (noch nicht bestätigten) Steine.
let bankAnsicht = []; // [{ id, b }]
let gelegt = []; // [{ i, id, b, j }]
let auswahl = null; // id des angetippten Steins
let tauschModus = false;
let tauschWahl = new Set();
let idZaehler = 0;
let bankSchluessel = '';

let overlayArt = null;

// ---------- Ton ----------
let audio = null;
let tonAn = localStorage.getItem('integrale.wortschatz.ton') !== 'aus';
const tonKnopf = () => (el.ton.textContent = tonAn ? '🔊' : '🔇');
tonKnopf();

function ton(art) {
  if (!tonAn) return;
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    const t = ctx.currentTime;
    const laut = ctx.createGain();
    laut.connect(ctx.destination);
    const klack = (zeit, frequenz, staerke = 0.25) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(frequenz, zeit);
      o.frequency.exponentialRampToValueAtTime(frequenz * 0.5, zeit + 0.06);
      g.gain.setValueAtTime(staerke, zeit);
      g.gain.exponentialRampToValueAtTime(0.001, zeit + 0.09);
      o.connect(g).connect(laut);
      o.start(zeit);
      o.stop(zeit + 0.1);
    };
    if (art === 'stein') klack(t, 900, 0.18);
    else if (art === 'legen') for (let k = 0; k < 3; k++) klack(t + k * 0.07, 700 + k * 120, 0.22);
    else if (art === 'jackpot') {
      [523, 659, 784, 1047, 1319].forEach((f, k) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + k * 0.09);
        g.gain.exponentialRampToValueAtTime(0.12, t + k * 0.09 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.09 + 0.3);
        o.connect(g).connect(laut);
        o.start(t + k * 0.09);
        o.stop(t + k * 0.09 + 0.32);
      });
    } else if (art === 'fehler') {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(180, t);
      laut.gain.setValueAtTime(0.08, t);
      laut.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(laut);
      o.start(t);
      o.stop(t + 0.26);
    }
  } catch {
    // ohne Ton
  }
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// ---------- Ansicht (gemeinsam für alle Modi) ----------
/**
 * { brett, spieler: [{ name, punkte, steine, rest }], amZug, ich, bank, beutel, ende, sieger, letzter,
 *   amZugIch, verlauf, aufgegeben, online }
 */
function ansicht() {
  if (modus === 'online') {
    if (!z || !z.spiel) return null;
    const s = z.spiel;
    return {
      brett: s.brett,
      spieler: s.spieler,
      amZug: s.amZug,
      ich: z.sitz,
      bank: s.spieler[z.sitz]?.bank ?? [],
      beutel: s.beutel,
      ende: s.ende,
      sieger: s.sieger,
      letzter: s.letzter,
      aufgegeben: s.aufgegeben,
      verlauf: z.verlauf ?? [],
      online: z.online,
      amZugIch: !s.ende && s.amZug === z.sitz && z.phase === 'spiel',
      tauschen: s.beutel >= BANK,
    };
  }
  if (!lokal) return null;
  const s = lokal.spiel;
  const ich = modus === 'bot' ? 0 : lokal.sicht;
  return {
    brett: s.brett,
    spieler: s.spieler.map((sp) => ({ name: sp.name, punkte: sp.punkte, steine: sp.bank.length, rest: sp.rest })),
    amZug: s.amZug,
    ich,
    bank: ich === null ? [] : s.spieler[ich].bank,
    beutel: s.beutel.length,
    ende: s.ende,
    sieger: s.sieger,
    letzter: s.letzter,
    aufgegeben: s.aufgegeben,
    verlauf: lokal.verlauf,
    online: null,
    amZugIch: !s.ende && ich !== null && s.amZug === ich && overlayArt !== 'decke',
    tauschen: tauschenMoeglich(s),
  };
}

/** Bank-Anzeige an die echte Bank anpassen, die eigene Reihenfolge möglichst behalten. */
function bankAbgleichen(bank) {
  const schluessel = [...bank].sort().join('');
  if (schluessel === bankSchluessel && bankAnsicht.length === bank.length) return;
  bankSchluessel = schluessel;
  const rest = [...bank];
  const neu = [];
  for (const s of bankAnsicht) {
    const k = rest.indexOf(s.b);
    if (k >= 0) {
      neu.push(s);
      rest.splice(k, 1);
    }
  }
  for (const b of rest) neu.push({ id: ++idZaehler, b });
  bankAnsicht = neu;
  gelegt = gelegt.filter((g) => bankAnsicht.some((s) => s.id === g.id));
  if (auswahl !== null && !bankAnsicht.some((s) => s.id === auswahl)) auswahl = null;
}

function steinHtml(b, j, extra = '') {
  return `<div class="ws-stein${j ? ' joker' : ''}${extra}"><span class="bu">${b === JOKER ? '★' : esc(b)}</span>${j || b === JOKER ? '' : `<span class="pt">${wert(b)}</span>`}</div>`;
}

// Brett einmal aufbauen
const zellen = [];
for (let i = 0; i < GROESSE * GROESSE; i++) {
  const z_ = document.createElement('div');
  const bo = BONUS[i];
  z_.className = `ws-zelle${bo ? ` bo-${bo.toLowerCase()}` : ''}`;
  z_.dataset.i = i;
  if (bo) z_.title = BONUS_NAME[bo];
  zellen.push(z_);
  el.brett.append(z_);
}

function leerInhalt(i) {
  const bo = BONUS[i];
  if (bo === 'S') return '<span class="ws-chip"></span>';
  return bo ? `<span class="ws-bo">${BONUS_TEXT[bo]}</span>` : '';
}

function anzeigen() {
  const v = ansicht();
  if (!v) return;
  if (v.bank) bankAbgleichen(v.bank);
  if (!v.amZugIch && !(modus === 'lokal' && overlayArt === 'decke')) {
    if (gelegt.length && v.ende) gelegt = [];
  }

  // Spieler
  el.liste.innerHTML = v.spieler
    .map((sp, k) => {
      const kl = ['ws-sp'];
      if (!v.ende && k === v.amZug) kl.push('aktiv');
      if (v.ende && v.sieger.includes(k)) kl.push('sieger');
      if (v.aufgegeben?.[k]) kl.push('raus');
      if (v.online && !v.online[k]) kl.push('offline');
      const ich = k === v.ich && modus === 'online' ? ' <span class="ws-ich">(du)</span>' : '';
      return `<div class="${kl.join(' ')}"><div class="ws-sp-name">${esc(sp.name)}${ich}</div><div class="ws-sp-punkte">${sp.punkte}</div><div class="ws-sp-steine">${'<i></i>'.repeat(sp.steine)}</div></div>`;
    })
    .join('');
  el.beutel.innerHTML = `<span class="ws-beutel-symbol"></span><b>${v.beutel}</b>`;

  // Brett
  const neu = new Map(gelegt.map((g) => [g.i, g]));
  const letzte = new Set(v.letzter?.art === 'legen' ? v.letzter.felder : []);
  for (let i = 0; i < zellen.length; i++) {
    const f = v.brett[i];
    const g = neu.get(i);
    const zelle = zellen[i];
    let html;
    if (f) html = steinHtml(f.b, f.j, letzte.has(i) ? ' letzt' : '');
    else if (g) html = steinHtml(g.b, g.j, ' neu');
    else html = leerInhalt(i);
    if (zelle._html !== html) {
      zelle.innerHTML = html;
      zelle._html = html;
      if (g) zelle.firstChild.dataset.id = g.id;
    }
    zelle.classList.toggle('belegt', !!(f || g));
    zelle.classList.toggle('ziel', !f && !g && auswahl !== null && v.amZugIch);
  }

  // Bank
  const liegt = new Set(gelegt.map((g) => g.id));
  el.bank.innerHTML = '';
  const verdeckt = v.ich === null || (modus === 'lokal' && overlayArt === 'decke');
  for (const s of bankAnsicht) {
    const platz = document.createElement('div');
    platz.className = 'ws-platz';
    if (!verdeckt && !liegt.has(s.id)) {
      platz.innerHTML = steinHtml(s.b, false, `${auswahl === s.id ? ' gewaehlt' : ''}${tauschWahl.has(s.id) ? ' tausch' : ''}`);
      platz.firstChild.dataset.id = s.id;
    }
    el.bank.append(platz);
  }
  for (let k = bankAnsicht.length; k < BANK; k++) {
    const platz = document.createElement('div');
    platz.className = 'ws-platz leer';
    el.bank.append(platz);
  }

  // Knöpfe
  const darf = v.amZugIch;
  el.knoepfe.hidden = tauschModus;
  el.tauschKnoepfe.hidden = !tauschModus;
  el.zurueckholen.disabled = !gelegt.length;
  el.mischen.disabled = verdeckt;
  el.tauschen.disabled = !darf || !v.tauschen;
  el.passen.disabled = !darf;
  el.tauschOk.disabled = !tauschWahl.size;
  el.aufgeben.disabled = v.ende || (modus === 'online' && z?.phase !== 'spiel');

  vorschauZeigen(v);
  meldungZeigen(v);
  verlaufZeigen(v);
  onlineKnoepfeZeigen(v);
}

function vorschauZeigen(v) {
  el.legen.disabled = true;
  el.legen.textContent = 'Legen';
  if (!v.amZugIch || !gelegt.length) {
    el.vorschau.innerHTML = '';
    el.vorschau.className = 'ws-vorschau';
    return;
  }
  if (!wb) {
    el.vorschau.textContent = 'Wörterbuch lädt …';
    el.vorschau.className = 'ws-vorschau';
    return;
  }
  const p = legungPruefen(v.brett, gelegt.map(({ i, b, j }) => ({ i, b, j })), wb);
  if (p.woerter.length) {
    el.vorschau.innerHTML =
      p.woerter.map((w) => `<span class="ws-wort${w.gueltig ? '' : ' falsch'}">${esc(w.wort)} <small>${w.punkte}</small></span>`).join('') +
      (p.jackpot ? '<span class="ws-wort jackpot">JACKPOT <small>+40</small></span>' : '') +
      (p.ok ? `<span class="ws-summe">= ${p.punkte}</span>` : '');
  } else el.vorschau.textContent = p.fehler;
  el.vorschau.className = `ws-vorschau ${p.ok ? 'ok' : 'falsch'}`;
  if (!p.ok && p.unbekannt.length) el.vorschau.title = p.fehler;
  el.legen.disabled = !p.ok;
  if (p.ok) el.legen.textContent = `Legen (+${p.punkte})`;
}

function zugText(l, spieler) {
  if (!l) return '';
  const wer = spieler[l.sitz]?.name ?? 'Jemand';
  const du = modus === 'bot' && l.sitz === 0;
  if (l.art === 'legen') {
    const w = l.woerter.map((x) => x.wort).join(', ');
    return `${wer} ${du ? 'legst' : 'legt'} ${w} (+${l.punkte}${l.jackpot ? ', Jackpot!' : ''})`;
  }
  if (l.art === 'tauschen') return `${wer} ${du ? 'tauschst' : 'tauscht'} ${l.anzahl} ${l.anzahl === 1 ? 'Stein' : 'Steine'}.`;
  if (l.art === 'passen') return `${wer} ${du ? 'passt' : 'passt'}.`;
  if (l.art === 'aufgeben') return du ? 'Du gibst auf.' : `${wer} steigt aus.`;
  return '';
}

let hinweisBis = 0;
let hinweisText = '';
function hinweis(text) {
  hinweisText = text;
  hinweisBis = Date.now() + 3500;
  ton('fehler');
  anzeigen();
}

function meldungZeigen(v) {
  let text;
  let klasse = 'bj-meldung bil-meldung ws-meldung';
  if (Date.now() < hinweisBis) {
    text = hinweisText;
    klasse += ' fehler';
  } else if (modus === 'online' && z?.phase === 'warten') text = 'Warte auf den Start …';
  else if (v.ende) {
    const namen = v.sieger.map((k) => v.spieler[k].name);
    text = namen.length > 1 ? `Unentschieden: ${namen.join(' und ')}` : `${namen[0]} gewinnt!`;
    klasse += ' gewinn';
  } else if (v.amZugIch) {
    text = v.letzter ? `${zugText(v.letzter, v.spieler)} · Du bist dran.` : 'Du fängst an: Leg das erste Wort über den Chip in der Mitte.';
  } else {
    const wer = v.spieler[v.amZug]?.name;
    const vor = v.letzter ? `${zugText(v.letzter, v.spieler)} · ` : '';
    text = modus === 'bot' && v.amZug !== 0 ? `${vor}${wer} überlegt …` : `${vor}${wer} ist dran.`;
    if (v.online && !v.online[v.amZug]) text = `${vor}${wer} ist gerade nicht verbunden.`;
  }
  el.meldung.textContent = text;
  el.meldung.className = klasse;
}

function verlaufZeigen(v) {
  const liste = (v.verlauf ?? []).slice(-12).reverse();
  el.verlauf.innerHTML = liste.length
    ? `<div class="ws-verlauf-titel">Letzte Züge</div>${liste.map((t) => `<div>${esc(t)}</div>`).join('')}`
    : '';
}

function onlineKnoepfeZeigen(v) {
  if (modus !== 'online' || !z) {
    el.onlineKnoepfe.hidden = true;
    return;
  }
  const knoepfe = [];
  if (z.phase === 'spiel' && !v.ende && v.online && !v.online[v.amZug] && v.amZug !== v.ich) {
    knoepfe.push(`<button type="button" class="btn klein" data-aktion="rauswerfen">${esc(v.spieler[v.amZug].name)} aussteigen lassen</button>`);
  }
  el.onlineKnoepfe.innerHTML = knoepfe.join('');
  el.onlineKnoepfe.hidden = !knoepfe.length;
}

// ---------- Steine legen ----------
function steinNachId(id) {
  return bankAnsicht.find((s) => s.id === id);
}

function darfLegen() {
  const v = ansicht();
  return v && v.amZugIch && !tauschModus;
}

function legeAuf(id, i) {
  const v = ansicht();
  if (!darfLegen() || v.brett[i] || gelegt.some((g) => g.i === i)) return;
  const s = steinNachId(id);
  if (!s) return;
  gelegt = gelegt.filter((g) => g.id !== id);
  auswahl = null;
  if (s.b === JOKER) {
    jokerWaehlen((b) => {
      if (!b) return anzeigen();
      gelegt.push({ i, id, b, j: true });
      ton('stein');
      anzeigen();
    });
    return;
  }
  gelegt.push({ i, id, b: s.b, j: false });
  ton('stein');
  anzeigen();
}

function zurueckInBank(id, vorId = undefined) {
  gelegt = gelegt.filter((g) => g.id !== id);
  if (vorId !== undefined && vorId !== id) {
    const s = steinNachId(id);
    bankAnsicht = bankAnsicht.filter((x) => x !== s);
    const k = vorId === null ? bankAnsicht.length : bankAnsicht.findIndex((x) => x.id === vorId);
    bankAnsicht.splice(k < 0 ? bankAnsicht.length : k, 0, s);
  }
  anzeigen();
}

function jokerWaehlen(fertig) {
  zeigeOverlay(
    `<div class="bil-ende ws-joker-wahl"><div class="titel">Joker</div><div class="text">Welcher Buchstabe soll der Joker sein?</div>
    <div class="ws-buchstaben">${[...ALPHABET].map((b) => `<button type="button" class="ws-stein knopf" data-b="${b}"><span class="bu">${b}</span></button>`).join('')}</div>
    <div class="knoepfe"><button type="button" class="btn" data-aktion="joker-abbruch">Abbrechen</button></div></div>`,
    'joker',
  );
  jokerFertig = fertig;
}
let jokerFertig = null;

// Antippen und Ziehen
let zug = null; // { id, x, y, geist, von: 'bank'|'brett', bewegt }
function zellePunkt(x, y) {
  const e = document.elementFromPoint(x, y);
  return e?.closest('.ws-zelle') ?? null;
}

function zeigerRunter(e, von) {
  const stein = e.target.closest('.ws-stein');
  if (!stein || stein.dataset.id === undefined || e.button > 0) return;
  const id = Number(stein.dataset.id);
  if (tauschModus) {
    if (von === 'bank') {
      if (tauschWahl.has(id)) tauschWahl.delete(id);
      else tauschWahl.add(id);
      anzeigen();
    }
    return;
  }
  zug = { id, x: e.clientX, y: e.clientY, von, bewegt: false, geist: null, stein };
  e.preventDefault();
}

window.addEventListener('pointermove', (e) => {
  if (!zug) return;
  if (!zug.bewegt && Math.hypot(e.clientX - zug.x, e.clientY - zug.y) < 7) return;
  if (!zug.bewegt) {
    zug.bewegt = true;
    const g = zug.stein.cloneNode(true);
    g.classList.add('geist');
    const r = zug.stein.getBoundingClientRect();
    g.style.width = `${Math.max(r.width, 40)}px`;
    g.style.height = `${Math.max(r.height, 40)}px`;
    document.body.append(g);
    zug.geist = g;
    zug.stein.classList.add('zieht');
    zug.dy = e.pointerType === 'touch' ? -46 : 0;
  }
  zug.geist.style.transform = `translate(${e.clientX}px, ${e.clientY + zug.dy}px) translate(-50%, -50%)`;
  for (const zz of el.brett.querySelectorAll('.drueber')) zz.classList.remove('drueber');
  const zelle = zellePunkt(e.clientX, e.clientY + zug.dy);
  if (zelle && !zelle.classList.contains('belegt')) zelle.classList.add('drueber');
});

window.addEventListener('pointerup', (e) => {
  if (!zug) return;
  const z_ = zug;
  zug = null;
  for (const zz of el.brett.querySelectorAll('.drueber')) zz.classList.remove('drueber');
  if (z_.geist) z_.geist.remove();
  z_.stein.classList.remove('zieht');
  if (!z_.bewegt) {
    // Antippen
    if (z_.von === 'brett') zurueckInBank(z_.id);
    else {
      auswahl = auswahl === z_.id ? null : z_.id;
      anzeigen();
    }
    return;
  }
  const px = e.clientX;
  const py = e.clientY + (z_.dy ?? 0);
  const zelle = zellePunkt(px, py);
  if (zelle && !zelle.classList.contains('belegt')) {
    legeAuf(z_.id, Number(zelle.dataset.i));
    return;
  }
  const ziel = document.elementFromPoint(px, py);
  if (ziel?.closest('#ws-bank')) {
    const vor = ziel.closest('.ws-stein')?.dataset.id;
    zurueckInBank(z_.id, vor !== undefined ? Number(vor) : null);
    return;
  }
  anzeigen();
});
window.addEventListener('pointercancel', () => {
  if (!zug) return;
  zug.geist?.remove();
  zug.stein.classList.remove('zieht');
  zug = null;
});

el.bank.addEventListener('pointerdown', (e) => zeigerRunter(e, 'bank'));
el.brett.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.ws-stein.neu')) zeigerRunter(e, 'brett');
});
el.brett.addEventListener('click', (e) => {
  const zelle = e.target.closest('.ws-zelle');
  if (!zelle || zelle.classList.contains('belegt') || auswahl === null) return;
  legeAuf(auswahl, Number(zelle.dataset.i));
});

function zurueckholen() {
  gelegt = [];
  auswahl = null;
  anzeigen();
}

el.zurueckholen.addEventListener('click', zurueckholen);
el.mischen.addEventListener('click', () => {
  mischen(bankAnsicht);
  anzeigen();
});
el.legen.addEventListener('click', () => zugSenden('legen'));
el.passen.addEventListener('click', () => {
  zeigeOverlay(
    `<div class="bil-ende"><div class="titel">Passen?</div><div class="text">Du legst diesmal nichts und bekommst keine Punkte.</div><div class="knoepfe"><button type="button" class="btn gold" data-aktion="passen-ok">Passen</button><button type="button" class="btn" data-aktion="schliessen">Abbrechen</button></div></div>`,
  );
});
el.tauschen.addEventListener('click', () => {
  gelegt = [];
  auswahl = null;
  tauschModus = true;
  tauschWahl = new Set();
  anzeigen();
});
el.tauschAbbruch.addEventListener('click', () => {
  tauschModus = false;
  tauschWahl.clear();
  anzeigen();
});
el.tauschOk.addEventListener('click', () => zugSenden('tauschen'));

window.addEventListener('keydown', (e) => {
  if (el.spiel.hidden || overlayArt || e.target.closest?.('input, textarea')) return;
  if (e.key === 'Enter' && !el.legen.disabled) zugSenden('legen');
  else if (e.key === 'Escape') zurueckholen();
});

// ---------- Züge ausführen ----------
function zugSenden(art) {
  const v = ansicht();
  if (!v?.amZugIch) return;
  if (art === 'legen') {
    const legung = gelegt.map(({ i, b, j }) => ({ i, b, j }));
    if (modus === 'online') {
      raum.senden({ t: 'legen', legung });
      return;
    }
    const r = legen(lokal.spiel, lokal.spiel.amZug, legung, wb);
    if (!r.ok) return hinweis(r.fehler);
    gelegt = [];
    nachZug();
  } else if (art === 'tauschen') {
    const steine = [...tauschWahl].map((id) => steinNachId(id)?.b).filter(Boolean);
    tauschModus = false;
    tauschWahl.clear();
    if (modus === 'online') {
      raum.senden({ t: 'tauschen', steine });
      anzeigen();
      return;
    }
    const r = tauschen(lokal.spiel, lokal.spiel.amZug, steine);
    if (!r.ok) return hinweis(r.fehler);
    nachZug();
  } else if (art === 'passen') {
    if (modus === 'online') {
      raum.senden({ t: 'passen' });
      return;
    }
    passen(lokal.spiel, lokal.spiel.amZug);
    nachZug();
  }
}

/** Nach jedem Zug im lokalen Spiel: Verlauf, Ton, Speichern, nächster Spieler. */
function nachZug() {
  const s = lokal.spiel;
  const l = s.letzter;
  if (l) {
    lokal.verlauf.push(zugText(l, s.spieler));
    if (l.art === 'legen') ton(l.jackpot ? 'jackpot' : 'legen');
  }
  auswahl = null;
  speichern();
  if (s.ende) {
    anzeigen();
    setTimeout(ende, 900);
    return;
  }
  if (modus === 'bot') {
    anzeigen();
    if (s.amZug !== 0) botPlanen();
  } else {
    // An einem Gerät: Steine verdecken und weitergeben
    lokal.sicht = null;
    gelegt = [];
    bankAnsicht = [];
    bankSchluessel = '';
    anzeigen();
    decke();
  }
}

function botPlanen() {
  clearTimeout(botTimer);
  botTimer = setTimeout(() => {
    if (modus !== 'bot' || !lokal || lokal.spiel.ende || lokal.spiel.amZug === 0) return;
    if (!wb) return botPlanen();
    const s = lokal.spiel;
    const sitz = s.amZug;
    const z_ = botZug(s, sitz, wb, lokal.staerke);
    if (z_.art === 'legen') legen(s, sitz, z_.legung, wb);
    else if (z_.art === 'tauschen') {
      if (!tauschen(s, sitz, z_.steine).ok) passen(s, sitz);
    } else passen(s, sitz);
    nachZug();
  }, 900 + Math.random() * 700);
}

function decke() {
  const s = lokal.spiel;
  const name = s.spieler[s.amZug].name;
  zeigeOverlay(
    `<div class="bil-ende"><div class="sv-decke-symbol">★</div><div class="text sv-decke-titel">Gib das Gerät an <strong>${esc(name)}</strong>.</div>
    <div class="text">${esc(lokal.verlauf.at(-1) ?? '')}</div>
    <div class="knoepfe"><button type="button" class="btn gold" data-aktion="aufdecken">Ich bin ${esc(name)}: Steine zeigen</button></div></div>`,
    'decke',
  );
}

function ende() {
  const v = ansicht();
  if (!v || !v.ende) return;
  const rang = v.spieler.map((sp, k) => ({ ...sp, k })).sort((a, b) => b.punkte - a.punkte);
  let titel;
  let klasse = '';
  let zusatz = '';
  if (modus === 'lokal') titel = v.sieger.length > 1 ? 'Unentschieden' : `${v.spieler[v.sieger[0]].name} gewinnt!`;
  else {
    const gewonnen = v.sieger.includes(v.ich);
    const allein = gewonnen && v.sieger.length === 1;
    titel = allein ? 'Gewonnen!' : gewonnen ? 'Unentschieden' : 'Verloren';
    klasse = allein ? 'gewinn' : gewonnen ? '' : 'verlust';
  }
  if (modus === 'bot') {
    const st = statistik();
    if (!lokal.gewertet) {
      lokal.gewertet = true;
      st.spiele++;
      if (v.sieger.includes(0) && v.sieger.length === 1) st.siege++;
      st.rekord = Math.max(st.rekord, v.spieler[0].punkte);
      statistikSpeichern(st);
    }
    if (lokal.gesetzt > 0 && !lokal.ausgezahlt) {
      lokal.ausgezahlt = true;
      if (v.sieger.includes(0)) {
        const gewinn = v.sieger.length === 1 ? lokal.gesetzt * v.spieler.length : lokal.gesetzt;
        wallet.add(gewinn);
        lokal.gewinn = gewinn;
      } else lokal.gewinn = 0;
    }
    if (lokal.gesetzt > 0) {
      zusatz = lokal.gewinn > 0 ? `<div class="zusatz">+${formatMuenzen(lokal.gewinn)} Chips</div>` : `<div class="text">Einsatz ${formatMuenzen(lokal.gesetzt)} Chips verloren.</div>`;
    }
    speichern();
  }
  const tabelle = rang
    .map(
      (sp, n) =>
        `<tr class="${v.sieger.includes(sp.k) ? 'erster' : ''}"><td>${n + 1}.</td><td>${esc(sp.name)}</td><td>${sp.punkte}</td><td class="rest">${sp.rest ? `Rest ${sp.rest > 0 ? `+${sp.rest}` : sp.rest}` : ''}</td></tr>`,
    )
    .join('');
  const knoepfe =
    modus === 'online'
      ? '<button type="button" class="btn gold" data-aktion="nochmal">Neue Runde</button><button type="button" class="btn" data-aktion="brett">Brett ansehen</button><button type="button" class="btn" data-aktion="menue">Menü</button>'
      : '<button type="button" class="btn gold" data-aktion="nochmal">Nochmal</button><button type="button" class="btn" data-aktion="brett">Brett ansehen</button><button type="button" class="btn" data-aktion="menue">Menü</button>';
  zeigeOverlay(
    `<div class="bil-ende ${klasse}"><div class="titel">${esc(titel)}</div>${zusatz}
    <table class="ws-ergebnis"><tbody>${tabelle}</tbody></table>
    <div class="text klein">Restpunkte: Wer zuletzt alle Steine los ist, bekommt die Steine der anderen gutgeschrieben.</div>
    <div class="knoepfe">${knoepfe}</div></div>`,
    'ende',
  );
}

// ---------- Overlay ----------
function zeigeOverlay(html, art = 'info') {
  overlayArt = art;
  el.overlay.innerHTML = html;
  el.overlay.className = `sv-overlay ${art}`;
  el.overlay.hidden = false;
}
function overlayWeg() {
  overlayArt = null;
  el.overlay.hidden = true;
  el.overlay.innerHTML = '';
}

el.overlay.addEventListener('click', (e) => {
  const b = e.target.closest('[data-aktion], [data-b]');
  if (!b) return;
  if (b.dataset.b) {
    const f = jokerFertig;
    jokerFertig = null;
    overlayWeg();
    f?.(b.dataset.b);
    return;
  }
  switch (b.dataset.aktion) {
    case 'joker-abbruch': {
      const f = jokerFertig;
      jokerFertig = null;
      overlayWeg();
      f?.(null);
      break;
    }
    case 'schliessen':
    case 'brett':
      overlayWeg();
      anzeigen();
      break;
    case 'passen-ok':
      overlayWeg();
      zugSenden('passen');
      break;
    case 'aufdecken':
      overlayWeg();
      lokal.sicht = lokal.spiel.amZug;
      speichern();
      anzeigen();
      break;
    case 'menue':
      zurLobby();
      break;
    case 'nochmal':
      overlayWeg();
      if (modus === 'online') raum?.senden({ t: 'nochmal' });
      else if (modus === 'bot') starteBot();
      else starteLokal();
      break;
    case 'start':
      raum?.senden({ t: 'start' });
      break;
    case 'kopieren':
      navigator.clipboard?.writeText(b.dataset.link).then(
        () => (b.textContent = 'Kopiert!'),
        () => (b.textContent = 'Bitte von Hand kopieren'),
      );
      break;
    case 'aufgeben-ok':
      overlayWeg();
      aufgebenAusfuehren();
      break;
  }
});

el.onlineKnoepfe.addEventListener('click', (e) => {
  const b = e.target.closest('[data-aktion]');
  if (b?.dataset.aktion === 'rauswerfen') raum?.senden({ t: 'rauswerfen' });
});

// ---------- Speichern ----------
function speichern() {
  if (!lokal) return;
  try {
    localStorage.setItem(SPEICHER, JSON.stringify({ ...lokalOhneLaufzeit(), statistik: statistik() }));
  } catch {
    // voll: dann eben nicht
  }
}
function lokalOhneLaufzeit() {
  return { offen: lokal.spiel.ende ? null : lokal, zuletzt: { staerke, botAnzahl, einsatz, lokalAnzahl, namen: namenLesen() } };
}
function gespeichert() {
  try {
    return JSON.parse(localStorage.getItem(SPEICHER) ?? 'null') ?? {};
  } catch {
    return {};
  }
}
function statistik() {
  const s = gespeichert().statistik ?? {};
  return { spiele: s.spiele ?? 0, siege: s.siege ?? 0, rekord: s.rekord ?? 0 };
}
function statistikSpeichern(st) {
  const g = gespeichert();
  g.statistik = st;
  localStorage.setItem(SPEICHER, JSON.stringify(g));
}

// ---------- Modi starten ----------
function zeigeSpiel() {
  el.lobby.hidden = true;
  el.spiel.hidden = false;
  el.fortsetzen.hidden = true;
  overlayWeg();
  window.scrollTo(0, 0);
}

function grundstellung() {
  clearTimeout(botTimer);
  gelegt = [];
  bankAnsicht = [];
  bankSchluessel = '';
  auswahl = null;
  tauschModus = false;
  tauschWahl = new Set();
  hinweisBis = 0;
  anzeigeNr = -1;
}

function zurLobby() {
  if (raum) {
    raum.schliessen();
    raum = null;
  }
  chat?.entfernen();
  chat = null;
  grundstellung();
  if (lokal && !lokal.spiel.ende) speichern();
  lokal = null;
  z = null;
  modus = null;
  el.codeAnzeige.hidden = true;
  overlayWeg();
  el.spiel.hidden = true;
  el.lobby.hidden = false;
  history.replaceState(null, '', location.pathname);
  sessionStorage.removeItem('integrale.wortschatz.raum');
  fortsetzenZeigen();
}

function namenLesen() {
  return [...el.namen.querySelectorAll('input')].map((i, k) => i.value.trim().slice(0, 16) || `Spieler ${k + 1}`);
}

function starteBot() {
  grundstellung();
  modus = 'bot';
  if (einsatz > 0 && !wallet.take(einsatz)) {
    zeigeSpiel();
    zeigeOverlay(
      `<div class="bil-ende verlust"><div class="titel">Zu wenig Guthaben</div><div class="text">Für ${formatMuenzen(einsatz)} Chips reicht dein Guthaben nicht. Wähle einen kleineren Einsatz oder fülle oben auf.</div><div class="knoepfe"><button type="button" class="btn" data-aktion="menue">Menü</button></div></div>`,
    );
    return;
  }
  const namen = ['Du'];
  const st = STAERKE_NAME[staerke];
  for (let k = 1; k <= botAnzahl; k++) namen.push(botAnzahl === 1 ? `Computer (${st})` : `Computer ${k} (${st})`);
  const anfang = Math.floor(Math.random() * namen.length);
  lokal = { modus: 'bot', staerke, spiel: neuesSpiel(namen, anfang), gesetzt: einsatz, ausgezahlt: false, verlauf: [], sicht: 0 };
  zeigeSpiel();
  speichern();
  anzeigen();
  if (lokal.spiel.amZug !== 0) botPlanen();
}

function starteLokal() {
  grundstellung();
  modus = 'lokal';
  const namen = namenLesen().slice(0, lokalAnzahl);
  const anfang = Math.floor(Math.random() * namen.length);
  lokal = { modus: 'lokal', spiel: neuesSpiel(namen, anfang), gesetzt: 0, ausgezahlt: false, verlauf: [], sicht: null };
  zeigeSpiel();
  speichern();
  anzeigen();
  decke();
}

function fortsetzen() {
  const g = gespeichert();
  if (!g.offen) return;
  grundstellung();
  lokal = g.offen;
  modus = lokal.modus;
  if (lokal.modus === 'bot') staerke = lokal.staerke ?? staerke;
  zeigeSpiel();
  anzeigen();
  if (modus === 'bot' && lokal.spiel.amZug !== 0) botPlanen();
  if (modus === 'lokal') {
    lokal.sicht = null;
    anzeigen();
    decke();
  }
}

function fortsetzenZeigen() {
  const g = gespeichert();
  const o = g.offen;
  el.fortsetzen.hidden = !o;
  if (o) {
    const wer = o.spiel.spieler.map((s) => `${s.name} ${s.punkte}`).join(' · ');
    el.fortsetzenText.textContent = `${o.modus === 'bot' ? 'Spiel gegen den Computer' : 'Spiel an diesem Gerät'} offen: ${wer}`;
  }
}

function aufgebenAusfuehren() {
  if (modus === 'online') {
    raum?.senden({ t: 'aufgeben' });
    return;
  }
  if (!lokal || lokal.spiel.ende) return;
  clearTimeout(botTimer);
  const s = lokal.spiel;
  const wer = modus === 'bot' ? 0 : s.amZug;
  aufgeben(s, wer);
  if (modus === 'bot' && !s.ende) {
    // Gegen den Computer endet das Spiel für dich: der beste Computer gewinnt.
    s.ende = true;
    const im = s.spieler.map((_, k) => k).filter((k) => !s.aufgegeben[k]);
    const best = Math.max(...im.map((k) => s.spieler[k].punkte));
    s.sieger = im.filter((k) => s.spieler[k].punkte === best);
  }
  gelegt = [];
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
  if (!el.nameOnline.readOnly) localStorage.setItem('integrale.wortschatz.name', meinName); // Kontoname nicht als eigenen Namen merken
  grundstellung();
  modus = 'online';
  z = null;
  lokal = null;
  if (raum) raum.schliessen();
  raum = new OnlineRaum(code, meinName, neu, null, { nachricht: onlineNachricht, status: onlineStatus });
  chat?.entfernen();
  chat = new Chat({
    senden: (text) => raum?.senden({ t: 'chat', text }),
    loeschen: (id) => raum?.senden({ t: 'chatLoeschen', id }),
  }).einhaengen();
  history.replaceState(null, '', `${location.pathname}?raum=${code}`);
  sessionStorage.setItem('integrale.wortschatz.raum', JSON.stringify({ code, neu }));
  el.codeAnzeige.textContent = `Raum ${code}`;
  el.codeAnzeige.hidden = false;
  zeigeSpiel();
  el.meldung.textContent = 'Verbinde …';
}

function warteAnzeige() {
  const link = `${location.origin}${location.pathname}?raum=${raum.code}`;
  const host = z.sitz === 0;
  const spieler = z.namen.map((n, k) => `<li class="${z.online[k] ? '' : 'offline'}">${esc(n)}${k === 0 ? ' <small>(Gastgeber)</small>' : ''}${k === z.sitz ? ' <small>(du)</small>' : ''}</li>`).join('');
  zeigeOverlay(
    `<div class="bil-ende">
      <div class="text">Raumcode</div>
      <div class="bil-grosscode">${raum.code}</div>
      <div class="text">Schick deinen Mitspielern den Code oder diesen Link:</div>
      <div class="bil-link">${esc(link)}</div>
      <ul class="ws-warteliste">${spieler}</ul>
      <div class="knoepfe">
        ${host ? `<button type="button" class="btn gold" data-aktion="start"${z.namen.length < 2 ? ' disabled' : ''}>Spiel starten (${z.namen.length})</button>` : ''}
        <button type="button" class="btn" data-aktion="kopieren" data-link="${esc(link)}">Link kopieren</button>
        <button type="button" class="btn" data-aktion="menue">Verlassen</button>
      </div>
      <div class="text klein">${host ? (z.namen.length < 2 ? 'Warte auf Mitspieler (2 bis 4) …' : 'Starte, sobald alle da sind (höchstens 4).') : `Warte, bis ${esc(z.namen[0])} das Spiel startet …`}</div>
    </div>`,
    'warten',
  );
}

function onlineStatus(text, verbunden) {
  if (!verbunden) {
    el.meldung.textContent = text;
    el.meldung.className = 'bj-meldung bil-meldung ws-meldung fehler';
  } else if (z) anzeigen();
}

function chatNachricht(n) {
  return { id: n.id, von: n.name, text: n.text, zeit: n.zeit, eigen: n.sitz === z?.sitz };
}

function zustand(neu) {
  const alt = z;
  z = neu;
  const s = neu.spiel;
  if (s?.letzter && s.letzter.nr !== anzeigeNr) {
    const war = anzeigeNr;
    anzeigeNr = s.letzter.nr;
    if (war >= 0 && s.letzter.art === 'legen') ton(s.letzter.jackpot ? 'jackpot' : 'legen');
    if (s.letzter.sitz === neu.sitz) {
      gelegt = [];
      auswahl = null;
    }
  }
  if (!s || (alt?.spiel && s.zugNr < alt.spiel.zugNr)) {
    // neue Runde
    gelegt = [];
    auswahl = null;
    anzeigeNr = s?.letzter?.nr ?? -1;
  }
  if (neu.phase === 'warten') warteAnzeige();
  else if (overlayArt === 'warten') overlayWeg();
  if (neu.phase === 'spiel' && overlayArt === 'ende') overlayWeg();
  if (neu.phase === 'ende' && alt?.phase !== 'ende') {
    if (alt) setTimeout(() => z?.phase === 'ende' && ende(), 1200);
    else ende();
  }
  if (neu.phase !== 'warten') anzeigen();
}

function onlineNachricht(msg) {
  switch (msg.t) {
    case 'zustand':
      zustand(msg);
      break;
    case 'chatAlle':
      chat?.setzen((msg.chat ?? []).map(chatNachricht));
      break;
    case 'chat':
      chat?.hinzufuegen(chatNachricht(msg.nachricht));
      break;
    case 'chatWeg':
      chat?.weg(msg.id);
      break;
    case 'chatFehler':
      chat?.hinweis(msg.text);
      break;
    case 'hinweis':
      hinweis(msg.text);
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

// ---------- Knöpfe der Lobby ----------
el.ton.addEventListener('click', () => {
  tonAn = !tonAn;
  localStorage.setItem('integrale.wortschatz.ton', tonAn ? 'an' : 'aus');
  tonKnopf();
});
el.zurueck.addEventListener('click', zurLobby);
el.aufgeben.addEventListener('click', () => {
  zeigeOverlay(
    `<div class="bil-ende"><div class="titel">Aufgeben?</div><div class="text">${modus === 'bot' ? 'Das Spiel ist dann verloren.' : 'Du steigst aus, die anderen spielen weiter.'}</div><div class="knoepfe"><button type="button" class="btn gold" data-aktion="aufgeben-ok">Aufgeben</button><button type="button" class="btn" data-aktion="schliessen">Weiterspielen</button></div></div>`,
  );
});

function wahl(container, setzen) {
  container.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    for (const x of container.querySelectorAll('button')) x.classList.toggle('aktiv', x === b);
    setzen(b.dataset.wert);
  });
}
function aktivSetzen(container, wert) {
  for (const x of container.querySelectorAll('button')) x.classList.toggle('aktiv', x.dataset.wert === String(wert));
}
const einsatzLabel = () => ($('ws-einsatz-label').textContent = `Einsatz (Gewinn ×${botAnzahl + 1})`);
wahl($('ws-staerke'), (v) => (staerke = v));
wahl($('ws-einsatz'), (v) => (einsatz = Number(v)));
wahl($('ws-bots'), (v) => {
  botAnzahl = Number(v);
  einsatzLabel();
});
const namenFelder = () => {
  el.namen.querySelectorAll('input').forEach((i, k) => (i.hidden = k >= lokalAnzahl));
};
wahl($('ws-anzahl'), (v) => {
  lokalAnzahl = Number(v);
  namenFelder();
});
$('ws-start-bot').addEventListener('click', starteBot);
$('ws-start-lokal').addEventListener('click', starteLokal);
$('ws-weiter').addEventListener('click', fortsetzen);
$('ws-raum-neu').addEventListener('click', () => {
  erstellVersuche = 0;
  starteOnline(neuerCode(), true);
});
$('ws-beitreten').addEventListener('click', () => {
  const code = el.code.value.trim().toUpperCase();
  if (!codeGueltig(code)) {
    el.onlineInfo.textContent = 'Der Raumcode hat 4 Zeichen, zum Beispiel K7PX.';
    return;
  }
  starteOnline(code, false);
});
el.code.addEventListener('keydown', (e) => e.key === 'Enter' && $('ws-beitreten').click());

// Gespeicherte Einstellungen
{
  const zu = gespeichert().zuletzt;
  if (zu) {
    staerke = zu.staerke ?? staerke;
    botAnzahl = zu.botAnzahl ?? botAnzahl;
    einsatz = zu.einsatz ?? 0;
    lokalAnzahl = zu.lokalAnzahl ?? 2;
    (zu.namen ?? []).forEach((n, k) => {
      const i = el.namen.querySelectorAll('input')[k];
      if (i && n) i.value = n;
    });
  }
  aktivSetzen($('ws-staerke'), staerke);
  aktivSetzen($('ws-bots'), botAnzahl);
  aktivSetzen($('ws-einsatz'), einsatz);
  aktivSetzen($('ws-anzahl'), lokalAnzahl);
  einsatzLabel();
  namenFelder();
  fortsetzenZeigen();
}
el.nameOnline.value = (() => localStorage.getItem('integrale.wortschatz.name') ?? localStorage.getItem('integrale.schiffe.name') ?? localStorage.getItem('integrale.billard.name'))() ?? '';
nameFeldMitKonto(el.nameOnline, () => localStorage.getItem('integrale.wortschatz.name') ?? localStorage.getItem('integrale.schiffe.name') ?? localStorage.getItem('integrale.billard.name'));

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
  let gemerkt = null;
  try {
    gemerkt = JSON.parse(sessionStorage.getItem('integrale.wortschatz.raum') ?? 'null');
  } catch {
    gemerkt = null;
  }
  if (gemerkt && gemerkt.code === raumAusLink && el.nameOnline.value) {
    starteOnline(gemerkt.code, !!gemerkt.neu);
    return;
  }
  if (raumAusLink && codeGueltig(raumAusLink)) {
    el.code.value = raumAusLink;
    el.onlineInfo.textContent = el.nameOnline.value
      ? `Einladung in Raum ${raumAusLink}: „Beitreten“ drücken.`
      : 'Du wurdest eingeladen: Name eingeben und „Beitreten“ drücken.';
    el.onlinePanel.scrollIntoView({ block: 'center' });
  }
})();

// Hinweise laufen nach ein paar Sekunden ab
setInterval(() => {
  if (hinweisBis && Date.now() > hinweisBis) {
    hinweisBis = 0;
    if (!el.spiel.hidden) anzeigen();
  }
}, 500);

