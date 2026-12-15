import { cardToPretty } from '../engine/cards';
import type { Card, GameEvent } from '../engine/types';
import { dn, handName, t } from '../i18n';

const STREET_TEXT = { flop: 'Flop', turn: 'Turn', river: 'River' };

/** Verbform je nach Person: [du, er/sie] auf Deutsch, [you, he/she] auf Englisch. */
const verb = (name: string, de: [string, string], en: [string, string]) => (name === 'Du' ? t(de[0], en[0]) : t(de[1], en[1]));
const returned = (name: string, amount: number) => t(`${dn(name)} ${name === 'Du' ? 'erhältst' : 'erhält'} ${amount} zurück`, `${dn(name)} ${name === 'Du' ? 'get' : 'gets'} ${amount} back`);

/** Kurztext für die Sprechblase am Platz. */
export function actionLabel(e: Extract<GameEvent, { type: 'action' }>): string {
  if (e.action === 'fold') return 'Fold';
  if (e.action === 'check') return 'Check';
  if (e.allIn) return `All-in ${e.betTo}`;
  if (e.action === 'call') return `Call ${e.paid}`;
  return `${e.action === 'bet' ? 'Bet' : 'Raise'} ${e.betTo}`;
}

/** Zeile für den Hand-Verlauf, null für Ereignisse ohne Text. */
export function describeEvent(e: GameEvent, names: string[]): string | null {
  switch (e.type) {
    case 'handStarted':
      return `— Hand ${e.handNumber}, Button: ${dn(names[e.button])} —`;
    case 'blindPosted':
      return `${dn(names[e.seat])}: ${e.kind === 'small' ? 'Small' : 'Big'} Blind ${e.amount}`;
    case 'action':
      return `${dn(names[e.seat])}: ${actionLabel(e)}`;
    case 'streetDealt':
      return `${STREET_TEXT[e.street]}: ${e.cards.map(cardToPretty).join(' ')}`;
    case 'uncalledReturned':
      return returned(names[e.seat], e.amount);
    case 'showdown':
      return e.hands.map((h) => `${dn(names[h.seat])} ${verb(names[h.seat], ['zeigst', 'zeigt'], ['show', 'shows'])} ${h.cards.map(cardToPretty).join(' ')} (${handName(h.name)})`).join('\n');
    case 'potAwarded':
      return e.winners.map((w) => `${dn(names[w.seat])} ${verb(names[w.seat], ['gewinnst', 'gewinnt'], ['win', 'wins'])} ${w.amount}`).join(', ');
    default:
      return null;
  }
}

/** Strukturierter Eintrag für die Verlaufsanzeige am Tisch. */
export type LogEntry =
  | { kind: 'hand'; handNumber: number; button: string }
  | { kind: 'blind'; name: string; amount: number; small: boolean }
  | { kind: 'street'; street: 'flop' | 'turn' | 'river'; cards: Card[] }
  | { kind: 'action'; name: string; isHuman: boolean; action: 'fold' | 'check' | 'call' | 'bet' | 'raise'; label: string; allIn: boolean }
  | { kind: 'show'; name: string; isHuman: boolean; cards: Card[]; hand: string }
  | { kind: 'win'; name: string; isHuman: boolean; amount: number }
  | { kind: 'info'; text: string };

/** `names` = Anzeigename je Sitz, `me` = eigener Sitz (für Hervorhebungen). */
export function toLogEntries(e: GameEvent, names: string[], me: number): LogEntry[] {
  switch (e.type) {
    case 'handStarted':
      return [{ kind: 'hand', handNumber: e.handNumber, button: names[e.button] }];
    case 'blindPosted':
      return [{ kind: 'blind', name: names[e.seat], amount: e.amount, small: e.kind === 'small' }];
    case 'action':
      return [{ kind: 'action', name: names[e.seat], isHuman: e.seat === me, action: e.action, label: actionLabel(e), allIn: e.allIn }];
    case 'streetDealt':
      return [{ kind: 'street', street: e.street, cards: e.cards }];
    case 'uncalledReturned':
      return [{ kind: 'info', text: returned(names[e.seat], e.amount) }];
    case 'showdown':
      return e.hands.map((h) => ({ kind: 'show' as const, name: names[h.seat], isHuman: h.seat === me, cards: h.cards, hand: h.name }));
    case 'potAwarded':
      return e.winners.map((w) => ({ kind: 'win' as const, name: names[w.seat], isHuman: w.seat === me, amount: w.amount }));
    default:
      return [];
  }
}
