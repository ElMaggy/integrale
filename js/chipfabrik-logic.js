// Chipfabrik: Spiellogik des Klickspiels (ohne DOM, daher in Node testbar).
// Eigene Spielwährung "Chips", getrennt vom gemeinsamen Guthaben der Seite.

/** Zufallszahl in [0, 1) aus dem Zufallsgenerator des Geräts. Austauschbar für Tests. */
let rnd = () => {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return b[0] / 0x100000000;
};
export function setRandom(fn) {
  rnd = fn;
}

// ---------------------------------------------------------------- Zahlen
const NAMEN = [
  [1e63, 'Dezilliarden', 'Dezilliarde'],
  [1e60, 'Dezillionen', 'Dezillion'],
  [1e57, 'Nonilliarden', 'Nonilliarde'],
  [1e54, 'Nonillionen', 'Nonillion'],
  [1e51, 'Oktilliarden', 'Oktilliarde'],
  [1e48, 'Oktillionen', 'Oktillion'],
  [1e45, 'Septilliarden', 'Septilliarde'],
  [1e42, 'Septillionen', 'Septillion'],
  [1e39, 'Sextilliarden', 'Sextilliarde'],
  [1e36, 'Sextillionen', 'Sextillion'],
  [1e33, 'Quintilliarden', 'Quintilliarde'],
  [1e30, 'Quintillionen', 'Quintillion'],
  [1e27, 'Quadrilliarden', 'Quadrilliarde'],
  [1e24, 'Quadrillionen', 'Quadrillion'],
  [1e21, 'Trilliarden', 'Trilliarde'],
  [1e18, 'Trillionen', 'Trillion'],
  [1e15, 'Billiarden', 'Billiarde'],
  [1e12, 'Billionen', 'Billion'],
  [1e9, 'Milliarden', 'Milliarde'],
  [1e6, 'Millionen', 'Million'],
];
const fmt = (n, stellen) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: stellen, minimumFractionDigits: 0 }).format(n);

/** Deutsche Zahlendarstellung: 1.234, 12,5 Millionen, 3,21 Trilliarden. */
export function formatZahl(n, stellenKlein = 0) {
  if (!Number.isFinite(n)) return '∞';
  if (n < 0) return '−' + formatZahl(-n, stellenKlein);
  if (n < 1e6) return fmt(n < 1000 ? Math.floor(n * 10 ** stellenKlein) / 10 ** stellenKlein : Math.floor(n), n < 1000 ? stellenKlein : 0);
  if (n >= 1e66) return n.toExponential(3).replace('.', ',').replace('e+', ' × 10^');
  for (const [w, viele, eins] of NAMEN) {
    if (n >= w) {
      const x = Math.floor((n / w) * 1000) / 1000;
      return `${fmt(x, 3)} ${x === 1 ? eins : viele}`;
    }
  }
  return fmt(n, 0);
}

/** Zeitdauer wie "3 Std. 12 Min." */
export function formatDauer(sek) {
  sek = Math.max(0, Math.floor(sek));
  const t = Math.floor(sek / 86400);
  const h = Math.floor((sek % 86400) / 3600);
  const m = Math.floor((sek % 3600) / 60);
  const x = sek % 60;
  if (t) return `${t} T. ${h} Std.`;
  if (h) return `${h} Std. ${m} Min.`;
  if (m) return `${m} Min. ${x} s`;
  return `${x} s`;
}

export const PREIS_FAKTOR = 1.15;
export const SPEICHER_VERSION = 1;

// ---------------------------------------------------------------- Gebäude
export const GEBAEUDE = [
  { id: 'stapler', name: 'Chip-Stapler', mehrzahl: 'Chip-Stapler', preis: 15, cps: 0.1, text: 'Stapelt fleißig Chips, einen nach dem anderen.' },
  { id: 'becher', name: 'Würfelbecher', mehrzahl: 'Würfelbecher', preis: 120, cps: 1.2, text: 'Schüttelt Chips aus dem Nichts.' },
  { id: 'geber', name: 'Kartengeber', mehrzahl: 'Kartengeber', preis: 1300, cps: 9, text: 'Teilt Karten aus und kassiert dabei ab.' },
  { id: 'automat', name: 'Spielautomat', mehrzahl: 'Spielautomaten', preis: 14000, cps: 52, text: 'Blinkt, klingelt und spuckt Chips aus.' },
  { id: 'roulette', name: 'Roulettetisch', mehrzahl: 'Roulettetische', preis: 160000, cps: 290, text: 'Die Kugel rollt, die Chips rollen mit.' },
  { id: 'poker', name: 'Pokerraum', mehrzahl: 'Pokerräume', preis: 1.8e6, cps: 1600, text: 'Rauchfreie Turniere rund um die Uhr.' },
  { id: 'rennbahn', name: 'Pferderennbahn', mehrzahl: 'Pferderennbahnen', preis: 2.4e7, cps: 9000, text: 'Jedes Rennen bringt neue Chips ins Ziel.' },
  { id: 'schiff', name: 'Casino-Schiff', mehrzahl: 'Casino-Schiffe', preis: 4e8, cps: 50000, text: 'Schwimmende Spielsäle auf allen Meeren.' },
  { id: 'palast', name: 'Wüstenpalast', mehrzahl: 'Wüstenpaläste', preis: 6.5e9, cps: 300000, text: 'Neonlichter mitten in der Wüste.' },
  { id: 'mond', name: 'Mondcasino', mehrzahl: 'Mondcasinos', preis: 9e10, cps: 1.8e6, text: 'Bei geringer Schwerkraft fallen Chips langsamer, aber öfter.' },
  { id: 'dimension', name: 'Glücksdimension', mehrzahl: 'Glücksdimensionen', preis: 1.3e12, cps: 1.1e7, text: 'Ein Paralleluniversum, in dem immer die Sieben fällt.' },
];
export const GEBAEUDE_MAP = Object.fromEntries(GEBAEUDE.map((g, i) => [g.id, { ...g, index: i }]));

