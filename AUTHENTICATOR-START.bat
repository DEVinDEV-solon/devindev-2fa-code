@echo off
chcp 65001 >nul
title DEVinDEV Authenticator
echo DEVinDEV Authenticator - Chrome-Erweiterung laden
echo.
echo 1. In Chrome oeffnet sich gleich chrome://extensions
echo 2. Oben rechts den Entwicklermodus einschalten
echo 3. "Entpackte Erweiterung laden" und diesen Ordner waehlen:
echo    %~dp0
echo 4. Nach Aenderungen an den Dateien dort auf "Neu laden" klicken
echo.
start "" chrome "chrome://extensions"
start "" explorer "%~dp0"
pause
