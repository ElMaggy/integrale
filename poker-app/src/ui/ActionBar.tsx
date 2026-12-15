import { useEffect, useState } from 'react';
import type { Action, PlayerView } from '../engine';
import { dn, t } from '../i18n';

/** Vorab gewählte Aktion, die automatisch ausgeführt wird, sobald man am Zug ist. */
type PreAction = { kind: 'checkFold' | 'callAny' } | { kind: 'call'; amount: number };

interface Props {
  view: PlayerView;
  ended: boolean;
  busy: boolean;
  onAct: (action: Action) => void;
  /** Fehlt, wenn die nächste Hand automatisch startet (Online). */
  onNextHand?: () => void;
  onRebuy?: () => void;
  /** Empfohlener Zug (Trainingsmodus). */
  recommend?: 'fold' | 'call' | 'raise';
}

export function ActionBar({ view, ended, busy, onAct: act, onNextHand, onRebuy, recommend }: Props) {
  const game = view;
  const nextHand = onNextHand ?? (() => {});
  const myTurn = !busy && view.toAct === view.seat;
  const legal = myTurn ? view.legal : null;
  const raise = legal?.raise ?? null;
  const pot = view.pot;
  const human = view.seats[view.seat];

  // Vorab-Aktion: gilt nur für die laufende Hand; "Call X" verfällt, sobald sich der Betrag ändert.
  const [pre, setPre] = useState<PreAction | null>(null);
  const owed = Math.min(human.stack, Math.max(0, view.currentBet - human.betThisStreet));
  const canPreAct = !ended && !myTurn && human.status === 'active' && view.phase !== 'handEnd' && view.phase !== 'waiting';
  useEffect(() => setPre(null), [view.handNumber]);
  useEffect(() => {
    if (pre?.kind === 'call' && pre.amount !== owed) setPre(null);
  }, [owed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!myTurn || !pre || !view.legal) return;
    const l = view.legal;
    let action: Action | null = null;
    if (pre.kind === 'checkFold') action = l.canCheck ? { type: 'check' } : { type: 'fold' };
    else if (pre.kind === 'callAny') action = l.canCheck ? { type: 'check' } : { type: 'call' };
    else if (pre.kind === 'call' && !l.canCheck && l.callAmount === pre.amount) action = { type: 'call' };
    setPre(null);
    if (!action) return;
    const chosen = action;
    const timer = setTimeout(() => act(chosen), 300);
    return () => clearTimeout(timer);
  }, [myTurn]); // eslint-disable-line react-hooks/exhaustive-deps

  const [amount, setAmount] = useState(0);
  // Bei jeder neuen Entscheidung auf das Minimum zurücksetzen.
  const decisionKey = `${game.handNumber}-${game.phase}-${game.currentBet}-${myTurn}`;
  useEffect(() => {
    if (raise) setAmount(raise.min);
  }, [decisionKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const clamp = (v: number) => (raise ? Math.max(raise.min, Math.min(raise.max, Math.round(v))) : v);
  const preset = (fraction: number) => legal && setAmount(clamp(game.currentBet + fraction * (pot + legal.callAmount)));
  const doRaise = () => raise && act({ type: raise.type, amount: clamp(amount) });
  const doPassive = () => legal && act(legal.canCheck ? { type: 'check' } : { type: 'call' });
  const doFold = () => {
    if (!legal) return;
    if (legal.canCheck && !window.confirm(t('Du kannst kostenlos checken. Trotzdem folden?', 'You can check for free. Fold anyway?'))) return;
    act({ type: 'fold' });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const key = e.key.toLowerCase();
      if (ended && (key === ' ' || key === 'enter')) {
        e.preventDefault();
        nextHand();
      } else if (legal && !pre) {
        if (key === 'f') doFold();
        else if (key === 'c') doPassive();
        else if (key === 'r') doRaise();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (ended) {
    return (
      <div className="actionbar">
        {human.stack === 0 && onRebuy ? (
          <button className="btn btn-primary" onClick={onRebuy}>{t('Kostenlos nachkaufen', 'Rebuy for free')}</button>
        ) : onNextHand ? (
          <button className="btn btn-primary" onClick={nextHand}>{t('Nächste Hand', 'Next hand')} <kbd>{t('Leertaste', 'Space')}</kbd></button>
        ) : (
          <span className="actionbar-wait">{t('Nächste Hand startet gleich …', 'Next hand starts in a moment …')}</span>
        )}
      </div>
    );
  }

  if (!legal) {
    const who = !busy && game.toAct !== null && game.toAct !== view.seat ? dn(game.seats[game.toAct].name) : '';
    const toggle = (next: PreAction) => setPre(pre && pre.kind === next.kind ? null : next);
    const preButton = (next: PreAction, label: string) => (
      <button className={`btn btn-small btn-pre${pre?.kind === next.kind ? ' btn-pre-on' : ''}`} aria-pressed={pre?.kind === next.kind} onClick={() => toggle(next)}>{label}</button>
    );
    return (
      <div className="actionbar actionbar-wait">
        <span>{who ? t(`${who} überlegt …`, `${who} is thinking …`) : ' '}</span>
        {canPreAct && (
          <div className="pre-row" role="group" aria-label={t('Vorab-Aktion', 'Pre-select action')}>
            <span className="pre-label">{t('Vorab:', 'In advance:')}</span>
            {preButton({ kind: 'checkFold' }, owed > 0 ? 'Fold' : 'Check/Fold')}
            {owed > 0 && preButton({ kind: 'call', amount: owed }, `Call ${owed}`)}
            {preButton({ kind: 'callAny' }, 'Call any')}
          </div>
        )}
      </div>
    );
  }

  // Pot-Limit: der höchste Einsatz ist dann nicht der ganze Stack.
  const potCapped = !!raise && raise.max < human.stack + human.betThisStreet;
  const tip = (kind: 'fold' | 'call' | 'raise') => (recommend === kind ? ' btn-recommended' : recommend ? ' btn-not-recommended' : '');

  return (
    <div className="actionbar">
      {raise && (
        <div className="raise-row">
          <div className="presets">
            <button className="btn btn-small" onClick={() => preset(0.5)}>½ Pot</button>
            <button className="btn btn-small" onClick={() => preset(0.75)}>¾ Pot</button>
            <button className="btn btn-small" onClick={() => preset(1)}>Pot</button>
            <button className="btn btn-small" onClick={() => setAmount(raise.max)}>{potCapped ? 'Max' : 'All-in'}</button>
          </div>
          <input
            type="range"
            min={raise.min}
            max={raise.max}
            step={Math.max(1, game.smallBlind)}
            value={amount}
            onChange={(e) => setAmount(clamp(Number(e.target.value)))}
            aria-label={t('Einsatz', 'Bet size')}
          />
          <input
            type="number"
            min={raise.min}
            max={raise.max}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            onBlur={() => setAmount(clamp(amount))}
            aria-label={t('Einsatz als Zahl', 'Bet size as a number')}
          />
        </div>
      )}
      <div className="main-row">
        <button className={`btn btn-fold${tip('fold')}`} onClick={doFold}>Fold <kbd>F</kbd></button>
        <button className={`btn btn-call${tip('call')}`} onClick={doPassive}>
          {legal.canCheck ? 'Check' : `Call ${legal.callAmount}`} <kbd>C</kbd>
        </button>
        {raise && (
          <button className={`btn btn-raise${tip('raise')}`} onClick={doRaise}>
            {clamp(amount) === raise.max && !potCapped ? `All-in ${raise.max}` : raise.type === 'bet' ? `Bet ${clamp(amount)}` : t(`Raise auf ${clamp(amount)}`, `Raise to ${clamp(amount)}`)} <kbd>R</kbd>
          </button>
        )}
      </div>
    </div>
  );
}
