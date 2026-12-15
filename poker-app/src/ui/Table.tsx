import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type { ReactNode } from 'react';
import { bestCards, describeVariantHand, holeCount } from '../engine';
import type { Action, PlayerView, SeatView as SeatData } from '../engine';
import type { LogEntry } from '../state/eventText';
import { ActionBar } from './ActionBar';
import { CardView } from './CardView';
import { Chips } from './Chips';
import { LogPanel } from './LogPanel';
import { dn, handName, t } from '../i18n';

/** Alles, was die Tischansicht braucht. Solo- und Online-Modus liefern dieselbe Form. */
export interface TableProps {
  /** Spielersicht: enthält nur, was dieser Spieler sehen darf. */
  view: PlayerView;
  log: LogEntry[];
  /** Letzte Aktion je Sitz in der laufenden Setzrunde. */
  lastActions: Record<number, string>;
  /** Wie viele Board-Karten schon gezeigt werden und ob das Hand-Ende sichtbar ist. */
  reveal: { board: number; done: boolean };
  /** true, solange Karten ausgeteilt oder das Ergebnis aufgedeckt wird. */
  busy: boolean;
  /** Kleine Zeile unter dem Namen je Sitz (z. B. Spielstil eines Bots). */
  seatLabels: (string | null)[];
  /** Text in der Mitte der Kopfzeile. */
  info: string;
  /** Zusätzliche Bedienelemente rechts in der Kopfzeile. */
  tools?: ReactNode;
  /** Ende der Bedenkzeit des Spielers am Zug (Uhr dieses Browsers), nur online. */
  turnEndsAt?: number | null;
  /** Zusätzliche Sprechblase je Sitz, z. B. eine Kurzreaktion. */
  seatBubbles?: Record<number, string>;
  /** Hinweis über der Aktionsleiste, z. B. "Du setzt aus". */
  notice?: ReactNode;
  /** Ersetzt die Aktionsleiste, z. B. durch die Steuerung des Replayers oder ein Turnierergebnis. */
  footer?: ReactNode;
  /** Beschriftung des Knopfs oben links. */
  leaveLabel?: string;
  /** Im Trainingsmodus empfohlener Zug: der passende Knopf wird hervorgehoben. */
  recommend?: 'fold' | 'call' | 'raise';
  /** Eigener Inhalt für die Seitenleiste statt des Hand-Verlaufs (Pokerschule). */
  side?: ReactNode;
  /** Den Namen der eigenen Hand unter dem Tisch nicht anzeigen. */
  hideHandName?: boolean;

  onAct: (action: Action) => void;
  onNextHand?: () => void;
  onRebuy?: () => void;
  onLeave: () => void;
}

/** Position auf dem Oval in Prozent. `slot` 0 ist unten (der eigene Platz), weiter im Uhrzeigersinn. */
function seatPosition(slot: number, count: number): { left: string; top: string } {
  const angle = Math.PI / 2 + (slot * 2 * Math.PI) / count;
  return { left: `calc(50% + ${Math.cos(angle).toFixed(4)} * var(--seat-rx, 46%))`, top: `${50 + 44 * Math.sin(angle)}%` };
}
/** Position des Einsatzes: zwischen Platz und Tischmitte. */
function betPosition(slot: number, count: number): { left: string; top: string } {
  const angle = Math.PI / 2 + (slot * 2 * Math.PI) / count;
  return { left: `${50 + 29 * Math.cos(angle)}%`, top: `${50 + 25 * Math.sin(angle)}%` };
}

/** Farbton des Avatars: fest aus dem Namen abgeleitet. */
function avatarHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

interface Flight {
  id: number;
  from: { left: string; top: string };
  to: { left: string; top: string };
  delay: number;
}
const POT_SPOT = { left: '50%', top: '36%' };
let flightId = 0;

/**
 * Chip-Bewegungen: Am Ende einer Setzrunde wandern die Einsätze in den Pot,
 * am Ende der Hand wandert der Pot zu den Gewinnern.
 */
