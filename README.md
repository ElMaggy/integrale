# integrale

Kleine Browser-Spielereien mit Spielgeld: Slots, Roulette und (bald) Blackjack.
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
