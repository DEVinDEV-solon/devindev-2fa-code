@echo off
chcp 65001 >nul
title DEVinDEV Bruecke - Anmeldung
echo DEVinDEV Bruecke: Anmeldung am Verlags-MCP der Verlegerei
echo Der Browser oeffnet die Freigabe. Dort anmelden, Verlag und Laufzeit waehlen, freigeben.
echo.
python "%~dp0bruecke\devindev_bruecke.py" anmelden %*
echo.
python "%~dp0bruecke\devindev_bruecke.py" status
echo.
pause
