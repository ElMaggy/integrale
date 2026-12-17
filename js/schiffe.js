// Schiffe versenken: Aufstellen, Schießen, Bot, zu zweit an einem Gerät und online mit Chat.
import { wallet, formatMuenzen } from './wallet.js?v=mxrj1xk0';
import { randomInt } from './rng.js?v=mxrj1xk0';
import {
  FLOTTE, GROESSE, SPALTEN, STANDARD_REGELN, felder, passt, zufallsFlotte, neuesBrett, schiessen,
  naechsterAmZug, sicht, sicherFrei, feldName, istVersenkt,
} from './schiffe-regeln.js?v=mxrj1xk0';
import { schiffSvg } from './schiffe-grafik.js?v=mxrj1xk0';
import { botSchuss } from './schiffe-bot.js?v=mxrj1xk0';
import { OnlineRaum, neuerCode, codeGueltig, onlineVerfuegbar } from './schiffe-online.js?v=mxrj1xk0';
import { Chat } from './chat.js?v=mxrj1xk0';
import { nameFeldMitKonto, NAME_MAX } from './kontoname.js?v=mxrj1xk0';

const $ = (id) => document.getElementById(id);
const el = {
  lobby: $('sv-lobby'),
  spiel: $('sv-spiel'),
  sp: [$('sv-sp0'), $('sv-sp1')],
  codeAnzeige: $('sv-code-anzeige'),
  meldung: $('sv-meldung'),
  bretter: $('sv-bretter'),
  seiteZiel: $('sv-seite-ziel'),
  titelHeim: $('sv-titel-heim'),
  dock: $('sv-dock'),
  setzenKnoepfe: $('sv-setzen-knoepfe'),
  drehen: $('sv-drehen'),
  zufall: $('sv-zufall'),
  leeren: $('sv-leeren'),
  fertig: $('sv-fertig'),
  aendern: $('sv-aendern'),
  ton: $('sv-ton'),
  aufgeben: $('sv-aufgeben'),
  zurueck: $('sv-zurueck'),
  overlay: $('sv-overlay'),
  onlinePanel: $('sv-online-panel'),
  onlineInfo: $('sv-online-info'),
  nameOnline: $('sv-name-online'),
  code: $('sv-code'),
  regelAbstand: $('sv-regel-abstand'),
  regelNochmal: $('sv-regel-nochmal'),
};

const N = GROESSE * GROESSE;
const TEXT = { wasser: 'Wasser.', treffer: 'Treffer!', versenkt: 'versenkt!' };

let modus = null; // 'bot' | 'lokal' | 'online'
let regeln = { ...STANDARD_REGELN };
let staerke = 'mittel';
let einsatz = 0;
let gesetzt = 0;
let ausgezahlt = false;

// Bot und zu zweit: das ganze Spiel liegt hier im Browser.
let spiel = null; // { phase, namen, bretter, amZug, sieger, meldung, anfang, setzer, sicht, nr }
let letzterAnfang = 1;
let botTimer = 0;
let sperre = false; // kurz nach einem Schuss (Übergabe, Antwort vom Server)

// Online
let raum = null;
let z = null; // letzter Zustand vom Server
let meinName = '';
let erstellVersuche = 0;
let letzteNr = 0;
let chat = null;

// Aufstellen der eigenen Flotte
let aufstellung = neueAufstellung();
function neueAufstellung() {
  return { plaziert: FLOTTE.map(() => null), auswahl: 0, quer: true, vorschau: null };
}

// Animationen: anim[Brettbesitzer][Feld] = { art, bis }
const anim = [new Map(), new Map()];
let overlayArt = null;

// ---------- Ton ----------
let audio = null;
let tonAn = localStorage.getItem('integrale.schiffe.ton') !== 'aus';
function tonKnopf() {
  el.ton.textContent = tonAn ? '🔊' : '🔇';
}
tonKnopf();

function rauschen(ctx, dauer) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dauer), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const q = ctx.createBufferSource();
  q.buffer = buf;
  return q;
}

function ton(art) {
  if (!tonAn) return;
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    const t = ctx.currentTime;
    const laut = ctx.createGain();
    laut.connect(ctx.destination);
    if (art === 'wasser') {
      const q = rauschen(ctx, 0.5);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1800, t);
      f.frequency.exponentialRampToValueAtTime(300, t + 0.45);
      laut.gain.setValueAtTime(0.35, t);
      q.connect(f).connect(laut);
      q.start(t);
    } else {
      const gross = art === 'versenkt';
      const q = rauschen(ctx, gross ? 1.2 : 0.6);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(gross ? 900 : 1400, t);
      f.frequency.exponentialRampToValueAtTime(80, t + (gross ? 1.1 : 0.5));
      laut.gain.setValueAtTime(gross ? 0.9 : 0.6, t);
      q.connect(f).connect(laut);
      q.start(t);
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.setValueAtTime(gross ? 90 : 130, t);
      o.frequency.exponentialRampToValueAtTime(35, t + 0.4);
      og.gain.setValueAtTime(0.5, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      o.connect(og).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.5);
    }
  } catch {
    // ohne Ton weiter
  }
}

