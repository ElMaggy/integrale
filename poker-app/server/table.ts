import { applyAction, canStartHand, createGame, getLegalActions, getPlayerView, randomSeed, startHand } from '../src/engine';
import type { Action, GameEvent, GameState } from '../src/engine';
import { emptyStats, updateStats } from '../src/ai/opponentModel';
import type { PlayerStats } from '../src/ai/opponentModel';
import { BOT_NAMES, lineup } from '../src/ai/profiles';
import type { BotProfile, Difficulty } from '../src/ai/profiles';
import { decide } from '../src/ai/strategy';
import type { DecisionInput } from '../src/ai/strategy';
import { findSayings } from '../src/ai/sayings';
import { TILT_SHOWN, applyTilt, isBigLoss, nextTilt } from '../src/ai/tilt';
import { presentationTime } from '../src/state/presenter';
import { CHAT_MAX_LENGTH, REACTIONS } from '../src/online/protocol';
import type { ChatMessage, GameUpdate, LobbyState, Member, ServerMessage, TableSettings } from '../src/online/protocol';

export interface Scheduler {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const realScheduler: Scheduler = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export const TIMING = {
  /** Bedenkzeit pro Zug. */
  turn: 60_000,
  /** Zeitreserve pro Spieler und Tisch. */
  timeBank: 30_000,
  /** Bedenkzeit, wenn die Verbindung des Spielers weg ist. */
  disconnectedTurn: 15_000,
  /** Verzögerung für Spieler, die aussetzen. */
  sitOutTurn: 1_000,
  /** Pause zwischen zwei Händen. */
  nextHand: 4_000,
  /** So lange wird der Platz nach einem Verbindungsabbruch gehalten. */
  disconnectGrace: 60_000,
  /** Tisch schließt, wenn so lange kein Mensch verbunden ist. */
  emptyClose: 5 * 60_000,
  reactionGap: 3_000,
  /** Höchstens chatBurst Chatnachrichten je Spieler in diesem Zeitraum. */
  chatWindow: 10_000,
  chatBurst: 6,
  /** So lange wartet der Server nach der Bedenkzeit eines Bots noch auf die Antwort des rechnenden Browsers. */
  botAnswerWait: 3_000,
};

/** So viele Chatnachrichten merkt sich ein Tisch. */
const CHAT_HISTORY = 60;

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export class TableError extends Error {}

export function validateSettings(raw: unknown): TableSettings {
  const s = raw as Partial<TableSettings> | null;
  if (
    !s ||
    !Number.isInteger(s.seats) || s.seats! < 2 || s.seats! > 9 ||
    !DIFFICULTIES.includes(s.difficulty as Difficulty) ||
    ![10, 20, 50, 100].includes(s.bigBlind as number) ||
    ![50, 100, 200].includes(s.buyInBB as number)
  ) {
    throw new TableError('Ungültige Tisch-Einstellungen.');
  }
  return { seats: s.seats!, difficulty: s.difficulty!, bigBlind: s.bigBlind!, buyInBB: s.buyInBB! };
}

interface MemberState {
  id: string;
  label: string;
  connected: boolean;
  joinedAt: number;
  /** Sitz am Tisch, null solange im Warteraum oder wartend auf die nächste Hand. */
  seat: number | null;
  timeouts: number;
  sittingOut: boolean;
  timeBank: number;
  lastReaction: number;
  chatTimes: number[];
  wantsRebuy: boolean;
  graceTimer: unknown;
}

type SeatInfo = { kind: 'human'; id: string } | { kind: 'bot'; profile: BotProfile; reservedFor?: string };

export interface RoomHost {
  send(playerId: string, message: ServerMessage): void;
  /** Der Tisch wurde geschlossen und kann entfernt werden. */
  closed(code: string, memberIds: string[]): void;
}

export interface RoomOptions {
  scheduler?: Scheduler;
  rng?: () => number;
  /** Simulationen pro Bot-Entscheidung (Standard der Strategie, wenn nicht gesetzt). */
  sims?: number;
  seed?: () => number;
  /** Zufall für die Sprüche der Bots (getrennt vom Spielzufall). */
  chatRng?: () => number;
  /**
   * Wer die Züge der Bots berechnet: 'server' (Standard) = dieser Server selbst;
   * 'client' = der Browser eines Mitspielers, der Server prüft nur und springt bei Ausfall sparsam ein.
   */
  botCompute?: 'server' | 'client';
  /** Simulationen für die sparsame Ersatz-Entscheidung des Servers bei botCompute 'client'. */
  fallbackSims?: number;
}

/** Offene Bot-Anfrage an den Browser eines Mitspielers. */
interface BotJob {
  id: number;
  seq: number;
  /** Spieler, dessen Browser rechnet; null = niemand verfügbar. */
  helper: string | null;
  answer: Action | null;
  /** Die Bedenkzeit des Bots ist abgelaufen: Eine jetzt eintreffende Antwort wird sofort gespielt. */
  due: boolean;
  fallback: Action;
  input: DecisionInput;
}

/**
 * Ein Online-Tisch. Führt das Spiel allein auf dem Server: Kartenstapel und alle Hände
 * bleiben hier, jeder Spieler bekommt nur seine Spielersicht.
 */
export class TableRoom {
  private members = new Map<string, MemberState>();
  private hostId: string;
  private started = false;
  private closed = false;
  private state: GameState | null = null;
  private seatInfo: SeatInfo[] = [];
  private stats: PlayerStats[] = [];
  private flags: { vpip: boolean; pfr: boolean }[] = [];
  /** Tilt-Wert je Sitz (nur für Bots von Bedeutung). */
  private tilt: number[] = [];
  /** Stacks zu Beginn der laufenden Hand. */
  private handStacks: number[] = [];
  private spoke = new Set<number>();
  private seq = 0;
  private chatLog: ChatMessage[] = [];
  private chatCounter = 0;
  private botJob: BotJob | null = null;
  private botJobId = 0;
  private turnTimer: unknown = null;
  private turnDeadline: number | null = null;
  private turnStart = 0;
  private pendingJoin = new Set<string>();
  private closeTimer: unknown = null;
  /** true, wenn gerade keine Hand läuft und auf Spieler gewartet wird. */
  private waiting = false;
  private sched: Scheduler;
  private rng: () => number;

