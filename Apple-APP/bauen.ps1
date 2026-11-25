# DEVinDEV Authenticator Web-App (PWA, fuer iPhone/iPad und jeden modernen Browser) bauen.
# Nimmt die Oberflaeche aus dem Erweiterungsordner (eine Ebene hoeher) und legt die fertige Web-App nach Apple-APP\web-app\.
# Mit -Verlegerei (seit 24.11.2026 eigene Subdomain https://auth.verlegerei.de/, Plesk-Ordner /auth.verlegerei.de):
#  - fertige Web-App nach Verlegerei\auth-web\ (Hochladen: werkzeuge\auth_deploy.py),
#  - am alten Ort Verlegerei\web\assets\app\authenticator\ nur noch eine .htaccess mit Weiterleitung (seit 24.11.2026 ~11:15;
#    bereits installierte alte Exemplare laufen aus ihrem Offline-Speicher weiter und zeigen den Umzugshinweis),
#  - Android-APK nach Verlegerei\web\assets\app\devindev-authenticator.apk. Hochladen per AUTHENTICATOR-APPS-HOCHLADEN.bat.
param([switch]$Verlegerei)
$ErrorActionPreference = 'Stop'
$hier = $PSScriptRoot
$web = Split-Path $hier -Parent
$ziel = "$hier\web-app"
if (Test-Path $ziel) { Remove-Item $ziel -Recurse -Force }
# Ordner heisst "symbole", nicht "icons": Apache leitet /icons/ an der Wurzel einer Domain auf seine eigenen Bilder um (auth.verlegerei.de).
New-Item -ItemType Directory -Force "$ziel\lib", "$ziel\pwa", "$ziel\symbole" | Out-Null

# 1. Oberflaeche
foreach ($d in 'style.css', 'ui.js', 'background.js', 'logo64.jpg', 'favicon.ico') { Copy-Item "$web\$d" "$ziel\$d" }
Copy-Item "$web\lib\*.js" "$ziel\lib\"
Copy-Item "$hier\projekt\bruecke.js", "$hier\projekt\pwa.css" "$ziel\pwa\"
Copy-Item "$hier\projekt\manifest.webmanifest" "$ziel\manifest.webmanifest"
Copy-Item "$hier\projekt\htaccess.txt" "$ziel\.htaccess"