// ---------------------------------------------------------------- Upgrades
const STUFEN = [
  { ab: 1, faktor: 10, adj: 'Polierte' },
  { ab: 5, faktor: 50, adj: 'Verbesserte' },
  { ab: 25, faktor: 500, adj: 'Vergoldete' },
  { ab: 50, faktor: 5e4, adj: 'Diamantbesetzte' },
  { ab: 100, faktor: 5e6, adj: 'Legendäre' },
  { ab: 150, faktor: 5e8, adj: 'Mythische' },
  { ab: 200, faktor: 5e10, adj: 'Kosmische' },
  { ab: 250, faktor: 5e12, adj: 'Göttliche' },
];
const ROEMISCH = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

/**
 * Jedes Upgrade: id, name, text, preis, art, bedingung(state) und Effektdaten.
 * art: 'gebaeude' (×2 auf ein Gebäude), 'klick' (×2 Klick), 'klickCps' (+1 % CpS je Klick),
 * 'global' (+x % Produktion), 'ruhm' (Erfolge wirken stärker), 'klee' (Klee öfter/länger).
 */
export const UPGRADES = [];
for (const g of GEBAEUDE) {
  STUFEN.forEach((s, i) => {
    UPGRADES.push({
      id: `${g.id}-${i + 1}`,
      name: `${s.adj} ${g.mehrzahl}`,
      text: `${g.mehrzahl} produzieren doppelt so viel.`,
      preis: g.preis * s.faktor,
      art: 'gebaeude',
      gebaeude: g.id,
      stufe: ROEMISCH[i],
      bedingung: (st) => (st.gebaeude[g.id] || 0) >= s.ab,
    });
  });
}
[
  ['Flinke Finger', 100, 1],
  ['Zauberhände', 600, 1],
  ['Goldhandschuh', 12000, 10],
].forEach(([name, preis, ab], i) =>
  UPGRADES.push({
    id: `klick-${i + 1}`,
    name,
    text: 'Klicks und Chip-Stapler bringen doppelt so viel.',
    preis,
    art: 'klick',
    bedingung: (st) => (st.gebaeude.stapler || 0) >= ab,
  })
);
['Glückshand', 'Midas-Griff', 'Sternenfinger', 'Kometenklick', 'Urknall-Tippen', 'Allmachtsklick'].forEach((name, i) => {
  const preis = 5e4 * 100 ** i;
  UPGRADES.push({
    id: `klickcps-${i + 1}`,
    name,
    text: 'Jeder Klick bringt zusätzlich 1 % deiner Chips pro Sekunde.',
    preis,
    art: 'klickCps',
    bedingung: (st) => st.handgemacht >= preis / 50,
  });
});
['Neonreklame', 'Kristalllüster', 'Livemusik', 'VIP-Lounge', 'Privatjet-Shuttle', 'Eigene Insel', 'Orbitalstation'].forEach((name, i) => {
  const preis = 5e5 * 1000 ** i;
  UPGRADES.push({
    id: `global-${i + 1}`,
    name,
    text: 'Die gesamte Produktion steigt um 15 %.',
    preis,
    art: 'global',
    prozent: 15,
    bedingung: (st) => st.rundeVerdient >= preis / 5,
  });
});
[
  ['Pressemappe', 5, 1e5],
  ['Autogrammstunde', 15, 1e8],
  ['Ruhmeshalle', 30, 1e11],
  ['Walk of Fame', 50, 1e14],
  ['Legendenstatus', 75, 1e17],
  ['Unsterblicher Ruf', 100, 1e20],
].forEach(([name, ab, preis], i) =>
  UPGRADES.push({
    id: `ruhm-${i + 1}`,
    name,
    text: 'Jeder Erfolg gibt 50 % mehr Produktionsbonus.',
    preis,
    art: 'ruhm',
    bedingung: (st) => st.erfolge.length >= ab,
  })
);
[
  ['Glücksbringer', 3, 77777, 'Glücksklee erscheint 10 % öfter.', 'oefter'],
  ['Hufeisen', 7, 7.77e6, 'Buffs vom Glücksklee halten 10 % länger.', 'laenger'],
  ['Marienkäfer', 27, 7.77e8, 'Glücksklee erscheint 10 % öfter.', 'oefter'],
  ['Sternschnuppe', 77, 7.77e11, 'Buffs vom Glücksklee halten 10 % länger.', 'laenger'],
].forEach(([name, ab, preis, text, effekt], i) =>
  UPGRADES.push({ id: `klee-${i + 1}`, name, text, preis, art: 'klee', effekt, bedingung: (st) => st.kleeGeklickt >= ab })
);
export const UPGRADE_MAP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

