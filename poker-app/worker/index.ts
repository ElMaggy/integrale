// Cloudflare-Fassung des Poker-Servers.
// Der Worker liefert die Seite aus (Ordner dist) und reicht WebSocket-Verbindungen an ein einziges
// Durable Object weiter. Dieses Objekt führt denselben Vermittler und dieselben Tische wie der
// Node.js-Server auf dem eigenen Rechner (server/hub.ts, server/table.ts).
import { DurableObject } from 'cloudflare:workers';
import { Hub } from '../server/hub';
import type { Connection } from '../server/hub';
import { parseImpressum } from '../server/impressum';
import { Registry } from '../server/registry';
import type { RegistryData, RegistryStore, StoredPlayer } from '../server/registry';
import type { ServerMessage } from '../src/online/protocol';
import { BillardRaum, RAUMCODE } from './billard';
import { kontoAnfrage } from './konto';
import type { KontoEnv } from './konto';
import { SchiffeRaum } from './schiffe';
import { SudokuRaum } from './sudoku';
import { WortschatzRaum } from './wortschatz';

export { BillardRaum, SchiffeRaum, SudokuRaum, WortschatzRaum };

export interface Env extends KontoEnv {
  HUB: DurableObjectNamespace<PokerHub>;
  /** Online-Billard: ein Durable Object je Raum. Fehlt in der reinen Poker-Konfiguration. */
  BILLARD?: DurableObjectNamespace<BillardRaum>;
  /** Online-Schiffe-versenken: ein Durable Object je Raum. */
  SCHIFFE?: DurableObjectNamespace<SchiffeRaum>;
  /** Online-Sudoku: ein Durable Object je Raum. */
  SUDOKU?: DurableObjectNamespace<SudokuRaum>;
  /** Online-Wortschatz: ein Durable Object je Raum. */
  WORTSCHATZ?: DurableObjectNamespace<WortschatzRaum>;
  ASSETS: Fetcher;
  /** Inhalt der Datei impressum.txt, als geheimer Wert hinterlegt (steht nicht im Repository). */
  IMPRESSUM?: string;
  /** "server" (Standard): der Server berechnet die Bots. "geraet": der Browser eines Mitspielers rechnet. */
  BOT_RECHNEN?: string;
}

const MAX_CONNECTIONS = 200;
const MAX_CONNECTIONS_PER_ADDRESS = 10;
/** Größte angenommene Nachricht eines Browsers in Zeichen. */
const MAX_MESSAGE = 8 * 1024;
/** Simulationen je Bot-Entscheidung auf dem Server: etwas weniger als auf dem Laptop, um Rechenzeit zu sparen. */
const SERVER_SIMS = 200;

/** Namensverzeichnis in der SQLite-Datenbank des Durable Objects: eine Zeile je Spieler. */
function sqlStore(sql: SqlStorage): RegistryStore {
  sql.exec('CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  return {
    load(): RegistryData | null {
      const players = sql
        .exec<{ data: string }>('SELECT data FROM players')
        .toArray()
        .map((row) => JSON.parse(row.data) as StoredPlayer);
      const counter = sql.exec<{ value: string }>("SELECT value FROM meta WHERE key = 'counter'").toArray()[0];
      if (players.length === 0 && !counter) return null;
      return { version: 1, counter: Number(counter?.value ?? 0), players };
    },
    save(counter, changed) {
      sql.exec("INSERT OR REPLACE INTO meta (key, value) VALUES ('counter', ?)", String(counter));
      sql.exec('INSERT OR REPLACE INTO players (id, data) VALUES (?, ?)', changed.id, JSON.stringify(changed));
    },
    remove(ids) {
      for (const id of ids) sql.exec('DELETE FROM players WHERE id = ?', id);
    },
  };
}

