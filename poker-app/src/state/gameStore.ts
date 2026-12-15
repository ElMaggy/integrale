import { create } from 'zustand';
import { applyAction, canStartHand, createGame, evaluate, getLegalActions, getPlayerView, randomSeed, restoreTable, startHand } from '../engine';
import type { Action, GameEvent, GameState, Variant } from '../engine';
import { requestDecision } from '../ai/client';
import { emptyStats, updateStats } from '../ai/opponentModel';
import type { PlayerStats } from '../ai/opponentModel';
import { BOT_NAMES, lineup, makeProfile } from '../ai/profiles';
import { findSayings, sayingText } from '../ai/sayings';
import type { SayingCue } from '../ai/sayings';
import { TILT_SHOWN, applyTilt, isBigLoss, nextTilt } from '../ai/tilt';
import { getLang, t } from '../i18n';
import { DAILY_REWARD, award } from './achievements';
import type { HandFacts } from './achievements';
import { HandCategory, categoryOf } from '../engine/evaluator';
import type { BotProfile, Difficulty } from '../ai/profiles';
import { describeEvent } from './eventText';
import { applyStep, planSteps } from './presenter';
import type { LogEntry } from './eventText';
import { SPEED_FACTOR, useSettings } from './settingsStore';
import { REFILL_BELOW, START_BANKROLL, loadHistory, loadProfile, loadSession, saveHistory, saveProfile, saveSession } from './persistence';
import type { HandRecord, Profile, SessionData } from './persistence';
import { onWalletChange } from './wallet';
import { playSound } from '../ui/sound';
import { SNG_ENTRY, SNG_STACK, blindLevel, prizeFor } from './tournament';
import type { TournamentResult } from './tournament';

export interface GameOptions {
  opponents: number;
  difficulty: Difficulty;
  bigBlind: number;
  /** Startstack in Big Blinds. */
  buyInBB: number;
  /** 'cash' = Cash Game (Standard), 'sng' = Sit & Go-Turnier. */
  mode?: 'cash' | 'sng';
  /** Spielvariante im Cash Game; fehlt = Texas Hold'em. Das Turnier spielt immer Hold'em. */
  variant?: Variant;
}

interface GameStore {
  screen: 'start' | 'table' | 'rules' | 'settings' | 'history' | 'online' | 'legal' | 'stats' | 'replay' | 'school';
  /** Ergebnis eines beendeten Turniers, solange der Tisch noch offen ist. */
  tournamentResult: TournamentResult | null;
  /** Hand, die im Replayer gezeigt wird. */
  replayRecord: HandRecord | null;
  openReplay: (record: HandRecord) => void;
  /** Pausiert ein laufendes Solo-Spiel (Stand der letzten Hand bleibt gespeichert) und wechselt die Ansicht. */
  suspend: (screen: 'online') => void;
  profile: Profile;
  /** Gespeicherter Tisch, an dem weitergespielt werden kann. */
  savedSession: SessionData | null;
  resume: () => void;
  refillBankroll: () => void;
  /** Liest Profil und Speicherstand neu ein (nach Import oder Zurücksetzen). */
  reload: () => void;
  /** Was vom Spielzustand schon gezeigt wird: Anzahl Board-Karten und ob das Hand-Ende sichtbar ist. */
  reveal: { board: number; done: boolean };
  /** true, solange Karten ausgeteilt oder das Ergebnis aufgedeckt wird. */
  busy: boolean;
  navigate: (screen: 'start' | 'rules' | 'settings' | 'history' | 'online' | 'legal' | 'stats' | 'school') => void;
  /** Pokerschule: Belohnung gutschreiben und Zahl der abgeschlossenen Kapitel für die Erfolge festhalten. */
  schoolReward: (chips: number, chaptersDone: number) => void;
  game: GameState | null;
  options: GameOptions;
  log: LogEntry[];
  /** Letzte Aktion je Sitz in der laufenden Setzrunde. */
  lastActions: Record<number, string>;
  /** Bot-Profil je Sitz (null für den Menschen). */
  profiles: (BotProfile | null)[];
  /** Tilt-Wert je Sitz (0 bis 1). */
  tilt: number[];
  /** Meldungen über neue Erfolge und die geschaffte Tagesaufgabe, kurz am Tisch gezeigt. */
  toasts: { id: number; title: string; text: string }[];
  /** Spruch eines Bots je Sitz, kurz als Sprechblase gezeigt. */
  bubbles: Record<number, string>;
  startGame: (options: GameOptions) => void;
  nextHand: () => void;
  act: (action: Action) => void;
  rebuy: () => void;
  leave: () => void;
}

