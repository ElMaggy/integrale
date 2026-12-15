// Zweisprachigkeit ohne Wörterbuch-Datei: Texte stehen als Paar direkt an der Stelle, an der sie gebraucht werden.
export type Lang = 'de' | 'en';

let lang: Lang = 'de';

export const getLang = (): Lang => lang;
export const setLang = (next: Lang): void => {
  lang = next;
  // Auf dem Server gibt es kein Dokument; dort wird nur die Sprache gemerkt.
  const doc = (globalThis as { document?: { documentElement: { lang: string } } }).document;
  if (doc) doc.documentElement.lang = next;
};

/** Sprache des Browsers als Voreinstellung. */
export function browserLang(): Lang {
  // integrale ist eine deutschsprachige Seite: dort immer mit Deutsch starten (umstellbar).
  if (import.meta.env?.VITE_INTEGRALE === '1') return 'de';
  const nav = typeof navigator !== 'undefined' ? navigator.language : 'de';
  return nav.toLowerCase().startsWith('de') ? 'de' : 'en';
}

/** Liefert den Text in der gewählten Sprache. */
export const t = (de: string, en: string): string => (lang === 'en' ? en : de);

/** Zahl mit Tausendertrennzeichen in der gewählten Sprache. */
export const num = (n: number): string => n.toLocaleString(lang === 'en' ? 'en-US' : 'de-DE');

/** Anzeigename: der Mensch heißt im Solo-Spiel intern "Du". */
export const dn = (name: string): string => (name === 'Du' ? t('Du', 'You') : name);

// ---------- Handnamen ----------
// Die Engine benennt Hände deutsch (so stehen sie auch im gespeicherten Verlauf); für Englisch wird übersetzt.
const SINGULAR: Record<string, string> = { Zwei: 'Two', Drei: 'Three', Vier: 'Four', Fünf: 'Five', Sechs: 'Six', Sieben: 'Seven', Acht: 'Eight', Neun: 'Nine', Zehn: 'Ten', Bube: 'Jack', Dame: 'Queen', König: 'King', Ass: 'Ace' };
const PLURAL: Record<string, string> = { Zweien: 'Twos', Dreien: 'Threes', Vieren: 'Fours', Fünfen: 'Fives', Sechsen: 'Sixes', Siebenen: 'Sevens', Achten: 'Eights', Neunen: 'Nines', Zehnen: 'Tens', Buben: 'Jacks', Damen: 'Queens', Könige: 'Kings', Asse: 'Aces' };
const HAND_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Straight Flush bis (\S+)$/, (m) => `Straight Flush, ${SINGULAR[m[1]]} high`],
  [/^Vierling (\S+)$/, (m) => `Four of a Kind, ${PLURAL[m[1]]}`],
  [/^Full House, (\S+) über (\S+)$/, (m) => `Full House, ${PLURAL[m[1]]} over ${PLURAL[m[2]]}`],
  [/^Flush, (\S+) hoch$/, (m) => `Flush, ${SINGULAR[m[1]]} high`],
  [/^Straße bis (\S+)$/, (m) => `Straight, ${SINGULAR[m[1]]} high`],
  [/^Drilling (\S+)$/, (m) => `Three of a Kind, ${PLURAL[m[1]]}`],
  [/^Zwei Paare, (\S+) und (\S+)$/, (m) => `Two Pair, ${PLURAL[m[1]]} and ${PLURAL[m[2]]}`],
  [/^Ein Paar (\S+)$/, (m) => `Pair of ${PLURAL[m[1]]}`],
  [/^High Card (\S+)$/, (m) => `High Card ${SINGULAR[m[1]]}`],
];

/** Handname in der gewählten Sprache. */
export function handName(de: string): string {
  if (lang === 'de') return de;
  for (const [re, fn] of HAND_PATTERNS) {
    const m = de.match(re);
    if (m) return fn(m);
  }
  return de;
}

// ---------- Texte vom Server ----------
// Der Server schreibt deutsch; feste Meldungen und Sitz-Zusätze werden hier für Englisch übersetzt.
const STYLE_EN: Record<string, string> = { Fels: 'Rock', 'Calling Station': 'Calling Station', Hai: 'Shark', Maniac: 'Maniac', Profi: 'Pro' };
export const styleName = (de: string): string => (lang === 'en' ? (STYLE_EN[de] ?? de) : de);

