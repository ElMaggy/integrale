# integrale

Browser-Spiele mit Spielgeld: Slots, Blackjack, Roulette, Baccara und Poker.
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
