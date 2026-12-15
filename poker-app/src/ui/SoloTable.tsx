import { useMemo } from 'react';
import { createRng, getPlayerView } from '../engine';
import type { PlayerView } from '../engine';
import { estimateEquity } from '../ai/equity';
import { TILT_SHOWN } from '../ai/tilt';
import { difficultyName, num, styleName, t, variantName } from '../i18n';
import { useGameStore } from '../state/gameStore';
import { SPEEDS, speedName, useSettings } from '../state/settingsStore';
import type { Speed } from '../state/settingsStore';
import { blindLevel } from '../state/tournament';
import { Table } from './Table';

/** Bedienelemente für Tempo und Ton in der Kopfzeile des Tisches. */
export function TableTools() {
  const settings = useSettings();
  return (
    <>
      <select value={settings.speed} onChange={(e) => settings.update({ speed: e.target.value as Speed })} aria-label={t('Spieltempo', 'Game speed')}>
        {SPEEDS.map((s) => (
          <option key={s} value={s}>{t('Tempo', 'Speed')}: {speedName(s)}</option>
        ))}
      </select>
      <button className="btn btn-small btn-ghost" onClick={() => settings.update({ sound: !settings.sound })} aria-pressed={settings.sound}>
        {settings.sound ? t('Ton an', 'Sound on') : t('Ton aus', 'Sound off')}
      </button>
    </>
  );
}

type Recommendation = 'fold' | 'call' | 'raise';
interface TrainerInfo {
  equity: number;
  potOdds: number;
  toCall: number;
  opponents: number;
  recommend: Recommendation;
}

/** Trainingsmodus: Gewinnchance gegen zufällige Gegnerhände, Pot Odds und daraus der empfohlene Zug. */
function useTrainer(view: PlayerView, enabled: boolean): TrainerInfo | null {
  const opponents = view.seats.filter((s) => s.id !== view.seat && (s.status === 'active' || s.status === 'allIn')).length;
  const key = `${enabled}-${view.handNumber}-${view.board.length}-${opponents}`;
  const equity = useMemo(
    () => (enabled && opponents > 0 && view.holeCards.length >= 2 ? estimateEquity(view.holeCards, view.board, opponents, view.variant === 'omaha' ? 300 : 800, createRng(view.handNumber * 31 + view.board.length), 1, view.variant) : 1),
    [key], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!enabled) return null;
  const toCall = view.legal?.callAmount ?? 0;
  const potOdds = toCall > 0 ? toCall / (view.pot + toCall) : 0;
  // Sehr starke Hand: setzen. Sonst mitgehen, wenn die Gewinnchance die Pot Odds deckt (Check kostet nichts).
  const recommend: Recommendation = equity >= 0.7 && view.legal?.raise ? 'raise' : toCall === 0 || equity >= potOdds ? 'call' : 'fold';
  return { equity, potOdds, toCall, opponents, recommend };
}

function TrainerHint({ info }: { info: TrainerInfo }) {
  const { equity, potOdds, toCall, opponents, recommend } = info;
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  const advice =
    recommend === 'raise'
      ? t('Starke Hand: Setzen lohnt sich', 'Strong hand: betting pays off')
      : toCall === 0
        ? t('Kein Einsatz offen: Check', 'No bet to call: check')
        : recommend === 'call'
          ? t('Call rechnet sich', 'Calling pays off')
          : t('Call rechnet sich nicht: Fold', 'Calling does not pay off: fold');
  return (
    <div className="table-notice trainer">
      <span>
        {t('Gewinnchance etwa', 'Win chance about')} <strong>{pct(equity)}</strong> {t('gegen', 'against')} {opponents} {opponents === 1 ? t('Gegner mit Zufallshand', 'opponent with a random hand') : t('Gegner mit Zufallshänden', 'opponents with random hands')}
      </span>
      {toCall > 0 && (
        <span>
          · Pot Odds <strong>{pct(potOdds)}</strong>
        </span>
      )}
      <span className={`trainer-advice trainer-${recommend}`}>{advice}</span>
    </div>
  );
}

