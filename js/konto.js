// Konto mit Nutzername und Passwort: hält den Spielstand (Guthaben, Chipfabrik, Einstellungen …)
// geräteübergreifend in der Datenbank auf dem Server. Ohne Anmeldung und auf GitHub Pages
// läuft alles wie bisher nur im localStorage des Browsers.
//
// Ablauf: Alle Spiele speichern weiter in localStorage. Dieses Modul merkt sich, wenn sich ein
// Spielwert ändert, und lädt dann den ganzen Stand hoch. Beim Öffnen einer Seite (und wenn der
// Tab wieder sichtbar wird) wird geprüft, ob ein anderes Gerät inzwischen weitergespielt hat.

import { formatMuenzen } from './wallet.js?v=mxrcqcc2';

const API = new URL('../api/konto', import.meta.url).href;
const META_NAME = 'integrale-konto.name';
const META_VERSION = 'integrale-konto.version';
const META_SYNC = 'integrale-konto.sync';
const HOCHLADEN_MS = 4000;

/** Werte, die zum Spielstand gehören. Geräte-Kennungen und offene Online-Räume bleiben auf dem Gerät. */
function gehoertZumStand(key) {
  if (!key) return false;
  if (!key.startsWith('integrale.') && !key.startsWith('poker.')) return false;
  if (/\.(id|raum|identity|nameAsked)$/.test(key)) return false;
  return true;
}

// Konten gibt es nur auf dem eigenen Server (Cloudflare), nicht auf GitHub Pages oder als Datei.
const MOEGLICH = /^https?:$/.test(location.protocol) && !location.hostname.endsWith('github.io');

// ---------------------------------------------------------------- localStorage beobachten

const store = window.localStorage;
const orig = {
  setItem: Storage.prototype.setItem,
  removeItem: Storage.prototype.removeItem,
  clear: Storage.prototype.clear,
};
let geaendert = false;
/** Während ein Konto-Stand eingespielt wird, dürfen die alten Seitenskripte nichts mehr überschreiben. */
let gesperrt = false;

if (MOEGLICH) {
  Storage.prototype.setItem = function (key, value) {
    if (this === store && gehoertZumStand(String(key))) {
      if (gesperrt) return;
      geaendert = true;
    }
    return orig.setItem.call(this, key, value);
  };
  Storage.prototype.removeItem = function (key) {
    if (this === store && gehoertZumStand(String(key))) {
      if (gesperrt) return;
      geaendert = true;
    }
    return orig.removeItem.call(this, key);
  };
  // Änderungen aus anderen Tabs zählen auch.
  window.addEventListener('storage', (e) => {
    if (e.storageArea === store && (e.key === null || gehoertZumStand(e.key))) geaendert = true;
  });
}

function meta(key) {
  return store.getItem(key);
}
function metaSetzen(key, value) {
  if (value === null) orig.removeItem.call(store, key);
  else orig.setItem.call(store, key, String(value));
}

/** Der aktuelle Spielstand auf diesem Gerät, sortiert. */
function sammeln() {
  const keys = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (gehoertZumStand(k)) keys.push(k);
  }
  keys.sort();
  const stand = {};
  for (const k of keys) stand[k] = store.getItem(k);
  return stand;
}

function textVon(stand) {
  const sortiert = {};
  for (const k of Object.keys(stand).sort()) sortiert[k] = stand[k];
  return JSON.stringify(sortiert);
}

function hatSpielstand(stand) {
  return Object.keys(stand).length > 0;
}

/** Spielt einen Stand vom Server ein und lädt die Seite neu, damit alle Spiele ihn lesen. */
function einspielen(stand, version) {
  gesperrt = true;
  for (const k of Object.keys(sammeln())) if (!(k in stand)) orig.removeItem.call(store, k);
  for (const [k, v] of Object.entries(stand)) if (gehoertZumStand(k)) orig.setItem.call(store, k, v);
  metaSetzen(META_VERSION, version);
  metaSetzen(META_SYNC, textVon(sammeln()));
  location.reload();
}

