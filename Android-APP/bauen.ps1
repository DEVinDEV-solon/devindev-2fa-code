# DEVinDEV Authenticator Android - APK bauen (ohne Gradle)
# Voraussetzung: werkzeuge-einrichten.ps1 einmal ausgefuehrt.
# Nimmt die Weboberflaeche aus dem Erweiterungsordner (eine Ebene hoeher), damit App und Erweiterung gleich bleiben.
# Signiert ab 1.1.1 mit dem eigenen Release-Schluessel (D:\zsec\android\, Kennwort nur in zsec, Dienst devindev-android).
# Start deshalb ueber APK-BAUEN.bat (= zsec run devindev-android -- bauen.ps1). Nur zum Ausprobieren: -DebugSchluessel.
param(
  [string]$Werkzeuge = 'D:\zarbot\werkzeuge\android-build',
  [int]$VersionCode = 3,
  [string]$VersionName = '1.2.0',
  [string]$Schluesseldatei = 'D:\zsec\android\devindev-authenticator-release.p12',
  [switch]$DebugSchluessel
)
$ErrorActionPreference = 'Stop'
$hier = $PSScriptRoot
$web = Split-Path $hier -Parent
$sdk = "$Werkzeuge\sdk"
$bt = "$sdk\build-tools\35.0.0"
$jar = "$sdk\platforms\android-35\android.jar"
$env:JAVA_HOME = "$Werkzeuge\jdk"
$env:Path = "$Werkzeuge\jdk\bin;$bt;$env:Path"
foreach ($p in "$bt\aapt2.exe", "$bt\d8.bat", "$bt\zipalign.exe", "$bt\apksigner.bat", $jar, "$Werkzeuge\jdk\bin\javac.exe") {
  if (-not (Test-Path $p)) { throw "Fehlt: $p - zuerst werkzeuge-einrichten.ps1 ausfuehren" }
}
function Lauf([string]$was, [scriptblock]$befehl) {
  $alt = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $aus = & $befehl 2>&1 | ForEach-Object { "$_" }
  $code = $LASTEXITCODE; $ErrorActionPreference = $alt
  if ($code -ne 0) { $aus | Select-Object -Last 30 | ForEach-Object { Write-Host "  $_" }; throw "$was fehlgeschlagen (Code $code)" }
  $aus | Where-Object { $_ -match 'warning|Warnung' -and $_ -notmatch 'bootstrap|source value|target value|obsolete|-Xlint' } | Select-Object -First 10 | ForEach-Object { Write-Host "  $_" }
}

$b = "$hier\build"
if (Test-Path $b) { Remove-Item $b -Recurse -Force }
New-Item -ItemType Directory -Force "$b\assets\www\lib", "$b\assets\www\android", "$b\res", "$b\gen", "$b\klassen", "$b\dex" | Out-Null

# 1. Weboberflaeche nach assets/www
Write-Host '1/7 Weboberflaeche kopieren'
foreach ($d in 'style.css', 'ui.js', 'background.js', 'logo64.jpg', 'favicon.ico') { Copy-Item "$web\$d" "$b\assets\www\$d" }
Copy-Item "$web\lib\*.js" "$b\assets\www\lib\"
Copy-Item "$hier\projekt\web\*" "$b\assets\www\android\"
$html = [IO.File]::ReadAllText("$web\app.html", [Text.Encoding]::UTF8)
$alt = '<script type="module" src="ui.js"></script>'
if (-not $html.Contains($alt)) { throw 'app.html: Skript-Zeile nicht gefunden' }
$html = $html.Replace($alt, '<link rel="stylesheet" href="android/android.css">' + "`n" + '<script type="module" src="android/bruecke.js"></script>')
$html = $html.Replace('content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"')
[IO.File]::WriteAllText("$b\assets\www\index.html", $html, (New-Object Text.UTF8Encoding $false))

# 2. Ressourcen + Symbole
Write-Host '2/7 Ressourcen'
Copy-Item "$hier\projekt\res\*" "$b\res\" -Recurse
foreach ($s in @(@('mdpi', 'icon48.png'), @('xhdpi', 'icon128.png'), @('xxhdpi', 'icon128.png'), @('xxxhdpi', 'icon128.png'))) {
  New-Item -ItemType Directory -Force "$b\res\mipmap-$($s[0])" | Out-Null
  Copy-Item "$web\icons\$($s[1])" "$b\res\mipmap-$($s[0])\ic_launcher.png"
}
Lauf 'aapt2 compile' { & "$bt\aapt2.exe" compile --dir "$b\res" -o "$b\res.zip" }

