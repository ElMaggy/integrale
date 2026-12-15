import { t } from '../i18n';
import { bad, best, ok } from './types';
import type { Chapter } from './types';

/** Kapitel 3: Outs und Pot Odds. */
export const chapter3 = (): Chapter => ({
  id: 3,
  title: t('Outs und Pot Odds', 'Outs and pot odds'),
  summary: t('Wie oft triffst du, und ist der Preis dafür in Ordnung? Mit zwei Faustregeln rechnest du das am Tisch.', 'How often do you hit, and is the price right? Two rules of thumb let you work it out at the table.'),
  lessons: [
    {
      id: '3.1',
      title: t('Outs zählen', 'Counting outs'),
      goal: t('Outs sind die Karten, die deine Hand zur wahrscheinlich besten machen.', 'Outs are the cards that turn your hand into the likely best one.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'Ah 8h', board: 'Kh 5h 2c', pot: 500, in: ['BB'] },
          intro: t('Du hast vier Herzkarten: zwei auf der Hand, zwei auf dem Tisch. Eine fehlt zum Flush.', 'You have four hearts: two in your hand, two on the board. One more makes a flush.'),
          question: t('Wie viele Outs hast du auf den Flush?', 'How many outs do you have for the flush?'),
          tip: t('Jede Farbe hat 13 Karten. Wie viele Herz siehst du schon?', 'Each suit has 13 cards. How many hearts can you already see?'),
          options: [
            bad('8', t('13 Herz minus die 4, die du siehst.', '13 hearts minus the 4 you can see.')),
            best('9', t('13 Herz minus 4 sichtbare sind 9 Outs. Diese Zahl brauchst du ständig.', '13 hearts minus 4 visible ones are 9 outs. You will need this number all the time.')),
            bad('13', t('Vier der 13 Herzkarten liegen schon offen.', 'Four of the 13 hearts are already showing.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: '9c 8d', board: '7h 6s Kd', pot: 500, in: ['BB'] },
          intro: t('Du hast 6-7-8-9. Eine Fünf oder eine Zehn macht die Straße.', 'You have 6-7-8-9. A five or a ten completes the straight.'),
          question: t('Wie viele Outs hast du?', 'How many outs do you have?'),
          tip: t('Zwei Ränge helfen dir, und jeden Rang gibt es viermal.', 'Two ranks help you, and each rank comes four times.'),
          options: [
            bad('4', t('Das wäre nur ein Rang. Dir helfen zwei: Fünf und Zehn.', 'That would be one rank only. Two help you: five and ten.')),
            bad('9', t('9 sind es beim Flush. Hier sind es zwei Ränge mal vier Karten.', '9 is the flush number. Here it is two ranks times four cards.')),
            best('8', t('Vier Fünfen plus vier Zehnen. Eine Straße, die an beiden Enden offen ist, hat 8 Outs.', 'Four fives plus four tens. A straight draw open at both ends has 8 outs.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Jd Ts', board: '8c 7h 2s', pot: 500, in: ['BB'] },
          intro: t('Du hast 7-8, dann eine Lücke, dann 10-Bube. Nur die Neun füllt die Lücke.', 'You have 7-8, then a gap, then 10-jack. Only a nine fills the gap.'),
          question: t('Wie viele Outs hast du auf die Straße?', 'How many outs do you have for the straight?'),
          tip: t('Nur ein einziger Rang hilft.', 'Only a single rank helps.'),
          options: [
            best('4', t('Nur die vier Neunen. Eine Straße mit Lücke ("Gutshot") trifft selten.', 'Only the four nines. A straight draw with a gap (a "gutshot") rarely hits.')),
            bad('8', t('8 wären es mit zwei offenen Enden. Hier fehlt genau eine Karte in der Mitte.', 'It would be 8 with two open ends. Here exactly one card in the middle is missing.')),
            bad('2', t('Jeden Rang gibt es viermal im Deck.', 'Each rank comes four times in the deck.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: '9h 8h', board: '7h 6h Kc', pot: 500, in: ['BB'] },
          intro: t('Jetzt beides zugleich: vier Herz und 6-7-8-9.', 'Now both at once: four hearts and 6-7-8-9.'),
          question: t('Wie viele Outs hast du insgesamt?', 'How many outs do you have in total?'),
          tip: t('Zähle keine Karte doppelt: Die Herz-Fünf und die Herz-Zehn stecken schon in den Flush-Outs.', 'Do not count a card twice: the five and ten of hearts are already among the flush outs.'),
          options: [
            bad('9', t('Das sind nur die Flush-Outs. Die Straße kommt dazu.', 'Those are the flush outs only. The straight comes on top.')),
            bad('17', t('9 plus 8, aber Herz-Fünf und Herz-Zehn wurden doppelt gezählt.', '9 plus 8, but the five and ten of hearts were counted twice.')),
            best('15', t('9 Herz plus 6 weitere Fünfen und Zehnen. Mit 15 Outs triffst du öfter, als du verfehlst.', '9 hearts plus 6 more fives and tens. With 15 outs you hit more often than you miss.')),
          ],
        },
      ],
    },
    {
      id: '3.2',
      title: t('Pot Odds', 'Pot odds'),
      goal: t('Der Preis eines Calls: Einsatz geteilt durch den Pot nach deinem Call.', 'The price of a call: the bet divided by the pot after your call.'),
      scenarios: [
        {
          spot: { pos: 'BB', hero: 'Jc Td', board: 'Kh 9s 4d', pot: 400, bets: { BTN: 100 }, in: ['BTN'], actions: { BTN: 'Bet 100' } },
          intro: t('Im Pot lagen 300, der Gegner setzt 100. Jetzt liegen 400 in der Mitte, und du müsstest 100 zahlen.', 'There were 300 in the pot, your opponent bets 100. Now 400 are in the middle, and you would have to pay 100.'),
          question: t('Wie oft musst du mindestens gewinnen, damit sich der Call lohnt?', 'How often do you need to win at least for the call to pay off?'),
          tip: t('Dein Einsatz geteilt durch den ganzen Pot nach deinem Call: 100 durch 500.', 'Your bet divided by the whole pot after your call: 100 over 500.'),
          options: [
            best('20 %', t('100 durch 500. Du zahlst ein Fünftel des Pots, also musst du jedes fünfte Mal gewinnen.', '100 over 500. You pay a fifth of the pot, so you need to win one time in five.')),
            bad('25 %', t('Das wäre 100 durch 400. Dein eigener Call zählt zum Pot dazu.', 'That would be 100 over 400. Your own call counts towards the pot.')),
            bad('33 %', t('So teuer ist erst ein Einsatz in Potgröße.', 'Only a pot-sized bet is that expensive.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Jc Td', board: 'Kh 9s 4d', pot: 600, bets: { BTN: 200 }, in: ['BTN'], actions: { BTN: 'Bet 200' } },
          intro: t('Jetzt setzt der Gegner den halben Pot: 200 in 400.', 'Now your opponent bets half the pot: 200 into 400.'),
          question: t('Wie oft musst du gewinnen?', 'How often do you need to win?'),
          tip: t('200 durch (600 + 200).', '200 over (600 + 200).'),
          options: [
            bad('50 %', t('Halber Pot heißt nicht halbe Gewinnchance: Du zahlst 200 und kannst 600 gewinnen.', 'Half pot does not mean half the winning chance: you pay 200 and can win 600.')),
            bad('33 %', t('Das gilt bei einem Einsatz in Potgröße.', 'That holds for a pot-sized bet.')),
            best('25 %', t('200 durch 800. Merke: halber Pot kostet 25 %.', '200 over 800. Remember: half pot costs 25%.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Jc Td', board: 'Kh 9s 4d', pot: 800, bets: { BTN: 400 }, in: ['BTN'], actions: { BTN: 'Bet 400' } },
          intro: t('Diesmal setzt er den ganzen Pot: 400 in 400.', 'This time he bets the whole pot: 400 into 400.'),
          question: t('Wie oft musst du gewinnen?', 'How often do you need to win?'),
          tip: t('400 durch (800 + 400).', '400 over (800 + 400).'),
          options: [
            bad('25 %', t('Das war der halbe Pot.', 'That was half pot.')),
            best('33 %', t('400 durch 1.200. Merke: ganzer Pot kostet ein Drittel.', '400 over 1,200. Remember: a full pot bet costs a third.')),
            bad('50 %', t('50 % bräuchtest du erst bei einem riesigen Übereinsatz.', 'You would only need 50% against a huge overbet.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Ah 8h', board: 'Kh 5h 2c', pot: 500, in: ['BB'] },
          intro: t('Zurück zum Flush Draw mit 9 Outs. Es kommen noch zwei Karten (Turn und River).', 'Back to the flush draw with 9 outs. Two cards are still to come (turn and river).'),
          question: t('Wie oft triffst du ungefähr bis zum River?', 'Roughly how often do you hit by the river?'),
          tip: t('Faustregel: Outs mal 4 bei zwei Karten, Outs mal 2 bei einer Karte.', 'Rule of thumb: outs times 4 with two cards to come, outs times 2 with one card.'),
          options: [
            best(t('etwa 36 %', 'about 36%'), t('9 mal 4. Für nur eine Karte rechnest du 9 mal 2, also etwa 18 %.', '9 times 4. For a single card you take 9 times 2, about 18%.')),
            bad(t('etwa 18 %', 'about 18%'), t('Das ist Outs mal 2 und gilt für nur eine Karte.', 'That is outs times 2 and applies to one card only.')),
            bad(t('etwa 50 %', 'about 50%'), t('So oft trifft ein Flush Draw nicht: gut ein Drittel.', 'A flush draw does not hit that often: a bit more than a third.')),
          ],
        },
      ],
    },
    {
      id: '3.3',
      title: t('Rechnet sich der Call?', 'Does the call pay off?'),
      goal: t('Trefferchance mit dem Preis vergleichen: Chance größer als Preis heißt Call.', 'Compare your chance of hitting with the price: chance above price means call.'),
      scenarios: [
        {
          spot: { pos: 'BB', hero: 'Ah 8h', board: 'Kh 5h 2c Jd', pot: 600, bets: { BTN: 300 }, in: ['BTN'], stacks: { BTN: 0 }, actions: { BTN: 'All-in 300' } },
          intro: t('Turn. Der Gegner geht mit seinen letzten 300 in einen Pot von 300 All-in. Du hast den Flush Draw, es kommt noch eine Karte.', 'Turn. Your opponent moves all-in with his last 300 into a pot of 300. You have the flush draw, with one card to come.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Preis: 300 durch 900. Chance mit einer Karte: 9 Outs mal 2.', 'Price: 300 over 900. Chance with one card: 9 outs times 2.'),
          options: [
            bad('Call 300', t('Du brauchst 33 % und triffst nur etwa 18 %. Auf Dauer verlierst du damit Chips.', 'You need 33% and hit only about 18%. Over time that loses chips.')),
            best('Fold', t('Etwa 18 % Chance gegen 33 % Preis: zu teuer. Mehr als diesen Pot kannst du auch nicht gewinnen.', 'About 18% chance against a 33% price: too expensive. You cannot win more than this pot either.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Ah 8h', board: 'Kh 5h 2c', pot: 500, bets: { BTN: 100 }, in: ['BTN'], actions: { BTN: 'Bet 100' } },
          intro: t('Flop. Der Gegner setzt nur 100 in einen Pot von 400. Du hast den Flush Draw.', 'Flop. Your opponent bets just 100 into a pot of 400. You have the flush draw.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Preis: 100 durch 600. Chance schon mit der nächsten Karte: 9 mal 2.', 'Price: 100 over 600. Chance with the very next card: 9 times 2.'),
          options: [
            bad('Fold', t('Du brauchst nur etwa 17 % und triffst schon mit der nächsten Karte in 18 % der Fälle.', 'You need only about 17% and hit 18% of the time with the next card alone.')),
            best('Call 100', t('17 % Preis gegen 18 % Chance, und wenn du triffst, gewinnst du meist noch mehr dazu.', '17% price against an 18% chance, and when you hit you usually win even more.')),
            ok('Raise 400', t('Als Halb-Bluff möglich. Der billige Call ist hier aber die einfachere, sichere Wahl.', 'Possible as a semi-bluff. The cheap call is the simpler, safer choice here.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: 'Jd Ts', board: '8c 7h 2s Kd', pot: 700, bets: { BTN: 300 }, in: ['BTN'], actions: { BTN: 'Bet 300' } },
          intro: t('Turn. Du hast nur die Straße mit Lücke (4 Outs). Der Gegner setzt 300 in 400.', 'Turn. You only have the gutshot (4 outs). Your opponent bets 300 into 400.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('4 Outs mal 2 bei einer Karte. Preis: 300 durch 1.000.', '4 outs times 2 with one card. Price: 300 over 1,000.'),
          options: [
            best('Fold', t('Etwa 8 % Chance gegen 30 % Preis. Das ist nicht einmal knapp.', 'About 8% chance against a 30% price. That is not even close.')),
            bad('Call 300', t('Du triffst nur jedes zwölfte Mal und zahlst fast ein Drittel des Pots.', 'You hit only one time in twelve and pay almost a third of the pot.')),
            bad('Raise 900', t('Ein teurer Bluff mit fast keiner Chance, falls er mitgeht.', 'An expensive bluff with almost no chance if he calls.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: '9c 8d', board: '7h 6s Kd', pot: 800, bets: { BTN: 200 }, in: ['BTN'], stacks: { BTN: 0 }, actions: { BTN: 'All-in 200' } },
          intro: t('Flop. Der Gegner geht mit seinen letzten 200 in einen Pot von 600 All-in. Du hast die offene Straße (8 Outs) und siehst bei einem Call beide Karten.', 'Flop. Your opponent moves all-in with his last 200 into a pot of 600. You have the open-ended straight draw (8 outs) and would see both cards after a call.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Er ist All-in: Du siehst Turn und River ohne weiteren Einsatz. Also Outs mal 4.', 'He is all-in: you see turn and river without another bet. So outs times 4.'),
          options: [
            best('Call 200', t('Etwa 32 % Chance gegen 20 % Preis: ein klarer Call.', 'About 32% chance against a 20% price: a clear call.')),
            bad('Fold', t('Du brauchst 20 % und triffst in etwa 32 % der Fälle. Folden verschenkt hier Geld.', 'You need 20% and hit about 32% of the time. Folding gives money away here.')),
          ],
        },
      ],
    },
  ],
});