// ---------------------------------------------------------------- Diamant-Upgrades (bleiben bei Neueröffnung)
export const DIAMANT_UPGRADES = [
  { id: 'pfennig', name: 'Glückspfennig', preis: 1, text: 'Glücksklee erscheint 5 % öfter.' },
  { id: 'nacht1', name: 'Nachtschicht', preis: 3, text: 'Offline-Produktion steigt von 25 % auf 60 %.' },
  { id: 'start', name: 'Startkapital', preis: 5, text: 'Jede neue Runde beginnt mit 10 Chip-Staplern und 1.000 Chips.' },
  { id: 'finger', name: 'Diamantfinger', preis: 10, text: 'Klicks bringen dauerhaft doppelt so viel.' },
  { id: 'schliff', name: 'Feiner Schliff', preis: 25, text: 'Jeder Diamant gibt +1,5 % statt +1 % Produktion.' },
  { id: 'ewig', name: 'Ewiges Glück', preis: 50, text: 'Alle Buffs halten 10 % länger.' },
  { id: 'vier', name: 'Vierblättrig', preis: 77, text: 'Glücksklee erscheint 10 % öfter und bleibt doppelt so lange liegen.' },
  { id: 'boerse', name: 'Börsenlizenz', preis: 100, text: 'Keine Gebühr an der Chipbörse und doppeltes Aktienlimit.' },
  { id: 'magier', name: 'Kartenmagier', preis: 150, text: 'Konzentration lädt 50 % schneller.' },
  { id: 'ruhm', name: 'Diamantener Ruhm', preis: 300, text: 'Erfolge geben 50 % mehr Produktionsbonus.' },
  { id: 'rabatt', name: 'Baurabatt', preis: 500, text: 'Alle Gebäude kosten 5 % weniger.' },
  { id: 'nacht2', name: 'Rund um die Uhr', preis: 1000, text: 'Offline-Produktion steigt auf 100 %.' },
];
export const DIAMANT_MAP = Object.fromEntries(DIAMANT_UPGRADES.map((u) => [u.id, u]));

// ---------------------------------------------------------------- Buffs
export const BUFFS = {
  straehne: { name: 'Glückssträhne', text: 'Produktion ×7', dauer: 77, cps: 7 },
  fieber: { name: 'Fingerfieber', text: 'Klicks ×555', dauer: 13, klick: 555 },
  hausvorteil: { name: 'Hausvorteil', dauer: 30 },
  haende: { name: 'Schnelle Hände', text: 'Klicks ×10', dauer: 60, klick: 10 },
  gezinkt: { name: 'Gezinkte Würfel', text: 'Produktion ×3', dauer: 90, cps: 3 },
  pech: { name: 'Pech gehabt', text: 'Produktion ×0,5', dauer: 60, cps: 0.5 },
};

// ---------------------------------------------------------------- Kartentricks (Minispiel 1)
export const TRICKS = [
  { id: 'ass', name: 'Ass im Ärmel', basis: 8, anteil: 0.2, text: 'Gibt dir sofort so viele Chips, wie deine Fabrik in 30 Minuten produziert, aber höchstens 15 % der Chips, die du gerade hast.' },
  { id: 'hut', name: 'Klee aus dem Hut', basis: 15, anteil: 0.4, text: 'Lässt sofort einen Glücksklee erscheinen.' },
  { id: 'haende', name: 'Schnelle Hände', basis: 6, anteil: 0.1, text: 'Klicks ×10 für 60 Sekunden.' },
  { id: 'gezinkt', name: 'Gezinkte Würfel', basis: 10, anteil: 0.25, text: '70 %: Produktion ×3 für 90 s. 30 %: Produktion ×0,5 für 60 s.' },
  { id: 'boden', name: 'Doppelter Boden', basis: 12, anteil: 0.3, text: 'Alle laufenden Buffs halten 30 Sekunden länger.' },
];

// ---------------------------------------------------------------- Chipbörse (Minispiel 2)
export const AKTIEN = [
  { id: 'GLZ', name: 'Glanzlicht AG', mittel: 12, vola: 1.2 },
  { id: 'WRF', name: 'Würfelwerk', mittel: 25, vola: 2.5 },
  { id: 'NEO', name: 'Neonbau', mittel: 40, vola: 5 },
  { id: 'KHH', name: 'Kartenhaus Holding', mittel: 60, vola: 9 },
  { id: 'MND', name: 'Mondfahrt GmbH', mittel: 90, vola: 16 },
];
export const BOERSE_TAKT = 60; // Sekunden pro Kursänderung