// ---------- Bretter ----------
function baueBrett(box) {
  box.innerHTML = '';
  const brett = document.createElement('div');
  brett.className = 'sv-brett';
  const oben = document.createElement('div');
  oben.className = 'sv-spalten';
  for (const c of SPALTEN) oben.append(Object.assign(document.createElement('span'), { textContent: c }));
  const links = document.createElement('div');
  links.className = 'sv-zeilen';
  for (let i = 1; i <= GROESSE; i++) links.append(Object.assign(document.createElement('span'), { textContent: i }));
  const feld = document.createElement('div');
  feld.className = 'sv-feld';
  const schiffe = document.createElement('div');
  schiffe.className = 'sv-schiffe';
  feld.append(schiffe);
  const zellen = [];
  for (let i = 0; i < N; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sv-zelle';
    b.dataset.i = i;
    b.setAttribute('aria-label', feldName(i % GROESSE, Math.floor(i / GROESSE)));
    feld.append(b);
    zellen.push(b);
  }
  const banner = document.createElement('div');
  banner.className = 'sv-banner';
  feld.append(banner);
  brett.append(Object.assign(document.createElement('span'), { className: 'sv-ecke' }), oben, links, feld);
  box.append(brett);
  return { feld, schiffe, zellen, banner };
}

const ziel = baueBrett($('sv-brett-ziel'));
const heim = baueBrett($('sv-brett-heim'));

function schiffHtml(s, klasse) {
  const w = (s.quer ? s.laenge : 1) * 10;
  const h = (s.quer ? 1 : s.laenge) * 10;
  return `<div class="sv-schiff ${s.quer ? 'quer' : 'hoch'} ${klasse}" style="left:${s.x * 10}%;top:${s.y * 10}%;width:${w}%;height:${h}%">${schiffSvg(s.typ, s.quer)}</div>`;
}

/** Zeichnet ein Brett. schiffe: [{ ...schiff, klasse }], schuesse: Feld-Liste, besitzer: Sitz (für Animationen). */
function malen(b, { schiffe = [], schuesse = null, frei = new Set(), klickbar = false, besitzer = 0 }) {
  b.schiffe.innerHTML = schiffe.map((s) => schiffHtml(s, s.klasse ?? '')).join('');
  const jetzt = performance.now();
  const a = anim[besitzer];
  for (let i = 0; i < N; i++) {
    const s = schuesse ? schuesse[i] : 0;
    let k = 'sv-zelle';
    if (s === 1) k += ' wasser';
    else if (s === 2) k += ' treffer';
    else if (frei.has(i)) k += ' frei';
    const x = a.get(i);
    if (x && x.bis > jetzt) k += ` neu-${x.art}`;
    if (b.zellen[i].className !== k) b.zellen[i].className = k;
    b.zellen[i].disabled = klickbar ? s !== 0 || frei.has(i) : false;
  }
  b.feld.classList.toggle('klickbar', klickbar);
}

// ---------- Ansicht ----------
function aktiveRegeln() {
  return modus === 'online' ? (z?.regeln ?? regeln) : regeln;
}

/** Alles, was angezeigt wird, aus der Sicht des Spielers vor dem Bildschirm. */
function ansicht() {
  if (modus === 'online') {
    if (!z) return null;
    return { ...z, ich: z.sitz };
  }
  if (!spiel) return null;
  const ich = spiel.sicht;
  const gegner = spiel.bretter[1 - ich];
  return {
    phase: spiel.phase,
    ich,
    namen: spiel.namen,
    amZug: spiel.amZug,
    sieger: spiel.sieger,
    meldung: spiel.meldung,
    online: [true, true],
    bereit: [!!spiel.bretter[0], !!spiel.bretter[1]],
    eigen: spiel.phase === 'setzen' && modus === 'lokal' ? null : spiel.bretter[ich],
    gegner: gegner && spiel.phase !== 'setzen' ? sicht(gegner, spiel.phase === 'ende') : null,
    revanche: [false, false],
  };
}

function binDran(v = ansicht()) {
  if (!v || v.phase !== 'spiel' || v.amZug !== v.ich || sperre || overlayArt === 'decke') return false;
  if (modus === 'online' && !v.online[1 - v.ich]) return false;
  return true;
}

function amAufstellen(v) {
  return v && v.phase === 'setzen' && !v.eigen;
}

