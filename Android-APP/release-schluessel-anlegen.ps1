# DEVinDEV Authenticator Android - eigenen Release-Signierschluessel einmalig anlegen.
# Start nur ueber RELEASE-SCHLUESSEL-ANLEGEN.bat: Das Kennwort erzeugt zsec (Dienst devindev-android, Key AUTH_KS_PASS)
# und gibt es hier nur als Umgebungsvariable weiter. Es erscheint nirgends auf dem Bildschirm, in Dateien oder Befehlszeilen.
# WICHTIG: Schluesseldatei + zsec-Store sichern. Ohne beide kann keine Update-APK mehr gebaut werden.
param(
  [string]$Werkzeuge = 'D:\zarbot\werkzeuge\android-build',
  [string]$Schluesseldatei = 'D:\zsec\android\devindev-authenticator-release.p12'
)
$ErrorActionPreference = 'Stop'
$keytool = "$Werkzeuge\jdk\bin\keytool.exe"
if (-not (Test-Path $keytool)) { throw "Fehlt: $keytool - zuerst werkzeuge-einrichten.ps1" }
if (Test-Path $Schluesseldatei) { throw "Schluessel existiert schon: $Schluesseldatei (nicht ueberschreiben, sonst sind keine Updates mehr moeglich)" }
if (-not [Environment]::GetEnvironmentVariable('AUTH_KS_PASS')) { throw 'Kennwort fehlt: ueber RELEASE-SCHLUESSEL-ANLEGEN.bat starten' }
New-Item -ItemType Directory -Force (Split-Path $Schluesseldatei) | Out-Null
$ErrorActionPreference = 'Continue'   # keytool meldet Fortschritt auf stderr; Erfolg zaehlt nur ueber den Rueckgabewert

& $keytool -genkeypair -storetype PKCS12 -keystore $Schluesseldatei -alias devindev-auth -keyalg RSA -keysize 4096 -validity 10000 `
  -dname 'CN=DEVinDEV Authenticator, O=DEVinDEV, C=DE' -storepass:env AUTH_KS_PASS -keypass:env AUTH_KS_PASS 2>&1 | ForEach-Object { "  $_" }
if ($LASTEXITCODE -ne 0) { throw "keytool fehlgeschlagen (Code $LASTEXITCODE)" }

# Fingerabdruck ist oeffentlich (zum Abgleich in INSTALLATION.md), das Kennwort nicht
& $keytool -list -v -storetype PKCS12 -keystore $Schluesseldatei -storepass:env AUTH_KS_PASS 2>$null | Where-Object { $_ -match 'SHA256:|Gueltig|Valid' } | ForEach-Object { Write-Host "  $($_.Trim())" }
Write-Host "Release-Schluessel angelegt: $Schluesseldatei"
