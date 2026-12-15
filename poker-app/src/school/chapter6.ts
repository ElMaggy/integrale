import { t } from '../i18n';
import { bad, best, ok } from './types';
import type { Chapter } from './types';

/** Kapitel 6: Gegnertypen, kleine Stacks, Turnier und typische Fehler. */
export const chapter6 = (): Chapter => ({
  id: 6,
  title: t('Fortgeschritten', 'Advanced'),
  summary: t('Den Gegner lesen, mit wenigen Chips richtig handeln und teure Denkfehler vermeiden.', 'Read your opponent, act correctly with few chips and avoid expensive thinking errors.'),
  lessons: [
    {
      id: '6.1',
      title: t('Gegnertypen', 'Opponent types'),
      goal: t('Dieselbe Hand spielt sich gegen jeden Gegnertyp anders.', 'The same hand plays differently against each type of opponent.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'Ad Qd', board: 'Qs 8c 3h', pot: 650, in: ['BB'], labels: { BB: 'Calling Station' }, actions: { BB: 'Check' } },
          intro: t('Du hast das höchste Paar mit dem Ass. Der Gegner geht mit fast allem mit.', 'You have top pair with an ace. Your opponent calls with almost anything.'),
          question: t('Wie setzt du?', 'How do you bet?'),
          tip: t('Er foldet selten, egal wie groß du setzt.', 'He rarely folds, no matter how big you bet.'),
          options: [
            bad('Check', t('Gegen jemanden, der alles bezahlt, ist jeder Check mit einer guten Hand ein Verlust.', 'Against someone who pays everything, every check with a good hand is a loss.')),
            ok('Bet 200', t('Er zahlt, aber er hätte auch das Doppelte gezahlt.', 'He pays, but he would have paid twice as much.')),
            best('Bet 500', t('Gegen eine Calling Station: groß setzen mit guten Händen, nie bluffen.', 'Against a calling station: bet big with good hands, never bluff.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: '7s 7d', board: 'Kd 7h 2c', pot: 950, bets: { BTN: 300 }, in: ['BTN'], labels: { BTN: 'Maniac' }, actions: { BTN: 'Bet 300' } },
          intro: t('Du hast einen Drilling getroffen. Der Maniac setzt, wie fast immer.', 'You hit three of a kind. The maniac bets, as he almost always does.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Er setzt von selbst weiter, solange du keine Stärke zeigst.', 'He keeps betting by himself as long as you show no strength.'),
          options: [
            best('Call 300', t('Lass ihn weiter bluffen: Er baut den Pot für dich, und der trockene Tisch ist ungefährlich.', 'Let him keep bluffing: he builds the pot for you, and the dry board is safe.')),
            ok('Raise 900', t('Auch gut für den Pot. Viele seiner Bluffs geben dann aber sofort auf.', 'Also good for the pot. But many of his bluffs then give up right away.')),
            bad('Fold', t('Du hast eine der stärksten Hände, die hier möglich sind.', 'You have one of the strongest hands possible here.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Ad Td', pot: 450, bets: { SB: 50, BB: 100, UTG: 300 }, in: ['UTG', 'SB', 'BB'], labels: { UTG: t('Fels', 'Rock') }, actions: { UTG: 'Raise 300' } },
          intro: t('Ein Fels, der nur seine besten Hände spielt, erhöht aus der frühesten Position.', 'A rock, who plays only his best hands, raises from the earliest position.'),
          question: t('Was tust du mit Ass-Zehn in Karo?', 'What do you do with ace-ten of diamonds?'),
          tip: t('Mit welchen Händen erhöht dieser Spieler von dort? Wie steht A-10 dagegen?', 'Which hands does this player raise from there? How does A-10 do against them?'),
          options: [
            ok('Call 300', t('Mit Position und gleicher Farbe spielbar, aber triffst du das Ass, bist du oft hinten.', 'Playable with position and a suited hand, but when you hit the ace you are often behind.')),
            best('Fold', t('Gegen die Hände eines Felsen (hohe Paare, A-K, A-D) ist A-10 fast immer hinten.', 'Against a rock\'s hands (big pairs, A-K, A-Q) A-10 is almost always behind.')),
            bad('Raise 900', t('Ein Fels foldet seine starken Hände nicht, und er spielt nur starke.', 'A rock does not fold his strong hands, and he plays only strong ones.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: '9d 6d', pot: 150, bets: { SB: 50, BB: 100 }, in: ['SB', 'BB'], labels: { SB: t('Fels', 'Rock'), BB: t('Fels', 'Rock') } },
          intro: t('Alle folden zu dir am Button. In beiden Blinds sitzen Felsen, die ohne gute Hand fast immer aufgeben.', 'Everyone folds to you on the button. Both blinds are rocks who almost always give up without a good hand.'),
          question: t('Was tust du mit 9-6?', 'What do you do with 9-6?'),
          tip: t('Hier zählt weniger deine Hand als die Frage, wie oft beide Gegner folden.', 'What matters here is less your hand than how often both opponents fold.'),
          options: [
            best('Raise 250', t('Gegen zwei Felsen gewinnst du die Blinds meist sofort. Die eigenen Karten sind fast egal.', 'Against two rocks you usually win the blinds right away. Your own cards hardly matter.')),
            ok('Fold', t('Nach den Karten richtig, aber du lässt regelmäßig leichte 150 Chips liegen.', 'Right by the cards, but you regularly leave an easy 150 chips behind.')),
            bad('Call 100', t('Mitgehen gewinnt die Blinds nicht und lässt dich mit einer schwachen Hand weiterspielen.', 'Calling does not win the blinds and leaves you playing on with a weak hand.')),
          ],
        },
      ],
    },
    {
      id: '6.2',
      title: t('Kleine Stacks und All-in', 'Short stacks and all-in'),
      goal: t('Mit wenigen Big Blinds gibt es nur noch zwei Züge: All-in oder Fold.', 'With few big blinds only two moves remain: all-in or fold.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'Ah 7c', pot: 150, bets: { SB: 50, BB: 100 }, in: ['SB', 'BB'], stack: 800 },
          intro: t('Du hast nur noch 800 Chips, also 8 Big Blinds. Alle folden zu dir am Button.', 'You have only 800 chips left, 8 big blinds. Everyone folds to you on the button.'),
          question: t('Was tust du mit Ass-Sieben?', 'What do you do with ace-seven?'),
          tip: t('Nach einer normalen Erhöhung steckt schon ein Drittel deiner Chips im Pot.', 'After a normal raise a third of your chips is already in the pot.'),
          options: [
            bad('Fold', t('Mit 8 Big Blinds ist ein Ass gegen zwei Zufallshände zu gut, um zu warten.', 'With 8 big blinds an ace against two random hands is too good to wait.')),
            ok('Raise 250', t('Geht, aber nach einer Gegen-Erhöhung musst du ohnehin alles zahlen. Dann gleich All-in.', 'Fine, but after a re-raise you have to put it all in anyway. So go all-in right away.')),
            best('All-in', t('Mit unter 10 Big Blinds: All-in oder Fold. Du gewinnst oft sofort die Blinds, das sind fast 20 % deines Stacks.', 'With under 10 big blinds: all-in or fold. You often win the blinds right away, almost 20% of your stack.')),
          ],
        },
        {
          spot: { pos: 'SB', hero: 'Kd 9d', pot: 150, bets: { SB: 50, BB: 100 }, in: ['BB'], stack: 950 },
          intro: t('Du hast 10 Big Blinds. Alle folden, nur der Big Blind ist noch da.', 'You have 10 big blinds. Everyone folds, only the big blind is left.'),
          question: t('Was tust du mit König-Neun in Karo?', 'What do you do with king-nine of diamonds?'),
          tip: t('Nur ein Gegner, und der hat eine zufällige Hand.', 'Only one opponent, and he has a random hand.'),
          options: [
            best('All-in', t('Gegen eine Zufallshand bist du vorn, und meistens foldet er einfach.', 'Against a random hand you are ahead, and mostly he just folds.')),
            ok('Call 50', t('Billig, aber danach spielst du ohne Position mit einem Stack, der keine Fehler verzeiht.', 'Cheap, but then you play out of position with a stack that forgives no mistakes.')),
            bad('Fold', t('Wer mit wenigen Chips solche Hände foldet, wird von den Blinds aufgefressen.', 'If you fold hands like this with few chips, the blinds eat you up.')),
          ],
        },
        {
          spot: { pos: 'UTG', hero: '7c 2d', pot: 150, bets: { SB: 50, BB: 100 }, in: ['MP', 'CO', 'BTN', 'SB', 'BB'], stack: 600 },
          intro: t('Du hast nur 6 Big Blinds und bist als Erster dran. Die Zeit drängt.', 'You have only 6 big blinds and are first to act. Time is pressing.'),
          question: t('Was tust du mit 7-2?', 'What do you do with 7-2?'),
          tip: t('Fünf Spieler kommen noch. Einer hat fast immer eine bessere Hand.', 'Five players are still to come. One of them almost always has a better hand.'),
          options: [
            bad('All-in', t('Wenig Chips sind kein Grund, die schlechteste Hand gegen fünf Spieler zu spielen.', 'Having few chips is no reason to play the worst hand against five players.')),
            bad('Call 100', t('Mitgehen ist mit so wenigen Chips der schlechteste Zug: ein Sechstel deines Stacks ohne Plan.', 'Calling is the worst move with so few chips: a sixth of your stack without a plan.')),
            best('Fold', t('Auch mit kleinem Stack bleibt Müll Müll. In den nächsten Händen kommt etwas Besseres.', 'Even with a short stack, trash stays trash. Something better comes in the next few hands.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Ac Td', pot: 950, bets: { BTN: 800, BB: 100 }, in: ['BTN'], stacks: { BTN: 0 }, actions: { BTN: 'All-in 800' } },
          intro: t('Der Button geht mit 8 Big Blinds All-in, der Small Blind foldet. Du müsstest 700 nachzahlen.', 'The button moves all-in for 8 big blinds, the small blind folds. You would have to add 700.'),
          question: t('Was tust du mit Ass-Zehn?', 'What do you do with ace-ten?'),
          tip: t('Preis: 700 durch 1.650. Mit welchen Händen geht jemand mit 8 Big Blinds am Button All-in?', 'Price: 700 over 1,650. Which hands does someone shove from the button with 8 big blinds?'),
          options: [
            best('Call 700', t('Du brauchst 42 %. Er geht hier mit sehr vielen Händen All-in, und gegen die ist A-10 klar vorn.', 'You need 42%. He shoves a very wide range here, and A-10 is clearly ahead of it.')),
            bad('Fold', t('Zu vorsichtig: Ein kleiner Stack am Button geht mit vielen schwachen Händen All-in.', 'Too cautious: a short stack on the button shoves many weak hands.')),
          ],
        },
      ],
    },
    {
      id: '6.3',
      title: t('Turnier und typische Fehler', 'Tournaments and typical mistakes'),
      goal: t('Im Turnier zählt das Überleben, und überall zählt ein kühler Kopf.', 'In a tournament survival counts, and a cool head counts everywhere.'),
      scenarios: [
        {
          spot: { seats: 4, pos: 'BB', hero: 'Ah Jd', pot: 3150, bets: { BTN: 3000, BB: 100 }, in: ['BTN'], stack: 2900, stacks: { BTN: 3000, SB: 400, CO: 300 }, actions: { BTN: 'All-in' } },
          intro: t('Turnier, noch 4 Spieler, 3 bekommen einen Preis. Zwei Gegner haben fast keine Chips mehr. Der Spieler mit den meisten Chips geht All-in, und ein Call kostet dich alles.', 'Tournament, 4 players left, 3 get a prize. Two opponents have almost no chips left. The chip leader moves all-in, and a call costs you everything.'),
          question: t('Was tust du mit Ass-Bube?', 'What do you do with ace-jack?'),
          tip: t('Was passiert mit den zwei kleinen Stacks, wenn du einfach wartest?', 'What happens to the two tiny stacks if you simply wait?'),
          options: [
            bad('Call', t('Verlierst du, gehst du leer aus, obwohl zwei Spieler kurz vor dem Ausscheiden stehen.', 'If you lose you leave with nothing, although two players are about to bust.')),
            best('Fold', t('Kurz vor den Preisplätzen ist Überleben mehr wert als ein Münzwurf. Lass die kleinen Stacks zuerst ausscheiden.', 'Just before the prizes, surviving is worth more than a coin flip. Let the tiny stacks bust first.')),
          ],
        },
        {
          spot: { pos: 'UTG', hero: 'Qd 6s', pot: 150, bets: { SB: 50, BB: 100 }, in: ['MP', 'CO', 'BTN', 'SB', 'BB'], stack: 4200 },
          intro: t('Du hast gerade einen großen Pot unglücklich verloren und ärgerst dich. Die nächste Hand: Dame-Sechs, und du bist als Erster dran.', 'You just lost a big pot unluckily and are annoyed. The next hand: queen-six, and you are first to act.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Würdest du diese Hand von diesem Sitz auch spielen, wenn du gerade gewonnen hättest?', 'Would you play this hand from this seat if you had just won?'),
          options: [
            bad('Raise 300', t('Das ist Tilt: Du spielst die Hand nur, weil du Chips zurückholen willst.', 'That is tilt: you are only playing the hand because you want your chips back.')),
            bad('Call 100', t('Auch das ist der Ärger, nicht die Hand. Dame-Sechs ist von dort ein klarer Fold.', 'That is the frustration too, not the hand. Queen-six is a clear fold from there.')),
            best('Fold', t('Jede Hand ist neu. Verlorene Chips holt man mit guten Entscheidungen zurück, nicht mit schlechten Händen.', 'Every hand is new. You win lost chips back with good decisions, not with bad hands.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Qh Jh', board: 'Th 9c 3h 5s 2d', pot: 2400, bets: { BB: 900 }, in: ['BB'], actions: { BB: 'Bet 900' } },
          intro: t('River. Du hast Flop und Turn für deine Draws bezahlt, insgesamt schon 700. Nichts ist gekommen, du hast Dame hoch. Der Gegner setzt 900.', 'River. You paid on the flop and turn for your draws, 700 in total already. Nothing came; you have queen high. Your opponent bets 900.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Die 700 gehören nicht mehr dir. Zählt für diese Entscheidung, was schon im Pot liegt?', 'The 700 are no longer yours. Does what is already in the pot matter for this decision?'),
          options: [
            bad('Call 900', t('"Ich habe schon so viel bezahlt" ist kein Grund. Dame hoch schlägt hier nichts.', '"I have already paid so much" is no reason. Queen high beats nothing here.')),
            best('Fold', t('Was im Pot liegt, ist weg. Es zählt nur, ob sich die nächsten 900 lohnen, und das tun sie nicht.', 'What is in the pot is gone. All that counts is whether the next 900 pay off, and they do not.')),
            bad('Raise 2.700', t('Aus Trotz noch mehr Chips nachzuwerfen macht aus einem kleinen Verlust einen großen.', 'Throwing in even more chips out of spite turns a small loss into a big one.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: '9c 9d', board: '9h 8h 6s', pot: 950, in: ['SB', 'BB'], actions: { SB: 'Check', BB: 'Check' } },
          intro: t('Du hast einen Drilling Neunen getroffen. Der Tisch bietet aber viele Straßen- und Flush-Chancen, und zwei Gegner sind dabei.', 'You hit three nines. But the board offers many straight and flush chances, and two opponents are in.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Welche Karten können am Turn kommen, die deine Hand entwerten?', 'Which turn cards can come that devalue your hand?'),
          options: [
            best('Bet 700', t('Starke Hand, gefährlicher Tisch: groß setzen. Draws zahlen jetzt, und später vielleicht nicht mehr.', 'Strong hand, dangerous board: bet big. Draws pay now, and later perhaps not.')),
            bad('Check', t('Langsam spielen ist hier ein Fehler: Jede Gratiskarte kann einem Gegner die Straße oder den Flush bringen.', 'Slow-playing is a mistake here: every free card can give an opponent the straight or the flush.')),
            ok('Bet 200', t('Besser als ein Check, aber so billig lohnt sich für jeden Draw das Mitgehen.', 'Better than a check, but that cheap every draw is right to call.')),
          ],
        },
      ],
    },
  ],
});
