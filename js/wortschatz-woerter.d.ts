// Typen für js/wortschatz-woerter.js (wird auch vom Cloudflare-Worker importiert).
export const ALPHABET: string;
export class Woerterbuch {
  constructor(daten: Uint32Array);
  gueltig(wort: string): boolean;
  istWort(wort: string): boolean;
}
export function ausBytes(buffer: ArrayBuffer | Uint8Array): Woerterbuch;
export function woerterbuchLaden(url: string | URL): Promise<Woerterbuch>;
