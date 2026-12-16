// Reine Spiellogik für Baccara (Punto Banco), ohne DOM.
// 8 Decks, feste Regeln für die dritte Karte, Bank zahlt 1:1 abzüglich 5 % Kommission.
import { shuffle } from './rng.js?v=mxq2mo1s';

export const DECKS = 8;
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const RESHUFFLE_BELOW = 16; // Schnittkarte: neu mischen, wenn weniger übrig sind

export const BET_TYPES = {
  spieler: { label: 'Spieler', payout: 1 },
  bank: { label: 'Bank', payout: 0.95 },
  unentschieden: { label: 'Unentschieden', payout: 8 },
  spielerPaar: { label: 'Spieler-Paar', payout: 11 },
  bankPaar: { label: 'Bank-Paar', payout: 11 },
};

export function cardPoints(card) {
  if (card.rank === 'A') return 1;
  const n = Number(card.rank);
  return Number.isNaN(n) || n === 10 ? 0 : n;
}

export function total(cards) {
  return cards.reduce((s, c) => s + cardPoints(c), 0) % 10;
}

/** Zieht die Bank eine dritte Karte? p3 = Punktwert der dritten Spielerkarte oder null. */
export function bankerDraws(bankTotal, p3) {
  if (p3 === null) return bankTotal <= 5;
  switch (bankTotal) {
    case 0: case 1: case 2: return true;
    case 3: return p3 !== 8;
    case 4: return p3 >= 2 && p3 <= 7;
    case 5: return p3 >= 4 && p3 <= 7;
    case 6: return p3 === 6 || p3 === 7;
    default: return false;
  }
}

export function newShoe(shuffleFn = shuffle) {
  const shoe = [];
  for (let d = 0; d < DECKS; d++) for (const s of SUITS) for (const r of RANKS) shoe.push({ rank: r, suit: s });
  return shuffleFn(shoe);
}

export class Baccara {
  constructor({ shuffleFn = shuffle, shoe = null } = {}) {
    this.shuffleFn = shuffleFn;
    this.shoe = shoe || newShoe(shuffleFn);
    this.reshuffled = false;
  }

  draw() {
    return this.shoe.pop();
  }

  /** Spielt eine komplette Runde. Gibt Karten in Zieh-Reihenfolge und Ergebnis zurück. */
  play() {
    this.reshuffled = false;
    if (this.shoe.length < RESHUFFLE_BELOW) {
      this.shoe = newShoe(this.shuffleFn);
      this.reshuffled = true;
    }
    const spieler = [];
    const bank = [];
    const order = []; // [{to: 'spieler'|'bank', card}]
    const give = (to) => {
      const card = this.draw();
      (to === 'spieler' ? spieler : bank).push(card);
      order.push({ to, card });
      return card;
    };
    give('spieler'); give('bank'); give('spieler'); give('bank');

    const natural = total(spieler) >= 8 || total(bank) >= 8;
    if (!natural) {
      let p3 = null;
      if (total(spieler) <= 5) p3 = cardPoints(give('spieler'));
      if (bankerDraws(total(bank), p3)) give('bank');
    }

    const ps = total(spieler);
    const bs = total(bank);
    const winner = ps > bs ? 'spieler' : bs > ps ? 'bank' : 'unentschieden';
    return {
      spieler, bank, order, natural, winner,
      spielerPunkte: ps,
      bankPunkte: bs,
      spielerPaar: spieler[0].rank === spieler[1].rank,
      bankPaar: bank[0].rank === bank[1].rank,
    };
  }
}

/** Rückzahlung (inkl. Einsatz) für alle Einsätze. bets: { typ: betrag } */
export function settle(bets, r) {
  const lines = [];
  let back = 0;
  for (const [type, amount] of Object.entries(bets)) {
    if (!amount || !BET_TYPES[type]) continue;
    let b = 0;
    if (type === 'spieler' || type === 'bank') {
      if (r.winner === type) b = amount + Math.floor(amount * BET_TYPES[type].payout);
      else if (r.winner === 'unentschieden') b = amount; // bei Unentschieden zurück
    } else if (type === 'unentschieden') {
      if (r.winner === 'unentschieden') b = amount * 9;
    } else if (type === 'spielerPaar') {
      if (r.spielerPaar) b = amount * 12;
    } else if (type === 'bankPaar') {
      if (r.bankPaar) b = amount * 12;
    }
    lines.push({ type, amount, back: b });
    back += b;
  }
  return { back, lines };
}