// ---------------------------------------------------------------- Erfolge
const zahlStufen = (zahlen, fn) => zahlen.map(fn);
export const ERFOLGE = [
  ...zahlStufen([1e3, 1e5, 1e6, 1e8, 1e9, 1e11, 1e12, 1e14, 1e15, 1e17, 1e18, 1e21, 1e24, 1e27, 1e30, 1e33], (n, i) => ({
    id: `verdient-${i}`,
    gruppe: 'Chips',
    name: ['Erste Münzen', 'Kleingeld', 'Sparbuch', 'Tresor', 'Goldgrube', 'Bankhaus', 'Notenpresse', 'Geldspeicher', 'Staatsschatz', 'Zentralbank', 'Planetenvermögen', 'Sternenkasse', 'Galaxienbank', 'Universalkapital', 'Multiversum-Fonds', 'Unendlichkeitskonto'][i],
    text: `Verdiene insgesamt ${formatZahl(n)} Chips.`,
    pruef: (s) => s.gesamtVerdient >= n,
  })),
  ...zahlStufen([1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e8, 1e10, 1e12, 1e15, 1e18], (n, i) => ({
    id: `cps-${i}`,
    gruppe: 'Produktion',
    name: ['Es läuft', 'Fließband', 'Akkordarbeit', 'Hochbetrieb', 'Volldampf', 'Turbo', 'Chipflut', 'Chiplawine', 'Chiptsunami', 'Chipsupernova', 'Chipquasar', 'Chipurknall'][i],
    text: `Erreiche ${formatZahl(n)} Chips pro Sekunde.`,
    pruef: (s) => basisCps(s) >= n,
  })),
  ...zahlStufen([1, 100, 1000, 5000, 25000], (n, i) => ({
    id: `klicks-${i}`,
    gruppe: 'Klicks',
    name: ['Erster Klick', 'Fingerübung', 'Klickmaschine', 'Sehnenscheide', 'Unermüdlich'][i],
    text: `Klicke ${formatZahl(n)}-mal auf den Jeton.`,
    pruef: (s) => s.klicksGesamt >= n,
  })),
  ...zahlStufen([1e3, 1e6, 1e9, 1e12, 1e15], (n, i) => ({
    id: `hand-${i}`,
    gruppe: 'Klicks',
    name: ['Handarbeit', 'Handwerk', 'Meisterhand', 'Goldene Hand', 'Göttliche Hand'][i],
    text: `Erklicke insgesamt ${formatZahl(n)} Chips.`,
    pruef: (s) => s.handgemachtGesamt >= n,
  })),
  ...GEBAEUDE.flatMap((g) =>
    [1, 50, 100, 200].map((n, i) => ({
      id: `geb-${g.id}-${n}`,
      gruppe: 'Gebäude',
      name: [`Ein ${g.name}`, `${g.mehrzahl} im Dutzend`, `Hundert ${g.mehrzahl}`, `${g.mehrzahl} ohne Ende`][i],
      text: `Besitze ${n === 1 ? 'einen' : n} ${n === 1 ? g.name : g.mehrzahl}.`,
      pruef: (s) => (s.gebaeude[g.id] || 0) >= n,
    }))
  ),
  ...zahlStufen([100, 500, 1000, 2000], (n, i) => ({
    id: `alle-${n}`,
    gruppe: 'Gebäude',
    name: ['Bauherr', 'Baulöwe', 'Städteplaner', 'Weltenbauer'][i],
    text: `Besitze ${formatZahl(n)} Gebäude gleichzeitig.`,
    pruef: (s) => gebaeudeSumme(s) >= n,
  })),
  ...zahlStufen([10, 50, 100], (n, i) => ({
    id: `upg-${n}`,
    gruppe: 'Upgrades',
    name: ['Modernisierer', 'Tüftler', 'Perfektionist'][i],
    text: `Kaufe ${n} Upgrades in einer Runde.`,
    pruef: (s) => s.upgrades.length >= n,
  })),
  ...zahlStufen([1, 7, 27, 77, 277], (n, i) => ({
    id: `klee-${n}`,
    gruppe: 'Glück',
    name: ['Glückspilz', 'Kleesammler', 'Kleeblattwiese', 'Glückskind', 'Fortunas Liebling'][i],
    text: `Klicke ${n === 1 ? 'einen' : n} Glücksklee.`,
    pruef: (s) => s.kleeGeklickt >= n,
  })),
  { id: 'combo-2', gruppe: 'Glück', name: 'Doppelpack', text: 'Habe zwei Buffs gleichzeitig aktiv.', pruef: (s) => s.buffs.length >= 2 },
  { id: 'combo-3', gruppe: 'Glück', name: 'Hattrick', text: 'Habe drei Buffs gleichzeitig aktiv.', pruef: (s) => s.buffs.length >= 3 },
  { id: 'reset-1', gruppe: 'Neueröffnung', name: 'Neuer Anstrich', text: 'Eröffne deine Fabrik einmal neu.', pruef: (s) => s.neueroeffnungen >= 1 },
  { id: 'reset-10', gruppe: 'Neueröffnung', name: 'Serienunternehmer', text: 'Eröffne deine Fabrik zehnmal neu.', pruef: (s) => s.neueroeffnungen >= 10 },
  ...zahlStufen([10, 100, 1000, 10000], (n, i) => ({
    id: `dia-${n}`,
    gruppe: 'Neueröffnung',
    name: ['Funkeln', 'Schatzkiste', 'Diamantmine', 'Kronjuwelen'][i],
    text: `Besitze ${formatZahl(n)} Diamanten-Prestige.`,
    pruef: (s) => s.prestige >= n,
  })),
  ...zahlStufen([1, 50, 250], (n, i) => ({
    id: `trick-${n}`,
    gruppe: 'Minispiele',
    name: ['Simsalabim', 'Taschenspieler', 'Großmeister der Tricks'][i],
    text: `Führe ${n === 1 ? 'einen' : n} Kartentrick${n === 1 ? '' : 's'} vor.`,
    pruef: (s) => s.tricksGesamt >= n,
  })),
  { id: 'pech', gruppe: 'Minispiele', name: 'Ertappt', text: 'Lass dich mit gezinkten Würfeln erwischen.', pruef: (s) => s.pechGehabt >= 1 },
  { id: 'boerse-1', gruppe: 'Minispiele', name: 'Erste Order', text: 'Handle an der Chipbörse.', pruef: (s) => s.boerseTrades >= 1 },
  { id: 'boerse-h', gruppe: 'Minispiele', name: 'Gutes Händchen', text: 'Mach an der Börse eine Stunde Produktion Gewinn.', pruef: (s) => s.boerseGewinn >= basisCps(s) * 3600 && s.boerseGewinn > 0 },
  { id: 'boerse-t', gruppe: 'Minispiele', name: 'Wolf der Chipstraße', text: 'Mach an der Börse einen Tag Produktion Gewinn.', pruef: (s) => s.boerseGewinn >= basisCps(s) * 86400 && s.boerseGewinn > 0 },
  { id: 'offline', gruppe: 'Sonstiges', name: 'Die Fabrik schläft nie', text: 'Komm zurück und kassiere Offline-Produktion.', pruef: (s) => s.offlineKassiert >= 1 },
  { id: 'sparsam', gruppe: 'Sonstiges', name: 'Sparfuchs', text: 'Habe 1 Million Chips, ohne ein Gebäude zu besitzen.', pruef: (s) => s.chips >= 1e6 && gebaeudeSumme(s) === 0 },
];
export const ERFOLG_MAP = Object.fromEntries(ERFOLGE.map((e) => [e.id, e]));

