import { HandCategory, categoryOf, kickersOf } from '../engine/evaluator';
import { t } from '../i18n';
import type { Profile } from './persistence';

/** Was in einer abgeschlossenen Solo-Hand aus Sicht des Menschen passiert ist. */
export interface HandFacts {
  /** Gewinn oder Verlust der Hand in Chips. */
  net: number;
  /** Aus den Pots erhaltene Chips. */
  won: number;
  bigBlind: number;
  showdown: boolean;
  /** Vergleichszahl der eigenen Hand, wenn am Showdown gewonnen wurde; sonst null. */
  winningScore: number | null;
  /** Mit allen Chips in der Mitte gewonnen. */
  allInWon: boolean;
  /** Ohne Showdown gewonnen, selbst gesetzt und nichts als High Card gehalten. */
  bluffWon: boolean;
  variant: 'holdem' | 'shortdeck' | 'omaha';
  tournament: boolean;
}

type Group = 'milestones' | 'hands' | 'moves' | 'tournament';

export interface Achievement {
  id: string;
  group: Group;
  title: string;
  text: string;
  /** Erreicht? `facts` ist null, wenn nur der Profilstand geprüft wird (z. B. nach einem Turnier). */
  done: (p: Profile, facts: HandFacts | null) => boolean;
  /** Fortschritt als [Stand, Ziel] bei Zähl-Erfolgen. */
  progress?: (p: Profile) => [number, number];
}

const count = (id: string, group: Group, title: string, text: string, value: (p: Profile) => number, goal: number): Achievement => ({
  id, group, title, text,
  done: (p) => value(p) >= goal,
  progress: (p) => [Math.min(value(p), goal), goal],
});
const hand = (id: string, title: string, text: string, test: (score: number) => boolean): Achievement => ({
  id, group: 'hands', title, text,
  done: (_p, f) => f !== null && f.winningScore !== null && f.variant !== 'shortdeck' && test(f.winningScore),
});
const move = (id: string, title: string, text: string, test: (f: HandFacts, p: Profile) => boolean): Achievement => ({
  id, group: 'moves', title, text,
  done: (p, f) => f !== null && test(f, p),
});