// ---------------------------------------------------------------- Server

async function api(pfad, { methode = 'GET', daten, keepalive = false } = {}) {
  const res = await fetch(API + pfad, {
    method: methode,
    credentials: 'same-origin',
    cache: 'no-store',
    keepalive,
    headers: daten === undefined ? {} : { 'Content-Type': 'application/json' },
    body: daten === undefined ? undefined : JSON.stringify(daten),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, ok: res.ok, body: body ?? {} };
}

/** Hochladen nacheinander, auch über mehrere Tabs hinweg. */
function exklusiv(fn) {
  if (navigator.locks?.request) return navigator.locks.request('integrale-konto', fn);
  return fn();
}

// ---------------------------------------------------------------- Zustand

const zustand = {
  // Auf Cloudflare gibt es Konten; erst eine klare Antwort "keine Datenbank" blendet den Knopf aus.
  verfuegbar: MOEGLICH,
  name: null,
  status: 'aus', // aus | ok | laedt | fehler | konflikt
};
const hoerer = new Set();
function melden() {
  for (const fn of hoerer) fn(zustand);
}

function abgemeldet() {
  zustand.name = null;
  zustand.status = 'aus';
  metaSetzen(META_NAME, null);
  metaSetzen(META_VERSION, null);
  metaSetzen(META_SYNC, null);
  melden();
}

function angemeldet(name, version, stand) {
  zustand.name = name;
  zustand.status = 'ok';
  metaSetzen(META_NAME, name);
  metaSetzen(META_VERSION, version);
  metaSetzen(META_SYNC, textVon(stand));
  melden();
}

async function hochladen({ erzwingen = false, keepalive = false } = {}) {
  if (!zustand.name) return;
  await exklusiv(async () => {
    const stand = sammeln();
    const text = textVon(stand);
    if (!erzwingen && text === meta(META_SYNC)) {
      geaendert = false;
      return;
    }
    geaendert = false;
    zustand.status = 'laedt';
    melden();
    let r;
    try {
      r = await api('/stand', { methode: 'PUT', daten: { basis: Number(meta(META_VERSION)), stand, erzwingen }, keepalive });
    } catch {
      geaendert = true;
      zustand.status = 'fehler';
      melden();
      return;
    }
    if (r.ok) {
      metaSetzen(META_VERSION, r.body.version);
      metaSetzen(META_SYNC, text);
      zustand.status = 'ok';
    } else if (r.status === 401) {
      abgemeldet();
      return;
    } else if (r.status === 409) {
      if (textVon(r.body.stand ?? {}) === text) {
        metaSetzen(META_VERSION, r.body.version);
        metaSetzen(META_SYNC, text);
        zustand.status = 'ok';
      } else {
        zustand.status = 'konflikt';
        melden();
        konfliktLoesen(r.body.stand ?? {}, r.body.version);
        return;
      }
    } else {
      geaendert = true;
      zustand.status = 'fehler';
    }
    melden();
  });
}

/** Prüft, ob ein anderes Gerät weitergespielt hat, und holt dann dessen Stand. */
async function abgleichen() {
  let r;
  try {
    r = await api('');
  } catch {
    r = null;
  }
  if (!r || r.status >= 500) {
    // Server gerade nicht erreichbar: Knopf trotzdem zeigen und gleich noch einmal versuchen.
    if (zustand.name) zustand.status = 'fehler';
    melden();
    setTimeout(abgleichen, 5000);
    return;
  }
  zustand.verfuegbar = r.ok && r.body.online === true;
  if (!zustand.verfuegbar) {
    melden();
    return;
  }
  if (!r.body.angemeldet) {
    if (meta(META_NAME)) abgemeldet();
    else melden();
    return;
  }
  zustand.name = r.body.name;
  metaSetzen(META_NAME, r.body.name);
  const lokalGeaendert = textVon(sammeln()) !== meta(META_SYNC);
  if (String(r.body.version) === meta(META_VERSION)) {
    zustand.status = 'ok';
    melden();
    if (lokalGeaendert) hochladen();
    return;
  }
  // Der Server hat einen neueren Stand.
  const s = await api('/stand');
  if (!s.ok) {
    zustand.status = 'fehler';
    melden();
    return;
  }
  if (!lokalGeaendert || textVon(s.body.stand) === textVon(sammeln())) {
    if (textVon(s.body.stand) === textVon(sammeln())) {
      metaSetzen(META_VERSION, s.body.version);
      metaSetzen(META_SYNC, textVon(s.body.stand));
      zustand.status = 'ok';
      melden();
    } else {
      einspielen(s.body.stand, s.body.version);
    }
    return;
  }
  zustand.status = 'konflikt';
  melden();
  konfliktLoesen(s.body.stand, s.body.version);
}

// ---------------------------------------------------------------- Anmelden / Registrieren

export const konto = {
  get zustand() {
    return zustand;
  },
  abonnieren(fn) {
    hoerer.add(fn);
    fn(zustand);
  },

  async registrieren(name, passwort) {
    const stand = sammeln();
    const r = await api('/registrieren', { methode: 'POST', daten: { name, passwort, stand } });
    if (!r.ok) throw new Error(r.body.fehler || 'Das hat nicht geklappt.');
    angemeldet(r.body.name, r.body.version, stand);
    geaendert = false;
  },

  /** Meldet an. Gibt zurück, ob gefragt werden muss, welcher Stand gilt. */
  async anmelden(name, passwort) {
    const r = await api('/anmelden', { methode: 'POST', daten: { name, passwort } });
    if (!r.ok) throw new Error(r.body.fehler || 'Das hat nicht geklappt.');
    const s = await api('/stand');
    if (!s.ok) throw new Error(s.body.fehler || 'Der Spielstand ließ sich nicht laden.');
    const lokal = sammeln();
    const server = s.body.stand ?? {};
    zustand.name = r.body.name;
    metaSetzen(META_NAME, r.body.name);
    if (!hatSpielstand(server)) {
      // Leeres Konto: den Stand dieses Geräts übernehmen.
      metaSetzen(META_VERSION, s.body.version);
      metaSetzen(META_SYNC, '');
      await hochladen({ erzwingen: true });
      return null;
    }
    if (textVon(server) === textVon(lokal) || !hatSpielstand(lokal)) {
      if (textVon(server) === textVon(lokal)) {
        angemeldet(r.body.name, s.body.version, server);
        return null;
      }
      einspielen(server, s.body.version);
      return null;
    }
    zustand.status = 'konflikt'; // bis gewählt ist, nichts hochladen
    melden();
    return { server, lokal, version: s.body.version };
  },

  /** Nach der Frage beim Anmelden: true = Konto-Stand laden, false = Gerätestand hochladen. */
  async wahl(frage, kontoStand) {
    if (kontoStand) {
      metaSetzen(META_NAME, zustand.name);
      einspielen(frage.server, frage.version);
    } else {
      metaSetzen(META_VERSION, frage.version);
      metaSetzen(META_SYNC, '');
      await hochladen({ erzwingen: true });
    }
  },

  async abmelden() {
    await hochladen();
    try {
      await api('/abmelden', { methode: 'POST', daten: {} });
    } catch {
      /* offline: Cookie läuft später ab */
    }
    abgemeldet();
  },

  async passwortAendern(alt, neu) {
    const r = await api('/passwort', { methode: 'POST', daten: { alt, neu } });
    if (!r.ok) throw new Error(r.body.fehler || 'Das hat nicht geklappt.');
  },

  async loeschen(passwort) {
    const r = await api('/loeschen', { methode: 'POST', daten: { passwort } });
    if (!r.ok) throw new Error(r.body.fehler || 'Das hat nicht geklappt.');
    abgemeldet();
  },
};

// ---------------------------------------------------------------- Oberfläche

function guthabenVon(stand) {
  const n = Number(stand['integrale.guthaben']);
  return Number.isFinite(n) ? formatMuenzen(Math.floor(n)) : formatMuenzen(1000);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const AUGE_AUF =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const AUGE_ZU =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>';

/** Kleines Auge im Passwortfeld, das das Eingegebene sichtbar macht. */
function augeAnhaengen(input) {
  const huelle = document.createElement('span');
  huelle.className = 'konto-pw-feld';
  input.replaceWith(huelle);
  huelle.appendChild(input);
  const auge = document.createElement('button');
  auge.type = 'button';
  auge.className = 'konto-auge';
  const setzen = (sichtbar) => {
    input.type = sichtbar ? 'text' : 'password';
    auge.innerHTML = sichtbar ? AUGE_ZU : AUGE_AUF;
    auge.setAttribute('aria-label', sichtbar ? 'Passwort verbergen' : 'Passwort anzeigen');
    auge.setAttribute('aria-pressed', String(sichtbar));
  };
  // Fokus im Feld lassen, damit die Tastatur auf iPad/Handy offen bleibt.
  auge.addEventListener('pointerdown', (e) => e.preventDefault());
  auge.addEventListener('click', () => setzen(input.type === 'password'));
  setzen(false);
  huelle.appendChild(auge);
  // Vor dem Absenden wieder verbergen, damit der Browser das Passwort korrekt speichern kann.
  input.form?.addEventListener('submit', () => setzen(false), true);
}

let offen = null;
function schliessen() {
  offen?.remove();
  offen = null;
}

function fenster(inhalt, { schliessbar = true } = {}) {
  schliessen();
  const el = document.createElement('div');
  el.className = 'konto-overlay';
  el.innerHTML = `<div class="konto-box" role="dialog" aria-modal="true">${schliessbar ? '<button type="button" class="konto-x" aria-label="Schließen">×</button>' : ''}${inhalt}</div>`;
  if (schliessbar) {
    el.querySelector('.konto-x').addEventListener('click', schliessen);
    el.addEventListener('click', (e) => {
      if (e.target === el) schliessen();
    });
  }
  for (const input of el.querySelectorAll('input[type=password]')) augeAnhaengen(input);
  document.body.appendChild(el);
  offen = el;
  return el;
}

function formular(el, sel, fn) {
  const form = el.querySelector(sel);
  const meldung = form.querySelector('.konto-meldung');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const knopf = form.querySelector('button[type=submit]');
    knopf.disabled = true;
    meldung.textContent = '';
    try {
      await fn(new FormData(form));
    } catch (err) {
      meldung.textContent = err?.message || 'Keine Verbindung zum Server.';
      knopf.disabled = false;
    }
  });
}

