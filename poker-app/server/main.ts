// Poker-Server: liefert die fertige Seite aus (Ordner dist) und führt die Online-Tische
// über WebSockets – alles über einen einzigen Port.
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import type { ServerMessage } from '../src/online/protocol';
import { DUCKDNS_TEMPLATE, IMPRESSUM_TEMPLATE, ensureFile, readDuckDns, readImpressum, updateDuckDns } from './config';
import { Hub } from './hub';
import type { Connection } from './hub';
import { fileStore } from './fileStore';
import { Registry } from './registry';
import type { RoomOptions } from './table';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

export interface ServerOptions {
  port: number;
  /** Ordner mit der gebauten Seite. */
  staticDir: string;
  /** Datei des Namensverzeichnisses, null = nur im Speicher. */
  registryFile: string | null;
  roomOptions?: RoomOptions;
  /** Textdatei mit den Angaben fürs Impressum; wird bei jedem Aufruf neu gelesen. */
  impressumFile?: string;
}

const MAX_CONNECTIONS = 200;
const MAX_CONNECTIONS_PER_ADDRESS = 10;

export function startServer(options: ServerOptions): Promise<{ server: Server; hub: Hub; port: number; close: () => Promise<void> }> {
  const registry = new Registry(options.registryFile ? fileStore(options.registryFile) : null);
  const hub = new Hub(registry, options.roomOptions);
  const root = resolve(options.staticDir);

  const server = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (path === '/api/impressum') {
      // Bei jedem Aufruf frisch aus der Textdatei: Änderungen gelten sofort.
      const body = JSON.stringify(options.impressumFile ? readImpressum(options.impressumFile) : readImpressum(''));
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    // Nur Dateien innerhalb des Seiten-Ordners ausliefern.
    let file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Die Seite wurde noch nicht gebaut. Bitte "npm run server" verwenden.');
      return;
    }
    const type = MIME[extname(file).toLowerCase()] ?? 'application/octet-stream';
    const isAsset = file.includes(`${sep}assets${sep}`);
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).pipe(res);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });
  const alive = new WeakSet<WebSocket>();
  const perAddress = new Map<string, number>();
  /** Adresse des Besuchers. Der Weiterleitungs-Kopf zählt nur, wenn die Verbindung vom eigenen Rechner kommt (Caddy). */
  const addressOf = (req: IncomingMessage): string => {
    const remote = req.socket.remoteAddress ?? '';
    const local = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
    const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
    return local && forwarded ? forwarded : remote;
  };

  server.on('upgrade', (req: IncomingMessage, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://x');
    // Nur Verbindungen von der eigenen Seite annehmen.
    const origin = req.headers.origin;
    let originOk = !origin;
    if (origin) {
      try {
        originOk = new URL(origin).host === req.headers.host;
      } catch {
        originOk = false;
      }
    }
    const address = addressOf(req);
    const count = perAddress.get(address) ?? 0;
    if (url.pathname !== '/ws' || !originOk || wss.clients.size >= MAX_CONNECTIONS || count >= MAX_CONNECTIONS_PER_ADDRESS) {
      socket.destroy();
      return;
    }
    perAddress.set(address, count + 1);
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.once('close', () => {
        const left = (perAddress.get(address) ?? 1) - 1;
        if (left <= 0) perAddress.delete(address);
        else perAddress.set(address, left);
      });
      const conn: Connection = {
        send: (message: ServerMessage) => {
          if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
        },
        close: () => ws.close(),
      };
      alive.add(ws);
      hub.connect(conn);
      ws.on('pong', () => alive.add(ws));
      ws.on('message', (data, isBinary) => {
        if (isBinary) return;
        hub.message(conn, data.toString());
      });
      ws.on('close', () => hub.disconnect(conn));
      ws.on('error', () => ws.terminate());
    });
  });

  // Tote Verbindungen erkennen.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, 30_000);

  return new Promise((ready, fail) => {
    server.once('error', fail);
    server.listen(options.port, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : options.port;
      ready({
        server,
        hub,
        port,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(heartbeat);
            for (const ws of wss.clients) ws.terminate();
            wss.close();
            server.close(() => done());
          }),
      });
    });
  });
}

// Direkt gestartet (npm run server): Einstellungen aus der Umgebung lesen.
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const here = fileURLToPath(new URL('..', import.meta.url));
  const port = Number(process.env.PORT ?? 8080);
  const impressumFile = join(here, 'impressum.txt');
  const duckFile = join(here, 'duckdns.txt');
  ensureFile(impressumFile, IMPRESSUM_TEMPLATE);
  ensureFile(duckFile, DUCKDNS_TEMPLATE);
  // BOT_RECHNEN=geraet: die Bots vom Browser eines Mitspielers berechnen lassen (wie bei Cloudflare einstellbar).
  const roomOptions: RoomOptions | undefined = process.env.BOT_RECHNEN === 'geraet' ? { botCompute: 'client' } : undefined;
  startServer({ port, staticDir: join(here, 'dist'), registryFile: join(here, 'data', 'registry.json'), impressumFile, roomOptions })
    .then(({ port: actual }) => {
      console.log('');
      console.log('  Poker-Server läuft.');
      console.log(`  Auf diesem Rechner:   http://localhost:${actual}`);
      for (const [name, list] of Object.entries(networkInterfaces())) {
        for (const net of list ?? []) {
          if (net.family === 'IPv4' && !net.internal) console.log(`  Im Netz "${name}":   http://${net.address}:${actual}   (Subnetz ${net.cidr})`);
        }
      }
      const imp = readImpressum(impressumFile);
      console.log(imp.complete ? '  Impressum:            vollständig (impressum.txt)' : `  Impressum:            UNVOLLSTÄNDIG – bitte impressum.txt ausfüllen (fehlt: ${imp.missing.join(', ')})`);

      // Duck DNS: Adresse beim Start und danach alle 5 Minuten melden. Die Datei wird jedes Mal neu gelesen.
      let lastOk: boolean | null = null;
      const refresh = async () => {
        const duck = readDuckDns(duckFile);
        if (!duck) return;
        const ok = await updateDuckDns(duck);
        if (ok !== lastOk) console.log(ok ? `  Duck DNS:             ${duck.domain}.duckdns.org zeigt auf diesen Anschluss.` : '  Duck DNS:             Aktualisierung fehlgeschlagen (Domain, Token oder Internet prüfen).');
        lastOk = ok;
      };
      if (readDuckDns(duckFile)) void refresh();
      else console.log('  Duck DNS:             nicht eingerichtet (Token in duckdns.txt eintragen)');
      setInterval(() => void refresh(), 5 * 60_000);
      console.log('  Beenden mit Strg+C.');
      console.log('');
    })
    .catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') console.error(`Port ${port} ist schon belegt. Läuft der Server bereits? Anderer Port: PORT=8090`);
      else console.error('Server konnte nicht starten:', err);
      process.exit(1);
    });
}