function anzeigen() {
  const v = ansicht();
  if (!v) return;
  const gegnerSitz = 1 - v.ich;

  // Spielerkarten: links ich, rechts der Gegner
  [v.ich, gegnerSitz].forEach((sitz, pos) => {
    const k = el.sp[pos];
    let name = v.namen[sitz] || 'Warte auf Mitspieler …';
    if (modus === 'online' && sitz === v.ich) name += ' (du)';
    k.querySelector('.bil-name').textContent = name;
    let status = '';
    if (modus === 'online' && v.namen[sitz] && !v.online[sitz]) status = 'offline';
    else if (v.phase === 'setzen') status = v.bereit[sitz] ? 'bereit' : 'stellt auf …';
    else if (v.phase === 'spiel' && v.amZug === sitz) status = 'am Zug';
    else if (v.phase === 'ende' && v.sieger === sitz) status = 'Sieger';
    k.querySelector('.bil-gruppe').textContent = status;
    k.classList.toggle('aktiv', v.phase === 'spiel' && v.amZug === sitz);
    k.classList.toggle('sieger', v.phase === 'ende' && v.sieger === sitz);
    // kleine Flottenübersicht
    let versenkt = FLOTTE.map(() => false);
    if (sitz === v.ich && v.eigen) versenkt = v.eigen.schiffe.map((_, i) => istVersenkt(v.eigen, i));
    if (sitz === gegnerSitz && v.gegner) versenkt = v.gegner.versenkt.map((s) => !!(s && s.versenkt));
    k.querySelector('.sv-flotte-mini').innerHTML =
      v.phase === 'setzen' ? '' : FLOTTE.map((t, i) => `<span class="sv-mini${versenkt[i] ? ' weg' : ''}" style="--l:${t.laenge}" title="${t.name}${versenkt[i] ? ' (versenkt)' : ''}"></span>`).join('');
  });

  // Meldung
  let text = v.meldung || '';
  let klasse = '';
  if (modus === 'online' && v.namen[gegnerSitz] && !v.online[gegnerSitz] && v.phase !== 'ende') {
    text = `${v.namen[gegnerSitz]} ist nicht verbunden. Warte …`;
    klasse = 'fehler';
  } else if (amAufstellen(v)) {
    const fehlt = aufstellung.plaziert.filter((s) => !s).length;
    text = fehlt ? `Stell deine Flotte auf: noch ${fehlt} ${fehlt === 1 ? 'Schiff' : 'Schiffe'}.` : 'Alles aufgestellt. Tippe auf „Fertig“.';
    if (modus === 'lokal') text = `${v.namen[v.ich]}: ${text}`;
  } else if (v.phase === 'setzen') {
    text = `Warte, bis ${v.namen[gegnerSitz] || 'dein Gegner'} die Flotte aufgestellt hat …`;
  } else if (v.phase === 'spiel') {
    const zug = v.amZug === v.ich ? (modus === 'lokal' ? `${v.namen[v.ich]}, du bist dran: Ziel wählen.` : 'Du bist dran: Ziel wählen.') : `${v.namen[v.amZug]} zielt …`;
    text = text ? `${text} ${zug}` : zug;
    if (v.amZug === v.ich) klasse = 'gewinn';
  } else if (v.phase === 'ende' && modus === 'online' && v.revanche[gegnerSitz] && !v.revanche[v.ich]) {
    text = `${v.namen[gegnerSitz]} möchte eine Revanche.`;
  }
  el.meldung.textContent = text;
  el.meldung.className = `bj-meldung bil-meldung ${klasse}`;

  // Bretter
  const setzen = amAufstellen(v);
  const warten = v.phase === 'setzen' && !setzen;
  el.bretter.classList.toggle('aufstellen', setzen || warten);
  el.seiteZiel.hidden = setzen || warten;
  el.titelHeim.textContent = modus === 'lokal' ? `Flotte von ${v.namen[v.ich]}` : 'Deine Flotte';

  if (setzen) {
    const r = aktiveRegeln();
    const schiffe = [];
    aufstellung.plaziert.forEach((s, i) => s && schiffe.push({ ...s, typ: i, klasse: `gesetzt${i === aufstellung.auswahl ? ' gewaehlt' : ''}` }));
    const k = kandidat();
    if (k) {
      const andere = aufstellung.plaziert.filter((s, i) => s && i !== aufstellung.auswahl);
      schiffe.push({ ...k, typ: aufstellung.auswahl, klasse: passt(k, andere, r.abstand) ? 'vorschau' : 'vorschau nein' });
    }
    malen(heim, { schiffe, besitzer: v.ich });
    heim.feld.classList.add('setzbar');
  } else {
    heim.feld.classList.remove('setzbar');
    const schiffe = v.eigen ? v.eigen.schiffe.map((s, i) => ({ ...s, typ: i, klasse: istVersenkt(v.eigen, i) ? 'versenkt' : '' })) : [];
    malen(heim, { schiffe, schuesse: v.eigen?.schuesse, besitzer: v.ich });
  }
  if (v.gegner) {
    const schiffe = v.gegner.versenkt.map((s, i) => s && { ...s, typ: i }).filter(Boolean).map((s) => ({ ...s, klasse: s.versenkt ? 'versenkt' : 'aufgedeckt' }));
    malen(ziel, {
      schiffe,
      schuesse: v.gegner.schuesse,
      frei: v.phase === 'spiel' ? sicherFrei(v.gegner, aktiveRegeln()) : new Set(),
      klickbar: binDran(v),
      besitzer: gegnerSitz,
    });
  }
  el.seiteZiel.classList.toggle('dran', binDran(v));

  // Dock und Knöpfe
  el.dock.hidden = !setzen;
  if (setzen) dockMalen();
  el.drehen.hidden = el.zufall.hidden = el.leeren.hidden = el.fertig.hidden = !setzen;
  el.fertig.disabled = aufstellung.plaziert.some((s) => !s);
  el.aendern.hidden = !(warten && modus === 'online');
  el.setzenKnoepfe.hidden = !setzen && !(warten && modus === 'online');
  el.aufgeben.disabled = !(v.phase === 'spiel' || (v.phase === 'setzen' && modus !== 'online')) || (modus === 'online' && !v.online[gegnerSitz]);
  if (modus === 'online' && v.phase === 'setzen' && v.namen[gegnerSitz]) el.aufgeben.disabled = false;
}