function anmeldeFenster(modus = 'anmelden') {
  const reg = modus === 'registrieren';
  const el = fenster(`
    <h2>${reg ? 'Konto erstellen' : 'Anmelden'}</h2>
    <p class="konto-text">${
      reg
        ? 'Dein jetziger Spielstand (Guthaben, Chipfabrik, Einstellungen) wird ins neue Konto übernommen. Danach hast du ihn auf jedem Gerät, auf dem du dich anmeldest.'
        : 'Melde dich an, um deinen Spielstand auf allen Geräten zu haben.'
    }</p>
    <form class="konto-form">
      <label>Nutzername<input name="name" autocomplete="username" required minlength="3" maxlength="20" autocapitalize="off" spellcheck="false"></label>
      <label>Passwort<input name="passwort" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="${reg ? 6 : 1}" maxlength="200"></label>
      ${reg ? '<label>Passwort wiederholen<input name="passwort2" type="password" autocomplete="new-password" required minlength="6" maxlength="200"></label>' : ''}
      <p class="konto-meldung" role="alert"></p>
      <button type="submit" class="konto-haupt">${reg ? 'Konto erstellen' : 'Anmelden'}</button>
    </form>
    <p class="konto-wechsel">${reg ? 'Schon ein Konto?' : 'Noch kein Konto?'} <button type="button" class="konto-link">${reg ? 'Anmelden' : 'Konto erstellen'}</button></p>
    ${reg ? '<p class="konto-klein">Das Passwort wird nur verschlüsselt (gehasht) gespeichert. Es gibt keine E-Mail-Adresse, merk dir dein Passwort also gut.</p>' : ''}
  `);
  el.querySelector('.konto-link').addEventListener('click', () => anmeldeFenster(reg ? 'anmelden' : 'registrieren'));
  formular(el, '.konto-form', async (f) => {
    const name = String(f.get('name')).trim();
    const passwort = String(f.get('passwort'));
    if (reg) {
      if (passwort !== String(f.get('passwort2'))) throw new Error('Die beiden Passwörter sind nicht gleich.');
      await konto.registrieren(name, passwort);
      schliessen();
      return;
    }
    const frage = await konto.anmelden(name, passwort);
    if (frage) wahlFenster(frage);
    else schliessen();
  });
  el.querySelector('input[name=name]').focus();
}

