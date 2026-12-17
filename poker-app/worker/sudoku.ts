// Online-Sudoku: ein Durable Object je Raum (Raumcode aus 4 Zeichen).
// Wer das Rätsel startet, erzeugt es im Browser und schickt es samt Lösung hierher. Der Server prüft,
// ob es in sich stimmt, behält die Lösung für sich und schickt den Spielern nur Vorgaben und Eingaben.
// Modi: "rennen" (jeder löst für sich, wer zuerst fertig ist, gewinnt) und "zusammen" (ein gemeinsames Feld).
import { DurableObject } from 'cloudflare:workers';
import { raetselPruefen, modell, hinweisFinden, variante } from '../../js/sudoku-logic.js';
import type { Raetsel, Modell } from '../../js/sudoku-logic.js';

/** Rätsel mit allen Zusatzangaben passen nicht immer in 8 KB. */
const MAX_MESSAGE = 48 * 1024;

type Modus = 'rennen' | 'zusammen';
type Phase = 'warten' | 'spiel' | 'ende';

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

function text(v: unknown, max: number): string {
  // eslint-disable-next-line no-control-regex
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
}

const modusAus = (v: unknown): Modus => (v === 'zusammen' ? 'zusammen' : 'rennen');

/** So lange bleibt ein leerer Raum erhalten (z. B. wenn beide Tablets kurz schlafen). */
const LEER_HALTEN = 30 * 60 * 1000;

/** Was im Speicher des Durable Objects liegt, damit ein Neustart (z. B. beim Veröffentlichen) den Raum nicht löscht. */
interface Gespeichert {
  plaetze: { id: string; name: string }[];
  modus: Modus;
  phase: Phase;
  p: Raetsel | null;
  werte: number[][];
  wer: number[];
  start: number;
  dauer: number;
  sieger: number | null;
  meldung: string;
  hinweise: number[];
  runde: number;
  chat: ChatNachricht[];
  chatZaehler: number;
}

