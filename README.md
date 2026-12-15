# integrale

Kleine Browser-Spielereien mit Spielgeld: Slots, später Blackjack und Roulette.
Kein Echtgeld. Alle Zufallszahlen (`crypto.getRandomValues`) und Berechnungen laufen im Browser,
das gemeinsame Guthaben liegt im `localStorage`.

Reines HTML, CSS und JavaScript ohne Build-Schritt, direkt auf GitHub Pages lauffähig.

## Lokal starten

```sh
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

## Tests

```sh
node tools/slots-test.mjs   # Linienbewertung
node tools/slots-sim.mjs    # Auszahlungsquote per Simulation (aktuell ca. 96 %)
```
