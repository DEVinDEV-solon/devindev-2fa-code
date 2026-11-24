# DEVinDEV Authenticator Android - Bauwerkzeuge einrichten (einmalig, ohne Admin-Rechte)
# Laedt JDK 21 (Eclipse Temurin) und Android SDK (cmdline-tools, platform 35, build-tools 35.0.0)
# nach D:\zarbot\werkzeuge\android-build und prueft die Pruefsummen. Akzeptiert die Android-SDK-Lizenz.
param([string]$Ziel = 'D:\zarbot\werkzeuge\android-build')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
New-Item -ItemType Directory -Force $Ziel, "$Ziel\dl" | Out-Null

function Hash-Pruefen($datei, $soll, $algo) {
  $ist = (Get-FileHash $datei -Algorithm $algo).Hash.ToLower()
  if ($ist -ne $soll.ToLower()) { throw "Pruefsumme falsch fuer $datei" }
  Write-Host "  Pruefsumme ok ($algo)"
}

# 1. JDK 21
if (-not (Test-Path "$Ziel\jdk\bin\javac.exe")) {
  Write-Host 'JDK 21 (Temurin) ...'
  $info = Invoke-RestMethod 'https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse'
  $pkg = ($info | Where-Object { $_.binary.package.name -like '*.zip' } | Select-Object -First 1).binary.package
  $zip = "$Ziel\dl\$($pkg.name)"
  curl.exe -sSL --fail -o $zip $pkg.link
  if ($LASTEXITCODE -ne 0) { throw 'JDK-Download fehlgeschlagen' }
  Hash-Pruefen $zip $pkg.checksum 'SHA256'
  Expand-Archive $zip "$Ziel\jdk-tmp" -Force
  Move-Item (Get-ChildItem "$Ziel\jdk-tmp" -Directory | Select-Object -First 1).FullName "$Ziel\jdk"
  Remove-Item "$Ziel\jdk-tmp" -Recurse -Force
}

# 2. Android cmdline-tools
$sdk = "$Ziel\sdk"
if (-not (Test-Path "$sdk\cmdline-tools\latest\bin\sdkmanager.bat")) {
  Write-Host 'Android cmdline-tools ...'
  $xmlText = curl.exe -sSL --fail 'https://dl.google.com/android/repository/repository2-3.xml'
  $xml = [xml]($xmlText -join "`n")
  $paket = $xml.'sdk-repository'.remotePackage | Where-Object { $_.path -eq 'cmdline-tools;latest' } | Select-Object -First 1
  $arch = $paket.archives.archive | Where-Object { $_.'host-os' -eq 'windows' } | Select-Object -First 1
  $url = 'https://dl.google.com/android/repository/' + $arch.complete.url
  $zip = "$Ziel\dl\" + $arch.complete.url
  curl.exe -sSL --fail -o $zip $url
  if ($LASTEXITCODE -ne 0) { throw 'cmdline-tools-Download fehlgeschlagen' }
  Hash-Pruefen $zip $arch.complete.checksum.'#text' 'SHA1'
  Expand-Archive $zip "$Ziel\ct-tmp" -Force
  New-Item -ItemType Directory -Force "$sdk\cmdline-tools" | Out-Null
  Move-Item "$Ziel\ct-tmp\cmdline-tools" "$sdk\cmdline-tools\latest"
  Remove-Item "$Ziel\ct-tmp" -Recurse -Force
}

# 3. Lizenz + Pakete (sdkmanager prueft Pruefsummen selbst)
$env:JAVA_HOME = "$Ziel\jdk"
$env:Path = "$Ziel\jdk\bin;$env:Path"
$sm = "$sdk\cmdline-tools\latest\bin\sdkmanager.bat"
# sdkmanager schreibt Warnungen nach stderr; das darf das Skript nicht abbrechen
$ErrorActionPreference = 'Continue'
Write-Host 'Android-SDK-Lizenz akzeptieren ...'
(1..30 | ForEach-Object { 'y' }) | & $sm "--sdk_root=$sdk" --licenses 2>&1 | ForEach-Object { "$_" } | Select-Object -Last 3
Write-Host 'platform 35 + build-tools 35.0.0 ...'
# Paketnamen in Anfuehrungszeichen: cmd.exe trennt Argumente sonst am Semikolon
(1..30 | ForEach-Object { 'y' }) | & $sm "--sdk_root=$sdk" '"platforms;android-35"' '"build-tools;35.0.0"' 2>&1 | ForEach-Object { "$_" } | Where-Object { $_ -notmatch '^\[=*\s*\]|^\s*$' } | Select-Object -Last 5
$ErrorActionPreference = 'Stop'
if (-not (Test-Path "$sdk\build-tools\35.0.0\apksigner.bat")) { throw 'build-tools fehlen' }
Remove-Item "$Ziel\dl" -Recurse -Force
Write-Host 'FERTIG'
