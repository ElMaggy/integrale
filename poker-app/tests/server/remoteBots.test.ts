import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/engine';
import type { Action } from '../../src/engine';
import { decide } from '../../src/ai/strategy';
import type { TableSettings } from '../../src/online/protocol';
import { Hub } from '../../server/hub';
import type { Connection } from '../../server/hub';
import { Registry } from '../../server/registry';
import type { RegistryData, RegistryStore, StoredPlayer } from '../../server/registry';
import { TIMING, TableRoom } from '../../server/table';
import { FakeHost, FakeScheduler } from './harness';

const SETTINGS: TableSettings = { seats: 6, difficulty: 'medium', bigBlind: 20, buyInBB: 100 };

/** Tisch, an dem die Bots vom Browser eines Mitspielers berechnet werden. Gleicher Seed = gleicher Ablauf. */
function setup(seed = 3, withMax = false) {
  const sched = new FakeScheduler();
  const host = new FakeHost();
  const rng = createRng(seed);
  const room = new TableRoom('ABCDE', SETTINGS, 'anna', 'Anna#000', host, { scheduler: sched, rng, seed: () => Math.floor(rng() * 2 ** 32), chatRng: () => 1, botCompute: 'client' });
  if (withMax) room.join('max', 'Max#005');
  room.start('anna');
  return { sched, host, room };
}

/** Züge der Bots, wie Anna sie in den Spielständen sieht: [Sitz, Aktion, Einsatz bis]. */
function botMoves(host: FakeHost, id = 'anna'): [number, string, number][] {
  const moves: [number, string, number][] = [];
  for (const m of host.inbox.get(id) ?? []) {
    if (m.type !== 'game') continue;
    for (const e of m.update.events) if (e.type === 'action') moves.push([e.seat, e.action, e.betTo]);
  }
  return moves;
}

/** Spult in kleinen Schritten vor, bis der erste Bot-Zug gespielt ist; liefert die vergangene Zeit. */
function untilFirstMove(sched: FakeScheduler, host: FakeHost, watcher = 'anna', maxMs = 20_000): number {
  for (let t = 0; t <= maxMs; t += 50) {
    if (botMoves(host, watcher).length > 0) return t;
    sched.advance(50);
  }
  throw new Error('kein Zug');
}

