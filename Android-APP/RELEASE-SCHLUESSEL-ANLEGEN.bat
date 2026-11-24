@echo off
rem DEVinDEV Authenticator Android: eigenen Release-Signierschluessel EINMALIG anlegen.
rem Kennwort erzeugt zsec selbst (Dienst devindev-android, Key AUTH_KS_PASS); es wird nie angezeigt.
setlocal
set "ZSEC=D:\zarbot\tenants\admin\scripts\security\zsec\zsec.bat"
set "KS=D:\zsec\android\devindev-authenticator-release.p12"
if exist "%KS%" (
  echo Schluessel existiert schon: %KS%
  echo Nicht neu anlegen, sonst lassen sich installierte Apps nicht mehr aktualisieren.
  goto ende
)
call "%ZSEC%" set devindev-android AUTH_KS_PASS --gen 40
if errorlevel 1 goto fehler
call "%ZSEC%" run devindev-android -- powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0release-schluessel-anlegen.ps1"
if errorlevel 1 goto fehler
echo.
echo FERTIG. Bitte sichern: %KS% und den zsec-Store (D:\zsec mit age.key).
goto ende
:fehler
echo FEHLER - siehe oben.
:ende
endlocal
