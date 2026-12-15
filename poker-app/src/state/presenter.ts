import type { GameEvent } from '../engine/types';
import { actionLabel, toLogEntries } from './eventText';
import type { LogEntry } from './eventText';

export type SoundName = 'card' | 'chips' | 'check' | 'fold' | 'turn' | 'win';

/** Eine Etappe der Darstellung: Ereignisse, die nach `delay` Millisekunden gemeinsam erscheinen. */
export interface PresentationStep {
  delay: number;
  events: GameEvent[];
}

/**
 * Gruppiert die Ereignisse eines Engine-Schritts in Etappen: jede neue Straße und das Ergebnis
 * erscheinen mit einer kurzen Pause. Solo, Online-Client und Server benutzen dieselbe Einteilung.
 */
export function planSteps(events: GameEvent[]): PresentationStep[] {
  const steps: PresentationStep[] = [{ delay: 0, events: [] }];
  let streets = 0;
  let resultStarted = false;
  for (const e of events) {
    if (e.type === 'streetDealt') {
      steps.push({ delay: streets > 0 ? 1200 : 550, events: [] });
      streets++;
    } else if ((e.type === 'showdown' || e.type === 'potAwarded' || e.type === 'uncalledReturned') && !resultStarted) {
      resultStarted = true;
      steps.push({ delay: streets > 0 ? 1300 : 450, events: [] });
    }
    steps[steps.length - 1].events.push(e);
  }
  return steps;
}

/** Gesamtdauer der Darstellung bei normalem Tempo. */
export const presentationTime = (events: GameEvent[]): number => planSteps(events).reduce((sum, s) => sum + s.delay, 0);

export interface PresentationState {
  lastActions: Record<number, string>;
  board: number;
  done: boolean;
}

/** Wendet eine Etappe auf den Anzeigezustand an und liefert Verlaufseinträge und den passenden Ton. */
export function applyStep(
  prev: PresentationState,
  events: GameEvent[],
  names: string[],
  me: number,
): PresentationState & { entries: LogEntry[]; sound: SoundName | null } {
  let lastActions = { ...prev.lastActions };
  let { board, done } = prev;
  const entries: LogEntry[] = [];
  let sound: SoundName | null = null;
  const setSound = (s: SoundName) => {
    if (sound !== 'win') sound = s;
  };
  for (const e of events) {
    switch (e.type) {
      case 'handStarted':
        lastActions = {};
        board = 0;
        done = false;
        break;
      case 'streetDealt':
        lastActions = {};
        board += e.cards.length;
        setSound('card');
        break;
      case 'handEnded':
        done = true;
        break;
      case 'blindPosted':
        lastActions[e.seat] = `${e.kind === 'small' ? 'SB' : 'BB'} ${e.amount}`;
        if (e.kind === 'big') setSound('chips');
        break;
      case 'holeCardsDealt':
        setSound('card');
        break;
      case 'action':
        lastActions[e.seat] = actionLabel(e);
        setSound(e.action === 'fold' ? 'fold' : e.action === 'check' ? 'check' : 'chips');
        break;
      case 'potAwarded':
        setSound(e.winners.some((w) => w.seat === me) ? 'win' : 'chips');
        break;
    }
    entries.push(...toLogEntries(e, names, me));
  }
  return { lastActions, board, done, entries, sound };
}
