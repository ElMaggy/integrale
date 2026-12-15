@echo off
rem Startet den Poker-Server: baut die Seite und liefert sie samt Online-Tischen auf Port 8080 aus.
cd /d "%~dp0"
echo Pruefe Abhaengigkeiten ...
call npm install --no-fund --no-audit
if errorlevel 1 goto fehler
call npm run server
:fehler
echo.
echo Der Server wurde beendet.
pause
