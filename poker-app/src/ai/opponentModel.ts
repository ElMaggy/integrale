import type { GameEvent, GameState } from '../engine/types';

/** Beobachtete Statistik eines Spielers. Enthält nur, was jeder am Tisch sehen kann. */
export interface PlayerStats {
  hands: number;
  /** Hände mit freiwilligem Einsatz vor dem Flop. */
  vpip: number;
  /** Hände mit Erhöhung vor dem Flop. */
  pfr: number;
  /** Nach dem Flop: wie oft stand ein Einsatz offen, und wie oft wurde darauf gefoldet. */
  facedBet: number;
  foldedToBet: number;
  bets: number;
  calls: number;
}

export const emptyStats = (): PlayerStats => ({ hands: 0, vpip: 0, pfr: 0, facedBet: 0, foldedToBet: 0, bets: 0, calls: 0 });

interface HandFlags {
  vpip: boolean;
  pfr: boolean;
}

/** Führt die Statistik aller Sitze anhand der Ereignisse fort. `before` ist der Zustand vor dem Schritt. */
export function updateStats(stats: PlayerStats[], flags: HandFlags[], before: GameState | null, events: GameEvent[]): void {
  let postflop = before ? before.phase !== 'preflop' : false;
  let owed = before && before.toAct !== null ? before.currentBet > before.seats[before.toAct].betThisStreet : false;
  for (const e of events) {
    if (e.type === 'handStarted') {
      postflop = false;
      for (let i = 0; i < flags.length; i++) flags[i] = { vpip: false, pfr: false };
    } else if (e.type === 'holeCardsDealt') {
      for (const seat of e.seats) stats[seat].hands++;
    } else if (e.type === 'streetDealt') {
      postflop = true;
    } else if (e.type === 'action') {
      const st = stats[e.seat];
      const fl = flags[e.seat];
      const aggressive = e.action === 'bet' || e.action === 'raise';
      if (!postflop) {
        if ((e.action === 'call' || aggressive) && !fl.vpip) {
          fl.vpip = true;
          st.vpip++;
        }
        if (aggressive && !fl.pfr) {
          fl.pfr = true;
          st.pfr++;
        }
      } else {
        if (owed) {
          st.facedBet++;
          if (e.action === 'fold') st.foldedToBet++;
        }
        if (aggressive) st.bets++;
        if (e.action === 'call') st.calls++;
      }
      owed = false; // Folgeaktionen im selben Schritt gibt es nicht.
    }
  }
}
