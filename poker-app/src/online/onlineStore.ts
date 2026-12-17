import { create } from 'zustand';
import type { Action } from '../engine';
import type { LogEntry } from '../state/eventText';
import { applyStep, planSteps } from '../state/presenter';
import { SPEED_FACTOR, useSettings } from '../state/settingsStore';
import { playSound } from '../ui/sound';
import { REACTIONS, REACTIONS_EN, formatName } from './protocol';
import { requestDecision } from '../ai/client';
import { sayingText } from '../ai/sayings';
import { fromServer, getLang, t } from '../i18n';
import { ONLINE_AVAILABLE } from './available';
import type { ChatMessage, ClientMessage, GameUpdate, Identity, LobbyState, ServerMessage, TableSettings } from './protocol';

const IDENTITY_KEY = 'poker.identity';
const ASKED_KEY = 'poker.nameAsked';
const RECENT_KEY = 'poker.recent';
const MUTED_KEY = 'poker.muted';
/** Name des integrale-Kontos (gesetzt von js/konto.js, solange man angemeldet ist). */
const KONTO_KEY = 'integrale-konto.name';

/** Online-Name aus dem Kontonamen: Punkte sind am Tisch nicht erlaubt, höchstens 14 Zeichen. */
export function nameFromAccount(): string | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KONTO_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  const name = raw.replace(/[^\p{L}\p{N} _-]/gu, '-').slice(0, 14).trim();
  return name.length >= 3 ? name : null;
}

interface StoredIdentity extends Identity {
  token: string;
}

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ohne Speicher gilt die Identität nur für diese Sitzung
  }
}

export interface Notice {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

interface OnlineStore {
  status: 'idle' | 'connecting' | 'online' | 'offline';
  identity: Identity | null;
  /** Namensdialog: 'first' beim ersten Öffnen (überspringbar), 'online' vor dem Online-Spiel, 'rename' zum Umbenennen. */
  nameDialog: 'first' | 'online' | 'rename' | null;
  nameError: string | null;
  lobby: LobbyState | null;
  update: GameUpdate | null;
  log: LogEntry[];
  lastActions: Record<number, string>;
  reveal: { board: number; done: boolean };
  busy: boolean;
  /** Ende der Bedenkzeit nach der Uhr dieses Browsers. */
  turnEndsAt: number | null;
  reactions: Record<number, string>;
  /** Chat des aktuellen Tisches. */
  chat: ChatMessage[];
  reactionsMuted: boolean;
  /** Spieler (Name#123), deren Kurzreaktionen nicht angezeigt werden. */
  mutedPlayers: string[];
  toggleMutePlayer: (label: string) => void;
  invites: { from: string; code: string }[];
  notice: Notice | null;
  recent: string[];
  /** Tischcode aus dem Einladungslink, dem noch beigetreten werden soll. */
  pendingCode: string | null;

