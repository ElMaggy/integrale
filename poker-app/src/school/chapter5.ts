import { t } from '../i18n';
import { bad, best, ok } from './types';
import type { Chapter } from './types';

/** Kapitel 5: Setzen mit Plan. */
export const chapter5 = (): Chapter => ({
  id: 5,
  title: t('Setzen mit Plan', 'Betting with a plan'),
  summary: t('Jeder Einsatz braucht einen Grund: Schwächere Hände sollen zahlen, oder bessere sollen folden.', 'Every bet needs a reason: weaker hands should pay, or better hands should fold.'),
  lessons: [
    {
      id: '5.1',
      title: 'Value Bets',
      goal: t('Mit guten Händen so setzen, dass schwächere Hände bezahlen.', 'Bet good hands so that weaker hands pay.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'Kd Qd', board: 'Ks Qh 7c 4d 2s', pot: 900, in: ['BB'], labels: { BB: 'Calling Station' }, actions: { BB: 'Check' } },
          intro: t('River. Du hast zwei Paare. Der Gegner ist eine "Calling Station": Er geht fast immer mit und checkt jetzt.', 'River. You have two pair. Your opponent is a "calling station": he calls almost everything and now checks.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Wer fast alles bezahlt, bezahlt auch viel.', 'Someone who pays almost anything also pays a lot.'),
          options: [
            bad('Check', t('Gegen jemanden, der alles bezahlt, ist ein Check mit zwei Paaren verschenktes Geld.', 'Against someone who pays everything, checking two pair is money given away.')),
            ok('Bet 250', t('Er zahlt, aber er hätte auch deutlich mehr gezahlt.', 'He pays, but he would have paid a lot more too.')),
            best('Bet 700', t('Gegen eine Calling Station setzt du mit starken Händen groß: Sie geht trotzdem mit.', 'Against a calling station you bet big with strong hands: he calls anyway.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: '7s 7d', board: 'Kd 7h 2c 9s 4h', pot: 600, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('River. Du hast einen Drilling Siebenen, und kein Flush oder naheliegende Straße ist möglich. Der Gegner checkt.', 'River. You have three sevens, and no flush or obvious straight is possible. Your opponent checks.'),
          question: t('Wie groß setzt du?', 'How big do you bet?'),
          tip: t('Ein König in seiner Hand bezahlt einen ordentlichen Einsatz.', 'A king in his hand pays off a decent bet.'),
          options: [
            ok('Bet 100', t('Wird fast immer bezahlt, bringt aber wenig. Starke Hände verdienen mehr.', 'It almost always gets called but earns little. Strong hands deserve more.')),
            best('Bet 450', t('Drei Viertel des Pots: Ein König geht mit, und du holst das meiste heraus.', 'Three quarters of the pot: a king calls, and you get the most out of it.')),
            bad('Check', t('Am River gibt es keine nächste Karte: Was du jetzt nicht setzt, gewinnst du nicht.', 'There is no next card on the river: what you do not bet now, you do not win.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Ad Jd', board: 'As 9c 6d 4h 2s', pot: 700, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('River. Du hast das höchste Paar mit dem Buben. Der Gegner hat den Flop bezahlt und seitdem nur gecheckt.', 'River. You have top pair with a jack. Your opponent called the flop and has only checked since.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Sein Checken zeigt Schwäche. Welche schwächeren Asse oder Paare könnten noch bezahlen?', 'His checking shows weakness. Which weaker aces or pairs might still pay?'),
          options: [
            ok('Check', t('Sicher, aber gegen sein passives Spiel bist du fast immer vorn.', 'Safe, but against his passive play you are almost always ahead.')),
            bad('All-in', t('So groß gehen nur noch Hände mit, die dich schlagen.', 'At that size only hands that beat you still call.')),
            best('Bet 350', t('Ein halber Pot wird von schwächeren Assen und Neunen bezahlt.', 'Half the pot gets called by weaker aces and nines.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: '8s 8d', board: 'Ac Kd Qh 7s 3c', pot: 600, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('River. Du hast ein Paar Achten, auf dem Tisch liegen Ass, König und Dame. Der Gegner checkt.', 'River. You have a pair of eights; the board shows an ace, a king and a queen. Your opponent checks.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Welche schlechtere Hand würde einen Einsatz bezahlen?', 'Which worse hand would call a bet?'),
          options: [
            bad('Bet 300', t('Schlechtere Hände folden, bessere gehen mit: Du kannst mit dem Einsatz nur verlieren.', 'Worse hands fold, better ones call: the bet can only lose.')),
            best('Check', t('Deine Hand kann am Showdown gewinnen, bezahlt wird sie aber von nichts Schlechterem.', 'Your hand can win at showdown, but nothing worse will pay it off.')),
            bad('All-in', t('Ein Paar Achten in einen Bluff zu verwandeln ist unnötig: Du gewinnst den Showdown oft auch so.', 'Turning a pair of eights into a bluff is unnecessary: you often win the showdown anyway.')),
          ],
        },
      ],
    },
    {
      id: '5.2',
      title: t('Bluffen', 'Bluffing'),
      goal: t('Ein Bluff lohnt nur, wenn der Gegner folden kann und deine Geschichte stimmt.', 'A bluff only pays if your opponent can fold and your story makes sense.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'Jh Th', board: '9h 8c 2h Kd 4s', pot: 900, in: ['BB'], labels: { BB: 'Calling Station' }, actions: { BB: 'Check' } },
          intro: t('River. Straße und Flush sind nicht gekommen, du hast nur Bube hoch. Der Gegner ist eine Calling Station.', 'River. Straight and flush both missed; you only have jack high. Your opponent is a calling station.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Ein Bluff gewinnt nur, wenn der Gegner foldet. Wie oft foldet dieser Gegner?', 'A bluff only wins when the opponent folds. How often does this opponent fold?'),
          options: [
            best('Check', t('Aufgeben ist hier richtig: Gegen diesen Gegner gewinnst du mit Value Bets, nicht mit Bluffs.', 'Giving up is right here: against this opponent you win with value bets, not bluffs.')),
            bad('Bet 600', t('Eine Calling Station foldet nicht. Wer nicht foldet, den blufft man nicht.', 'A calling station does not fold. You do not bluff someone who does not fold.')),
            bad('All-in', t('Je größer der Bluff gegen jemanden, der mitgeht, desto teurer der Fehler.', 'The bigger the bluff against someone who calls, the more expensive the mistake.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Qc Jc', board: 'Kd 7s 2h Ah', pot: 1050, in: ['BB'], labels: { BB: t('Fels', 'Rock') }, actions: { BB: 'Check' } },
          intro: t('Turn. Du hast vor dem Flop erhöht und am Flop gesetzt, ein vorsichtiger Spieler ging mit. Jetzt kommt das Ass, und er checkt.', 'Turn. You raised before the flop and bet the flop; a cautious player called. Now the ace comes, and he checks.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Zu wessen Händen passt das Ass besser: zu deinen als Erhöher oder zu seinen?', 'Whose hands does the ace fit better: yours as the raiser or his?'),
          options: [
            best('Bet 700', t('Das Ass passt zu deiner Geschichte, und ein Fels foldet mittlere Paare. Dazu hast du mit der Zehn 4 Outs auf die Straße.', 'The ace fits your story, and a rock folds medium pairs. You also have 4 outs to the straight with a ten.')),
            ok('Check', t('Nicht falsch, du siehst gratis eine Karte. Eine bessere Karte zum Bluffen kommt aber selten.', 'Not wrong, you get a free card. But a better card to bluff on rarely comes.')),
            bad('All-in', t('Viel zu groß: Ein normaler Einsatz erzählt dieselbe Geschichte billiger.', 'Far too big: a normal bet tells the same story more cheaply.')),
          ],
        },
        {
          spot: { pos: 'CO', hero: 'Ac Jd', board: 'Td 9d 6s', pot: 1250, in: ['BTN', 'SB', 'BB'], actions: { SB: 'Check', BB: 'Check' } },
          intro: t('Flop mit vier Spielern. Du hast nichts getroffen.', 'A flop with four players. You missed.'),
          question: t('Lohnt sich hier ein Bluff?', 'Is a bluff worth it here?'),
          tip: t('Für einen erfolgreichen Bluff müssen alle Gegner folden.', 'For a bluff to work, every opponent has to fold.'),
          options: [
            bad('Bet 800', t('Bei drei Gegnern auf diesem Tisch hat fast immer einer ein Paar oder einen Draw.', 'With three opponents on this board someone almost always has a pair or a draw.')),
            best('Check', t('Je mehr Gegner, desto seltener folden alle. Gegen drei bluffst du nicht.', 'The more opponents, the less often they all fold. You do not bluff into three.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Ah Qc', board: 'Kh 9h 4h 2c 7d', pot: 900, in: ['BB'], labels: { BB: t('Fels', 'Rock') }, actions: { BB: 'Check' } },
          intro: t('River. Drei Herz liegen auf dem Tisch. Du hast keinen Flush, aber das Herz-Ass. Der vorsichtige Gegner checkt.', 'River. Three hearts are on the board. You have no flush, but you hold the ace of hearts. The cautious opponent checks.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Welche Hand kann er nicht haben, weil du das Herz-Ass hältst?', 'Which hand can he not have because you hold the ace of hearts?'),
          options: [
            ok('Check', t('Solide. Du lässt aber eine der besten Bluff-Gelegenheiten aus.', 'Solid. But you pass up one of the best bluffing chances.')),
            best('Bet 650', t('Du hältst das Herz-Ass: Den höchsten Flush kann er nicht haben, und ein Fels foldet hier oft sogar einen König.', 'You hold the ace of hearts: he cannot have the top flush, and a rock often folds even a king here.')),
            bad('Bet 100', t('Zu klein: Für 100 geht jedes Paar mit.', 'Too small: every pair calls for 100.')),
          ],
        },
      ],
    },
    {
      id: '5.3',
      title: t('Entscheidungen am River', 'River decisions'),
      goal: t('Am River zählen der Gegnertyp und der Preis.', 'On the river, the type of opponent and the price are what count.'),
      scenarios: [
        {
          spot: { pos: 'BB', hero: 'Kd Qd', board: 'Ks 8h 5c 3d 2s', pot: 1600, bets: { BTN: 800 }, in: ['BTN'], labels: { BTN: 'Maniac' }, actions: { BTN: 'Bet 800' } },
          intro: t('River. Du hast das höchste Paar mit guter Beikarte. Ein "Maniac", der ständig setzt und blufft, setzt den ganzen Pot.', 'River. You have top pair with a good kicker. A "maniac", who bets and bluffs constantly, bets the full pot.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Du musst nur in einem Drittel der Fälle vorn sein. Wie oft blufft dieser Gegner?', 'You only need to be ahead a third of the time. How often does this opponent bluff?'),
          options: [
            bad('Fold', t('Gegen jemanden, der so oft blufft, ist das höchste Paar viel zu stark zum Folden.', 'Against someone who bluffs this often, top pair is far too strong to fold.')),
            bad('Raise 2.400', t('Danach gehen nur noch bessere Hände mit: Lass ihn bluffen und geh einfach mit.', 'After that only better hands call: let him bluff and just call.')),
            best('Call 800', t('Du brauchst 33 % und bist gegen einen Maniac deutlich öfter vorn.', 'You need 33% and are ahead far more often than that against a maniac.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Kd Qd', board: 'Ks 8h 5c 3d 2s', pot: 1600, bets: { BTN: 800 }, in: ['BTN'], labels: { BTN: t('Fels', 'Rock') }, actions: { BTN: 'Bet 800' } },
          intro: t('Dieselbe Lage, anderer Gegner: Ein Fels, der selten setzt, setzt am River plötzlich den ganzen Pot.', 'The same spot, a different opponent: a rock, who rarely bets, suddenly bets the full pot on the river.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Wie oft blufft ein Spieler, der fast nur mit starken Händen setzt?', 'How often does a player bluff who bets almost only strong hands?'),
          options: [
            best('Fold', t('Ein großer River-Einsatz eines Felsen ist fast nie ein Bluff: zwei Paare oder besser.', 'A big river bet from a rock is almost never a bluff: two pair or better.')),
            ok('Call 800', t('Verständlich mit dem höchsten Paar, gegen diesen Gegner aber meist verlorenes Geld.', 'Understandable with top pair, but against this opponent it is mostly lost money.')),
            bad('Raise 2.400', t('Gegen jemanden, der nur mit starken Händen setzt, ist das die teuerste Antwort.', 'Against someone who only bets strong hands, this is the most expensive answer.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Td 9d', board: 'Ah Ts 6c 4d 2h', pot: 1000, bets: { BTN: 100 }, in: ['BTN'], actions: { BTN: 'Bet 100' } },
          intro: t('River. Du hast das zweithöchste Paar. Der Gegner setzt nur 100 in einen Pot von 900.', 'River. You have second pair. Your opponent bets just 100 into a pot of 900.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Preis: 100 durch 1.100. Wie oft musst du dafür vorn sein?', 'Price: 100 over 1,100. How often do you need to be ahead for that?'),
          options: [
            bad('Fold', t('Du musst nur in 9 % der Fälle vorn sein. So selten hast du mit einem Paar Zehnen nicht recht.', 'You only need to be ahead 9% of the time. A pair of tens is right more often than that.')),
            best('Call 100', t('Bei diesem Preis reicht es, jedes elfte Mal vorn zu sein.', 'At this price it is enough to be ahead one time in eleven.')),
            bad('Raise 600', t('Deine Hand ist gut genug zum Mitgehen, aber zu schwach zum Erhöhen.', 'Your hand is good enough to call but too weak to raise.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Jh Th', board: '9s 8d 7c 2h 2d', pot: 1500, bets: { BTN: 500 }, in: ['BTN'], actions: { BTN: 'Bet 500' } },
          intro: t('River. Du hast die Straße bis zum Buben. Der Gegner setzt 500.', 'River. You have the jack-high straight. Your opponent bets 500.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Du schlägst fast alles. Wie gewinnst du mehr als seine 500?', 'You beat almost everything. How do you win more than his 500?'),
          options: [
            best('Raise 1.600', t('Er zeigt Stärke und bezahlt oft. Nur ein Full House schlägt dich, und das ist selten.', 'He shows strength and often pays. Only a full house beats you, and that is rare.')),
            bad('Call 500', t('Mit einer so starken Hand nur mitzugehen verschenkt Geld: Danach kommt keine Setzrunde mehr.', 'Just calling with such a strong hand gives money away: there is no betting round after this.')),
            bad('Fold', t('Du hast eine der stärksten Hände, die hier möglich sind.', 'You have one of the strongest hands possible here.')),
          ],
        },
      ],
    },
  ],
});
