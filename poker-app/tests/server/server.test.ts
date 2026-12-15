import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import type { ClientMessage, ServerMessage } from '../../src/online/protocol';
import { startServer } from '../../server/main';

/** Test-Client mit Warteschlange für eingehende Nachrichten. */
class Client {
  ws: WebSocket;
  messages: ServerMessage[] = [];
  private waiters: { test: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void }[] = [];
  constructor(port: number, origin?: string) {
    this.ws = new WebSocket(`ws://localhost:${port}/ws`, origin ? { origin } : undefined);
    this.ws.on('message', (data) => {
      const m = JSON.parse(data.toString()) as ServerMessage;
      this.messages.push(m);
      this.waiters = this.waiters.filter((w) => {
        if (!w.test(m)) return true;
        w.resolve(m);
        return false;
      });
    });
  }
  open = () => new Promise<void>((ok, fail) => (this.ws.once('open', () => ok()), this.ws.once('error', fail)));
  send = (m: ClientMessage) => this.ws.send(JSON.stringify(m));
  private cursor = 0;
  /** Nächste passende Nachricht ab der zuletzt gelesenen Stelle; wartet, falls noch keine da ist. */
  next<T extends ServerMessage['type']>(type: T, test: (m: Extract<ServerMessage, { type: T }>) => boolean = () => true): Promise<Extract<ServerMessage, { type: T }>> {
    type M = Extract<ServerMessage, { type: T }>;
    const match = (m: ServerMessage) => m.type === type && test(m as M);
    for (let i = this.cursor; i < this.messages.length; i++) {
      if (match(this.messages[i])) {
        this.cursor = i + 1;
        return Promise.resolve(this.messages[i] as M);
      }
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Keine Nachricht "${type}" erhalten`)), 5000);
      this.waiters.push({
        test: match,
        resolve: (m) => {
          clearTimeout(timer);
          this.cursor = this.messages.length;
          resolve(m as M);
        },
      });
    });
  }
}

let port = 0;
let close: () => Promise<void>;
let dir = '';

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'poker-srv-'));
  mkdirSync(join(dir, 'dist', 'assets'), { recursive: true });
  writeFileSync(join(dir, 'dist', 'index.html'), '<!doctype html><title>Poker</title>');
  writeFileSync(join(dir, 'dist', 'assets', 'app.js'), 'console.log(1)');
  writeFileSync(join(dir, 'geheim.txt'), 'nicht ausliefern');
  const s = await startServer({ port: 0, staticDir: join(dir, 'dist'), registryFile: join(dir, 'data', 'registry.json'), roomOptions: { sims: 40 } });
  port = s.port;
  close = s.close;
});
afterAll(() => close());

describe('Webserver', () => {
  it('liefert die Seite aus und nichts außerhalb des Seiten-Ordners', async () => {
    const index = await fetch(`http://localhost:${port}/`);
    expect(index.status).toBe(200);
    expect(await index.text()).toContain('Poker');
    expect((await fetch(`http://localhost:${port}/assets/app.js`)).headers.get('content-type')).toContain('javascript');
    // Unbekannte Pfade liefern die Startseite (kein Verzeichnis-Ausbruch).
    for (const path of ['/../geheim.txt', '/%2e%2e/geheim.txt', '/..%5cgeheim.txt', '/irgendwas']) {
      const res = await fetch(`http://localhost:${port}${path}`);
      expect(await res.text()).not.toContain('nicht ausliefern');
    }
    expect((await fetch(`http://localhost:${port}/`, { method: 'POST' })).status).toBe(405);
  });

  it('nimmt WebSocket-Verbindungen nur von der eigenen Seite an', async () => {
    const foreign = new Client(port, 'http://boese.example');
    await expect(foreign.open()).rejects.toBeDefined();
    const own = new Client(port, `http://localhost:${port}`);
    await own.open();
    own.ws.close();
  });
});

