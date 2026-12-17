// Verbindung zu einem Online-Raum für Sudoku auf dem Cloudflare-Worker.
// Der Server behält die Lösung, prüft Eingaben und entscheidet, wer gewonnen hat.

const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function neuerCode() {
  const buf = new Uint32Array(4);
  crypto.getRandomValues(buf);
  return [...buf].map((x) => ZEICHEN[x % ZEICHEN.length]).join('');
}

export function codeGueltig(code) {
  return /^[A-HJ-NP-Z2-9]{4}$/.test(code);
}

/** Läuft hier der Online-Server? (Auf GitHub Pages nicht.) */
export async function onlineVerfuegbar() {
  if (location.protocol === 'file:') return false;
  try {
    const r = await fetch(new URL('api/sudoku', location.href), { cache: 'no-store' });
    if (!r.ok) return false;
    const j = await r.json();
    return j?.online === true;
  } catch {
    return false;
  }
}

/** Eigene Kennung in diesem Tab, damit man nach einem Verbindungsabbruch denselben Platz bekommt. */
function meineId() {
  let id = sessionStorage.getItem('integrale.sudoku.id');
  if (!id) {
    const b = new Uint8Array(12);
    crypto.getRandomValues(b);
    id = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('integrale.sudoku.id', id);
  }
  return id;
}

export class OnlineRaum {
  /**
   * code: Raumcode, name: eigener Name, start: beim Erstellen { p, modus } (sonst null).
   * an: { nachricht(msg), status(text, verbunden) }
   */
  constructor(code, name, start, an) {
    this.code = code;
    this.name = name;
    this.start = start;
    this.an = an;
    this.ws = null;
    this.zu = false;
    this.versuche = 0;
    this.verbinden();
  }

  verbinden() {
    const url = new URL(`sudoku-ws?raum=${this.code}`, location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.addEventListener('open', () => {
      this.versuche = 0;
      const hallo = { t: 'hallo', id: meineId(), name: this.name, neu: !!this.start };
      if (this.start) Object.assign(hallo, this.start);
      ws.send(JSON.stringify(hallo));
      this.an.status('', true);
    });
    ws.addEventListener('message', (e) => {
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      // Sobald der Raum steht, beim Neuverbinden nicht noch einmal anlegen
      if (msg.t === 'zustand') this.start = null;
      if (msg.t === 'fehler') this.zu = true;
      this.an.nachricht(msg);
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws || this.zu) return;
      this.an.status('Verbindung unterbrochen, verbinde neu …', false);
      const warten = Math.min(8000, 600 * 2 ** this.versuche++);
      setTimeout(() => !this.zu && this.verbinden(), warten);
    });
  }

  senden(msg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  schliessen() {
    this.zu = true;
    try {
      this.ws?.close();
    } catch {
      // egal
    }
  }
}
