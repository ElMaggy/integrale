# integrale

Browser-Spiele mit Spielgeld: Slots, Blackjack, Roulette, Baccara, Poker, Billard, Plinko, Schiffe versenken, das Klickspiel Chipfabrik, das Block-Puzzle Tresor, Sudoku in zwölf Varianten, das Schwing-Spiel Schwung, der Lauf-Shooter Ansturm und das Kletterspiel Turmuhr.
Kein Echtgeld. Alle Zufallszahlen (`crypto.getRandomValues`) und Berechnungen laufen im Browser,
das gemeinsame Guthaben liegt im `localStorage`.

Reines HTML, CSS und JavaScript ohne Build-Schritt, direkt auf GitHub Pages lauffähig.

## Lokal starten

```sh
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

## Vor jedem Commit

```sh
node tools/version.mjs     # Versionsnummer an CSS/JS hängen, damit Browser keine alten Dateien nutzen
```

## Tests

```sh
node tools/slots-test.mjs   # Linienbewertung
node tools/slots-sim.mjs    # Auszahlungsquote per Simulation (aktuell ca. 96 %)
node tools/roulette-test.mjs # Roulette-Wetten und Auszahlungen
node tools/billard-test.mjs  # Billard: Physik, 8-Ball-Regeln, Bot-Partien
node tools/plinko-test.mjs   # Plinko: Auszahlungsquoten und Physik (Verteilung passt zur gemessenen Tabelle)
node tools/schiffe-test.mjs  # Schiffe versenken: Regeln, Flottenprüfung, Bot-Stärken
node tools/chipfabrik-test.mjs # Chipfabrik: Logik und Balancing-Simulation (ca. 1 Minute)
node tools/tresor-test.mjs   # Tresor: Ablegen, Linien, Punkte, Game Over, Simulation
node tools/sudoku-test.mjs   # Sudoku: alle Varianten und Stufen erzeugen, Eindeutigkeit und Lösbarkeit prüfen
node tools/schwung-test.mjs  # Schwung: Seilphysik, Polster, Stacheln; ein Such-Bot muss jedes Level lösen
node tools/wortschatz-test.mjs # Wortschatz: Wörterbuch, Zugprüfung, Wertung, Spielende, Computer-Gegner
node tools/ansturm-test.mjs  # Ansturm: Tore, Treffer, Kontakt; Bots spielen 40 Level durch (Schwierigkeit und Rundendauer)
node tools/turmuhr-test.mjs  # Turmuhr: Laufen, Springen, Leitern; Suche prüft jedes Level, ein Bot muss es mit 3 Leben schaffen (ca. 5 Minuten)
```

## Poker

Der Quellcode liegt in `poker-app/` (React + Vite + TypeScript, übernommen aus dem Projekt poker-website).
GitHub Pages liefert die gebaute Fassung aus `poker/` aus. Nach jeder Änderung an `poker-app/`:

```sh
./tools/build-poker.sh      # Typprüfung und Build nach poker/
cd poker-app && npm test    # Poker-Tests
```

Die Poker-Bankroll ist das gemeinsame integrale-Guthaben (`poker-app/src/state/wallet.ts`).
Online-Tische brauchen den Spielserver (`poker-app/server`, `poker-app/worker`) und sind auf GitHub Pages ausgeblendet.

## Billard

8-Ball-Pool in `billard.html`: Physik (`js/billard-physik.js`), Regeln (`js/billard-regeln.js`), Bot
(`js/billard-bot.js`) und Zeichnung (`js/billard-zeichnen.js`) laufen komplett im Browser.
Modi: gegen den Bot (mit optionalem Einsatz, Gewinn ×2), zu zweit an einem Gerät und online.

Online-Räume laufen über den Cloudflare-Worker (`poker-app/worker/billard.ts`, Durable Object `BillardRaum`,
eins je 4-stelligem Raumcode). Wer stößt, rechnet den Stoß und schickt Stoß und neuen Spielstand,
der Gegner spielt denselben Stoß ab. Auf GitHub Pages ist Online ausgeblendet (`/api/billard` fehlt dort).

## Schiffe versenken

`schiffe.html` mit Regeln (`js/schiffe-regeln.js`), Bot (`js/schiffe-bot.js`, drei Stärken) und Seite (`js/schiffe.js`).
Gegen den Bot und zu zweit läuft alles im Browser. Online-Räume laufen über den Cloudflare-Worker
(`poker-app/worker/schiffe.ts`, Durable Object `SchiffeRaum`). Anders als beim Billard rechnet hier der Server:
Er kennt beide Flotten, prüft jeden Schuss und schickt jedem Spieler nur seine eigene Sicht, damit niemand die
gegnerische Flotte auslesen kann. Die Regeldatei wird dafür vom Worker mit importiert.

## Cloudflare (mit Online-Poker, Online-Billard und Online-Schiffe-versenken)

Die ganze Seite läuft als ein Cloudflare Worker (`wrangler.jsonc`): Dateien aus `dist-site/` plus der
Poker-Online-Server (Durable Object `PokerHub`). GitHub Pages bleibt parallel bestehen, dort ohne Online-Tische.

Einstellungen in Cloudflare (Workers & Pages → Repository importieren):

- Build-Befehl: `node tools/build-site.mjs`
- Deploy-Befehl: `poker-app/node_modules/.bin/wrangler deploy`
- Projektname: `integrale` (muss zu `name` in `wrangler.jsonc` passen)

Lokal testen: `node tools/build-site.mjs && poker-app/node_modules/.bin/wrangler dev` (http://localhost:8787).

## Konten (Login mit gespeicherten Spielständen)

Nur auf Cloudflare: Knopf „Anmelden“ rechts in der Kopfzeile. Konto mit Nutzername und Passwort
(PBKDF2-SHA256, 100 000 Runden, eigenes Salz), Sitzung als HttpOnly-Cookie (180 Tage).
Gespeichert wird in der D1-Datenbank `integrale-konten` (Binding `DB`); `wrangler deploy` legt sie beim
ersten Mal selbst an, die Tabellen erstellt der Worker (`poker-app/worker/konto.ts`).

`js/konto.js` (von `header.js` geladen) lädt alle localStorage-Werte mit `integrale.` oder `poker.`
hoch, sobald sich einer ändert (Geräte-Kennungen und offene Räume ausgenommen). Beim Öffnen einer Seite
und beim Zurückwechseln in den Tab wird geprüft, ob ein anderes Gerät weitergespielt hat; dann wird
dessen Stand eingespielt und die Seite neu geladen. Haben beide Geräte gleichzeitig gespielt, fragt
die Seite, welcher Stand gilt. Beim Erstellen eines Kontos wird der Stand des Geräts übernommen.
Auf GitHub Pages gibt es kein Login, dort bleibt alles nur im Browser.

## Tresor

Block-Puzzle in `tresor.html`: 8×8-Wand, je drei Teile zum Ziehen (Finger oder Maus), volle Reihen und Spalten
werden geknackt, Serien erhöhen den Multiplikator. Logik in `js/tresor-logic.js`, Seite in `js/tresor.js`,
Aussehen in `css/tresor.css`. Rekord, Statistik und laufende Partie liegen unter `integrale.tresor` und werden
damit vom Konto-Abgleich automatisch mitgenommen. Kein Einsatz, das Guthaben bleibt unberührt.

## Sudoku

`sudoku.html` mit zwölf Varianten (Klassisch, Mini 4×4 und 6×6, Mega 16×16, Samurai, X, Chaos, Hyper, Killer,
Größer/Kleiner, Kropki, Gerade/Ungerade) in vier Stufen. `js/sudoku-logic.js` enthält ein gemeinsames Modell
(Einheiten, Käfige, Nachbar-Beziehungen, Paritäten), einen Löser mit Propagation und Suche sowie die Erzeugung:
aus einer zufälligen Lösung werden Vorgaben entfernt, solange das Rätsel genau eine Lösung hat
(Leicht und Mittel zusätzlich ohne Raten lösbar). Die Erzeugung läuft in `js/sudoku-worker.js`,
die Zeichnung als SVG in `js/sudoku-zeichnen.js`, die Anleitungen mit Beispielen in `js/sudoku-anleitung.js`.
Spielstand und Bestzeiten: `integrale.sudoku`.

Online zu zweit (nur auf Cloudflare): Raum mit 4-stelligem Code, Modus Wettrennen (gleiches Rätsel, jeder für sich)
oder Zusammen (gemeinsames Feld), mit Chat. Der Browser des Erstellers erzeugt das Rätsel, der Worker
(`poker-app/worker/sudoku.ts`, Durable Object `SudokuRaum`) prüft es mit `raetselPruefen`, behält die Lösung
und wertet Prüfen, Hinweise und das Ende aus.

## Wortschatz

Wortlegespiel in `wortschatz.html` auf einem eigenen 13 × 13-Brett mit Edelsteinfeldern (Silber/Gold: Buchstabe ×2/×3,
Rubin/Smaragd: Wort ×2/×3), 88 Steinen mit eigener Verteilung, 2 Jokern und Jackpot (+40) für alle 7 Steine.
Regeln und Wertung in `js/wortschatz-regeln.js`, Computer-Gegner (Anker-Suche über den Wortgraphen, drei Stärken)
in `js/wortschatz-bot.js`, Seite in `js/wortschatz.js`. Modi: gegen 1–3 Computer (optional mit Einsatz,
Gewinn × Spielerzahl), 2–4 Spieler an einem Gerät, online 2–4 Spieler mit Raumcode und Chat (nur auf Cloudflare,
`poker-app/worker/wortschatz.ts`, Durable Object `WortschatzRaum`: hält Beutel und Bänke geheim und prüft jeden Zug
mit demselben Regelwerk und Wörterbuch). Offenes Spiel und Statistik: `integrale.wortschatz`.

Wörterbuch: `daten/wortschatz.bin`, ein minimaler Wortgraph (DAWG, 375 KB) mit rund 256.000 Wortformen aus dem
deutschen Hunspell-Wörterbuch igerman98 (npm `dictionary-de`, Lizenz GPL-2.0 oder GPL-3.0). Neu bauen:
siehe Kopf von `tools/wortschatz-woerterbuch.mjs`. Zusammengesetzte Nomen (HAUS+TÜR, ARBEIT+S+ZEIT) erkennt
`js/wortschatz-woerter.js` aus den Nomenformen. Nach einem Neubau die Zahl in `WB_URL` (`js/wortschatz.js`) erhöhen.

## Schwung

Schwing-Spiel in `schwung.html` mit der Figur Flix: Halten (Finger, Maus oder Leertaste) greift den nächsten Haken
in Reichweite, Loslassen lässt Flix fliegen. Zwölf Levels mit Sprungpolstern, Mauern, Stacheln, Prallkugeln und
bewegten Haken. Physik mit festem Zeitschritt in `js/schwung-logic.js`, Levels in `js/schwung-levels.js`,
Darstellung und Steuerung in `js/schwung.js`, eigener heller Stil in `css/schwung.css`.
Freigeschaltete Levels, Bestzeiten und Medaillen liegen unter `integrale.schwung` und werden mit dem Konto abgeglichen.

Neue oder geänderte Levels mit `node tools/schwung-test.mjs` prüfen: Der Bot sucht per Strahlsuche eine
Halten/Loslassen-Folge bis ins Ziel und meldet seine Zeit. Die Gold-Zeit eines Levels muss für den Bot erreichbar sein.

## Turmuhr

Kletterspiel in `turmuhr.html`: Die Uhrmacherin Fina klettert über schräge Träger, Förderbänder, Aufzüge und Leitern
den Uhrturm hinauf, während der Uhrwerk-Rabe Krächz Zahnräder und Sprungfedern herunterschickt. Acht Stockwerke,
danach beginnt eine schnellere Runde. Logik mit festem Zeitschritt in `js/turmuhr-logic.js`, Stockwerke in
`js/turmuhr-levels.js`, Darstellung und Steuerung (Tasten, Steuerkreuz und Sprungknopf auf Touch-Geräten) in `js/turmuhr.js`.
Freigeschaltete Stockwerke und Bestenliste liegen unter `integrale.turmuhr` und werden mit dem Konto abgeglichen.

Nach Änderungen an Stockwerken oder Gegnern `node tools/turmuhr-test.mjs [nr]` ausführen: Eine Breitensuche ohne Gegner
muss jedes Stockwerk lösen, und ein Bot mit Vorausschau muss es mit drei Leben in mindestens 60 % der Läufe schaffen.
