import { useOnline } from '../online/onlineStore';
import { NameDialog } from './NameDialog';
import { useGameStore } from '../state/gameStore';
import { t } from '../i18n';

/** Einladungen, Hinweise und der Namensdialog: in jeder Ansicht sichtbar. */
export function Overlays() {
  const invites = useOnline((s) => s.invites);
  const notice = useOnline((s) => s.notice);
  const join = useOnline((s) => s.joinTable);
  const dismiss = useOnline((s) => s.dismissInvite);
  const clearNotice = useOnline((s) => s.clearNotice);
  const soloToasts = useGameStore((s) => s.toasts);
  return (
    <>
      <div className="toasts" aria-live="assertive">
        {soloToasts.map((x) => (
          <div key={x.id} className="toast toast-award">
            <strong>{x.title}</strong>
            <span>{x.text}</span>
          </div>
        ))}
        {invites.map((i) => (
          <div key={i.code} className="toast toast-invite">
            <span>
              <strong>{i.from}</strong> {t('lädt dich an einen Tisch ein.', 'invites you to a table.')}
            </span>
            <span className="toast-buttons">
              <button className="btn btn-small btn-primary" onClick={() => join(i.code)}>{t('Annehmen', 'Accept')}</button>
              <button className="btn btn-small" onClick={() => dismiss(i.code)}>{t('Ablehnen', 'Decline')}</button>
            </span>
          </div>
        ))}
        {notice && (
          <button className={`toast toast-${notice.kind}`} onClick={clearNotice}>
            {notice.text}
          </button>
        )}
      </div>
      <NameDialog />
    </>
  );
}
