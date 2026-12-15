// Gemeinsames Spielgeld-Guthaben für alle Bereiche der Seite.
// Gespeichert im localStorage des Browsers. Kein Echtgeld.

const KEY = 'integrale.guthaben';
export const START_GUTHABEN = 1000;
export const AUFFUELL_GRENZE = 100;
const EVENT = 'guthaben-geaendert';

function read() {
  const raw = localStorage.getItem(KEY);
  const n = raw === null ? NaN : Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    localStorage.setItem(KEY, String(START_GUTHABEN));
    return START_GUTHABEN;
  }
  return Math.floor(n);
}

function write(n) {
  localStorage.setItem(KEY, String(Math.floor(n)));
  window.dispatchEvent(new CustomEvent(EVENT, { detail: Math.floor(n) }));
}

export const wallet = {
  get() {
    return read();
  },
  canAfford(amount) {
    return amount > 0 && read() >= amount;
  },
  /** Zieht den Einsatz ab. Gibt false zurück, wenn das Guthaben nicht reicht. */
  take(amount) {
    const cur = read();
    if (amount <= 0 || cur < amount) return false;
    write(cur - amount);
    return true;
  },
  add(amount) {
    if (amount > 0) write(read() + amount);
  },
  canRefill() {
    return read() < AUFFUELL_GRENZE;
  },
  refill() {
    if (read() < AUFFUELL_GRENZE) write(START_GUTHABEN);
  },
  /** Ruft fn bei jeder Änderung auf, auch aus anderen Tabs. */
  subscribe(fn) {
    window.addEventListener(EVENT, (e) => fn(e.detail));
    window.addEventListener('storage', (e) => {
      if (e.key === KEY) fn(read());
    });
  },
};

export function formatMuenzen(n) {
  return new Intl.NumberFormat('de-DE').format(n);
}