function dockMalen() {
  el.dock.innerHTML = FLOTTE.map((t, i) => {
    const k = ['sv-dock-schiff'];
    if (aufstellung.plaziert[i]) k.push('gesetzt');
    if (i === aufstellung.auswahl) k.push('gewaehlt');
    return `<button type="button" class="${k.join(' ')}" data-i="${i}"><span class="sv-dock-rumpf" style="--l:${t.laenge}">${schiffSvg(i, true)}</span><span class="sv-dock-name">${t.name} (${t.laenge})</span></button>`;
  }).join('');
}

// ---------- Aufstellen ----------
function kandidat(anker = aufstellung.vorschau) {
  if (aufstellung.auswahl === null || anker === null) return null;
  const L = FLOTTE[aufstellung.auswahl].laenge;
  let x = anker % GROESSE;
  let y = Math.floor(anker / GROESSE);
  if (aufstellung.quer) x = Math.min(x, GROESSE - L);
  else y = Math.min(y, GROESSE - L);
  return { x, y, laenge: L, quer: aufstellung.quer };
}

function naechsteFreie() {
  const i = aufstellung.plaziert.findIndex((s) => !s);
  return i < 0 ? null : i;
}

function setzenKlick(i) {
  const r = aktiveRegeln();
  const k = kandidat(i);
  if (k) {
    const andere = aufstellung.plaziert.filter((s, j) => s && j !== aufstellung.auswahl);
    if (passt(k, andere, r.abstand)) {
      aufstellung.plaziert[aufstellung.auswahl] = k;
      aufstellung.auswahl = naechsteFreie();
      aufstellung.vorschau = null;
      ton('wasser');
      anzeigen();
      return;
    }
  }
  // Auf ein gesetztes Schiff getippt: wieder hochnehmen
  const x = i % GROESSE;
  const y = Math.floor(i / GROESSE);
  const j = aufstellung.plaziert.findIndex((s) => s && felder(s).some(([fx, fy]) => fx === x && fy === y));
  if (j >= 0) {
    aufstellung.quer = aufstellung.plaziert[j].quer;
    aufstellung.plaziert[j] = null;
    aufstellung.auswahl = j;
    aufstellung.vorschau = i;
    anzeigen();
    return;
  }
  if (k) hinweis(r.abstand ? 'Passt hier nicht: Schiffe dürfen sich nicht berühren.' : 'Passt hier nicht.');
}

function hinweis(text) {
  el.meldung.textContent = text;
  el.meldung.className = 'bj-meldung bil-meldung fehler';
}

function drehen() {
  aufstellung.quer = !aufstellung.quer;
  anzeigen();
}

heim.feld.addEventListener('click', (e) => {
  const b = e.target.closest('.sv-zelle');
  if (!b || !amAufstellen(ansicht())) return;
  setzenKlick(Number(b.dataset.i));
});
heim.feld.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const b = e.target.closest('.sv-zelle');
  if (!b || !amAufstellen(ansicht())) return;
  const i = Number(b.dataset.i);
  if (aufstellung.vorschau !== i) {
    aufstellung.vorschau = i;
    anzeigen();
  }
});
heim.feld.addEventListener('pointerleave', () => {
  if (aufstellung.vorschau === null) return;
  aufstellung.vorschau = null;
  if (amAufstellen(ansicht())) anzeigen();
});
heim.feld.addEventListener('contextmenu', (e) => {
  if (!amAufstellen(ansicht())) return;
  e.preventDefault();
  drehen();
});
el.dock.addEventListener('click', (e) => {
  const b = e.target.closest('[data-i]');
  if (!b) return;
  const i = Number(b.dataset.i);
  if (aufstellung.auswahl === i) return drehen();
  if (aufstellung.plaziert[i]) {
    aufstellung.quer = aufstellung.plaziert[i].quer;
    aufstellung.plaziert[i] = null;
  }
  aufstellung.auswahl = i;
  anzeigen();
});
el.drehen.addEventListener('click', drehen);
el.zufall.addEventListener('click', () => {
  aufstellung.plaziert = zufallsFlotte(randomInt, aktiveRegeln().abstand);
  aufstellung.auswahl = null;
  aufstellung.vorschau = null;
  anzeigen();
});
el.leeren.addEventListener('click', () => {
  aufstellung = { ...neueAufstellung(), quer: aufstellung.quer };
  anzeigen();
});
el.fertig.addEventListener('click', fertigSetzen);
el.aendern.addEventListener('click', () => raum?.senden({ t: 'flotteAendern' }));
document.addEventListener('keydown', (e) => {
  if ((e.key === 'r' || e.key === 'R') && !e.target.closest('input, textarea') && amAufstellen(ansicht())) drehen();
});

