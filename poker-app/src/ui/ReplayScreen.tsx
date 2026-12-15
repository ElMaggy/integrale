import { useEffect, useMemo, useState } from 'react';
import { applyAction, getPlayerView, restoreTable, startHand } from '../engine';
import type { GameEvent, GameState, PlayerView } from '../engine';
import type { LogEntry } from '../state/eventText';
import { useGameStore } from '../state/gameStore';
import type { HandRecord } from '../state/persistence';
import { applyStep } from '../state/presenter';
import { Table } from './Table';
import { t } from '../i18n';

interface Frame {
  state: GameState;
  log: LogEntry[];
  lastActions: Record<number, string>;
}

/** Spielt die Hand aus Seed und Aktionen über die Engine nach und hält jeden Zwischenstand fest. */
function buildFrames(record: HandRecord, me: number): Frame[] {
  const names = record.players.map((p) => p.name);
  const frames: Frame[] = [];
  let pres = { lastActions: {} as Record<number, string>, board: 0, done: false };
  let log: LogEntry[] = [];
  const push = (state: GameState, events: GameEvent[]) => {
    const r = applyStep(pres, events, names, me);
    pres = { lastActions: r.lastActions, board: r.board, done: r.done };
    log = [...log, ...r.entries];
    frames.push({ state, log, lastActions: r.lastActions });
  };
  let step = startHand(restoreTable(record.config, record.players, record.button, record.handNumber - 1, record.positions), record.seed);
  push(step.state, step.events);
  for (const action of record.actions) {
    step = applyAction(step.state, action);
    push(step.state, step.events);
  }
  return frames;
}

export function ReplayScreen() {
  const record = useGameStore((s) => s.replayRecord);
  const navigate = useGameStore((s) => s.navigate);
  const [index, setIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [playing, setPlaying] = useState(false);

  const me = Math.max(0, record?.players.findIndex((p) => p.isHuman) ?? 0);
  const frames = useMemo(() => {
    if (!record) return null;
    try {
      return buildFrames(record, me);
    } catch (err) {
      console.error('Hand kann nicht nachgespielt werden', err);
      return null;
    }
  }, [record, me]);

  const last = frames ? frames.length - 1 : 0;
  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex((i) => Math.min(last, i + 1)), 1100);
    return () => clearTimeout(timer);
  }, [playing, index, last]);

  // Pfeiltasten blättern.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(last, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last]);

  if (!record || !frames) {
    return (
      <main className="page">
        <button className="btn btn-small btn-ghost" onClick={() => navigate('history')}>{t('← Zurück', '← Back')}</button>
        <h1>Replayer</h1>
        <p className="note">{t('Diese Hand kann nicht nachgespielt werden.', 'This hand cannot be replayed.')}</p>
      </main>
    );
  }

  const frame = frames[Math.min(index, last)];
  const base = getPlayerView(frame.state, me);
  // "Alle Karten zeigen": Die Hand liegt lokal vor, daher lassen sich die Bot-Karten aufdecken.
  const view: PlayerView = showAll
    ? { ...base, legal: null, seats: base.seats.map((s) => ({ ...s, holeCards: frame.state.seats[s.id].holeCards.length >= 2 ? [...frame.state.seats[s.id].holeCards] : s.holeCards })) }
    : { ...base, legal: null };

  const footer = (
    <div className="replay-bar">
      <div className="replay-buttons">
        <button className="btn btn-small" onClick={() => setIndex(0)} disabled={index === 0} aria-label={t('Zum Anfang', 'To the start')}>⏮</button>
        <button className="btn btn-small" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0}>◀ {t('Zurück', 'Back')}</button>
        <button className="btn btn-small btn-primary" onClick={() => (index >= last ? (setIndex(0), setPlaying(true)) : setPlaying(!playing))}>
          {playing ? 'Pause' : index >= last ? t('Von vorn', 'Restart') : t('Abspielen', 'Play')}
        </button>
        <button className="btn btn-small" onClick={() => setIndex(Math.min(last, index + 1))} disabled={index >= last}>{t('Weiter', 'Next')} ▶</button>
        <button className="btn btn-small" onClick={() => setIndex(last)} disabled={index >= last} aria-label={t('Zum Ende', 'To the end')}>⏭</button>
      </div>
      <input type="range" min={0} max={last} value={index} onChange={(e) => setIndex(Number(e.target.value))} aria-label={t('Position in der Hand', 'Position in the hand')} />
      <label className="replay-check">
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> {t('Alle Karten zeigen', 'Show all cards')}
      </label>
    </div>
  );

  return (
    <Table
      view={view}
      log={frame.log}
      lastActions={frame.lastActions}
      reveal={{ board: frame.state.board.length, done: frame.state.phase === 'handEnd' }}
      busy={false}
      seatLabels={[]}
      info={`Replayer · Hand ${record.handNumber} · ${t(`Schritt ${index + 1} von ${last + 1}`, `Step ${index + 1} of ${last + 1}`)} · Blinds ${record.config.smallBlind}/${record.config.bigBlind}`}
      footer={footer}
      leaveLabel={t('← Zum Hand-Verlauf', '← To the hand history')}
      onAct={() => {}}
      onLeave={() => navigate('history')}
    />
  );
}
