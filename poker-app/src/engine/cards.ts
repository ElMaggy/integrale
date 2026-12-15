import type { Card } from './types';
import { createRng } from './rng';

export const RANK_CHARS = '23456789TJQKA';
export const SUIT_CHARS = 'cdhs'; // Kreuz, Karo, Herz, Pik
export const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'];

export const rankOf = (card: Card): number => card >> 2;
export const suitOf = (card: Card): number => card & 3;
export const makeCard = (rank: number, suit: number): Card => (rank << 2) | suit;

/** "As" -> Karte. Rang 2-9, T, J, Q, K, A; Farbe c, d, h, s. */
export function parseCard(text: string): Card {
  const rank = RANK_CHARS.indexOf(text[0].toUpperCase());
  const suit = SUIT_CHARS.indexOf(text[1].toLowerCase());
  if (text.length !== 2 || rank < 0 || suit < 0) throw new Error(`Ungültige Karte: ${text}`);
  return makeCard(rank, suit);
}

export const parseCards = (text: string): Card[] =>
  text.trim().split(/\s+/).filter(Boolean).map(parseCard);

export const cardToString = (card: Card): string => RANK_CHARS[rankOf(card)] + SUIT_CHARS[suitOf(card)];
export const cardToPretty = (card: Card): string => {
  const r = RANK_CHARS[rankOf(card)];
  return (r === 'T' ? '10' : r) + SUIT_SYMBOLS[suitOf(card)];
};

export function freshDeck(): Card[] {
  return Array.from({ length: 52 }, (_, i) => i);
}

/** Fisher-Yates-Mischen mit vorgegebenem Seed. */
export function shuffledDeck(seed: number, deck: Card[] = freshDeck()): Card[] {
  const rng = createRng(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}
