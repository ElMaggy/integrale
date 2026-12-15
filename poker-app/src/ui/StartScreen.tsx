import { useState } from 'react';
import { DIFFICULTIES, VARIANTS, difficultyName, num, t, variantName } from '../i18n';
import type { Variant } from '../engine';
import { DAILY_REWARD, dailyState } from '../state/achievements';
import type { Lang } from '../i18n';
import { useSettings } from '../state/settingsStore';
import type { Difficulty } from '../ai/profiles';
import { myLabel, useOnline } from '../online/onlineStore';
import { useGameStore } from '../state/gameStore';
import { SNG_ENTRY, SNG_STACK, payoutShares } from '../state/tournament';
import { REFILL_BELOW } from '../state/persistence';
import { ONLINE_AVAILABLE } from '../online/available';

export function StartScreen() {
  const startGame = useGameStore((s) => s.startGame);
  const navigate = useGameStore((s) => s.navigate);
  const profile = useGameStore((s) => s.profile);
  const session = useGameStore((s) => s.savedSession);
  const resume = useGameStore((s) => s.resume);
  const refill = useGameStore((s) => s.refillBankroll);
  const onlineName = myLabel(useOnline((s) => s.identity));
  const saved = useGameStore((s) => s.options);
  const daily = dailyState(useGameStore((s) => s.profile));
  const language = useSettings((s) => s.language);
  const updateSettings = useSettings((s) => s.update);
  // Auf schmalen Bildschirmen passen höchstens sechs Plätze an den Tisch.
  const maxOpponents = Math.min(window.innerWidth, window.innerHeight) < 700 ? 5 : 8;
  const [opponents, setOpponents] = useState(Math.min(saved.opponents, maxOpponents));
  const [difficulty, setDifficulty] = useState<Difficulty>(saved.difficulty);
  const [bigBlind, setBigBlind] = useState(saved.bigBlind);
  const [buyInBB, setBuyInBB] = useState(saved.buyInBB);

  const [mode, setMode] = useState<'cash' | 'sng'>(saved.mode ?? 'cash');
  const sng = mode === 'sng';
  const [variant, setVariant] = useState<Variant>(saved.variant ?? 'holdem');
  // Turnier: 6 oder 9 Spieler.
  const sngOpponents = opponents >= 8 && maxOpponents >= 8 ? 8 : 5;
  const players = (sng ? sngOpponents : opponents) + 1;

  const sessionIsSng = session?.options.mode === 'sng';
  const tableChips = session?.seats.find((x) => x.isHuman)?.stack ?? 0;
  const available = profile.bankroll + (sessionIsSng ? 0 : tableChips);
  const canAfford = available >= (sng ? SNG_ENTRY : bigBlind * buyInBB);
  const prizes = payoutShares(players).map((share, i) => `${t('Platz', 'Place')} ${i + 1}: ${num(Math.round(share * SNG_ENTRY * players))}`);

  return (
    <main className="start">
      <select className="lang-select" value={language} onChange={(e) => updateSettings({ language: e.target.value as Lang })} aria-label={t('Sprache', 'Language')}>
        <option value="de">Deutsch</option>
        <option value="en">English</option>
      </select>
      <h1>Poker</h1>
      <p className="start-sub">{t("Texas Hold'em gegen Bots · nur Spielgeld, kein Echtgeld-Glücksspiel", "Texas Hold'em against bots · play money only, no real-money gambling")}</p>
      <div className="bankroll">
        <span>{t('Guthaben', 'Balance')}</span>
        <strong>{num(available)} Chips</strong>
        {profile.handsPlayed > 0 && (
          <small>
            {profile.handsPlayed} {t('Hände', 'hands')} · {profile.handsWon} {t('gewonnen', 'won')} · {profile.netBB >= 0 ? '+' : ''}{Math.round(profile.netBB)} BB
          </small>
        )}
      </div>
      <button className="daily-card" onClick={() => navigate('stats')}>
        <span>{t('Tagesaufgabe', 'Daily challenge')}: <strong>{daily.text}</strong></span>
        <small>{daily.done ? t('Geschafft', 'Done') + ' ★' : t(`${daily.progress} von ${daily.goal} · +${DAILY_REWARD} Chips`, `${daily.progress} of ${daily.goal} · +${DAILY_REWARD} chips`)}</small>
      </button>
      {session && (
        <button className="btn btn-primary start-resume" onClick={resume}>
          {sessionIsSng ? t('Turnier fortsetzen', 'Continue tournament') : t('Weiterspielen', 'Continue playing')} · Hand {session.handsPlayed + 1} · {num(tableChips)} {t('Chips am Tisch', 'chips at the table')}
        </button>
      )}
      <div className="start-form">
        <label>
          {t('Spielart', 'Game type')}
          <select value={mode} onChange={(e) => setMode(e.target.value as 'cash' | 'sng')}>
            <option value="cash">Cash Game</option>
            <option value="sng">{t('Sit & Go-Turnier', 'Sit & Go tournament')}</option>
          </select>
        </label>
        {sng ? (
          <label>
            {t('Teilnehmer', 'Players')}
            <select value={sngOpponents} onChange={(e) => setOpponents(Number(e.target.value))}>
              {[5, 8].filter((n) => n <= maxOpponents).map((n) => (
                <option key={n} value={n}>{n + 1} {t('Spieler', 'players')}</option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            {t('Gegner', 'Opponents')}
            <select value={opponents} onChange={(e) => setOpponents(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7, 8].filter((n) => n <= maxOpponents).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t('Schwierigkeit', 'Difficulty')}
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>{difficultyName(d)}</option>
            ))}
          </select>
        </label>
        {sng ? (
          <p className="note sng-note">
            {t(`Startgeld ${num(SNG_ENTRY)} Chips aus der Bankroll · ${num(SNG_STACK)} Turnierchips · Blinds steigen alle 10 Hände · kein Nachkaufen`, `Buy-in ${num(SNG_ENTRY)} chips from your bankroll · ${num(SNG_STACK)} tournament chips · blinds go up every 10 hands · no rebuys`)}
            <br />
            {prizes.join(' · ')}
          </p>
        ) : (
          <>
        <label>
          {t('Variante', 'Variant')}
          <select value={variant} onChange={(e) => setVariant(e.target.value as Variant)}>
            {VARIANTS.map((v) => (
              <option key={v} value={v}>{variantName(v)}</option>
            ))}
          </select>
        </label>
        {variant !== 'holdem' && (
          <p className="note sng-note">
            {variant === 'shortdeck'
              ? t('36 Karten ohne Zwei bis Fünf. Ein Flush schlägt ein Full House, und A-6-7-8-9 ist die niedrigste Straße.', '36 cards without twos to fives. A flush beats a full house, and A-6-7-8-9 is the lowest straight.')
              : t('Vier eigene Karten: genau zwei davon bilden mit genau drei Tischkarten die Hand. Ein Einsatz darf höchstens so groß sein wie der Pot.', 'Four hole cards: exactly two of them form the hand with exactly three board cards. A bet may be at most the size of the pot.')}
          </p>
        )}
        <label>
          Blinds
          <select value={bigBlind} onChange={(e) => setBigBlind(Number(e.target.value))}>
            {[10, 20, 50, 100].map((bb) => (
              <option key={bb} value={bb}>{bb / 2} / {bb}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Startstack', 'Starting stack')}
          <select value={buyInBB} onChange={(e) => setBuyInBB(Number(e.target.value))}>
            {[50, 100, 200].map((n) => (
              <option key={n} value={n}>{n * bigBlind} Chips ({n} BB)</option>
            ))}
          </select>
        </label>
          </>
        )}
        {canAfford ? (
          <button className={session ? 'btn' : 'btn btn-primary'} onClick={() => startGame({ opponents: sng ? sngOpponents : opponents, difficulty, bigBlind, buyInBB, mode, variant: sng ? 'holdem' : variant })}>
            {sng ? t('Turnier starten', 'Start tournament') : session ? t('Neuen Tisch starten', 'Start a new table') : t('Platz nehmen', 'Take a seat')}
          </button>
        ) : profile.bankroll < REFILL_BELOW && !session ? (
          <button className="btn btn-primary" onClick={refill}>{t('Guthaben kostenlos auffüllen', 'Refill balance for free')}</button>
        ) : (
          <button className="btn" disabled>{t('Zu wenig Guthaben für diesen Einsatz', 'Not enough balance for this stake')}</button>
        )}
      </div>
      <button className="btn start-school" onClick={() => navigate('school')}>
        {t('Pokerschule: Poker lernen in Kapiteln', 'Poker school: learn poker chapter by chapter')}
      </button>
      {/* Online-Tische brauchen den Spielserver; auf GitHub Pages gibt es ihn nicht. */}
      {ONLINE_AVAILABLE && (
        <button className="btn start-online" onClick={() => navigate('online')}>
          {t('Online mit Freunden spielen', 'Play online with friends')}{onlineName ? ` · ${onlineName}` : ''}
        </button>
      )}
      <nav className="start-links">
        <button className="btn btn-small btn-ghost" onClick={() => navigate('rules')}>{t('Regeln und Handrangfolge', 'Rules and hand rankings')}</button>
        <button className="btn btn-small btn-ghost" onClick={() => navigate('stats')}>{t('Statistik', 'Statistics')}</button>
        <button className="btn btn-small btn-ghost" onClick={() => navigate('history')}>{t('Hand-Verlauf', 'Hand history')}</button>
        <button className="btn btn-small btn-ghost" onClick={() => navigate('settings')}>{t('Einstellungen', 'Settings')}</button>
        <button className="btn btn-small btn-ghost" onClick={() => navigate('legal')}>{t('Impressum und Datenschutz', 'Legal notice and privacy')}</button>
      </nav>
      <p className="start-foot">{t('Nur Spielgeld. Es gibt keine Einsätze, Käufe oder Auszahlungen mit echtem Geld.', 'Play money only. There are no bets, purchases or payouts with real money.')}</p>
    </main>
  );
}