  init: () => void;
  openNameDialog: (mode: 'online' | 'rename') => void;
  skipNameDialog: () => void;
  submitName: (name: string) => void;
  createTable: (settings: TableSettings) => void;
  joinTable: (code: string) => void;
  updateSettings: (settings: TableSettings) => void;
  invite: (target: string) => void;
  kick: (id: string) => void;
  start: () => void;
  leaveTable: () => void;
  endTable: () => void;
  act: (action: Action) => void;
  rebuy: () => void;
  sitIn: () => void;
  react: (reaction: number) => void;
  sendChat: (text: string) => void;
  deleteChat: (id: string) => void;
  toggleReactions: () => void;
  dismissInvite: (code: string) => void;
  clearNotice: () => void;
  /** Wird aufgerufen, wenn der Spieler an einen Tisch kommt (z. B. um das Solo-Spiel zu pausieren). */
  onEnterTable: (() => void) | null;
}

let socket: WebSocket | null = null;
let retryMs = 2000;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
/** Lebenszeichen: alle 25 Sekunden ein "ping"; kommt lange nichts zurück, wird neu verbunden. */
let pingTimer: ReturnType<typeof setInterval> | null = null;
let lastMessageAt = 0;
const PING_EVERY = 25_000;
const SILENCE_LIMIT = 100_000;
let noticeId = 0;
let queue: Promise<void> = Promise.resolve();
let generation = 0;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const useOnline = create<OnlineStore>((set, get) => {
  const send = (message: ClientMessage) => {
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    else notify(t('Keine Verbindung zum Server.', 'No connection to the server.'), 'error');
  };

  const notify = (text: string, kind: 'info' | 'error') => {
    const id = ++noticeId;
    set({ notice: { id, text, kind } });
    setTimeout(() => get().notice?.id === id && set({ notice: null }), 6000);
  };

  const resetTable = () => {
    generation++;
    set({ lobby: null, update: null, log: [], lastActions: {}, reveal: { board: 0, done: false }, busy: false, turnEndsAt: null, reactions: {}, chat: [] });
  };

  /** Übernimmt einen Spielstand vom Server; Ereignisse werden wie im Solo-Spiel in Etappen gezeigt. */
  const present = async (update: GameUpdate) => {
    const gen = generation;
    const names = update.view.seats.map((s) => s.name);
    const me = update.view.seat;
    const turnEndsAt = update.turnMs !== null ? Date.now() + update.turnMs : null;
    const wasMyTurn = (() => {
      const prev = get().update;
      return !!prev && prev.view.toAct === prev.view.seat && prev.view.phase !== 'handEnd' && prev.seq === update.seq;
    })();

    if (update.snapshot) {
      set({ update, turnEndsAt, busy: false, lastActions: {}, reveal: { board: update.view.board.length, done: update.view.phase === 'handEnd' } });
      return;
    }
    const steps = planSteps(update.events);
    const applyEvents = (events: typeof update.events) => {
      const r = applyStep({ lastActions: get().lastActions, ...get().reveal }, events, names, me);
      set({ lastActions: r.lastActions, log: [...get().log, ...r.entries].slice(-600), reveal: { board: r.board, done: r.done } });
      if (r.sound) playSound(r.sound);
    };
    set({ update, turnEndsAt, busy: steps.length > 1 });
    applyEvents(steps[0].events);
    const speed = Math.min(1, SPEED_FACTOR[useSettings.getState().speed]);
    for (const step of steps.slice(1)) {
      await wait(step.delay * speed);
      if (gen !== generation) return;
      applyEvents(step.events);
    }
    set({ busy: false });
    const v = update.view;
    if (!wasMyTurn && v.toAct === v.seat && v.phase !== 'handEnd' && update.events.length > 0) playSound('turn');
  };

  let accountNameTried = false;
  let accountNamePending = false;

  const afterIdentity = () => {
    const code = get().pendingCode;
    if (code && get().identity) {
      set({ pendingCode: null });
      get().joinTable(code);
    }
  };

  const onMessage = (m: ServerMessage) => {
    switch (m.type) {
      case 'welcome': {
        const stored = readJson<StoredIdentity>(IDENTITY_KEY);
        if (!m.identity && stored) writeJson(IDENTITY_KEY, null); // Schlüssel ungültig oder Name abgelaufen
        if (m.identity && stored) writeJson(IDENTITY_KEY, { ...m.identity, token: stored.token });
        set({ identity: m.identity });
        if (m.tableCode) get().onEnterTable?.();
        // Angemeldet: automatisch unter dem Kontonamen spielen (einmal pro Verbindung versuchen).
        const fromAccount = nameFromAccount();
        if (fromAccount && !accountNameTried && (!m.identity || m.identity.name !== fromAccount)) {
          accountNameTried = true;
          accountNamePending = true;
          send(m.identity ? { type: 'rename', name: fromAccount } : { type: 'register', name: fromAccount });
          break;
        }
        if (!m.identity) {
          if (get().pendingCode) set({ nameDialog: 'online' });
          else if (!readJson<boolean>(ASKED_KEY)) set({ nameDialog: 'first' });
        } else afterIdentity();
        break;
      }
      case 'identity': {
        const stored = readJson<StoredIdentity>(IDENTITY_KEY);
        const token = m.token ?? stored?.token ?? '';
        writeJson(IDENTITY_KEY, { ...m.identity, token });
        writeJson(ASKED_KEY, true);
        accountNamePending = false;
        set({ identity: m.identity, nameDialog: null, nameError: null });
        afterIdentity();
        break;
      }
      case 'error':
        if (accountNamePending) {
          // Kontoname passt nicht (z. B. zu oft umbenannt): wie bisher weitermachen.
          accountNamePending = false;
          if (get().identity) afterIdentity();
          else if (get().pendingCode) set({ nameDialog: 'online' });
          break;
        }
        if (get().nameDialog) set({ nameError: fromServer(m.message) });
        else notify(fromServer(m.message), 'error');
        break;
      case 'info':
        notify(fromServer(m.message), 'info');
        break;
      case 'invite':
        if (!get().invites.some((i) => i.code === m.code)) set({ invites: [...get().invites, { from: m.from, code: m.code }] });
        playSound('turn');
        break;
      case 'lobby': {
        const first = !get().lobby;
        if (first) {
          resetTable();
          get().onEnterTable?.();
        }
        const me = get().identity?.id;
        const others = m.lobby.members.filter((x) => x.id !== me).map((x) => x.label);
        const recent = [...new Set([...others, ...get().recent])].slice(0, 10);
        writeJson(RECENT_KEY, recent);
        set({ lobby: m.lobby, recent, invites: get().invites.filter((i) => i.code !== m.lobby.code) });
        break;
      }
      case 'game':
        queue = queue.then(() => present(m.update)).catch((err) => console.error('Anzeigefehler', err));
        break;
      case 'reaction':
      case 'saying': {
        let text: string | null | undefined;
        if (m.type === 'saying') {
          text = useSettings.getState().botChat ? sayingText(m.saying, getLang()) : null;
        } else {
          const from = get().update?.view.seats[m.seat]?.name;
          if (get().reactionsMuted || (from && get().mutedPlayers.includes(from))) break;
          text = (getLang() === 'en' ? REACTIONS_EN : REACTIONS)[m.reaction];
        }
        if (!text) break;
        set({ reactions: { ...get().reactions, [m.seat]: text } });
        setTimeout(() => {
          if (get().reactions[m.seat] !== text) return;
          const rest = { ...get().reactions };
          delete rest[m.seat];
          set({ reactions: rest });
        }, 3500);
        break;
      }
      case 'chatHistory':
        set({ chat: m.messages });
        break;
      case 'chat':
        if (!get().chat.some((x) => x.id === m.message.id)) set({ chat: [...get().chat, m.message].slice(-200) });
        break;
      case 'chatDeleted':
        set({ chat: get().chat.filter((x) => x.id !== m.id) });
        break;
      case 'botTurn': {
        // Der Server lässt die Bots auf einem Gerät rechnen: im Hintergrund entscheiden und den Zug zurückmelden.
        const jobId = m.id;
        void requestDecision(m.input).then((decision) => send({ type: 'botAction', id: jobId, action: decision.action }));
        break;
      }
      case 'pong':
        break;
      case 'left':
        resetTable();
        if (m.reason) notify(fromServer(m.reason), 'info');
        break;
    }
  };

  const connect = () => {
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
    if (get().status !== 'offline') set({ status: 'connecting' });
    let ws: WebSocket;
    try {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    } catch {
      set({ status: 'offline' });
      return;
    }
    socket = ws;
    ws.onopen = () => {
      retryMs = 2000;
      lastMessageAt = Date.now();
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        if (socket !== ws || ws.readyState !== WebSocket.OPEN) return;
        if (Date.now() - lastMessageAt > SILENCE_LIMIT) ws.close(); // Verbindung ist tot: schließen löst das Neuverbinden aus
        else ws.send(JSON.stringify({ type: 'ping' } satisfies ClientMessage));
      }, PING_EVERY);
      set({ status: 'online' });
      const stored = readJson<StoredIdentity>(IDENTITY_KEY);
      ws.send(JSON.stringify({ type: 'hello', id: stored?.id, token: stored?.token } satisfies ClientMessage));
    };
    ws.onmessage = (e) => {
      lastMessageAt = Date.now();
      try {
        onMessage(JSON.parse(String(e.data)) as ServerMessage);
      } catch (err) {
        console.error('Nachricht vom Server nicht lesbar', err);
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = null;
      set({ status: 'offline', turnEndsAt: null });
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, retryMs);
      retryMs = Math.min(30_000, retryMs * 1.6);
    };
  };