/** Der ganze Online-Server in einem Durable Object: Namen, Einladungen und alle Tische. */
export class PokerHub extends DurableObject<Env> {
  private hub: Hub;
  private connections = 0;
  private perAddress = new Map<string, number>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const registry = new Registry(sqlStore(ctx.storage.sql));
    this.hub = new Hub(registry, env.BOT_RECHNEN === 'geraet' ? { botCompute: 'client' } : { botCompute: 'server', sims: SERVER_SIMS });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Hier wird eine WebSocket-Verbindung erwartet.', { status: 426 });
    }
    const address = request.headers.get('CF-Connecting-IP') ?? 'unbekannt';
    const count = this.perAddress.get(address) ?? 0;
    if (this.connections >= MAX_CONNECTIONS || count >= MAX_CONNECTIONS_PER_ADDRESS) {
      return new Response('Zu viele Verbindungen.', { status: 429 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    this.connections++;
    this.perAddress.set(address, count + 1);

    const conn: Connection = {
      send: (message: ServerMessage) => {
        try {
          server.send(JSON.stringify(message));
        } catch {
          // Verbindung ist schon zu: nichts zu tun
        }
      },
      close: () => {
        try {
          server.close(1000, 'Geschlossen');
        } catch {
          // schon geschlossen
        }
      },
    };
    this.hub.connect(conn);

    let open = true;
    const gone = () => {
      if (!open) return;
      open = false;
      this.connections--;
      const left = (this.perAddress.get(address) ?? 1) - 1;
      if (left <= 0) this.perAddress.delete(address);
      else this.perAddress.set(address, left);
      this.hub.disconnect(conn);
      conn.close();
    };
    server.addEventListener('message', (event) => {
      if (typeof event.data !== 'string' || event.data.length > MAX_MESSAGE) return;
      this.hub.message(conn, event.data);
    });
    server.addEventListener('close', gone);
    server.addEventListener('error', gone);

    return new Response(null, { status: 101, webSocket: client });
  }
}

/** Nur Verbindungen von der eigenen Seite annehmen. */
function fremdeHerkunftOk(request: Request, url: URL): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === url.host;
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/ws') {
      if (!fremdeHerkunftOk(request, url)) return new Response('Fremde Herkunft.', { status: 403 });
      return env.HUB.get(env.HUB.idFromName('hub')).fetch(request);
    }

    if (url.pathname === '/billard-ws' || url.pathname === '/api/billard') {
      if (!env.BILLARD) return new Response('Nicht gefunden.', { status: 404 });
      if (url.pathname === '/api/billard') {
        return Response.json({ online: true }, { headers: { 'Cache-Control': 'no-store' } });
      }
      if (!fremdeHerkunftOk(request, url)) return new Response('Fremde Herkunft.', { status: 403 });
      const raum = (url.searchParams.get('raum') ?? '').toUpperCase();
      if (!RAUMCODE.test(raum)) return new Response('Ungültiger Raumcode.', { status: 400 });
      return env.BILLARD.get(env.BILLARD.idFromName(`billard-${raum}`)).fetch(request);
    }

    if (url.pathname === '/schiffe-ws' || url.pathname === '/api/schiffe') {
      if (!env.SCHIFFE) return new Response('Nicht gefunden.', { status: 404 });
      if (url.pathname === '/api/schiffe') {
        return Response.json({ online: true }, { headers: { 'Cache-Control': 'no-store' } });
      }
      if (!fremdeHerkunftOk(request, url)) return new Response('Fremde Herkunft.', { status: 403 });
      const raum = (url.searchParams.get('raum') ?? '').toUpperCase();
      if (!RAUMCODE.test(raum)) return new Response('Ungültiger Raumcode.', { status: 400 });
      return env.SCHIFFE.get(env.SCHIFFE.idFromName(`schiffe-${raum}`)).fetch(request);
    }

    if (url.pathname === '/sudoku-ws' || url.pathname === '/api/sudoku') {
      if (!env.SUDOKU) return new Response('Nicht gefunden.', { status: 404 });
      if (url.pathname === '/api/sudoku') {
        return Response.json({ online: true }, { headers: { 'Cache-Control': 'no-store' } });
      }
      if (!fremdeHerkunftOk(request, url)) return new Response('Fremde Herkunft.', { status: 403 });
      const raum = (url.searchParams.get('raum') ?? '').toUpperCase();
      if (!RAUMCODE.test(raum)) return new Response('Ungültiger Raumcode.', { status: 400 });
      return env.SUDOKU.get(env.SUDOKU.idFromName(`sudoku-${raum}`)).fetch(request);
    }

    if (url.pathname === '/wortschatz-ws' || url.pathname === '/api/wortschatz') {
      if (!env.WORTSCHATZ) return new Response('Nicht gefunden.', { status: 404 });
      if (url.pathname === '/api/wortschatz') {
        return Response.json({ online: true }, { headers: { 'Cache-Control': 'no-store' } });
      }
      if (!fremdeHerkunftOk(request, url)) return new Response('Fremde Herkunft.', { status: 403 });
      const raum = (url.searchParams.get('raum') ?? '').toUpperCase();
      if (!RAUMCODE.test(raum)) return new Response('Ungültiger Raumcode.', { status: 400 });
      return env.WORTSCHATZ.get(env.WORTSCHATZ.idFromName(`wortschatz-${raum}`)).fetch(request);
    }

    if (url.pathname === '/api/impressum') {
      return Response.json(parseImpressum(env.IMPRESSUM ?? ''), {
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      });
    }
    if (url.pathname === '/api/konto' || url.pathname.startsWith('/api/konto/')) {
      try {
        return await kontoAnfrage(request, env, url);
      } catch (e) {
        console.error('Konto-Fehler', e);
        return Response.json({ fehler: 'Serverfehler. Bitte gleich noch einmal versuchen.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
      }
    }
    if (url.pathname.startsWith('/api/')) return new Response('Nicht gefunden.', { status: 404 });

    // Alles andere sind Seitendateien.
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
