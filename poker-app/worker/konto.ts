// Konten für integrale: Nutzername + Passwort, Spielstände in der Cloudflare-D1-Datenbank.
// Der Browser schickt den ganzen Spielstand (alle gespeicherten Werte der Seite) als JSON;
// der Server prüft nur Größe und Form, gerechnet wird weiter im Browser.

export interface KontoEnv {
  /** D1-Datenbank. Fehlt sie (z. B. lokal ohne Konfiguration), ist das Login einfach ausgeschaltet. */
  DB?: D1Database;
  /** PBKDF2-Runden für neue Passwörter (höchstens 100000, das Limit von Cloudflare). */
  PASSWORT_RUNDEN?: string;
}

const COOKIE = 'integrale_sitzung';
const SITZUNG_TAGE = 180;
const MAX_STAND = 512 * 1024;
const MAX_BODY = MAX_STAND + 4096;
const NAME = /^[A-Za-z0-9ÄÖÜäöüß_.-]{3,20}$/;
const MIN_PASSWORT = 6;
const MAX_PASSWORT = 200;
/** Fehlversuche: so viele pro Fenster, dann Sperre bis zum Fensterende. */
const LOGIN_MAX = 10;
const LOGIN_FENSTER = 15 * 60 * 1000;
const REG_MAX = 8;
const REG_FENSTER = 60 * 60 * 1000;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS nutzer (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_klein TEXT NOT NULL UNIQUE,
    pw_hash TEXT NOT NULL,
    pw_salz TEXT NOT NULL,
    pw_runden INTEGER NOT NULL,
    erstellt INTEGER NOT NULL,
    stand TEXT NOT NULL DEFAULT '{}',
    version INTEGER NOT NULL DEFAULT 0,
    geaendert INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS sitzungen (
    token_hash TEXT PRIMARY KEY,
    nutzer_id INTEGER NOT NULL,
    ablauf INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sitzungen_nutzer ON sitzungen (nutzer_id)`,
  `CREATE TABLE IF NOT EXISTS versuche (
    schluessel TEXT PRIMARY KEY,
    anzahl INTEGER NOT NULL,
    seit INTEGER NOT NULL
  )`,
];

let schemaFertig: Promise<unknown> | null = null;
function schema(db: D1Database): Promise<unknown> {
  if (!schemaFertig) {
    schemaFertig = db.batch(SCHEMA.map((s) => db.prepare(s))).catch((e) => {
      schemaFertig = null;
      throw e;
    });
  }
  return schemaFertig;
}

// ---------------------------------------------------------------- Hilfen

const enc = new TextEncoder();

function hex(buf: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function zufall(bytes: number): string {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function sha256(text: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

async function pbkdf2(passwort: string, salzHex: string, runden: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(passwort), 'PBKDF2', false, ['deriveBits']);
  const salz = new Uint8Array(salzHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: runden }, key, 256);
  return hex(bits);
}

/** Vergleich in konstanter Zeit, damit die Antwortzeit nichts über den Hash verrät. */
function gleich(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function runden(env: KontoEnv): number {
  const n = Number(env.PASSWORT_RUNDEN);
  return Number.isInteger(n) && n >= 10000 && n <= 100000 ? n : 100000;
}

const KOPF = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { ...KOPF, ...extra } });
}

function fehler(text: string, status: number): Response {
  return json({ fehler: text }, status);
}

function cookieSetzen(token: string, url: URL): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/api/konto; HttpOnly; SameSite=Lax; Max-Age=${SITZUNG_TAGE * 86400}${secure}`;
}

function cookieLoeschen(url: URL): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=; Path=/api/konto; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function tokenAusCookie(request: Request): string | null {
  const c = request.headers.get('Cookie') ?? '';
  const m = c.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`));
  return m ? m[1] : null;
}

async function leseJson(request: Request): Promise<Record<string, unknown> | null> {
  const len = Number(request.headers.get('Content-Length') ?? 0);
  if (len > MAX_BODY) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Spielstand: Objekt mit Text-Werten, nicht zu groß. Gibt den JSON-Text zurück oder null. */
function pruefeStand(v: unknown): string | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const sauber: Record<string, string> = {};
  for (const [k, w] of Object.entries(v as Record<string, unknown>)) {
    if (typeof w !== 'string' || k.length > 100) return null;
    sauber[k] = w;
  }
  const text = JSON.stringify(sauber);
  return text.length <= MAX_STAND ? text : null;
}

/** Zählt einen Versuch. Gibt false zurück, wenn das Limit schon erreicht ist. */
async function versuchErlaubt(db: D1Database, schluessel: string, max: number, fenster: number): Promise<boolean> {
  const jetzt = Date.now();
  const row = await db.prepare('SELECT anzahl, seit FROM versuche WHERE schluessel = ?').bind(schluessel).first<{ anzahl: number; seit: number }>();
  if (!row || jetzt - row.seit > fenster) return true;
  return row.anzahl < max;
}

async function versuchZaehlen(db: D1Database, schluessel: string, fenster: number): Promise<void> {
  const jetzt = Date.now();
  await db
    .prepare(
      `INSERT INTO versuche (schluessel, anzahl, seit) VALUES (?1, 1, ?2)
       ON CONFLICT(schluessel) DO UPDATE SET
         anzahl = CASE WHEN ?2 - seit > ?3 THEN 1 ELSE anzahl + 1 END,
         seit = CASE WHEN ?2 - seit > ?3 THEN ?2 ELSE seit END`
    )
    .bind(schluessel, jetzt, fenster)
    .run();
}

async function neueSitzung(db: D1Database, nutzerId: number): Promise<string> {
  const token = zufall(32);
  const jetzt = Date.now();
  await db.batch([
    db.prepare('INSERT INTO sitzungen (token_hash, nutzer_id, ablauf) VALUES (?, ?, ?)').bind(await sha256(token), nutzerId, jetzt + SITZUNG_TAGE * 86400000),
    // Abgelaufene Sitzungen nebenbei aufräumen.
    db.prepare('DELETE FROM sitzungen WHERE ablauf < ?').bind(jetzt),
  ]);
  return token;
}

interface Nutzer {
  id: number;
  name: string;
  version: number;
}

async function angemeldeterNutzer(db: D1Database, request: Request): Promise<Nutzer | null> {
  const token = tokenAusCookie(request);
  if (!token) return null;
  return db
    .prepare(
      `SELECT n.id, n.name, n.version FROM sitzungen s JOIN nutzer n ON n.id = s.nutzer_id
       WHERE s.token_hash = ? AND s.ablauf > ?`
    )
    .bind(await sha256(token), Date.now())
    .first<Nutzer>();
}

// ---------------------------------------------------------------- Anfragen

export async function kontoAnfrage(request: Request, env: KontoEnv, url: URL): Promise<Response> {
  const db = env.DB;
  if (!db) return url.pathname === '/api/konto' ? json({ online: false }) : fehler('Konten sind hier nicht eingerichtet.', 404);
  await schema(db);

  const pfad = url.pathname.slice('/api/konto'.length) || '/';
  const methode = request.method;
  const ip = request.headers.get('CF-Connecting-IP') ?? 'lokal';

  if (methode !== 'GET' && methode !== 'HEAD') {
    // Schutz gegen fremde Seiten: nur JSON von der eigenen Herkunft.
    const origin = request.headers.get('Origin');
    let fremd = false;
    try {
      fremd = !!origin && new URL(origin).host !== url.host;
    } catch {
      fremd = true;
    }
    if (fremd) return fehler('Fremde Herkunft.', 403);
    if (!(request.headers.get('Content-Type') ?? '').includes('application/json')) return fehler('JSON erwartet.', 415);
  }

  // Status: angemeldet? (auch zum Erkennen, ob Konten verfügbar sind)
  if (pfad === '/' && methode === 'GET') {
    const n = await angemeldeterNutzer(db, request);
    return json(n ? { online: true, angemeldet: true, name: n.name, version: n.version } : { online: true, angemeldet: false });
  }

  if (pfad === '/registrieren' && methode === 'POST') {
    const body = await leseJson(request);
    if (!body) return fehler('Ungültige Anfrage.', 400);
    const name = String(body.name ?? '').trim();
    const passwort = String(body.passwort ?? '');
    if (!NAME.test(name)) return fehler('Der Name braucht 3 bis 20 Zeichen (Buchstaben, Ziffern, _ . -).', 400);
    if (passwort.length < MIN_PASSWORT || passwort.length > MAX_PASSWORT) return fehler(`Das Passwort braucht mindestens ${MIN_PASSWORT} Zeichen.`, 400);
    const stand = body.stand === undefined ? '{}' : pruefeStand(body.stand);
    if (stand === null) return fehler('Der Spielstand ist zu groß oder ungültig.', 400);
    if (!(await versuchErlaubt(db, `reg:${ip}`, REG_MAX, REG_FENSTER))) return fehler('Zu viele neue Konten. Bitte später noch einmal.', 429);

    const salz = zufall(16);
    const r = runden(env);
    const hash = await pbkdf2(passwort, salz, r);
    const jetzt = Date.now();
    const ergebnis = await db
      .prepare(
        `INSERT INTO nutzer (name, name_klein, pw_hash, pw_salz, pw_runden, erstellt, stand, version, geaendert)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?) ON CONFLICT(name_klein) DO NOTHING RETURNING id`
      )
      .bind(name, name.toLowerCase(), hash, salz, r, jetzt, stand, jetzt)
      .first<{ id: number }>();
    if (!ergebnis) return fehler('Diesen Namen gibt es schon.', 409);
    await versuchZaehlen(db, `reg:${ip}`, REG_FENSTER);
    const token = await neueSitzung(db, ergebnis.id);
    return json({ name, version: 1 }, 201, { 'Set-Cookie': cookieSetzen(token, url) });
  }

  if (pfad === '/anmelden' && methode === 'POST') {
    const body = await leseJson(request);
    if (!body) return fehler('Ungültige Anfrage.', 400);
    const name = String(body.name ?? '').trim();
    const passwort = String(body.passwort ?? '');
    const schluessel = `login:${name.toLowerCase()}`;
    if (!(await versuchErlaubt(db, schluessel, LOGIN_MAX, LOGIN_FENSTER))) {
      return fehler('Zu viele falsche Versuche. Bitte in 15 Minuten noch einmal.', 429);
    }
    const n = await db
      .prepare('SELECT id, name, pw_hash, pw_salz, pw_runden, version FROM nutzer WHERE name_klein = ?')
      .bind(name.toLowerCase())
      .first<{ id: number; name: string; pw_hash: string; pw_salz: string; pw_runden: number; version: number }>();
    if (!n || passwort.length > MAX_PASSWORT || !gleich(await pbkdf2(passwort, n.pw_salz, n.pw_runden), n.pw_hash)) {
      await versuchZaehlen(db, schluessel, LOGIN_FENSTER);
      return fehler('Name oder Passwort stimmt nicht.', 401);
    }
    const token = await neueSitzung(db, n.id);
    return json({ name: n.name, version: n.version }, 200, { 'Set-Cookie': cookieSetzen(token, url) });
  }

  if (pfad === '/abmelden' && methode === 'POST') {
    const token = tokenAusCookie(request);
    if (token) await db.prepare('DELETE FROM sitzungen WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ ok: true }, 200, { 'Set-Cookie': cookieLoeschen(url) });
  }

  // Ab hier nur angemeldet.
  const nutzer = await angemeldeterNutzer(db, request);
  if (!nutzer) return fehler('Nicht angemeldet.', 401);

  if (pfad === '/stand' && methode === 'GET') {
    const row = await db.prepare('SELECT stand, version, geaendert FROM nutzer WHERE id = ?').bind(nutzer.id).first<{ stand: string; version: number; geaendert: number }>();
    if (!row) return fehler('Konto nicht gefunden.', 404);
    return json({ version: row.version, geaendert: row.geaendert, stand: JSON.parse(row.stand) });
  }

  if (pfad === '/stand' && methode === 'PUT') {
    const body = await leseJson(request);
    if (!body) return fehler('Der Spielstand ist zu groß oder ungültig.', 400);
    const stand = pruefeStand(body.stand);
    if (stand === null) return fehler('Der Spielstand ist zu groß oder ungültig.', 400);
    const basis = Number(body.basis);
    const erzwingen = body.erzwingen === true;
    const jetzt = Date.now();
    // Nur speichern, wenn das Gerät den neuesten Stand kannte (sonst hätte ein anderes Gerät inzwischen gespielt).
    const neu = await db
      .prepare(
        `UPDATE nutzer SET stand = ?1, version = version + 1, geaendert = ?2
         WHERE id = ?3 AND (?4 OR version = ?5) RETURNING version`
      )
      .bind(stand, jetzt, nutzer.id, erzwingen ? 1 : 0, Number.isInteger(basis) ? basis : -1)
      .first<{ version: number }>();
    if (neu) return json({ version: neu.version, geaendert: jetzt });
    const row = await db.prepare('SELECT stand, version, geaendert FROM nutzer WHERE id = ?').bind(nutzer.id).first<{ stand: string; version: number; geaendert: number }>();
    return json({ konflikt: true, version: row?.version ?? 0, geaendert: row?.geaendert ?? 0, stand: row ? JSON.parse(row.stand) : {} }, 409);
  }

  if (pfad === '/passwort' && methode === 'POST') {
    const body = await leseJson(request);
    if (!body) return fehler('Ungültige Anfrage.', 400);
    const alt = String(body.alt ?? '');
    const neuPw = String(body.neu ?? '');
    if (neuPw.length < MIN_PASSWORT || neuPw.length > MAX_PASSWORT) return fehler(`Das neue Passwort braucht mindestens ${MIN_PASSWORT} Zeichen.`, 400);
    const schluessel = `login:${nutzer.name.toLowerCase()}`;
    if (!(await versuchErlaubt(db, schluessel, LOGIN_MAX, LOGIN_FENSTER))) return fehler('Zu viele falsche Versuche. Bitte in 15 Minuten noch einmal.', 429);
    const row = await db.prepare('SELECT pw_hash, pw_salz, pw_runden FROM nutzer WHERE id = ?').bind(nutzer.id).first<{ pw_hash: string; pw_salz: string; pw_runden: number }>();
    if (!row || alt.length > MAX_PASSWORT || !gleich(await pbkdf2(alt, row.pw_salz, row.pw_runden), row.pw_hash)) {
      await versuchZaehlen(db, schluessel, LOGIN_FENSTER);
      return fehler('Das bisherige Passwort stimmt nicht.', 401);
    }
    const salz = zufall(16);
    const r = runden(env);
    const hash = await pbkdf2(neuPw, salz, r);
    const token = tokenAusCookie(request)!;
    await db.batch([
      db.prepare('UPDATE nutzer SET pw_hash = ?, pw_salz = ?, pw_runden = ? WHERE id = ?').bind(hash, salz, r, nutzer.id),
      // Alle anderen Geräte abmelden, dieses bleibt angemeldet.
      db.prepare('DELETE FROM sitzungen WHERE nutzer_id = ? AND token_hash != ?').bind(nutzer.id, await sha256(token)),
    ]);
    return json({ ok: true });
  }

  if (pfad === '/loeschen' && methode === 'POST') {
    const body = await leseJson(request);
    const passwort = String(body?.passwort ?? '');
    const row = await db.prepare('SELECT pw_hash, pw_salz, pw_runden FROM nutzer WHERE id = ?').bind(nutzer.id).first<{ pw_hash: string; pw_salz: string; pw_runden: number }>();
    if (!row || passwort.length > MAX_PASSWORT || !gleich(await pbkdf2(passwort, row.pw_salz, row.pw_runden), row.pw_hash)) {
      return fehler('Das Passwort stimmt nicht.', 401);
    }
    await db.batch([
      db.prepare('DELETE FROM sitzungen WHERE nutzer_id = ?').bind(nutzer.id),
      db.prepare('DELETE FROM nutzer WHERE id = ?').bind(nutzer.id),
    ]);
    return json({ ok: true }, 200, { 'Set-Cookie': cookieLoeschen(url) });
  }

  return fehler('Nicht gefunden.', 404);
}
