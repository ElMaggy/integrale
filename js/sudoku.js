// Sudoku: Seite, Eingabe, Notizen, Rückgängig, Prüfen, Hinweise, Speichern.
import { VARIANTEN, STUFEN, variante, modell, konflikte, zeichen, erzeugen, setzeZufall, rasterMasse, hinweisFinden } from './sudoku-logic.js?v=mxrj1xk0';
import { zeichneBrett, S } from './sudoku-zeichnen.js?v=mxrj1xk0';
import { ANLEITUNG } from './sudoku-anleitung.js?v=mxrj1xk0';
import { randomInt } from './rng.js?v=mxrj1xk0';
import { OnlineRaum, neuerCode, codeGueltig, onlineVerfuegbar } from './sudoku-online.js?v=mxrj1xk0';
import { Chat } from './chat.js?v=mxrj1xk0';
import { nameFeldMitKonto, NAME_MAX } from './kontoname.js?v=mxrj1xk0';

setzeZufall(randomInt);

const KEY = 'integrale.sudoku';
const $ = (id) => document.getElementById(id);
const el = {
  brett: $('su-brett'), laden: $('su-laden'), geloest: $('su-geloest'), geloestText: $('su-geloest-text'),
  nochmal: $('su-nochmal'), neu: $('su-neu'), name: $('su-name'), stufe: $('su-stufe'), zeit: $('su-zeit'),
  meldung: $('su-meldung'), ziffern: $('su-ziffern'),
  undo: $('su-undo'), radieren: $('su-radieren'), notiz: $('su-notiz'), notizAn: $('su-notiz-an'), pruefen: $('su-pruefen'), hinweis: $('su-hinweis'),
  anlName: $('anl-name'), anlGrund: $('anl-grund'), anlSonder: $('anl-sonder'), anlBild: $('anl-bild'), anlText: $('anl-text'),
  stGeloest: $('st-geloest'), stBest: $('st-best'), stHinweise: $('st-hinweise'),
  auswahl: $('su-auswahl'), varianten: $('su-varianten'), stufen: $('su-stufen'), vorschau: $('su-vorschau'),
  start: $('su-start'), abbrechen: $('su-abbrechen'),
  tabs: $('su-tabs'), onlineWahl: $('su-online-wahl'), spielart: $('su-spielart'), nameZeile: $('su-name-zeile'),
  beitretenZeile: $('su-beitreten-zeile'), nameEingabe: $('su-name-eingabe'), code: $('su-code'), beitreten: $('su-beitreten'),
  onlineInfo: $('su-online-info'), titel: $('su-auswahl-titel'),
  online: $('su-online'), raumcode: $('su-raumcode'), spieler: $('su-spieler'), aufgeben: $('su-aufgeben'), verlassen: $('su-verlassen'),
  overlay: $('su-overlay'),
};

// ---------- Speicherstand ----------
function laden() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return s && typeof s === 'object' ? s : {};
  } catch {
    return {};
  }
}
const stand = Object.assign({ wahl: { v: 'klassisch', s: 'leicht' }, statistik: {}, spiel: null }, laden());
if (!VARIANTEN.some((v) => v.id === stand.wahl.v)) stand.wahl.v = 'klassisch';
if (!STUFEN.some((s) => s.id === stand.wahl.s)) stand.wahl.s = 'leicht';

function gueltigesSpiel(s) {
  if (!s || !s.p || !Array.isArray(s.werte) || !Array.isArray(s.p.loesung)) return false;
  const v = VARIANTEN.find((x) => x.id === s.p.v);
  if (!v) return false;
  const { rows, cols } = rasterMasse(v);
  return s.p.loesung.length === rows * cols && s.werte.length === rows * cols;
}
let spiel = gueltigesSpiel(stand.spiel) ? stand.spiel : null;
let m = spiel ? modell(spiel.p) : null;
/** 'solo' oder 'online'. Das Einzelspiel bleibt beim Online-Spielen gespeichert. */
let modus = 'solo';
let soloSpiel = spiel;
const speichern = () => {
  if (modus === 'solo') soloSpiel = spiel;
  stand.spiel = soloSpiel;
  try { localStorage.setItem(KEY, JSON.stringify(stand)); } catch { /* voll */ }
};

// ---------- Zustand der Oberfläche ----------
let auswahl = -1;
let notizModus = false;
let falsch = new Set();
let hinweisZelle = -1;
let laedt = false;

const istVorgabe = (i) => !!spiel.p.vorgaben[i];
const aktiv = (i) => spiel.p.regionen[i] >= 0;

function zeitText(sek) {
  const h = Math.floor(sek / 3600), mi = Math.floor((sek % 3600) / 60), s = sek % 60;
  return (h ? `${h}:${String(mi).padStart(2, '0')}` : `${mi}`) + ':' + String(s).padStart(2, '0');
}

