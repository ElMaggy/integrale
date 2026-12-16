import { formatName } from '../src/online/protocol';
import type { ClientMessage, Identity, ServerMessage } from '../src/online/protocol';
import { Registry, RegistryError } from './registry';
import { TableError, TableRoom, validateSettings } from './table';
import type { RoomHost, RoomOptions } from './table';

export interface Connection {
  send(message: ServerMessage): void;
  close(): void;
}

interface ConnState {
  identity: Identity | null;
  /** Zeitpunkte der letzten Nachrichten (Ratenbegrenzung). */
  recent: number[];
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne leicht verwechselbare Zeichen
const MAX_TABLES = 50;
const MAX_MESSAGES_PER_5S = 40;
const MAX_INVITES_PER_MINUTE = 10;

/** Vermittelt zwischen Verbindungen, Namensverzeichnis und Tischen. */
export class Hub implements RoomHost {
  private conns = new Map<Connection, ConnState>();
  private players = new Map<string, Connection>();
  private tables = new Map<string, TableRoom>();
  private playerTable = new Map<string, string>();
  private inviteTimes = new Map<string, number[]>();

  constructor(private registry: Registry, private roomOptions: RoomOptions = {}, private now: () => number = Date.now) {}

  get tableCount(): number {
    return this.tables.size;
  }
  get onlineCount(): number {
    return this.players.size;
  }

  // ---------- RoomHost ----------
  send(playerId: string, message: ServerMessage): void {
    if (message.type === 'left') this.playerTable.delete(playerId);
    this.players.get(playerId)?.send(message);
  }
  closed(code: string, memberIds: string[]): void {
    this.tables.delete(code);
    for (const id of memberIds) if (this.playerTable.get(id) === code) this.playerTable.delete(id);
  }

  // ---------- Verbindungen ----------
  connect(conn: Connection): void {
    this.conns.set(conn, { identity: null, recent: [] });
  }

  disconnect(conn: Connection): void {
    const state = this.conns.get(conn);
    this.conns.delete(conn);
    const id = state?.identity?.id;
    if (!id || this.players.get(id) !== conn) return;
    this.players.delete(id);
    this.room(id)?.setConnected(id, false);
  }

  private room(playerId: string): TableRoom | undefined {
    const code = this.playerTable.get(playerId);
    return code ? this.tables.get(code) : undefined;
  }

  private bind(conn: Connection, state: ConnState, identity: Identity): void {
    const previous = this.players.get(identity.id);
    if (previous && previous !== conn) {
      const prevState = this.conns.get(previous);
      if (prevState) prevState.identity = null;
      previous.send({ type: 'error', message: 'Du hast die Seite in einem anderen Fenster geöffnet. Dieses Fenster ist jetzt abgemeldet.' });
      previous.close();
    }
    state.identity = identity;
    this.players.set(identity.id, conn);
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < 5; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      if (!this.tables.has(code)) return code;
    }
  }

