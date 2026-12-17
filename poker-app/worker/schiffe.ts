// Online-Schiffe-versenken: ein Durable Object je Raum (Raumcode aus 4 Zeichen).
// Anders als beim Billard rechnet hier der Server: Er kennt beide Flotten, prüft jeden Schuss
// und schickt jedem Spieler nur, was er sehen darf. So kann niemand die gegnerische Flotte auslesen.
import { DurableObject } from 'cloudflare:workers';
import { raumLaden, raumSichern, leerHalten, wiederDa, leerenRaumLoeschen } from './raumspeicher';
import {
  FLOTTE,
  STANDARD_REGELN,
  flotteGueltig,
  neuesBrett,
  schiessen,
  naechsterAmZug,
  sicht,
  feldName,
} from '../../js/schiffe-regeln.js';
import type { Brett, Regeln } from '../../js/schiffe-regeln.js';

const MAX_MESSAGE = 8 * 1024;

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

type Phase = 'warten' | 'setzen' | 'spiel' | 'ende';

interface Letzter {
  von: number;
  x: number;
  y: number;
  ergebnis: string;
  schiff?: string;
  nr: number;
}

function text(v: unknown, max: number): string {
  // eslint-disable-next-line no-control-regex
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
}

function regelnAus(v: unknown): Regeln {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return {
    abstand: typeof r.abstand === 'boolean' ? r.abstand : STANDARD_REGELN.abstand,
    nochmal: typeof r.nochmal === 'boolean' ? r.nochmal : STANDARD_REGELN.nochmal,
  };
}