function meldung(text, art = '') {
  el.meldung.textContent = text;
  el.meldung.className = 'su-meldung' + (art ? ' ' + art : '');
}

// ---------- Darstellung ----------
function zeichnen() {
  if (!spiel) { el.brett.innerHTML = ''; return; }
  const nahe = auswahl >= 0 ? m.peers[auswahl] : [];
  el.brett.innerHTML = zeichneBrett(spiel.p, {
    werte: spiel.werte, notizen: spiel.notizen, auswahl, nahe,
    konflikt: konflikte(spiel.p, spiel.werte), falsch, hinweis: hinweisZelle, partner: partnerZellen(),
  });
  const v = variante(spiel.p.v);
  document.body.dataset.groesse = v.samurai ? 'samurai' : v.n;
  zifferKnoepfe();
}

function zifferKnoepfe() {
  const n = m.n;
  const anzahl = new Array(n + 1).fill(0);
  for (const i of m.aktiv) if (spiel.werte[i]) anzahl[spiel.werte[i]]++;
  // Wie oft kommt jede Ziffer insgesamt vor (Samurai: nicht n-mal, sondern je nach Gitter)
  // Jede Ziffer kommt gleich oft vor (auch beim Samurai: 41-mal)
  const soll = new Array(n + 1).fill(m.aktiv.length / n);
  if (el.ziffern.childElementCount !== n) {
    el.ziffern.dataset.n = n;
    el.ziffern.innerHTML = Array.from({ length: n }, (_, k) =>
      `<button type="button" class="su-ziffer-knopf" data-w="${k + 1}"><span>${zeichen(k + 1)}</span><small></small></button>`).join('');
  }
  const selW = auswahl >= 0 ? spiel.werte[auswahl] : 0;
  for (const b of el.ziffern.children) {
    const w = +b.dataset.w;
    const rest = soll[w] - anzahl[w];
    b.querySelector('small').textContent = rest > 0 ? rest : '';
    b.classList.toggle('fertig', rest <= 0);
    b.classList.toggle('gleich', selW === w);
    const notiert = notizModus && auswahl >= 0 && !spiel.werte[auswahl] && (spiel.notizen[auswahl] & (1 << w));
    b.classList.toggle('notiert', !!notiert);
  }
}

function anleitungZeigen(vid) {
  const v = variante(vid);
  const a = ANLEITUNG[vid];
  el.anlName.textContent = v.name;
  el.anlGrund.textContent = a.grund;
  el.anlSonder.innerHTML = `<strong>${vid === 'klassisch' ? 'Tipp' : 'Sonderregel'}:</strong> `;
  el.anlSonder.append(a.sonder);
  el.anlBild.innerHTML = a.beispiel ? a.beispiel() : '';
  el.anlBild.dataset.v = vid;
  el.anlText.textContent = a.text;
}

function kopfZeigen() {
  if (!spiel) return;
  const v = variante(spiel.p.v);
  el.name.textContent = v.name;
  el.stufe.textContent = (STUFEN.find((s) => s.id === spiel.p.s) || STUFEN[0]).name;
  el.zeit.textContent = zeitText(spiel.zeit);
  anleitungZeigen(v.id);
  statistikZeigen();
}

function statistikZeigen() {
  const st = stand.statistik[`${spiel.p.v}.${spiel.p.s}`] || {};
  el.stGeloest.textContent = st.geloest || 0;
  el.stBest.textContent = st.best ? zeitText(st.best) : '–';
  el.stHinweise.textContent = spiel.hinweise || 0;
}

// ---------- Eingabe ----------
function aenderung(zellen) {
  // zellen: Liste von Indizes, deren alter Zustand für Rückgängig gemerkt wird
  return zellen.map((i) => [i, spiel.werte[i], spiel.notizen[i]]);
}
function schritt(alt) {
  if (!alt.length) return;
  spiel.undo.push(alt);
  if (spiel.undo.length > 300) spiel.undo.shift();
}

function eingeben(w) {
  if (!spiel || spiel.fertig || laedt) return;
  const vorher = spiel.werte.slice();
  if (auswahl < 0) { meldung('Wähle zuerst ein Feld aus.'); return; }
  const i = auswahl;
  if (istVorgabe(i)) { meldung('Vorgegebene Zahlen lassen sich nicht ändern.'); return; }
  falsch.delete(i);
  hinweisZelle = -1;
  if (notizModus) {
    if (spiel.werte[i]) return;
    schritt(aenderung([i]));
    spiel.notizen[i] ^= 1 << w;
  } else if (spiel.werte[i] === w) {
    schritt(aenderung([i]));
    spiel.werte[i] = 0;
  } else {
    // Notizen der Nachbarn mit dieser Ziffer gleich mit entfernen
    const nb = [...m.peers[i]].filter((p) => !spiel.werte[p] && spiel.notizen[p] & (1 << w));
    schritt(aenderung([i, ...nb]));
    spiel.werte[i] = w;
    spiel.notizen[i] = 0;
    for (const p of nb) spiel.notizen[p] &= ~(1 << w);
  }
  meldung('');
  abgleichen(vorher);
  nachZug();
}

