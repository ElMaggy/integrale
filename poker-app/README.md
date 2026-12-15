# Poker-Website – Texas Hold'em gegen Bots

Nur Spielgeld, kein Echtgeld. Läuft komplett im Browser.

## Starten (Windows, PowerShell)

Voraussetzung: Node.js LTS (https://nodejs.org).

```powershell
cd "$HOME\Documents\Poker website"
npm install
npm run dev
```

Danach die angezeigte Adresse (meist http://localhost:5173) im Browser öffnen.

## Online mit Freunden (Server auf dem eigenen Rechner)

1. Doppelklick auf `server-starten.bat` (oder `npm run server` in PowerShell). Der Server baut die Seite und zeigt die Adressen an.
2. Auf diesem Rechner `http://localhost:8080` öffnen. Geräte im selben WLAN nutzen die angezeigte Heimnetz-Adresse.
3. "Online mit Freunden spielen" → Namen wählen → Tisch erstellen → Freunde per Link, Tischcode oder Name#Nummer einladen.

- Anderer Port: in PowerShell `$env:PORT=8090; npm run server`.
- Namen und Nummernzähler liegen in `data/registry.json`. Beim Wechsel auf einen anderen Rechner diesen Ordner mitnehmen.
- Beim Entwickeln: `npm run server:dev` und parallel `npm run dev`; die Entwicklungsseite nutzt dann den Server auf Port 8080 mit.

## Aus dem Internet erreichbar machen (HTTPS)

Einmalige Einrichtung auf dem Rechner, auf dem der Server läuft:

1. **Dateien anlegen lassen:** `server-starten.bat` einmal starten. Der Server legt `impressum.txt` und `duckdns.txt` an. Beide bleiben auf diesem Rechner und werden nicht zu GitHub hochgeladen.
2. **Impressum:** `impressum.txt` mit dem Editor öffnen und ausfüllen. Die Datei wird bei jedem Aufruf der Seite neu gelesen, ein Neustart ist nicht nötig.
3. **Duck DNS:** Auf https://www.duckdns.org anmelden, die Subdomain `potenzen` anlegen und den Token in `duckdns.txt` hinter `Token:` eintragen. Der Server meldet die aktuelle Internet-Adresse beim Start und danach alle 5 Minuten.
4. **Router:** Dem Rechner im Router eine feste Adresse zuweisen und zwei Freigaben auf diese Adresse einrichten: **TCP 80 → 80** und **TCP 443 → 443**. UDP ist nicht nötig. Port 8080 wird nicht freigegeben.
5. **Caddy:** Von https://caddyserver.com/download die Version „Windows amd64“ laden, in `caddy.exe` umbenennen und in den Projektordner legen.
6. **Starten:** Ab jetzt `internet-starten.bat` statt `server-starten.bat` verwenden. Es öffnen sich zwei Fenster (Caddy und Poker-Server), beide müssen offen bleiben. Die Nachfragen der Windows-Firewall für Caddy und Node.js erlauben.
7. **Testen:** Mit dem Handy über mobile Daten (nicht im eigenen WLAN) `https://potenzen.duckdns.org` öffnen. Das erste Zertifikat braucht bis zu einer Minute.

Hinweise:

- Aus dem eigenen WLAN heraus funktioniert die öffentliche Adresse bei manchen Routern nicht. Dort die Heimnetz-Adresse des Servers verwenden.
- Namen sind an die Adresse gebunden: Unter `https://potenzen.duckdns.org` wählt jeder einmal neu einen Namen.
- Andere Adresse als `potenzen.duckdns.org`? Erste Zeile in `Caddyfile` und `Domain:` in `duckdns.txt` anpassen.
- Der Server ist nur erreichbar, solange der Rechner läuft, nicht schläft und beide Fenster offen sind.

## Bei Cloudflare veröffentlichen (ohne eigenen Rechner)

Die Seite und der Online-Server laufen auch komplett bei Cloudflare im kostenlosen Tarif. Der Laptop muss dann nicht eingeschaltet sein. Der Server auf dem eigenen Rechner (oben) funktioniert weiterhin; beide nutzen denselben Spielcode.

Einmalig:

1. Kostenloses Konto auf https://dash.cloudflare.com anlegen.
2. `cloudflare-veroeffentlichen.bat` starten. Beim ersten Mal öffnet sich der Browser zur Anmeldung, und Cloudflare fragt nach einem Namen für die Adresse (`<konto>.workers.dev`).
3. Die Seite ist danach unter `https://potenzen.<konto>.workers.dev` erreichbar, mit HTTPS und ohne Portfreigabe.

Ohne eigenen Rechner geht es auch direkt über die Cloudflare-Seite: unter "Workers & Pages" das GitHub-Repository importieren, als Projektname `potenzen` eintragen (wie in `wrangler.jsonc`), Build-Befehl `npx vite build`, Deploy-Befehl `npx wrangler deploy`. Danach veröffentlicht Cloudflare jeden neuen Stand des Zweigs `main` von selbst. Das Impressum wird dann in den Einstellungen des Workers als Secret `IMPRESSUM` eingetragen (Inhalt der `impressum.txt`).

Nach jeder Änderung (`git pull`) dasselbe Skript noch einmal starten. Liegt `impressum.txt` im Ordner, hinterlegt das Skript ihren Inhalt als geheimen Wert `IMPRESSUM` bei Cloudflare; die Datei selbst wird nicht hochgeladen und steht nicht im Repository.

So ist es gebaut:

- `worker/index.ts`: Der Worker liefert die Dateien aus `dist` aus und reicht `/ws` an ein einziges Durable Object (`PokerHub`) weiter. Darin laufen `server/hub.ts` und `server/table.ts` unverändert.
- Das Namensverzeichnis liegt in der SQLite-Datenbank des Durable Objects und übersteht Neustarts.
- `wrangler.jsonc`: Einstellungen. `BOT_RECHNEN` steht auf `server` (der Server berechnet die Bots, ihre Karten bleiben geheim). Mit `geraet` berechnet stattdessen der Browser eines Mitspielers die Züge; der Server prüft sie und springt nach 3 Sekunden ohne Antwort selbst ein. Das spart Rechenzeit bei Cloudflare, aber dieser Mitspieler könnte die Karten der Bots auslesen.
- Lokal ausprobieren: `npm run cf:dev` (startet die Cloudflare-Laufzeit auf dem eigenen Rechner, Adresse http://localhost:8787).

Grenzen:

- Bei jeder Veröffentlichung und bei Wartungen von Cloudflare startet das Durable Object neu. Laufende Tische gehen dabei verloren, die Namen bleiben.
- Im kostenlosen Tarif gelten Tagesgrenzen (unter anderem 100.000 Anfragen). Bei Überschreitung liefert Cloudflare Fehler, es entstehen keine Kosten.
- Ob die Rechenzeit des kostenlosen Tarifs für die Bots auf dem Server reicht, ist bei Cloudflare selbst noch nicht geprüft (in der lokalen Laufzeit gilt die Grenze nicht; gemessen sind im Mittel 0,16 Millisekunden je Bot-Zug). Zeigen sich dort Abbrüche, `BOT_RECHNEN` auf `geraet` stellen und neu veröffentlichen.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm test` | Alle Tests |
| `npm run typecheck` | Typprüfung |
| `npm run build` | Fertige Seite nach `dist/` |
| `npm run server` | Seite bauen und Poker-Server starten (Port 8080) |

## Stand

- [x] M0 Projektgerüst
- [x] M1 Engine (`src/engine`): Karten, Zufall mit Seed, Handbewertung, Setzlogik, Side Pots, Ablauf einer Hand, Spielersicht
- [x] M2 Spielbarer Tisch: Startseite, Tisch, Aktionsleiste, Hand-Verlauf
- [x] M3 KI-Gegner (`src/ai`): Starthand-Tabelle, Monte-Carlo-Gewinnchance, fünf Spielstile, drei Stufen, Statistik über Gegner, Web Worker
- [x] M4 Oberfläche: Animationen, Ton (im Browser erzeugt), Einstellungen, Regelseite, gestaffeltes Aufdecken
- [x] M5 Daten: Speicherstand zwischen den Händen, Bankroll, Hand-Verlauf (letzte 200 Hände, nachspielbar über Seed und Aktionen), Export, Import, Zurücksetzen
- [x] M7 Version 1.1: Sit & Go-Turnier (6 oder 9 Spieler, steigende Blinds, Preise in Spielchips), Statistikseite, Hand-Replayer, Trainingsmodus, Übertragungscode für den Online-Namen
- [x] Version 1.2: Dead-Button-Regel im Turnier, Tilt der Bots, Avatare und Sprüche der Bots, sichtbare Chip-Bewegungen, Vorab-Aktionen ("Check/Fold", "Call", "Call any"), einzelne Spieler stummschalten, englische Sprachversion, deutlicherer Trainingsmodus mit hervorgehobenem empfohlenem Zug
- [x] Version 1.3: installierbare Offline-App (Manifest und Service Worker in `public/`), Erfolge und tägliche Herausforderung (`src/state/achievements.ts`, Anzeige auf der Statistikseite), Varianten Short Deck (6+) und Pot-Limit Omaha im Solo-Cash-Game (`src/engine/variants.ts`)
- [x] Version 1.4: Pokerschule (`src/school/`, `src/ui/SchoolScreen.tsx`): 6 Kapitel, 18 Lektionen, 72 feste Szenarien mit Tipp und Urteil nach jedem Zug, Abfrage des Vorwissens, Rückschritt-Vorschlag bei zu vielen Fehlern
- [x] Version 1.5: Betrieb bei Cloudflare (`worker/index.ts`, `wrangler.jsonc`, `cloudflare-veroeffentlichen.bat`), Bot-Berechnung wahlweise im Browser eines Mitspielers, Lebenszeichen der Verbindung, Namensverzeichnis mit austauschbarem Speicher
- [x] O1 Umbau: Die Tischansicht arbeitet nur noch mit der Spielersicht (`PlayerView`); Solo und Online nutzen dieselbe Komponente `Table`
- [x] O2 Node.js-Server (`server/`): Seite und WebSocket über einen Port, Namensverzeichnis mit Zähler #000–#999 und geheimem Schlüssel
- [x] O3 Tisch auf dem Server: Engine, Bots, 60 s Bedenkzeit plus 30 s Reserve, Neueinkauf
- [x] O4 Online-Oberfläche: Namensdialog, Lobby, Warteraum, Einladung per Name, Link und Code, Kurzreaktionen
- [x] O5 Sonderfälle: Verbindungsabbruch, Bot-Übernahme, später dazukommen, Gastgeberwechsel, Tischende
- [x] O6 Selbst-Hosting: Impressum aus `impressum.txt`, Duck-DNS-Aktualisierung im Server, HTTPS über Caddy (`internet-starten.bat`), Verbindungsgrenzen. Offen sind nur die Schritte, die der Betreiber selbst erledigt (siehe unten).

## Bekannte Vereinfachungen der Engine

- Im Cash Game gilt die einfache Regel "Moving Button" (der Button rückt immer zum nächsten Spieler mit Chips).
- Mehrere unvollständige All-ins werden nicht zu einer vollen Erhöhung addiert.
- Im Sit & Go gilt die Turnierregel "Dead Button" (niemand zahlt den Big Blind doppelt oder gar nicht); wer ausscheidet, während der Mensch noch spielt, wird nicht nachbesetzt. Scheidet der Mensch aus, endet das Turnier für ihn mit der aktuellen Platzierung.

## Pokerschule

Eigener Bereich auf der Startseite. Jede Lektion setzt den Spieler in vier feste Situationen; nach jeder Antwort gibt es das Urteil "Richtig", "Geht auch" oder "Falsch" mit kurzer Begründung. Bestanden ist eine Lektion mit höchstens einem Fehler, beim ersten Bestehen gibt es 200 Spielchips. Die Inhalte stehen als Daten in `src/school/chapter1.ts` bis `chapter6.ts` (ein Szenario = Tisch in Kurzform, Frage, Tipp, Antworten); `tests/state/school.test.ts` prüft jedes Szenario. Der Fortschritt liegt im Browser unter `poker.school`.

## Varianten

Im Solo-Cash-Game wählbar; Turnier und Online-Tische spielen Texas Hold'em.

- Short Deck (6+): 36 Karten, Flush schlägt Full House, A-6-7-8-9 ist die niedrigste Straße, No-Limit.
- Omaha: vier eigene Karten, genau zwei davon plus genau drei Tischkarten, Pot-Limit.

## Offline-App

Über HTTPS (oder `localhost`) bietet der Browser "Installieren" bzw. "Zum Startbildschirm" an. Das Solo-Spiel läuft danach auch ohne Netz; Online-Tische brauchen weiterhin den Server. Eine neue Version kommt beim nächsten Öffnen mit Verbindung an.

## Tastatur

F = Fold, C = Check/Call, R = Bet/Raise mit eingestelltem Betrag, Leertaste = nächste Hand.

## Sprache

Deutsch und Englisch, umschaltbar auf der Startseite und in den Einstellungen (Voreinstellung nach Browser-Sprache). Die Texte stehen als Paar `t('Deutsch', 'English')` direkt im Code (`src/i18n.ts`). Der Server schreibt deutsch; seine Meldungen übersetzt der Browser. Impressum und Datenschutz bleiben deutsch.
