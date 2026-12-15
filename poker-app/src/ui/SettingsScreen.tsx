import { useGameStore } from '../state/gameStore';
import { SPEEDS, speedName, useSettings } from '../state/settingsStore';
import { t } from '../i18n';
import type { Lang } from '../i18n';
import type { Speed } from '../state/settingsStore';
import { applyImport, buildExport, resetAll } from '../state/persistence';
import { playSound } from './sound';
import { myLabel, useOnline } from '../online/onlineStore';
import { useState } from 'react';

export function SettingsScreen() {
  const navigate = useGameStore((s) => s.navigate);
  const s = useSettings();
  const identity = useOnline((x) => x.identity);
  const [code, setCode] = useState('');
  const [shown, setShown] = useState(false);

  // Übertragungscode: Kennung und geheimer Schlüssel des Online-Namens, für den Umzug auf ein anderes Gerät.
  const ownCode = () => {
    try {
      const raw = localStorage.getItem('poker.identity');
      return raw ? btoa(unescape(encodeURIComponent(raw))) : '';
    } catch {
      return '';
    }
  };
  const applyCode = () => {
    try {
      const data = JSON.parse(decodeURIComponent(escape(atob(code.trim())))) as { id?: unknown; token?: unknown };
      if (typeof data.id !== 'string' || typeof data.token !== 'string') throw new Error('Format');
      localStorage.setItem('poker.identity', JSON.stringify(data));
      localStorage.setItem('poker.nameAsked', 'true');
      window.location.reload();
    } catch {
      window.alert(t('Das ist kein gültiger Übertragungscode.', 'This is not a valid transfer code.'));
    }
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify(buildExport(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `poker-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importData = async (file: File | undefined) => {
    if (!file) return;
    try {
      applyImport(await file.text());
      window.location.reload();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : t('Import fehlgeschlagen.', 'Import failed.'));
    }
  };
  const reset = () => {
    if (!window.confirm(t('Bankroll, Statistik, Hand-Verlauf, Speicherstand und Einstellungen wirklich löschen? Das lässt sich nicht rückgängig machen.', 'Really delete bankroll, statistics, hand history, saved table and settings? This cannot be undone.'))) return;
    resetAll();
    window.location.reload();
  };
  return (
    <main className="page">
      <button className="btn btn-small btn-ghost" onClick={() => navigate('start')}>{t('← Zurück', '← Back')}</button>
      <h1>{t('Einstellungen', 'Settings')}</h1>
      <div className="start-form">
        <label>
          {t('Sprache', 'Language')}
          <select value={s.language} onChange={(e) => s.update({ language: e.target.value as Lang })}>
            <option value="de">Deutsch</option>
            <option value="en">English</option>
          </select>
        </label>
        <label>
          {t('Spieltempo', 'Game speed')}
          <select value={s.speed} onChange={(e) => s.update({ speed: e.target.value as Speed })}>
            {SPEEDS.map((v) => (
              <option key={v} value={v}>{speedName(v)}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Ton', 'Sound')}
          <input type="checkbox" checked={s.sound} onChange={(e) => s.update({ sound: e.target.checked })} />
        </label>
        <label>
          {t('Lautstärke', 'Volume')}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.volume}
            onChange={(e) => s.update({ volume: Number(e.target.value) })}
            onPointerUp={() => playSound('chips')}
            onKeyUp={() => playSound('chips')}
          />
        </label>
        <label>
          {t('Vier-Farben-Deck (Kreuz grün, Karo blau)', 'Four-colour deck (clubs green, diamonds blue)')}
          <input type="checkbox" checked={s.fourColorDeck} onChange={(e) => s.update({ fourColorDeck: e.target.checked })} />
        </label>
        <label>
          {t('Animationen', 'Animations')}
          <input type="checkbox" checked={s.animations} onChange={(e) => s.update({ animations: e.target.checked })} />
        </label>
        <label>
          {t('Trainingsmodus: Gewinnchance und Pot Odds anzeigen (nur Solo)', 'Training mode: show win chance and pot odds (solo only)')}
          <input type="checkbox" checked={s.trainer} onChange={(e) => s.update({ trainer: e.target.checked })} />
        </label>
        <label>
          {t('Nächste Hand automatisch starten', 'Start the next hand automatically')}
          <input type="checkbox" checked={s.autoNextHand} onChange={(e) => s.update({ autoNextHand: e.target.checked })} />
        </label>
        <label>
          {t('Sprüche der Bots anzeigen', 'Show bot table talk')}
          <input type="checkbox" checked={s.botChat} onChange={(e) => s.update({ botChat: e.target.checked })} />
        </label>
      </div>

      <h2>{t('Online-Name auf ein anderes Gerät übertragen', 'Move your online name to another device')}</h2>
      <p className="note">
        {identity ? t(`Dein Name: ${myLabel(identity)}. `, `Your name: ${myLabel(identity)}. `) : t('Du hast auf diesem Gerät noch keinen Online-Namen. ', 'You do not have an online name on this device yet. ')}
        {t('Der Übertragungscode enthält deinen geheimen Schlüssel. Wer ihn kennt, kann unter deinem Namen spielen, also gib ihn nicht weiter.', 'The transfer code contains your secret key. Anyone who knows it can play under your name, so do not share it.')}
      </p>
      <div className="start-form">
        {identity && (
          <div className="stack">
            <button className="btn" onClick={() => setShown(!shown)}>{shown ? t('Code verbergen', 'Hide code') : t('Meinen Übertragungscode anzeigen', 'Show my transfer code')}</button>
            {shown && <textarea readOnly rows={4} value={ownCode()} onFocus={(e) => e.target.select()} aria-label={t('Übertragungscode', 'Transfer code')} />}
          </div>
        )}
        <div className="stack">
          {t('Code von einem anderen Gerät einfügen', 'Paste a code from another device')}
          <span className="row">
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('Übertragungscode', 'Transfer code')} aria-label={t('Übertragungscode einfügen', 'Paste transfer code')} />
            <button className="btn btn-small" disabled={code.trim().length < 20} onClick={applyCode}>{t('Übernehmen', 'Apply')}</button>
          </span>
        </div>
      </div>

      <h2>{t('Daten', 'Data')}</h2>
      <p className="note">{t('Alle Daten liegen nur in diesem Browser. Mit dem Export kannst du sie sichern oder auf ein anderes Gerät übertragen.', 'All data is stored only in this browser. Use the export to back it up or move it to another device.')}</p>
      <div className="data-row">
        <button className="btn" onClick={exportData}>{t('Exportieren', 'Export')}</button>
        <label className="btn">
          {t('Importieren', 'Import')}
          <input type="file" accept="application/json,.json" hidden onChange={(e) => void importData(e.target.files?.[0])} />
        </label>
        <button className="btn btn-fold" onClick={reset}>{t('Alles zurücksetzen', 'Reset everything')}</button>
      </div>
    </main>
  );
}
