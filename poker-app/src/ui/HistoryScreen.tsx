import { useMemo } from 'react';
import { useGameStore } from '../state/gameStore';
import { loadHistory } from '../state/persistence';
import { CardView } from './CardView';
import { getLang, t } from '../i18n';

export function HistoryScreen() {
  const navigate = useGameStore((s) => s.navigate);
  const openReplay = useGameStore((s) => s.openReplay);
  const hands = useMemo(() => loadHistory().reverse(), []);
  return (
    <main className="page">
      <button className="btn btn-small btn-ghost" onClick={() => navigate('start')}>{t('← Zurück', '← Back')}</button>
      <h1>{t('Hand-Verlauf', 'Hand history')}</h1>
      {hands.length === 0 ? (
        <p className="note">{t('Noch keine Hände gespielt.', 'No hands played yet.')}</p>
      ) : (
        <>
          <p className="note">{t(`Die letzten ${hands.length} Hände, neueste zuerst.`, `The last ${hands.length} hands, newest first.`)}</p>
          <div className="history">
            {hands.map((h) => (
              <details key={`${h.time}-${h.handNumber}`}>
                <summary>
                  <span className={`history-net ${h.humanNet > 0 ? 'plus' : h.humanNet < 0 ? 'minus' : ''}`}>
                    {h.humanNet > 0 ? '+' : ''}{h.humanNet}
                  </span>
                  <span className="history-cards">
                    {h.humanCards.map((c) => (
                      <CardView key={c} card={c} small />
                    ))}
                  </span>
                  <span className="history-cards">
                    {h.board.map((c) => (
                      <CardView key={c} card={c} small />
                    ))}
                  </span>
                  <span className="history-muted">
                    {h.tournament ? t('Turnier · ', 'Tournament · ') : ''}Hand {h.handNumber} · {new Date(h.time).toLocaleString(getLang() === 'en' ? 'en-GB' : 'de-DE', { dateStyle: 'short', timeStyle: 'short' })} · Blinds {h.config.smallBlind}/{h.config.bigBlind}
                  </span>
                </summary>
                <button className="btn btn-small btn-primary history-replay" onClick={() => openReplay(h)}>{t('Im Replayer ansehen', 'Watch in the replayer')}</button>
                <div className="history-lines">
                  {h.lines.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
