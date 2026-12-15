// Brücke zum gemeinsamen Spielgeld-Guthaben von integrale (localStorage "integrale.guthaben").
// Die Poker-Bankroll ist dieses Guthaben: Ein- und Auszahlungen am Tisch laufen darüber.

const KEY = 'integrale.guthaben';
const EVENT = 'guthaben-geaendert';
export const WALLET_START = 1000;
export const WALLET_REFILL_BELOW = 100;

export function readWallet(): number {
  try {
    const n = Number(localStorage.getItem(KEY));
    if (localStorage.getItem(KEY) === null || !Number.isFinite(n) || n < 0) return WALLET_START;
    return Math.floor(n);
  } catch {
    return WALLET_START;
  }
}

export function writeWallet(n: number): void {
  const v = Math.max(0, Math.floor(n));
  try {
    if (localStorage.getItem(KEY) === String(v)) return;
    localStorage.setItem(KEY, String(v));
  } catch {
    return;
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT, { detail: v }));
}

/** Ruft fn auf, wenn sich das Guthaben außerhalb von Poker ändert (Kopfzeile, anderer Tab). */
export function onWalletChange(fn: (n: number) => void): void {
  if (typeof window === 'undefined') return;
  window.addEventListener(EVENT, () => fn(readWallet()));
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) fn(readWallet());
  });
}