function radieren() {
  if (!spiel || spiel.fertig || auswahl < 0 || istVorgabe(auswahl)) return;
  const i = auswahl;
  if (!spiel.werte[i] && !spiel.notizen[i]) return;
  const vorher = spiel.werte.slice();
  schritt(aenderung([i]));
  spiel.werte[i] = 0;
  spiel.notizen[i] = 0;
  falsch.delete(i);
  abgleichen(vorher);
  nachZug();
}

function rueckgaengig() {
  if (!spiel || spiel.fertig) return;
  const alt = spiel.undo.pop();
  if (!alt) { meldung('Nichts zum Rückgängigmachen.'); return; }
  const vorher = spiel.werte.slice();
  for (const [i, w, nz] of alt) { spiel.werte[i] = w; spiel.notizen[i] = nz; falsch.delete(i); }
  auswahl = alt[0][0];
  hinweisZelle = -1;
  meldung('');
  abgleichen(vorher);
  nachZug();
}

function pruefen() {
  if (!spiel || spiel.fertig) return;
  if (modus === 'online') { raum?.senden({ t: 'pruefen' }); return; }
  falsch = new Set();
  let leer = 0;
  for (const i of m.aktiv) {
    if (istVorgabe(i)) continue;
    if (!spiel.werte[i]) leer++;
    else if (spiel.werte[i] !== spiel.p.loesung[i]) falsch.add(i);
  }
  spiel.pruefungen = (spiel.pruefungen || 0) + 1;
  if (falsch.size) meldung(`${falsch.size} ${falsch.size === 1 ? 'Eingabe ist' : 'Eingaben sind'} falsch (rot markiert).`, 'fehler');
  else meldung(leer ? `Bisher alles richtig! Noch ${leer} ${leer === 1 ? 'Feld' : 'Felder'} frei.` : 'Alles richtig!', 'gut');
  zeichnen();
  speichern();
}

function hinweis() {
  if (!spiel || spiel.fertig || laedt) return;
  if (modus === 'online') {
    if (oz?.modus === 'rennen') meldung('Im Wettrennen gibt es keine Hinweise.');
    else raum?.senden({ t: 'hinweis', auswahl });
    return;
  }
  const L = spiel.p.loesung;
  const h = hinweisFinden(spiel.p, m, spiel.werte, auswahl);
  if (!h) return;
  const ziel = h.i, text = h.text;
  const nb = [...m.peers[ziel]].filter((p) => !spiel.werte[p] && spiel.notizen[p] & (1 << L[ziel]));
  schritt(aenderung([ziel, ...nb]));
  spiel.werte[ziel] = L[ziel];
  spiel.notizen[ziel] = 0;
  for (const p of nb) spiel.notizen[p] &= ~(1 << L[ziel]);
  spiel.hinweise = (spiel.hinweise || 0) + 1;
  falsch.delete(ziel);
  auswahl = ziel;
  hinweisZelle = ziel;
  meldung('Hinweis: ' + text, 'tipp');
  nachZug();
}

function nachZug() {
  if (modus === 'online') { zeichnen(); return; }
  if (m.aktiv.every((i) => spiel.werte[i] === spiel.p.loesung[i])) geschafft();
  speichern();
  zeichnen();
  statistikZeigen();
}

function geschafft() {
  spiel.fertig = true;
  auswahl = -1;
  const k = `${spiel.p.v}.${spiel.p.s}`;
  const st = stand.statistik[k] || { geloest: 0, best: 0 };
  st.geloest++;
  const rekord = !spiel.hinweise && (!st.best || spiel.zeit < st.best);
  if (rekord) st.best = spiel.zeit;
  stand.statistik[k] = st;
  const v = variante(spiel.p.v);
  const stufe = STUFEN.find((s) => s.id === spiel.p.s).name;
  el.geloestText.innerHTML = `${v.name} · ${stufe}<br>Zeit: <strong>${zeitText(spiel.zeit)}</strong>` +
    (spiel.hinweise ? `<br>${spiel.hinweise} ${spiel.hinweise === 1 ? 'Hinweis' : 'Hinweise'} genutzt` : '') +
    (rekord ? '<br><span class="su-rekord">Neue Bestzeit!</span>' : '');
  el.geloest.hidden = false;
  meldung('');
}

