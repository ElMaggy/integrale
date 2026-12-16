import { describe, expect, it } from 'vitest';
import type { TableSettings } from '../../src/online/protocol';
import { TableRoom } from '../../server/table';
import { FakeHost, FakeScheduler } from './harness';

const SETTINGS: TableSettings = { seats: 6, difficulty: 'medium', bigBlind: 20, buyInBB: 100 };

function setup() {
  const sched = new FakeScheduler();
  const host = new FakeHost();
  const room = new TableRoom('ABCDE', SETTINGS, 'anna', 'Anna#000', host, { scheduler: sched });
  return { sched, host, room };
}

describe('Chat am Tisch', () => {
  it('verteilt Nachrichten an alle und schickt Neuen den Verlauf', () => {
    const { host, room } = setup();
    room.join('max', 'Max#005');
    room.chat('anna', '  Hallo\nzusammen  ');
    const msg = host.last('max', 'chat')!.message;
    expect(msg).toMatchObject({ from: 'anna', label: 'Anna#000', text: 'Hallo zusammen' });
    expect(host.last('anna', 'chat')!.message.id).toBe(msg.id);
    room.join('lena', 'Lena#001');
    expect(host.last('lena', 'chatHistory')!.messages.map((m) => m.text)).toEqual(['Hallo zusammen']);
  });

  it('kürzt lange Texte und ignoriert leere', () => {
    const { host, room } = setup();
    room.chat('anna', '   ');
    room.chat('anna', 42);
    expect(host.last('anna', 'chat')).toBeUndefined();
    room.chat('anna', 'x'.repeat(500));
    expect(host.last('anna', 'chat')!.message.text).toHaveLength(200);
  });

  it('nur eigene Nachrichten lassen sich löschen, für alle', () => {
    const { host, room } = setup();
    room.join('max', 'Max#005');
    room.chat('anna', 'Hallo');
    const id = host.last('anna', 'chat')!.message.id;
    room.chatDelete('max', id);
    expect(host.last('anna', 'chatDeleted')).toBeUndefined();
    room.chatDelete('anna', id);
    expect(host.last('max', 'chatDeleted')!.id).toBe(id);
    room.join('lena', 'Lena#001');
    expect(host.last('lena', 'chatHistory')!.messages).toEqual([]);
  });

  it('bremst zu viele Nachrichten', () => {
    const { sched, host, room } = setup();
    for (let i = 0; i < 6; i++) room.chat('anna', `n${i}`);
    expect(() => room.chat('anna', 'zu viel')).toThrow(/schnell/);
    sched.advance(10_001);
    room.chat('anna', 'wieder da');
    expect(host.last('anna', 'chat')!.message.text).toBe('wieder da');
  });
});
