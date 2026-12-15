import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/engine';
import type { Action } from '../../src/engine';
import type { GameUpdate, TableSettings } from '../../src/online/protocol';
import { TIMING, TableRoom, validateSettings } from '../../server/table';
import { FakeHost, FakeScheduler } from './harness';

const SETTINGS: TableSettings = { seats: 6, difficulty: 'medium', bigBlind: 20, buyInBB: 100 };

function setup(settings: TableSettings = SETTINGS, seed = 1) {
  const sched = new FakeScheduler();
  const host = new FakeHost();
  const rng = createRng(seed);
  const room = new TableRoom('ABCDE', settings, 'anna', 'Anna#000', host, { scheduler: sched, rng, sims: 60, seed: () => Math.floor(rng() * 2 ** 32) });
  return { sched, host, room, rng };
}
const game = (host: FakeHost, id: string): GameUpdate => host.last(id, 'game')!.update;
const myTurn = (u: GameUpdate) => u.view.toAct === u.view.seat && u.view.phase !== 'handEnd';
const passive = (u: GameUpdate): Action => (u.view.legal!.canCheck ? { type: 'check' } : { type: 'call' });

/** Spult vor, bis der Spieler am Zug ist (oder die Zeit um ist). */
function untilTurn(sched: FakeScheduler, host: FakeHost, id: string, maxMs = 600_000): boolean {
  for (let t = 0; t < maxMs; t += 250) {
    const u = host.last(id, 'game')?.update;
    if (u && myTurn(u)) return true;
    sched.advance(250);
  }
  return false;
}

describe('Einstellungen', () => {
  it('nimmt nur erlaubte Werte an', () => {
    expect(validateSettings(SETTINGS)).toEqual(SETTINGS);
    for (const bad of [null, {}, { ...SETTINGS, seats: 10 }, { ...SETTINGS, seats: 1 }, { ...SETTINGS, difficulty: 'gott' }, { ...SETTINGS, bigBlind: 7 }, { ...SETTINGS, buyInBB: 1000 }]) {
      expect(() => validateSettings(bad)).toThrow();
    }
  });
});

describe('Warteraum', () => {
  it('Gastgeber, Beitritt, Einstellungen, Entfernen', () => {
    const { host, room } = setup();
    room.join('max', 'Max#005');
    let lobby = host.last('max', 'lobby')!.lobby;
    expect(lobby.members.map((m) => [m.label, m.host])).toEqual([['Anna#000', true], ['Max#005', false]]);
    expect(() => room.updateSettings('max', SETTINGS)).toThrow(/Gastgeber/);
    expect(() => room.start('max')).toThrow(/Gastgeber/);
    room.updateSettings('anna', { ...SETTINGS, seats: 2 });
    expect(() => room.join('lena', 'Lena#001')).toThrow(/voll/);
    expect(() => room.updateSettings('anna', { ...SETTINGS, seats: 2, bigBlind: 3 })).toThrow();
    room.kick('anna', 'max');
    expect(host.last('max', 'left')!.reason).toMatch(/entfernt/);
    lobby = host.last('anna', 'lobby')!.lobby;
    expect(lobby.members).toHaveLength(1);
  });

  it('Gastgeber geht: der nächste Mensch übernimmt; letzter geht: Tisch schließt', () => {
    const { host, room } = setup();
    room.join('max', 'Max#005');
    room.remove('anna', 'verlassen');
    expect(host.last('max', 'lobby')!.lobby.members[0]).toMatchObject({ label: 'Max#005', host: true });
    room.remove('max', 'verlassen');
    expect(host.closedCodes).toEqual(['ABCDE']);
  });
});