// ---------------------------------------------------------------- Zustand
export function neuerZustand(now = Date.now()) {
  return {
    v: SPEICHER_VERSION,
    chips: 0,
    rundeVerdient: 0,
    gesamtVerdient: 0,
    handgemacht: 0,
    handgemachtGesamt: 0,
    klicks: 0,
    klicksGesamt: 0,
    gebaeude: {},
    upgrades: [],
    erfolge: [],
    prestige: 0,
    diamanten: 0,
    diaUpgrades: [],
    neueroeffnungen: 0,
    buffs: [], // { id, ende (ms), faktor?, gebaeude? }
    klee: null, // { x, y, ende } (x/y 0..1 relativ zum Fenster)
    naechsterKlee: now + kleeIntervall(null) * 1000,
    kleeGeklickt: 0,
    mana: 10,
    tricksGesamt: 0,
    pechGehabt: 0,
    aktien: neueAktien(),
    naechsterKurs: now + BOERSE_TAKT * 1000,
    hoechsteCps: 0,
    boerseTrades: 0,
    boerseGewinn: 0,
    offlineKassiert: 0,
    rundeStart: now,
    spielStart: now,
    zuletzt: now,
  };
}

function neueAktien() {
  return Object.fromEntries(AKTIEN.map((a) => [a.id, { kurs: a.mittel * (0.7 + rnd() * 0.6), trend: 0, anzahl: 0, einstand: 0, verlauf: [] }]));
}

/** Lädt einen gespeicherten Zustand und ergänzt fehlende Felder. */
export function ladeZustand(daten, now = Date.now()) {
  const basis = neuerZustand(now);
  if (!daten || typeof daten !== 'object') return basis;
  const s = { ...basis, ...daten };
  s.gebaeude = { ...daten.gebaeude };
  s.aktien = { ...basis.aktien, ...daten.aktien };
  for (const k of ['upgrades', 'erfolge', 'diaUpgrades', 'buffs']) if (!Array.isArray(s[k])) s[k] = [];
  s.upgrades = s.upgrades.filter((id) => UPGRADE_MAP[id]);
  s.erfolge = s.erfolge.filter((id) => ERFOLG_MAP[id]);
  for (const k of Object.keys(basis)) if (typeof basis[k] === 'number' && !Number.isFinite(s[k])) s[k] = basis[k];
  return s;
}

// ---------------------------------------------------------------- Hilfen
export const hat = (s, id) => s.upgrades.includes(id);
export const hatDia = (s, id) => s.diaUpgrades.includes(id);
export const gebaeudeSumme = (s) => Object.values(s.gebaeude).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- Produktion
export function gebaeudeMulti(s, id) {
  let m = 1;
  for (const u of s.upgrades) {
    const up = UPGRADE_MAP[u];
    if (up.art === 'gebaeude' && up.gebaeude === id) m *= 2;
    if (up.art === 'klick' && id === 'stapler') m *= 2;
  }
  return m;
}

/** Produktion eines Gebäudes pro Stück, ohne globale Faktoren. */
export const proStueck = (s, id) => GEBAEUDE_MAP[id].cps * gebaeudeMulti(s, id);

export function ruhmFaktor(s) {
  let f = 1;
  for (const u of s.upgrades) if (UPGRADE_MAP[u].art === 'ruhm') f += 0.5;
  if (hatDia(s, 'ruhm')) f += 0.5;
  return f;
}

/** Gesamter Multiplikator ohne Buffs. */
export function globalMulti(s) {
  let m = 1;
  for (const u of s.upgrades) {
    const up = UPGRADE_MAP[u];
    if (up.art === 'global') m *= 1 + up.prozent / 100;
  }
  m *= 1 + s.prestige * (hatDia(s, 'schliff') ? 0.015 : 0.01);
  m *= 1 + s.erfolge.length * 0.01 * ruhmFaktor(s);
  return m;
}

export const ruhmBonus = (s) => s.erfolge.length * ruhmFaktor(s); // in Prozent
export const diamantBonus = (s) => s.prestige * (hatDia(s, 'schliff') ? 1.5 : 1); // in Prozent

export function rohCps(s) {
  let sum = 0;
  for (const g of GEBAEUDE) sum += (s.gebaeude[g.id] || 0) * proStueck(s, g.id);
  return sum;
}

/** Chips pro Sekunde ohne Buffs. */
export const basisCps = (s) => rohCps(s) * globalMulti(s);

export function buffCpsFaktor(s, now) {
  let f = 1;
  for (const b of s.buffs) {
    if (b.ende <= now) continue;
    if (b.id === 'hausvorteil') f *= b.faktor;
    else if (BUFFS[b.id].cps) f *= BUFFS[b.id].cps;
  }
  return f;
}

export function buffKlickFaktor(s, now) {
  let f = 1;
  for (const b of s.buffs) if (b.ende > now && BUFFS[b.id].klick) f *= BUFFS[b.id].klick;
  return f;
}

