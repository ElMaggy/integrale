// Textdateien im Projektordner, die der Betreiber selbst pflegt: impressum.txt und duckdns.txt.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseFields, parseImpressum } from './impressum';
import type { Impressum } from './impressum';

export { IMPRESSUM_TEMPLATE, parseFields, parseImpressum } from './impressum';
export type { Impressum } from './impressum';

export const DUCKDNS_TEMPLATE = `# ============================================================
#  DUCK DNS – Adresse für den Zugriff aus dem Internet
# ============================================================
#  1. Auf https://www.duckdns.org anmelden.
#  2. Dort die Subdomain anlegen (nur der Teil vor .duckdns.org).
#  3. Den Token von der Duck-DNS-Seite unten eintragen.
#
#  Mit Token meldet der Server deine aktuelle Internet-Adresse
#  beim Start und danach alle 5 Minuten an Duck DNS.
#  Ohne Token passiert nichts.
#
#  Der Token ist geheim: nicht weitergeben, nicht fotografieren.
#  Diese Datei wird nicht zu GitHub hochgeladen.
# ============================================================

Domain: potenzen
Token:
`;

/** Legt die Datei mit der Vorlage an, falls es sie noch nicht gibt. */
export function ensureFile(path: string, template: string): void {
  try {
    if (!existsSync(path)) writeFileSync(path, template.replace(/\n/g, '\r\n'), 'utf8');
  } catch (err) {
    console.error(`Konnte ${path} nicht anlegen:`, err);
  }
}

/** Liest das Impressum frisch von der Platte. Fehlt die Datei, gilt es als unvollständig. */
export function readImpressum(path: string): Impressum {
  try {
    return parseImpressum(readFileSync(path, 'utf8'));
  } catch {
    return parseImpressum('');
  }
}

export interface DuckDnsConfig {
  domain: string;
  token: string;
}

export function readDuckDns(path: string): DuckDnsConfig | null {
  try {
    const f = parseFields(readFileSync(path, 'utf8'));
    const domain = (f['domain'] ?? '').replace(/\.duckdns\.org$/i, '').trim();
    const token = (f['token'] ?? '').trim();
    return /^[a-z0-9-]+$/i.test(domain) && /^[a-f0-9-]{20,}$/i.test(token) ? { domain, token } : null;
  } catch {
    return null;
  }
}

/**
 * Meldet die aktuelle Internet-Adresse an Duck DNS. Die IP erkennt Duck DNS selbst.
 * Liefert true bei Erfolg. Der Token wird nie protokolliert.
 */
export async function updateDuckDns(config: DuckDnsConfig, fetcher: typeof fetch = fetch): Promise<boolean> {
  const url = `https://www.duckdns.org/update?domains=${encodeURIComponent(config.domain)}&token=${encodeURIComponent(config.token)}&ip=`;
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(10_000) });
    return res.ok && (await res.text()).trim().startsWith('OK');
  } catch {
    return false;
  }
}