# 2. Symbole aus icons\icon128.png (fuer Home-Bildschirm und Manifest)
Add-Type -AssemblyName System.Drawing
$quelle = [System.Drawing.Image]::FromFile("$web\icons\icon128.png")
function Symbol([int]$groesse, [string]$datei, [double]$anteil) {
  $bmp = New-Object System.Drawing.Bitmap $groesse, $groesse
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(255, 16, 16, 18))
  $innen = [int]($groesse * $anteil); $rand = [int](($groesse - $innen) / 2)
  $g.DrawImage($quelle, $rand, $rand, $innen, $innen)
  $g.Dispose(); $bmp.Save($datei, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
Symbol 180 "$ziel\symbole\apple-touch-icon.png" 0.86
Symbol 192 "$ziel\symbole\icon-192.png" 0.86
Symbol 512 "$ziel\symbole\icon-512.png" 0.86
Symbol 512 "$ziel\symbole\maskable-512.png" 0.62
$quelle.Dispose()

# 3. index.html aus app.html
$html = [IO.File]::ReadAllText("$web\app.html", [Text.Encoding]::UTF8)
$skript = '<script type="module" src="ui.js"></script>'
if (-not $html.Contains($skript)) { throw 'app.html: Skript-Zeile nicht gefunden' }
$kopf = @'
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="#101012">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="DEVinDEV Auth">
<meta name="referrer" content="no-referrer">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="symbole/apple-touch-icon.png">
<link rel="stylesheet" href="pwa/pwa.css">
'@
$hinweis = '<p class="installhinweis" role="note"><b>iPhone/iPad:</b> In Safari auf <b>Teilen</b> &#8679; tippen, dann <b>&#8222;Zum Home-Bildschirm&#8220;</b>. Danach die App vom Home-Bildschirm &ouml;ffnen und dort das Passwort festlegen &ndash; Daten im Safari-Tab und in der App sind getrennt.</p>'
$html = $html.Replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">' + "`n" + $kopf.Trim())
$html = $html.Replace('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"')
$html = $html.Replace('</header>', "</header>`n$hinweis")
$html = $html.Replace($skript, '<script type="module" src="pwa/bruecke.js"></script>')
[IO.File]::WriteAllText("$ziel\index.html", $html, (New-Object Text.UTF8Encoding $false))

# 4. Service Worker mit Dateiliste und Stand (Pruefsumme ueber alle Dateien)
$basis = (Resolve-Path $ziel).Path
$dateien = Get-ChildItem $ziel -Recurse -File | Where-Object { $_.Name -ne '.htaccess' } | ForEach-Object { $_.FullName.Substring($basis.Length + 1).Replace('\', '/') } | Sort-Object
$sha = [Security.Cryptography.SHA256]::Create()
$alle = New-Object IO.MemoryStream
foreach ($d in $dateien) { $b = [IO.File]::ReadAllBytes("$ziel\$d"); $alle.Write($b, 0, $b.Length) }
$stand = -join ($sha.ComputeHash($alle.ToArray())[0..5] | ForEach-Object { $_.ToString('x2') })
# Je Datei die SHA-256-Pruefsumme: sw.js liefert nur Dateien aus, die dazu passen (Schutz gegen ausgetauschten Cache)
$liste = "{`n" + (($dateien | ForEach-Object {
  $h = -join ($sha.ComputeHash([IO.File]::ReadAllBytes("$ziel\$_")) | ForEach-Object { $_.ToString('x2') })
  "  './$_': '$h'"
}) -join ",`n") + "`n}"
$sw = [IO.File]::ReadAllText("$hier\projekt\sw.js", [Text.Encoding]::UTF8).Replace('__STAND__', $stand).Replace('__DATEIEN__', $liste)
[IO.File]::WriteAllText("$ziel\sw.js", $sw, (New-Object Text.UTF8Encoding $false))
Write-Host "Web-App gebaut: $ziel (Stand $stand, $($dateien.Count + 1) Dateien)"

# 5. Optional in die Verlegerei uebernehmen
if ($Verlegerei) {
  $vlBasis = 'D:\zarbot\tenants\admin\scripts\Verlegerei'
  $vl = "$vlBasis\web\assets\app"
  if (-not (Test-Path $vl)) { throw "Verlegerei-Ordner fehlt: $vl" }
  # a) Subdomain auth.verlegerei.de (eigener Ursprung)
  $sub = "$vlBasis\auth-web"
  if (Test-Path $sub) { Remove-Item $sub -Recurse -Force }
  Copy-Item $ziel $sub -Recurse
  # b) Alter Ort: nur noch Weiterleitung auf die Subdomain (alles, auch sw.js; ein Update des alten Service Workers
  #    scheitert damit, und alte installierte Exemplare laufen aus ihrem Offline-Speicher weiter, um eine Sicherung zu ziehen)
  $alt = "$vl\authenticator"
  if (Test-Path $alt) { Remove-Item $alt -Recurse -Force }
  New-Item -ItemType Directory -Force $alt | Out-Null
  $umleitung = @'
# Alter Ort des DEVinDEV Authenticators. Seit 24.11.2026 liegt die Web-App auf der eigenen Subdomain (eigener Ursprung).
# Erzeugt von Authenticator Chrome Plugin\Apple-APP\bauen.ps1 -Verlegerei.
Options -Indexes
RewriteEngine On
RewriteRule ^ https://auth.verlegerei.de/ [R=301,L]
'@
  [IO.File]::WriteAllText("$alt\.htaccess", $umleitung.Replace("`r`n", "`n"), (New-Object Text.UTF8Encoding $false))
  # c) Android-APK (nie eine Probe-APK mit Debug-Schluessel)
  $apk = Get-ChildItem "$web\Android-APP\DEVinDEV-Authenticator-*.apk" | Where-Object { $_.Name -notlike '*-PROBE.apk' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $apk) { throw 'Android-APK fehlt: zuerst Android-APP\APK-BAUEN.bat' }
  Copy-Item $apk.FullName "$vl\devindev-authenticator.apk" -Force
  Write-Host "In die Verlegerei kopiert: auth-web\ (Subdomain), assets\app\authenticator\.htaccess (Weiterleitung), assets\app\devindev-authenticator.apk ($($apk.Name))"
  # d) Download-Seite auth.verlegerei.de/share/ (auth-web\ wurde oben geleert, deshalb hier neu hineinbauen)
  & "$web\Share-Webseite\bauen.ps1" -Verlegerei
}
