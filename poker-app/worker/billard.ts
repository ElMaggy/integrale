// Online-Billard: ein Durable Object je Raum (Raumcode aus 4 Zeichen).
// Der Raum hat zwei Plätze. Er reicht die Nachrichten der Spieler weiter und merkt sich den
// letzten Spielstand, damit man nach einem Verbindungsabbruch weiterspielen kann.
// Die Physik und die Regeln rechnet der Browser des Spielers, der gerade stößt.
import { DurableObject } from 'cloudflare:workers';
import { raumLaden, raumSichern, leerHalten, wiederDa, leerenRaumLoeschen } from './raumspeicher';

/** Größte angenommene Nachricht in Zeichen (ein Spielstand hat etwa 2 KB). */
const MAX_MESSAGE = 32 * 1024;

export const RAUMCODE = /^[A-HJ-NP-Z2-9]{4}$/;

interface Platz {
  id: string;
  name: string;
  ws: WebSocket | null;
}

/** Chatnachricht im Raum. */
interface ChatNachricht {
  id: string;
  sitz: number;
  name: string;
  text: string;
  zeit: number;
}

/** So viele Nachrichten merkt sich der Raum (für Wiederverbinden). */
const CHAT_MERKEN = 60;
const CHAT_LAENGE = 200;
/** Höchstens so viele Chatnachrichten je Spieler in 10 Sekunden. */
const CHAT_PRO_10S = 6;

interface Stand {
  amZug: number;
  sieger: number | null;
  meldung?: string;
  namen?: string[];
  [key: string]: unknown;
}

function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

/** Wie text(), aber Zeilenumbrüche und Steuerzeichen werden zu Leerzeichen. */
function text_(v: unknown, max: number): string {
  // eslint-disable-next-line no-control-regex
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
}

function istStand(v: unknown): v is Stand {
  if (!v || typeof v !== 'object') return false;
  const s = v as Stand;
  return (s.amZug === 0 || s.amZug === 1) && (s.sieger === null || s.sieger === 0 || s.sieger === 1) && Array.isArray(s.kugeln);
}

