# DEVinDEV Authenticator - Share-Seite bauen (https://auth.verlegerei.de/share/, seit 25.11.2026)
# Baut aus den Quellen dieses Ordners:
#  - Chrome-Zip reproduzierbar (feste Zeitstempel, gleiche Quellen = gleiche Pruefsumme) mit ANLEITUNG.md
#  - Android-APK: neueste APK aus Android-APP\ (nie eine -PROBE.apk mit Debug-Schluessel)
#  - ..\share\  : Zip, APK, Anleitungen und LIESMICH mit Pruefsummen, zum einzelnen Verschicken
#  - fertig\    : die Webseite samt download\ (lokale Vorschau)
#  - mit -Verlegerei zusaetzlich nach Verlegerei\auth-web\share\ (Hochladen: Verlegerei\AUTHENTICATOR-APPS-HOCHLADEN.bat)
# Apple-APP\bauen.ps1 -Verlegerei ruft dieses Skript am Ende selbst auf (es leert auth-web\ vorher).
# Screenshots neu (nur wenn sich die Oberflaeche aendert): node werkzeuge\screenshots.mjs
param([switch]$Verlegerei)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$hier = $PSScriptRoot
$plugin = Split-Path $hier -Parent
$share = "$plugin\share"
$utf8 = New-Object Text.UTF8Encoding $false
$version = ([IO.File]::ReadAllText("$plugin\manifest.json", [Text.Encoding]::UTF8) | ConvertFrom-Json).version
$stand = Get-Date -Format 'dd.MM.yyyy'
New-Item -ItemType Directory -Force $share | Out-Null

