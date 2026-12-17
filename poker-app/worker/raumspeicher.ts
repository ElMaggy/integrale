// Gemeinsame Hilfen, damit Online-Räume einen Neustart des Servers überstehen
// (z. B. beim Veröffentlichen nach einem Merge) und ein leerer Raum nicht sofort verschwindet.
// Der Raum liegt als ein JSON-Wert im Speicher seines Durable Objects.

/** So lange bleibt ein Raum erhalten, in dem gerade niemand verbunden ist (z. B. Tablet-Bildschirm aus). */
export const LEER_HALTEN = 30 * 60 * 1000;

/** Die Räume halten ihre Plätze privat; hier wird nur auf plaetze[].ws zugegriffen. */
type MitPlaetzen = { plaetze: { ws: WebSocket | null }[] };
const plaetzeVon = (raum: object) => (raum as unknown as MitPlaetzen).plaetze;

/** Lädt einen gespeicherten Raum in das Objekt. Plätze kommen ohne Verbindung zurück. */
export async function raumLaden(ctx: DurableObjectState, ziel: object): Promise<void> {
  const g = await ctx.storage.get<Record<string, unknown>>('raum');
  if (!g) return;
  const z = ziel as Record<string, unknown>;
  for (const [k, v] of Object.entries(g)) {
    z[k] = k === 'plaetze' && Array.isArray(v) ? v.map((p) => ({ ...p, ws: null })) : v;
  }
}

/** Speichert die genannten Felder (Plätze ohne WebSocket). Ein leerer Raum wird gelöscht. */
export function raumSichern(ctx: DurableObjectState, quelle: object, felder: string[]): void {
  const plaetze = plaetzeVon(quelle);
  if (!plaetze.length) {
    ctx.storage.delete('raum').catch(() => {});
    return;
  }
  const q = quelle as unknown as Record<string, unknown>;
  const daten: Record<string, unknown> = {};
  for (const f of felder) {
    daten[f] = f === 'plaetze' ? plaetze.map((p) => ({ ...p, ws: undefined })) : q[f];
  }
  ctx.storage.put('raum', daten).catch(() => {});
}

/** Niemand mehr verbunden: Raum erst nach LEER_HALTEN löschen (über alarm()). */
export function leerHalten(ctx: DurableObjectState): void {
  ctx.storage.setAlarm(Date.now() + LEER_HALTEN).catch(() => {});
}

/** Jemand ist (wieder) da: Löschen abbrechen. */
export function wiederDa(ctx: DurableObjectState): void {
  ctx.storage.deleteAlarm().catch(() => {});
}

/** Für alarm(): true, wenn der Raum wirklich leer ist und gelöscht wurde. */
export async function leerenRaumLoeschen(ctx: DurableObjectState, quelle: object): Promise<boolean> {
  if (plaetzeVon(quelle).some((p) => p.ws)) return false;
  await ctx.storage.deleteAll();
  return true;
}
