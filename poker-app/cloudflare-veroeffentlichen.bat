@echo off
rem Veroeffentlicht die Seite und den Online-Server bei Cloudflare (kostenloser Tarif).
rem Beim ersten Mal oeffnet sich der Browser zur Anmeldung bei Cloudflare.
cd /d "%~dp0"
echo.
echo  Poker: Veroeffentlichen bei Cloudflare
echo  ------------------------------------
echo.
echo Pruefe Abhaengigkeiten ...
call npm install --no-fund --no-audit
if errorlevel 1 goto fehler

echo.
echo Baue die Seite und lade sie hoch ...
call npm run cf:deploy
if errorlevel 1 goto fehler

if not exist impressum.txt goto ohneimpressum
echo.
echo Hinterlege das Impressum aus impressum.txt als geheimen Wert ...
type impressum.txt | call npx wrangler secret put IMPRESSUM
if errorlevel 1 goto fehler
goto fertig

:ohneimpressum
echo.
echo Hinweis: impressum.txt fehlt in diesem Ordner. Die Seite zeigt dann ein unvollstaendiges Impressum.
echo Datei vom Server-Rechner hierher kopieren und dieses Skript noch einmal starten.

:fertig
echo.
echo Fertig. Die Adresse steht oben in der Ausgabe (https://potenzen.DEINKONTO.workers.dev).
echo Laufende Online-Tische wurden durch die Veroeffentlichung beendet.
pause
exit /b 0

:fehler
echo.
echo Das hat nicht geklappt. Die Meldung darueber nennt den Grund.
pause
exit /b 1