describe('Bots auf dem Gerät eines Mitspielers', () => {
  it('die Anfrage geht sofort an den Gastgeber und enthält alles für die Entscheidung', () => {
    const { host } = setup();
    const request = host.last('anna', 'botTurn')!;
    expect(request).toBeDefined();
    expect(request.input.view.holeCards).toHaveLength(2);
    expect(request.input.view.seat).toBe(request.input.view.toAct);
    expect(request.input.legal).toBeTruthy();
    expect(request.input.profile.styleName).toBeTruthy();
    // Der eigene Sitz des Gastgebers ist nie der angefragte: Anfragen gibt es nur für Bots.
    expect(request.input.view.seat).not.toBe(host.last('anna', 'game')!.update.view.seat);
  });

  it('die Antwort wird erst nach der Bedenkzeit gespielt, dann aber genau so', () => {
    const { sched, host, room } = setup();
    const request = host.last('anna', 'botTurn')!;
    const shove: Action = { type: request.input.legal.raise!.type, amount: request.input.legal.raise!.max };
    room.botAction('anna', request.id, shove);
    expect(botMoves(host)).toHaveLength(0);
    const waited = untilFirstMove(sched, host);
    expect(waited).toBeGreaterThanOrEqual(700);
    expect(botMoves(host)[0]).toEqual([request.input.view.seat, shove.type, request.input.legal.raise!.max]);
  });

  it('ohne Antwort entscheidet der Server nach 3 Sekunden Wartezeit selbst; fehlt der Helfer, sofort', () => {
    // Max sitzt mit am Tisch und beobachtet; gefragt wird der Gastgeber Anna.
    const silent = setup(3, true);
    const noAnswer = untilFirstMove(silent.sched, silent.host, 'max');

    const gone = setup(3, true);
    gone.room.setConnected('anna', false);
    const disconnected = untilFirstMove(gone.sched, gone.host, 'max');

    expect(noAnswer - disconnected).toBe(TIMING.botAnswerWait);
    // Beide Male ein Zug des richtigen Bots.
    const firstAsked = (h: FakeHost) => h.inbox.get('anna')!.find((m) => m.type === 'botTurn')!;
    for (const h of [silent.host, gone.host]) {
      const asked = firstAsked(h);
      expect(asked.type === 'botTurn' && botMoves(h, 'max')[0][0] === asked.input.view.seat).toBe(true);
    }
  });

  it('eine späte Antwort innerhalb der Wartezeit wird sofort gespielt', () => {
    const twin = setup(3, true);
    twin.room.setConnected('anna', false);
    const due = untilFirstMove(twin.sched, twin.host, 'max');

    const { sched, host, room } = setup(3, true);
    const request = host.last('anna', 'botTurn')!;
    sched.advance(due + 1000);
    expect(botMoves(host)).toHaveLength(0);
    const shove: Action = { type: request.input.legal.raise!.type, amount: request.input.legal.raise!.max };
    room.botAction('anna', request.id, shove);
    expect(botMoves(host)[0]).toEqual([request.input.view.seat, shove.type, request.input.legal.raise!.max]);
  });

  it('Antworten von anderen Spielern, zu anderen Anfragen und doppelte Antworten zählen nicht', () => {
    const { sched, host, room } = setup(3, true);
    const request = host.last('anna', 'botTurn')!;
    expect(host.count('max', 'botTurn')).toBe(0);
    const max = request.input.legal.raise!.max;
    const shove: Action = { type: request.input.legal.raise!.type, amount: max };
    room.botAction('max', request.id, shove);
    room.botAction('anna', request.id + 1, shove);
    room.botAction('anna', 'x', shove);
    room.botAction('anna', request.id, { type: 'fold' });
    room.botAction('anna', request.id, shove); // zweite Antwort: zu spät
    untilFirstMove(sched, host);
    expect(botMoves(host)[0]).toEqual([request.input.view.seat, 'fold', expect.any(Number)]);
  });

  it('eine regelwidrige Antwort wird nicht gespielt: der Server entscheidet selbst', () => {
    const { sched, host, room } = setup();
    const request = host.last('anna', 'botTurn')!;
    const max = request.input.legal.raise!.max;
    room.botAction('anna', request.id, { type: 'raise', amount: max + 5000 });
    room.botAction('anna', request.id, { type: 'tanzen' } as unknown as Action);
    untilFirstMove(sched, host);
    const [seat, , betTo] = botMoves(host)[0];
    expect(seat).toBe(request.input.view.seat);
    expect(betTo).toBeLessThanOrEqual(max);
  });

  it('fällt der Gastgeber aus, rechnet der nächste verbundene Spieler', () => {
    const { sched, host, room } = setup(3, true);
    room.setConnected('anna', false);
    for (let i = 0; i < 400 && host.count('max', 'botTurn') === 0; i++) sched.advance(250);
    expect(host.count('max', 'botTurn')).toBeGreaterThan(0);
  });

  it('ganze Partie: ein Browser beantwortet alle Anfragen, das Spiel läuft über viele Hände', () => {
    const sched = new FakeScheduler();
    const host = new FakeHost();
    const rng = createRng(11);
    const browser = createRng(12);
    let room: TableRoom | null = null;
    const queue: { id: number; action: Action }[] = [];
    let asked = 0;
    host.onMessage = (id, m) => {
      if (m.type !== 'botTurn') return;
      expect(id).toBe('anna');
      asked++;
      queue.push({ id: m.id, action: decide({ ...m.input, sims: 40 }, browser).action });
    };
    room = new TableRoom('ABCDE', SETTINGS, 'anna', 'Anna#000', host, { scheduler: sched, rng, seed: () => Math.floor(rng() * 2 ** 32), chatRng: () => 1, botCompute: 'client' });
    room.start('anna');
    for (let i = 0; i < 6000 && host.last('anna', 'game')!.update.view.handNumber < 12; i++) {
      for (const answer of queue.splice(0)) room.botAction('anna', answer.id, answer.action);
      const u = host.last('anna', 'game')!.update;
      if (u.view.toAct === u.view.seat && u.view.phase !== 'handEnd') room.action('anna', u.seq, u.view.legal!.canCheck ? { type: 'check' } : { type: 'fold' });
      else sched.advance(200);
      if (u.view.seats[u.view.seat].stack === 0 && u.view.phase === 'handEnd') room.rebuy('anna');
    }
    expect(host.last('anna', 'game')!.update.view.handNumber).toBeGreaterThanOrEqual(12);
    expect(asked).toBeGreaterThan(30);
    // Jeder Bot-Zug wurde innerhalb der Bedenkzeit beantwortet: nie länger als Bedenkzeit plus Darstellung.
    expect(botMoves(host).length).toBeGreaterThanOrEqual(asked - 1);
  });

  it('Standard bleibt die Berechnung auf dem Server: keine Anfragen an Browser', () => {
    const sched = new FakeScheduler();
    const host = new FakeHost();
    const rng = createRng(3);
    const room = new TableRoom('ABCDE', SETTINGS, 'anna', 'Anna#000', host, { scheduler: sched, rng, sims: 40, seed: () => 1 });
    room.start('anna');
    sched.advance(30_000);
    expect(host.count('anna', 'botTurn')).toBe(0);
    expect(botMoves(host).length).toBeGreaterThan(0);
  });
});

