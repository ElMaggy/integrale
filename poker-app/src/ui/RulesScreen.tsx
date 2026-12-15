import { parseCards } from '../engine/cards';
import { useGameStore } from '../state/gameStore';
import { CardView } from './CardView';
import { t } from '../i18n';

const ranking = (): [string, string, string][] => [
  ['Royal Flush', 'As Ks Qs Js Ts', t('Ass bis Zehn in einer Farbe', 'Ace to ten in one suit')],
  ['Straight Flush', '9h 8h 7h 6h 5h', t('Fünf Karten in Folge und in einer Farbe', 'Five cards in sequence and in one suit')],
  [t('Vierling', 'Four of a Kind'), 'Qc Qd Qh Qs 4d', t('Vier Karten gleichen Rangs', 'Four cards of the same rank')],
  ['Full House', 'Kc Kd Kh 7s 7d', t('Drilling plus Paar', 'Three of a kind plus a pair')],
  ['Flush', 'Ad Jd 9d 6d 3d', t('Fünf Karten einer Farbe', 'Five cards of one suit')],
  [t('Straße', 'Straight'), 'Tc 9d 8h 7s 6c', t('Fünf Karten in Folge; das Ass zählt hoch oder tief (A-2-3-4-5)', 'Five cards in sequence; the ace counts high or low (A-2-3-4-5)')],
  [t('Drilling', 'Three of a Kind'), '8c 8d 8h Ks 4d', t('Drei Karten gleichen Rangs', 'Three cards of the same rank')],
  [t('Zwei Paare', 'Two Pair'), 'Ac Ad 9h 9s 5d', t('Zwei verschiedene Paare', 'Two different pairs')],
  [t('Ein Paar', 'One Pair'), 'Jc Jd Ah 8s 3d', t('Zwei Karten gleichen Rangs', 'Two cards of the same rank')],
  ['High Card', 'Ac Jd 8h 6s 3d', t('Nichts davon: die höchste Karte zählt', 'None of the above: the highest card counts')],
];

const glossary = (): [string, string][] => [
  ['Blinds', t('Pflichteinsätze der zwei Spieler links vom Dealer-Button (Small und Big Blind).', 'Forced bets by the two players to the left of the dealer button (small and big blind).')],
  ['Check', t('Weitergeben ohne Einsatz, wenn kein Einsatz offen ist.', 'Pass without betting when there is no bet to call.')],
  ['Call', t('Den offenen Einsatz mitgehen.', 'Match the current bet.')],
  ['Bet / Raise', t('Selbst setzen bzw. einen Einsatz erhöhen. Eine Erhöhung muss mindestens so groß sein wie die vorige.', 'Make a bet or raise an existing one. A raise must be at least as large as the previous one.')],
  ['All-in', t('Alle eigenen Chips setzen. Wer All-in ist, kann nur den Teil des Pots gewinnen, den er mitbezahlt hat (Side Pot).', 'Bet all your chips. An all-in player can only win the part of the pot they contributed to (side pot).')],
  ['Flop, Turn, River', t('Die drei, dann eine, dann noch eine offene Karte in der Tischmitte.', 'The three, then one, then one more face-up card in the middle of the table.')],
  ['Showdown', t('Aufdecken am Ende: Die beste Fünf-Karten-Hand aus eigenen zwei und den fünf offenen Karten gewinnt.', 'Revealing at the end: the best five-card hand from your two cards and the five community cards wins.')],
  ['Kicker', t('Beikarte, die bei gleicher Hand entscheidet.', 'Side card that decides between equal hands.')],
  ['Pot Odds', t('Verhältnis von zu zahlendem Betrag zum möglichen Gewinn.', 'Ratio of the amount to call to the possible win.')],
  ['Dead Button', t('Turnierregel: Scheidet ein Spieler aus, zahlt trotzdem niemand den Big Blind doppelt oder gar nicht; dafür kann der Small Blind entfallen oder der Button auf einem leeren Platz liegen.', 'Tournament rule: when a player busts, nobody pays the big blind twice or skips it; instead the small blind may be missing or the button may sit on an empty seat.')],
  [t('Vorab-Aktion', 'Pre-action'), t('Schon vor dem eigenen Zug wählen, was passieren soll (z. B. "Check/Fold"). Die Aktion wird ausgeführt, sobald man an der Reihe ist.', 'Choose in advance what should happen (e.g. "Check/Fold"). The action is carried out as soon as it is your turn.')],
];

export function RulesScreen() {
  const navigate = useGameStore((s) => s.navigate);
  return (
    <main className="page">
      <button className="btn btn-small btn-ghost" onClick={() => navigate('start')}>{t('← Zurück', '← Back')}</button>
      <h1>{t('Regeln', 'Rules')}</h1>

      <h2>{t('Ablauf einer Hand', 'How a hand works')}</h2>
      <ol className="rules-list">
        <li>{t('Small Blind und Big Blind setzen, jeder erhält zwei verdeckte Karten.', 'Small blind and big blind are posted, everyone gets two face-down cards.')}</li>
        <li>{t('Erste Setzrunde, beginnend links vom Big Blind.', 'First betting round, starting to the left of the big blind.')}</li>
        <li>{t('Flop: drei offene Karten, zweite Setzrunde.', 'Flop: three face-up cards, second betting round.')}</li>
        <li>{t('Turn: vierte offene Karte, dritte Setzrunde.', 'Turn: fourth face-up card, third betting round.')}</li>
        <li>{t('River: fünfte offene Karte, letzte Setzrunde.', 'River: fifth face-up card, final betting round.')}</li>
        <li>{t('Showdown: Wer noch dabei ist, deckt auf. Die beste Hand gewinnt, bei Gleichstand wird geteilt.', 'Showdown: everyone still in reveals their cards. The best hand wins; ties split the pot.')}</li>
      </ol>
      <p className="note">{t('Wer an der Reihe ist, kann folden, checken oder callen und setzen oder erhöhen. Folden alle bis auf einen, gewinnt dieser sofort.', 'On your turn you can fold, check or call, and bet or raise. If everyone but one player folds, that player wins immediately.')}</p>

      <h2>{t('Handrangfolge (stärkste zuerst)', 'Hand rankings (strongest first)')}</h2>
      <div className="ranking">
        {ranking().map(([name, cards, text], i) => (
          <div key={name} className="ranking-row">
            <span className="ranking-no">{i + 1}</span>
            <span className="ranking-cards">
              {parseCards(cards).map((c) => (
                <CardView key={c} card={c} small />
              ))}
            </span>
            <span>
              <strong>{name}</strong>
              <small>{text}</small>
            </span>
          </div>
        ))}
      </div>

      <h2>{t('Begriffe', 'Glossary')}</h2>
      <dl className="glossary">
        {glossary().map(([term, text]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
