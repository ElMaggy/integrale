// Online-Wortschatz: ein Durable Object je Raum (Raumcode aus 4 Zeichen), 2 bis 4 Spieler.
// Der Server führt das Spiel: Er hält Beutel und alle Bänke, prüft jeden Zug mit demselben
// Regelwerk und Wörterbuch wie der Browser und schickt jedem nur seine eigene Sicht.
import { DurableObject } from 'cloudflare:workers';
import { raumLaden, raumSichern, leerHalten, wiederDa, leerenRaumLoeschen } from './raumspeicher';
import { neuesSpiel, legen, tauschen, passen, aufgeben, sicht } from '../../js/wortschatz-regeln.js';
import type { Spiel, Lege, Letzter } from '../../js/wortschatz-regeln.js';
import { ausBytes } from '../../js/wortschatz-woerter.js';
import type { Woerterbuch } from '../../js/wortschatz-woerter.js';

const MAX_MESSAGE = 8 * 1024;
const MAX_SPIELER = 4;

interface Platz {
  id: string;
  name: string;
  ws: WebSocket | null;
}

interface ChatNachricht {
  id: string;
  sitz: number;
  name: string;
  text: string;
  zeit: number;
}

const CHAT_MERKEN = 60;
const CHAT_LAENGE = 200;
const CHAT_PRO_10S = 6;

type Phase = 'warten' | 'spiel' | 'ende';

interface WortEnv {
  ASSETS?: Fetcher;
}

function text(v: unknown, max: number): string {
  // eslint-disable-next-line no-control-regex
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
}

/** Wörterbuch einmal je Server-Instanz laden (aus den eigenen Seitendateien). */
let wbLaden: Promise<Woerterbuch | null> | null = null;
function woerterbuch(env: WortEnv): Promise<Woerterbuch | null> {
  if (!wbLaden) {
    wbLaden = (async () => {
      try {
        if (!env.ASSETS) return null;
        const r = await env.ASSETS.fetch(new Request('https://assets.local/daten/wortschatz.bin'));
        if (!r.ok) throw new Error(`Status ${r.status}`);
        return ausBytes(await r.arrayBuffer());
      } catch (e) {
        console.error('Wörterbuch nicht geladen', e);
        wbLaden = null;
        return null;
      }
    })();
  }
  return wbLaden;
}

function legungAus(v: unknown): Lege[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > 7) return null;
  const out: Lege[] = [];
  for (const s of v) {
    if (!s || typeof s !== 'object') return null;
    const r = s as Record<string, unknown>;
    if (!Number.isInteger(r.i) || typeof r.b !== 'string' || r.b.length !== 1) return null;
    out.push({ i: r.i as number, b: r.b, j: r.j === true });
  }
  return out;
}

function zugText(l: Letzter | null, namen: string[]): string {
  if (!l) return '';
  const wer = namen[l.sitz] ?? 'Jemand';
  if (l.art === 'legen') return `${wer} legt ${(l.woerter ?? []).map((w) => w.wort).join(', ')} (+${l.punkte}${l.jackpot ? ', Jackpot!' : ''})`;
  if (l.art === 'tauschen') return `${wer} tauscht ${l.anzahl} ${l.anzahl === 1 ? 'Stein' : 'Steine'}.`;
  if (l.art === 'passen') return `${wer} passt.`;
  return `${wer} steigt aus.`;
}

export class WortschatzRaum extends DurableObject<WortEnv> {
  private plaetze: Platz[] = [];
  private phase: Phase = 'warten';
  private spiel: Spiel | null = null;
  private anfang = 0;
  private verlauf: string[] = [];
  private chat: ChatNachricht[] = [];
  private chatZeiten = new Map<string, number[]>();
  private chatZaehler = 0;