/** Alle Erfolge. Die Texte werden beim Aufruf in der gewählten Sprache erzeugt. */
export const achievements = (): Achievement[] => [
  count('hands10', 'milestones', t('Erste Schritte', 'First steps'), t('Spiele 10 Hände', 'Play 10 hands'), (p) => p.handsPlayed, 10),
  count('hands100', 'milestones', t('Stammgast', 'Regular'), t('Spiele 100 Hände', 'Play 100 hands'), (p) => p.handsPlayed, 100),
  count('hands1000', 'milestones', t('Dauerbrenner', 'Grinder'), t('Spiele 1.000 Hände', 'Play 1,000 hands'), (p) => p.handsPlayed, 1000),
  count('wins10', 'milestones', t('Auf den Geschmack gekommen', 'Getting a taste'), t('Gewinne 10 Hände', 'Win 10 hands'), (p) => p.handsWon, 10),
  count('wins100', 'milestones', t('Gewinnertyp', 'Winner'), t('Gewinne 100 Hände', 'Win 100 hands'), (p) => p.handsWon, 100),
  count('wins500', 'milestones', t('Tischchef', 'Table captain'), t('Gewinne 500 Hände', 'Win 500 hands'), (p) => p.handsWon, 500),
  count('bank25k', 'milestones', t('Gut gepolstert', 'Well padded'), t('Erreiche eine Bankroll von 25.000 Chips', 'Reach a bankroll of 25,000 chips'), (p) => p.bankroll, 25000),
  count('bank100k', 'milestones', t('High Roller', 'High roller'), t('Erreiche eine Bankroll von 100.000 Chips', 'Reach a bankroll of 100,000 chips'), (p) => p.bankroll, 100000),
  count('daily1', 'milestones', t('Tagesform', 'Daily form'), t('Schaffe eine tägliche Herausforderung', 'Complete a daily challenge'), (p) => p.dailyDone, 1),
  count('daily7', 'milestones', t('Eine Woche am Ball', 'A week on the ball'), t('Schaffe 7 tägliche Herausforderungen', 'Complete 7 daily challenges'), (p) => p.dailyDone, 7),

  hand('straight', t('Schnurgerade', 'Straight shooter'), t('Gewinne einen Showdown mit einer Straße', 'Win a showdown with a straight'), (s) => categoryOf(s) === HandCategory.Straight),
  hand('flush', t('Farbenfroh', 'Colourful'), t('Gewinne einen Showdown mit einem Flush', 'Win a showdown with a flush'), (s) => categoryOf(s) === HandCategory.Flush),
  hand('fullhouse', t('Volles Haus', 'Full house'), t('Gewinne einen Showdown mit einem Full House', 'Win a showdown with a full house'), (s) => categoryOf(s) === HandCategory.FullHouse),
  hand('quads', t('Vier gewinnt', 'Four of a kind'), t('Gewinne einen Showdown mit einem Vierling', 'Win a showdown with four of a kind'), (s) => categoryOf(s) === HandCategory.Quads),
  hand('straightflush', t('Seltenheitswert', 'Rare sight'), t('Gewinne einen Showdown mit einem Straight Flush', 'Win a showdown with a straight flush'), (s) => categoryOf(s) === HandCategory.StraightFlush),
  hand('royal', t('Königlich', 'Royalty'), t('Gewinne einen Showdown mit einem Royal Flush', 'Win a showdown with a royal flush'), (s) => categoryOf(s) === HandCategory.StraightFlush && kickersOf(s)[0] === 12),

  move('allin', t('Alles riskiert', 'All on the line'), t('Gewinne eine Hand, in der du All-in warst', 'Win a hand in which you were all-in'), (f) => f.allInWon),
  move('bluff', t('Pokerface', 'Poker face'), t('Gewinne ohne Showdown mit nichts als High Card, nachdem du gesetzt hast', 'Win without a showdown holding nothing but high card after betting'), (f) => f.bluffWon),
  move('bigpot', t('Dicker Fisch', 'Big fish'), t('Gewinne einen Pot ab 100 Big Blinds', 'Win a pot of 100 big blinds or more'), (f) => !f.tournament && f.won >= 100 * f.bigBlind),
  move('streak5', t('Lauf', 'On a roll'), t('Gewinne 5 Hände in Folge', 'Win 5 hands in a row'), (_f, p) => p.streak >= 5),
  move('shortdeck', t('Kurz und gut', 'Short and sweet'), t('Gewinne eine Hand im Short Deck', 'Win a hand of Short Deck'), (f) => f.variant === 'shortdeck' && f.net > 0),
  move('omaha', t('Vier Karten, ein Plan', 'Four cards, one plan'), t('Gewinne eine Hand im Omaha', 'Win a hand of Omaha'), (f) => f.variant === 'omaha' && f.net > 0),

  count('school1', 'milestones', t('Erstes Zeugnis', 'First report card'), t('Schließe ein Kapitel der Pokerschule ab', 'Complete a chapter of the poker school'), (p) => p.schoolChapters, 1),
  count('schoolAll', 'milestones', t('Schulabschluss', 'Graduation'), t('Schließe alle 6 Kapitel der Pokerschule ab', 'Complete all 6 chapters of the poker school'), (p) => p.schoolChapters, 6),

  count('sng1', 'tournament', t('Turnierluft', 'Tournament air'), t('Spiele ein Sit & Go zu Ende', 'Finish a Sit & Go'), (p) => p.tournaments, 1),
  { id: 'sngcash', group: 'tournament', title: t('Im Geld', 'In the money'), text: t('Erreiche in einem Sit & Go einen Preisplatz', 'Reach a paid place in a Sit & Go'), done: (p) => p.tournamentCashes >= 1 },
  count('sngwin', 'tournament', t('Turniersieger', 'Tournament winner'), t('Gewinne ein Sit & Go', 'Win a Sit & Go'), (p) => p.tournamentWins, 1),
  count('sngwin5', 'tournament', t('Serienmeister', 'Serial champion'), t('Gewinne 5 Sit & Gos', 'Win 5 Sit & Gos'), (p) => p.tournamentWins, 5),
];