function wahlFenster(frage) {
  const el = fenster(
    `
    <h2>Welchen Spielstand behalten?</h2>
    <p class="konto-text">Auf diesem Gerät gibt es schon einen eigenen Spielstand. Welcher soll ab jetzt gelten? Der andere wird überschrieben.</p>
    <div class="konto-wahl">
      <button type="button" data-konto="1" class="konto-haupt"><b>Stand aus dem Konto</b><span>Guthaben ${guthabenVon(frage.server)}</span></button>
      <button type="button" data-konto="0"><b>Stand dieses Geräts</b><span>Guthaben ${guthabenVon(frage.lokal)}</span></button>
    </div>
  `,
    { schliessbar: false }
  );
  el.querySelectorAll('[data-konto]').forEach((b) =>
    b.addEventListener('click', async () => {
      el.querySelectorAll('button').forEach((x) => (x.disabled = true));
      await konto.wahl(frage, b.dataset.konto === '1');
      schliessen();
    })
  );
}

function konfliktLoesen(serverStand, version) {
  wahlFenster({ server: serverStand, lokal: sammeln(), version });
  const text = offen?.querySelector('.konto-text');
  if (text) text.textContent = 'Auf einem anderen Gerät wurde gleichzeitig weitergespielt. Welcher Spielstand soll gelten? Der andere wird überschrieben.';
}

