// Wer mit einem Konto angemeldet ist, spielt online automatisch unter dem Kontonamen.
// Das Namensfeld der Online-Spiele wird dann ausgefüllt und gesperrt; nach dem Abmelden
// ist es wieder frei und zeigt den zuletzt selbst gewählten Namen.
import { konto, start as kontoStart } from './konto.js?v=mxrj86u6';

/** Längster Name, den die Online-Räume annehmen (so lang wie ein Kontoname sein darf). */
export const NAME_MAX = 20;

/**
 * Verbindet ein Namensfeld mit dem Konto.
 * gemerkt: liefert den zuletzt selbst eingegebenen Namen (für die Zeit ohne Anmeldung).
 */
export function nameFeldMitKonto(input, gemerkt) {
  input.maxLength = NAME_MAX;
  const hinweis = document.createElement('small');
  hinweis.className = 'konto-name-hinweis';
  hinweis.textContent = 'Name von deinem Konto';
  hinweis.hidden = true;
  input.insertAdjacentElement('afterend', hinweis);
  let vomKonto = false;
  kontoStart(); // setzt den gemerkten Kontonamen, falls die Kopfzeile noch nicht geladen ist
  konto.abonnieren((z) => {
    if (z.name) {
      input.value = z.name;
      input.readOnly = true;
      input.title = 'Angemeldet: Du spielst unter deinem Kontonamen.';
      hinweis.hidden = false;
      vomKonto = true;
    } else if (vomKonto) {
      input.value = gemerkt() ?? '';
      input.readOnly = false;
      input.title = '';
      hinweis.hidden = true;
      vomKonto = false;
    }
  });
}
