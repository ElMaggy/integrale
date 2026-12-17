import { useState } from 'react';
import { DIFFICULTIES, difficultyName, fromServer, getLang, t } from '../i18n';
import type { Difficulty } from '../ai/profiles';
import { myLabel, nameFromAccount, useOnline } from '../online/onlineStore';
import { REACTIONS, REACTIONS_EN } from '../online/protocol';
import type { LobbyState, TableSettings } from '../online/protocol';
import { useGameStore } from '../state/gameStore';
import { TableTools } from './SoloTable';
import { ChatPanel } from './ChatPanel';
import { Table } from './Table';

function SettingsForm({ value, onChange, disabled, minSeats = 2 }: { value: TableSettings; onChange: (s: TableSettings) => void; disabled?: boolean; minSeats?: number }) {
  // Auf schmalen Bildschirmen passen höchstens sechs Plätze an den Tisch.
  const maxSeats = Math.min(window.innerWidth, window.innerHeight) < 700 ? 6 : 9;
  return (
    <>
      <label>
        {t('Plätze am Tisch', 'Seats at the table')}
        <select disabled={disabled} value={value.seats} onChange={(e) => onChange({ ...value, seats: Number(e.target.value) })}>
          {[2, 3, 4, 5, 6, 7, 8, 9].filter((n) => (n <= maxSeats || n === value.seats) && n >= minSeats).map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        {t('Schwierigkeit der Bots', 'Bot difficulty')}
        <select disabled={disabled} value={value.difficulty} onChange={(e) => onChange({ ...value, difficulty: e.target.value as Difficulty })}>
          {DIFFICULTIES.map((d) => (
            <option key={d} value={d}>{difficultyName(d)}</option>
          ))}
        </select>
      </label>
      <label>
        Blinds
        <select disabled={disabled} value={value.bigBlind} onChange={(e) => onChange({ ...value, bigBlind: Number(e.target.value) })}>
          {[10, 20, 50, 100].map((bb) => (
            <option key={bb} value={bb}>{bb / 2} / {bb}</option>
          ))}
        </select>
      </label>
      <label>
        {t('Startstack', 'Starting stack')}
        <select disabled={disabled} value={value.buyInBB} onChange={(e) => onChange({ ...value, buyInBB: Number(e.target.value) })}>
          {[50, 100, 200].map((n) => (
            <option key={n} value={n}>{n * value.bigBlind} Chips ({n} BB)</option>
          ))}
        </select>
      </label>
    </>
  );
}

/** Online-Lobby: Tisch erstellen oder per Code beitreten. */
function Lobby() {
  const identity = useOnline((s) => s.identity);
  const createTable = useOnline((s) => s.createTable);
  const joinTable = useOnline((s) => s.joinTable);
  const openNameDialog = useOnline((s) => s.openNameDialog);
  const [settings, setSettings] = useState<TableSettings>({ seats: 6, difficulty: 'medium', bigBlind: 20, buyInBB: 100 });
  const [code, setCode] = useState('');

  if (!identity) {
    return (
      <div className="start-form">
        <p>{t('Für Online-Tische brauchst du einen Namen, damit dich Freunde einladen können.', 'For online tables you need a name so friends can invite you.')}</p>
        <button className="btn btn-primary" onClick={() => openNameDialog('online')}>{t('Namen wählen', 'Choose a name')}</button>
      </div>
    );
  }
  return (
    <>
      <div className="bankroll">
        <span>{t('Du spielst als', 'You are playing as')}</span>
        <strong>{myLabel(identity)}</strong>
        <small>
          {identity.name === nameFromAccount() ? (
            t('Name von deinem Konto', 'Name from your account')
          ) : (
            <button className="btn btn-small btn-ghost" onClick={() => openNameDialog('rename')}>{t('Umbenennen', 'Rename')}</button>
          )}
        </small>
      </div>
      <div className="start-form">
        <SettingsForm value={settings} onChange={setSettings} />
        <button className="btn btn-primary" onClick={() => createTable(settings)}>{t('Tisch erstellen', 'Create table')}</button>
      </div>
      <form
        className="start-form join-form"
        onSubmit={(e) => {
          e.preventDefault();
          joinTable(code);
        }}
      >
        <label>
          {t('Tischcode eines Freundes', "A friend's table code")}
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={5} placeholder="ABCDE" aria-label={t('Tischcode', 'Table code')} />
        </label>
        <button className="btn" disabled={code.trim().length !== 5}>{t('Beitreten', 'Join')}</button>
      </form>
    </>
  );
}

/** Warteraum vor dem Start: Mitspieler, Einladungen, Einstellungen. */
function WaitingRoom({ lobby }: { lobby: LobbyState }) {
  const identity = useOnline((s) => s.identity)!;
  const recent = useOnline((s) => s.recent);
  const { invite, kick, start, leaveTable, updateSettings } = useOnline.getState();
  const [target, setTarget] = useState('');
  const [copied, setCopied] = useState(false);
  const isHost = lobby.members.find((m) => m.id === identity.id)?.host ?? false;
  const link = `${location.origin}${location.pathname}?tisch=${lobby.code}`;
  const present = new Set(lobby.members.map((m) => m.label));
  const bots = lobby.settings.seats - lobby.members.length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Ohne HTTPS ist die Zwischenablage gesperrt: Feld markieren, damit Strg+C funktioniert.
      const input = document.getElementById('invite-link') as HTMLInputElement | null;
      input?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="waiting">
      <div className="waiting-code">
        <span>{t('Tischcode', 'Table code')}</span>
        <strong>{lobby.code}</strong>
      </div>
      <div className="start-form">
        <label className="stack">
          {t('Einladungslink', 'Invitation link')}
          <span className="row">
            <input id="invite-link" readOnly value={link} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn btn-small" onClick={() => void copy()}>{copied ? t('Kopiert', 'Copied') : t('Kopieren', 'Copy')}</button>
          </span>
        </label>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (target.trim()) invite(target.trim());
            setTarget('');
          }}
        >
          {t('Freund per Namen einladen', 'Invite a friend by name')}
          <span className="row">
            <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Name#123" aria-label={t('Name des Freundes', "Friend's name")} />
            <button className="btn btn-small" disabled={!/#\d{1,3}$/.test(target.trim())}>{t('Einladen', 'Invite')}</button>
          </span>
        </form>
        {recent.filter((r) => !present.has(r)).length > 0 && (
          <div className="stack">
            {t('Zuletzt gespielt mit', 'Recently played with')}
            <span className="chips-row">
              {recent.filter((r) => !present.has(r)).map((r) => (
                <button key={r} className="btn btn-small" onClick={() => invite(r)}>{r}</button>
              ))}
            </span>
          </div>
        )}
      </div>

      <h2>{t(`Am Tisch (${lobby.members.length} von ${lobby.settings.seats})`, `At the table (${lobby.members.length} of ${lobby.settings.seats})`)}</h2>
      <ul className="members">
        {lobby.members.map((m) => (
          <li key={m.id}>
            <span>
              <strong>{m.label}</strong>
              {m.host && <em> {t('Gastgeber', 'Host')}</em>}
              {!m.connected && <em> · {t('Verbindung weg', 'disconnected')}</em>}
            </span>
            {isHost && !m.host && <button className="btn btn-small btn-ghost" onClick={() => kick(m.id)}>{t('Entfernen', 'Remove')}</button>}
          </li>
        ))}
        {bots > 0 && <li className="members-bots">{t(`+ ${bots} ${bots === 1 ? 'Bot füllt' : 'Bots füllen'} beim Start auf`, `+ ${bots} ${bots === 1 ? 'bot fills' : 'bots fill'} the table at the start`)}</li>}
      </ul>

      <div className="start-form">
        <SettingsForm value={lobby.settings} onChange={updateSettings} disabled={!isHost} minSeats={Math.max(2, lobby.members.length)} />
        {isHost ? (
          <button className="btn btn-primary" onClick={start}>{t('Spiel starten', 'Start game')}</button>
        ) : (
          <p className="note">{t('Der Gastgeber startet das Spiel.', 'The host starts the game.')}</p>
        )}
        <button className="btn btn-ghost" onClick={leaveTable}>{t('Tisch verlassen', 'Leave table')}</button>
      </div>
    </div>
  );
}