const STATUS = { ok: 'Gespeichert', laedt: 'Wird gespeichert …', fehler: 'Keine Verbindung, wird später gespeichert', konflikt: 'Wartet auf deine Wahl', aus: '' };

function kontoFenster() {
  const el = fenster(`
    <h2>Dein Konto</h2>
    <p class="konto-text">Angemeldet als <b>${esc(zustand.name)}</b>. Dein Spielstand wird automatisch gespeichert und ist auf jedem Gerät da, auf dem du dich anmeldest.</p>
    <p class="konto-status">Status: <span></span></p>
    <div class="konto-aktionen">
      <button type="button" class="konto-haupt" data-a="abmelden">Abmelden</button>
      <button type="button" data-a="passwort">Passwort ändern</button>
      <button type="button" data-a="loeschen" class="konto-gefahr">Konto löschen</button>
    </div>
    <form class="konto-form konto-pw" hidden>
      <label>Bisheriges Passwort<input name="alt" type="password" autocomplete="current-password" required maxlength="200"></label>
      <label>Neues Passwort<input name="neu" type="password" autocomplete="new-password" required minlength="6" maxlength="200"></label>
      <p class="konto-meldung" role="alert"></p>
      <button type="submit" class="konto-haupt">Passwort speichern</button>
    </form>
    <form class="konto-form konto-del" hidden>
      <p class="konto-text">Das Konto und der gespeicherte Spielstand werden auf dem Server gelöscht. Auf diesem Gerät bleibt der Stand erhalten.</p>
      <label>Passwort zur Bestätigung<input name="passwort" type="password" autocomplete="current-password" required maxlength="200"></label>
      <p class="konto-meldung" role="alert"></p>
      <button type="submit" class="konto-gefahr">Endgültig löschen</button>
    </form>
  `);
  const status = el.querySelector('.konto-status span');
  const zeige = () => (status.textContent = STATUS[zustand.status] || '');
  hoerer.add(zeige);
  zeige();
  const alt = schliessen;
  el.querySelector('[data-a=abmelden]').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    await konto.abmelden();
    alt();
  });
  el.querySelector('[data-a=passwort]').addEventListener('click', () => {
    el.querySelector('.konto-del').hidden = true;
    el.querySelector('.konto-pw').hidden = false;
    el.querySelector('.konto-pw input').focus();
  });
  el.querySelector('[data-a=loeschen]').addEventListener('click', () => {
    el.querySelector('.konto-pw').hidden = true;
    el.querySelector('.konto-del').hidden = false;
    el.querySelector('.konto-del input').focus();
  });
  formular(el, '.konto-pw', async (f) => {
    await konto.passwortAendern(String(f.get('alt')), String(f.get('neu')));
    const form = el.querySelector('.konto-pw');
    form.reset();
    form.querySelector('.konto-meldung').textContent = 'Passwort geändert. Andere Geräte wurden abgemeldet.';
    form.querySelector('button').disabled = false;
  });
  formular(el, '.konto-del', async (f) => {
    await konto.loeschen(String(f.get('passwort')));
    alt();
  });
  const obs = new MutationObserver(() => {
    if (!el.isConnected) {
      hoerer.delete(zeige);
      obs.disconnect();
    }
  });
  obs.observe(document.body, { childList: true });
}

