// Reine Spiellogik für Blackjack (ohne DOM), damit sie testbar ist.
// Regeln: 6 Decks, Dealer steht auf allen 17 (auch Soft 17), Blackjack zahlt 3:2,
// Dealer schaut bei Ass oder Zehn nach Blackjack, Verdoppeln auf zwei beliebigen Karten,
// Teilen bis zu 4 Hände, geteilte Asse bekommen je nur eine Karte,
// Verdoppeln nach Teilen erlaubt, Versicherung zahlt 2:1.
import { shuffle } from './rng.js?v=mxrese5a';

export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const DECKS = 6;
const RESHUFFLE_AT = 0.25; // neu mischen, wenn weniger als 25 % übrig
const MAX_HANDS = 4;

export function cardValue(card) {
  if (card.rank === 'A') return 11;
  if (['J', 'Q', 'K'].includes(card.rank)) return 10;
  return Number(card.rank);
}

export function handValue(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardValue(c);
    if (c.rank === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

export function newShoe(shuffleFn = shuffle) {
  const shoe = [];
  for (let d = 0; d < DECKS; d++) for (const s of SUITS) for (const r of RANKS) shoe.push({ rank: r, suit: s });
  return shuffleFn(shoe);
}

export class Blackjack {
  constructor({ shuffleFn = shuffle, shoe = null } = {}) {
    this.shuffleFn = shuffleFn;
    this.shoe = shoe || newShoe(shuffleFn);
    this.shoeSize = this.shoe.length;
    this.phase = 'betting';
    this.hands = [];
    this.dealer = [];
    this.active = 0;
    this.insuranceBet = 0;
    this.result = null;
    this.reshuffled = false;
  }

  draw() {
    if (!this.shoe.length) this.shoe = newShoe(this.shuffleFn);
    return this.shoe.pop();
  }

  get dealerUp() {
    return this.dealer[0];
  }

  get activeHand() {
    return this.hands[this.active];
  }

  isBlackjack(hand) {
    return hand.cards.length === 2 && !hand.split && handValue(hand.cards).total === 21;
  }

  /** Neue Runde. Gibt zurück, welcher Betrag vom Guthaben abgezogen werden muss. */
  deal(bet) {
    if (this.phase !== 'betting' && this.phase !== 'done') throw new Error('Runde läuft noch');
    this.reshuffled = false;
    if (this.shoe.length < this.shoeSize * RESHUFFLE_AT) {
      this.shoe = newShoe(this.shuffleFn);
      this.reshuffled = true;
    }
    this.hands = [{ cards: [], bet, doubled: false, split: false, splitAces: false, done: false }];
    this.dealer = [];
    this.active = 0;
    this.insuranceBet = 0;
    this.result = null;
    // Reihenfolge wie am Tisch: Spieler, Dealer, Spieler, Dealer (verdeckt)
    this.hands[0].cards.push(this.draw());
    this.dealer.push(this.draw());
    this.hands[0].cards.push(this.draw());
    this.dealer.push(this.draw());

    if (this.dealerUp.rank === 'A') {
      this.phase = 'insurance';
    } else {
      this.afterInsurance();
    }
    return bet;
  }

  maxInsurance() {
    return Math.floor(this.hands[0].bet / 2);
  }

  /** Versicherung annehmen (true) oder ablehnen. Gibt den zusätzlichen Einsatz zurück. */
  insurance(take) {
    if (this.phase !== 'insurance') throw new Error('Keine Versicherung möglich');
    this.insuranceBet = take ? this.maxInsurance() : 0;
    this.afterInsurance();
    return this.insuranceBet;
  }

  afterInsurance() {
    const up = cardValue(this.dealerUp);
    const dealerBJ = handValue(this.dealer).total === 21;
    if ((up === 11 || up === 10) && dealerBJ) {
      this.finish();
      return;
    }
    if (this.isBlackjack(this.hands[0])) {
      this.finish();
      return;
    }
    this.phase = 'player';
  }

  canHit() {
    return this.phase === 'player' && !this.activeHand.done;
  }

  canDouble() {
    const h = this.activeHand;
    return this.phase === 'player' && h.cards.length === 2 && !h.splitAces;
  }

  canSplit() {
    const h = this.activeHand;
    return (
      this.phase === 'player' &&
      h.cards.length === 2 &&
      this.hands.length < MAX_HANDS &&
      cardValue(h.cards[0]) === cardValue(h.cards[1]) &&
      !h.splitAces
    );
  }

  hit() {
    if (!this.canHit()) throw new Error('Ziehen nicht möglich');
    const h = this.activeHand;
    h.cards.push(this.draw());
    if (handValue(h.cards).total >= 21) this.nextHand();
  }

  stand() {
    if (this.phase !== 'player') throw new Error('Nicht am Zug');
    this.nextHand();
  }

  /** Verdoppeln. Gibt den zusätzlichen Einsatz zurück. */
  double() {
    if (!this.canDouble()) throw new Error('Verdoppeln nicht möglich');
    const h = this.activeHand;
    const extra = h.bet;
    h.bet *= 2;
    h.doubled = true;
    h.cards.push(this.draw());
    this.nextHand();
    return extra;
  }

  /** Teilen. Gibt den zusätzlichen Einsatz zurück. */
  split() {
    if (!this.canSplit()) throw new Error('Teilen nicht möglich');
    const h = this.activeHand;
    const aces = h.cards[0].rank === 'A';
    const second = { cards: [h.cards.pop()], bet: h.bet, doubled: false, split: true, splitAces: aces, done: false };
    h.split = true;
    h.splitAces = aces;
    h.cards.push(this.draw());
    second.cards.push(this.draw());
    this.hands.splice(this.active + 1, 0, second);
    if (aces) {
      // Geteilte Asse: je eine Karte, dann automatisch stehen
      h.done = true;
      second.done = true;
      this.nextHand();
    } else if (handValue(h.cards).total === 21) {
      this.nextHand();
    }
    return second.bet;
  }

  nextHand() {
    this.activeHand.done = true;
    while (this.active < this.hands.length && this.hands[this.active].done) this.active++;
    if (this.active >= this.hands.length) {
      this.active = this.hands.length - 1;
      this.dealerPlay();
    } else if (handValue(this.activeHand.cards).total === 21) {
      this.nextHand();
    }
  }

  dealerPlay() {
    this.phase = 'dealer';
    const allBust = this.hands.every((h) => handValue(h.cards).total > 21);
    if (!allBust) {
      while (handValue(this.dealer).total < 17) this.dealer.push(this.draw());
    }
    this.finish();
  }

  finish() {
    this.phase = 'done';
    const d = handValue(this.dealer).total;
    const dealerBJ = this.dealer.length === 2 && d === 21;
    let total = 0;
    const outcomes = this.hands.map((h) => {
      const p = handValue(h.cards).total;
      let outcome;
      let back;
      if (this.isBlackjack(h) && !dealerBJ) {
        outcome = 'blackjack';
        back = h.bet + Math.floor(h.bet * 1.5);
      } else if (p > 21) {
        outcome = 'bust';
        back = 0;
      } else if (dealerBJ) {
        outcome = this.isBlackjack(h) ? 'push' : 'lose';
        back = this.isBlackjack(h) ? h.bet : 0;
      } else if (d > 21 || p > d) {
        outcome = 'win';
        back = h.bet * 2;
      } else if (p === d) {
        outcome = 'push';
        back = h.bet;
      } else {
        outcome = 'lose';
        back = 0;
      }
      total += back;
      return { outcome, back, bet: h.bet };
    });
    const insuranceBack = this.insuranceBet && dealerBJ ? this.insuranceBet * 3 : 0;
    total += insuranceBack;
    this.result = { outcomes, insuranceBack, total, dealerBJ };
    return this.result;
  }
}
