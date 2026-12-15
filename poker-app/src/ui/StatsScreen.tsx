import { useMemo, useState } from 'react';
import { describeScore } from '../engine';
import { useGameStore } from '../state/gameStore';
import { loadHistory } from '../state/persistence';
import { getLang, handName, num, t } from '../i18n';
import { DAILY_REWARD, GROUPS, achievements, dailyState, groupName } from '../state/achievements';
import type { Profile } from '../state/persistence';

const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)} %` : '–');
/** Dezimalzahl mit dem Trennzeichen der gewählten Sprache. */
const dec = (n: number) => (getLang() === 'en' ? n.toFixed(1) : n.toFixed(1).replace('.', ','));

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <strong className="tile-value">{value}</strong>
      {hint && <span className="tile-hint">{hint}</span>}
    </div>
  );
}

/** Verlauf des Chip-Ergebnisses über die gespeicherten Cash-Game-Hände, mit Fadenkreuz und Wert beim Überfahren. */
function ResultChart({ points }: { points: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 240;
  const pad = { left: 56, right: 16, top: 16, bottom: 28 };
  const min = Math.min(0, ...points);
  const max = Math.max(0, ...points);
  const span = max - min || 1;
  const x = (i: number) => pad.left + (i / Math.max(1, points.length - 1)) * (W - pad.left - pad.right);
  const y = (v: number) => pad.top + (1 - (v - min) / span) * (H - pad.top - pad.bottom);
  const path = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const ticks = [min, min + span / 2, max].map((v) => Math.round(v));
  const i = hover ?? points.length - 1;

  return (
    <figure className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t(`Ergebnis über die letzten ${points.length - 1} Cash-Game-Hände, aktueller Stand ${num(points[points.length - 1])} Chips`, `Result over the last ${points.length - 1} cash game hands, currently ${num(points[points.length - 1])} chips`)}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const idx = Math.round(((px - pad.left) / (W - pad.left - pad.right)) * (points.length - 1));
          setHover(Math.max(0, Math.min(points.length - 1, idx)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((tick, k) => (
          <g key={k}>
            <line x1={pad.left} x2={W - pad.right} y1={y(tick)} y2={y(tick)} className="chart-grid" />
            <text x={pad.left - 8} y={y(tick) + 4} textAnchor="end" className="chart-text">{num(tick)}</text>
          </g>
        ))}
        <line x1={pad.left} x2={W - pad.right} y1={y(0)} y2={y(0)} className="chart-zero" />
        <text x={pad.left} y={H - 8} className="chart-text">Hand 1</text>
        <text x={W - pad.right} y={H - 8} textAnchor="end" className="chart-text">Hand {points.length - 1}</text>
        <path d={path} className="chart-line" />
        {hover !== null && <line x1={x(i)} x2={x(i)} y1={pad.top} y2={H - pad.bottom} className="chart-cross" />}
        <circle cx={x(i)} cy={y(points[i])} r="5" className="chart-dot" />
      </svg>
      <figcaption>
        {hover !== null ? t(`Nach Hand ${i}: `, `After hand ${i}: `) : t('Aktueller Stand: ', 'Current result: ')}
        <strong>{points[i] > 0 ? '+' : ''}{num(points[i])} Chips</strong>
      </figcaption>
    </figure>
  );
}

/** Tagesaufgabe und Liste der Erfolge. */
function Achievements({ profile }: { profile: Profile }) {
  const all = achievements();
  const daily = dailyState(profile);
  const unlocked = all.filter((a) => profile.achievements[a.id]).length;
  const date = (time: number) => new Date(time).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'de-DE');
  return (
    <>
      <h2>{t('Tägliche Herausforderung', 'Daily challenge')}</h2>
      <div className={`award award-daily${daily.done ? ' award-done' : ''}`}>
        <strong>{daily.text}</strong>
        <span>{daily.done ? t(`Geschafft: +${DAILY_REWARD} Chips`, `Done: +${DAILY_REWARD} chips`) : t(`${daily.progress} von ${daily.goal} · Belohnung ${DAILY_REWARD} Chips`, `${daily.progress} of ${daily.goal} · reward ${DAILY_REWARD} chips`)}</span>
        <progress value={daily.done ? daily.goal : daily.progress} max={daily.goal} />
      </div>
      <h2>{t(`Erfolge (${unlocked} von ${all.length})`, `Achievements (${unlocked} of ${all.length})`)}</h2>
      {GROUPS.map((g) => (
        <section key={g}>
          <h3>{groupName(g)}</h3>
          <div className="awards">
            {all.filter((a) => a.group === g).map((a) => {
              const time = profile.achievements[a.id];
              const progress = a.progress?.(profile);
              return (
                <div key={a.id} className={`award${time ? ' award-done' : ''}`}>
                  <strong>{time ? '★ ' : ''}{a.title}</strong>
                  <span>{a.text}</span>
                  {time ? <small>{date(time)}</small> : progress ? <><progress value={progress[0]} max={progress[1]} /><small>{num(progress[0])} / {num(progress[1])}</small></> : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

export function StatsScreen() {
  const navigate = useGameStore((s) => s.navigate);
  const p = useGameStore((s) => s.profile);
  const points = useMemo(() => {
    const out = [0];
    for (const h of loadHistory()) if (!h.tournament) out.push(out[out.length - 1] + h.humanNet);
    return out;
  }, []);
  const places = p.tournamentPlaces;
  const avgPlace = places.length ? dec(places.reduce((sum, [place]) => sum + place, 0) / places.length) : '–';

  return (
    <main className="page stats">
      <button className="btn btn-small btn-ghost" onClick={() => navigate('start')}>{t('← Zurück', '← Back')}</button>
      <h1>{t('Statistik', 'Statistics')}</h1>
      {p.handsPlayed === 0 ? (
        <p className="note">{t('Noch keine Hände gespielt.', 'No hands played yet.')}</p>
      ) : (
        <>
          <h2>{t('Überblick', 'Overview')}</h2>
          <div className="tiles">
            <Tile label={t('Gespielte Hände', 'Hands played')} value={num(p.handsPlayed)} />
            <Tile label={t('Gewonnene Hände', 'Hands won')} value={pct(p.handsWon, p.handsPlayed)} hint={`${num(p.handsWon)} ${t('Hände', 'hands')}`} />
            <Tile label={t('Ergebnis Cash Game', 'Cash game result')} value={`${p.netBB >= 0 ? '+' : ''}${num(Math.round(p.netBB))} BB`} hint={t('Summe in Big Blinds', 'total in big blinds')} />
            <Tile label={t('Größter Pot', 'Biggest pot')} value={num(p.biggestPot)} hint={t('gewonnene Chips', 'chips won')} />
            <Tile label={t('Beste Hand', 'Best hand')} value={p.bestHand > 0 ? handName(describeScore(p.bestHand)) : '–'} hint={t('am Showdown gezeigt', 'shown at showdown')} />
            <Tile label="Bankroll" value={num(p.bankroll)} hint={p.refills > 0 ? t(`${p.refills}-mal aufgefüllt`, `refilled ${p.refills} times`) : undefined} />
          </div>

          <h2>{t('Spielweise', 'Playing style')}</h2>
          {p.tracked === 0 ? (
            <p className="note">{t('Diese Werte werden ab jetzt mitgezählt.', 'These values are tracked from now on.')}</p>
          ) : (
            <div className="tiles">
              <Tile label="VPIP" value={pct(p.vpip, p.tracked)} hint={t('freiwillig vor dem Flop eingezahlt', 'voluntarily put chips in preflop')} />
              <Tile label="PFR" value={pct(p.pfr, p.tracked)} hint={t('vor dem Flop erhöht', 'raised preflop')} />
              <Tile label="Aggression" value={p.calls > 0 ? dec(p.bets / p.calls) : '–'} hint={t('Bets und Raises je Call', 'bets and raises per call')} />
              <Tile label={t('Showdown erreicht', 'Went to showdown')} value={pct(p.showdowns, p.tracked)} />
              <Tile label={t('Showdown gewonnen', 'Won at showdown')} value={pct(p.showdownsWon, p.showdowns)} />
              <Tile label={t('Gezählte Hände', 'Hands tracked')} value={num(p.tracked)} />
            </div>
          )}

          <h2>{t('Ergebnis im Cash Game', 'Cash game result')}</h2>
          {points.length < 3 ? (
            <p className="note">{t('Der Verlauf erscheint nach den ersten Cash-Game-Händen.', 'The chart appears after your first cash game hands.')}</p>
          ) : (
            <ResultChart points={points} />
          )}

          <h2>Sit &amp; Go</h2>
          {p.tournaments === 0 ? (
            <p className="note">{t('Noch kein Turnier gespielt.', 'No tournament played yet.')}</p>
          ) : (
            <>
              <div className="tiles">
                <Tile label={t('Turniere', 'Tournaments')} value={num(p.tournaments)} />
                <Tile label={t('Siege', 'Wins')} value={num(p.tournamentWins)} hint={pct(p.tournamentWins, p.tournaments)} />
                <Tile label={t('Mittlere Platzierung', 'Average place')} value={avgPlace} />
              </div>
              <p className="note">{t('Letzte Platzierungen', 'Recent places')}: {places.slice(-10).reverse().map(([place, players]) => `${place}/${players}`).join(' · ')}</p>
            </>
          )}
        </>
      )}
      <Achievements profile={p} />
    </main>
  );
}
