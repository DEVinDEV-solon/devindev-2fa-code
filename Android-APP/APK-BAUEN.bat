@echo off
rem DEVinDEV Authenticator Android: APK bauen und mit dem eigenen Release-Schluessel signieren.
rem Das Kennwort kommt aus zsec (Dienst devindev-android). Weitere Parameter gehen an bauen.ps1, z. B. -VersionCode 6 -VersionName 1.2.3
setlocal
call "D:\zarbot\tenants\admin\scripts\security\zsec\zsec.bat" run devindev-android -- powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bauen.ps1" %*
if errorlevel 1 (echo FEHLER - siehe oben.) else (echo FERTIG.)
endlocal
