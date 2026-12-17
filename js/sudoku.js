// Sudoku: Seite, Eingabe, Notizen, Rückgängig, Prüfen, Hinweise, Speichern.
import { VARIANTEN, STUFEN, variante, modell, konflikte, zeichen, erzeugen, setzeZufall, rasterMasse } from './sudoku-logic.js?v=mxrchp36';
import { zeichneBrett, S } from './sudoku-zeichnen.js?v=mxrchp36';
import { ANLEITUNG } from './sudoku-anleitung.js?v=mxrchp36';
import { randomInt } from './rng.js?v=mxrchp36';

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
const speichern = () => {
  stand.spiel = spiel;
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
    konflikt: konflikte(spiel.p, spiel.werte), falsch, hinweis: hinweisZelle,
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
  const soll = new Array(n + 1).fill(0);
  for (const i of m.aktiv) soll[spiel.p.loesung[i]]++;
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
  nachZug();
}

function radieren() {
  if (!spiel || spiel.fertig || auswahl < 0 || istVorgabe(auswahl)) return;
  const i = auswahl;
  if (!spiel.werte[i] && !spiel.notizen[i]) return;
  schritt(aenderung([i]));
  spiel.werte[i] = 0;
  spiel.notizen[i] = 0;
  falsch.delete(i);
  nachZug();
}

function rueckgaengig() {
  if (!spiel || spiel.fertig) return;
  const alt = spiel.undo.pop();
  if (!alt) { meldung('Nichts zum Rückgängigmachen.'); return; }
  for (const [i, w, nz] of alt) { spiel.werte[i] = w; spiel.notizen[i] = nz; falsch.delete(i); }
  auswahl = alt[0][0];
  hinweisZelle = -1;
  meldung('');
  nachZug();
}

function pruefen() {
  if (!spiel || spiel.fertig) return;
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
  const L = spiel.p.loesung;
  // 1. Falsche Eingaben zuerst korrigieren
  const fehler = m.aktiv.filter((i) => spiel.werte[i] && spiel.werte[i] !== L[i]);
  let ziel = -1, text = '';
  if (fehler.length) {
    ziel = fehler.includes(auswahl) ? auswahl : fehler[0];
    text = `Hier stand eine falsche Zahl. Richtig ist die ${zeichen(L[ziel])}.`;
  } else {
    // 2. Ein Feld mit möglichst wenigen Kandidaten aufdecken
    const kand = (i) => {
      let mask = m.start[i];
      for (const p of m.peers[i]) if (spiel.werte[p]) mask &= ~(1 << spiel.werte[p]);
      return mask;
    };
    const leer = m.aktiv.filter((i) => !spiel.werte[i]);
    if (!leer.length) return;
    let best = Infinity;
    const besteListe = [];
    for (const i of leer) {
      let c = 0, x = kand(i);
      while (x) { x &= x - 1; c++; }
      if (c < best) { best = c; besteListe.length = 0; }
      if (c === best) besteListe.push(i);
    }
    // Ausgewähltes Feld bevorzugen, wenn es leer ist
    ziel = leer.includes(auswahl) ? auswahl : besteListe[randomInt(besteListe.length)];
    const anz = (() => { let c = 0, x = kand(ziel); while (x) { x &= x - 1; c++; } return c; })();
    text = anz === 1
      ? `In dieses Feld passt nur noch die ${zeichen(L[ziel])}.`
      : `Hier gehört die ${zeichen(L[ziel])} hin.`;
  }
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

async function neuesSpiel(vid, sid) {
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
  laedt = false;
  el.laden.hidden = true;
  speichern();
  kopfZeigen();
  zeichnen();
}

// ---------- Auswahl-Dialog ----------
let wahl = { ...stand.wahl };
function auswahlZeigen() {
  el.varianten.innerHTML = VARIANTEN.map((v) => `
    <button type="button" class="su-var${v.id === wahl.v ? ' aktiv' : ''}" data-v="${v.id}">
      <strong>${v.name}</strong><span>${v.kurz}</span>
    </button>`).join('');
  el.stufen.innerHTML = STUFEN.map((s) => `<button type="button" class="btn klein${s.id === wahl.s ? ' aktiv' : ''}" data-s="${s.id}">${s.name}</button>`).join('');
  const a = ANLEITUNG[wahl.v];
  el.vorschau.textContent = a.sonder;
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
el.start.addEventListener('click', () => {
  el.auswahl.hidden = true;
  stand.wahl = { ...wahl };
  neuesSpiel(wahl.v, wahl.s);
});
el.abbrechen.addEventListener('click', () => { el.auswahl.hidden = true; });
el.auswahl.addEventListener('click', (e) => { if (e.target === el.auswahl && spiel) el.auswahl.hidden = true; });
el.neu.addEventListener('click', () => { wahl = { ...stand.wahl }; auswahlZeigen(); });
el.nochmal.addEventListener('click', () => { wahl = { ...stand.wahl }; auswahlZeigen(); });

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
  if (!spiel || spiel.fertig || laedt || document.hidden || !el.auswahl.hidden) return;
  spiel.zeit++;
  el.zeit.textContent = zeitText(spiel.zeit);
  if (Date.now() - letzteSpeicherung > 10000) { letzteSpeicherung = Date.now(); speichern(); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden && spiel) speichern(); });

// ---------- Start ----------
if (spiel) {
  kopfZeigen();
  zeichnen();
  if (spiel.fertig) meldung('Dieses Rätsel ist gelöst. Starte ein neues Spiel!', 'gut');
} else {
  anleitungZeigen(stand.wahl.v);
  auswahlZeigen();
}
