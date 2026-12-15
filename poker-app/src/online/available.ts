/**
 * Gibt es einen Spielserver für Online-Tische?
 * Bei integrale auf GitHub Pages nicht (VITE_INTEGRALE=1 ohne VITE_ONLINE), bei Cloudflare schon.
 */
export const ONLINE_AVAILABLE = !(import.meta.env?.VITE_INTEGRALE === '1' && import.meta.env?.VITE_ONLINE !== '1');