export class BillardRaum extends DurableObject {
  private plaetze: Platz[] = [];
  private stand: Stand | null = null;
  private chat: ChatNachricht[] = [];
  private chatZeiten: number[][] = [[], []];
  private chatZaehler = 0;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => raumLaden(ctx, this));
  }

  /** Raum speichern, damit er einen Neustart des Servers übersteht. */
  private sichern() {
    raumSichern(this.ctx, this, ['plaetze', 'stand', 'chat', 'chatZaehler']);
  }

  /** Lange niemand verbunden: Raum löschen, damit der Code wieder frei wird. */
  async alarm() {
    if (await leerenRaumLoeschen(this.ctx, this)) this.zuruecksetzen();
  }

  private zuruecksetzen() {
    this.plaetze = [];
    this.stand = null;
    this.chat = [];
    this.chatZeiten = [[], []];
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Hier wird eine WebSocket-Verbindung erwartet.', { status: 426 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const ws = pair[1];
    ws.accept();

    let sitz = -1;
    ws.addEventListener('message', (event) => {
      if (typeof event.data !== 'string' || event.data.length > MAX_MESSAGE) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hallo') sitz = this.hallo(ws, msg);
      else if (sitz >= 0 && this.plaetze[sitz]?.ws === ws) this.nachricht(sitz, msg);
      // Zielbewegungen ändern nichts am Stand und kommen sehr oft: nicht jedes Mal speichern.
      if (msg.t !== 'ziel') this.sichern();
    });
    const weg = () => {
      if (sitz < 0) return;
      const p = this.plaetze[sitz];
      if (p && p.ws === ws) {
        p.ws = null;
        this.an(1 - sitz, { t: 'gegner', name: p.name, online: false });
      }
      // Leerer Raum: erst nach einer Weile vergessen (Tablets trennen bei Bildschirm aus).
      if (this.plaetze.every((x) => !x.ws)) leerHalten(this.ctx);
    };
    ws.addEventListener('close', weg);
    ws.addEventListener('error', weg);
    return new Response(null, { status: 101, webSocket: client });
  }

  private hallo(ws: WebSocket, msg: Record<string, unknown>): number {
    const id = text(msg.id, 64);
    const name = text(msg.name, 20) || 'Gast';
    if (!id) return -1;
    wiederDa(this.ctx);
    let sitz = this.plaetze.findIndex((p) => p.id === id);
    if (sitz < 0) {
      if (msg.neu === true && this.plaetze.length > 0) {
        this.senden(ws, { t: 'fehler', code: 'besetzt', text: 'Dieser Raum ist schon vergeben.' });
        ws.close(1000, 'besetzt');
        return -1;
      }
      if (msg.neu !== true && this.plaetze.length === 0) {
        this.senden(ws, { t: 'fehler', code: 'unbekannt', text: 'Diesen Raum gibt es nicht (mehr). Prüf den Code.' });
        ws.close(1000, 'unbekannt');
        return -1;
      }
      if (this.plaetze.length >= 2) {
        this.senden(ws, { t: 'fehler', code: 'voll', text: 'Der Raum ist schon voll.' });
        ws.close(1000, 'voll');
        return -1;
      }
      this.plaetze.push({ id, name, ws });
      sitz = this.plaetze.length - 1;
    } else {
      const alt = this.plaetze[sitz].ws;
      if (alt && alt !== ws) {
        try {
          alt.close(1000, 'Neu verbunden');
        } catch {
          // schon zu
        }
      }
      this.plaetze[sitz].ws = ws;
      this.plaetze[sitz].name = name;
    }
    const andere = this.plaetze[1 - sitz];
    this.senden(ws, {
      t: 'platz',
      sitz,
      namen: this.plaetze.map((p) => p.name),
      gegnerOnline: !!andere?.ws,
      stand: this.stand,
      chat: this.chat,
    });
    this.an(1 - sitz, { t: 'gegner', name, online: true });
    return sitz;
  }

  private nachricht(sitz: number, msg: Record<string, unknown>) {
    const s = this.stand;
    switch (msg.t) {
      case 'start':
        // Nur der Gastgeber beginnt eine Partie, und nur wenn keine läuft.
        if (sitz !== 0 || !istStand(msg.stand) || this.plaetze.length < 2) return;
        if (s && s.sieger === null) return;
        this.stand = msg.stand;
        this.an(1, { t: 'start', stand: msg.stand });
        return;
      case 'ziel':
        if (!s || s.sieger !== null || s.amZug !== sitz) return;
        this.an(1 - sitz, { t: 'ziel', winkel: Number(msg.winkel) || 0, kraft: Number(msg.kraft) || 0, weisse: msg.weisse ?? null });
        return;
      case 'stoss':
        if (!s || s.sieger !== null || s.amZug !== sitz || !istStand(msg.stand)) return;
        this.stand = msg.stand;
        this.an(1 - sitz, { t: 'stoss', kugeln: msg.kugeln, stoss: msg.stoss, stand: msg.stand });
        return;
      case 'aufgeben': {
        if (!s || s.sieger !== null) return;
        const name = this.plaetze[sitz]?.name ?? 'Spieler';
        this.stand = { ...s, sieger: 1 - sitz, meldung: `${name} gibt auf.` };
        this.an(0, { t: 'stand', stand: this.stand });
        this.an(1, { t: 'stand', stand: this.stand });
        return;
      }
      case 'chat': {
        const text = text_(msg.text, CHAT_LAENGE);
        if (!text) return;
        const jetzt = Date.now();
        const zeiten = (this.chatZeiten[sitz] = this.chatZeiten[sitz].filter((t) => jetzt - t < 10_000));
        if (zeiten.length >= CHAT_PRO_10S) {
          this.an(sitz, { t: 'chatFehler', text: 'Nicht so schnell. Warte kurz.' });
          return;
        }
        zeiten.push(jetzt);
        const n: ChatNachricht = { id: `${jetzt.toString(36)}-${++this.chatZaehler}`, sitz, name: this.plaetze[sitz]?.name ?? 'Spieler', text, zeit: jetzt };
        this.chat = [...this.chat, n].slice(-CHAT_MERKEN);
        this.an(0, { t: 'chat', nachricht: n });
        this.an(1, { t: 'chat', nachricht: n });
        return;
      }
      case 'chatLoeschen': {
        const n = this.chat.find((x) => x.id === msg.id);
        // Nur eigene Nachrichten dürfen gelöscht werden.
        if (!n || n.sitz !== sitz) return;
        this.chat = this.chat.filter((x) => x !== n);
        this.an(0, { t: 'chatWeg', id: n.id });
        this.an(1, { t: 'chatWeg', id: n.id });
        return;
      }
      case 'revanche':
        if (s && s.sieger !== null) this.an(1 - sitz, { t: 'revanche' });
        return;
    }
  }

  private an(sitz: number, msg: unknown) {
    const ws = this.plaetze[sitz]?.ws;
    if (ws) this.senden(ws, msg);
  }

  private senden(ws: WebSocket, msg: unknown) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Verbindung schon zu
    }
  }
}