export const cps = (s, now) => basisCps(s) * buffCpsFaktor(s, now);

export function klickWert(s, now) {
  let basis = 1;
  for (const u of s.upgrades) if (UPGRADE_MAP[u].art === 'klick') basis *= 2;
  if (hatDia(s, 'finger')) basis *= 2;
  let anteil = 0;
  for (const u of s.upgrades) if (UPGRADE_MAP[u].art === 'klickCps') anteil += 0.01;
  return (basis * globalMulti(s) + cps(s, now) * anteil) * buffKlickFaktor(s, now);
}

// ---------------------------------------------------------------- Kaufen
export function gebaeudePreis(s, id, menge = 1) {
  const g = GEBAEUDE_MAP[id];
  const n = s.gebaeude[id] || 0;
  const rabatt = hatDia(s, 'rabatt') ? 0.95 : 1;
  const erster = g.preis * PREIS_FAKTOR ** n;
  return Math.ceil((erster * (PREIS_FAKTOR ** menge - 1)) / (PREIS_FAKTOR - 1) * rabatt);
}

/** Wie viele Stück man sich höchstens leisten kann. */
export function maxKaufbar(s, id) {
  const g = GEBAEUDE_MAP[id];
  const n = s.gebaeude[id] || 0;
  const rabatt = hatDia(s, 'rabatt') ? 0.95 : 1;
  const erster = g.preis * PREIS_FAKTOR ** n * rabatt;
  const k = Math.floor(Math.log((s.chips * (PREIS_FAKTOR - 1)) / erster + 1) / Math.log(PREIS_FAKTOR));
  let m = Math.max(0, k);
  while (m > 0 && gebaeudePreis(s, id, m) > s.chips) m--;
  return m;
}

export function kaufeGebaeude(s, id, menge = 1) {
  if (menge <= 0) return false;
  const preis = gebaeudePreis(s, id, menge);
  if (s.chips < preis) return false;
  s.chips -= preis;
  s.gebaeude[id] = (s.gebaeude[id] || 0) + menge;
  return true;
}

export function gebaeudeSichtbar(s, id) {
  const g = GEBAEUDE_MAP[id];
  if ((s.gebaeude[id] || 0) > 0 || g.index === 0) return true;
  const vorher = GEBAEUDE[g.index - 1];
  return (s.gebaeude[vorher.id] || 0) > 0 || s.rundeVerdient >= g.preis * 0.5;
}

/** Upgrades, die freigeschaltet, aber noch nicht gekauft sind (nach Preis sortiert). */
export function verfuegbareUpgrades(s) {
  return UPGRADES.filter((u) => !hat(s, u.id) && u.bedingung(s)).sort((a, b) => a.preis - b.preis);
}

export function kaufeUpgrade(s, id) {
  const u = UPGRADE_MAP[id];
  if (!u || hat(s, id) || !u.bedingung(s) || s.chips < u.preis) return false;
  s.chips -= u.preis;
  s.upgrades.push(id);
  return true;
}

// ---------------------------------------------------------------- Einnahmen
function verdiene(s, n) {
  s.chips += n;
  s.rundeVerdient += n;
  s.gesamtVerdient += n;
}

export function klick(s, now) {
  const w = klickWert(s, now);
  verdiene(s, w);
  s.handgemacht += w;
  s.handgemachtGesamt += w;
  s.klicks++;
  s.klicksGesamt++;
  return w;
}

// ---------------------------------------------------------------- Glücksklee
export function kleeIntervall(s) {
  let f = 1;
  if (s) {
    for (const u of s.upgrades) if (UPGRADE_MAP[u].art === 'klee' && UPGRADE_MAP[u].effekt === 'oefter') f *= 0.9;
    if (hatDia(s, 'pfennig')) f *= 0.95;
    if (hatDia(s, 'vier')) f *= 0.9;
  }
  return (90 + rnd() * 150) * f; // 90 bis 240 Sekunden
}

export function buffDauerFaktor(s) {
  let f = 1;
  for (const u of s.upgrades) if (UPGRADE_MAP[u].art === 'klee' && UPGRADE_MAP[u].effekt === 'laenger') f *= 1.1;
  if (hatDia(s, 'ewig')) f *= 1.1;
  return f;
}

export function spawneKlee(s, now) {
  const lebensdauer = 13 * (hatDia(s, 'vier') ? 2 : 1);
  s.klee = { x: 0.08 + rnd() * 0.84, y: 0.15 + rnd() * 0.7, ende: now + lebensdauer * 1000 };
}

function gibBuff(s, id, now, extra = {}) {
  const dauer = BUFFS[id].dauer * buffDauerFaktor(s) * 1000;
  const vorhanden = s.buffs.find((b) => b.id === id && b.ende > now);
  if (vorhanden && id !== 'hausvorteil') {
    vorhanden.ende = Math.max(vorhanden.ende, now + dauer);
    return vorhanden;
  }
  const b = { id, ende: now + dauer, dauer, ...extra };
  s.buffs.push(b);
  return b;
}

/** Sofortgewinn: x Sekunden Produktion, höchstens `anteil` der aktuellen Chips (mindestens etwas). */
function sofortGewinn(s, now, sekunden, anteil) {
  const n = Math.min(cps(s, now) * sekunden, s.chips * anteil) + 13;
  verdiene(s, n);
  return n;
}

