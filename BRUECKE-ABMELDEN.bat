@echo off
chcp 65001 >nul
title DEVinDEV Bruecke - Abmelden
python "%~dp0bruecke\devindev_bruecke.py" abmelden %*
pause