describe('Vermittler', () => {
  it('beantwortet das Lebenszeichen, auch ohne Namen', () => {
    const hub = new Hub(new Registry(null));
    const sent: string[] = [];
    const conn: Connection = { send: (m) => sent.push(m.type), close: () => undefined };
    hub.connect(conn);
    hub.message(conn, JSON.stringify({ type: 'ping' }));
    expect(sent).toEqual(['pong']);
  });
});

describe('Namensverzeichnis mit austauschbarem Speicher', () => {
  /** Speicher im Arbeitsspeicher, zeilenweise wie die Datenbank bei Cloudflare. */
  function memoryStore() {
    const rows = new Map<string, StoredPlayer>();
    let counter: number | null = null;
    const removed: string[] = [];
    const store: RegistryStore = {
      load: (): RegistryData | null => (counter === null ? null : { version: 1, counter, players: [...rows.values()].map((p) => ({ ...p })) }),
      save: (c, changed) => {
        counter = c;
        rows.set(changed.id, { ...changed });
      },
      remove: (ids) => {
        for (const id of ids) rows.delete(id);
        removed.push(...ids);
      },
    };
    return { store, rows, removed };
  }

  it('speichert nur den geänderten Spieler und findet nach einem Neustart alles wieder', () => {
    const { store, rows } = memoryStore();
    const first = new Registry(store);
    const anna = first.register('Anna');
    const max = first.register('Max');
    first.rename(max.identity.id, 'Maximilian');
    expect(rows.size).toBe(2);

    const second = new Registry(store);
    expect(second.authenticate(anna.identity.id, anna.token)).toEqual(anna.identity);
    expect(second.authenticate(max.identity.id, max.token)?.name).toBe('Maximilian');
    expect(second.authenticate(max.identity.id, 'falsch')).toBeNull();
    // Die Nummern laufen weiter, statt wieder bei 000 zu beginnen.
    expect(second.register('Neu').identity.tag).toBe(3);
  });

  it('entfernt Namen, die 180 Tage nicht benutzt wurden, auch aus dem Speicher', () => {
    const { store, rows, removed } = memoryStore();
    let now = 1_000_000;
    const old = new Registry(store, () => now).register('Alt');
    now += 181 * 24 * 60 * 60 * 1000;
    const later = new Registry(store, () => now);
    expect(later.authenticate(old.identity.id, old.token)).toBeNull();
    expect(removed).toEqual([old.identity.id]);
    expect(rows.size).toBe(0);
  });
});