/** Klickt den Glücksklee. Gibt das Ergebnis zur Anzeige zurück. */
export function klickeKlee(s, now) {
  if (!s.klee || s.klee.ende < now) return null;
  s.klee = null;
  s.kleeGeklickt++;
  const opts = [
    { id: 'straehne', weight: 45 },
    { id: 'regen', weight: 40 },
    { id: 'fieber', weight: 8 },
  ];
  const besessen = GEBAEUDE.filter((g) => (s.gebaeude[g.id] || 0) >= 10);
  if (besessen.length) opts.push({ id: 'hausvorteil', weight: 7 });
  const total = opts.reduce((a, o) => a + o.weight, 0);
  let r = rnd() * total;
  let wahl = opts[opts.length - 1];
  for (const o of opts) {
    if (r < o.weight) {
      wahl = o;
      break;
    }
    r -= o.weight;
  }
  if (wahl.id === 'regen') {
    const n = sofortGewinn(s, now, 900, 0.15);
    return { titel: 'Geldregen', text: `+${formatZahl(n)} Chips` };
  }
  if (wahl.id === 'hausvorteil') {
    const g = besessen[Math.floor(rnd() * besessen.length)];
    const faktor = 1 + (s.gebaeude[g.id] || 0) * 0.1;
    gibBuff(s, 'hausvorteil', now, { faktor, gebaeude: g.id });
    return { titel: 'Hausvorteil', text: `${g.mehrzahl}: Produktion ×${formatZahl(faktor, 1)}` };
  }
  gibBuff(s, wahl.id, now);
  return { titel: BUFFS[wahl.id].name, text: BUFFS[wahl.id].text };
}

export function buffText(b) {
  if (b.id === 'hausvorteil') return `Produktion ×${formatZahl(b.faktor, 1)}`;
  return BUFFS[b.id].text;
}

// ---------------------------------------------------------------- Kartentricks
export const kartentricksOffen = (s) => (s.gebaeude.geber || 0) >= 1;
export const maxMana = (s) => 10 + Math.min(s.gebaeude.geber || 0, 90);
export const manaProSekunde = (s) => (maxMana(s) / 300) * (hatDia(s, 'magier') ? 1.5 : 1);
export const trickKosten = (s, t) => Math.floor(t.basis + t.anteil * maxMana(s));

export function wirkeTrick(s, id, now) {
  const t = TRICKS.find((x) => x.id === id);
  if (!t || !kartentricksOffen(s)) return null;
  const kosten = trickKosten(s, t);
  if (s.mana < kosten) return null;
  s.mana -= kosten;
  s.tricksGesamt++;
  switch (id) {
    case 'ass': {
      const n = sofortGewinn(s, now, 1800, 0.15);
      return { ok: true, text: `+${formatZahl(n)} Chips` };
    }
    case 'hut':
      spawneKlee(s, now);
      return { ok: true, text: 'Ein Glücksklee ist erschienen!' };
    case 'haende':
      gibBuff(s, 'haende', now);
      return { ok: true, text: 'Klicks ×10 für 60 Sekunden' };
    case 'gezinkt':
      if (rnd() < 0.7) {
        gibBuff(s, 'gezinkt', now);
        return { ok: true, text: 'Es klappt: Produktion ×3!' };
      }
      s.pechGehabt++;
      gibBuff(s, 'pech', now);
      return { ok: false, text: 'Erwischt! Produktion ×0,5 für 60 s.' };
    case 'boden':
      for (const b of s.buffs) if (b.ende > now) { b.ende += 30000; b.dauer += 30000; }
      return { ok: true, text: 'Alle Buffs +30 Sekunden' };
  }
  return null;
}

// ---------------------------------------------------------------- Chipbörse
export const boerseOffen = (s) => (s.gebaeude.automat || 0) >= 1;
export const aktienLimit = (s) => (20 + 5 * (s.gebaeude.automat || 0)) * (hatDia(s, 'boerse') ? 2 : 1);
export const boerseGebuehr = (s) => (hatDia(s, 'boerse') ? 0 : 0.02);
/** Wert einer Kurseinheit in Chips: eine Sekunde der höchsten Basisproduktion dieser Runde (mindestens 1). */
export const kursEinheit = (s) => Math.max(1, s.hoechsteCps);

export function boersenTakt(s) {
  for (const a of AKTIEN) {
    const x = s.aktien[a.id];
    if (rnd() < 0.1) x.trend = (rnd() - 0.5) * a.vola * 0.6;
    const zufall = (rnd() + rnd() + rnd() - 1.5) * a.vola;
    x.kurs = Math.max(1, x.kurs + (a.mittel - x.kurs) * 0.04 + x.trend + zufall);
    x.verlauf.push(Math.round(x.kurs * 100) / 100);
    if (x.verlauf.length > 40) x.verlauf.shift();
  }
}

export function kaufeAktie(s, id, menge) {
  const x = s.aktien[id];
  menge = Math.min(menge, aktienLimit(s) - x.anzahl);
  if (!boerseOffen(s) || menge <= 0) return false;
  const preis = x.kurs * kursEinheit(s) * menge * (1 + boerseGebuehr(s));
  if (s.chips < preis) return false;
  s.chips -= preis;
  x.einstand = (x.einstand * x.anzahl + preis) / (x.anzahl + menge);
  x.anzahl += menge;
  s.boerseTrades++;
  return true;
}

export function verkaufeAktie(s, id, menge) {
  const x = s.aktien[id];
  menge = Math.min(menge, x.anzahl);
  if (menge <= 0) return false;
  const erloes = x.kurs * kursEinheit(s) * menge;
  s.chips += erloes;
  s.boerseGewinn += erloes - x.einstand * menge;
  x.anzahl -= menge;
  if (x.anzahl === 0) x.einstand = 0;
  s.boerseTrades++;
  return true;
}

