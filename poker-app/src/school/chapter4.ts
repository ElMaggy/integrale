import { t } from '../i18n';
import { bad, best, ok } from './types';
import type { Chapter } from './types';

/** Kapitel 4: Spiel nach dem Flop. */
export const chapter4 = (): Chapter => ({
  id: 4,
  title: t('Nach dem Flop', 'After the flop'),
  summary: t('Wie stark ist dein Treffer wirklich, wann setzt du weiter, und wie spielst du unfertige Hände?', 'How strong is your hit really, when do you keep betting, and how do you play unfinished hands?'),
  lessons: [
    {
      id: '4.1',
      title: t('Treffer einschätzen', 'Judging your hit'),
      goal: t('Stärke hängt vom Tisch und von den Aktionen der Gegner ab, nicht nur von den eigenen Karten.', 'Strength depends on the board and on what opponents do, not just on your own cards.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'As Kd', board: 'Kh 8c 3d', pot: 650, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('Du hast vor dem Flop erhöht, der Big Blind ist mitgegangen und checkt jetzt. Du hast das höchste Paar mit bester Beikarte.', 'You raised before the flop, the big blind called and now checks. You have top pair with the best kicker.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Welche schwächeren Hände würden einen Einsatz bezahlen?', 'Which weaker hands would pay off a bet?'),
          options: [
            best('Bet 350', t('Schwächere Könige und Paare zahlen. Mit der besten Hand soll Geld in den Pot.', 'Weaker kings and pairs pay. With the best hand you want money in the pot.')),
            ok('Check', t('Kein Drama auf diesem trockenen Tisch, aber du lässt Geld liegen.', 'No drama on this dry board, but you leave money on the table.')),
            bad('All-in', t('10.000 in einen Pot von 650: Damit folden alle schwächeren Hände, und nur bessere gehen mit.', '10,000 into a pot of 650: all weaker hands fold, and only better ones call.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Qs Qd', board: 'Jh 9h 4c', pot: 650, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('Dein Paar Damen ist höher als jede Karte auf dem Tisch. Der Tisch bietet aber Straßen- und Flush-Möglichkeiten.', 'Your pair of queens is higher than any card on the board. But the board offers straight and flush possibilities.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Was passiert, wenn du checkst und ein Herz, eine Zehn oder ein König kommt?', 'What happens if you check and a heart, a ten or a king comes?'),
          options: [
            ok('Check', t('Zu passiv: Jede Karte kostenlos kann deine Hand entwerten.', 'Too passive: every free card can devalue your hand.')),
            bad('Bet 100', t('Zu billig: Für 100 lohnt sich jeder Draw.', 'Too cheap: for 100 every draw is worth it.')),
            best('Bet 450', t('Du bist vorn, und Draws sollen für die nächste Karte bezahlen.', 'You are ahead, and draws should pay for the next card.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Ad Qc', board: '9s 8s 7h', pot: 1050, bets: { SB: 300, BB: 300 }, in: ['SB', 'BB'], actions: { SB: 'Bet 300', BB: 'Call 300' } },
          intro: t('Du hast nichts getroffen. Der eine Gegner setzt, der andere geht mit.', 'You missed. One opponent bets, the other calls.'),
          question: t('Was tust du mit Ass-Dame?', 'What do you do with ace-queen?'),
          tip: t('Zwei Gegner zeigen Interesse an einem Tisch voller Straßen- und Flush-Chancen.', 'Two opponents show interest on a board full of straight and flush chances.'),
          options: [
            bad('Call 300', t('Selbst wenn du ein Ass oder eine Dame triffst, bist du hier oft schon geschlagen.', 'Even if you hit an ace or a queen, you are often already beaten here.')),
            bad('Raise 1.000', t('Gegen zwei Spieler auf diesem Tisch foldet kaum jemand.', 'Against two players on this board hardly anyone folds.')),
            best('Fold', t('Schöne Starthand, aber auf diesem Tisch gegen zwei Spieler wertlos. Loslassen können spart am meisten.', 'A nice starting hand, but worthless on this board against two players. Letting go saves the most.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Kc Td', board: 'Ks 9h 4d 2c', pot: 2700, bets: { BTN: 450, BB: 1350 }, in: ['BB'], labels: { BB: t('Fels', 'Rock') }, actions: { BB: 'Raise 1350' } },
          intro: t('Turn. Du hast Flop und Turn gesetzt. Jetzt erhöht ein sehr vorsichtiger Spieler ("Fels") deutlich.', 'Turn. You bet the flop and the turn. Now a very cautious player (a "rock") raises big.'),
          question: t('Was tust du mit König-Zehn?', 'What do you do with king-ten?'),
          tip: t('Mit welchen Händen erhöht ein vorsichtiger Spieler am Turn?', 'With which hands does a cautious player raise on the turn?'),
          options: [
            ok('Call 900', t('Verständlich, aber meist bezahlst du damit nur, um eine bessere Hand zu sehen.', 'Understandable, but mostly you are paying to be shown a better hand.')),
            best('Fold', t('Eine Erhöhung am Turn von einem Felsen heißt fast immer zwei Paare oder besser.', 'A turn raise from a rock almost always means two pair or better.')),
            bad('All-in', t('Er geht nur mit Händen mit, die dich schlagen.', 'He only calls with hands that beat you.')),
          ],
        },
      ],
    },
    {
      id: '4.2',
      title: t('Continuation Bet', 'Continuation bet'),
      goal: t('Wer vor dem Flop erhöht hat, setzt oft weiter, aber nicht blind.', 'The pre-flop raiser often keeps betting, but not blindly.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'Ah Kc', board: 'Qd 7s 2h', pot: 650, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('Du hast vor dem Flop erhöht und nichts getroffen. Der einzige Gegner checkt.', 'You raised before the flop and missed. Your only opponent checks.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Auch der Gegner hat meistens nichts getroffen, und du hast vorher Stärke gezeigt.', 'Your opponent has usually missed too, and you showed strength earlier.'),
          options: [
            best('Bet 200', t('Ein kleiner Einsatz reicht: Auf diesem trockenen Tisch gibt er oft sofort auf.', 'A small bet is enough: on this dry board he often gives up right away.')),
            ok('Check', t('Möglich, du hast ja zwei hohe Karten. Du verschenkst aber einen leichten Pot.', 'Possible, since you have two high cards. But you pass up an easy pot.')),
            bad('All-in', t('Riesiges Risiko für einen kleinen Pot.', 'A huge risk for a small pot.')),
          ],
        },
        {
          spot: { pos: 'CO', hero: 'Ah Kh', board: '9c 8c 7d', pot: 1250, in: ['BTN', 'SB', 'BB'], actions: { SB: 'Check', BB: 'Check' } },
          intro: t('Du hast erhöht, drei Spieler sind mitgegangen. Der Flop hilft dir gar nicht, vielen anderen Händen aber sehr.', 'You raised and three players called. The flop does not help you at all, but helps many other hands a lot.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Wie wahrscheinlich ist es, dass drei Gegner auf diesem Tisch alle folden?', 'How likely is it that three opponents all fold on this board?'),
          options: [
            best('Check', t('Viele Gegner, gefährlicher Tisch, nichts getroffen: nicht weitersetzen.', 'Many opponents, a dangerous board, nothing hit: do not keep betting.')),
            bad('Bet 400', t('Gegen drei Spieler auf einem so verbundenen Tisch foldet fast nie jeder.', 'Against three players on such a connected board, hardly ever does everyone fold.')),
            bad('Bet 1.250', t('Je größer der Bluff, desto teurer wird er, wenn einer etwas hat.', 'The bigger the bluff, the more it costs when someone has something.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: '7h 6h', board: 'Ad Kc 2s', pot: 850, bets: { BTN: 200 }, in: ['BTN'], actions: { BTN: 'Bet 200' } },
          intro: t('Diesmal hat der Button erhöht, und du bist mitgegangen. Er setzt auf dem Flop weiter.', 'This time the button raised and you called. He keeps betting on the flop.'),
          question: t('Was tust du mit 7-6?', 'What do you do with 7-6?'),
          tip: t('Hast du ein Paar, einen Draw oder irgendeinen Grund weiterzuspielen?', 'Do you have a pair, a draw or any reason to continue?'),
          options: [
            best('Fold', t('Kein Paar, kein Draw, und Ass und König passen gut zu seinen Händen. Billig aufgeben.', 'No pair, no draw, and the ace and king fit his hands well. Give up cheaply.')),
            bad('Call 200', t('Wofür? Du hast keine Karte, die dir wirklich hilft.', 'What for? There is no card that really helps you.')),
            bad('Raise 700', t('Ein Bluff genau dort, wo er am häufigsten etwas hat.', 'A bluff exactly where he most often has something.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Jd Jc', board: 'As 8d 3c', pot: 650, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('Du hast mit zwei Buben erhöht. Auf dem Flop liegt ein Ass, der Gegner checkt.', 'You raised with two jacks. There is an ace on the flop, and your opponent checks.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Welche Hände gehen mit, wenn du setzt? Sind die schlechter oder besser als Buben?', 'Which hands call when you bet? Are they worse or better than jacks?'),
          options: [
            best('Check', t('Hat er ein Ass, verlierst du wenig. Hat er keins, gewinnst du am Ende oft trotzdem.', 'If he has an ace you lose little. If he does not, you often still win at the end.')),
            ok('Bet 200', t('Ein kleiner Einsatz geht. Wird er bezahlt, bist du aber oft hinten.', 'A small bet is fine. But if it gets called, you are often behind.')),
            bad('Bet 650', t('Schwächere Hände folden, Asse gehen mit: Du gewinnst wenig und verlierst viel.', 'Weaker hands fold, aces call: you win little and lose a lot.')),
          ],
        },
      ],
    },
    {
      id: '4.3',
      title: t('Draws spielen', 'Playing draws'),
      goal: t('Unfertige Hände günstig oder aggressiv spielen, und aufgeben, wenn sie verfehlen.', 'Play unfinished hands cheaply or aggressively, and give up when they miss.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'Ah 8h', board: 'Kh 5h 2c', pot: 650, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('Du hast den Flush Draw mit dem Ass. Der Gegner checkt zu dir.', 'You have the flush draw with the ace. Your opponent checks to you.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Ein Einsatz kann auf zwei Arten gewinnen: Er foldet sofort, oder du triffst später.', 'A bet can win in two ways: he folds right away, or you hit later.'),
          options: [
            ok('Check', t('Die Gratiskarte ist in Ordnung. Du lässt aber die Chance aus, den Pot sofort zu gewinnen.', 'Taking the free card is fine. But you pass up the chance to win the pot right away.')),
            best('Bet 350', t('Halb-Bluff: Oft foldet er sofort, und wenn nicht, hast du 9 Outs auf die beste Hand.', 'Semi-bluff: he often folds right away, and if not you have 9 outs to the best hand.')),
            bad('All-in', t('Unnötig: Ein normaler Einsatz erreicht dasselbe mit viel weniger Risiko.', 'Unnecessary: a normal bet achieves the same with far less risk.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Jc Td', board: '9h 8s 2d', pot: 800, bets: { BB: 150 }, in: ['BB'], actions: { BB: 'Bet 150' } },
          intro: t('Du hast die offene Straße (8 Outs). Der Gegner setzt klein: 150 in 650.', 'You have the open-ended straight draw (8 outs). Your opponent bets small: 150 into 650.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Preis: 150 durch 950. Chance mit der nächsten Karte: 8 mal 2.', 'Price: 150 over 950. Chance with the next card: 8 times 2.'),
          options: [
            bad('Fold', t('Du brauchst 16 % und hast 16 % schon mit der nächsten Karte, dazu Position.', 'You need 16% and have 16% with the next card alone, plus position.')),
            ok('Raise 600', t('Als Halb-Bluff spielbar. Bei so billigem Preis ist der Call aber einfacher.', 'Playable as a semi-bluff. With such a cheap price the call is simpler.')),
            best('Call 150', t('Der Preis stimmt, und wenn du triffst, sieht man deiner Hand die Straße kaum an.', 'The price is right, and when you hit, your straight is well hidden.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Ah 8h', board: 'Kh 5h 2c Jd 3s', pot: 1200, bets: { BB: 400 }, in: ['BB'], actions: { BB: 'Bet 400' } },
          intro: t('River. Dein Flush ist nicht gekommen, du hast nur Ass hoch. Der Gegner setzt 400.', 'River. Your flush did not come in; you only have ace high. Your opponent bets 400.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Es kommt keine Karte mehr. Was schlägst du jetzt noch?', 'No more cards are coming. What do you still beat?'),
          options: [
            bad('Call 400', t('Ass hoch schlägt nur einen reinen Bluff. Dafür ist der Preis zu hoch.', 'Ace high only beats a pure bluff. The price is too high for that.')),
            best('Fold', t('Ein verfehlter Draw ist am River nichts mehr wert. Aufgeben ist kein Fehler, sondern Routine.', 'A missed draw is worth nothing on the river. Giving up is not a mistake but routine.')),
            bad('Raise 1.200', t('Ein teurer Bluff gegen jemanden, der gerade selbst Stärke zeigt.', 'An expensive bluff against someone who is showing strength himself.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Ah 8h', board: 'Kh 5h 2c 9h', pot: 800, bets: { BB: 300 }, in: ['BB'], actions: { BB: 'Bet 300' } },
          intro: t('Turn. Diesmal ist das Herz gekommen: Du hast den höchsten Flush. Der Gegner setzt 300 in 500.', 'Turn. This time the heart came: you have the highest flush. Your opponent bets 300 into 500.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Du hast im Moment die bestmögliche Hand. Wie kommt am meisten Geld in den Pot?', 'Right now you have the best possible hand. How does the most money get into the pot?'),
          options: [
            best('Raise 900', t('Beste Hand, und er zeigt Interesse: jetzt den Pot groß machen.', 'Best hand, and he shows interest: make the pot big now.')),
            ok('Call 300', t('Geht, um ihn weiter setzen zu lassen. Am River wird aber oft nichts mehr bezahlt.', 'Fine to let him keep betting. But on the river you often do not get paid any more.')),
            bad('Fold', t('Du hast die beste Hand, die es hier gibt.', 'You have the best hand possible here.')),
          ],
        },
      ],
    },
  ],
});
