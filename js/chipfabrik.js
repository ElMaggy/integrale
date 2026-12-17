// Chipfabrik: Oberfläche des Klickspiels.
import * as L from './chipfabrik-logic.js?v=mxrese5a';
import { ICONS, UPGRADE_ICONS, KLEE, JETON, installiereDefs } from './chipfabrik-grafik.js?v=mxrese5a';

const KEY = 'integrale.chipfabrik';
const f = L.formatZahl;
const $ = (id) => document.getElementById(id);

installiereDefs();

// ---------------------------------------------------------------- Laden / Speichern
function lade() {
  try {
    return L.ladeZustand(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return L.neuerZustand();
  }
}
let s = lade();
function speichere() {
  s.zuletzt = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* Speicher voll oder gesperrt */
  }
}
addEventListener('pagehide', speichere);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) speichere();
  else nachholen();
});

// ---------------------------------------------------------------- Meldungen
function toast(titel, text, art = '') {
  const el = document.createElement('div');
  el.className = `cf-toast ${art}`;
  el.innerHTML = `<b></b><span></span>`;
  el.querySelector('b').textContent = titel;
  el.querySelector('span').textContent = text;
  $('cf-toasts').append(el);
  while ($('cf-toasts').children.length > 4) $('cf-toasts').firstChild.remove();
  setTimeout(() => el.classList.add('weg'), 4200);
  setTimeout(() => el.remove(), 4700);
}

/** Nach einer Pause ohne Nachzahlung weitermachen. */
function nachholen() {
  const now = Date.now();
  L.fortsetzen(s, now);
  letzterTick = now;
}

