@echo off
rem Startet den Poker-Server fuer den Zugriff aus dem Internet:
rem 1. Caddy (HTTPS auf Port 443, Weiterleitung von Port 80)
rem 2. den Poker-Server auf Port 8080 (meldet auch die Adresse an Duck DNS)
cd /d "%~dp0"

set CADDY=caddy
if exist "%~dp0caddy.exe" set CADDY="%~dp0caddy.exe"
%CADDY% version >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Caddy wurde nicht gefunden.
  echo  1. https://caddyserver.com/download oeffnen
  echo  2. Plattform "Windows amd64" waehlen und herunterladen
  echo  3. Die Datei in caddy.exe umbenennen und in diesen Ordner legen:
  echo     %~dp0
  echo  Danach diese Datei erneut starten.
  echo.
  pause
  exit /b 1
)

echo Starte Caddy (HTTPS) in einem eigenen Fenster ...
start "Caddy (HTTPS) - Fenster offen lassen" %CADDY% run --config "%~dp0Caddyfile"

call "%~dp0server-starten.bat"