export class SudokuRaum extends DurableObject {
  private plaetze: Platz[] = [];
  private modus: Modus = 'rennen';
  private phase: Phase = 'warten';
  private p: Raetsel | null = null;
  private m: Modell | null = null;
  /** rennen: je Spieler eigene Werte; zusammen: nur werte[0] wird benutzt. */
  private werte: number[][] = [[], []];
  /** zusammen: wer hat welches Feld zuletzt gesetzt (-1 = Vorgabe/leer). */
  private wer: number[] = [];
  private start = 0;
  private dauer = 0;
  private sieger: number | null = null;
  private meldung = '';
  private hinweise = [0, 0];
  private runde = 0;
  private chat: ChatNachricht[] = [];
  private chatZeiten: number[][] = [[], []];
  private chatZaehler = 0;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const g = await ctx.storage.get<Gespeichert>('raum');
      if (!g) return;
      this.plaetze = g.plaetze.map((x) => ({ ...x, ws: null }));
      this.modus = g.modus;
      this.phase = g.phase;
      this.p = g.p;
      this.m = g.p ? modell(g.p) : null;
      this.werte = g.werte;
      this.wer = g.wer;
      this.start = g.start;
      this.dauer = g.dauer;
      this.sieger = g.sieger;
      this.meldung = g.meldung;
      this.hinweise = g.hinweise;
      this.runde = g.runde;
      this.chat = g.chat;
      this.chatZaehler = g.chatZaehler;
    });
  }

  /** Raum dauerhaft speichern (nach jeder Änderung). */
  private sichern() {
    if (!this.plaetze.length) return;
    const g: Gespeichert = {
      plaetze: this.plaetze.map(({ id, name }) => ({ id, name })),
      modus: this.modus,
      phase: this.phase,
      p: this.p,
      werte: this.werte,
      wer: this.wer,
      start: this.start,
      dauer: this.dauer,
      sieger: this.sieger,
      meldung: this.meldung,
      hinweise: this.hinweise,
      runde: this.runde,
      chat: this.chat,
      chatZaehler: this.chatZaehler,
    };
    this.ctx.storage.put('raum', g).catch(() => {});
  }

  /** Nach längerer Zeit ohne Verbindung wird der Raum gelöscht und der Code wieder frei. */
  async alarm() {
    if (this.plaetze.some((x) => x.ws)) return;
    this.zuruecksetzen();
    await this.ctx.storage.deleteAll();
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
    });
    const weg = () => {
      if (sitz < 0) return;
      const p = this.plaetze[sitz];
      if (p && p.ws === ws) {
        p.ws = null;
        this.allenZustand();
      }
      // Leeren Raum nicht sofort löschen: Tablets trennen die Verbindung, sobald der Bildschirm ausgeht.
      if (this.plaetze.every((x) => !x.ws)) this.ctx.storage.setAlarm(Date.now() + LEER_HALTEN).catch(() => {});
    };
    ws.addEventListener('close', weg);
    ws.addEventListener('error', weg);
    return new Response(null, { status: 101, webSocket: client });
  }

  private zuruecksetzen() {
    this.plaetze = [];
    this.modus = 'rennen';
    this.phase = 'warten';
    this.p = null;
    this.m = null;
    this.werte = [[], []];
    this.wer = [];
    this.sieger = null;
    this.meldung = '';
    this.hinweise = [0, 0];
    this.chat = [];
    this.chatZeiten = [[], []];
  }

  /** Übernimmt ein neues Rätsel; false, wenn es nicht stimmt. */
  private raetselSetzen(p: unknown, modus: unknown): boolean {
    if (!raetselPruefen(p)) return false;
    this.p = p as Raetsel;
    this.m = modell(this.p);
    this.modus = modusAus(modus);
    this.werte = [this.p.vorgaben.slice(), this.p.vorgaben.slice()];
    this.wer = this.p.vorgaben.map(() => -1);
    this.sieger = null;
    this.hinweise = [0, 0];
    this.dauer = 0;
    this.runde++;
    return true;
  }

  private spielStarten() {
    if (!this.p || this.plaetze.length < 2) return;
    this.phase = 'spiel';
    this.start = Date.now();
    const v = variante(this.p.v);
    this.meldung = this.modus === 'rennen' ? `Wettrennen: ${v.name}. Los geht's!` : `Gemeinsam: ${v.name}. Viel Erfolg!`;
  }

  private hallo(ws: WebSocket, msg: Record<string, unknown>): number {
    const id = text(msg.id, 64);
    const name = text(msg.name, 20) || 'Gast';
    if (!id) return -1;
    this.ctx.storage.deleteAlarm().catch(() => {});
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
      if (msg.neu === true && !this.raetselSetzen(msg.p, msg.modus)) return fehler('raetsel', 'Das Rätsel ließ sich nicht übertragen.');
      this.plaetze.push({ id, name, ws });
      sitz = this.plaetze.length - 1;
      if (this.plaetze.length === 2 && this.phase === 'warten') this.spielStarten();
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

  private brett(sitz: number): number[] {
    return this.modus === 'zusammen' ? this.werte[0] : this.werte[sitz];
  }

  private geloest(werte: number[]): boolean {
    return !!this.m && !!this.p && this.m.aktiv.every((i) => werte[i] === this.p!.loesung[i]);
  }

  private beenden(sieger: number | null, meldung: string) {
    this.phase = 'ende';
    this.sieger = sieger;
    this.dauer = Date.now() - this.start;
    this.meldung = meldung;
  }

  private nachricht(sitz: number, msg: Record<string, unknown>) {
    switch (msg.t) {
      case 'setzen': {
        if (this.phase !== 'spiel' || !this.p || !this.m) return;
        const i = Number(msg.i);
        const w = Number(msg.w);
        if (!Number.isInteger(i) || !Number.isInteger(w) || i < 0 || i >= this.p.vorgaben.length) return;
        if (this.p.regionen[i] < 0 || this.p.vorgaben[i] || w < 0 || w > this.m.n) return;
        const b = this.brett(sitz);
        if (b[i] === w) return;
        b[i] = w;
        if (this.modus === 'zusammen') this.wer[i] = w ? sitz : -1;
        if (this.geloest(b)) {
          if (this.modus === 'rennen') this.beenden(sitz, `${this.name(sitz)} hat das Rätsel zuerst gelöst!`);
          else this.beenden(null, 'Geschafft! Ihr habt das Rätsel gemeinsam gelöst.');
        } else if (this.m.aktiv.every((k) => b[k])) {
          this.an(sitz, { t: 'hinweis', text: 'Alles ausgefüllt, aber noch nicht ganz richtig. Prüf deine Eingaben.' });
        }
        this.allenZustand();
        return;
      }
      case 'pruefen': {
        if (this.phase !== 'spiel' || !this.p || !this.m) return;
        const b = this.brett(sitz);
        const falsch = this.m.aktiv.filter((i) => b[i] && b[i] !== this.p!.loesung[i]);
        const leer = this.m.aktiv.filter((i) => !b[i]).length;
        this.an(sitz, { t: 'pruefung', falsch, leer, runde: this.runde });
        return;
      }
      case 'hinweis': {
        if (this.phase !== 'spiel' || !this.p || !this.m) return;
        if (this.modus !== 'zusammen') {
          this.an(sitz, { t: 'hinweis', text: 'Im Wettrennen gibt es keine Hinweise.' });
          return;
        }
        const b = this.brett(sitz);
        const h = hinweisFinden(this.p, this.m, b, Number(msg.auswahl));
        if (!h) return;
        b[h.i] = h.w;
        this.wer[h.i] = sitz;
        this.hinweise[sitz]++;
        this.an(sitz, { t: 'tipp', i: h.i, text: h.text, runde: this.runde });
        this.an(1 - sitz, { t: 'tipp', i: h.i, text: `${this.name(sitz)} hat einen Hinweis genommen.`, runde: this.runde });
        if (this.geloest(b)) this.beenden(null, 'Geschafft! Ihr habt das Rätsel gemeinsam gelöst.');
        this.allenZustand();
        return;
      }
      case 'aufgeben':
        if (this.phase !== 'spiel') return;
        if (this.modus === 'rennen') this.beenden(1 - sitz, `${this.name(sitz)} gibt auf.`);
        else this.beenden(null, `${this.name(sitz)} hat das Rätsel aufgegeben.`);
        this.allenZustand();
        return;
      case 'neu': {
        // Neues Rätsel im selben Raum (nach dem Ende einer Partie)
        if (this.phase === 'spiel') return;
        if (!this.raetselSetzen(msg.p, msg.modus)) {
          this.an(sitz, { t: 'hinweis', text: 'Das Rätsel ließ sich nicht übertragen.' });
          return;
        }
        if (this.plaetze.length === 2) this.spielStarten();
        else this.phase = 'warten';
        this.meldung = `${this.name(sitz)} hat ein neues Rätsel gestartet. ` + this.meldung;
        this.allenZustand();
        return;
      }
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
        this.sichern();
        this.an(0, { t: 'chat', nachricht: n });
        this.an(1, { t: 'chat', nachricht: n });
        return;
      }
      case 'chatLoeschen': {
        const n = this.chat.find((x) => x.id === msg.id);
        if (!n || n.sitz !== sitz) return;
        this.chat = this.chat.filter((x) => x !== n);
        this.sichern();
        this.an(0, { t: 'chatWeg', id: n.id });
        this.an(1, { t: 'chatWeg', id: n.id });
        return;
      }
    }
  }

  /** Jeder bekommt das Rätsel ohne Lösung, die eigenen (bzw. gemeinsamen) Eingaben und vom Gegner nur die Anzahl. */
  private allenZustand() {
    this.sichern();
    const p = this.p;
    const ohneLoesung = p ? { ...p, loesung: undefined } : null;
    const gefuellt = [0, 1].map((s) => (this.m ? this.m.aktiv.filter((i) => this.brett(s)[i]).length : 0));
    for (let sitz = 0; sitz < this.plaetze.length; sitz++) {
      this.an(sitz, {
        t: 'zustand',
        sitz,
        runde: this.runde,
        phase: this.phase,
        modus: this.modus,
        namen: [this.name(0), this.plaetze[1] ? this.name(1) : ''],
        online: [!!this.plaetze[0]?.ws, !!this.plaetze[1]?.ws],
        p: ohneLoesung,
        werte: this.p ? this.brett(sitz) : null,
        wer: this.modus === 'zusammen' ? this.wer : null,
        gefuellt,
        gesamt: this.m ? this.m.aktiv.length : 0,
        vorgaben: this.m && p ? this.m.aktiv.filter((i) => p.vorgaben[i]).length : 0,
        seit: this.phase === 'spiel' ? Date.now() - this.start : this.dauer,
        sieger: this.sieger,
        hinweise: this.hinweise,
        meldung: this.meldung,
        // Am Ende darf jeder die Lösung sehen
        loesung: this.phase === 'ende' && p ? p.loesung : null,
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
