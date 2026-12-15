import { useEffect, useState } from 'react';
import { useGameStore } from '../state/gameStore';
import { getLang, t } from '../i18n';

interface Impressum {
  complete: boolean;
  missing: string[];
  name: string;
  street: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  responsible: string;
  vatId: string;
  note: string;
}

/** Impressum und Datenschutz. Die Angaben kommen bei jedem Öffnen frisch vom Server (Datei impressum.txt). */
export function LegalScreen() {
  const navigate = useGameStore((s) => s.navigate);
  const [data, setData] = useState<Impressum | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('./api/impressum', { cache: 'no-store' })
      .then((res) => {
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error('kein Server');
        return res.json() as Promise<Impressum>;
      })
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const who = data?.complete ? data.name : 'der im Impressum genannte Betreiber';

  return (
    <main className="page legal">
      <button className="btn btn-small btn-ghost" onClick={() => navigate('start')}>{t('← Zurück', '← Back')}</button>
      {getLang() === 'en' && <p className="note">The legal notice and privacy policy are provided in German, as required for a website operated from Germany. In short: play money only, no accounts, no tracking; your data stays in your browser.</p>}
      <h1>Impressum</h1>
      {failed ? (
        <p className="note">Das Impressum konnte nicht geladen werden. Es steht zur Verfügung, wenn die Seite über den Poker-Server geöffnet ist.</p>
      ) : !data ? (
        <p className="note">Wird geladen …</p>
      ) : (
        <>
          {!data.complete && (
            <p className="legal-warning">
              Das Impressum ist noch nicht vollständig ausgefüllt. Es fehlt: {data.missing.join(', ')}. Der Betreiber trägt die Angaben in der Datei <code>impressum.txt</code> ein.
            </p>
          )}
          <h2>Angaben gemäß § 5 DDG</h2>
          <address>
            {data.name && <div>{data.name}</div>}
            {data.street && <div>{data.street}</div>}
            {data.city && <div>{data.city}</div>}
            {data.country && <div>{data.country}</div>}
          </address>
          {(data.email || data.phone) && (
            <>
              <h2>Kontakt</h2>
              <address>
                {data.email && (
                  <div>
                    E-Mail: <a href={`mailto:${data.email}`}>{data.email}</a>
                  </div>
                )}
                {data.phone && <div>Telefon: {data.phone}</div>}
              </address>
            </>
          )}
          {data.vatId && (
            <>
              <h2>Umsatzsteuer-ID</h2>
              <p>{data.vatId}</p>
            </>
          )}
          <h2>Inhaltlich verantwortlich</h2>
          <p>{data.responsible || data.name || '–'}</p>
          {data.note && <p className="note">{data.note}</p>}
        </>
      )}

      <h1 className="legal-second">Datenschutz</h1>
      <h2>Verantwortlich</h2>
      <p>Verantwortlich für die Verarbeitung personenbezogener Daten auf dieser Seite ist {who}. Die Kontaktdaten stehen im Impressum.</p>

      <h2>Kurz gesagt</h2>
      <ul>
        <li>Es gibt keine Anmeldung, keine Werbung, keine Analyse-Dienste und keine Cookies.</li>
        <li>Es wird ausschließlich mit Spielgeld gespielt. Zahlungsdaten werden nicht erhoben.</li>
        <li>Der Server steht privat beim Betreiber und nicht bei einem Hosting-Unternehmen.</li>
      </ul>

      <h2>Daten in deinem Browser</h2>
      <p>
        Einstellungen, Spielchips, Statistik, Hand-Verlauf und der Speicherstand des Solo-Spiels liegen nur im Speicher deines Browsers (localStorage). Sie werden nicht übertragen. Du kannst sie unter „Einstellungen“ exportieren oder vollständig löschen.
      </p>

      <h2>Online-Spiel</h2>
      <ul>
        <li>
          <strong>Name und Nummer:</strong> Wenn du einen Namen wählst, speichert der Server diesen Namen, die vergebene Nummer, eine Prüfsumme deines geheimen Schlüssels sowie Erstell- und letztes Nutzungsdatum. Der Schlüssel selbst liegt nur in deinem Browser. Namen, die 180 Tage nicht benutzt wurden, werden gelöscht.
        </li>
        <li>
          <strong>Sichtbarkeit:</strong> Dein Name mit Nummer ist für Mitspieler an deinem Tisch und für Spieler sichtbar, die du einlädst.
        </li>
        <li>
          <strong>Spielverlauf:</strong> Spielzüge werden nur für die Dauer des Tisches im Arbeitsspeicher des Servers verarbeitet und nicht dauerhaft gespeichert.
        </li>
        <li>
          <strong>IP-Adresse:</strong> Für die Verbindung wird deine IP-Adresse technisch verarbeitet, unter anderem um Missbrauch zu begrenzen. Sie wird vom Poker-Server nicht dauerhaft gespeichert.
        </li>
      </ul>
      <p>Rechtsgrundlage ist Art. 6 Abs. 1 Buchstabe b und f DSGVO: Die Verarbeitung ist nötig, um das Spiel bereitzustellen und den Server vor Missbrauch zu schützen.</p>

      <h2>Empfänger</h2>
      <p>
        Die Adresse der Seite wird über den Dienst Duck DNS aufgelöst. Das Zertifikat für die verschlüsselte Verbindung stammt von einer öffentlichen Zertifizierungsstelle (zum Beispiel Let's Encrypt). Beide erhalten dabei keine Spieldaten. Eine Weitergabe deiner Daten an sonstige Dritte findet nicht statt.
      </p>

      <h2>Deine Rechte</h2>
      <p>
        Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Wende dich dafür an die im Impressum genannte Adresse. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren.
      </p>
    </main>
  );
}