function fertigSetzen() {
  if (aufstellung.plaziert.some((s) => !s)) return;
  const schiffe = aufstellung.plaziert.map((s) => ({ ...s }));
  if (modus === 'online') {
    raum.senden({ t: 'flotte', schiffe });
    return;
  }
  if (modus === 'bot') {
    spiel.bretter[0] = neuesBrett(schiffe);
    spiel.bretter[1] = neuesBrett(zufallsFlotte(randomInt, regeln.abstand));
    schlachtBeginnt();
    return;
  }
  // zu zweit
  spiel.bretter[spiel.setzer] = neuesBrett(schiffe);
  aufstellung = neueAufstellung();
  if (spiel.setzer === 0) {
    spiel.setzer = 1;
    decke(`Gib das Gerät an <strong>${esc(spiel.namen[1])}</strong>.`, `${spiel.namen[0]} hat die Flotte aufgestellt. Jetzt ist ${spiel.namen[1]} dran, ohne zu schauen!`, () => {
      spiel.sicht = 1;
    });
  } else {
    schlachtBeginnt();
  }
}

function schlachtBeginnt() {
  spiel.phase = 'spiel';
  spiel.amZug = spiel.anfang;
  const wer = modus === 'bot' ? (spiel.anfang === 0 ? 'Du schießt' : 'Der Bot schießt') : `${spiel.namen[spiel.anfang]} schießt`;
  spiel.meldung = `Die Schlacht beginnt. ${wer} zuerst.`;
  if (modus === 'lokal') {
    decke(`<strong>${esc(spiel.namen[spiel.anfang])}</strong> beginnt.`, 'Gib das Gerät weiter.', () => {
      spiel.sicht = spiel.anfang;
    });
    return;
  }
  anzeigen();
  if (spiel.amZug === 1) botPlanen();
}

// ---------- Schießen ----------
ziel.feld.addEventListener('click', (e) => {
  const b = e.target.closest('.sv-zelle');
  const v = ansicht();
  if (!b || !binDran(v)) return;
  const i = Number(b.dataset.i);
  if (v.gegner.schuesse[i] !== 0) return;
  const x = i % GROESSE;
  const y = Math.floor(i / GROESSE);
  if (modus === 'online') {
    sperre = true;
    anzeigen();
    raum.senden({ t: 'schuss', x, y });
    setTimeout(() => {
      // Falls die Antwort ausbleibt, wieder freigeben
      if (sperre) {
        sperre = false;
        anzeigen();
      }
    }, 4000);
    return;
  }
  schussLokal(v.ich, x, y);
});

function wirkung(besitzer, x, y, ergebnis, schiffName) {
  const art = ergebnis === 'wasser' ? 'wasser' : ergebnis === 'versenkt' ? 'versenkt' : 'treffer';
  anim[besitzer].set(y * GROESSE + x, { art, bis: performance.now() + 1200 });
  ton(art);
  if (ergebnis === 'versenkt') {
    const v = ansicht();
    const b = v && besitzer === v.ich ? heim : ziel;
    b.banner.textContent = `${schiffName ?? 'Schiff'} versenkt!`;
    b.banner.classList.remove('zeigen');
    void b.banner.offsetWidth;
    b.banner.classList.add('zeigen');
  }
  setTimeout(anzeigen, 1250);
}