describe('Spiel auf dem Server', () => {
  it('Start füllt mit Bots auf und lost die Sitze aus', () => {
    const { host, room } = setup();
    room.join('max', 'Max#005');
    room.start('anna');
    const u = game(host, 'anna');
    expect(u.view.seats).toHaveLength(6);
    expect(u.view.seats.filter((s) => s.name.includes('#'))).toHaveLength(2);
    expect(u.seatLabels.filter((l) => l?.startsWith('Bot'))).toHaveLength(4);
    expect(u.view.holeCards).toHaveLength(2);
    expect(game(host, 'max').view.seat).not.toBe(u.view.seat);
  });

  it('niemand erhält je fremde Karten vor dem Showdown, und nur der Spieler am Zug erhält Aktionen', () => {
    const { sched, host, room, rng } = setup({ ...SETTINGS, seats: 5 }, 7);
    const ids = ['anna', 'max', 'lena'];
    room.join('max', 'Max#005');
    room.join('lena', 'Lena#001');
    let checked = 0;
    let hands = 0;
    host.onMessage = (id, m) => {
      if (m.type !== 'game') return;
      const { view, events } = m.update;
      const json = JSON.stringify(m.update);
      expect(json).not.toContain('"deck"');
      expect(json).not.toContain('"seed"');
      for (const s of view.seats) {
        if (s.id !== view.seat && !view.revealed.includes(s.id)) expect(s.holeCards).toBeNull();
      }
      if (view.toAct !== view.seat) expect(view.legal).toBeNull();
      for (const e of events) if (e.type === 'handEnded' && id === 'anna') hands++;
      checked++;
      // Simulierter Spieler: antwortet nach kurzer Zeit mit einer zufälligen erlaubten Aktion.
      if (myTurn(m.update)) {
        const legal = view.legal!;
        const roll = rng();
        let action: Action;
        if (legal.raise && roll < 0.25) action = { type: legal.raise.type, amount: roll < 0.05 ? legal.raise.max : legal.raise.min };
        else if (legal.canCheck) action = { type: 'check' };
        else action = roll < 0.75 ? { type: 'call' } : { type: 'fold' };
        const seq = m.update.seq;
        sched.setTimeout(() => {
          try {
            room.action(id, seq, action);
          } catch {
            // Zug war inzwischen überholt
          }
        }, 200 + rng() * 800);
      }
      // Pleite: neu einkaufen.
      if (view.phase === 'handEnd' && view.seats[view.seat].stack === 0) {
        sched.setTimeout(() => {
          try {
            room.rebuy(id);
          } catch {
            // schon eingekauft
          }
        }, 100);
      }
    };
    room.start('anna');
    while (hands < 300) sched.advance(5_000);
    expect(hands).toBeGreaterThanOrEqual(300);
    expect(checked).toBeGreaterThan(3000);
    for (const id of ids) expect(host.count(id, 'error')).toBe(0);
  }, 120_000);

  it('lehnt falsche und veraltete Züge ab', () => {
    const { sched, host, room } = setup({ ...SETTINGS, seats: 2 });
    room.join('max', 'Max#005');
    room.start('anna');
    sched.advance(1);
    const turn = myTurn(game(host, 'anna')) ? 'anna' : 'max';
    const other = turn === 'anna' ? 'max' : 'anna';
    const u = game(host, turn);
    expect(() => room.action(other, u.seq, { type: 'fold' })).toThrow(/nicht am Zug/);
    expect(() => room.action(turn, u.seq, { type: 'raise', amount: 1 })).toThrow();
    expect(() => room.action(turn, u.seq, { type: 'hack' })).toThrow(/Unbekannt/);
    expect(() => room.action('fremd', u.seq, { type: 'fold' })).toThrow(/sitzt nicht/);
    room.action(turn, u.seq - 1, { type: 'fold' }); // veraltet: wird still ignoriert
    expect(game(host, turn).seq).toBe(u.seq);
    room.action(turn, u.seq, passive(u));
    expect(game(host, turn).seq).toBe(u.seq + 1);
  });

  it('Bedenkzeit: nach 60 s plus Reserve wird gecheckt oder gefoldet, nach zwei Aussetzern setzt der Spieler aus', () => {
    const { sched, host, room } = setup({ ...SETTINGS, seats: 3 });
    room.start('anna');
    expect(untilTurn(sched, host, 'anna')).toBe(true);
    const first = game(host, 'anna');
    expect(first.turnMs).toBeGreaterThan(TIMING.turn);
    expect(first.turnMs).toBeLessThanOrEqual(TIMING.turn + TIMING.timeBank + 2000);
    sched.advance(TIMING.turn + TIMING.timeBank - 5000);
    expect(game(host, 'anna').seq).toBe(first.seq); // noch Zeit
    sched.advance(10_000);
    expect(game(host, 'anna').seq).toBeGreaterThan(first.seq); // automatisch gehandelt
    expect(game(host, 'anna').sittingOut).toBe(false);

    expect(untilTurn(sched, host, 'anna')).toBe(true);
    const second = game(host, 'anna');
    expect(second.turnMs).toBeLessThanOrEqual(TIMING.turn + 2000); // Reserve ist verbraucht
    sched.advance(TIMING.turn + 3000);
    expect(game(host, 'anna').sittingOut).toBe(true);
    expect(game(host, 'anna').seatLabels[game(host, 'anna').view.seat]).toBe('setzt aus');

    room.sitIn('anna');
    expect(game(host, 'anna').sittingOut).toBe(false);
  });

  it('Kurzreaktionen: an alle am Tisch, höchstens eine alle 3 Sekunden', () => {
    const { sched, host, room } = setup();
    room.join('max', 'Max#005');
    room.start('anna');
    room.reaction('anna', 0);
    room.reaction('anna', 1);
    room.reaction('anna', 99);
    expect(host.count('max', 'reaction')).toBe(1);
    expect(host.last('max', 'reaction')).toMatchObject({ seat: game(host, 'anna').view.seat, reaction: 0 });
    sched.advance(TIMING.reactionGap + 1);
    room.reaction('anna', 2);
    expect(host.count('max', 'reaction')).toBe(2);
  });
});