export const groupName = (g: Group): string =>
  ({ milestones: t('Meilensteine', 'Milestones'), hands: t('Hände', 'Hands'), moves: t('Spielzüge', 'Moves'), tournament: t('Turnier', 'Tournament') })[g];
export const GROUPS: Group[] = ['milestones', 'hands', 'moves', 'tournament'];

// ---------- Tägliche Herausforderung ----------

export const DAILY_REWARD = 100;

interface Daily {
  id: string;
  goal: number;
  text: string;
  /** Fortschritt, den eine Hand bringt. */
  step: (f: HandFacts) => number;
}

const dailies = (): Daily[] => [
  { id: 'wins', goal: 5, text: t('Gewinne 5 Hände', 'Win 5 hands'), step: (f) => (f.net > 0 ? 1 : 0) },
  { id: 'play', goal: 25, text: t('Spiele 25 Hände', 'Play 25 hands'), step: () => 1 },
  { id: 'showdowns', goal: 3, text: t('Gewinne 3 Showdowns', 'Win 3 showdowns'), step: (f) => (f.winningScore !== null ? 1 : 0) },
  { id: 'bigpot', goal: 1, text: t('Gewinne einen Pot ab 40 Big Blinds', 'Win a pot of 40 big blinds or more'), step: (f) => (f.won >= 40 * f.bigBlind ? 1 : 0) },
  { id: 'twopair', goal: 2, text: t('Gewinne 2 Showdowns mit zwei Paaren oder besser', 'Win 2 showdowns with two pair or better'), step: (f) => (f.winningScore !== null && categoryOf(f.winningScore) >= HandCategory.TwoPair ? 1 : 0) },
  { id: 'noshow', goal: 4, text: t('Gewinne 4 Hände ohne Showdown', 'Win 4 hands without a showdown'), step: (f) => (f.net > 0 && !f.showdown ? 1 : 0) },
];

/** Datum als JJJJ-MM-TT in Ortszeit. */
export function dayKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Die Aufgabe eines Tages: fest aus dem Datum abgeleitet, für alle gleich. */
export function dailyFor(day: string): Daily {
  let h = 0;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
  const list = dailies();
  return list[h % list.length];
}

/** Stand der heutigen Aufgabe (ein Stand von gestern zählt nicht mehr). */
export function dailyState(p: Profile, day = dayKey()): { text: string; progress: number; goal: number; done: boolean } {
  const task = dailyFor(day);
  const today = p.daily?.day === day ? p.daily : null;
  return { text: task.text, progress: Math.min(today?.progress ?? 0, task.goal), goal: task.goal, done: today?.done ?? false };
}

export interface AwardResult {
  profile: Profile;
  /** Neu freigeschaltete Erfolge. */
  unlocked: Achievement[];
  /** true, wenn mit dieser Hand die tägliche Herausforderung geschafft wurde. */
  dailyCompleted: boolean;
}

/**
 * Wertet eine Hand (oder mit `facts = null` nur den Profilstand) aus:
 * Siegesserie, tägliche Herausforderung samt Belohnung und neue Erfolge.
 */
export function award(profile: Profile, facts: HandFacts | null, now = new Date()): AwardResult {
  let p = { ...profile };
  let dailyCompleted = false;
  if (facts) {
    p.streak = facts.net > 0 ? p.streak + 1 : 0;
    const day = dayKey(now);
    const task = dailyFor(day);
    const today = p.daily?.day === day ? p.daily : { day, progress: 0, done: false };
    if (!today.done) {
      const progress = today.progress + task.step(facts);
      dailyCompleted = progress >= task.goal;
      p.daily = { day, progress, done: dailyCompleted };
      if (dailyCompleted) p = { ...p, bankroll: p.bankroll + DAILY_REWARD, dailyDone: p.dailyDone + 1 };
    }
  }
  const unlocked = achievements().filter((a) => !p.achievements[a.id] && a.done(p, facts));
  if (unlocked.length > 0) {
    p.achievements = { ...p.achievements };
    for (const a of unlocked) p.achievements[a.id] = now.getTime();
  }
  return { profile: p, unlocked, dailyCompleted };
}