  /** Verarbeitet eine eingehende Nachricht. Fehler gehen als Text an den Absender zurück. */
  message(conn: Connection, raw: string): void {
    const state = this.conns.get(conn);
    if (!state) return;
    const now = this.now();
    state.recent = state.recent.filter((t) => now - t < 5000);
    state.recent.push(now);
    if (state.recent.length > MAX_MESSAGES_PER_5S) {
      conn.send({ type: 'error', message: 'Zu viele Nachrichten. Verbindung wird getrennt.' });
      conn.close();
      return;
    }
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') throw new Error('Format');
    } catch {
      conn.send({ type: 'error', message: 'Nachricht nicht lesbar.' });
      return;
    }
    try {
      this.handle(conn, state, msg);
    } catch (err) {
      if (err instanceof TableError || err instanceof RegistryError) conn.send({ type: 'error', message: err.message });
      else {
        console.error('Fehler bei Nachricht', msg.type, err);
        conn.send({ type: 'error', message: 'Interner Fehler.' });
      }
    }
  }

  private handle(conn: Connection, state: ConnState, msg: ClientMessage): void {
    if (msg.type === 'ping') {
      conn.send({ type: 'pong' });
      return;
    }
    if (msg.type === 'hello') {
      const identity = this.registry.authenticate(msg.id, msg.token);
      if (identity) this.bind(conn, state, identity);
      const room = identity ? this.room(identity.id) : undefined;
      conn.send({ type: 'welcome', identity, tableCode: room && identity && room.hasMember(identity.id) ? room.code : null });
      if (room && identity && room.hasMember(identity.id)) room.join(identity.id, formatName(identity));
      return;
    }
    if (msg.type === 'register') {
      if (state.identity) throw new RegistryError('Du hast bereits einen Namen. Nutze "Umbenennen".');
      const { identity, token } = this.registry.register(msg.name);
      this.bind(conn, state, identity);
      conn.send({ type: 'identity', identity, token });
      return;
    }

    const me = state.identity;
    if (!me) throw new RegistryError('Wähle zuerst einen Namen.');
    const label = formatName(me);
    const room = this.room(me.id);
    const needRoom = (): TableRoom => {
      if (!room) throw new TableError('Du bist an keinem Tisch.');
      return room;
    };

    switch (msg.type) {
      case 'rename': {
        const identity = this.registry.rename(me.id, msg.name);
        state.identity = identity;
        conn.send({ type: 'identity', identity, token: null });
        room?.join(identity.id, formatName(identity));
        return;
      }
      case 'createTable': {
        const settings = validateSettings(msg.settings);
        if (this.tables.size >= MAX_TABLES) throw new TableError('Es sind gerade zu viele Tische offen.');
        room?.remove(me.id, 'Du hast den Tisch gewechselt.');
        const code = this.newCode();
        this.playerTable.set(me.id, code);
        this.tables.set(code, new TableRoom(code, settings, me.id, label, this, this.roomOptions));
        return;
      }
      case 'joinTable': {
        const code = String(msg.code ?? '').toUpperCase().trim();
        const target = this.tables.get(code);
        if (!target) throw new TableError('Diesen Tisch gibt es nicht (mehr).');
        if (room === target) {
          target.join(me.id, label);
          return;
        }
        room?.remove(me.id, 'Du hast den Tisch gewechselt.');
        target.join(me.id, label);
        this.playerTable.set(me.id, code);
        return;
      }
      case 'invite': {
        const r = needRoom();
        const times = (this.inviteTimes.get(me.id) ?? []).filter((t) => this.now() - t < 60_000);
        if (times.length >= MAX_INVITES_PER_MINUTE) throw new TableError('Zu viele Einladungen. Warte einen Moment.');
        const target = this.registry.find(msg.target);
        if (!target) throw new TableError('Diesen Spieler gibt es nicht. Schreibweise: Name#123');
        if (target.id === me.id) throw new TableError('Du kannst dich nicht selbst einladen.');
        const targetConn = this.players.get(target.id);
        if (!targetConn) throw new TableError(`${formatName(target)} ist gerade nicht online. Schick stattdessen den Einladungslink.`);
        if (r.hasMember(target.id)) throw new TableError(`${formatName(target)} ist schon an diesem Tisch.`);
        times.push(this.now());
        this.inviteTimes.set(me.id, times);
        targetConn.send({ type: 'invite', from: label, code: r.code });
        conn.send({ type: 'info', message: `Einladung an ${formatName(target)} gesendet.` });
        return;
      }
      case 'updateSettings':
        return needRoom().updateSettings(me.id, msg.settings);
      case 'kick':
        return needRoom().kick(me.id, String(msg.id));
      case 'start':
        return needRoom().start(me.id);
      case 'endTable':
        return needRoom().end(me.id);
      case 'leaveTable':
        return room?.remove(me.id, 'Du hast den Tisch verlassen.');
      case 'action':
        return needRoom().action(me.id, msg.seq, msg.action);
      case 'rebuy':
        return needRoom().rebuy(me.id);
      case 'sitIn':
        return room?.sitIn(me.id);
      case 'reaction':
        return room?.reaction(me.id, msg.reaction);
      case 'chat':
        return needRoom().chat(me.id, msg.text);
      case 'chatDelete':
        return room?.chatDelete(me.id, msg.id);
      case 'botAction':
        return room?.botAction(me.id, msg.id, msg.action);
      default:
        throw new TableError('Unbekannte Nachricht.');
    }
  }
}