function schussLokal(von, x, y) {
  const r = schiessen(spiel.bretter[1 - von], x, y);
  if (r.ergebnis === 'ungueltig') return;
  const schiffName = r.schiff !== undefined ? FLOTTE[r.schiff].name : '';
  const wer = modus === 'bot' ? (von === 0 ? 'Du' : 'Bot') : spiel.namen[von];
  const feld = feldName(x, y);
  spiel.meldung = r.ergebnis === 'versenkt' ? `${wer}: ${feld} ${schiffName} versenkt!` : `${wer}: ${feld} ${TEXT[r.ergebnis]}`;
  wirkung(1 - von, x, y, r.ergebnis, schiffName);
  if (r.ende) {
    spiel.phase = 'ende';
    spiel.sieger = von;
    spiel.meldung = modus === 'bot' ? (von === 0 ? 'Du hast die ganze Flotte versenkt!' : 'Der Bot hat deine Flotte versenkt.') : `${spiel.namen[von]} hat die ganze Flotte versenkt!`;
    sperre = true;
    anzeigen();
    setTimeout(() => {
      sperre = false;
      ende();
    }, 1300);
    return;
  }
  const alt = spiel.amZug;
  spiel.amZug = naechsterAmZug(alt, r.ergebnis, regeln);
  if (modus === 'bot') {
    anzeigen();
    if (spiel.amZug === 1) botPlanen();
    return;
  }
  if (spiel.amZug !== alt) {
    // Zu zweit: kurz das Ergebnis zeigen, dann das Gerät weitergeben
    sperre = true;
    anzeigen();
    setTimeout(() => {
      sperre = false;
      if (modus !== 'lokal' || !spiel || spiel.phase !== 'spiel') return;
      decke(`Gib das Gerät an <strong>${esc(spiel.namen[spiel.amZug])}</strong>.`, spiel.meldung, () => {
        spiel.sicht = spiel.amZug;
      });
    }, 1400);
  } else anzeigen();
}

function botPlanen() {
  clearTimeout(botTimer);
  botTimer = setTimeout(() => {
    if (modus !== 'bot' || !spiel || spiel.phase !== 'spiel' || spiel.amZug !== 1) return;
    const s = botSchuss(sicht(spiel.bretter[0]), regeln, staerke, randomInt);
    if (s) schussLokal(1, s.x, s.y);
  }, 650 + randomInt(600));
}

// ---------- Overlays ----------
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

/** Zu zweit: Bildschirm verdecken, bis der nächste Spieler bereit ist. */
let nachDecke = null;
function decke(titelHtml, text, danach) {
  nachDecke = danach;
  zeigeOverlay(`
    <div class="bil-ende">
      <div class="sv-decke-symbol">⚓</div>
      <div class="titel sv-decke-titel">${titelHtml}</div>
      <div class="text">${esc(text)}</div>
      <div class="knoepfe"><button type="button" class="btn gold" data-aktion="weiter">Bereit</button></div>
    </div>`, 'decke');
}

function ende() {
  const v = ansicht();
  if (!v) return;
  let titel;
  let klasse;
  let zusatz = '';
  if (modus === 'bot') {
    if (v.sieger === 0) {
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
    titel = v.sieger === v.ich ? 'Du gewinnst!' : `${v.namen[v.sieger]} gewinnt.`;
    klasse = v.sieger === v.ich ? 'gewinn' : 'verlust';
  } else {
    titel = `${v.namen[v.sieger]} gewinnt!`;
    klasse = 'gewinn';
    spiel.sicht = v.sieger;
  }
  const knopf = modus === 'online' ? 'Revanche' : 'Nochmal';
  zeigeOverlay(`
    <div class="bil-ende ${klasse}">
      <div class="titel">${esc(titel)}</div>
      <div class="text">${esc(v.meldung)}</div>
      ${zusatz ? `<div class="zusatz">${esc(zusatz)}</div>` : ''}
      <div class="knoepfe">
        <button type="button" class="btn gold" data-aktion="nochmal">${knopf}</button>
        <button type="button" class="btn" data-aktion="ansehen">Bretter ansehen</button>
        <button type="button" class="btn" data-aktion="menue">Menü</button>
      </div>
    </div>`, 'ende');
  anzeigen();
}

function nochmal() {
  if (modus === 'bot') starteBot();
  else if (modus === 'lokal') starteLokal();
  else if (modus === 'online') {
    raum.senden({ t: 'revanche' });
    zeigeOverlay(`<div class="bil-ende"><div class="text">Revanche angefragt. Warte auf ${esc(z?.namen[1 - z.sitz] || 'deinen Gegner')} …</div><div class="knoepfe"><button type="button" class="btn" data-aktion="menue">Menü</button></div></div>`, 'revanche');
  }
}

el.overlay.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-aktion]');
  if (!b) return;
  const a = b.dataset.aktion;
  if (a === 'menue') zurLobby();
  if (a === 'nochmal') nochmal();
  if (a === 'ansehen') {
    overlayWeg();
    zeigeNochmalLeiste();
  }
  if (a === 'weiter') {
    const f = nachDecke;
    nachDecke = null;
    overlayWeg();
    f?.();
    anzeigen();
  }
  if (a === 'kopieren') {
    try {
      await navigator.clipboard.writeText(b.dataset.link);
      b.textContent = 'Kopiert!';
    } catch {
      b.textContent = 'Bitte von Hand kopieren';
    }
  }
});