// ---------- Neues Spiel ----------
let worker = null;
let auftrag = 0;
function erzeugeIm(vid, sid) {
  return new Promise((resolve, reject) => {
    try {
      if (!worker) {
        worker = new Worker(new URL('./sudoku-worker.js' + new URL(import.meta.url).search, import.meta.url), { type: 'module' });
      }
      const id = ++auftrag;
      const fertig = (e) => {
        if (e.data.id !== id) return;
        worker.removeEventListener('message', fertig);
        if (e.data.fehler) reject(new Error(e.data.fehler)); else resolve(e.data.p);
      };
      worker.addEventListener('message', fertig);
      worker.addEventListener('error', () => reject(new Error('Worker')), { once: true });
      worker.postMessage({ id, v: vid, s: sid });
    } catch (err) {
      reject(err);
    }
  });
}

/** Erzeugt ein Rätsel (im Worker) und zeigt währenddessen die Ladeanzeige. */
async function raetselErzeugen(vid, sid) {
  laedt = true;
  el.laden.hidden = false;
  el.geloest.hidden = true;
  meldung('');
  let p;
  try {
    p = await erzeugeIm(vid, sid);
  } catch {
    // Ohne Worker (ältere Browser): direkt hier erzeugen
    worker = null;
    await new Promise((r) => setTimeout(r, 30));
    p = erzeugen(vid, sid);
  }
  laedt = false;
  el.laden.hidden = true;
  return p;
}

async function neuesSpiel(vid, sid) {
  if (modus === 'online') onlineVerlassen(false);
  const p = await raetselErzeugen(vid, sid);
  spiel = {
    p,
    werte: p.vorgaben.slice(),
    notizen: new Array(p.vorgaben.length).fill(0),
    zeit: 0, hinweise: 0, pruefungen: 0, fertig: false, undo: [],
  };
  m = modell(p);
  auswahl = -1;
  falsch = new Set();
  hinweisZelle = -1;
  speichern();
  kopfZeigen();
  zeichnen();
}

// ---------- Auswahl-Dialog ----------
let wahl = { ...stand.wahl, modus: stand.wahl.modus === 'zusammen' ? 'zusammen' : 'rennen' };
/** tab: 'allein' | 'online'; imRaum: neues Rätsel für den bestehenden Online-Raum */
let tab = 'allein';
let onlineOk = false;
function auswahlZeigen() {
  const imRaum = modus === 'online';
  if (imRaum) tab = 'online';
  el.varianten.innerHTML = VARIANTEN.map((v) => `
    <button type="button" class="su-var${v.id === wahl.v ? ' aktiv' : ''}" data-v="${v.id}">
      <strong>${v.name}</strong><span>${v.kurz}</span>
    </button>`).join('');
  el.stufen.innerHTML = STUFEN.map((s) => `<button type="button" class="btn klein${s.id === wahl.s ? ' aktiv' : ''}" data-s="${s.id}">${s.name}</button>`).join('');
  const a = ANLEITUNG[wahl.v];
  el.vorschau.textContent = a.sonder;
  for (const b of el.tabs.children) b.classList.toggle('aktiv', b.dataset.tab === tab);
  el.tabs.hidden = imRaum;
  el.onlineWahl.hidden = tab !== 'online';
  for (const b of el.spielart.children) b.classList.toggle('aktiv', b.dataset.modus === wahl.modus);
  el.nameZeile.hidden = imRaum;
  el.beitretenZeile.hidden = imRaum;
  el.titel.textContent = imRaum ? `Neues Rätsel für Raum ${raum?.code ?? ''}` : 'Neues Spiel';
  if (imRaum && oz?.phase === 'spiel') {
    el.onlineInfo.textContent = 'Ein neues Rätsel geht erst, wenn die laufende Partie vorbei ist.';
    el.start.disabled = true;
  } else if (tab === 'online' && !onlineOk) {
    el.onlineInfo.textContent = 'Online-Spiele gibt es nur auf der Cloudflare-Fassung der Seite.';
    el.start.disabled = true;
  } else {
    el.start.disabled = false;
  }
  el.start.textContent = tab === 'allein' ? "Los geht's" : imRaum ? 'Rätsel starten' : 'Raum erstellen';
  el.abbrechen.hidden = !spiel;
  el.auswahl.hidden = false;
}
el.varianten.addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  wahl.v = b.dataset.v;
  auswahlZeigen();
});
el.stufen.addEventListener('click', (e) => {
  const b = e.target.closest('[data-s]');
  if (!b) return;
  wahl.s = b.dataset.s;
  auswahlZeigen();
});
el.tabs.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  tab = b.dataset.tab;
  el.onlineInfo.textContent = '';
  auswahlZeigen();
});
el.spielart.addEventListener('click', (e) => {
  const b = e.target.closest('[data-modus]');
  if (!b) return;
  wahl.modus = b.dataset.modus;
  auswahlZeigen();
});
el.start.addEventListener('click', async () => {
  stand.wahl = { ...wahl };
  if (tab === 'allein') {
    el.auswahl.hidden = true;
    neuesSpiel(wahl.v, wahl.s);
    return;
  }
  if (modus === 'online') {
    // Neues Rätsel im selben Raum
    el.auswahl.hidden = true;
    const p = await raetselErzeugen(wahl.v, wahl.s);
    raum?.senden({ t: 'neu', p, modus: wahl.modus });
    return;
  }
  if (!nameLesen()) return;
  el.auswahl.hidden = true;
  erstellVersuche = 0;
  const p = await raetselErzeugen(wahl.v, wahl.s);
  onlineStarten(neuerCode(), { p, modus: wahl.modus });
});
el.beitreten.addEventListener('click', () => {
  const code = el.code.value.trim().toUpperCase();
  if (!codeGueltig(code)) {
    el.onlineInfo.textContent = 'Der Raumcode hat 4 Zeichen, zum Beispiel K7PX.';
    return;
  }
  if (!nameLesen()) return;
  el.auswahl.hidden = true;
  onlineStarten(code, null);
});
el.code.addEventListener('keydown', (e) => e.key === 'Enter' && el.beitreten.click());
el.abbrechen.addEventListener('click', () => { el.auswahl.hidden = true; });
el.auswahl.addEventListener('click', (e) => { if (e.target === el.auswahl && spiel) el.auswahl.hidden = true; });
el.neu.addEventListener('click', () => { wahl = { ...wahl, ...stand.wahl }; if (modus !== 'online') tab = 'allein'; auswahlZeigen(); });
el.nochmal.addEventListener('click', () => { wahl = { ...wahl, ...stand.wahl }; tab = 'allein'; auswahlZeigen(); });

