// Online-Billard: ein Durable Object je Raum (Raumcode aus 4 Zeichen).
// Der Raum hat zwei Plätze. Er reicht die Nachrichten der Spieler weiter und merkt sich den
// letzten Spielstand, damit man nach einem Verbindungsabbruch weiterspielen kann.
// Die Physik und die Regeln rechnet der Browser des Spielers, der gerade stößt.
import { DurableObject } from 'cloudflare:workers';

/** Größte angenommene Nachricht in Zeichen (ein Spielstand hat etwa 2 KB). */
const MAX_MESSAGE = 32 * 1024;

export const RAUMCODE = /^[A-HJ-NP-Z2-9]{4}$/;

interface Platz {
  id: string;
  name: string;
  ws: WebSocket | null;
}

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

function istStand(v: unknown): v is Stand {
  if (!v || typeof v !== 'object') return false;
  const s = v as Stand;
  return (s.amZug === 0 || s.amZug === 1) && (s.sieger === null || s.sieger === 0 || s.sieger === 1) && Array.isArray(s.kugeln);
}

export class BillardRaum extends DurableObject {
  private plaetze: Platz[] = [];
  private stand: Stand | null = null;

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
    });
    const weg = () => {
      if (sitz < 0) return;
      const p = this.plaetze[sitz];
      if (p && p.ws === ws) {
        p.ws = null;
        this.an(1 - sitz, { t: 'gegner', name: p.name, online: false });
      }
      // Leerer Raum: alles vergessen, damit der Code wieder frei wird.
      if (this.plaetze.every((x) => !x.ws)) {
        this.plaetze = [];
        this.stand = null;
      }
    };
    ws.addEventListener('close', weg);
    ws.addEventListener('error', weg);
    return new Response(null, { status: 101, webSocket: client });
  }

  private hallo(ws: WebSocket, msg: Record<string, unknown>): number {
    const id = text(msg.id, 64);
    const name = text(msg.name, 16) || 'Gast';
    if (!id) return -1;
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