  constructor(
    public readonly code: string,
    private settings: TableSettings,
    hostId: string,
    hostLabel: string,
    private host: RoomHost,
    private options: RoomOptions = {},
  ) {
    this.sched = options.scheduler ?? realScheduler;
    this.rng = options.rng ?? Math.random;
    this.hostId = hostId;
    this.join(hostId, hostLabel);
  }

  // ---------- Mitglieder ----------

  get isStarted(): boolean {
    return this.started;
  }
  get memberIds(): string[] {
    return [...this.members.keys()];
  }
  hasMember(id: string): boolean {
    return this.members.has(id);
  }

  /** Spieler betritt den Tisch oder kehrt zurück. */
  join(id: string, label: string): void {
    const existing = this.members.get(id);
    if (existing) {
      existing.label = label;
      this.setConnected(id, true);
      this.host.send(id, { type: 'chatHistory', messages: this.chatLog });
      return;
    }
    if (!this.started) {
      if (this.members.size >= this.settings.seats) throw new TableError('Der Tisch ist voll.');
    } else {
      const free = this.seatInfo.filter((s) => s.kind === 'bot' && !s.reservedFor).length - this.pendingJoin.size;
      if (free <= 0) throw new TableError('Der Tisch ist voll: Es ist kein Bot-Platz mehr frei.');
      this.pendingJoin.add(id);
    }
    this.members.set(id, {
      id,
      label,
      connected: true,
      joinedAt: this.sched.now(),
      seat: null,
      timeouts: 0,
      sittingOut: false,
      timeBank: TIMING.timeBank,
      lastReaction: -Infinity,
      chatTimes: [],
      wantsRebuy: false,
      graceTimer: null,
    });
    this.cancelClose();
    this.broadcastLobby();
    this.host.send(id, { type: 'chatHistory', messages: this.chatLog });
    if (this.started && this.waiting) this.beginHand();
  }