// ---------- Online ----------
let raum = null;
let chat = null;
/** Letzter Zustand vom Server */
let oz = null;
let zeitBasis = 0;
let meinName = '';
let erstellVersuche = 0;
let endeGezeigt = -1;
const NAME_KEY = 'integrale.sudoku.name';

function nameLesen() {
  meinName = el.nameEingabe.value.trim().slice(0, NAME_MAX);
  if (!meinName) {
    el.onlineInfo.textContent = 'Bitte gib zuerst deinen Namen ein.';
    el.nameEingabe.focus();
    return false;
  }
  if (!el.nameEingabe.readOnly) localStorage.setItem(NAME_KEY, meinName); // Kontoname nicht als eigenen Namen merken
  return true;
}

function partnerZellen() {
  if (modus !== 'online' || !oz?.wer) return null;
  const s = new Set();
  oz.wer.forEach((w, i) => { if (w === 1 - oz.sitz && spiel.werte[i]) s.add(i); });
  return s;
}

/** Schickt dem Server alle Felder, deren Wert sich gegenüber vorher geändert hat. */
function abgleichen(vorher) {
  if (modus !== 'online' || !raum) return;
  for (const i of m.aktiv) if (spiel.werte[i] !== vorher[i]) raum.senden({ t: 'setzen', i, w: spiel.werte[i] });
}

function onlineStarten(code, start) {
  if (raum) raum.schliessen();
  if (modus === 'solo') soloSpiel = spiel;
  modus = 'online';
  oz = null;
  endeGezeigt = -1;
  spiel = null;
  auswahl = -1;
  el.geloest.hidden = true;
  raum = new OnlineRaum(code, meinName, start, { nachricht: onlineNachricht, status: onlineStatus });
  chat?.entfernen();
  chat = new Chat({
    senden: (text) => raum?.senden({ t: 'chat', text }),
    loeschen: (id) => raum?.senden({ t: 'chatLoeschen', id }),
  }).einhaengen();
  history.replaceState(null, '', `${location.pathname}?raum=${code}`);
  sessionStorage.setItem('integrale.sudoku.raum', code);
  el.online.hidden = false;
  el.raumcode.textContent = `Raum ${code}`;
  el.spieler.innerHTML = '';
  el.brett.innerHTML = '';
  meldung('Verbinde …');
}

function onlineVerlassen(zurueck = true) {
  raum?.schliessen();
  raum = null;
  chat?.entfernen();
  chat = null;
  oz = null;
  modus = 'solo';
  el.online.hidden = true;
  el.overlay.hidden = true;
  el.hinweis.disabled = false;
  sessionStorage.removeItem('integrale.sudoku.raum');
  history.replaceState(null, '', location.pathname);
  spiel = soloSpiel;
  m = spiel ? modell(spiel.p) : null;
  auswahl = -1;
  falsch = new Set();
  hinweisZelle = -1;
  meldung('');
  if (!zurueck) return;
  if (spiel) { kopfZeigen(); zeichnen(); }
  else { el.brett.innerHTML = ''; tab = 'allein'; auswahlZeigen(); }
}

