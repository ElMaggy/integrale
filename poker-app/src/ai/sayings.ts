import type { GameEvent } from '../engine/types';
import { TILT_LOSS_BB } from './tilt';

export type Occasion = 'win' | 'lose' | 'allIn' | 'tilt';

interface Saying {
  occasion: Occasion;
  de: string;
  en: string;
}

/** Sprüche der Bots. Die Position in der Liste ist die Nummer, die der Server verschickt: nur hinten anfügen. */
export const SAYINGS: Saying[] = [
  { occasion: 'win', de: 'Danke für die Chips!', en: 'Thanks for the chips!' },
  { occasion: 'win', de: 'So macht das Spaß.', en: 'Now that is fun.' },
  { occasion: 'win', de: 'Den nehme ich gern.', en: "I'll take that one." },
  { occasion: 'win', de: 'Läuft bei mir.', en: 'Running good.' },
  { occasion: 'win', de: 'Gut gespielt, oder?', en: 'Well played, right?' },
  { occasion: 'lose', de: 'Autsch.', en: 'Ouch.' },
  { occasion: 'lose', de: 'Das tat weh.', en: 'That hurt.' },
  { occasion: 'lose', de: 'Na toll.', en: 'Oh, great.' },
  { occasion: 'lose', de: 'Schöne Hand.', en: 'Nice hand.' },
  { occasion: 'lose', de: 'Das hole ich mir zurück.', en: "I'll win that back." },
  { occasion: 'allIn', de: 'Alles oder nichts!', en: 'All or nothing!' },
  { occasion: 'allIn', de: 'Ich gehe mit allem rein.', en: "I'm putting it all in." },
  { occasion: 'allIn', de: 'Traust du dich?', en: 'Do you dare?' },
  { occasion: 'allIn', de: 'Jetzt gilt es.', en: 'This is it.' },
  { occasion: 'tilt', de: 'Das gibt es doch nicht!', en: 'You have got to be kidding!' },
  { occasion: 'tilt', de: 'Jetzt reicht es mir.', en: "That's it, I've had enough." },
  { occasion: 'tilt', de: 'Immer ich!', en: 'Why always me!' },
  { occasion: 'tilt', de: 'Ab jetzt spiele ich jede Hand.', en: "I'm playing every hand from now on." },
];

export const sayingText = (id: number, lang: 'de' | 'en'): string | null => SAYINGS[id]?.[lang] ?? null;

/** Wahrscheinlichkeit, mit der ein Bot zu einem Anlass etwas sagt. */
const CHANCE = 0.4;

export interface SayingContext {
  bigBlind: number;
  isBot: (seat: number) => boolean;
  /** Bots, die in dieser Hand schon etwas gesagt haben (wird fortgeschrieben). */
  spoke: Set<number>;
  /** Bots mit großem Verlust in dieser Hand; `tilt` = der Tilt ist gerade sichtbar geworden. */
  losers?: { seat: number; tilt: boolean }[];
}

export interface SayingCue {
  seat: number;
  saying: number;
  /** true = erst zeigen, wenn das Ergebnis der Hand sichtbar ist. */
  atResult: boolean;
}

/** Sucht in den Ereignissen eines Spielschritts nach Anlässen; je Bot höchstens ein Spruch pro Hand. */
export function findSayings(events: GameEvent[], ctx: SayingContext, rng: () => number): SayingCue[] {
  const cues: SayingCue[] = [];
  const say = (seat: number, occasion: Occasion, atResult: boolean) => {
    if (!ctx.isBot(seat) || ctx.spoke.has(seat) || rng() >= CHANCE) return;
    const options = SAYINGS.map((s, id) => ({ s, id })).filter((x) => x.s.occasion === occasion);
    ctx.spoke.add(seat);
    cues.push({ seat, saying: options[Math.floor(rng() * options.length)].id, atResult });
  };
  for (const e of events) {
    if (e.type === 'handStarted') ctx.spoke.clear();
    else if (e.type === 'action' && e.allIn && (e.action === 'bet' || e.action === 'raise')) say(e.seat, 'allIn', false);
    else if (e.type === 'potAwarded') {
      for (const w of e.winners) if (w.amount >= TILT_LOSS_BB * ctx.bigBlind) say(w.seat, 'win', true);
    }
  }
  for (const l of ctx.losers ?? []) say(l.seat, l.tilt ? 'tilt' : 'lose', true);
  return cues;
}