const HUMAN = 0;
let botTimer: ReturnType<typeof setTimeout> | null = null;
/** Zähler gegen veraltete Bot-Antworten (z. B. nach Verlassen des Tisches). */
let generation = 0;
let stats: PlayerStats[] = [];
let handFlags: { vpip: boolean; pfr: boolean }[] = [];
/** Mitschrift der laufenden Hand für den Hand-Verlauf. */
let record: HandRecord | null = null;
/** Setz- und Call-Aktionen des Menschen in der laufenden Hand (für die Statistik). */
let handBets = 0;
let handCalls = 0;
/** Vergleichszahl der eigenen Hand am Showdown der laufenden Hand (null = kein Showdown). */
let handScore: number | null = null;
/** Stacks zu Beginn der laufenden Hand (für den Tilt der Bots). */
let handStacks: number[] = [];
let toastId = 0;
/** Bots, die in der laufenden Hand schon etwas gesagt haben. */
const spoke = new Set<number>();
const wait = (ms: number) => new Promise<void>((resolve) => (botTimer = setTimeout(resolve, ms)));

export const useGameStore = create<GameStore>((set, get) => {
  const speed = () => SPEED_FACTOR[useSettings.getState().speed];

  const setProfile = (profile: Profile) => {
    saveProfile(profile);
    set({ profile });
  };

  const storeSession = (state: GameState) => {
    const session: SessionData = {
      options: get().options,
      seats: state.seats.map((s) => ({ name: s.name, stack: s.stack, isHuman: s.isHuman })),
      styles: get().profiles.map((p) => p?.style ?? null),
      button: state.button,
      handsPlayed: state.handNumber,
      stats,
      positions: { sbPosition: state.sbPosition, bigBlindSeat: state.bigBlindSeat },
    };
    saveSession(session);
    set({ savedSession: session });
  };

  const isTournament = () => get().options.mode === 'sng';

  /** Hand abgeschlossen: Verlauf, Profil und Speicherstand aktualisieren. */
  /** Erfolge und Tagesaufgabe auswerten, Profil speichern und Neues kurz am Tisch melden. */
  const applyAward = (facts: HandFacts | null) => {
    const result = award(get().profile, facts);
    setProfile(result.profile);
    const fresh = result.unlocked.map((a) => ({ id: ++toastId, title: t('Erfolg freigeschaltet', 'Achievement unlocked'), text: `${a.title} – ${a.text}` }));
    if (result.dailyCompleted) fresh.push({ id: ++toastId, title: t('Tagesaufgabe geschafft', 'Daily challenge completed'), text: t(`+${DAILY_REWARD} Chips für die Bankroll`, `+${DAILY_REWARD} chips for your bankroll`) });
    if (fresh.length === 0) return;
    set({ toasts: [...get().toasts, ...fresh] });
    const ids = new Set(fresh.map((x) => x.id));
    setTimeout(() => set({ toasts: get().toasts.filter((x) => !ids.has(x.id)) }), 6000);
  };

  const finishRecord = (state: GameState) => {
    const rec = record!;
    record = null;
    const human = state.seats[HUMAN];
    const tournament = isTournament();
    rec.humanCards = [...human.holeCards];
    rec.board = [...state.board];
    rec.humanNet = human.stack - rec.players[HUMAN].stack;
    rec.tournament = tournament;
    saveHistory([...loadHistory(), rec]);
    const variant = state.config.variant ?? 'holdem';
    if (human.holeCards.length >= 2) {
      const p = get().profile;
      const won = (state.lastResult ?? []).reduce((sum, pot) => sum + pot.winners.filter((w) => w.seat === HUMAN).reduce((a, w) => a + w.amount, 0), 0);
      const showdown = state.revealed.includes(HUMAN);
      setProfile({
        ...p,
        handsPlayed: p.handsPlayed + 1,
        handsWon: p.handsWon + (rec.humanNet > 0 ? 1 : 0),
        netBB: p.netBB + (tournament ? 0 : rec.humanNet / state.config.bigBlind),
        biggestPot: tournament ? p.biggestPot : Math.max(p.biggestPot, won),
        tracked: p.tracked + 1,
        vpip: p.vpip + (handFlags[HUMAN]?.vpip ? 1 : 0),
        pfr: p.pfr + (handFlags[HUMAN]?.pfr ? 1 : 0),
        bets: p.bets + handBets,
        calls: p.calls + handCalls,
        showdowns: p.showdowns + (showdown ? 1 : 0),
        showdownsWon: p.showdownsWon + (showdown && won > 0 ? 1 : 0),
        bestHand: showdown && handScore !== null && variant !== 'shortdeck' ? Math.max(p.bestHand, handScore) : p.bestHand,
      });
      const facts: HandFacts = {
        net: rec.humanNet,
        won,
        bigBlind: state.config.bigBlind,
        showdown,
        winningScore: showdown && won > 0 ? handScore : null,
        allInWon: won > 0 && human.totalBet >= rec.players[HUMAN].stack,
        bluffWon: won > 0 && !showdown && handBets > 0 && state.board.length >= 3 && variant === 'holdem' && categoryOf(evaluate([...human.holeCards, ...state.board])) === HandCategory.HighCard,
        variant,
        tournament,
      };
      applyAward(facts);
    }

    // Turnier: Ende, wenn der Mensch keine Chips mehr hat oder als Einziger übrig ist.
    if (tournament) {
      const alive = state.seats.filter((s) => s.stack > 0).length;
      if (human.stack === 0 || alive === 1) {
        const players = state.seats.length;
        const place = human.stack === 0 ? alive + 1 : 1;
        const prize = prizeFor(place, players);
        const p = get().profile;
        setProfile({
          ...p,
          bankroll: p.bankroll + prize,
          tournaments: p.tournaments + 1,
          tournamentWins: p.tournamentWins + (place === 1 ? 1 : 0),
          tournamentPlaces: [...p.tournamentPlaces, [place, players] as [number, number]].slice(-50),
          tournamentCashes: p.tournamentCashes + (prize > 0 ? 1 : 0),
        });
        applyAward(null);
        saveSession(null);
        set({ savedSession: null, tournamentResult: { place, players, prize, hands: state.handNumber } });
        return;
      }
    }
    storeSession(state);
  };

  /**
   * Übernimmt einen Engine-Schritt in den Store. Der Zustand gilt sofort, gezeigt wird er in Etappen:
   * jede neue Straße und das Ergebnis erscheinen mit einer kurzen Pause (Ereignis-Warteschlange).
   */
  const commit = (state: GameState, events: GameEvent[], before: GameState | null) => {
    updateStats(stats, handFlags, before, events);
    const names = state.seats.map((s) => s.name);
    const gen = ++generation;
    for (const e of events) {
      if (e.type === 'handStarted') handScore = null;
      else if (e.type === 'showdown') handScore = e.hands.find((h) => h.seat === HUMAN)?.score ?? null;
    }

    if (record) {
      for (const e of events) {
        const text = describeEvent(e, names);
        if (text) record.lines.push(...text.split('\n'));
      }
      if (state.phase === 'handEnd') finishRecord(state);
    }

    // Tilt: nach jeder Hand klingt er ab, ein großer Verlust facht ihn an.
    let losers: { seat: number; tilt: boolean }[] = [];
    if (state.phase === 'handEnd' && handStacks.length === state.seats.length) {
      const before = get().tilt;
      const tilt = state.seats.map((seat, i) => {
        const profile = get().profiles[i];
        if (!profile) return 0;
        const big = isBigLoss(handStacks[i] - seat.stack, handStacks[i], state.config.bigBlind);
        const next = nextTilt(before[i] ?? 0, profile.tilt, big);
        if (big) losers.push({ seat: i, tilt: next >= TILT_SHOWN && (before[i] ?? 0) < TILT_SHOWN });
        return next;
      });
      handStacks = [];
      set({ tilt });
    }
    const cues = useSettings.getState().botChat
      ? findSayings(events, { bigBlind: state.config.bigBlind, isBot: (i) => !state.seats[i].isHuman, spoke, losers }, Math.random)
      : [];
    const showCues = (list: SayingCue[]) => {
      for (const cue of list) {
        const text = sayingText(cue.saying, getLang());
        if (!text) continue;
        set({ bubbles: { ...get().bubbles, [cue.seat]: text } });
        setTimeout(() => {
          if (get().bubbles[cue.seat] !== text) return;
          const rest = { ...get().bubbles };
          delete rest[cue.seat];
          set({ bubbles: rest });
        }, 3500);
      }
    };

    const steps = planSteps(events);
    const applyStepEvents = (stepEvents: GameEvent[]) => {
      const r = applyStep({ lastActions: get().lastActions, ...get().reveal }, stepEvents, names, HUMAN);
      set({ lastActions: r.lastActions, log: [...get().log, ...r.entries].slice(-600), reveal: { board: r.board, done: r.done } });
      if (r.sound) playSound(r.sound);
    };

    set({ game: state, busy: steps.length > 1 });
    applyStepEvents(steps[0].events);
    showCues(cues.filter((c) => !c.atResult));
    const finish = () => {
      set({ busy: false });
      showCues(cues.filter((c) => c.atResult));
      const g = get().game!;
      if (g.toAct !== null && g.seats[g.toAct].isHuman) playSound('turn');
      scheduleBot();
      if (g.phase === 'handEnd' && useSettings.getState().autoNextHand && g.seats[HUMAN].stack > 0 && !get().tournamentResult) {
        botTimer = setTimeout(() => gen === generation && get().nextHand(), 600 + 2600 * speed());
      }
    };
    const run = async () => {
      for (const step of steps.slice(1)) {
        await wait(step.delay * speed());
        if (gen !== generation) return;
        applyStepEvents(step.events);
      }
      finish();
    };
    if (steps.length === 1) finish();
    else void run();
  };

  const scheduleBot = () => {
    if (botTimer) clearTimeout(botTimer);
    botTimer = null;
    const game = get().game;
    if (!game || get().busy || game.toAct === null || game.seats[game.toAct].isHuman) return;
    const seat = game.toAct;
    const gen = generation;
    const legal = getLegalActions(game)!;
    const fallback: Action = legal.canCheck ? { type: 'check' } : { type: 'fold' };
    const started = performance.now();
    requestDecision({ view: getPlayerView(game, seat), legal, profile: applyTilt(get().profiles[seat]!, get().tilt[seat] ?? 0), stats })
      .catch((err) => {
        console.error('Bot-Fehler', err);
        return { action: fallback, difficulty: 0 };
      })
      .then(async (decision) => {
        // Denkpause: 0,6 bis 2,5 Sekunden, bei knappen Entscheidungen länger.
        const think = 150 + (450 + decision.difficulty * 1300 + Math.random() * 600) * speed();
        await wait(Math.max(0, think - (performance.now() - started)));
        if (gen !== generation || get().game !== game) return;
        let step;
        let applied = decision.action;
        try {
          step = applyAction(game, decision.action);
        } catch (err) {
          console.error('Ungültige Bot-Aktion', decision.action, err);
          applied = fallback;
          step = applyAction(game, fallback);
        }
        record?.actions.push(applied);
        commit(step.state, step.events, game);
      });
  };

  return {
    screen: 'start',
    reveal: { board: 0, done: false },
    busy: false,
    navigate: (screen) => set({ screen }),
    schoolReward: (chips, chaptersDone) => {
      const p = get().profile;
      setProfile({ ...p, bankroll: p.bankroll + chips, schoolChapters: Math.max(p.schoolChapters, chaptersDone) });
      applyAward(null);
    },
    suspend: (screen) => {
      if (botTimer) clearTimeout(botTimer);
      botTimer = null;
      generation++;
      record = null;
      set({ screen, game: null, log: [], lastActions: {}, profiles: [], tilt: [], bubbles: {}, busy: false, reveal: { board: 0, done: false } });
    },
    profile: loadProfile(),
    savedSession: loadSession(),
    reload: () => set({ profile: loadProfile(), savedSession: loadSession() }),
    refillBankroll: () => {
      const p = get().profile;
      if (p.bankroll < REFILL_BELOW) setProfile({ ...p, bankroll: START_BANKROLL, refills: p.refills + 1 });
    },

    resume: () => {
      const session = get().savedSession;
      if (!session) return;
      const level = blindLevel(session.handsPlayed);
      const game = restoreTable(
        session.options.mode === 'sng' ? { smallBlind: level.smallBlind, bigBlind: level.bigBlind, deadButton: true } : { smallBlind: session.options.bigBlind / 2, bigBlind: session.options.bigBlind, variant: session.options.variant ?? 'holdem' },
        session.seats,
        session.button,
        session.handsPlayed,
        session.positions,
      );
      stats = session.stats.map((st) => ({ ...emptyStats(), ...st }));
      handFlags = session.seats.map(() => ({ vpip: false, pfr: false }));
      generation++;
      record = null;
      const profiles = session.styles.map((style) => (style ? makeProfile(style, session.options.difficulty) : null));
      set({ screen: 'table', options: session.options, game: { ...game, phase: 'handEnd' }, log: [], lastActions: {}, profiles, tilt: profiles.map(() => 0), bubbles: {}, busy: false, reveal: { board: 0, done: true }, tournamentResult: null });
      if (game.seats[HUMAN].stack > 0) get().nextHand();
    },
    tournamentResult: null,
    replayRecord: null,
    openReplay: (replayRecord) => set({ replayRecord, screen: 'replay' }),
    game: null,
    options: { opponents: 5, difficulty: 'medium', bigBlind: 10, buyInBB: 50 },
    log: [],
    lastActions: {},
    profiles: [],
    tilt: [],
    toasts: [],
    bubbles: {},

    startGame: (options) => {
      const sng = options.mode === 'sng';
      const stack = sng ? SNG_STACK : options.bigBlind * options.buyInBB;
      const cost = sng ? SNG_ENTRY : stack;
      // Chips eines noch gespeicherten Cash-Game-Tisches zuerst zurück in die Bankroll.
      const saved = get().savedSession;
      const old = saved && saved.options.mode !== 'sng' ? (saved.seats.find((x) => x.isHuman)?.stack ?? 0) : 0;
      if (get().profile.bankroll + old < cost) return;
      setProfile({ ...get().profile, bankroll: get().profile.bankroll + old - cost });
      record = null;
      const bots = lineup(options.difficulty, options.opponents);
      const players = [{ name: 'Du', stack, isHuman: true }, ...bots.map((_, i) => ({ name: BOT_NAMES[i], stack, isHuman: false }))];
      stats = players.map(emptyStats);
      handFlags = players.map(() => ({ vpip: false, pfr: false }));
      generation++;
      const first = blindLevel(0);
      const config = sng ? { smallBlind: first.smallBlind, bigBlind: first.bigBlind, deadButton: true } : { smallBlind: options.bigBlind / 2, bigBlind: options.bigBlind, variant: options.variant ?? 'holdem' };
      const game = createGame(config, players, Math.floor(Math.random() * players.length));
      set({ screen: 'table', options, game, log: [], lastActions: {}, profiles: [null, ...bots], tilt: players.map(() => 0), bubbles: {}, busy: false, reveal: { board: 0, done: false }, tournamentResult: null });
      storeSession(game);
      get().nextHand();
    },

    nextHand: () => {
      const prev = get().game;
      if (!prev || get().busy || get().tournamentResult || (prev.phase !== 'waiting' && prev.phase !== 'handEnd')) return;
      if (botTimer) clearTimeout(botTimer);
      const game = structuredClone(prev);
      const extra: string[] = [];
      if (isTournament()) {
        // Turnier: kein Nachkaufen, die Blinds steigen alle zehn Hände.
        const level = blindLevel(game.handNumber);
        if (level.bigBlind !== game.config.bigBlind) extra.push(t(`Stufe ${level.level}: Die Blinds steigen auf ${level.smallBlind}/${level.bigBlind}`, `Level ${level.level}: blinds go up to ${level.smallBlind}/${level.bigBlind}`));
        game.config = { smallBlind: level.smallBlind, bigBlind: level.bigBlind, deadButton: true };
      } else {
        // Cash Game: pleitegegangene Bots werden durch einen neuen Spieler mit vollem Stack ersetzt.
        const stack = get().options.bigBlind * get().options.buyInBB;
        for (const s of game.seats) {
          if (!s.isHuman && s.stack === 0) {
            s.stack = stack;
            extra.push(t(`${s.name} kauft sich neu ein (${stack})`, `${s.name} rebuys (${stack})`));
          }
        }
      }
      handBets = 0;
      handCalls = 0;
      if (!canStartHand(game) || game.seats[HUMAN].stack === 0) return;
      handStacks = game.seats.map((x) => x.stack);
      if (extra.length) set({ log: [...get().log, ...extra.map((text) => ({ kind: 'info' as const, text }))] });
      const seed = randomSeed();
      record = {
        handNumber: game.handNumber + 1,
        time: Date.now(),
        seed,
        config: game.config,
        button: game.button,
        positions: { sbPosition: game.sbPosition, bigBlindSeat: game.bigBlindSeat },
        players: game.seats.map((s) => ({ name: s.name, stack: s.stack, isHuman: s.isHuman })),
        actions: [],
        lines: [],
        humanCards: [],
        board: [],
        humanNet: 0,
      };
      const step = startHand(game, seed);
      commit(step.state, step.events, null);
    },

    act: (action) => {
      const game = get().game;
      if (!game || get().busy || game.toAct !== HUMAN) return;
      const step = applyAction(game, action);
      record?.actions.push(action);
      if (action.type === 'bet' || action.type === 'raise') handBets++;
      if (action.type === 'call') handCalls++;
      commit(step.state, step.events, game);
    },

    rebuy: () => {
      const prev = get().game;
      if (!prev || isTournament() || prev.phase !== 'handEnd' || prev.seats[HUMAN].stack > 0) return;
      const game = structuredClone(prev);
      const buyIn = get().options.bigBlind * get().options.buyInBB;
      let p = get().profile;
      const lines: string[] = [];
      if (p.bankroll < buyIn && p.bankroll < REFILL_BELOW) {
        // Kostenloses Auffüllen wie überall bei integrale (unter 100 Chips auf 1.000).
        p = { ...p, bankroll: START_BANKROLL, refills: p.refills + 1 };
        lines.push(t('Dein Guthaben wurde kostenlos aufgefüllt', 'Your balance was refilled for free'));
      }
      if (p.bankroll < buyIn) {
        set({ log: [...get().log, { kind: 'info' as const, text: t(`Für den Neueinkauf (${buyIn}) reicht dein Guthaben nicht`, `Your balance is too low to rebuy (${buyIn})`) }] });
        return;
      }
      setProfile({ ...p, bankroll: p.bankroll - buyIn });
      game.seats[HUMAN].stack = buyIn;
      lines.push(t(`Du kaufst dich neu ein (${buyIn})`, `You rebuy (${buyIn})`));
      set({ game, log: [...get().log, ...lines.map((text) => ({ kind: 'info' as const, text }))] });
      storeSession(game);
    },

    leave: () => {
      if (botTimer) clearTimeout(botTimer);
      botTimer = null;
      generation++;
      // Chips vom Tisch zurück in die Bankroll. Eine laufende Hand wird annulliert.
      const game = get().game;
      if (game && !isTournament()) {
        const chips = record ? record.players[HUMAN].stack : game.seats[HUMAN].stack;
        setProfile({ ...get().profile, bankroll: get().profile.bankroll + chips });
      }
      record = null;
      saveSession(null);
      set({ savedSession: null });
      set({ screen: 'start', game: null, log: [], lastActions: {}, profiles: [], tilt: [], bubbles: {}, busy: false, reveal: { board: 0, done: false }, tournamentResult: null });
    },
  };
});

// Guthaben wurde außerhalb von Poker geändert (Kopfzeile "Auffüllen", anderes Spiel im zweiten Tab):
// Bankroll im Speicher nachziehen, damit beim nächsten Speichern nichts überschrieben wird.
onWalletChange((n) => {
  const p = useGameStore.getState().profile;
  if (p.bankroll !== n) useGameStore.setState({ profile: { ...p, bankroll: n } });
});