function useChipFlights(view: PlayerView, ended: boolean, winners: number[]): Flight[] {
  const [flights, setFlights] = useState<Flight[]>([]);
  const prev = useRef<{ hand: number; bets: number[]; ended: boolean }>({ hand: view.handNumber, bets: view.seats.map((s) => s.betThisStreet), ended });
  const bets = view.seats.map((s) => s.betThisStreet);
  const key = `${view.handNumber}|${bets.join(',')}|${ended}`;
  useEffect(() => {
    const before = prev.current;
    prev.current = { hand: view.handNumber, bets, ended };
    const count = view.seats.length;
    const slotOf = (seat: number) => (seat - view.seat + count) % count;
    const fresh: Flight[] = [];
    if (before.hand === view.handNumber) {
      bets.forEach((bet, seat) => {
        if (bet === 0 && before.bets[seat] > 0) fresh.push({ id: ++flightId, from: betPosition(slotOf(seat), count), to: POT_SPOT, delay: 0 });
      });
    }
    if (ended && !before.ended) {
      winners.forEach((seat, i) => fresh.push({ id: ++flightId, from: POT_SPOT, to: seatPosition(slotOf(seat), count), delay: i * 60 }));
    }
    if (fresh.length === 0) return;
    setFlights((list) => [...list, ...fresh]);
    const ids = new Set(fresh.map((f) => f.id));
    const timer = setTimeout(() => setFlights((list) => list.filter((f) => !ids.has(f.id))), 800);
    return () => clearTimeout(timer);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return flights;
}

/** Restliche Bedenkzeit in Sekunden, zählt herunter. */
function Countdown({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return <span className={`seat-timer${seconds <= 10 ? ' seat-timer-low' : ''}`}>{seconds} s</span>;
}

interface SeatProps {
  seat: SeatData;
  view: PlayerView;
  ended: boolean;
  /** Sitz am Zug (null während Karten ausgeteilt werden). */
  turn: number | null;
  winnings: number;
  highlight: Set<number>;
  lastAction: string | undefined;
  label: string | null;
  timerEndsAt: number | null;
  reaction: string | undefined;
}

function SeatView({ seat, view, ended, turn, winnings, highlight, lastAction, label, timerEndsAt, reaction }: SeatProps) {
  const isMe = seat.id === view.seat;
  const cards = seat.holeCards;
  const inHand = seat.status === 'active' || seat.status === 'allIn';
  // Solange das Ergebnis noch nicht gezeigt wird, den Gewinn noch nicht im Stack anzeigen.
  const stack = ended || view.phase !== 'handEnd' ? seat.stack : seat.stack - winnings;
  const classes = ['seat', turn === seat.id && 'seat-turn', seat.status === 'folded' && 'seat-folded', seat.status === 'out' && 'seat-out', ended && winnings > 0 && 'seat-winner']
    .filter(Boolean)
    .join(' ');
  const count = view.seats.length;
  const slot = (seat.id - view.seat + count) % count;
  const hasCards = view.phase !== 'waiting' && seat.status !== 'out' && (inHand || isMe);
  return (
    <>
      <div className={classes} style={seatPosition(slot, count)}>
        {reaction && <div key={reaction} className="bubble bubble-react">{reaction}</div>}
        <div className={`seat-cards${view.variant === 'omaha' ? ' seat-cards-4' : ''}`}>
          {hasCards &&
            Array.from({ length: holeCount(view.variant) }, (_, i) => i).map((i) => (
              <CardView
                key={`${view.handNumber}-${i}-${cards ? 'open' : 'back'}`}
                card={cards?.[i]}
                hidden={!cards}
                small={!isMe}
                highlight={!!cards && highlight.has(cards[i])}
                dimmed={highlight.size > 0 && !!cards && !highlight.has(cards[i])}
                animation={cards && !isMe ? 'flip' : 'deal'}
                delay={cards && !isMe ? i * 80 : slot * 60 + i * 200}
              />
            ))}
        </div>
        <div className="seat-plate">
          <div className="seat-name">
            <span className="avatar" style={{ background: `hsl(${avatarHue(seat.name)} 55% 42%)` }} aria-hidden="true">{dn(seat.name).charAt(0).toUpperCase()}</span>
            {dn(seat.name)}
            {view.button === seat.id && <span className="dealer" title={t('Dealer-Button', 'Dealer button')}>D</span>}
          </div>
          {label && <div className="seat-style">{label}</div>}
          <div className="seat-stack">
            {inHand && stack === 0 && !ended ? 'All-in' : stack}
            {timerEndsAt !== null && turn === seat.id && <Countdown endsAt={timerEndsAt} />}
          </div>
        </div>
        {ended && winnings > 0 ? (
          <div className="bubble bubble-win">+{winnings}</div>
        ) : lastAction && !ended ? (
          <div key={lastAction} className="bubble">{lastAction}</div>
        ) : null}
      </div>
      {seat.betThisStreet > 0 && (
        <div key={seat.betThisStreet} className="bet" style={betPosition(slot, count)}>
          <Chips amount={seat.betThisStreet} />
          <span className="bet-amount">{seat.betThisStreet}</span>
        </div>
      )}
    </>
  );
}

export function Table({ view, log, lastActions, reveal, busy, seatLabels, info, tools, turnEndsAt = null, seatBubbles, notice, footer, leaveLabel = t('← Tisch verlassen', '← Leave table'), recommend, side, hideHandName, onAct, onNextHand, onRebuy, onLeave }: TableProps) {
  const me = view.seats[view.seat];
  const ended = view.phase === 'handEnd' && reveal.done;
  const board = view.board.slice(0, reveal.board);
  const wonPot = view.lastResult?.reduce((sum, p) => sum + p.amount, 0) ?? 0;
  const pot = view.phase === 'handEnd' ? wonPot : view.pot;
  // Als Chips in der Mitte liegt nur, was schon eingesammelt ist; die laufenden Einsätze liegen vor den Spielern.
  const collected = pot - view.seats.reduce((sum, s) => sum + s.betThisStreet, 0);

  const winnings = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of view.lastResult ?? []) for (const w of p.winners) map.set(w.seat, (map.get(w.seat) ?? 0) + w.amount);
    return map;
  }, [view.lastResult]);

  // Am Showdown die fünf Gewinnerkarten hervorheben.
  const highlight = useMemo(() => {
    const set = new Set<number>();
    if (ended && view.revealed.length > 0 && view.lastResult) {
      for (const w of view.lastResult[0].winners) {
        const cards = view.seats[w.seat].holeCards;
        if (cards && view.board.length >= 3) for (const c of bestCards(view.variant, cards, view.board)) set.add(c);
      }
    }
    return set;
  }, [ended, view]);

  const myHand = view.holeCards.length >= 2 && board.length >= 3 && me.status !== 'out' ? handName(describeVariantHand(view.variant, view.holeCards, board)) : null;

  let banner: string | null = null;
  if (ended && view.lastResult) {
    const ids = [...winnings.keys()];
    const names = ids.map((id) => dn(view.seats[id].name));
    const isYou = ids[0] === view.seat && view.seats[ids[0]].name === 'Du';
    const verb = ids.length > 1 ? t('teilen sich', 'split') : isYou ? t('gewinnst', 'win') : t('gewinnt', 'wins');
    const winnerCards = view.seats[view.lastResult[0].winners[0].seat].holeCards;
    const withHand = view.revealed.length > 0 && winnerCards && view.board.length >= 3 ? ` ${t('mit', 'with')} ${handName(describeVariantHand(view.variant, winnerCards, view.board))}` : '';
    banner = `${names.join(t(' und ', ' and '))} ${verb} ${wonPot}${withHand}`;
  }
  const flights = useChipFlights(view, ended, [...winnings.keys()]);

  return (
    <div className="layout">
      <header className="topbar">
        <button className="btn btn-small btn-ghost" onClick={onLeave}>{leaveLabel}</button>
        <span className="topbar-info">{info}</span>
        <span className="topbar-tools">{tools}</span>
      </header>

      <div className="table-area">
        <div className="table-wrap">
          <div className="felt">
            <div className="pot-line">
              {!banner && <Chips amount={collected} className="pot-chips" maxStacks={5} maxHigh={6} />}
              <div key={banner ?? 'pot'} className={`pot${banner ? ' pot-banner' : ''}`}>{banner ?? `Pot ${pot}`}</div>
            </div>
            <div className="board">
              {[0, 1, 2, 3, 4].map((i) =>
                board[i] !== undefined ? (
                  <CardView key={`${view.handNumber}-${i}`} card={board[i]} highlight={highlight.has(board[i])} dimmed={highlight.size > 0 && !highlight.has(board[i])} animation="flip" delay={i < 3 ? i * 120 : 0} />
                ) : (
                  <span key={i} className="card card-empty" />
                ),
              )}
            </div>
            {ended && view.lastResult && view.lastResult.length > 1 && (
              <div className="sidepots">
                {view.lastResult.map((p, i) => (
                  <span key={i}>
                    {i === 0 ? t('Hauptpot', 'Main pot') : `Side Pot ${i}`} {p.amount}: {p.winners.map((w) => dn(view.seats[w.seat].name)).join(', ')}
                  </span>
                ))}
              </div>
            )}
          </div>
          {view.seats.map((s) => (
            <SeatView
              key={s.id}
              seat={s}
              view={view}
              ended={ended}
              turn={busy ? null : view.toAct}
              winnings={winnings.get(s.id) ?? 0}
              highlight={highlight}
              lastAction={lastActions[s.id]}
              label={seatLabels[s.id] ?? null}
              timerEndsAt={turnEndsAt}
              reaction={seatBubbles?.[s.id]}
            />
          ))}
          {flights.map((f) => (
            <span
              key={f.id}
              className="chip chip-fly"
              style={{ '--fx': f.from.left, '--fy': f.from.top, '--tx': f.to.left, '--ty': f.to.top, animationDelay: `${f.delay}ms` } as React.CSSProperties}
            />
          ))}
        </div>
        <div className="myhand">{(!hideHandName && myHand) || "\u00a0"}</div>
        {notice}
        {footer ?? <ActionBar view={view} ended={ended} busy={busy} recommend={recommend} onAct={onAct} onNextHand={onNextHand} onRebuy={onRebuy} />}
      </div>

      {side ?? <LogPanel log={log} />}
    </div>
  );
}
