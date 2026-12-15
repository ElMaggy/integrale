import { useState } from 'react';
import { myLabel, useOnline } from '../online/onlineStore';
import { t } from '../i18n';

/** Dialog zur Namenswahl. Beim ersten Öffnen überspringbar; die Nummer hinter dem Namen vergibt der Server. */
export function NameDialog() {
  const mode = useOnline((s) => s.nameDialog);
  const error = useOnline((s) => s.nameError);
  const identity = useOnline((s) => s.identity);
  const submit = useOnline((s) => s.submitName);
  const skip = useOnline((s) => s.skipNameDialog);
  const [name, setName] = useState('');
  if (!mode) return null;

  const title = mode === 'rename' ? t('Neuen Namen wählen', 'Choose a new name') : t('Wie möchtest du heißen?', 'What would you like to be called?');
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title}>
      <form
        className="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          submit(name);
        }}
      >
        <h2>{title}</h2>
        <p>
          {mode === 'rename'
            ? t(`Aktuell: ${myLabel(identity)}. Mit dem neuen Namen bekommst du auch eine neue Nummer.`, `Current: ${myLabel(identity)}. With the new name you also get a new number.`)
            : t('Unter diesem Namen können dich Freunde an einen Online-Tisch einladen. Hinter den Namen kommt automatisch eine Nummer, zum Beispiel Max#005. Eine Anmeldung gibt es nicht.', 'Friends can invite you to an online table under this name. A number is added automatically, for example Max#005. There is no sign-up.')}
        </p>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Dein Name', 'Your name')} maxLength={14} aria-label="Name" />
        <small>{t('3 bis 14 Zeichen: Buchstaben, Ziffern, Leerzeichen, Bindestrich, Unterstrich', '3 to 14 characters: letters, digits, spaces, hyphen, underscore')}</small>
        {error && <div className="dialog-error">{error}</div>}
        <div className="dialog-buttons">
          <button type="button" className="btn btn-ghost" onClick={skip}>
            {mode === 'first' ? t('Später', 'Later') : t('Abbrechen', 'Cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={name.trim().length < 3}>{t('Übernehmen', 'Confirm')}</button>
        </div>
        {mode === 'first' && <small>{t('Ohne Namen kannst du weiterhin allein gegen Bots spielen.', 'Without a name you can still play alone against bots.')}</small>}
      </form>
    </div>
  );
}