/** Wie viele Aktien man sich leisten kann (bis zum Limit). */
export function aktienKaufbar(s, id) {
  const x = s.aktien[id];
  const stueck = x.kurs * kursEinheit(s) * (1 + boerseGebuehr(s));
  return Math.max(0, Math.min(aktienLimit(s) - x.anzahl, Math.floor(s.chips / stueck)));
}

// ---------------------------------------------------------------- Neueröffnung (Prestige)
export const diamantenGesamtMoeglich = (s) => Math.floor(Math.cbrt(s.gesamtVerdient / 1e12));
export const diamantenGewinn = (s) => Math.max(0, diamantenGesamtMoeglich(s) - s.prestige);

/** Chips (insgesamt), ab denen es den nächsten Diamanten gibt. */
export const naechsterDiamantBei = (s) => (Math.max(diamantenGesamtMoeglich(s), s.prestige) + 1) ** 3 * 1e12;

export function neueroeffnung(s, now) {
  const gewinn = diamantenGewinn(s);
  if (gewinn < 1) return 0;
  const behalten = [
    'gesamtVerdient', 'handgemachtGesamt', 'klicksGesamt', 'erfolge', 'diaUpgrades', 'kleeGeklickt', 'prestige', 'diamanten',
    'tricksGesamt', 'pechGehabt', 'boerseTrades', 'boerseGewinn', 'offlineKassiert', 'spielStart', 'neueroeffnungen',
  ];
  const alt = Object.fromEntries(behalten.map((k) => [k, s[k]]));
  Object.assign(s, neuerZustand(now), alt);
  s.prestige += gewinn;
  s.diamanten += gewinn;
  s.neueroeffnungen++;
  if (hatDia(s, 'start')) {
    s.gebaeude.stapler = 10;
    s.chips = 1000;
  }
  return gewinn;
}

export function kaufeDiamantUpgrade(s, id) {
  const u = DIAMANT_MAP[id];
  if (!u || hatDia(s, id) || s.diamanten < u.preis) return false;
  s.diamanten -= u.preis;
  s.diaUpgrades.push(id);
  return true;
}

// ---------------------------------------------------------------- Zeitschritt
/** Prüft Erfolge und gibt neu erreichte zurück. */
export function pruefeErfolge(s) {
  const neu = [];
  for (const e of ERFOLGE) {
    if (!s.erfolge.includes(e.id) && e.pruef(s)) {
      s.erfolge.push(e.id);
      neu.push(e);
    }
  }
  return neu;
}

/**
 * Lässt dt Sekunden Spielzeit vergehen (laufendes Spiel).
 * Gibt Ereignisse zurück: { kleeNeu, kleeWeg, buffsAbgelaufen, kursTakt }.
 */
export function tick(s, dt, now) {
  const ev = {};
  verdiene(s, cps(s, now) * dt);
  const b = basisCps(s);
  if (b > s.hoechsteCps) s.hoechsteCps = b;
  if (kartentricksOffen(s)) s.mana = Math.min(maxMana(s), s.mana + manaProSekunde(s) * dt);
  const vorher = s.buffs.length;
  s.buffs = s.buffs.filter((x) => x.ende > now);
  if (s.buffs.length !== vorher) ev.buffsAbgelaufen = true;
  if (s.klee && s.klee.ende <= now) {
    s.klee = null;
    ev.kleeWeg = true;
  }
  if (!s.klee && now >= s.naechsterKlee) {
    spawneKlee(s, now);
    s.naechsterKlee = now + kleeIntervall(s) * 1000;
    ev.kleeNeu = true;
  }
  if (now >= s.naechsterKurs) {
    boersenTakt(s);
    s.naechsterKurs = now + BOERSE_TAKT * 1000;
    ev.kursTakt = true;
  }
  s.zuletzt = now;
  return ev;
}

export const offlineAnteil = (s) => (hatDia(s, 'nacht2') ? 1 : hatDia(s, 'nacht1') ? 0.6 : 0.25);
export const OFFLINE_MAX_SEKUNDEN = 7 * 24 * 3600;

/** Rechnet die Zeit seit dem letzten Speichern nach. Gibt die Offline-Chips zurück. */
export function holeNach(s, now) {
  const sek = Math.min(Math.max(0, (now - s.zuletzt) / 1000), OFFLINE_MAX_SEKUNDEN);
  if (sek < 1) return { sek: 0, chips: 0 };
  s.buffs = s.buffs.filter((x) => x.ende > now);
  if (s.klee && s.klee.ende <= now) s.klee = null;
  if (now > s.naechsterKlee + 60000) s.naechsterKlee = now + kleeIntervall(s) * 1000;
  const chips = sek >= 60 ? basisCps(s) * sek * offlineAnteil(s) : basisCps(s) * sek;
  verdiene(s, chips);
  if (sek >= 60 && chips > 0) s.offlineKassiert++;
  if (kartentricksOffen(s)) s.mana = Math.min(maxMana(s), s.mana + manaProSekunde(s) * sek);
  let takte = 0;
  while (s.naechsterKurs <= now && takte < 200) {
    boersenTakt(s);
    s.naechsterKurs += BOERSE_TAKT * 1000;
    takte++;
  }
  if (s.naechsterKurs <= now) s.naechsterKurs = now + BOERSE_TAKT * 1000;
  s.zuletzt = now;
  return { sek, chips };
}