/** Solo-Modus: verbindet den lokalen Spielzustand mit der Tischansicht. */
export function SoloTable() {
  const game = useGameStore((s) => s.game)!;
  const log = useGameStore((s) => s.log);
  const lastActions = useGameStore((s) => s.lastActions);
  const reveal = useGameStore((s) => s.reveal);
  const busy = useGameStore((s) => s.busy);
  const profiles = useGameStore((s) => s.profiles);
  const options = useGameStore((s) => s.options);
  const result = useGameStore((s) => s.tournamentResult);
  const act = useGameStore((s) => s.act);
  const nextHand = useGameStore((s) => s.nextHand);
  const rebuy = useGameStore((s) => s.rebuy);
  const leave = useGameStore((s) => s.leave);
  const trainer = useSettings((s) => s.trainer);

  // Auch im Solo-Modus sieht die Oberfläche nur die Spielersicht des Menschen (Sitz 0).
  const view = useMemo(() => getPlayerView(game, 0), [game]);
  const tilt = useGameStore((s) => s.tilt);
  const bubbles = useGameStore((s) => s.bubbles);
  const seatLabels = profiles.map((p, i) => (p ? `${styleName(p.styleName)}${(tilt[i] ?? 0) >= TILT_SHOWN ? t(' · auf Tilt', ' · on tilt') : ''}` : null));
  const sng = options.mode === 'sng';
  const ended = game.phase === 'handEnd' && reveal.done;

  let info = `${view.variant === 'holdem' ? '' : `${variantName(view.variant)} · `}${difficultyName(options.difficulty)} · Hand ${game.handNumber} · Blinds ${game.config.smallBlind}/${game.config.bigBlind}`;
  if (sng) {
    const next = blindLevel(game.handNumber);
    const current = blindLevel(Math.max(0, game.handNumber - 1));
    const alive = game.seats.filter((s) => s.stack > 0 || (game.phase !== 'handEnd' && s.status === 'allIn')).length;
    const left = next.level > current.level ? t('nächste Hand höhere Blinds', 'blinds go up next hand') : t(`noch ${next.handsLeft} ${next.handsLeft === 1 ? 'Hand' : 'Hände'}`, `${next.handsLeft} more ${next.handsLeft === 1 ? 'hand' : 'hands'}`);
    info = `Sit & Go · ${t('Stufe', 'Level')} ${current.level} · Blinds ${game.config.smallBlind}/${game.config.bigBlind} · ${left} · ${t(`${alive} von ${game.seats.length} dabei`, `${alive} of ${game.seats.length} left`)}`;
  }

  const onLeave = () => {
    if (sng && !result && !window.confirm(t('Turnier wirklich verlassen? Das Startgeld ist dann verloren.', 'Really leave the tournament? The buy-in will be lost.'))) return;
    leave();
  };

  const footer =
    result && ended ? (
      <div className="result-panel">
        <strong>{result.place === 1 ? t('Turnier gewonnen!', 'Tournament won!') : t(`Platz ${result.place} von ${result.players}`, `Place ${result.place} of ${result.players}`)}</strong>
        <span>
          {result.prize > 0 ? t(`Gewinn: ${num(result.prize)} Chips für die Bankroll`, `Prize: ${num(result.prize)} chips for your bankroll`) : t('Diesmal kein Gewinn', 'No prize this time')} · {t(`${result.hands} Hände gespielt`, `${result.hands} hands played`)}
        </span>
        <button className="btn btn-primary" onClick={leave}>{t('Zur Startseite', 'Back to start')}</button>
      </div>
    ) : undefined;

  const myTurn = !busy && view.toAct === view.seat && view.legal !== null;
  const trainerInfo = useTrainer(view, trainer && myTurn);

  return (
    <Table
      view={view}
      log={log}
      lastActions={lastActions}
      reveal={reveal}
      busy={busy}
      seatLabels={seatLabels}
      info={info}
      tools={<TableTools />}
      seatBubbles={bubbles}
      notice={trainerInfo ? <TrainerHint info={trainerInfo} /> : trainer && !footer ? <div className="table-notice trainer trainer-idle" aria-hidden="true">&nbsp;</div> : undefined}
      recommend={trainerInfo?.recommend}
      footer={footer}
      onAct={act}
      onNextHand={nextHand}
      onRebuy={sng ? undefined : rebuy}
      onLeave={onLeave}
    />
  );
}