  setConnected(id: string, connected: boolean): void {
    const m = this.members.get(id);
    if (!m || this.closed) return;
    if (m.graceTimer) this.sched.clearTimeout(m.graceTimer);
    m.graceTimer = null;
    m.connected = connected;

    if (connected) {
      this.cancelClose();
      this.broadcastLobby();
      if (this.started) {
        if (m.seat !== null) {
          this.sendGame(m, [], true);
          if (this.state!.toAct === m.seat && this.state!.phase !== 'handEnd') this.planTurn(0, true);
        }
        if (this.waiting) this.beginHand();
        else this.broadcastGame([]);
      }
      return;
    }

    // Verbindung weg: Platz eine Weile halten, danach übernimmt ein Bot.
    m.graceTimer = this.sched.setTimeout(() => {
      m.graceTimer = null;
      if (m.connected || this.closed) return;
      if (!this.started) {
        this.remove(id, 'Verbindung verloren.');
      } else if (m.seat !== null) {
        this.toBot(m.seat, id);
        m.seat = null;
        this.broadcastLobby();
      }
    }, TIMING.disconnectGrace);
    this.broadcastLobby();
    if (this.started && m.seat !== null) {
      if (this.state!.toAct === m.seat && this.state!.phase !== 'handEnd') this.planTurn(0, true);
      this.broadcastGame([]);
    }
    if (![...this.members.values()].some((x) => x.connected)) this.scheduleClose();
  }

  /** Spieler verlässt den Tisch (freiwillig, entfernt oder nach Verbindungsabbruch im Warteraum). */
  remove(id: string, reason: string): void {
    const m = this.members.get(id);
    if (!m) return;
    if (m.graceTimer) this.sched.clearTimeout(m.graceTimer);
    this.members.delete(id);
    this.pendingJoin.delete(id);
    for (const s of this.seatInfo) if (s.kind === 'bot' && s.reservedFor === id) delete s.reservedFor;
    if (this.started && m.seat !== null) this.toBot(m.seat);
    this.host.send(id, { type: 'left', reason });

    if (this.members.size === 0) {
      this.close('');
      return;
    }
    if (this.hostId === id) {
      const next = [...this.members.values()].sort((a, b) => Number(b.connected) - Number(a.connected) || a.joinedAt - b.joinedAt)[0];
      this.hostId = next.id;
      this.host.send(next.id, { type: 'info', message: 'Du bist jetzt Gastgeber des Tisches.' });
    }
    this.broadcastLobby();
    if (this.started) this.broadcastGame([]);
    if (![...this.members.values()].some((x) => x.connected)) this.scheduleClose();
  }

  kick(byId: string, targetId: string): void {
    if (byId !== this.hostId) throw new TableError('Nur der Gastgeber kann Spieler entfernen.');
    if (targetId === byId || !this.members.has(targetId)) throw new TableError('Dieser Spieler kann nicht entfernt werden.');
    this.remove(targetId, 'Der Gastgeber hat dich vom Tisch entfernt.');
  }

  updateSettings(byId: string, raw: unknown): void {
    if (byId !== this.hostId) throw new TableError('Nur der Gastgeber kann die Einstellungen ändern.');
    if (this.started) throw new TableError('Das Spiel läuft bereits.');
    const settings = validateSettings(raw);
    if (settings.seats < this.members.size) throw new TableError('Es sitzen schon mehr Spieler am Tisch als Plätze gewählt sind.');
    this.settings = settings;
    this.broadcastLobby();
  }