  constructor(ctx: DurableObjectState, env: WortEnv) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => raumLaden(ctx, this));
  }

  /** Raum speichern, damit er einen Neustart des Servers übersteht. */
  private sichern() {
    raumSichern(this.ctx, this, ['plaetze', 'phase', 'spiel', 'anfang', 'verlauf', 'chat', 'chatZaehler']);
  }

  /** Lange niemand verbunden: Raum löschen, damit der Code wieder frei wird. */
  async alarm() {
    if (await leerenRaumLoeschen(this.ctx, this)) this.zuruecksetzen();
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Hier wird eine WebSocket-Verbindung erwartet.', { status: 426 });
    }
    void woerterbuch(this.env);
    const pair = new WebSocketPair();
    const client = pair[0];
    const ws = pair[1];
    ws.accept();

    let id = '';
    ws.addEventListener('message', (event) => {
      if (typeof event.data !== 'string' || event.data.length > MAX_MESSAGE) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hallo') {
        id = this.hallo(ws, msg);
        this.sichern();
      } else {
        const sitz = this.plaetze.findIndex((p) => p.id === id && p.ws === ws);
        if (sitz >= 0) void this.nachricht(sitz, msg).finally(() => this.sichern());
      }
    });
    const weg = () => {
      const sitz = this.plaetze.findIndex((p) => p.id === id);
      if (sitz < 0) return;
      const p = this.plaetze[sitz];
      if (p.ws !== ws) return;
      p.ws = null;
      // Vor dem Start wird der Platz frei, damit jemand anderes nachrücken kann.
      if (this.phase === 'warten') this.plaetze.splice(sitz, 1);
      // Leerer Raum: erst nach einer Weile vergessen (Tablets trennen bei Bildschirm aus).
      if (this.plaetze.every((x) => !x.ws)) leerHalten(this.ctx);
      else this.allenZustand();
      this.sichern();
    };
    ws.addEventListener('close', weg);
    ws.addEventListener('error', weg);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Leerer Raum: alles vergessen, damit der Code wieder frei wird. */
  private zuruecksetzen() {
    this.plaetze = [];
    this.phase = 'warten';
    this.spiel = null;
    this.verlauf = [];
    this.chat = [];
    this.chatZeiten.clear();
  }

  private hallo(ws: WebSocket, msg: Record<string, unknown>): string {
    const id = text(msg.id, 64);
    const name = text(msg.name, 20) || 'Gast';
    if (!id) return '';
    wiederDa(this.ctx);
    let sitz = this.plaetze.findIndex((p) => p.id === id);
    if (sitz < 0) {
      const fehler = (code: string, t: string) => {
        this.senden(ws, { t: 'fehler', code, text: t });
        ws.close(1000, code);
        return '';
      };
      if (msg.neu === true && this.plaetze.length > 0) return fehler('besetzt', 'Dieser Raum ist schon vergeben.');
      if (msg.neu !== true && this.plaetze.length === 0) return fehler('unbekannt', 'Diesen Raum gibt es nicht (mehr). Prüf den Code.');
      if (this.phase !== 'warten') return fehler('laeuft', 'In diesem Raum läuft schon ein Spiel.');
      if (this.plaetze.length >= MAX_SPIELER) return fehler('voll', 'Der Raum ist schon voll (4 Spieler).');
      this.plaetze.push({ id, name, ws });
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
      if (this.phase === 'warten') this.plaetze[sitz].name = name;
    }
    this.senden(ws, { t: 'chatAlle', chat: this.chat });
    this.allenZustand();
    return id;
  }

  private namen() {
    return this.spiel ? this.spiel.spieler.map((s) => s.name) : this.plaetze.map((p) => p.name);
  }

  private starten() {
    const namen = this.plaetze.map((p) => p.name);
    this.spiel = neuesSpiel(namen, this.anfang % namen.length);
    this.anfang++;
    this.phase = 'spiel';
    this.verlauf = [];
  }

  private nachZug() {
    if (!this.spiel) return;
    const t = zugText(this.spiel.letzter, this.namen());
    if (t) this.verlauf = [...this.verlauf, t].slice(-40);
    if (this.spiel.ende) this.phase = 'ende';
    this.allenZustand();
  }

  private async nachricht(sitz: number, msg: Record<string, unknown>) {
    const s = this.spiel;
    switch (msg.t) {
      case 'start':
        if (this.phase !== 'warten' || sitz !== 0 || this.plaetze.length < 2) return;
        this.starten();
        this.allenZustand();
        return;
      case 'nochmal':
        if (this.phase !== 'ende') return;
        // Wer nicht mehr verbunden ist, fällt für die neue Runde heraus.
        this.plaetze = this.plaetze.filter((p) => p.ws);
        if (this.plaetze.length < 2) {
          this.phase = 'warten';
          this.spiel = null;
        } else this.starten();
        this.allenZustand();
        return;
      case 'legen': {
        if (this.phase !== 'spiel' || !s || s.amZug !== sitz) return;
        const legung = legungAus(msg.legung);
        if (!legung) return;
        const wb = await woerterbuch(this.env);
        if (this.spiel !== s || s.amZug !== sitz) return;
        const r = legen(s, sitz, legung, wb);
        if (!r.ok) {
          this.an(sitz, { t: 'hinweis', text: r.fehler ?? 'Dieser Zug geht nicht.' });
          return;
        }
        this.nachZug();
        return;
      }
      case 'tauschen': {
        if (this.phase !== 'spiel' || !s || s.amZug !== sitz) return;
        const steine = Array.isArray(msg.steine) ? msg.steine.filter((x): x is string => typeof x === 'string').slice(0, 7) : [];
        const r = tauschen(s, sitz, steine);
        if (!r.ok) {
          this.an(sitz, { t: 'hinweis', text: r.fehler ?? 'Tauschen geht gerade nicht.' });
          return;
        }
        this.nachZug();
        return;
      }
      case 'passen':
        if (this.phase !== 'spiel' || !s || s.amZug !== sitz) return;
        passen(s, sitz);
        this.nachZug();
        return;
      case 'aufgeben':
        if (this.phase !== 'spiel' || !s) return;
        if (aufgeben(s, sitz).ok) this.nachZug();
        return;
      case 'rauswerfen': {
        // Wer am Zug ist, aber nicht mehr verbunden, darf von den anderen aus dem Spiel genommen werden.
        if (this.phase !== 'spiel' || !s || s.amZug === sitz || this.plaetze[s.amZug]?.ws) return;
        if (aufgeben(s, s.amZug).ok) this.nachZug();
        return;
      }
      case 'chat': {
        const t = text(msg.text, CHAT_LAENGE);
        if (!t) return;
        const jetzt = Date.now();
        const id = this.plaetze[sitz].id;
        const zeiten = (this.chatZeiten.get(id) ?? []).filter((z) => jetzt - z < 10_000);
        if (zeiten.length >= CHAT_PRO_10S) {
          this.an(sitz, { t: 'chatFehler', text: 'Nicht so schnell. Warte kurz.' });
          return;
        }
        zeiten.push(jetzt);
        this.chatZeiten.set(id, zeiten);
        const n: ChatNachricht = { id: `${jetzt.toString(36)}-${++this.chatZaehler}`, sitz, name: this.plaetze[sitz].name, text: t, zeit: jetzt };
        this.chat = [...this.chat, n].slice(-CHAT_MERKEN);
        for (let k = 0; k < this.plaetze.length; k++) this.an(k, { t: 'chat', nachricht: n });
        return;
      }
      case 'chatLoeschen': {
        const n = this.chat.find((x) => x.id === msg.id);
        if (!n || n.sitz !== sitz) return;
        this.chat = this.chat.filter((x) => x !== n);
        for (let k = 0; k < this.plaetze.length; k++) this.an(k, { t: 'chatWeg', id: n.id });
        return;
      }
    }
  }

  /** Jeder Spieler bekommt seine eigene Sicht: die eigenen Steine ganz, von den anderen nur die Anzahl. */
  private allenZustand() {
    for (let sitz = 0; sitz < this.plaetze.length; sitz++) {
      this.an(sitz, {
        t: 'zustand',
        sitz,
        phase: this.phase,
        namen: this.namen(),
        online: this.plaetze.map((p) => !!p.ws),
        spiel: this.spiel ? sicht(this.spiel, sitz) : null,
        verlauf: this.verlauf,
      });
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