// ---------------------------------------------------------------- Jeton
const jeton = $('cf-jeton');
jeton.innerHTML = JETON;
// Nur ein Finger zählt: solange ein Finger auf dem Jeton liegt, werden weitere ignoriert.
let fingerAufJeton = null;
const fingerWeg = (e) => {
  if (e.pointerId === fingerAufJeton) fingerAufJeton = null;
};
addEventListener('pointerup', fingerWeg);
addEventListener('pointercancel', fingerWeg);
jeton.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
jeton.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (fingerAufJeton !== null || !e.isPrimary) return;
  fingerAufJeton = e.pointerId;
  const w = L.klick(s, Date.now());
  jeton.classList.remove('tipp');
  void jeton.offsetWidth;
  jeton.classList.add('tipp');
  schwebeText(`+${f(w, 1)}`, e.clientX, e.clientY);
  zeichneZaehler();
});
// Leertaste klickt den Jeton, egal wo der Fokus gerade liegt (gedrückt halten zählt nur einmal).
function tastenKlick() {
  const w = L.klick(s, Date.now());
  jeton.classList.remove('tipp');
  void jeton.offsetWidth;
  jeton.classList.add('tipp');
  const r = jeton.getBoundingClientRect();
  schwebeText(`+${f(w, 1)}`, r.left + r.width / 2, r.top + r.height / 3);
  zeichneZaehler();
}
const istEingabe = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
addEventListener('keydown', (e) => {
  const leer = e.code === 'Space' || e.key === ' ';
  const enterAufJeton = e.key === 'Enter' && document.activeElement === jeton;
  if ((!leer && !enterAufJeton) || istEingabe(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (!e.repeat) tastenKlick();
});
// Verhindert, dass die Leertaste zusätzlich einen fokussierten Knopf (z. B. Gebäude kaufen) auslöst.
addEventListener('keyup', (e) => {
  if ((e.code === 'Space' || e.key === ' ') && !istEingabe(e.target)) e.preventDefault();
});

function schwebeText(text, x, y, art = '') {
  const el = document.createElement('div');
  el.className = `cf-schwebe ${art}`;
  el.textContent = text;
  el.style.left = `${x + (Math.random() * 30 - 15)}px`;
  el.style.top = `${y - 10}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 1000);
}

// ---------------------------------------------------------------- Glücksklee
const kleeBtn = $('cf-klee');
kleeBtn.innerHTML = KLEE;
kleeBtn.addEventListener('click', (e) => {
  const r = L.klickeKlee(s, Date.now());
  kleeBtn.hidden = true;
  if (!r) return;
  schwebeText(r.titel + '!', e.clientX, e.clientY, 'gross');
  toast(r.titel, r.text, 'gruen');
  zeichneBuffs();
  pruefeErfolge();
});
function zeichneKlee() {
  if (!s.klee) {
    kleeBtn.hidden = true;
    return;
  }
  if (kleeBtn.hidden) {
    kleeBtn.style.left = `${s.klee.x * 100}vw`;
    kleeBtn.style.top = `${s.klee.y * 100}vh`;
    kleeBtn.hidden = false;
  }
  kleeBtn.classList.toggle('verblasst', s.klee.ende - Date.now() < 3000);
}

// ---------------------------------------------------------------- Kopf
function zeichneZaehler() {
  const now = Date.now();
  $('cf-chips').textContent = f(s.chips);
  const c = L.cps(s, now);
  $('cf-cps').textContent = f(c, 1);
  $('cf-mini-chips').textContent = f(s.chips);
  $('cf-mini-cps').textContent = f(c, 1);
  $('cf-cps').parentElement.classList.toggle('boost', L.buffCpsFaktor(s, now) > 1);
  $('cf-klickwert').textContent = f(L.klickWert(s, now), 1);
  document.title = `${f(s.chips)} Chips · Chipfabrik`;
}

let buffKey = '';
function zeichneBuffs() {
  const now = Date.now();
  const ul = $('cf-buffs');
  const key = s.buffs.map((b) => b.id + b.ende).join();
  if (key !== buffKey) {
    buffKey = key;
    ul.innerHTML = s.buffs
      .map((b) => `<li class="cf-buff ${b.id}"><b>${L.BUFFS[b.id].name}</b> <span>${L.buffText(b)}</span><i><u></u></i></li>`)
      .join('');
  }
  s.buffs.forEach((b, i) => {
    const li = ul.children[i];
    if (li) li.querySelector('u').style.width = `${Math.max(0, Math.min(1, (b.ende - now) / b.dauer)) * 100}%`;
  });
}

// ---------------------------------------------------------------- Lage des Jeton-Felds
const LAGE_KEY = 'integrale.chipfabrik.lage';
function setzeLage(pos) {
  if (!['links', 'mitte', 'rechts'].includes(pos)) pos = 'links';
  $('cf-layout').dataset.pos = pos;
  for (const b of $('cf-lage').children) b.classList.toggle('aktiv', b.dataset.pos === pos);
  try {
    localStorage.setItem(LAGE_KEY, pos);
  } catch {
    /* egal */
  }
}
$('cf-lage').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) setzeLage(b.dataset.pos);
});
setzeLage(localStorage.getItem(LAGE_KEY));

// ---------------------------------------------------------------- Gebäude
let menge = '1';
$('cf-menge').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  menge = b.dataset.menge;
  for (const x of $('cf-menge').children) x.classList.toggle('aktiv', x === b);
  zeichneGebaeude();
});

const gebListe = $('cf-gebaeude');
gebListe.innerHTML = L.GEBAEUDE.map(
  (g) => `<button type="button" class="cf-geb" data-id="${g.id}">
    <span class="icon">${ICONS[g.id]}</span>
    <span class="info"><b class="name">${g.name}</b><span class="preis"><i class="cf-muenze"></i><span></span></span><span class="prod"></span></span>
    <span class="anzahl">0</span>
  </button>`
).join('');
gebListe.addEventListener('click', (e) => {
  const b = e.target.closest('.cf-geb');
  if (!b || b.classList.contains('versteckt')) return;
  const id = b.dataset.id;
  const n = menge === 'max' ? L.maxKaufbar(s, id) : Number(menge);
  if (n > 0 && L.kaufeGebaeude(s, id, n)) {
    b.classList.remove('gekauft');
    void b.offsetWidth;
    b.classList.add('gekauft');
    pruefeErfolge();
    zeichneAlles();
  }
});

function zeichneGebaeude() {
  const gesamt = L.basisCps(s) || 1;
  const gm = L.globalMulti(s);
  for (const b of gebListe.children) {
    const id = b.dataset.id;
    const g = L.GEBAEUDE_MAP[id];
    const sichtbar = L.gebaeudeSichtbar(s, id);
    const n = s.gebaeude[id] || 0;
    let anzahl = menge === 'max' ? Math.max(1, L.maxKaufbar(s, id)) : Number(menge);
    const preis = L.gebaeudePreis(s, id, anzahl);
    b.classList.toggle('versteckt', !sichtbar);
    b.classList.toggle('teuer', preis > s.chips);
    b.querySelector('.name').textContent = sichtbar ? g.name : '???';
    b.querySelector('.preis span').textContent = (anzahl > 1 ? `${anzahl} Stück: ` : '') + f(preis);
    b.querySelector('.anzahl').textContent = n || '';
    const je = L.proStueck(s, id) * gm;
    b.querySelector('.prod').textContent = sichtbar
      ? n
        ? `je ${f(je, 1)}/s · ${f((je * n * 100) / gesamt, 1)} %`
        : `je ${f(je, 1)}/s`
      : '';
    b.title = sichtbar ? `${g.text}\nJedes Stück produziert ${f(je, 1)} Chips pro Sekunde.` : '';
  }
}

// ---------------------------------------------------------------- Upgrades
const upgListe = $('cf-upgrades');
let upgKey = null;
function upgradeIcon(u) {
  if (u.art === 'gebaeude') return `${ICONS[u.gebaeude]}<em>${u.stufe}</em>`;
  return UPGRADE_ICONS[u.art];
}
function zeichneUpgrades() {
  const liste = L.verfuegbareUpgrades(s);
  const key = liste.map((u) => u.id).join();
  if (key !== upgKey) {
    upgKey = key;
    upgListe.innerHTML = liste.length
      ? liste
          .map(
            (u) => `<button type="button" class="cf-upg" data-id="${u.id}" title="${u.text}">
          <span class="icon">${upgradeIcon(u)}</span>
          <span class="info"><b>${u.name}</b><small>${u.text}</small></span>
          <span class="preis"><i class="cf-muenze"></i>${f(u.preis)}</span>
        </button>`
          )
          .join('')
      : '<p class="cf-leer">Neue Upgrades erscheinen, sobald du mehr Gebäude besitzt.</p>';
  }
  let eins = false;
  for (const b of upgListe.querySelectorAll('.cf-upg')) {
    const teuer = L.UPGRADE_MAP[b.dataset.id].preis > s.chips;
    b.classList.toggle('teuer', teuer);
    if (!teuer) eins = true;
  }
  $('cf-alle-upgrades').disabled = !eins;
}
upgListe.addEventListener('click', (e) => {
  const b = e.target.closest('.cf-upg');
  if (b && L.kaufeUpgrade(s, b.dataset.id)) {
    pruefeErfolge();
    zeichneAlles();
  }
});
$('cf-alle-upgrades').addEventListener('click', () => {
  for (const u of L.verfuegbareUpgrades(s)) L.kaufeUpgrade(s, u.id);
  pruefeErfolge();
  zeichneAlles();
});

// ---------------------------------------------------------------- Tabs
let tab = sessionStorage.getItem('cf-tab') || 'tricks';
$('cf-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  tab = b.dataset.tab;
  sessionStorage.setItem('cf-tab', tab);
  zeichneTab(true);
});

const panel = $('cf-panel');
let tabKey = '';
function zeichneTab(neu = false) {
  for (const b of $('cf-tabs').children) b.classList.toggle('aktiv', b.dataset.tab === tab);
  TABS[tab](neu);
}

const gesperrt = (text) => `<div class="cf-gesperrt">${ICONS.geber.replace('<svg', '<svg class="schloss"')}<p>${text}</p></div>`;

const TABS = {
  tricks(neu) {
    if (!L.kartentricksOffen(s)) {
      if (neu || tabKey !== 'tricks-zu') panel.innerHTML = gesperrt('Kauf einen <b>Kartengeber</b>, um Kartentricks freizuschalten.');
      tabKey = 'tricks-zu';
      return;
    }
    if (neu || tabKey !== 'tricks') {
      tabKey = 'tricks';
      panel.innerHTML = `
        <h2>Kartentricks</h2>
        <p class="cf-erkl">Tricks kosten Konzentration. Sie lädt sich von selbst wieder auf, mehr Kartengeber vergrößern die Leiste.</p>
        <div class="cf-mana"><div class="cf-mana-balken"><u id="cf-mana-u"></u></div><span id="cf-mana-t"></span></div>
        <div class="cf-tricks">${L.TRICKS.map(
          (t) => `<button type="button" class="cf-trick" data-id="${t.id}"><b>${t.name}</b><small>${t.text}</small><span class="kosten"></span></button>`
        ).join('')}</div>`;
      panel.querySelector('.cf-tricks').addEventListener('click', (e) => {
        const b = e.target.closest('.cf-trick');
        if (!b) return;
        const r = L.wirkeTrick(s, b.dataset.id, Date.now());
        if (!r) return;
        toast(L.TRICKS.find((t) => t.id === b.dataset.id).name, r.text, r.ok ? 'gold' : 'rot');
        pruefeErfolge();
        zeichneAlles();
      });
    }
    const max = L.maxMana(s);
    $('cf-mana-u').style.width = `${(s.mana / max) * 100}%`;
    $('cf-mana-t').textContent = `${Math.floor(s.mana)} / ${max}`;
    for (const b of panel.querySelectorAll('.cf-trick')) {
      const k = L.trickKosten(s, L.TRICKS.find((t) => t.id === b.dataset.id));
      b.querySelector('.kosten').textContent = `${k} Konzentration`;
      b.disabled = s.mana < k;
    }
  },

  boerse(neu) {
    if (!L.boerseOffen(s)) {
      if (neu || tabKey !== 'boerse-zu') panel.innerHTML = gesperrt('Kauf einen <b>Spielautomaten</b>, um die Chipbörse freizuschalten.');
      tabKey = 'boerse-zu';
      return;
    }
    if (neu || tabKey !== 'boerse') {
      tabKey = 'boerse';
      panel.innerHTML = `
        <h2>Chipbörse</h2>
        <p class="cf-erkl">Kurse ändern sich jede Minute. Ein Kurspunkt ist so viel wert wie eine Sekunde deiner höchsten Produktion in dieser Runde: <b id="cf-einheit"></b> Chips.
        <span id="cf-gebuehr"></span> Nächster Kurs in <b id="cf-takt"></b>.</p>
        <div class="cf-aktien">${L.AKTIEN.map(
          (a) => `<div class="cf-aktie" data-id="${a.id}">
            <div class="kopf"><b>${a.id}</b><span>${a.name}</span></div>
            <svg class="verlauf" viewBox="0 0 100 30" preserveAspectRatio="none"><polyline fill="none" stroke-width="1.5"/></svg>
            <div class="kurs"><span class="wert"></span><span class="delta"></span></div>
            <div class="besitz"></div>
            <div class="knoepfe">
              <button type="button" class="btn klein" data-kauf="1">+1</button>
              <button type="button" class="btn klein" data-kauf="10">+10</button>
              <button type="button" class="btn klein gold" data-kauf="max">Max</button>
              <button type="button" class="btn klein" data-verkauf="1">−1</button>
              <button type="button" class="btn klein" data-verkauf="alle">Alle</button>
            </div>
          </div>`
        ).join('')}</div>
        <p class="cf-erkl">Gewinn an der Börse bisher: <b id="cf-boerse-gewinn"></b></p>`;
      panel.querySelector('.cf-aktien').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const id = b.closest('.cf-aktie').dataset.id;
        if (b.dataset.kauf) {
          const n = b.dataset.kauf === 'max' ? L.aktienKaufbar(s, id) : Number(b.dataset.kauf);
          L.kaufeAktie(s, id, n);
        } else {
          L.verkaufeAktie(s, id, b.dataset.verkauf === 'alle' ? s.aktien[id].anzahl : 1);
        }
        pruefeErfolge();
        zeichneAlles();
      });
    }
    const einheit = L.kursEinheit(s);
    $('cf-einheit').textContent = f(einheit, 1);
    $('cf-gebuehr').textContent = L.boerseGebuehr(s) ? 'Beim Kauf fallen 2 % Gebühr an.' : 'Dank Börsenlizenz ohne Gebühr.';
    $('cf-takt').textContent = L.formatDauer((s.naechsterKurs - Date.now()) / 1000 + 1);
    const g = $('cf-boerse-gewinn');
    g.textContent = f(s.boerseGewinn);
    g.className = s.boerseGewinn >= 0 ? 'plus' : 'minus';
    const limit = L.aktienLimit(s);
    for (const el of panel.querySelectorAll('.cf-aktie')) {
      const x = s.aktien[el.dataset.id];
      const v = x.verlauf.length ? x.verlauf : [x.kurs];
      const vorher = v.length > 1 ? v[v.length - 2] : x.kurs;
      const d = x.kurs - vorher;
      el.querySelector('.wert').textContent = f(x.kurs, 2);
      const de = el.querySelector('.delta');
      de.textContent = `${d >= 0 ? '▲' : '▼'} ${f(Math.abs(d), 2)}`;
      de.className = `delta ${d >= 0 ? 'plus' : 'minus'}`;
      const lo = Math.min(...v);
      const hi = Math.max(...v);
      const pts = v.map((k, i) => `${(i / Math.max(1, v.length - 1)) * 100},${28 - ((k - lo) / (hi - lo || 1)) * 26}`).join(' ');
      const pl = el.querySelector('polyline');
      pl.setAttribute('points', pts);
      pl.setAttribute('stroke', v[v.length - 1] >= v[0] ? '#5dff8a' : '#ff6b6b');
      el.querySelector('.besitz').innerHTML = x.anzahl
        ? `${x.anzahl} / ${limit} Stück · Einstand ${f(x.einstand / einheit, 2)} · Wert ${f(x.anzahl * x.kurs * einheit)} Chips`
        : `0 / ${limit} Stück · 1 Stück kostet ${f(x.kurs * einheit * (1 + L.boerseGebuehr(s)))} Chips`;
      el.querySelector('[data-kauf="1"]').disabled = L.aktienKaufbar(s, el.dataset.id) < 1;
      el.querySelector('[data-kauf="10"]').disabled = L.aktienKaufbar(s, el.dataset.id) < 10;
      el.querySelector('[data-kauf="max"]').disabled = L.aktienKaufbar(s, el.dataset.id) < 1;
      el.querySelector('[data-verkauf="1"]').disabled = x.anzahl < 1;
      el.querySelector('[data-verkauf="alle"]').disabled = x.anzahl < 1;
    }
  },

  erfolge(neu) {
    const key = 'erfolge' + s.erfolge.length;
    if (!neu && tabKey === key) return;
    tabKey = key;
    const gruppen = {};
    for (const e of L.ERFOLGE) (gruppen[e.gruppe] ||= []).push(e);
    panel.innerHTML = `
      <h2>Erfolge</h2>
      <p class="cf-erkl"><b>${s.erfolge.length} von ${L.ERFOLGE.length}</b> geschafft. Jeder Erfolg bringt Ruhm: zusammen <b>+${f(L.ruhmBonus(s), 1)} %</b> Produktion${
        L.ruhmFaktor(s) > 1 ? ` (${f(L.ruhmFaktor(s), 1)} % pro Erfolg)` : ' (1 % pro Erfolg)'
      }.</p>
      ${Object.entries(gruppen)
        .map(
          ([name, liste]) => `<h3>${name}</h3><div class="cf-erfolge">${liste
            .map((e) => {
              const ok = s.erfolge.includes(e.id);
              return `<div class="cf-erfolg${ok ? ' ok' : ''}"><span class="pokal">${ok ? '🏆' : '🔒'}</span><b>${e.name}</b><small>${e.text}</small></div>`;
            })
            .join('')}</div>`
        )
        .join('')}`;
  },

  neu(neu) {
    const gewinn = L.diamantenGewinn(s);
    const key = `neu${s.diamanten}|${s.diaUpgrades.length}|${gewinn}|${s.prestige}`;
    if (neu || tabKey !== key) {
      tabKey = key;
      panel.innerHTML = `
        <h2>Neueröffnung</h2>
        <p class="cf-erkl">Schließ deine Fabrik und eröffne sie neu. Chips, Gebäude, Upgrades und Aktien gehen verloren, dafür bekommst du
        Diamanten. Jeder Diamant gibt <b>dauerhaft +${L.hatDia(s, 'schliff') ? '1,5' : '1'} %</b> Produktion und kann im Diamantladen ausgegeben werden. Erfolge bleiben erhalten.</p>
        <div class="cf-dia-box">
          <div><span class="label">Diamanten-Prestige</span><b>${f(s.prestige)}</b><small>+${f(L.diamantBonus(s), 1)} % Produktion</small></div>
          <div><span class="label">Zum Ausgeben</span><b>${f(s.diamanten)}</b><small>im Diamantladen</small></div>
          <div><span class="label">Bei Neueröffnung</span><b class="${gewinn ? 'plus' : ''}">+${f(gewinn)}</b><small id="cf-naechster"></small></div>
        </div>
        <button type="button" class="btn gold" id="cf-neu-btn" ${gewinn ? '' : 'disabled'}>Neu eröffnen (+${f(gewinn)} Diamanten)</button>
        <h3>Diamantladen</h3>
        <div class="cf-dialaden">${L.DIAMANT_UPGRADES.map((u) => {
          const hat = L.hatDia(s, u.id);
          return `<button type="button" class="cf-dia${hat ? ' hat' : ''}" data-id="${u.id}" ${hat || s.diamanten < u.preis ? 'disabled' : ''}>
            <span class="icon">${UPGRADE_ICONS.diamant}</span><span class="info"><b>${u.name}</b><small>${u.text}</small></span>
            <span class="preis">${hat ? 'Gekauft' : `${f(u.preis)} ♦`}</span></button>`;
        }).join('')}</div>`;
      let sicher = false;
      $('cf-neu-btn').addEventListener('click', (e) => {
        if (!sicher) {
          sicher = true;
          e.target.textContent = 'Wirklich neu eröffnen? Nochmal tippen';
          e.target.classList.add('warnung');
          setTimeout(() => {
            sicher = false;
            tabKey = '';
          }, 4000);
          return;
        }
        const g = L.neueroeffnung(s, Date.now());
        if (g) {
          toast('Neueröffnung!', `Du hast ${f(g)} Diamanten bekommen.`, 'gold');
          upgKey = null;
          pruefeErfolge();
          speichere();
          zeichneAlles(true);
        }
      });
      panel.querySelector('.cf-dialaden').addEventListener('click', (e) => {
        const b = e.target.closest('.cf-dia');
        if (b && L.kaufeDiamantUpgrade(s, b.dataset.id)) {
          toast('Diamant-Upgrade', L.DIAMANT_MAP[b.dataset.id].name, 'gold');
          speichere();
          zeichneAlles(true);
        }
      });
    }
    const n = $('cf-naechster');
    if (n) n.textContent = `nächster bei ${f(L.naechsterDiamantBei(s))} Chips insgesamt (jetzt ${f(s.gesamtVerdient)})`;
  },

  statistik(neu) {
    const now = Date.now();
    const zeilen = [
      ['Chips in dieser Runde verdient', f(s.rundeVerdient)],
      ['Chips insgesamt verdient', f(s.gesamtVerdient)],
      ['Chips pro Sekunde (ohne Buffs)', f(L.basisCps(s), 1)],
      ['Höchste Produktion dieser Runde', f(s.hoechsteCps, 1)],
      ['Klicks (Runde / gesamt)', `${f(s.klicks)} / ${f(s.klicksGesamt)}`],
      ['Erklickte Chips (Runde / gesamt)', `${f(s.handgemacht)} / ${f(s.handgemachtGesamt)}`],
      ['Gebäude', f(L.gebaeudeSumme(s))],
      ['Upgrades', `${s.upgrades.length} / ${L.UPGRADES.length}`],
      ['Glücksklee gefunden', f(s.kleeGeklickt)],
      ['Kartentricks vorgeführt', f(s.tricksGesamt)],
      ['Neueröffnungen', f(s.neueroeffnungen)],
      ['Produktionsbonus durch Erfolge', `+${f(L.ruhmBonus(s), 1)} %`],
      ['Produktionsbonus durch Diamanten', `+${f(L.diamantBonus(s), 1)} %`],
      ['Fabrik geöffnet (insgesamt)', L.formatDauer(s.offenSekunden)],
      ['Diese Runde läuft seit', L.formatDauer((now - s.rundeStart) / 1000)],
      ['Gespielt seit', new Date(s.spielStart).toLocaleDateString('de-DE')],
    ];
    if (neu || tabKey !== 'statistik') {
      tabKey = 'statistik';
      panel.innerHTML = `<h2>Statistik</h2><table class="tabelle cf-stat"><tbody></tbody></table>
        <h3>Spielstand</h3>
        <p class="cf-erkl">Der Spielstand liegt nur in diesem Browser. Zurücksetzen löscht alles, auch Diamanten und Erfolge.</p>
        <button type="button" class="btn klein" id="cf-reset">Spielstand komplett löschen</button>`;
      let sicher = false;
      $('cf-reset').addEventListener('click', (e) => {
        if (!sicher) {
          sicher = true;
          e.target.textContent = 'Wirklich alles löschen? Nochmal tippen';
          e.target.classList.add('warnung');
          setTimeout(() => {
            sicher = false;
            e.target.textContent = 'Spielstand komplett löschen';
            e.target.classList.remove('warnung');
          }, 4000);
          return;
        }
        s = L.neuerZustand();
        upgKey = null;
        speichere();
        zeichneAlles(true);
      });
    }
    panel.querySelector('tbody').innerHTML = zeilen.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  },
};

// ---------------------------------------------------------------- Erfolge
function pruefeErfolge() {
  for (const e of L.pruefeErfolge(s)) toast('Erfolg: ' + e.name, e.text, 'erfolg');
}

// ---------------------------------------------------------------- Schleife
function zeichneAlles(tabNeu = false) {
  zeichneZaehler();
  zeichneBuffs();
  zeichneKlee();
  zeichneUpgrades();
  zeichneGebaeude();
  zeichneTab(tabNeu);
}

let letzterTick = Date.now();
let zaehler = 0;
setInterval(() => {
  const now = Date.now();
  const dt = (now - letzterTick) / 1000;
  // Im Hintergrund oder nach einer Pause (z. B. iPad gesperrt) wird nichts produziert.
  if (document.hidden || dt > 2) {
    nachholen();
    return;
  }
  letzterTick = now;
  const ev = L.tick(s, dt, now);
  zaehler++;
  zeichneZaehler();
  zeichneBuffs();
  zeichneKlee();
  if (ev.kleeNeu) kleeBtn.classList.add('neu');
  if (zaehler % 3 === 0) {
    zeichneUpgrades();
    zeichneGebaeude();
  }
  if (zaehler % 5 === 0 || ev.kursTakt) zeichneTab();
  if (zaehler % 10 === 0) pruefeErfolge();
  if (zaehler % 50 === 0) speichere();
}, 100);

nachholen();
zeichneAlles(true);