describe('Online-Ablauf über echte Verbindungen', () => {
  it('zwei Spieler: Namen, Einladung, gemeinsamer Tisch, Spielzug, Wiederverbindung', async () => {
    const a = new Client(port);
    const b = new Client(port);
    await Promise.all([a.open(), b.open()]);

    // Ohne Namen geht nichts.
    a.send({ type: 'createTable', settings: { seats: 4, difficulty: 'easy', bigBlind: 20, buyInBB: 100 } });
    expect((await a.next('error')).message).toMatch(/Namen/);

    a.send({ type: 'hello' });
    expect((await a.next('welcome')).identity).toBeNull();
    a.send({ type: 'register', name: 'Anna' });
    b.send({ type: 'register', name: 'Anna' });
    const ia = await a.next('identity');
    const ib = await b.next('identity');
    expect(ia.identity.name).toBe('Anna');
    expect(ib.identity.tag).not.toBe(ia.identity.tag);
    expect(ia.token).toHaveLength(64);

    a.send({ type: 'createTable', settings: { seats: 4, difficulty: 'easy', bigBlind: 20, buyInBB: 100 } });
    const lobby = (await a.next('lobby')).lobby;
    expect(lobby.code).toMatch(/^[A-Z2-9]{5}$/);

    // Einladung per Name#Nummer.
    a.send({ type: 'invite', target: 'Niemand#999' });
    expect((await a.next('error')).message).toMatch(/gibt es nicht/);
    a.send({ type: 'invite', target: `anna#${ib.identity.tag}` });
    const invite = await b.next('invite');
    expect(invite.code).toBe(lobby.code);
    expect(invite.from).toBe(`Anna#${String(ia.identity.tag).padStart(3, '0')}`);

    b.send({ type: 'joinTable', code: invite.code.toLowerCase() });
    expect((await a.next('lobby', (m) => m.lobby.members.length === 2)).lobby.members.map((m) => m.host)).toEqual([true, false]);

    b.send({ type: 'start' });
    expect((await b.next('error')).message).toMatch(/Gastgeber/);
    a.send({ type: 'start' });
    const ga = (await a.next('game')).update;
    const gb = (await b.next('game')).update;
    expect(ga.view.seats).toHaveLength(4);
    expect(ga.view.holeCards).toHaveLength(2);
    expect(gb.view.seats[ga.view.seat].holeCards).toBeNull();
    expect(ga.view.seats[gb.view.seat].holeCards).toBeNull();

    // Wiederverbindung mit Schlüssel: zurück an den Tisch mit komplettem Stand.
    b.ws.close();
    await a.next('lobby', (m) => m.lobby.members.some((x) => !x.connected));
    const b2 = new Client(port);
    await b2.open();
    b2.send({ type: 'hello', id: ib.identity.id, token: 'falsch' });
    expect((await b2.next('welcome')).identity).toBeNull();
    b2.send({ type: 'hello', id: ib.identity.id, token: ib.token! });
    const welcome = await b2.next('welcome');
    expect(welcome.identity).toEqual(ib.identity);
    expect(welcome.tableCode).toBe(lobby.code);
    const snap = await b2.next('game', (m) => m.update.snapshot);
    expect(snap.update.view.seat).toBe(gb.view.seat);
    expect(snap.update.view.holeCards).toEqual(gb.view.holeCards);

    // Ein Spielzug kommt bei beiden an.
    const isTurn = (m: { update: { view: { toAct: number | null; seat: number; legal: unknown } } }) => m.update.view.toAct === m.update.view.seat && m.update.view.legal !== null;
    const waitA = a.next('game', isTurn).then((m) => ({ c: a, u: m.update }));
    const waitB = b2.next('game', isTurn).then((m) => ({ c: b2, u: m.update }));
    waitA.catch(() => {});
    waitB.catch(() => {});
    const actor = await Promise.race([waitA, waitB]);
    const other = actor.c === a ? b2 : a;
    const seen = other.next('game', (m) => m.update.events.some((e) => e.type === 'action' && e.seat === actor.u.view.seat));
    actor.c.send({ type: 'action', seq: actor.u.seq, action: actor.u.view.legal!.canCheck ? { type: 'check' } : { type: 'call' } });
    await seen;

    a.send({ type: 'endTable' });
    expect((await b2.next('left')).reason).toMatch(/beendet/);
    a.ws.close();
    b2.ws.close();
  }, 30_000);

  it('trennt Verbindungen, die den Server mit Nachrichten fluten', async () => {
    const c = new Client(port);
    await c.open();
    const closed = new Promise<void>((ok) => c.ws.once('close', () => ok()));
    for (let i = 0; i < 80; i++) c.send({ type: 'hello' });
    await closed;
  });
});