# 3. Verlinken (Manifest + Ressourcen + Assets)
Write-Host '3/7 aapt2 link'
# Assets NICHT per -A: aapt2 unter Windows schreibt sonst Pfade mit Backslash (assets/www\lib\...), die Android nicht findet.
Lauf 'aapt2 link' { & "$bt\aapt2.exe" link -o "$b\basis.apk" -I $jar --manifest "$hier\projekt\AndroidManifest.xml" --java "$b\gen" --min-sdk-version 26 --target-sdk-version 35 --version-code $VersionCode --version-name $VersionName -R "$b\res.zip" --auto-add-overlay }

# 4. Java uebersetzen
Write-Host '4/7 javac'
$quellen = @(Get-ChildItem "$hier\projekt\java", "$b\gen" -Recurse -Filter *.java | ForEach-Object { $_.FullName })
Lauf 'javac' { & "$Werkzeuge\jdk\bin\javac.exe" --release 11 -encoding UTF-8 -nowarn -classpath $jar -d "$b\klassen" @quellen }

# 5. Dalvik-Bytecode
Write-Host '5/7 d8'
$klassen = @(Get-ChildItem "$b\klassen" -Recurse -Filter *.class | ForEach-Object { $_.FullName })
Lauf 'd8' { & "$bt\d8.bat" --release --min-api 26 --lib $jar --output "$b\dex" @klassen }

# 6. classes.dex hinzufuegen, ausrichten
Write-Host '6/7 Paket zusammensetzen'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open("$b\basis.apk", 'Update')
try {
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$b\dex\classes.dex", 'classes.dex', 'Optimal')
  $basisAssets = (Resolve-Path "$b\assets").Path
  foreach ($f in Get-ChildItem "$b\assets" -Recurse -File) {
    $name = 'assets/' + $f.FullName.Substring($basisAssets.Length + 1).Replace('\', '/')
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $name, 'Optimal')
  }
} finally { $zip.Dispose() }
Lauf 'zipalign' { & "$bt\zipalign.exe" -p -f 4 "$b\basis.apk" "$b\ausgerichtet.apk" }

# 7. Signieren
Write-Host '7/7 Signieren'
if ($DebugSchluessel) {
  # Nur fuer Probebauten: nicht verteilen (Kennwort "android" ist allgemein bekannt)
  $ks = "$env:USERPROFILE\.android\debug.keystore"
  if (-not (Test-Path $ks)) {
    New-Item -ItemType Directory -Force (Split-Path $ks) | Out-Null
    Lauf 'keytool' { & "$Werkzeuge\jdk\bin\keytool.exe" -genkeypair -keystore $ks -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=Android,C=US' }
  }
  $apk = "$hier\DEVinDEV-Authenticator-$VersionName-PROBE.apk"
  Lauf 'apksigner sign' { & "$bt\apksigner.bat" sign --ks $ks --ks-pass pass:android --ks-key-alias androiddebugkey --key-pass pass:android --out $apk "$b\ausgerichtet.apk" }
} else {
  if (-not (Test-Path $Schluesseldatei)) { throw "Release-Schluessel fehlt: $Schluesseldatei - einmalig RELEASE-SCHLUESSEL-ANLEGEN.bat ausfuehren" }
  if (-not [Environment]::GetEnvironmentVariable('AUTH_KS_PASS')) { throw 'Kennwort fehlt: ueber APK-BAUEN.bat starten (holt es aus zsec, Dienst devindev-android)' }
  $apk = "$hier\DEVinDEV-Authenticator-$VersionName.apk"
  # Kennwort nur ueber die Umgebung, nie auf der Befehlszeile
  Lauf 'apksigner sign' { & "$bt\apksigner.bat" sign --ks $Schluesseldatei --ks-type PKCS12 --ks-key-alias devindev-auth --ks-pass env:AUTH_KS_PASS --key-pass env:AUTH_KS_PASS --out $apk "$b\ausgerichtet.apk" }
}
Lauf 'apksigner verify' { & "$bt\apksigner.bat" verify $apk }
$zert = & "$bt\apksigner.bat" verify --print-certs $apk 2>$null | Where-Object { $_ -match 'certificate (DN|SHA-256 digest)' } | Select-Object -First 2
$zert | ForEach-Object { Write-Host "  $_" }
Remove-Item "$apk.idsig" -ErrorAction SilentlyContinue
$groesse = [math]::Round((Get-Item $apk).Length / 1KB)
Write-Host "FERTIG: $(Split-Path $apk -Leaf) ($groesse KB)"
