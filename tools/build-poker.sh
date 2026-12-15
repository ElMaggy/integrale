#!/usr/bin/env sh
# Baut die Poker-App (poker-app/, React + Vite) nach poker/, damit GitHub Pages sie ohne
# eigenen Build-Schritt ausliefern kann. Nach jeder Änderung an poker-app/ ausführen und poker/ mitcommitten.
set -e
cd "$(dirname "$0")/../poker-app"
[ -d node_modules ] || npm ci
npx tsc --noEmit
VITE_INTEGRALE=1 VITE_BUILD_ID="$(date +%s)" npx vite build --outDir ../poker --emptyOutDir
# Service Worker und eigenes Manifest werden bei integrale nicht genutzt.
rm -f ../poker/sw.js ../poker/manifest.webmanifest ../poker/icon-192.png ../poker/icon-512.png ../poker/icon-maskable.png
echo "Poker gebaut nach poker/"