export class SchiffeRaum extends DurableObject {
  private plaetze: Platz[] = [];
  private regeln: Regeln = { ...STANDARD_REGELN };
  private phase: Phase = 'warten';
  private bretter: (Brett | null)[] = [null, null];
  private amZug = 0;
  private anfang = 0;
  private sieger: number | null = null;
  private meldung = '';
  private letzter: Letzter | null = null;
  private schussNr = 0;
  private revanche = [false, false];
  private chat: ChatNachricht[] = [];
  private chatZeiten: number[][] = [[], []];
  private chatZaehler = 0;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => raumLaden(ctx, this));
  }

  /** Raum speichern, damit er einen Neustart des Servers übersteht. */
  private sichern() {
    raumSichern(this.ctx, this, [
      'plaetze', 'regeln', 'phase', 'bretter', 'amZug', 'anfang', 'sieger', 'meldung', 'letzter', 'schussNr', 'revanche', 'chat', 'chatZaehler',
    ]);
  }

  /** Lange niemand verbunden: Raum löschen, damit der Code wieder frei wird. */
  async alarm() {
    if (await leerenRaumLoeschen(this.ctx, this)) this.zuruecksetzen();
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
      this.sichern();
    });
    const weg = () => {
      if (sitz < 0) return;
      const p = this.plaetze[sitz];
      if (p && p.ws === ws) {
        p.ws = null;
        this.allenZustand();
      }
      // Leerer Raum: erst nach einer Weile vergessen (Tablets trennen bei Bildschirm aus).
      if (this.plaetze.every((x) => !x.ws)) leerHalten(this.ctx);
    };
    ws.addEventListener('close', weg);
    ws.addEventListener('error', weg);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Leerer Raum: alles vergessen, damit der Code wieder frei wird. */
  private zuruecksetzen() {
    this.plaetze = [];
    this.regeln = { ...STANDARD_REGELN };
    this.phase = 'warten';
    this.bretter = [null, null];
    this.amZug = 0;
    this.anfang = 0;
    this.sieger = null;
    this.meldung = '';
    this.letzter = null;
    this.revanche = [false, false];
    this.chat = [];
    this.chatZeiten = [[], []];
  }

  private hallo(ws: WebSocket, msg: Record<string, unknown>): number {
    const id = text(msg.id, 64);
    const name = text(msg.name, 20) || 'Gast';
    if (!id) return -1;
    wiederDa(this.ctx);
    let sitz = this.plaetze.findIndex((p) => p.id === id);
    if (sitz < 0) {
      const fehler = (code: string, t: string) => {
        this.senden(ws, { t: 'fehler', code, text: t });
        ws.close(1000, code);
        return -1;
      };
      if (msg.neu === true && this.plaetze.length > 0) return fehler('besetzt', 'Dieser Raum ist schon vergeben.');
      if (msg.neu !== true && this.plaetze.length === 0) return fehler('unbekannt', 'Diesen Raum gibt es nicht (mehr). Prüf den Code.');
      if (this.plaetze.length >= 2) return fehler('voll', 'Der Raum ist schon voll.');
      if (msg.neu === true) this.regeln = regelnAus(msg.regeln);
      this.plaetze.push({ id, name, ws });
      sitz = this.plaetze.length - 1;
      if (this.plaetze.length === 2) {
        this.phase = 'setzen';
        this.meldung = 'Stellt eure Flotten auf.';
      }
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
    this.senden(ws, { t: 'chatAlle', chat: this.chat });
    this.allenZustand();
    return sitz;
  }

  private name(sitz: number) {
    return this.plaetze[sitz]?.name ?? 'Spieler';
  }

  private nachricht(sitz: number, msg: Record<string, unknown>) {
    switch (msg.t) {
      case 'flotte': {
        if (this.phase !== 'setzen' || this.bretter[sitz]) return;
        if (!flotteGueltig(msg.schiffe, this.regeln.abstand)) {
          this.an(sitz, { t: 'hinweis', text: 'Diese Aufstellung ist nicht erlaubt.' });
          return;
        }
        this.bretter[sitz] = neuesBrett(msg.schiffe);
        if (this.bretter[0] && this.bretter[1]) {
          this.phase = 'spiel';
          this.amZug = this.anfang;
          this.letzter = null;
          this.meldung = `Die Schlacht beginnt. ${this.name(this.amZug)} schießt zuerst.`;
        }
        this.allenZustand();
        return;
      }
      case 'flotteAendern':
        if (this.phase !== 'setzen' || !this.bretter[sitz]) return;
        this.bretter[sitz] = null;
        this.allenZustand();
        return;
      case 'schuss': {
        if (this.phase !== 'spiel' || this.amZug !== sitz || !this.plaetze[1 - sitz]?.ws) return;
        const ziel = this.bretter[1 - sitz];
        const x = Number(msg.x);
        const y = Number(msg.y);
        if (!ziel) return;
        const r = schiessen(ziel, x, y);
        if (r.ergebnis === 'ungueltig') return;
        const schiffName = r.schiff !== undefined ? FLOTTE[r.schiff].name : undefined;
        this.letzter = { von: sitz, x, y, ergebnis: r.ergebnis, schiff: schiffName, nr: ++this.schussNr };
        const wer = this.name(sitz);
        if (r.ende) {
          this.phase = 'ende';
          this.sieger = sitz;
          this.meldung = `${wer} hat die ganze Flotte versenkt!`;
        } else {
          this.amZug = naechsterAmZug(sitz, r.ergebnis, this.regeln);
          const feld = feldName(x, y);
          this.meldung =
            r.ergebnis === 'wasser'
              ? `${wer}: ${feld} Wasser.`
              : r.ergebnis === 'treffer'
                ? `${wer}: ${feld} Treffer!`
                : `${wer}: ${feld} ${schiffName} versenkt!`;
        }
        this.allenZustand();
        return;
      }
      case 'aufgeben':
        if (this.phase !== 'spiel' && this.phase !== 'setzen') return;
        this.phase = 'ende';
        this.sieger = 1 - sitz;
        this.meldung = `${this.name(sitz)} gibt auf.`;
        this.allenZustand();
        return;
      case 'revanche':
        if (this.phase !== 'ende') return;
        this.revanche[sitz] = true;
        if (this.revanche[0] && this.revanche[1]) {
          this.phase = 'setzen';
          this.bretter = [null, null];
          this.sieger = null;
          this.letzter = null;
          this.revanche = [false, false];
          this.anfang = 1 - this.anfang;
          this.meldung = 'Neue Partie: Stellt eure Flotten auf.';
        }
        this.allenZustand();
        return;
      case 'chat': {
        const t = text(msg.text, CHAT_LAENGE);
        if (!t) return;
        const jetzt = Date.now();
        const zeiten = (this.chatZeiten[sitz] = this.chatZeiten[sitz].filter((z) => jetzt - z < 10_000));
        if (zeiten.length >= CHAT_PRO_10S) {
          this.an(sitz, { t: 'chatFehler', text: 'Nicht so schnell. Warte kurz.' });
          return;
        }
        zeiten.push(jetzt);
        const n: ChatNachricht = { id: `${jetzt.toString(36)}-${++this.chatZaehler}`, sitz, name: this.name(sitz), text: t, zeit: jetzt };
        this.chat = [...this.chat, n].slice(-CHAT_MERKEN);
        this.an(0, { t: 'chat', nachricht: n });
        this.an(1, { t: 'chat', nachricht: n });
        return;
      }
      case 'chatLoeschen': {
        const n = this.chat.find((x) => x.id === msg.id);
        if (!n || n.sitz !== sitz) return;
        this.chat = this.chat.filter((x) => x !== n);
        this.an(0, { t: 'chatWeg', id: n.id });
        this.an(1, { t: 'chatWeg', id: n.id });
        return;
      }
    }
  }

  /** Jeder Spieler bekommt seine eigene Sicht: die eigene Flotte ganz, die gegnerische nur, soweit aufgedeckt. */
  private allenZustand() {
    for (let sitz = 0; sitz < this.plaetze.length; sitz++) {
      const gegner = this.bretter[1 - sitz];
      this.an(sitz, {
        t: 'zustand',
        sitz,
        phase: this.phase,
        regeln: this.regeln,
        namen: [this.name(0), this.plaetze[1] ? this.name(1) : ''],
        online: [!!this.plaetze[0]?.ws, !!this.plaetze[1]?.ws],
        bereit: [!!this.bretter[0], !!this.bretter[1]],
        amZug: this.amZug,
        sieger: this.sieger,
        meldung: this.meldung,
        letzter: this.letzter,
        revanche: this.revanche,
        eigen: this.bretter[sitz],
        gegner: gegner && this.phase !== 'setzen' ? sicht(gegner, this.phase === 'ende') : null,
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