  end(byId: string): void {
    if (byId !== this.hostId) throw new TableError('Nur der Gastgeber kann den Tisch beenden.');
    this.close('Der Gastgeber hat den Tisch beendet.');
  }

  close(reason: string): void {
    if (this.closed) return;
    this.closed = true;
    this.botJob = null;
    if (this.turnTimer) this.sched.clearTimeout(this.turnTimer);
    this.cancelClose();
    const ids = [...this.members.keys()];
    for (const m of this.members.values()) {
      if (m.graceTimer) this.sched.clearTimeout(m.graceTimer);
      if (reason) this.host.send(m.id, { type: 'left', reason });
    }
    this.members.clear();
    this.host.closed(this.code, ids);
  }

  private scheduleClose(): void {
    if (this.closeTimer || this.closed) return;
    this.closeTimer = this.sched.setTimeout(() => {
      this.closeTimer = null;
      this.close('Der Tisch wurde geschlossen, weil niemand mehr da war.');
    }, TIMING.emptyClose);
  }
  private cancelClose(): void {
    if (this.closeTimer) this.sched.clearTimeout(this.closeTimer);
    this.closeTimer = null;
  }

  lobby(): LobbyState {
    const members: Member[] = [...this.members.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((m) => ({ id: m.id, label: m.label, connected: m.connected, host: m.id === this.hostId, seated: !this.started || m.seat !== null }));
    return { code: this.code, settings: this.settings, members, started: this.started };
  }

  private broadcastLobby(): void {
    const lobby = this.lobby();
    for (const m of this.members.values()) if (m.connected) this.host.send(m.id, { type: 'lobby', lobby });
  }

  // ---------- Spiel ----------

  start(byId: string): void {
    if (byId !== this.hostId) throw new TableError('Nur der Gastgeber kann starten.');
    if (this.started) throw new TableError('Das Spiel läuft bereits.');
    const humans = [...this.members.values()];
    const bots = lineup(this.settings.difficulty, this.settings.seats - humans.length);
    const stack = this.settings.bigBlind * this.settings.buyInBB;

    // Sitzordnung auslosen.
    const entries: { info: SeatInfo; name: string }[] = [
      ...humans.map((m) => ({ info: { kind: 'human', id: m.id } as SeatInfo, name: m.label })),
      ...bots.map((profile, i) => ({ info: { kind: 'bot', profile } as SeatInfo, name: BOT_NAMES[i] })),
    ];
    for (let i = entries.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [entries[i], entries[j]] = [entries[j], entries[i]];
    }
    this.seatInfo = entries.map((e) => e.info);
    entries.forEach((e, seat) => {
      if (e.info.kind === 'human') this.members.get(e.info.id)!.seat = seat;
    });
    this.state = createGame(
      { smallBlind: this.settings.bigBlind / 2, bigBlind: this.settings.bigBlind },
      entries.map((e) => ({ name: e.name, stack, isHuman: e.info.kind === 'human' })),
      Math.floor(this.rng() * entries.length),
    );
    this.stats = entries.map(emptyStats);
    this.flags = entries.map(() => ({ vpip: false, pfr: false }));
    this.tilt = entries.map(() => 0);
    this.started = true;
    this.broadcastLobby();
    this.beginHand();
  }

  /** Macht aus einem Menschen-Platz einen Bot-Platz. Mit `reservedFor` kann der Spieler ihn später zurücknehmen. */
  private toBot(seat: number, reservedFor?: string): void {
    const state = this.state!;
    const profile = lineup(this.settings.difficulty, 8)[seat % 8];
    this.seatInfo[seat] = reservedFor ? { kind: 'bot', profile, reservedFor } : { kind: 'bot', profile };
    const used = new Set(state.seats.map((s) => s.name));
    state.seats[seat].name = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${seat + 1}`;
    state.seats[seat].isHuman = false;
    this.tilt[seat] = 0;
    if (state.toAct === seat && state.phase !== 'handEnd') this.planTurn(0, true);
    this.broadcastGame([]);
  }

  private beginHand(): void {
    if (this.closed || !this.state) return;
    const state = structuredClone(this.state);
    const stack = this.settings.bigBlind * this.settings.buyInBB;

    // Zurückkehrende Spieler nehmen ihren gehaltenen Platz wieder ein.
    this.seatInfo.forEach((info, seat) => {
      if (info.kind !== 'bot' || !info.reservedFor) return;
      const m = this.members.get(info.reservedFor);
      if (m && m.connected && m.seat === null) {
        this.seatInfo[seat] = { kind: 'human', id: m.id };
        m.seat = seat;
        m.sittingOut = false;
        m.timeouts = 0;
      }
    });
    // Später dazugekommene Spieler ersetzen einen Bot und starten mit frischem Stack.
    for (const id of [...this.pendingJoin]) {
      const m = this.members.get(id);
      const seat = this.seatInfo.findIndex((s) => s.kind === 'bot' && !s.reservedFor);
      if (!m || seat < 0) continue;
      this.pendingJoin.delete(id);
      this.seatInfo[seat] = { kind: 'human', id };
      m.seat = seat;
      state.seats[seat].stack = stack;
      this.stats[seat] = emptyStats();
    }
    // Namen und Neueinkäufe.
    this.seatInfo.forEach((info, seat) => {
      const s = state.seats[seat];
      if (info.kind === 'human') {
        const m = this.members.get(info.id)!;
        s.name = m.label;
        s.isHuman = true;
        if (s.stack === 0 && m.wantsRebuy) s.stack = stack;
        m.wantsRebuy = false;
      } else if (s.stack === 0) {
        s.stack = stack;
      }
    });
    this.state = state;
    this.broadcastLobby();

    const humansPresent = [...this.members.values()].some((m) => m.connected && m.seat !== null);
    if (!humansPresent || !canStartHand(state)) {
      // Pause: Es fehlen Spieler mit Chips oder es ist kein Mensch verbunden.
      this.waiting = true;
      this.turnDeadline = null;
      this.seq++;
      this.broadcastGame([]);
      return;
    }
    this.waiting = false;
    this.handStacks = state.seats.map((s) => s.stack);
    const step = startHand(state, (this.options.seed ?? randomSeed)());
    this.state = step.state;
    this.push(step.events, null);
  }

  private push(events: GameEvent[], before: GameState | null): void {
    updateStats(this.stats, this.flags, before, events);
    const state = this.state!;
    // Tilt der Bots: klingt nach jeder Hand ab, ein großer Verlust facht ihn an.
    const losers: { seat: number; tilt: boolean }[] = [];
    if (state.phase === 'handEnd' && this.handStacks.length === state.seats.length) {
      this.seatInfo.forEach((info, seat) => {
        if (info.kind !== 'bot') return;
        const start = this.handStacks[seat];
        const big = isBigLoss(start - state.seats[seat].stack, start, state.config.bigBlind);
        const prev = this.tilt[seat] ?? 0;
        this.tilt[seat] = nextTilt(prev, info.profile.tilt, big);
        if (big) losers.push({ seat, tilt: this.tilt[seat] >= TILT_SHOWN && prev < TILT_SHOWN });
      });
      this.handStacks = [];
    }
    const cues = findSayings(
      events,
      { bigBlind: state.config.bigBlind, isBot: (seat) => this.seatInfo[seat]?.kind === 'bot', spoke: this.spoke, losers },
      this.options.chatRng ?? Math.random,
    );
    this.seq++;
    const shown = presentationTime(events);
    this.planTurn(shown, false);
    this.broadcastGame(events);
    for (const cue of cues) {
      const say = () => {
        if (this.closed) return;
        for (const m of this.members.values()) {
          if (m.connected && m.seat !== null) this.host.send(m.id, { type: 'saying', seat: cue.seat, saying: cue.saying });
        }
      };
      if (cue.atResult && shown > 0) this.sched.setTimeout(say, shown);
      else say();
    }
  }

  /** Plant den nächsten Zug: Bot-Entscheidung, Bedenkzeit eines Menschen oder die nächste Hand. */
  private planTurn(delay: number, _replan: boolean): void {
    if (this.turnTimer) this.sched.clearTimeout(this.turnTimer);
    this.turnTimer = null;
    this.turnDeadline = null;
    this.botJob = null;
    const state = this.state!;
    const seq = this.seq;
    const later = (ms: number, fn: () => void) => {
      this.turnTimer = this.sched.setTimeout(() => {
        this.turnTimer = null;
        if (!this.closed && this.seq === seq) fn();
      }, ms);
    };

    if (state.phase === 'handEnd') {
      later(delay + TIMING.nextHand, () => this.beginHand());
      return;
    }
    const seat = state.toAct!;
    const info = this.seatInfo[seat];
    const legal = getLegalActions(state)!;
    const fallback: Action = legal.canCheck ? { type: 'check' } : { type: 'fold' };

    if (info.kind === 'bot' && this.options.botCompute === 'client') {
      // Der Browser eines Mitspielers rechnet. Die Anfrage geht sofort hinaus, gespielt wird nach der Bedenkzeit.
      const input: DecisionInput = { view: getPlayerView(state, seat), legal, profile: applyTilt(info.profile, this.tilt[seat] ?? 0), stats: this.stats };
      const job: BotJob = { id: ++this.botJobId, seq, helper: this.pickHelper(), answer: null, due: false, fallback, input };
      this.botJob = job;
      if (job.helper) this.host.send(job.helper, { type: 'botTurn', id: job.id, input });
      const think = 700 + this.rng() * 1300;
      later(delay + think, () => {
        job.due = true;
        if (job.answer) return this.step(job.answer, fallback);
        const helper = job.helper ? this.members.get(job.helper) : undefined;
        if (!helper?.connected) return this.step(this.cheapDecision(job), fallback);
        later(TIMING.botAnswerWait, () => this.step(this.cheapDecision(job), fallback));
      });
      return;
    }

    if (info.kind === 'bot') {
      let decision: { action: Action; difficulty: number };
      try {
        decision = decide({ view: getPlayerView(state, seat), legal, profile: applyTilt(info.profile, this.tilt[seat] ?? 0), stats: this.stats, sims: this.options.sims }, this.rng);
      } catch (err) {
        console.error('Bot-Fehler', err);
        decision = { action: fallback, difficulty: 0 };
      }
      const think = 500 + decision.difficulty * 1200 + this.rng() * 500;
      later(delay + think, () => this.step(decision.action, fallback));
      return;
    }

    const m = this.members.get(info.id)!;
    if (m.sittingOut) {
      later(delay + TIMING.sitOutTurn, () => this.step(fallback, fallback));
    } else if (!m.connected) {
      later(delay + TIMING.disconnectedTurn, () => this.timeout(m, fallback));
    } else {
      const allowed = TIMING.turn + m.timeBank;
      this.turnStart = this.sched.now() + delay;
      this.turnDeadline = this.turnStart + allowed;
      later(delay + allowed, () => {
        m.timeBank = 0;
        this.timeout(m, fallback);
      });
    }
  }

  /** Wessen Browser die Bots berechnet: der Gastgeber, sonst der verbundene Spieler, der am längsten am Tisch sitzt. */
  private pickHelper(): string | null {
    const seated = [...this.members.values()].filter((m) => m.connected && m.seat !== null);
    const host = seated.find((m) => m.id === this.hostId);
    if (host) return host.id;
    seated.sort((a, b) => a.joinedAt - b.joinedAt);
    return seated[0]?.id ?? null;
  }

  /** Sparsame Entscheidung des Servers, wenn kein Browser antwortet: dieselbe Strategie mit wenigen Simulationen. */
  private cheapDecision(job: BotJob): Action {
    try {
      return decide({ ...job.input, sims: this.options.fallbackSims ?? 30 }, this.rng).action;
    } catch (err) {
      console.error('Bot-Fehler', err);
      return job.fallback;
    }
  }

  /** Antwort eines Browsers auf eine Bot-Anfrage. Gilt nur vom angefragten Spieler und nur für die offene Anfrage. */
  botAction(id: string, jobId: unknown, action: unknown): void {
    const job = this.botJob;
    if (!job || job.id !== jobId || job.helper !== id || job.seq !== this.seq || job.answer) return;
    const a = action as Action;
    if (!a || typeof a !== 'object' || !['fold', 'check', 'call', 'bet', 'raise'].includes(a.type)) return;
    let answer: Action = a.type === 'bet' || a.type === 'raise' ? { type: a.type, amount: Number(a.amount) } : { type: a.type };
    try {
      applyAction(this.state!, answer); // nur Prüfung: der Zug muss nach den Regeln erlaubt sein
    } catch {
      answer = this.cheapDecision(job); // ungültige Antwort: der Server entscheidet selbst
    }
    job.answer = answer;
    if (!job.due) return;
    if (this.turnTimer) this.sched.clearTimeout(this.turnTimer);
    this.turnTimer = null;
    this.step(answer, job.fallback);
  }

  private timeout(m: MemberState, fallback: Action): void {
    m.timeouts++;
    if (m.timeouts >= 2) m.sittingOut = true;
    this.step(fallback, fallback);
  }

  private step(action: Action, fallback: Action): void {
    const before = this.state!;
    let result;
    try {
      result = applyAction(before, action);
    } catch (err) {
      console.error('Ungültige Aktion, weiche aus:', action, err);
      result = applyAction(before, fallback);
    }
    this.state = result.state;
    this.push(result.events, before);
  }

  /** Spielzug eines Menschen. Wirft einen Fehler mit deutschem Text, wenn er nicht erlaubt ist. */
  action(id: string, seq: unknown, action: unknown): void {
    const m = this.members.get(id);
    const state = this.state;
    if (!m || !state || m.seat === null) throw new TableError('Du sitzt nicht an diesem Tisch.');
    if (seq !== this.seq) return; // veralteter Zug, z. B. nach Ablauf der Bedenkzeit
    if (state.phase === 'handEnd' || state.toAct !== m.seat) throw new TableError('Du bist nicht am Zug.');
    const a = action as Action;
    if (!a || typeof a !== 'object' || !['fold', 'check', 'call', 'bet', 'raise'].includes(a.type)) throw new TableError('Unbekannter Spielzug.');
    const clean: Action = a.type === 'bet' || a.type === 'raise' ? { type: a.type, amount: Number(a.amount) } : { type: a.type };
    let result;
    try {
      result = applyAction(state, clean);
    } catch (err) {
      throw new TableError(err instanceof Error ? err.message : 'Ungültiger Spielzug.');
    }
    const used = this.sched.now() - this.turnStart;
    if (used > TIMING.turn) m.timeBank = Math.max(0, m.timeBank - (used - TIMING.turn));
    m.timeouts = 0;
    m.sittingOut = false;
    this.state = result.state;
    this.push(result.events, state);
  }

  rebuy(id: string): void {
    const m = this.members.get(id);
    if (!m || m.seat === null || !this.state) throw new TableError('Du sitzt nicht an diesem Tisch.');
    if (this.state.seats[m.seat].stack > 0) throw new TableError('Neu einkaufen geht erst, wenn du keine Chips mehr hast.');
    m.wantsRebuy = true;
    this.host.send(id, { type: 'info', message: 'Du bist zur nächsten Hand wieder dabei.' });
    if (this.waiting) this.beginHand();
  }

  sitIn(id: string): void {
    const m = this.members.get(id);
    if (!m) return;
    m.sittingOut = false;
    m.timeouts = 0;
    if (this.started) this.broadcastGame([]);
  }

  reaction(id: string, reaction: unknown): void {
    const m = this.members.get(id);
    if (!m || m.seat === null || !this.started) return;
    if (!Number.isInteger(reaction) || (reaction as number) < 0 || (reaction as number) >= REACTIONS.length) return;
    const now = this.sched.now();
    if (now - m.lastReaction < TIMING.reactionGap) return;
    m.lastReaction = now;
    for (const other of this.members.values()) {
      if (other.connected && other.seat !== null) this.host.send(other.id, { type: 'reaction', seat: m.seat, reaction: reaction as number });
    }
  }

  /** Chatnachricht an alle am Tisch (auch im Warteraum und an Wartende). */
  chat(id: string, raw: unknown): void {
    const m = this.members.get(id);
    if (!m || this.closed) return;
    // Zeilenumbrüche und Steuerzeichen werden zu Leerzeichen.
    // eslint-disable-next-line no-control-regex
    const text = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, CHAT_MAX_LENGTH) : '';
    if (!text) return;
    const now = this.sched.now();
    m.chatTimes = m.chatTimes.filter((t) => now - t < TIMING.chatWindow);
    if (m.chatTimes.length >= TIMING.chatBurst) throw new TableError('Nicht so schnell. Warte kurz, bevor du weiterschreibst.');
    m.chatTimes.push(now);
    const message: ChatMessage = { id: `${now.toString(36)}-${++this.chatCounter}`, from: id, label: m.label, text, time: now };
    this.chatLog = [...this.chatLog, message].slice(-CHAT_HISTORY);
    for (const other of this.members.values()) if (other.connected) this.host.send(other.id, { type: 'chat', message });
  }

  /** Löscht eine eigene Chatnachricht für alle. */
  chatDelete(id: string, messageId: unknown): void {
    const message = this.chatLog.find((x) => x.id === messageId);
    if (!message || message.from !== id) return;
    this.chatLog = this.chatLog.filter((x) => x !== message);
    for (const other of this.members.values()) if (other.connected) this.host.send(other.id, { type: 'chatDeleted', id: message.id });
  }

  private seatLabels(): (string | null)[] {
    return this.seatInfo.map((info, seat) => {
      if (info.kind === 'bot') {
        if (info.reservedFor) return `Bot · hält Platz frei`;
        return `Bot · ${info.profile.styleName}${(this.tilt[seat] ?? 0) >= TILT_SHOWN ? ' · auf Tilt' : ''}`;
      }
      const m = this.members.get(info.id);
      if (!m) return null;
      return !m.connected ? 'Verbindung weg' : m.sittingOut ? 'setzt aus' : null;
    });
  }

  private sendGame(m: MemberState, events: GameEvent[], snapshot: boolean): void {
    if (!this.state || m.seat === null || !m.connected) return;
    const update: GameUpdate = {
      seq: this.seq,
      events,
      view: getPlayerView(this.state, m.seat),
      seatLabels: this.seatLabels(),
      turnMs: this.turnDeadline !== null ? Math.max(0, this.turnDeadline - this.sched.now()) : null,
      snapshot,
      sittingOut: m.sittingOut,
    };
    this.host.send(m.id, { type: 'game', update });
  }

  private broadcastGame(events: GameEvent[]): void {
    for (const m of this.members.values()) this.sendGame(m, events, false);
  }

  // ---------- Für Tests ----------
  get debugState(): GameState | null {
    return this.state;
  }
  get debugSeats(): readonly SeatInfo[] {
    return this.seatInfo;
  }
}