/** Nach „Bretter ansehen“: Knopf für die nächste Partie in der Meldungszeile. */
function zeigeNochmalLeiste() {
  anzeigen();
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'btn gold klein sv-nochmal';
  knopf.textContent = modus === 'online' ? 'Revanche' : 'Nochmal';
  knopf.addEventListener('click', nochmal);
  el.meldung.append(' ', knopf);
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// ---------- Start der Modi ----------
function zeigeSpiel() {
  el.lobby.hidden = true;
  el.spiel.hidden = false;
  overlayWeg();
  window.scrollTo(0, 0);
}

function grundstellung() {
  clearTimeout(botTimer);
  sperre = false;
  anim[0].clear();
  anim[1].clear();
  aufstellung = neueAufstellung();
  nachDecke = null;
}

function zurLobby() {
  if (raum) {
    raum.schliessen();
    raum = null;
  }
  chat?.entfernen();
  chat = null;
  grundstellung();
  spiel = null;
  z = null;
  modus = null;
  el.codeAnzeige.hidden = true;
  overlayWeg();
  el.spiel.hidden = true;
  el.lobby.hidden = false;
  history.replaceState(null, '', location.pathname);
  sessionStorage.removeItem('integrale.schiffe.raum');
}

function regelnLesen() {
  regeln = { abstand: el.regelAbstand.checked, nochmal: el.regelNochmal.checked };
  localStorage.setItem('integrale.schiffe.regeln', JSON.stringify(regeln));
}

function neuesLokalesSpiel(namen) {
  letzterAnfang = 1 - letzterAnfang;
  spiel = { phase: 'setzen', namen, bretter: [null, null], amZug: 0, sieger: null, meldung: '', anfang: letzterAnfang, setzer: 0, sicht: 0 };
}

function starteBot() {
  grundstellung();
  regelnLesen();
  modus = 'bot';
  if (einsatz > 0 && !wallet.take(einsatz)) {
    zeigeSpiel();
    zeigeOverlay(`<div class="bil-ende verlust"><div class="titel">Zu wenig Guthaben</div><div class="text">Für ${formatMuenzen(einsatz)} Chips reicht dein Guthaben nicht. Wähle einen kleineren Einsatz oder fülle oben auf.</div><div class="knoepfe"><button type="button" class="btn" data-aktion="menue">Menü</button></div></div>`);
    return;
  }
  gesetzt = einsatz;
  ausgezahlt = false;
  const name = { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' }[staerke];
  neuesLokalesSpiel(['Du', `Bot (${name})`]);
  zeigeSpiel();
  anzeigen();
}

function starteLokal() {
  grundstellung();
  regelnLesen();
  modus = 'lokal';
  gesetzt = 0;
  const n1 = $('sv-name1').value.trim() || 'Spieler 1';
  const n2 = $('sv-name2').value.trim() || 'Spieler 2';
  neuesLokalesSpiel([n1, n2]);
  zeigeSpiel();
  decke(`<strong>${esc(n1)}</strong> stellt zuerst auf.`, `${n2} schaut bitte weg.`, () => {
    spiel.sicht = 0;
  });
}

// ---------- Online ----------
function starteOnline(code, neu) {
  meinName = el.nameOnline.value.trim().slice(0, NAME_MAX);
  if (!meinName) {
    el.onlineInfo.textContent = 'Bitte gib zuerst deinen Namen ein.';
    el.nameOnline.focus();
    return;
  }
  if (!el.nameOnline.readOnly) localStorage.setItem('integrale.schiffe.name', meinName); // Kontoname nicht als eigenen Namen merken
  regelnLesen();
  grundstellung();
  modus = 'online';
  z = null;
  letzteNr = 0;
  if (raum) raum.schliessen();
  raum = new OnlineRaum(code, meinName, neu, regeln, { nachricht: onlineNachricht, status: onlineStatus });
  chat?.entfernen();
  chat = new Chat({
    senden: (text) => raum?.senden({ t: 'chat', text }),
    loeschen: (id) => raum?.senden({ t: 'chatLoeschen', id }),
  }).einhaengen();
  history.replaceState(null, '', `${location.pathname}?raum=${code}`);
  sessionStorage.setItem('integrale.schiffe.raum', JSON.stringify({ code, neu }));
  el.codeAnzeige.textContent = `Raum ${code}`;
  el.codeAnzeige.hidden = false;
  zeigeSpiel();
  el.meldung.textContent = 'Verbinde …';
  el.meldung.className = 'bj-meldung bil-meldung';
  el.bretter.classList.add('aufstellen');
  el.seiteZiel.hidden = true;
  el.dock.hidden = true;
  el.setzenKnoepfe.hidden = true;
}

function warteAnzeige() {
  const link = `${location.origin}${location.pathname}?raum=${raum.code}`;
  const r = z?.regeln ?? regeln;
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
      <div class="text klein">Regeln: ${r.abstand ? 'Schiffe berühren sich nicht' : 'Schiffe dürfen sich berühren'}, ${r.nochmal ? 'nach Treffer nochmal' : 'immer abwechselnd'}.</div>
      <div class="text klein">Warte auf Mitspieler …</div>
    </div>`, 'warten');
}

function onlineStatus(text, verbunden) {
  if (!verbunden) {
    el.meldung.textContent = text;
    el.meldung.className = 'bj-meldung bil-meldung fehler';
  } else if (z) anzeigen();
}

function chatNachricht(n) {
  return { id: n.id, von: n.name, text: n.text, zeit: n.zeit, eigen: n.sitz === z?.sitz };
}

function zustand(neu) {
  const alt = z;
  z = neu;
  sperre = false;
  if (neu.letzter && neu.letzter.nr !== letzteNr) {
    letzteNr = neu.letzter.nr;
    if (alt) {
      const l = neu.letzter;
      wirkung(1 - l.von, l.x, l.y, l.ergebnis, l.schiff);
    }
  }
  if (neu.phase === 'setzen') {
    if (!alt || alt.phase !== 'setzen') {
      aufstellung = neueAufstellung();
      anim[0].clear();
      anim[1].clear();
    }
    // „Aufstellung ändern“: die alte Aufstellung wieder zum Verschieben hernehmen
    if (!neu.eigen && alt?.phase === 'setzen' && alt.eigen) {
      aufstellung = { ...neueAufstellung(), plaziert: alt.eigen.schiffe.map((s) => ({ ...s })), auswahl: null };
    }
  }
  if (neu.phase === 'warten') warteAnzeige();
  else if (overlayArt === 'warten') overlayWeg();
  if (neu.phase !== 'ende' && (overlayArt === 'ende' || overlayArt === 'revanche')) overlayWeg();
  if (neu.phase === 'ende' && alt?.phase !== 'ende') {
    if (alt) setTimeout(() => z?.phase === 'ende' && ende(), 1300);
    else ende();
  }
  anzeigen();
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

// ---------- Knöpfe ----------
el.ton.addEventListener('click', () => {
  tonAn = !tonAn;
  localStorage.setItem('integrale.schiffe.ton', tonAn ? 'an' : 'aus');
  tonKnopf();
});
el.zurueck.addEventListener('click', zurLobby);
el.aufgeben.addEventListener('click', () => {
  if (modus === 'online') {
    raum.senden({ t: 'aufgeben' });
    return;
  }
  if (!spiel || spiel.phase === 'ende') return;
  clearTimeout(botTimer);
  const gibtAuf = modus === 'bot' ? 0 : spiel.sicht;
  spiel.phase = 'ende';
  spiel.sieger = 1 - gibtAuf;
  spiel.meldung = modus === 'bot' ? 'Du gibst auf.' : `${spiel.namen[gibtAuf]} gibt auf.`;
  // damit die Bretter aufgedeckt werden können, braucht es beide Flotten
  for (let i = 0; i < 2; i++) spiel.bretter[i] ??= neuesBrett(zufallsFlotte(randomInt, regeln.abstand));
  ende();
});

function auswahl(container, setzen) {
  container.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    for (const x of container.querySelectorAll('button')) x.classList.toggle('aktiv', x === b);
    setzen(b.dataset.wert);
  });
}
auswahl($('sv-staerke'), (v) => (staerke = v));
auswahl($('sv-einsatz'), (v) => (einsatz = Number(v)));
$('sv-start-bot').addEventListener('click', starteBot);
$('sv-start-lokal').addEventListener('click', starteLokal);
$('sv-raum-neu').addEventListener('click', () => {
  erstellVersuche = 0;
  starteOnline(neuerCode(), true);
});
$('sv-beitreten').addEventListener('click', () => {
  const code = el.code.value.trim().toUpperCase();
  if (!codeGueltig(code)) {
    el.onlineInfo.textContent = 'Der Raumcode hat 4 Zeichen, zum Beispiel K7PX.';
    return;
  }
  starteOnline(code, false);
});
el.code.addEventListener('keydown', (e) => e.key === 'Enter' && $('sv-beitreten').click());

// gespeicherte Einstellungen
try {
  const r = JSON.parse(localStorage.getItem('integrale.schiffe.regeln') ?? 'null');
  if (r) {
    el.regelAbstand.checked = r.abstand !== false;
    el.regelNochmal.checked = r.nochmal !== false;
  }
} catch {
  // Standard
}
el.nameOnline.value = (() => localStorage.getItem('integrale.schiffe.name') ?? localStorage.getItem('integrale.billard.name'))() ?? '';
nameFeldMitKonto(el.nameOnline, () => localStorage.getItem('integrale.schiffe.name') ?? localStorage.getItem('integrale.billard.name'));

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
    gemerkt = JSON.parse(sessionStorage.getItem('integrale.schiffe.raum') ?? 'null');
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