/** Knopf in der Kopfzeile: "Anmelden" oder der Nutzername. */
export function kontoKnopf(container) {
  if (!MOEGLICH) return;
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'konto-knopf';
  knopf.hidden = true;
  container.appendChild(knopf);
  knopf.addEventListener('click', () => (zustand.name ? kontoFenster() : anmeldeFenster()));
  konto.abonnieren((z) => {
    knopf.hidden = !z.verfuegbar;
    knopf.classList.toggle('angemeldet', !!z.name);
    knopf.classList.toggle('fehler', z.status === 'fehler');
    knopf.textContent = z.name ? z.name : 'Anmelden';
    knopf.title = z.name ? `Konto: ${z.name} · ${STATUS[z.status] || ''}` : 'Anmelden oder Konto erstellen';
  });
}

// ---------------------------------------------------------------- Start

let gestartet = false;
export function start() {
  if (!MOEGLICH || gestartet) return;
  gestartet = true;
  if (meta(META_NAME)) zustand.name = meta(META_NAME);
  abgleichen();
  setInterval(() => {
    if (zustand.name && (geaendert || zustand.status === 'fehler') && zustand.status !== 'konflikt') hochladen();
  }, HOCHLADEN_MS);
  document.addEventListener('visibilitychange', () => {
    if (!zustand.name || zustand.status === 'konflikt') return;
    // Kurz warten, damit Spiele (z. B. Chipfabrik) beim Wegschalten noch speichern können.
    if (document.hidden) setTimeout(() => hochladen({ keepalive: true }), 50);
    else abgleichen();
  });
  window.addEventListener('pagehide', () => {
    if (zustand.name && geaendert && zustand.status !== 'konflikt') hochladen({ keepalive: true });
  });
}
