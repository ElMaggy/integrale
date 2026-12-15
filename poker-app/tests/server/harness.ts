import type { ServerMessage } from '../../src/online/protocol';
import type { RoomHost, Scheduler } from '../../server/table';

/** Uhr und Timer zum Vorspulen in Tests. */
export class FakeScheduler implements Scheduler {
  time = 0;
  private nextId = 1;
  private timers = new Map<number, { at: number; fn: () => void }>();
  now = () => this.time;
  setTimeout = (fn: () => void, ms: number) => {
    const id = this.nextId++;
    this.timers.set(id, { at: this.time + Math.max(0, ms), fn });
    return id;
  };
  clearTimeout = (handle: unknown) => {
    this.timers.delete(handle as number);
  };
  /** Führt alle Timer bis zum Zeitpunkt `time + ms` in der richtigen Reihenfolge aus. */
  advance(ms: number): void {
    const end = this.time + ms;
    for (;;) {
      let nextId = -1;
      let nextAt = Infinity;
      for (const [id, t] of this.timers) {
        if (t.at < nextAt || (t.at === nextAt && id < nextId)) {
          nextAt = t.at;
          nextId = id;
        }
      }
      if (nextId < 0 || nextAt > end) break;
      const t = this.timers.get(nextId)!;
      this.timers.delete(nextId);
      this.time = t.at;
      t.fn();
    }
    this.time = end;
  }
  get pending(): number {
    return this.timers.size;
  }
}

/** Sammelt alle Nachrichten je Spieler. */
export class FakeHost implements RoomHost {
  inbox = new Map<string, ServerMessage[]>();
  closedCodes: string[] = [];
  onMessage: ((id: string, m: ServerMessage) => void) | null = null;
  send(id: string, message: ServerMessage): void {
    if (!this.inbox.has(id)) this.inbox.set(id, []);
    this.inbox.get(id)!.push(message);
    this.onMessage?.(id, message);
  }
  closed(code: string): void {
    this.closedCodes.push(code);
  }
  last<T extends ServerMessage['type']>(id: string, type: T): Extract<ServerMessage, { type: T }> | undefined {
    const list = this.inbox.get(id) ?? [];
    for (let i = list.length - 1; i >= 0; i--) if (list[i].type === type) return list[i] as Extract<ServerMessage, { type: T }>;
    return undefined;
  }
  count(id: string, type: ServerMessage['type']): number {
    return (this.inbox.get(id) ?? []).filter((m) => m.type === type).length;
  }
}
