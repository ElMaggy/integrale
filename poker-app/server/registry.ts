import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Identity } from '../src/online/protocol';

export interface StoredPlayer {
  id: string;
  name: string;
  tag: number;
  tokenHash: string;
  createdAt: number;
  lastSeen: number;
  renames: number[];
}

export interface RegistryData {
  version: 1;
  counter: number;
  players: StoredPlayer[];
}

/**
 * Dauerhafter Speicher des Namensverzeichnisses: eine Datei auf dem Laptop (fileStore.ts)
 * oder die Datenbank des Durable Objects bei Cloudflare (worker/index.ts).
 */
export interface RegistryStore {
  /** Gespeicherter Stand, null wenn es noch keinen gibt. */
  load(): RegistryData | null;
  /** Zähler und einen geänderten Spieler sichern. `all` liefert bei Bedarf den ganzen Stand. */
  save(counter: number, changed: StoredPlayer, all: () => RegistryData): void;
  /** Abgelaufene Spieler endgültig entfernen (optional). */
  remove?(ids: string[]): void;
}

const DAY = 24 * 60 * 60 * 1000;
const EXPIRY = 180 * DAY;
const NAME_PATTERN = /^[\p{L}\p{N} _-]{3,14}$/u;
const BLOCKED = ['arsch', 'fick', 'fotze', 'hure', 'nazi', 'hitler', 'wichs', 'schlampe', 'fuck', 'bitch', 'nigg', 'cunt', 'admin', 'server'];

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const key = (name: string, tag: number) => `${name.toLocaleLowerCase('de')}#${tag}`;

export class RegistryError extends Error {}

/** Prüft und bereinigt einen Wunschnamen. Wirft einen Fehler mit deutschem Text, wenn er nicht erlaubt ist. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') throw new RegistryError('Bitte gib einen Namen ein.');
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!NAME_PATTERN.test(name)) throw new RegistryError('Der Name braucht 3 bis 14 Zeichen: Buchstaben, Ziffern, Leerzeichen, Bindestrich oder Unterstrich.');
  const lower = name.toLocaleLowerCase('de');
  if (BLOCKED.some((w) => lower.includes(w))) throw new RegistryError('Dieser Name ist nicht erlaubt.');
  return name;
}

/**
 * Namensverzeichnis: vergibt Name#Nummer und prüft den geheimen Schlüssel.
 * Die Nummer läuft global von 000 bis 999 und beginnt dann neu; ist genau diese
 * Kombination aus Name und Nummer belegt, wird die nächste freie genommen.
 */
export class Registry {
  private counter = 0;
  private players = new Map<string, StoredPlayer>();
  private taken = new Map<string, string>();

  constructor(private store: RegistryStore | null, private now: () => number = Date.now) {
    if (!store) return;
    try {
      const data = store.load();
      if (!data) return;
      this.counter = data.counter % 1000;
      const expired: string[] = [];
      for (const p of data.players) {
        if (this.now() - p.lastSeen > EXPIRY) {
          expired.push(p.id); // 180 Tage ungenutzt: Name wird frei
          continue;
        }
        this.players.set(p.id, p);
        this.taken.set(key(p.name, p.tag), p.id);
      }
      if (expired.length > 0) store.remove?.(expired);
    } catch (err) {
      console.error('Namensverzeichnis konnte nicht gelesen werden, starte leer:', err);
    }
  }

  private save(changed: StoredPlayer): void {
    this.store?.save(this.counter, changed, () => ({ version: 1, counter: this.counter, players: [...this.players.values()] }));
  }

  private nextTag(name: string): number {
    for (let i = 0; i < 1000; i++) {
      const tag = (this.counter + i) % 1000;
      if (!this.taken.has(key(name, tag))) {
        this.counter = (tag + 1) % 1000;
        return tag;
      }
    }
    throw new RegistryError('Für diesen Namen sind alle 1.000 Nummern vergeben. Bitte wähle einen anderen.');
  }

  register(rawName: unknown): { identity: Identity; token: string } {
    const name = cleanName(rawName);
    const tag = this.nextTag(name);
    const token = randomBytes(32).toString('hex');
    const player: StoredPlayer = { id: randomUUID(), name, tag, tokenHash: hash(token), createdAt: this.now(), lastSeen: this.now(), renames: [] };
    this.players.set(player.id, player);
    this.taken.set(key(name, tag), player.id);
    this.save(player);
    return { identity: { id: player.id, name, tag }, token };
  }

  /** Liefert die Identität, wenn Schlüssel und Kennung zusammenpassen. */
  authenticate(id: unknown, token: unknown): Identity | null {
    if (typeof id !== 'string' || typeof token !== 'string') return null;
    const p = this.players.get(id);
    if (!p || p.tokenHash !== hash(token)) return null;
    if (this.now() - p.lastSeen > DAY) {
      p.lastSeen = this.now();
      this.save(p);
    }
    return { id: p.id, name: p.name, tag: p.tag };
  }

  rename(id: string, rawName: unknown): Identity {
    const p = this.players.get(id);
    if (!p) throw new RegistryError('Unbekannter Spieler.');
    const name = cleanName(rawName);
    p.renames = p.renames.filter((t) => this.now() - t < DAY);
    if (p.renames.length >= 5) throw new RegistryError('Du kannst deinen Namen höchstens fünfmal am Tag ändern.');
    const tag = this.nextTag(name);
    this.taken.delete(key(p.name, p.tag));
    p.name = name;
    p.tag = tag;
    p.renames.push(this.now());
    p.lastSeen = this.now();
    this.taken.set(key(name, tag), p.id);
    this.save(p);
    return { id: p.id, name, tag };
  }

  /** Sucht einen Spieler über "Name#123" (Groß- und Kleinschreibung egal). */
  find(label: unknown): Identity | null {
    if (typeof label !== 'string') return null;
    const m = /^(.*)#(\d{1,3})$/.exec(label.normalize('NFC').trim());
    if (!m) return null;
    const id = this.taken.get(key(m[1].replace(/\s+/g, ' ').trim(), Number(m[2])));
    const p = id ? this.players.get(id) : undefined;
    return p ? { id: p.id, name: p.name, tag: p.tag } : null;
  }

  get size(): number {
    return this.players.size;
  }
}