function onlineStatus(text, verbunden) {
  if (!verbunden) meldung(text, 'fehler');
  else if (oz) meldung(oz.meldung || '');
}

function overlay(html, art = '') {
  el.overlay.innerHTML = html;
  el.overlay.dataset.art = art;
  el.overlay.hidden = !html;
}

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function spielerAnzeigen(z) {
  const offen = Math.max(1, z.gesamt - z.vorgaben);
  const zeile = (s, farbe) => {
    if (!z.namen[s]) return `<div class="su-sp leer"><span class="su-sp-name">Wartet auf Mitspieler …</span></div>`;
    const anteil = Math.round(((z.gefuellt[s] - z.vorgaben) / offen) * 100);
    const ich = s === z.sitz ? ' (du)' : '';
    return `<div class="su-sp ${farbe}">
      <span class="su-sp-punkt${z.online[s] ? ' an' : ''}" title="${z.online[s] ? 'verbunden' : 'getrennt'}"></span>
      <span class="su-sp-name">${esc(z.namen[s])}${ich}</span>
      ${z.modus === 'rennen' ? `<span class="su-sp-balken"><i style="width:${Math.max(0, Math.min(100, anteil))}%"></i></span><span class="su-sp-zahl">${z.gefuellt[s] - z.vorgaben}/${offen}</span>` : ''}
    </div>`;
  };
  const farben = z.sitz === 0 ? ['ich', 'partner'] : ['partner', 'ich'];
  let html = zeile(0, farben[0]) + zeile(1, farben[1]);
  if (z.modus === 'zusammen') {
    const anteil = Math.round(((z.gefuellt[0] - z.vorgaben) / offen) * 100);
    html += `<div class="su-sp gemeinsam"><span class="su-sp-name">Gemeinsam</span><span class="su-sp-balken"><i style="width:${anteil}%"></i></span><span class="su-sp-zahl">${z.gefuellt[0] - z.vorgaben}/${offen}</span></div>`;
  }
  el.spieler.innerHTML = html;
}

function warteAnzeige() {
  const link = `${location.origin}${location.pathname}?raum=${raum.code}`;
  overlay(`
    <div class="bil-ende su-warte">
      <div class="text">Raumcode</div>
      <div class="bil-grosscode">${raum.code}</div>
      <div class="text">Schick deinem Mitspieler den Code oder diesen Link:</div>
      <div class="bil-link">${esc(link)}</div>
      <div class="knoepfe">
        <button type="button" class="btn gold" data-aktion="kopieren" data-link="${esc(link)}">Link kopieren</button>
        <button type="button" class="btn" data-aktion="verlassen">Abbrechen</button>
      </div>
      <div class="text klein">${oz?.modus === 'zusammen' ? 'Zusammen' : 'Wettrennen'} · ${esc(variante(oz?.p?.v ?? wahl.v).name)} · ${esc((STUFEN.find((s) => s.id === oz?.p?.s) ?? STUFEN[0]).name)}</div>
      <div class="text klein">Warte auf Mitspieler …</div>
    </div>`, 'warten');
}

function endeAnzeige(z) {
  let titel, klasse = '';
  if (z.modus === 'rennen') {
    if (z.sieger === z.sitz) { titel = 'Gewonnen!'; klasse = 'gewinn'; }
    else { titel = 'Verloren'; klasse = 'verlust'; }
  } else if (/gelöst/.test(z.meldung)) { titel = 'Geschafft!'; klasse = 'gewinn'; }
  else titel = 'Aufgegeben';
  const h = z.hinweise[0] + z.hinweise[1];
  overlay(`
    <div class="bil-ende ${klasse}">
      <div class="titel">${titel}</div>
      <div class="text">${esc(z.meldung)}</div>
      <div class="zusatz">Zeit: ${zeitText(Math.floor(z.seit / 1000))}${h ? ` · ${h} ${h === 1 ? 'Hinweis' : 'Hinweise'}` : ''}</div>
      <div class="knoepfe">
        <button type="button" class="btn gold" data-aktion="neu">Neues Rätsel</button>
        <button type="button" class="btn" data-aktion="ansehen">Feld ansehen</button>
        <button type="button" class="btn" data-aktion="verlassen">Raum verlassen</button>
      </div>
    </div>`, 'ende');
}

el.overlay.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-aktion]');
  if (!b) return;
  const a = b.dataset.aktion;
  if (a === 'kopieren') {
    try { await navigator.clipboard.writeText(b.dataset.link); b.textContent = 'Kopiert!'; } catch { b.textContent = 'Bitte von Hand kopieren'; }
  } else if (a === 'verlassen') onlineVerlassen();
  else if (a === 'ansehen') overlay('');
  else if (a === 'neu') { wahl = { ...wahl, v: oz?.p?.v ?? wahl.v, s: oz?.p?.s ?? wahl.s, modus: oz?.modus ?? wahl.modus }; auswahlZeigen(); }
});

