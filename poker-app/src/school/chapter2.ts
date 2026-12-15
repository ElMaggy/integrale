import { t } from '../i18n';
import { bad, best, ok } from './types';
import type { Chapter } from './types';

/** Kapitel 2: Starthände und Position. */
export const chapter2 = (): Chapter => ({
  id: 2,
  title: t('Starthände und Position', 'Starting hands and position'),
  summary: t('Welche Hände du spielst, hängt davon ab, wo du sitzt und was vor dir passiert ist.', 'Which hands you play depends on where you sit and what happened before you.'),
  lessons: [
    {
      id: '2.1',
      title: t('Starthände', 'Starting hands'),
      goal: t('Schwache Hände wegwerfen, starke Hände erhöhen.', 'Throw away weak hands, raise strong ones.'),
      scenarios: [
        {
          spot: { pos: 'UTG', hero: '7c 2d', pot: 150, bets: { SB: 50, BB: 100 }, in: ['MP', 'CO', 'BTN', 'SB', 'BB'] },
          intro: t('Du bist als Erster dran (UTG). Fünf Spieler kommen nach dir.', 'You are first to act (UTG). Five players act after you.'),
          question: t('Was tust du mit 7-2 in verschiedenen Farben?', 'What do you do with 7-2 offsuit?'),
          tip: t('Zwei niedrige Karten ohne Verbindung und ohne gleiche Farbe.', 'Two low cards, not connected and not suited.'),
          options: [
            best('Fold', t('Die schwächste Starthand. Folden kostet nichts und ist hier immer richtig.', 'The weakest starting hand. Folding costs nothing and is always right here.')),
            bad('Call 100', t('Auch billig mitgehen kostet auf Dauer: Diese Hand trifft fast nie etwas Gutes.', 'Even calling cheaply costs money over time: this hand almost never hits anything good.')),
            bad('Raise 300', t('Mit Müll gegen fünf Spieler zu erhöhen verbrennt Chips.', 'Raising with trash into five players burns chips.')),
          ],
        },
        {
          spot: { pos: 'CO', hero: 'As Ad', pot: 150, bets: { SB: 50, BB: 100 }, in: ['BTN', 'SB', 'BB'] },
          intro: t('Zwei Spieler haben gefoldet. Du hast zwei Asse, die beste Starthand.', 'Two players folded. You have two aces, the best starting hand.'),
          question: t('Wie spielst du sie?', 'How do you play them?'),
          tip: t('Mit der besten Hand soll Geld in den Pot, und zwar von wenigen Gegnern.', 'With the best hand you want money in the pot, from few opponents.'),
          options: [
            bad('Call 100', t('Nur mitgehen lädt viele Gegner billig ein. Gegen mehrere verlieren selbst Asse oft.', 'Just calling invites many opponents in cheaply. Against several, even aces often lose.')),
            best('Raise 300', t('Erhöhen baut den Pot auf und dünnt das Feld aus.', 'Raising builds the pot and thins the field.')),
            bad('Fold', t('Die beste Starthand wirft man nie weg.', 'You never throw away the best starting hand.')),
          ],
        },
        {
          spot: { pos: 'UTG', hero: 'Ks 9d', pot: 150, bets: { SB: 50, BB: 100 }, in: ['MP', 'CO', 'BTN', 'SB', 'BB'] },
          intro: t('Wieder als Erster dran. König-Neun sieht ordentlich aus.', 'First to act again. King-nine looks decent.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Wenn du einen König triffst: Wie gut ist dann deine Beikarte?', 'If you hit a king: how good is your side card then?'),
          options: [
            best('Fold', t('Triffst du den König, verlierst du oft gegen K-D, K-B oder A-K. Früh am Tisch weg damit.', 'When you hit the king you often lose to K-Q, K-J or A-K. Fold it in early position.')),
            bad('Raise 300', t('Aus früher Position zu schwach: Wer mitgeht, hat oft König mit besserer Beikarte.', 'Too weak from early position: callers often have a king with a better kicker.')),
            bad('Call 100', t('Mitgehen löst das Problem nicht: Die Hand bleibt nach dem Flop schwierig.', 'Calling does not fix it: the hand stays difficult after the flop.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: '8h 8d', pot: 150, bets: { SB: 50, BB: 100 }, in: ['SB', 'BB'] },
          intro: t('Alle vor dir haben gefoldet. Du sitzt am Button mit einem Paar Achten.', 'Everyone before you folded. You are on the button with a pair of eights.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Nur noch die zwei Blinds sind übrig, und du hast schon ein Paar.', 'Only the two blinds are left, and you already have a pair.'),
          options: [
            bad('Fold', t('Ein mittleres Paar ist gegen zwei zufällige Hände klar vorn.', 'A medium pair is clearly ahead of two random hands.')),
            ok('Call 100', t('Spielbar, aber du verschenkst die Chance, die Blinds sofort zu gewinnen.', 'Playable, but you give up the chance to win the blinds right away.')),
            best('Raise 250', t('Du bist wahrscheinlich vorn und gewinnst oft sofort die Blinds.', 'You are probably ahead and often win the blinds right away.')),
          ],
        },
      ],
    },
    {
      id: '2.2',
      title: t('Position', 'Position'),
      goal: t('Verstehen, warum dieselbe Hand je nach Sitz anders gespielt wird.', 'Understand why the same hand is played differently depending on your seat.'),
      scenarios: [
        {
          spot: { pos: 'BTN', hero: 'Qs Td', pot: 150, bets: { SB: 50, BB: 100 }, in: ['SB', 'BB'] },
          intro: t('Alle haben zu dir gefoldet. Du sitzt am Button.', 'Everyone folded to you. You are on the button.'),
          question: t('Was tust du mit Dame-Zehn?', 'What do you do with queen-ten?'),
          tip: t('Am Button handelst du nach dem Flop immer als Letzter.', 'On the button you always act last after the flop.'),
          options: [
            best('Raise 250', t('Am Button reicht diese Hand: nur zwei Gegner, und du handelst später immer zuletzt.', 'On the button this hand is good enough: only two opponents, and you always act last later on.')),
            ok('Fold', t('Kein Unglück, aber zu vorsichtig: Hier lässt du leichte Gewinne liegen.', 'No disaster, but too cautious: you are leaving easy wins behind.')),
            bad('Call 100', t('Nur mitgehen gibt den Blinds einen billigen Flop und dir keine Chance, sofort zu gewinnen.', 'Just calling gives the blinds a cheap flop and you no chance to win right away.')),
          ],
        },
        {
          spot: { pos: 'UTG', hero: 'Qs Td', pot: 150, bets: { SB: 50, BB: 100 }, in: ['MP', 'CO', 'BTN', 'SB', 'BB'] },
          intro: t('Dieselbe Hand, aber jetzt bist du als Erster dran.', 'The same hand, but now you are first to act.'),
          question: t('Was tust du mit Dame-Zehn?', 'What do you do with queen-ten?'),
          tip: t('Fünf Spieler kommen noch, und die meisten handeln nach dem Flop nach dir.', 'Five players are still to come, and most of them act after you post-flop.'),
          options: [
            bad('Raise 300', t('Gegen fünf Spieler und ohne Position ist die Hand zu schwach.', 'Against five players and out of position the hand is too weak.')),
            bad('Call 100', t('Mitgehen macht es nicht besser: schwache Hand, schlechter Sitz.', 'Calling does not improve it: weak hand, bad seat.')),
            best('Fold', t('Früh am Tisch spielst du nur starke Hände. Dieselbe Hand ist am Button ein Raise.', 'In early position you play only strong hands. The same hand is a raise on the button.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Jh Tc', board: 'Kd 8s 3c', pot: 550, in: ['BB'], actions: { BB: 'Check' } },
          intro: t('Du sitzt am Button, der Gegner musste vor dir handeln und hat gecheckt.', 'You are on the button; your opponent had to act before you and checked.'),
          question: t('Warum ist der Button der beste Sitz?', 'Why is the button the best seat?'),
          tip: t('Was weißt du schon, bevor du dich entscheiden musst?', 'What do you already know before you have to decide?'),
          options: [
            bad(t('Man bekommt dort bessere Karten', 'You get better cards there'), t('Die Karten sind auf jedem Sitz gleich zufällig.', 'The cards are equally random in every seat.')),
            best(t('Man handelt nach dem Flop immer zuletzt', 'You always act last after the flop'), t('Du siehst zuerst, was die Gegner tun, und entscheidest dann. Das ist bares Geld wert.', 'You see what your opponents do first and decide afterwards. That is worth real money.')),
            bad(t('Man zahlt nie Blinds', 'You never pay blinds'), t('Das stimmt für diese Hand, ist aber nicht der Grund: Der Vorteil ist die Information.', 'True for this hand, but not the reason: the advantage is information.')),
          ],
        },
        {
          spot: { pos: 'SB', hero: 'Ad 4c', pot: 150, bets: { SB: 50, BB: 100 }, in: ['BB'] },
          intro: t('Alle haben gefoldet. Nur der Big Blind ist noch übrig.', 'Everyone folded. Only the big blind is left.'),
          question: t('Was tust du mit Ass-Vier?', 'What do you do with ace-four?'),
          tip: t('Gegen eine einzige zufällige Hand ist ein Ass meistens vorn.', 'Against a single random hand an ace is usually ahead.'),
          options: [
            bad('Fold', t('Gegen nur einen Gegner mit Zufallshand ist ein Ass zu gut zum Wegwerfen.', 'Against a single opponent with a random hand an ace is too good to throw away.')),
            ok('Call 50', t('Geht, aber du spielst danach ohne Position und ohne Initiative.', 'Fine, but afterwards you play out of position and without the initiative.')),
            best('Raise 300', t('Du bist meist vorn, und oft gibt der Big Blind einfach auf.', 'You are usually ahead, and the big blind often just gives up.')),
          ],
        },
      ],
    },
    {
      id: '2.3',
      title: t('Auf Erhöhungen reagieren', 'Reacting to raises'),
      goal: t('Nach einer Erhöhung braucht man eine bessere Hand als zum Eröffnen.', 'After a raise you need a better hand than for opening.'),
      scenarios: [
        {
          spot: { pos: 'MP', hero: 'Ad Jc', pot: 450, bets: { SB: 50, BB: 100, UTG: 300 }, in: ['UTG', 'CO', 'BTN', 'SB', 'BB'], actions: { UTG: 'Raise 300' } },
          intro: t('Der Spieler vor dir erhöht aus der frühesten Position auf 300.', 'The player before you raises to 300 from the earliest position.'),
          question: t('Was tust du mit Ass-Bube?', 'What do you do with ace-jack?'),
          tip: t('Wer als Erster erhöht, hat meist eine starke Hand. Welche Asse spielt er?', 'Someone raising first usually has a strong hand. Which aces does he play?'),
          options: [
            ok('Call 300', t('Spielbar, aber gefährlich: Triffst du das Ass, hat er oft A-K oder A-D.', 'Playable but dangerous: when you hit the ace he often has A-K or A-Q.')),
            bad('Raise 900', t('Damit folden nur schwächere Hände, und die besseren erhöhen noch einmal.', 'Only weaker hands fold to that, and the better ones raise again.')),
            best('Fold', t('Gegen eine frühe Erhöhung ist A-B oft "dominiert": gleiches Ass, schlechtere Beikarte.', 'Against an early raise A-J is often "dominated": same ace, worse kicker.')),
          ],
        },
        {
          spot: { pos: 'BTN', hero: 'Kh Kd', pot: 450, bets: { SB: 50, BB: 100, CO: 300 }, in: ['CO', 'SB', 'BB'], actions: { CO: 'Raise 300' } },
          intro: t('Der Spieler rechts von dir erhöht auf 300. Du hast zwei Könige.', 'The player to your right raises to 300. You have two kings.'),
          question: t('Was tust du?', 'What do you do?'),
          tip: t('Nur eine einzige Starthand ist besser als deine.', 'Only one starting hand is better than yours.'),
          options: [
            ok('Call 300', t('Verdeckt deine Stärke, lässt aber die Blinds billig mitspielen und den Pot klein.', 'It hides your strength, but lets the blinds in cheaply and keeps the pot small.')),
            best('Raise 900', t('Du hast fast sicher die beste Hand: Mach den Pot groß, solange er zahlt.', 'You almost certainly have the best hand: make the pot big while he pays.')),
            bad('Fold', t('Könige sind die zweitbeste Starthand.', 'Kings are the second-best starting hand.')),
          ],
        },
        {
          spot: { pos: 'BB', hero: '9h 8h', pot: 400, bets: { SB: 50, BB: 100, BTN: 250 }, in: ['BTN'], actions: { BTN: 'Raise 250' } },
          intro: t('Der Button erhöht auf 250, der Small Blind foldet. Du musst nur 150 nachzahlen.', 'The button raises to 250, the small blind folds. You only have to add 150.'),
          question: t('Was tust du mit 9-8 in Herz?', 'What do you do with 9-8 of hearts?'),
          tip: t('Wie viel musst du zahlen, und wie viel liegt schon im Pot?', 'How much do you have to pay, and how much is already in the pot?'),
          options: [
            best('Call 150', t('Guter Preis, gut spielbare Hand, und der Button erhöht hier mit vielen schwachen Händen.', 'Good price, a very playable hand, and the button raises with many weak hands here.')),
            bad('Fold', t('Zu eng: Du zahlst 150 für einen Pot von 400, mit einer Hand, die Straßen und Flushs machen kann.', 'Too tight: you pay 150 for a pot of 400 with a hand that can make straights and flushes.')),
            ok('Raise 800', t('Als gelegentlicher Bluff möglich, aber für den Anfang unnötig riskant.', 'Possible as an occasional bluff, but needlessly risky for a start.')),
          ],
        },
        {
          spot: { pos: 'CO', hero: 'Ah Qc', pot: 1350, bets: { SB: 50, BB: 100, UTG: 300, MP: 900 }, in: ['UTG', 'MP', 'BTN', 'SB', 'BB'], actions: { UTG: 'Raise 300', MP: 'Raise 900' } },
          intro: t('Vor dir wurde erhöht und gleich noch einmal erhöht.', 'There was a raise and then a re-raise in front of you.'),
          question: t('Was tust du mit Ass-Dame?', 'What do you do with ace-queen?'),
          tip: t('Zwei Spieler zeigen große Stärke. Welche Hände erhöhen noch einmal?', 'Two players are showing great strength. Which hands re-raise?'),
          options: [
            bad('Call 900', t('Teuer und ohne Plan: Gegen diese Hände bist du selten vorn.', 'Expensive and without a plan: against these hands you are rarely ahead.')),
            bad('All-in', t('Mitgehen würden nur Hände, die dich schlagen: A-K, Damen, Könige, Asse.', 'Only hands that beat you would call: A-K, queens, kings, aces.')),
            best('Fold', t('Raise und Re-Raise heißen meist A-K oder ein hohes Paar. A-D ist dagegen klar hinten.', 'A raise and a re-raise usually mean A-K or a big pair. A-Q is clearly behind those.')),
          ],
        },
      ],
    },
  ],
});
