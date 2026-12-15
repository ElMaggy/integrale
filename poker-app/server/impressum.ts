// Impressum: Vorlage und Auswertung der Textdatei. Ohne Dateizugriff, damit es überall läuft (Laptop und Cloudflare).

export const IMPRESSUM_TEMPLATE = `# ============================================================
#  IMPRESSUM – bitte ausfüllen
# ============================================================
#  Diese Datei wird bei JEDEM Aufruf der Seite "Impressum und
#  Datenschutz" neu gelesen. Änderungen gelten sofort, ein
#  Neustart des Servers ist nicht nötig.
#
#  Schreibweise:  Feldname: Wert
#  Zeilen mit # am Anfang sind Hinweise und werden ignoriert.
#  Leere Felder werden auf der Seite weggelassen.
#  Solange ein Pflichtfeld leer ist, zeigt die Seite einen
#  deutlichen Hinweis, dass das Impressum unvollständig ist.
#
#  Keine Rechtsberatung. Grundlage ist § 5 DDG (früher TMG):
#  Name, ladungsfähige Anschrift und Angaben für eine schnelle
#  Kontaktaufnahme.
# ============================================================

# --- Pflichtfelder -------------------------------------------

# Vor- und Nachname der Person, die die Seite betreibt.
Name:

# Straße und Hausnummer. Ein Postfach genügt nicht.
Strasse:

# Postleitzahl und Ort, zum Beispiel: 12345 Musterstadt
PLZ und Ort:

# E-Mail-Adresse, unter der du erreichbar bist.
E-Mail:

# --- Empfohlen -----------------------------------------------

# Telefonnummer. Wird üblicherweise neben der E-Mail-Adresse
# als zweiter schneller Kontaktweg erwartet.
Telefon:

# Land, falls nicht Deutschland.
Land: Deutschland

# --- Nur falls zutreffend ------------------------------------

# Inhaltlich verantwortliche Person (§ 18 Abs. 2 MStV).
# Leer lassen, wenn es dieselbe Person wie oben ist.
Verantwortlich fuer Inhalte:

# Umsatzsteuer-Identifikationsnummer, nur falls vorhanden.
Umsatzsteuer-ID:

# Freier Zusatz, der unter dem Impressum erscheint
# (zum Beispiel: "Privates, nicht kommerzielles Projekt.").
Zusatz: Privates, nicht kommerzielles Projekt. Es wird ausschließlich mit Spielgeld gespielt.
`;

/** Liest "Feldname: Wert"-Zeilen; Zeilen mit # und leere Zeilen werden übersprungen. */
export function parseFields(text: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i <= 0) continue;
    fields[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return fields;
}

export interface Impressum {
  /** Alle Pflichtfelder sind ausgefüllt. */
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

const REQUIRED: [keyof Impressum, string][] = [
  ['name', 'Name'],
  ['street', 'Strasse'],
  ['city', 'PLZ und Ort'],
  ['email', 'E-Mail'],
];

export function parseImpressum(text: string): Impressum {
  const f = parseFields(text);
  const get = (...keys: string[]) => keys.map((k) => f[k]).find((v) => v) ?? '';
  const result: Impressum = {
    complete: false,
    missing: [],
    name: get('name'),
    street: get('strasse', 'straße'),
    city: get('plz und ort', 'ort'),
    country: get('land'),
    email: get('e-mail', 'email'),
    phone: get('telefon'),
    responsible: get('verantwortlich fuer inhalte', 'verantwortlich für inhalte'),
    vatId: get('umsatzsteuer-id'),
    note: get('zusatz'),
  };
  result.missing = REQUIRED.filter(([key]) => !result[key]).map(([, label]) => label);
  result.complete = result.missing.length === 0;
  return result;
}