const SERVER_EXACT: Record<string, string> = {
  'Der Tisch ist voll.': 'The table is full.',
  'Der Tisch ist voll: Es ist kein Bot-Platz mehr frei.': 'The table is full: there is no bot seat left.',
  'Verbindung verloren.': 'Connection lost.',
  'Du bist jetzt Gastgeber des Tisches.': 'You are now the host of this table.',
  'Nur der Gastgeber kann Spieler entfernen.': 'Only the host can remove players.',
  'Dieser Spieler kann nicht entfernt werden.': 'This player cannot be removed.',
  'Der Gastgeber hat dich vom Tisch entfernt.': 'The host removed you from the table.',
  'Nur der Gastgeber kann die Einstellungen ändern.': 'Only the host can change the settings.',
  'Das Spiel läuft bereits.': 'The game is already running.',
  'Es sitzen schon mehr Spieler am Tisch als Plätze gewählt sind.': 'There are already more players at the table than seats selected.',
  'Nur der Gastgeber kann den Tisch beenden.': 'Only the host can close the table.',
  'Der Gastgeber hat den Tisch beendet.': 'The host closed the table.',
  'Der Tisch wurde geschlossen, weil niemand mehr da war.': 'The table was closed because nobody was left.',
  'Nur der Gastgeber kann starten.': 'Only the host can start the game.',
  'Du sitzt nicht an diesem Tisch.': 'You are not seated at this table.',
  'Du bist nicht am Zug.': 'It is not your turn.',
  'Unbekannter Spielzug.': 'Unknown move.',
  'Ungültiger Spielzug.': 'Invalid move.',
  'Neu einkaufen geht erst, wenn du keine Chips mehr hast.': 'You can only rebuy once you are out of chips.',
  'Du bist zur nächsten Hand wieder dabei.': 'You are back in for the next hand.',
  'Ungültige Tisch-Einstellungen.': 'Invalid table settings.',
  'Du hast die Seite in einem anderen Fenster geöffnet. Dieses Fenster ist jetzt abgemeldet.': 'You opened the site in another window. This window is now signed out.',
  'Zu viele Nachrichten. Verbindung wird getrennt.': 'Too many messages. Disconnecting.',
  'Nachricht nicht lesbar.': 'Message could not be read.',
  'Interner Fehler.': 'Internal error.',
  'Du bist an keinem Tisch.': 'You are not at a table.',
  'Es sind gerade zu viele Tische offen.': 'Too many tables are open right now.',
  'Diesen Tisch gibt es nicht (mehr).': 'This table does not exist (any more).',
  'Zu viele Einladungen. Warte einen Moment.': 'Too many invitations. Please wait a moment.',
  'Diesen Spieler gibt es nicht. Schreibweise: Name#123': 'This player does not exist. Format: Name#123',
  'Du kannst dich nicht selbst einladen.': 'You cannot invite yourself.',
  'Unbekannte Nachricht.': 'Unknown message.',
  'Du hast bereits einen Namen. Nutze "Umbenennen".': 'You already have a name. Use "Rename".',
  'Wähle zuerst einen Namen.': 'Choose a name first.',
  'Bitte gib einen Namen ein.': 'Please enter a name.',
  'Der Name braucht 3 bis 14 Zeichen: Buchstaben, Ziffern, Leerzeichen, Bindestrich oder Unterstrich.': 'The name needs 3 to 14 characters: letters, digits, spaces, hyphen or underscore.',
  'Dieser Name ist nicht erlaubt.': 'This name is not allowed.',
  'Für diesen Namen sind alle 1.000 Nummern vergeben. Bitte wähle einen anderen.': 'All 1,000 numbers for this name are taken. Please choose another one.',
  'Unbekannter Spieler.': 'Unknown player.',
  'Du kannst deinen Namen höchstens fünfmal am Tag ändern.': 'You can change your name at most five times a day.',
  'Verbindung weg': 'disconnected',
  'setzt aus': 'sitting out',
  'Bot · hält Platz frei': 'Bot · holding the seat',
};
const SERVER_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^(.+) ist gerade nicht online\. Schick stattdessen den Einladungslink\.$/, (m) => `${m[1]} is not online right now. Send the invitation link instead.`],
  [/^(.+) ist schon an diesem Tisch\.$/, (m) => `${m[1]} is already at this table.`],
  [/^Einladung an (.+) gesendet\.$/, (m) => `Invitation sent to ${m[1]}.`],
  [/^Bot · (.+) · auf Tilt$/, (m) => `Bot · ${styleName(m[1])} · on tilt`],
  [/^Bot · (.+)$/, (m) => `Bot · ${styleName(m[1])}`],
];

/** Übersetzt eine Meldung oder einen Sitz-Zusatz des Servers; unbekannte Texte bleiben, wie sie sind. */
export function fromServer(text: string): string {
  if (lang === 'de') return text;
  if (SERVER_EXACT[text]) return SERVER_EXACT[text];
  for (const [re, fn] of SERVER_PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m);
  }
  return text;
}

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export const difficultyName = (d: 'easy' | 'medium' | 'hard'): string => ({ easy: t('Leicht', 'Easy'), medium: t('Mittel', 'Medium'), hard: t('Schwer', 'Hard') })[d];

export const VARIANTS = ['holdem', 'shortdeck', 'omaha'] as const;
export const variantName = (v: 'holdem' | 'shortdeck' | 'omaha'): string => ({ holdem: "Texas Hold'em (No-Limit)", shortdeck: 'Short Deck (6+)', omaha: 'Omaha (Pot-Limit)' })[v];