# 1. Chrome-Zip
$name = "DEVinDEV-Authenticator-Chrome-$version"
$zip = "$share\$name.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
$teile = @('manifest.json', 'app.html', 'popup.html', 'background.js', 'ui.js', 'style.css', 'favicon.ico', 'logo64.jpg' | ForEach-Object { Get-Item "$plugin\$_" })
$teile += @(Get-ChildItem "$plugin\icons\*.png" | Sort-Object Name)
$teile += @(Get-ChildItem "$plugin\lib\*.js" | Sort-Object Name)
$fest = New-Object DateTimeOffset 2026, 1, 1, 0, 0, 0, ([TimeSpan]::Zero)
$fs = [IO.File]::Open($zip, [IO.FileMode]::CreateNew)
$za = New-Object IO.Compression.ZipArchive($fs, [IO.Compression.ZipArchiveMode]::Create)
function Eintrag([string]$quelle, [string]$pfad) {
  $e = $za.CreateEntry($pfad, [IO.Compression.CompressionLevel]::Optimal)
  $e.LastWriteTime = $fest
  $s = $e.Open(); $b = [IO.File]::ReadAllBytes($quelle); $s.Write($b, 0, $b.Length); $s.Dispose()
}
foreach ($d in $teile) { Eintrag $d.FullName ("$name/" + $d.FullName.Substring($plugin.Length + 1).Replace('\', '/')) }
Eintrag "$hier\anleitungen\DEVinDEV-Authenticator-Chrome-ANLEITUNG.md" "$name/ANLEITUNG.md"
$za.Dispose(); $fs.Dispose()

# 2. Android-APK
$apk = Get-ChildItem "$plugin\Android-APP\DEVinDEV-Authenticator-*.apk" | Where-Object { $_.Name -notlike '*-PROBE.apk' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $apk) { throw 'Android-APK fehlt: zuerst Android-APP\APK-BAUEN.bat' }
if ($apk.Name -notmatch '-(\d+\.\d+\.\d+)\.apk$') { throw "APK-Name ohne Version: $($apk.Name)" }
$apkVersion = $Matches[1]
$apkZiel = "$share\DEVinDEV-Authenticator-Android-$apkVersion.apk"
Copy-Item $apk.FullName $apkZiel -Force

# 3. Weitergabe-Ordner ..\share\
$sha = @{ zip = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower(); apk = (Get-FileHash $apkZiel -Algorithm SHA256).Hash.ToLower() }
$kb = @{ zip = '{0} KB' -f [math]::Round((Get-Item $zip).Length / 1KB); apk = '{0} KB' -f [math]::Round((Get-Item $apkZiel).Length / 1KB) }
Get-ChildItem "$share\*" -Include '*.zip', '*.apk' | Where-Object { $_.FullName -ne $zip -and $_.FullName -ne $apkZiel } | Remove-Item -Force
foreach ($md in Get-ChildItem "$hier\anleitungen\*.md") {
  $t = [IO.File]::ReadAllText($md.FullName, [Text.Encoding]::UTF8).Replace('__ZIP_SHA__', $sha.zip).Replace('__APK_SHA__', $sha.apk).Replace('__STAND__', $stand)
  [IO.File]::WriteAllText("$share\$($md.Name)", $t, $utf8)
}

# 4. Webseite fertig\
$fertig = "$hier\fertig"
if (Test-Path $fertig) { Remove-Item $fertig -Recurse -Force }
New-Item -ItemType Directory -Force "$fertig\bilder", "$fertig\download" | Out-Null
Copy-Item "$hier\share.css", "$hier\share.js", "$plugin\logo64.jpg", "$plugin\favicon.ico" $fertig
Copy-Item "$hier\bilder\*.webp" "$fertig\bilder\"
Copy-Item "$hier\htaccess.txt" "$fertig\.htaccess"
Copy-Item $zip, $apkZiel "$fertig\download\"
$html = [IO.File]::ReadAllText("$hier\index.html", [Text.Encoding]::UTF8)
if ($html -notmatch [regex]::Escape("Chrome-$version.zip") -or $html -notmatch [regex]::Escape("Android-$apkVersion.apk")) {
  throw "index.html nennt nicht Version $version (Chrome) bzw. $apkVersion (Android): Versionsnummern in index.html, share.js und anleitungen\ anpassen"
}
$html = $html.Replace('__ZIP_SHA__', $sha.zip).Replace('__APK_SHA__', $sha.apk).Replace('__ZIP_GROESSE__', $kb.zip).Replace('__APK_GROESSE__', $kb.apk).Replace('__STAND__', $stand)
$html = $html.Replace('__VERSION_CHROME__', $version).Replace('__VERSION_ANDROID__', $apkVersion)
if ($html -match '__[A-Z_]+__') { throw "Platzhalter nicht ersetzt: $($Matches[0])" }
[IO.File]::WriteAllText("$fertig\index.html", $html, $utf8)
foreach ($m in [regex]::Matches($html, '(?:src|srcset|href)="((?:bilder|download)/[^"]+)"')) {
  if (-not (Test-Path "$fertig\$($m.Groups[1].Value)")) { throw "Fehlt in fertig\: $($m.Groups[1].Value)" }
}
Write-Host "Share-Seite gebaut: $fertig"
Write-Host "  Zip $($kb.zip)  SHA-256 $($sha.zip)"
Write-Host "  APK $($kb.apk)  SHA-256 $($sha.apk)"

# 5. Optional in die Verlegerei (Subdomain auth.verlegerei.de)
if ($Verlegerei) {
  $sub = 'D:\zarbot\tenants\admin\scripts\Verlegerei\auth-web'
  if (-not (Test-Path "$sub\index.html")) { throw "Web-App fehlt in $sub : zuerst Apple-APP\bauen.ps1 -Verlegerei" }
  if (Test-Path "$sub\share") { Remove-Item "$sub\share" -Recurse -Force }
  Copy-Item $fertig "$sub\share" -Recurse
  # Versionsnummern fuer die Update-Pruefung der Chrome-Erweiterung (einmal am Tag, ohne Cookies).
  # Liegt auf verlegerei.de, weil die Erweiterung nur dort Zugriff hat. Hochladen: AUTHENTICATOR-APPS-HOCHLADEN.bat
  $vj = '{' + ('"chrome":"{0}","android":"{1}","stand":"{2}"' -f $version, $apkVersion, $stand) + '}'
  [IO.File]::WriteAllText((Join-Path (Split-Path $sub -Parent) 'web\assets\app\authenticator-version.json'), $vj + "`n", $utf8)
  Write-Host "In die Verlegerei kopiert: auth-web\share\"
}