/** Laufendes Online-Spiel: dieselbe Tischansicht wie im Solo-Modus, gespeist vom Server. */
function OnlineTable({ lobby }: { lobby: LobbyState }) {
  const s = useOnline();
  const update = s.update!;
  const view = update.view;
  const isHost = lobby.members.find((m) => m.id === s.identity?.id)?.host ?? false;

  const leave = () => {
    if (window.confirm(t('Tisch wirklich verlassen? Ein Bot übernimmt deinen Platz.', 'Really leave the table? A bot will take your seat.'))) s.leaveTable();
  };
  // Andere Menschen am Tisch: ihre Kurzreaktionen lassen sich einzeln stummschalten.
  const others = view.seats.filter((x) => x.id !== view.seat && !update.seatLabels[x.id]?.startsWith('Bot')).map((x) => x.name);
  const tools = (
    <>
      <select
        value=""
        onChange={(e) => {
          const v = e.target.value;
          if (v === 'mute') s.toggleReactions();
          else if (v.startsWith('p:')) s.toggleMutePlayer(v.slice(2));
          else if (v !== '') s.react(Number(v));
        }}
        aria-label={t('Kurzreaktion senden', 'Send a quick reaction')}
      >
        <option value="">{t('Reaktion …', 'Reaction …')}</option>
        {(getLang() === 'en' ? REACTIONS_EN : REACTIONS).map((r, i) => (
          <option key={r} value={i}>{r}</option>
        ))}
        <option value="mute">{s.reactionsMuted ? t('Alle Reaktionen wieder anzeigen', 'Show all reactions again') : t('Alle Reaktionen ausblenden', 'Hide all reactions')}</option>
        {others.length > 0 && (
          <optgroup label={t('Einzelne Spieler', 'Individual players')}>
            {others.map((name) => (
              <option key={name} value={`p:${name}`}>
                {s.mutedPlayers.includes(name) ? t(`${name} wieder anzeigen`, `Unmute ${name}`) : t(`${name} stummschalten`, `Mute ${name}`)}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <TableTools />
      {isHost && (
        <button className="btn btn-small btn-ghost" onClick={() => window.confirm(t('Tisch für alle beenden?', 'Close the table for everyone?')) && s.endTable()}>{t('Tisch beenden', 'Close table')}</button>
      )}
    </>
  );
  const notice = update.sittingOut ? (
    <div className="table-notice">
      {t('Du setzt aus und foldest automatisch.', 'You are sitting out and fold automatically.')}
      <button className="btn btn-small btn-primary" onClick={s.sitIn}>{t('Ich bin wieder da', "I'm back")}</button>
    </div>
  ) : s.status !== 'online' ? (
    <div className="table-notice">{t('Verbindung zum Server verloren. Es wird neu verbunden …', 'Connection to the server lost. Reconnecting …')}</div>
  ) : null;

  return (
    <Table
      view={view}
      log={s.log}
      lastActions={s.lastActions}
      reveal={s.reveal}
      busy={s.busy}
      seatLabels={update.seatLabels.map((l) => (l ? fromServer(l) : l))}
      info={`Online · ${t('Tisch', 'Table')} ${lobby.code} · Hand ${view.handNumber} · Blinds ${view.smallBlind}/${view.bigBlind}`}
      tools={tools}
      turnEndsAt={s.turnEndsAt}
      seatBubbles={s.reactions}
      notice={notice}
      onAct={s.act}
      onRebuy={s.rebuy}
      onLeave={leave}
    />
  );
}

export function OnlineScreen() {
  const code = useOnline((s) => (s.identity ? s.lobby?.code : undefined));
  return (
    <>
      <OnlineContent />
      {code && <ChatPanel key={code} />}
    </>
  );
}

function OnlineContent() {
  const status = useOnline((s) => s.status);
  const lobby = useOnline((s) => s.lobby);
  const update = useOnline((s) => s.update);
  const identity = useOnline((s) => s.identity);
  const leaveTable = useOnline((s) => s.leaveTable);
  const navigate = useGameStore((s) => s.navigate);

  if (lobby?.started && update && identity) return <OnlineTable lobby={lobby} />;

  return (
    <main className="start online">
      <button className="btn btn-small btn-ghost back" onClick={() => navigate('start')}>{t('← Zurück', '← Back')}</button>
      <h1>Online</h1>
      <p className="start-sub">{t('Mit Freunden an einem Tisch · leere Plätze füllen Bots', 'At one table with friends · bots fill the empty seats')}</p>
      {status !== 'online' ? (
        <div className="start-form">
          <p>
            <strong>{t('Der Online-Server ist nicht erreichbar.', 'The online server cannot be reached.')}</strong>
          </p>
          <p className="note">
            {t('Online-Tische funktionieren nur, wenn die Seite über den Poker-Server geöffnet ist. Auf dem Rechner des Gastgebers:', "Online tables only work when the site is opened through the poker server. On the host's computer:")} <code>server-starten.bat</code> {t('starten und die dort angezeigte Adresse öffnen.', 'run it and open the address shown there.')}
          </p>
        </div>
      ) : lobby?.started ? (
        <div className="start-form">
          <p>
            <strong>{t('Du steigst zur nächsten Hand ein.', 'You will join at the next hand.')}</strong>
          </p>
          <p className="note">{t(`Tisch ${lobby.code}: Sobald die laufende Hand vorbei ist, übernimmst du den Platz eines Bots.`, `Table ${lobby.code}: as soon as the current hand is over, you take a bot's seat.`)}</p>
          <button className="btn btn-ghost" onClick={leaveTable}>{t('Doch nicht', 'Never mind')}</button>
        </div>
      ) : lobby ? (
        <WaitingRoom lobby={lobby} />
      ) : (
        <Lobby />
      )}
      <nav className="start-links">
        <button className="btn btn-small btn-ghost" onClick={() => navigate('legal')}>{t('Impressum und Datenschutz', 'Legal notice and privacy')}</button>
      </nav>
    </main>
  );
}
