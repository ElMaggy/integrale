import { useEffect, useMemo, useRef } from 'react';
import { RANK_CHARS, SUIT_SYMBOLS, rankOf, suitOf } from '../engine/cards';
import type { Card } from '../engine/types';
import type { LogEntry } from '../state/eventText';
import { dn, handName, t } from '../i18n';

function MiniCards({ cards }: { cards: Card[] }) {
  return (
    <span className="mini-cards">
      {cards.map((c) => {
        const r = RANK_CHARS[rankOf(c)];
        return (
          <span key={c} className={`mini-card suit-${suitOf(c)}`}>
            {r === 'T' ? '10' : r}
            {SUIT_SYMBOLS[suitOf(c)]}
          </span>
        );
      })}
    </span>
  );
}

interface Section {
  title: string;
  cards: Card[];
  entries: LogEntry[];
}
interface Hand {
  handNumber: number | null;
  button: string;
  blinds: Extract<LogEntry, { kind: 'blind' }>[];
  sections: Section[];
  wins: Extract<LogEntry, { kind: 'win' }>[];
}

const STREET_TITLE = { flop: 'Flop', turn: 'Turn', river: 'River' };

/** Gliedert die Einträge in Hände und Setzrunden. */
function groupHands(log: LogEntry[]): Hand[] {
  const hands: Hand[] = [];
  const fresh = (handNumber: number | null, button: string): Hand => ({ handNumber, button, blinds: [], sections: [{ title: t('Vor dem Flop', 'Preflop'), cards: [], entries: [] }], wins: [] });
  let board: Card[] = [];
  for (const e of log) {
    if (e.kind === 'hand' || hands.length === 0) {
      hands.push(e.kind === 'hand' ? fresh(e.handNumber, e.button) : fresh(null, ''));
      board = [];
      if (e.kind === 'hand') continue;
    }
    const hand = hands[hands.length - 1];
    if (e.kind === 'blind') hand.blinds.push(e);
    else if (e.kind === 'street') {
      board = [...board, ...e.cards];
      hand.sections.push({ title: STREET_TITLE[e.street], cards: board, entries: [] });
    } else if (e.kind === 'show') {
      const last = hand.sections[hand.sections.length - 1];
      if (last.title !== 'Showdown') hand.sections.push({ title: 'Showdown', cards: [], entries: [e] });
      else last.entries.push(e);
    } else if (e.kind === 'win') hand.wins.push(e);
    else hand.sections[hand.sections.length - 1].entries.push(e);
  }
  return hands;
}

function Entry({ e }: { e: LogEntry }) {
  switch (e.kind) {
    case 'action':
      return (
        <div className={`log-row${e.isHuman ? ' log-me' : ''}`}>
          <span className="log-name">{dn(e.name)}</span>
          <span className={`log-act act-${e.allIn ? 'allin' : e.action}`}>{e.label}</span>
        </div>
      );
    case 'show':
      return (
        <div className={`log-row log-show${e.isHuman ? ' log-me' : ''}`}>
          <span className="log-name">{dn(e.name)}</span>
          <span>
            <MiniCards cards={e.cards} />
            <span className="log-handname">{handName(e.hand)}</span>
          </span>
        </div>
      );
    case 'info':
      return <div className="log-info">{e.text}</div>;
    default:
      return null;
  }
}

function winText(hand: Hand): string {
  return hand.wins.map((w) => `${dn(w.name)} +${w.amount}`).join(', ');
}

function HandBody({ hand }: { hand: Hand }) {
  return (
    <>
      {hand.blinds.length > 0 && (
        <div className="log-blinds">
          Button: {dn(hand.button)} · Blinds: {hand.blinds.map((b) => `${dn(b.name)} ${b.amount}`).join(' / ')}
        </div>
      )}
      {hand.sections
        .filter((s) => s.entries.length > 0 || s.cards.length > 0)
        .map((s, i) => (
          <section key={i} className="log-section">
            <h4>
              {s.title}
              {s.cards.length > 0 && <MiniCards cards={s.cards} />}
            </h4>
            {s.entries.map((e, j) => (
              <Entry key={j} e={e} />
            ))}
          </section>
        ))}
      {hand.wins.length > 0 && (
        <div className={`log-result${hand.wins.some((w) => w.isHuman) ? ' log-result-me' : ''}`}>
          {hand.wins.map((w, i) => (
            <div key={i}>
              {dn(w.name)} {w.isHuman && w.name === 'Du' ? t('gewinnst', 'win') : t('gewinnt', 'wins')} <strong>{w.amount}</strong>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function LogPanel({ log }: { log: LogEntry[] }) {
  const hands = useMemo(() => groupHands(log), [log]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [log.length]);

  const current = hands[hands.length - 1];
  const earlier = hands.slice(0, -1).slice(-30);

  return (
    <aside className="log" aria-label={t('Hand-Verlauf', 'Hand history')}>
      <div className="log-title">{t('Hand-Verlauf', 'Hand history')}</div>
      <div className="log-scroll" ref={ref} aria-live="polite">
        {earlier.map((h, i) => (
          <details key={h.handNumber ?? `x${i}`} className="log-old">
            <summary>
              <span>Hand {h.handNumber}</span>
              <span className="log-old-result">{winText(h)}</span>
            </summary>
            <HandBody hand={h} />
          </details>
        ))}
        {current && (
          <div className="log-current">
            {current.handNumber !== null && <div className="log-current-head">Hand {current.handNumber}</div>}
            <HandBody hand={current} />
          </div>
        )}
      </div>
    </aside>
  );
}
