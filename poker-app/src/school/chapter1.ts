import { t } from '../i18n';
import { bad, best } from './types';
import type { Chapter } from './types';

/** Kapitel 1: die absoluten Grundlagen (wird bei Vorwissen übersprungen). */
export const chapter1 = (): Chapter => ({
  id: 1,
  title: t('Grundlagen', 'Basics'),
  summary: t('Welche Hand schlägt welche, wie läuft eine Hand ab, und was darfst du wann tun?', 'Which hand beats which, how does a hand work, and what may you do when?'),
  lessons: [
    {
      id: '1.1',
      title: t('Handrangfolge', 'Hand rankings'),
      goal: t('Die eigene Hand benennen und wissen, was sie schlägt.', 'Name your hand and know what it beats.'),
      scenarios: [
        {
          hideHand: true,
          spot: { pos: 'BTN', hero: 'Kh Kd', board: 'Ks 7c 2d 9h 3s', pot: 400, in: ['BB'] },
          intro: t('Alle fünf Tischkarten liegen. Deine Hand besteht aus den besten fünf Karten aus deinen zwei und den fünf in der Mitte.', 'All five board cards are out. Your hand is the best five cards from your two and the five in the middle.'),
          question: t('Welche Hand hast du?', 'What hand do you have?'),
          tip: t('Zähle, wie oft der König vorkommt.', 'Count how many kings there are.'),
          options: [
            bad(t('Ein Paar', 'One pair'), t('Du hast zwei Könige auf der Hand und einen dritten auf dem Tisch.', 'You hold two kings and there is a third on the board.')),
            best(t('Drilling', 'Three of a kind'), t('Drei Könige: zwei auf der Hand, einer auf dem Tisch.', 'Three kings: two in your hand, one on the board.')),
            bad('Full House', t('Dafür bräuchtest du zusätzlich ein Paar, und der Tisch zeigt keines.', 'That would need an extra pair, and the board has none.')),
          ],
        },
        {
          hideHand: true,
          spot: { pos: 'CO', hero: 'Ah 9h', board: 'Kh 5h 2h Jc 8d', pot: 400, in: ['BB'] },
          intro: t('Achte diesmal auf die Farben der Karten.', 'This time, look at the suits.'),
          question: t('Welche Hand hast du?', 'What hand do you have?'),
          tip: t('Fünf Karten derselben Farbe haben einen eigenen Namen.', 'Five cards of the same suit have a name of their own.'),
          options: [
            bad(t('Straße', 'Straight'), t('Eine Straße sind fünf Karten in Folge. Hier zählt die Farbe.', 'A straight is five cards in sequence. Here the suit matters.')),
            bad('High Card', t('Du hast viel mehr: fünf Karten in Herz.', 'You have much more: five hearts.')),
            best('Flush', t('Fünf Herzkarten: zwei von dir, drei vom Tisch. Mit dem Ass ist es der höchste Flush.', 'Five hearts: two from you, three from the board. With the ace it is the highest flush.')),
          ],
        },
        {
          hideHand: true,
          spot: { pos: 'BTN', hero: 'As Ad', board: '9c Tc 2d Jh 3s', pot: 1200, in: ['BB'], shown: { BB: '7c 8c' } },
          intro: t('Showdown: Dein Gegner im Big Blind hat aufgedeckt.', 'Showdown: your opponent in the big blind has shown his cards.'),
          question: t('Wer gewinnt den Pot?', 'Who wins the pot?'),
          tip: t('Sieh nach, ob der Gegner fünf Karten in Folge hat.', 'Check whether your opponent has five cards in sequence.'),
          options: [
            bad(t('Ich, mit zwei Assen', 'Me, with two aces'), t('Ein Paar Asse ist stark, aber eine Straße schlägt jedes Paar.', 'A pair of aces is strong, but a straight beats any pair.')),
            best(t('Der Gegner', 'The opponent'), t('Er hat 7-8-9-10-Bube, eine Straße. Sie schlägt dein Paar.', 'He has 7-8-9-10-jack, a straight. It beats your pair.')),
            bad(t('Geteilt', 'Split pot'), t('Geteilt wird nur bei genau gleich starken Händen.', 'A pot is only split between hands of exactly equal strength.')),
          ],
        },
        {
          hideHand: true,
          spot: { pos: 'BB', hero: 'Qd Qs', board: 'Qh 6c 6d 2s 9h', pot: 1500, in: ['BTN'], shown: { BTN: 'Ac 6s' } },
          intro: t('Wieder Showdown. Der Gegner zeigt drei Sechsen.', 'Showdown again. Your opponent shows three sixes.'),
          question: t('Wer gewinnt?', 'Who wins?'),
          tip: t('Du hast drei Damen, und auf dem Tisch liegt zusätzlich ein Paar.', 'You have three queens, and there is also a pair on the board.'),
          options: [
            best(t('Ich', 'Me'), t('Drei Damen plus das Paar Sechsen sind ein Full House. Es schlägt seinen Drilling.', 'Three queens plus the pair of sixes make a full house. It beats his three of a kind.')),
            bad(t('Der Gegner', 'The opponent'), t('Sein Drilling verliert gegen dein Full House (Damen über Sechsen).', 'His three of a kind loses to your full house (queens over sixes).')),
            bad(t('Geteilt', 'Split pot'), t('Die Hände sind verschieden stark: Full House schlägt Drilling.', 'The hands differ in strength: a full house beats three of a kind.')),
          ],
        },
      ],
    },
    {
      id: '1.2',
      title: t('Ablauf und Aktionen', 'Flow and actions'),
      goal: t('Blinds, Check, Call, Fold und Raise sicher unterscheiden.', 'Tell blinds, check, call, fold and raise apart with confidence.'),
      scenarios: [
        {
          spot: { pos: 'SB', hero: 'Jc 8d', pot: 150, bets: { SB: 50, BB: 100 }, in: ['BB', 'UTG', 'MP', 'CO', 'BTN'] },
          intro: t('Eine neue Hand beginnt. Du sitzt direkt links vom Dealer-Button (dem Sitz mit dem D).', 'A new hand begins. You sit directly to the left of the dealer button (the seat with the D).'),
          question: t('Welchen Pflichteinsatz hast du gerade gezahlt?', 'Which forced bet have you just posted?'),
          tip: t('Links vom Button sitzt der Small Blind, daneben der Big Blind.', 'The small blind sits left of the button, the big blind next to it.'),
          options: [
            best(t('Den Small Blind (50)', 'The small blind (50)'), t('Der Small Blind ist halb so groß wie der Big Blind und sitzt direkt links vom Button.', 'The small blind is half the big blind and sits directly left of the button.')),
            bad(t('Den Big Blind (100)', 'The big blind (100)'), t('Den zahlt der Spieler links von dir.', 'That is posted by the player to your left.')),
            bad(t('Keinen', 'None'), t('Die zwei Spieler links vom Button zahlen immer die Blinds.', 'The two players left of the button always post the blinds.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: '9c 4d', pot: 200, bets: { SB: 100, BB: 100 }, in: ['SB'], actions: { SB: 'Call 50' } },
          intro: t('Alle haben gefoldet, nur der Small Blind hat auf 100 aufgefüllt. Du bist im Big Blind und hast deine 100 schon gesetzt.', 'Everyone folded, only the small blind completed to 100. You are in the big blind and have already posted your 100.'),
          question: t('Was kostet dich hier nichts und hält dich in der Hand?', 'What costs you nothing here and keeps you in the hand?'),
          tip: t('Niemand hat erhöht. Dein Einsatz ist schon so hoch wie der höchste am Tisch.', 'Nobody raised. Your bet already matches the highest bet at the table.'),
          options: [
            best('Check', t('Es ist kein Einsatz offen, also siehst du den Flop gratis.', 'There is no bet to call, so you see the flop for free.')),
            bad('Fold', t('Folde nie, wenn du kostenlos checken kannst.', 'Never fold when you can check for free.')),
            bad('Call', t('Zu callen gibt es nichts: Dein Einsatz ist bereits gleich hoch.', 'There is nothing to call: your bet already matches.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Td 9d', board: 'Ah Kc 4s', pot: 400, bets: { BTN: 200 }, in: ['BTN'], actions: { BTN: 'Bet 200' } },
          intro: t('Flop. Der Gegner am Button setzt 200.', 'Flop. Your opponent on the button bets 200.'),
          question: t('Welche Möglichkeiten hast du jetzt?', 'What are your options now?'),
          tip: t('Check geht nur, solange niemand gesetzt hat.', 'You can only check while nobody has bet.'),
          options: [
            bad(t('Check oder Call', 'Check or call'), t('Check ist vorbei, sobald jemand gesetzt hat.', 'Checking is over as soon as somebody has bet.')),
            best(t('Fold, Call oder Raise', 'Fold, call or raise'), t('Gegen einen Einsatz gibt es genau diese drei Züge.', 'Against a bet there are exactly these three moves.')),
            bad(t('Nur Call', 'Call only'), t('Du darfst auch aussteigen oder erhöhen.', 'You may also fold or raise.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: '7d 2c', board: 'Ah Kd 9s', pot: 300, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('Flop. Du hast nichts getroffen, und der Gegner checkt zu dir.', 'Flop. You missed completely, and your opponent checks to you.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Kostet dich die nächste Karte etwas?', 'Does the next card cost you anything?'),
          options: [
            best('Check', t('Die nächste Karte ist gratis. Nimm sie mit.', 'The next card is free. Take it.')),
            bad('Fold', t('Ohne Einsatz zu folden verschenkt die Hand ohne Grund.', 'Folding without facing a bet throws the hand away for no reason.')),
            bad('All-in', t('Mit nichts alle Chips zu riskieren, um 300 zu gewinnen, ist ein schlechter Tausch.', 'Risking all your chips with nothing to win 300 is a bad trade.')),
          ],
        },
      ],
    },
    {
      id: '1.3',
      title: t('Die beste Hand erkennen', 'Spotting the best hand'),
      goal: t('Kicker, geteilte Pots und die bestmögliche Hand verstehen.', 'Understand kickers, split pots and the best possible hand.'),
      scenarios: [
        {
          hideHand: true,
          spot: { pos: 'BTN', hero: 'Ah Qd', board: 'As 7d 4c 9h 2s', pot: 900, in: ['BB'], shown: { BB: 'Ac Jh' } },
          intro: t('Showdown: Ihr habt beide ein Paar Asse.', 'Showdown: you both have a pair of aces.'),
          question: t('Wer gewinnt?', 'Who wins?'),
          tip: t('Bei gleichem Paar entscheidet die höchste Beikarte (der Kicker).', 'With the same pair, the highest side card (the kicker) decides.'),
          options: [
            best(t('Ich', 'Me'), t('Deine Dame schlägt seinen Buben als Kicker.', 'Your queen beats his jack as the kicker.')),
            bad(t('Der Gegner', 'The opponent'), t('Sein Kicker ist der Bube, deiner die Dame.', 'His kicker is the jack, yours is the queen.')),
            bad(t('Geteilt', 'Split pot'), t('Geteilt wird erst, wenn alle fünf Karten gleich stark sind.', 'A pot is only split when all five cards are equal.')),
          ],
        },
        {
          hideHand: true,
          spot: { pos: 'BB', hero: '2c 2d', board: 'Ts Jd Qh Kc Ad', pot: 800, in: ['BTN'], shown: { BTN: '9h 9s' } },
          intro: t('Showdown. Auf dem Tisch liegt eine Straße von der Zehn bis zum Ass.', 'Showdown. The board shows a straight from ten to ace.'),
          question: t('Wer gewinnt?', 'Who wins?'),
          tip: t('Es zählen die besten fünf Karten. Das können auch alle fünf vom Tisch sein.', 'The best five cards count. They can also be all five from the board.'),
          options: [
            bad(t('Ich', 'Me'), t('Dein Paar Zweien spielt nicht mit: Die Straße auf dem Tisch ist besser.', 'Your pair of twos does not play: the straight on the board is better.')),
            bad(t('Der Gegner', 'The opponent'), t('Auch seine Neunen spielen nicht mit.', 'His nines do not play either.')),
            best(t('Geteilt', 'Split pot'), t('Beide spielen die Straße vom Tisch, also wird geteilt.', 'Both of you play the straight on the board, so the pot is split.')),
          ],
        },
        {
          hideHand: true,
          spot: { pos: 'CO', hero: 'Kd 9s', board: 'Kh 9d 4c 4s 2h', pot: 700, in: ['BB'] },
          intro: t('Du hast einen König und eine Neun getroffen, und auf dem Tisch liegt ein Paar Vieren.', 'You hit a king and a nine, and there is a pair of fours on the board.'),
          question: t('Welche Hand hast du?', 'What hand do you have?'),
          tip: t('Eine Pokerhand hat immer genau fünf Karten.', 'A poker hand always has exactly five cards.'),
          options: [
            bad(t('Drei Paare', 'Three pairs'), t('Drei Paare gibt es nicht: Es zählen nur fünf Karten.', 'Three pairs do not exist: only five cards count.')),
            bad('Full House', t('Dafür bräuchtest du drei gleiche Karten.', 'That would need three cards of one rank.')),
            best(t('Zwei Paare: Könige und Neunen', 'Two pair: kings and nines'), t('Die zwei höchsten Paare zählen, die Vieren fallen weg.', 'The two highest pairs count, the fours drop out.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Ah Kh', board: 'Qh 7h 2h 9c 3d', pot: 1000, in: ['BB'] },
          intro: t('Du hast den Flush mit dem Ass. Auf dem Tisch liegt kein Paar.', 'You have the ace-high flush. There is no pair on the board.'),
          question: t('Kann dich hier eine bessere Hand schlagen?', 'Can a better hand beat you here?'),
          tip: t('Full House und Vierling brauchen ein Paar auf dem Tisch.', 'A full house and four of a kind need a pair on the board.'),
          options: [
            bad(t('Ja, ein Full House', 'Yes, a full house'), t('Ohne Paar auf dem Tisch ist kein Full House möglich.', 'Without a pair on the board no full house is possible.')),
            bad(t('Ja, ein höherer Flush', 'Yes, a higher flush'), t('Das Herz-Ass hältst du selbst: Höher geht es nicht.', 'You hold the ace of hearts yourself: nothing is higher.')),
            best(t('Nein, das ist die bestmögliche Hand', 'No, this is the best possible hand'), t('Kein Paar auf dem Tisch, kein Straight Flush möglich: Du hast die "Nuts".', 'No pair on the board, no straight flush possible: you have the "nuts".')),
          ],
        },
      ],
    },
  ],
});