describe('Sonderfälle', () => {
  it('Verbindungsabbruch: Platz wird 60 s gehalten, dann übernimmt ein Bot; Rückkehr zur nächsten Hand', () => {
    const { sched, host, room } = setup();
    room.join('max', 'Max#005');
    room.start('anna');
    const seat = game(host, 'max').view.seat;
    host.onMessage = (id, m) => {
      // Anna spielt immer passiv mit, damit der Tisch läuft.
      if (id === 'anna' && m.type === 'game' && myTurn(m.update)) {
        const u = m.update;
        sched.setTimeout(() => room.action('anna', u.seq, passive(u)), 300);
      }
    };
    sched.advance(1);
    room.setConnected('max', false);
    expect(game(host, 'anna').seatLabels[seat]).toBe('Verbindung weg');
    sched.advance(TIMING.disconnectGrace - 1000);
    expect(room.debugSeats[seat].kind).toBe('human');
    sched.advance(2000);
    expect(room.debugSeats[seat]).toMatchObject({ kind: 'bot', reservedFor: 'max' });
    expect(host.last('anna', 'lobby')!.lobby.members.find((m) => m.id === 'max')).toMatchObject({ connected: false, seated: false });

    const chips = room.debugState!.seats[seat].stack;
    room.setConnected('max', true);
    for (let i = 0; i < 400 && room.debugSeats[seat].kind !== 'human'; i++) sched.advance(500);
    expect(room.debugSeats[seat]).toEqual({ kind: 'human', id: 'max' });
    expect(game(host, 'max').view.seat).toBe(seat);
    expect(game(host, 'max').view.seats[seat].name).toBe('Max#005');
    expect(chips).toBeGreaterThanOrEqual(0);
  });

  it('kurzer Abbruch innerhalb von 60 s: Spieler behält den Platz und bekommt den kompletten Stand', () => {
    const { sched, host, room } = setup();
    room.join('max', 'Max#005');
    room.start('anna');
    const seat = game(host, 'max').view.seat;
    room.setConnected('max', false);
    sched.advance(5000);
    const before = host.count('max', 'game');
    room.setConnected('max', true);
    expect(host.count('max', 'game')).toBeGreaterThan(before);
    expect((host.inbox.get('max') ?? []).some((m) => m.type === 'game' && m.update.snapshot)).toBe(true);
    sched.advance(TIMING.disconnectGrace + 1000);
    expect(room.debugSeats[seat]).toEqual({ kind: 'human', id: 'max' });
  });

  it('später dazukommen: ersetzt zur nächsten Hand einen Bot und startet mit frischem Stack', () => {
    const { sched, host, room } = setup({ ...SETTINGS, seats: 3 });
    host.onMessage = (id, m) => {
      if (m.type === 'game' && myTurn(m.update)) {
        const u = m.update;
        sched.setTimeout(() => room.action(id, u.seq, u.view.legal!.canCheck ? { type: 'check' } : { type: 'fold' }), 300);
      }
    };
    room.start('anna');
    sched.advance(2000);
    room.join('max', 'Max#005');
    expect(host.last('max', 'lobby')!.lobby.members.find((m) => m.id === 'max')!.seated).toBe(false);
    expect(host.count('max', 'game')).toBe(0);
    for (let i = 0; i < 400 && host.count('max', 'game') === 0; i++) sched.advance(500);
    const u = game(host, 'max');
    expect(u.view.seats[u.view.seat].name).toBe('Max#005');
    expect(u.view.seats[u.view.seat].stack + u.view.seats[u.view.seat].totalBet).toBe(2000);
    expect(room.debugSeats.filter((s) => s.kind === 'bot')).toHaveLength(1);

    room.join('lena', 'Lena#001');
    expect(() => room.join('tom', 'Tom#002')).toThrow(/voll/);
  });

  it('Verlassen: ein Bot übernimmt Platz und Chips, der Tisch läuft weiter', () => {
    const { sched, host, room } = setup({ ...SETTINGS, seats: 4 });
    room.join('max', 'Max#005');
    host.onMessage = (id, m) => {
      if (id === 'anna' && m.type === 'game' && myTurn(m.update)) {
        const u = m.update;
        sched.setTimeout(() => room.action('anna', u.seq, passive(u)), 300);
      }
    };
    room.start('anna');
    const seat = game(host, 'max').view.seat;
    sched.advance(500);
    room.remove('max', 'Du hast den Tisch verlassen.');
    expect(room.debugSeats[seat].kind).toBe('bot');
    expect(game(host, 'anna').view.seats[seat].name).not.toContain('#');
    const hand = game(host, 'anna').view.handNumber;
    sched.advance(120_000);
    expect(game(host, 'anna').view.handNumber).toBeGreaterThan(hand);
  });

  it('Tischende: fünf Minuten ohne verbundenen Menschen, oder der Gastgeber beendet', () => {
    const a = setup();
    a.room.start('anna');
    a.room.setConnected('anna', false);
    a.sched.advance(TIMING.emptyClose - 1000);
    expect(a.host.closedCodes).toEqual([]);
    a.sched.advance(2000);
    expect(a.host.closedCodes).toEqual(['ABCDE']);
    expect(a.sched.pending).toBe(0);

    const b = setup();
    b.room.join('max', 'Max#005');
    b.room.start('anna');
    expect(() => b.room.end('max')).toThrow(/Gastgeber/);
    b.room.end('anna');
    expect(b.host.last('max', 'left')!.reason).toMatch(/beendet/);
    expect(b.host.closedCodes).toEqual(['ABCDE']);
  });

  it('Pleite an einem Zweiertisch: der Tisch wartet, bis neu eingekauft wird', () => {
    const { sched, host, room } = setup({ ...SETTINGS, seats: 2, buyInBB: 50 }, 3);
    room.join('max', 'Max#005');
    host.onMessage = (id, m) => {
      if (m.type !== 'game' || !myTurn(m.update)) return;
      const u = m.update;
      const legal = u.view.legal!;
      // Beide gehen immer All-in, bis einer pleite ist.
      const action: Action = legal.raise ? { type: legal.raise.type, amount: legal.raise.max } : legal.canCheck ? { type: 'check' } : { type: 'call' };
      sched.setTimeout(() => {
        try {
          room.action(id, u.seq, action);
        } catch {
          // überholt
        }
      }, 200);
    };
    room.start('anna');
    const bust = () => ['anna', 'max'].find((id) => {
      const v = game(host, id).view;
      return v.phase === 'handEnd' && v.seats[v.seat].stack === 0;
    });
    for (let i = 0; i < 2000 && !bust(); i++) sched.advance(500);
    const loser = bust()!;
    expect(loser).toBeDefined();
    const hand = game(host, loser).view.handNumber;
    sched.advance(60_000);
    expect(game(host, loser).view.handNumber).toBe(hand); // wartet
    expect(() => room.rebuy(loser === 'anna' ? 'max' : 'anna')).toThrow(/keine Chips/);
    room.rebuy(loser);
    sched.advance(50);
    const v = game(host, loser).view;
    expect(v.handNumber).toBe(hand + 1);
    expect(v.seats[v.seat].stack + v.seats[v.seat].totalBet).toBe(1000);
  });

  it('Bots: Sprüche gehen als Nummer an alle am Tisch, Tilt erscheint im Sitz-Zusatz und klingt wieder ab', () => {
    const sched = new FakeScheduler();
    const host = new FakeHost();
    const rng = createRng(7);
    const room = new TableRoom('ABCDE', { ...SETTINGS, difficulty: 'hard', buyInBB: 50 }, 'anna', 'Anna#000', host, { scheduler: sched, rng, sims: 40, seed: () => Math.floor(rng() * 2 ** 32), chatRng: () => 0 });
    room.start('anna');
    let tilted = false;
    let calmed = false;
    for (let i = 0; i < 4000 && !(tilted && calmed && host.count('anna', 'saying') > 0); i++) {
      const u = game(host, 'anna');
      if (myTurn(u)) room.action('anna', u.seq, u.view.legal!.canCheck ? { type: 'check' } : { type: 'fold' });
      else sched.advance(500);
      if (game(host, 'anna').view.seats[game(host, 'anna').view.seat].stack === 0) room.rebuy('anna');
      const labels = game(host, 'anna').seatLabels;
      if (labels.some((l) => l?.endsWith('· auf Tilt'))) tilted = true;
      else if (tilted) calmed = true;
    }
    expect(tilted).toBe(true);
    expect(calmed).toBe(true);
    const saying = host.last('anna', 'saying')!;
    expect(Number.isInteger(saying.saying)).toBe(true);
    expect(game(host, 'anna').seatLabels[saying.seat]?.startsWith('Bot')).toBe(true);
  });
});