  return {
    status: 'idle',
    identity: null,
    nameDialog: null,
    nameError: null,
    lobby: null,
    update: null,
    log: [],
    lastActions: {},
    reveal: { board: 0, done: false },
    busy: false,
    turnEndsAt: null,
    reactions: {},
    chat: [],
    reactionsMuted: false,
    mutedPlayers: readJson<string[]>(MUTED_KEY) ?? [],
    toggleMutePlayer: (label) => {
      const list = get().mutedPlayers;
      const mutedPlayers = list.includes(label) ? list.filter((x) => x !== label) : [...list, label].slice(-50);
      writeJson(MUTED_KEY, mutedPlayers);
      set({ mutedPlayers });
    },
    invites: [],
    notice: null,
    recent: readJson<string[]>(RECENT_KEY) ?? [],
    pendingCode: null,
    onEnterTable: null,

    init: () => {
      if (get().status !== 'idle') return;
      // Ohne Spielserver (integrale auf GitHub Pages) nicht verbinden.
      if (!ONLINE_AVAILABLE) return;
      const code = new URLSearchParams(location.search).get('tisch');
      if (code) {
        set({ pendingCode: code.toUpperCase().slice(0, 5) });
        history.replaceState(null, '', location.pathname);
      }
      connect();
    },

    openNameDialog: (mode) => set({ nameDialog: mode, nameError: null }),
    skipNameDialog: () => {
      writeJson(ASKED_KEY, true);
      set({ nameDialog: null, nameError: null, pendingCode: null });
    },
    submitName: (name) => {
      set({ nameError: null });
      send(get().identity ? { type: 'rename', name } : { type: 'register', name });
    },
    createTable: (settings) => send({ type: 'createTable', settings }),
    joinTable: (code) => send({ type: 'joinTable', code }),
    updateSettings: (settings) => send({ type: 'updateSettings', settings }),
    invite: (target) => send({ type: 'invite', target }),
    kick: (id) => send({ type: 'kick', id }),
    start: () => send({ type: 'start' }),
    leaveTable: () => send({ type: 'leaveTable' }),
    endTable: () => send({ type: 'endTable' }),
    act: (action) => {
      const u = get().update;
      if (u) send({ type: 'action', seq: u.seq, action });
    },
    rebuy: () => send({ type: 'rebuy' }),
    sitIn: () => send({ type: 'sitIn' }),
    react: (reaction) => send({ type: 'reaction', reaction }),
    sendChat: (text) => send({ type: 'chat', text }),
    deleteChat: (id) => send({ type: 'chatDelete', id }),
    toggleReactions: () => set({ reactionsMuted: !get().reactionsMuted, reactions: {} }),
    dismissInvite: (code) => set({ invites: get().invites.filter((i) => i.code !== code) }),
    clearNotice: () => set({ notice: null }),
  };
});

export const myLabel = (identity: Identity | null): string => (identity ? formatName(identity) : '');