function zustand(z) {
  const neueRunde = !oz || oz.runde !== z.runde || !spiel;
  const neueMeldung = !oz || oz.meldung !== z.meldung || oz.phase !== z.phase;
  oz = z;
  zeitBasis = Date.now() - z.seit;
  if (z.p && neueRunde) {
    spiel = {
      p: z.p, werte: z.werte.slice(), notizen: new Array(z.werte.length).fill(0),
      zeit: 0, hinweise: 0, pruefungen: 0, fertig: false, undo: [],
    };
    m = modell(z.p);
    auswahl = -1;
    falsch = new Set();
    hinweisZelle = -1;
    endeGezeigt = -1;
    anleitungZeigen(z.p.v);
  } else if (z.p) {
    // Eigene Eingaben sind schon eingetragen; Änderungen des Partners übernehmen
    for (const i of m.aktiv) if (spiel.werte[i] !== z.werte[i]) { spiel.werte[i] = z.werte[i]; falsch.delete(i); }
  }
  if (!spiel) return;
  spiel.fertig = z.phase !== 'spiel';
  spiel.hinweise = z.hinweise[z.sitz];
  // Kopf
  const v = variante(z.p.v);
  el.name.textContent = v.name;
  el.stufe.textContent = `${z.modus === 'rennen' ? 'Wettrennen' : 'Zusammen'} · ${(STUFEN.find((s) => s.id === z.p.s) || STUFEN[0]).name}`;
  el.zeit.textContent = zeitText(Math.floor(z.seit / 1000));
  el.hinweis.disabled = z.modus === 'rennen';
  el.aufgeben.hidden = z.phase !== 'spiel';
  statistikZeigen();
  spielerAnzeigen(z);
  if (neueMeldung) meldung(z.meldung || '', z.phase === 'ende' ? 'gut' : '');
  if (z.phase === 'warten') warteAnzeige();
  else if (z.phase === 'ende') {
    if (endeGezeigt !== z.runde) { endeGezeigt = z.runde; auswahl = -1; endeAnzeige(z); }
  } else if (el.overlay.dataset.art) overlay('');
  zeichnen();
}

function chatNachricht(n) {
  return { id: n.id, von: n.name, text: n.text, zeit: n.zeit, eigen: n.sitz === oz?.sitz };
}

function onlineNachricht(msg) {
  switch (msg.t) {
    case 'zustand':
      zustand(msg);
      break;
    case 'pruefung':
      if (!oz || msg.runde !== oz.runde) return;
      falsch = new Set(msg.falsch);
      if (falsch.size) meldung(`${falsch.size} ${falsch.size === 1 ? 'Eingabe ist' : 'Eingaben sind'} falsch (rot markiert).`, 'fehler');
      else meldung(msg.leer ? `Bisher alles richtig! Noch ${msg.leer} ${msg.leer === 1 ? 'Feld' : 'Felder'} frei.` : 'Alles richtig!', 'gut');
      zeichnen();
      break;
    case 'tipp':
      if (!oz || msg.runde !== oz.runde) return;
      hinweisZelle = msg.i;
      meldung('Hinweis: ' + msg.text, 'tipp');
      zeichnen();
      break;
    case 'hinweis':
      meldung(msg.text, 'tipp');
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
    case 'fehler': {
      const start = raum?.start;
      if (msg.code === 'besetzt' && start && erstellVersuche < 5) {
        erstellVersuche++;
        onlineStarten(neuerCode(), start);
        return;
      }
      onlineVerlassen(false);
      if (spiel) { kopfZeigen(); zeichnen(); }
      tab = 'online';
      auswahlZeigen();
      el.onlineInfo.textContent = msg.text || 'Das hat nicht geklappt.';
      break;
    }
  }
}

el.verlassen.addEventListener('click', () => onlineVerlassen());
el.aufgeben.addEventListener('click', () => {
  if (oz?.phase === 'spiel' && confirm('Wirklich aufgeben?')) raum?.senden({ t: 'aufgeben' });
});

// ---------- Bedienung ----------
el.brett.addEventListener('pointerdown', (e) => {
  if (!spiel || laedt) return;
  const svg = el.brett.querySelector('svg');
  if (!svg) return;
  const r = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  const x = ((e.clientX - r.left) / r.width) * vb.width + vb.x;
  const y = ((e.clientY - r.top) / r.height) * vb.height + vb.y;
  const c = Math.floor(x / S), rr = Math.floor(y / S);
  if (c < 0 || rr < 0 || c >= m.cols || rr >= m.rows) return;
  const i = rr * m.cols + c;
  if (!aktiv(i)) return;
  auswahl = i;
  hinweisZelle = -1;
  zeichnen();
});

