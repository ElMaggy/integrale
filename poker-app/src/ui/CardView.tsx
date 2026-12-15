import type { CSSProperties } from 'react';
import { RANK_CHARS, SUIT_SYMBOLS, rankOf, suitOf } from '../engine/cards';
import type { Card } from '../engine/types';

interface Props {
  card?: Card;
  /** Verdeckte Karte. */
  hidden?: boolean;
  small?: boolean;
  highlight?: boolean;
  dimmed?: boolean;
  /** Animation beim Erscheinen. */
  animation?: 'deal' | 'flip';
  /** Verzögerung der Animation in Millisekunden. */
  delay?: number;
}

export function CardView({ card, hidden, small, highlight, dimmed, animation, delay }: Props) {
  const cls = ['card', small && 'card-small', highlight && 'card-highlight', dimmed && 'card-dimmed', animation && `anim-${animation}`].filter(Boolean).join(' ');
  const style: CSSProperties | undefined = delay ? { animationDelay: `${delay}ms` } : undefined;
  if (hidden || card === undefined) return <span className={`${cls} card-back`} style={style} aria-label="verdeckte Karte" />;
  const rank = RANK_CHARS[rankOf(card)];
  const suit = suitOf(card);
  return (
    <span className={`${cls} suit-${suit}`} style={style}>
      <span className="card-rank">{rank === 'T' ? '10' : rank}</span>
      <span className="card-suit">{SUIT_SYMBOLS[suit]}</span>
    </span>
  );
}