el.ziffern.addEventListener('click', (e) => {
  const b = e.target.closest('[data-w]');
  if (b) eingeben(+b.dataset.w);
});
el.undo.addEventListener('click', rueckgaengig);
el.radieren.addEventListener('click', radieren);
el.pruefen.addEventListener('click', pruefen);
el.hinweis.addEventListener('click', hinweis);
function notizUmschalten() {
  notizModus = !notizModus;
  el.notiz.setAttribute('aria-pressed', String(notizModus));
  el.notiz.classList.toggle('an', notizModus);
  el.notizAn.textContent = notizModus ? 'an' : 'aus';
  if (spiel) zifferKnoepfe();
}
el.notiz.addEventListener('click', notizUmschalten);

function bewegen(dr, dc) {
  if (!spiel) return;
  if (auswahl < 0) { auswahl = m.aktiv[0]; zeichnen(); return; }
  let r = Math.floor(auswahl / m.cols), c = auswahl % m.cols;
  for (let k = 0; k < Math.max(m.rows, m.cols); k++) {
    r += dr; c += dc;
    if (r < 0 || c < 0 || r >= m.rows || c >= m.cols) return;
    if (aktiv(r * m.cols + c)) { auswahl = r * m.cols + c; hinweisZelle = -1; zeichnen(); return; }
  }
}

document.addEventListener('keydown', (e) => {
  if (!el.auswahl.hidden || !spiel) return;
  if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
  const k = e.key;
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); rueckgaengig(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const n = m.n;
  let w = 0;
  if (/^[1-9]$/.test(k)) w = +k;
  else if (n === 16 && /^[a-gA-G]$/.test(k)) w = 10 + 'abcdefg'.indexOf(k.toLowerCase());
  if (w && w <= n) { e.preventDefault(); eingeben(w); return; }
  switch (k) {
    case 'ArrowUp': e.preventDefault(); bewegen(-1, 0); break;
    case 'ArrowDown': e.preventDefault(); bewegen(1, 0); break;
    case 'ArrowLeft': e.preventDefault(); bewegen(0, -1); break;
    case 'ArrowRight': e.preventDefault(); bewegen(0, 1); break;
    case 'Backspace': case 'Delete': case '0': e.preventDefault(); radieren(); break;
    case 'n': case 'N': notizUmschalten(); break;
    case 'Escape': auswahl = -1; zeichnen(); break;
  }
});

// ---------- Uhr ----------
let letzteSpeicherung = Date.now();
setInterval(() => {
  if (modus === 'online') {
    if (oz?.phase === 'spiel') el.zeit.textContent = zeitText(Math.floor((Date.now() - zeitBasis) / 1000));
    return;
  }
  if (!spiel || spiel.fertig || laedt || document.hidden || !el.auswahl.hidden) return;
  spiel.zeit++;
  el.zeit.textContent = zeitText(spiel.zeit);
  if (Date.now() - letzteSpeicherung > 10000) { letzteSpeicherung = Date.now(); speichern(); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden && spiel) speichern(); });

// ---------- Start ----------
el.nameEingabe.value = (() => localStorage.getItem(NAME_KEY) ?? localStorage.getItem('integrale.schiffe.name') ?? localStorage.getItem('integrale.billard.name'))() ?? '';
nameFeldMitKonto(el.nameEingabe, () => localStorage.getItem(NAME_KEY) ?? localStorage.getItem('integrale.schiffe.name') ?? localStorage.getItem('integrale.billard.name'));
const raumAusLink = new URLSearchParams(location.search).get('raum')?.toUpperCase();
if (spiel) {
  kopfZeigen();
  zeichnen();
  if (spiel.fertig) meldung('Dieses Rätsel ist gelöst. Starte ein neues Spiel!', 'gut');
} else if (!raumAusLink) {
  anleitungZeigen(stand.wahl.v);
  auswahlZeigen();
}
(async () => {
  onlineOk = await onlineVerfuegbar();
  if (!el.auswahl.hidden) auswahlZeigen();
  if (!raumAusLink || !codeGueltig(raumAusLink)) return;
  if (!onlineOk) { history.replaceState(null, '', location.pathname); return; }
  // Nach dem Neuladen im selben Tab direkt wieder in den Raum
  if (sessionStorage.getItem('integrale.sudoku.raum') === raumAusLink && el.nameEingabe.value) {
    meinName = el.nameEingabe.value.trim().slice(0, NAME_MAX);
    onlineStarten(raumAusLink, null);
    return;
  }
  tab = 'online';
  el.code.value = raumAusLink;
  auswahlZeigen();
  el.onlineInfo.textContent = el.nameEingabe.value
    ? `Einladung in Raum ${raumAusLink}: „Beitreten“ drücken.`
    : 'Du wurdest eingeladen: Name eingeben und „Beitreten“ drücken.';
})();
