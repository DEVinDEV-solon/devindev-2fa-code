# DEVinDEV Authenticator auf dem iPhone/iPad (Web-App)

Stand 26.11.2026 · Version 1.2.1 · iOS/iPadOS 16.4 oder neuer empfohlen

Für das iPhone gibt es den Authenticator als **Web-App (PWA)**: Sie läuft nach dem Hinzufügen zum Home-Bildschirm wie eine App, auch ohne Netz. Eine echte App-Store-App bräuchte einen Mac mit Xcode und ein Apple-Entwicklerkonto.

Adresse: **https://auth.verlegerei.de/**
Oder: verlegerei.de → Mein Konto → Konto & Kennwort → Zeile **„Zweiter Faktor“** → Knopf **iPhone**.

> **Umzug am 24.11.2026:** Bis dahin lag die App unter `verlegerei.de/assets/app/authenticator/`. Die Adresse leitet jetzt auf `auth.verlegerei.de` weiter. Ein von dort installiertes Exemplar läuft aus seinem Offline-Speicher weiter. Damit die Codes mitkommen:
> 1. Die alte App öffnen, entsperren, Einstellungen → **Sicherung herunterladen**.
> 2. `auth.verlegerei.de` in Safari öffnen und zum Home-Bildschirm hinzufügen.
> 3. In der neuen App die Sicherung einspielen.
> 4. Danach die alte App vom Home-Bildschirm löschen.

## Installieren
1. Die Adresse in **Safari** öffnen. Andere Browser auf dem iPhone können je nach Version keine Web-Apps installieren.
2. Unten auf **Teilen** tippen (Quadrat mit Pfeil nach oben).
3. **„Zum Home-Bildschirm“** wählen und **Hinzufügen** tippen.
4. Die App **vom Home-Bildschirm** öffnen (Symbol „DEVinDEV Auth“) und dort das Passwort festlegen.

**Wichtig:** Der Safari-Tab und die Home-Bildschirm-App haben **getrennte Speicher**. Codes, die Sie im Safari-Tab anlegen, sieht die App nicht. Deshalb immer die App vom Home-Bildschirm benutzen.

## Codes übernehmen
- **Vom PC (Chrome-Erweiterung):**
  1. Ganze Seite → Einstellungen → **Sicherung herunterladen**.
  2. Die Datei per AirDrop, iCloud Drive oder Mail aufs iPhone bringen und in „Dateien“ ablegen.
  3. In der App: Einstellungen → **Sicherung einspielen** → Datei wählen → Passwort der Sicherung eingeben.
- **Neu eintragen:** in der App auf **+** tippen, dann **QR-Code scannen** (Kamera, oder im Scanner „Foto oder Screenshot“) oder `otpauth://`-Adresse bzw. Schlüssel eingeben.

## Sicherung
- Einstellungen → **Sicherung herunterladen** öffnet das Teilen-Menü. Dort **„In Dateien sichern“** wählen.
- Die Datei ist verschlüsselt und nur mit dem Passwort nutzbar.
- **Regelmäßig sichern:** Wird die App vom Home-Bildschirm gelöscht, sind ihre Daten weg.

## Updates
Die Web-App aktualisiert sich selbst, sobald das iPhone online ist. Danach erscheint oben **„Eine neue Version ist geladen“** mit dem Knopf **Neu laden** (danach erneut entsperren). Einstellungen → **Updates** → **Jetzt prüfen** sucht sofort.

## Sicherheit
- **Verschlüsselung:** Alles liegt mit AES-256-GCM verschlüsselt auf dem Gerät; der Schlüssel wird mit PBKDF2 (600.000 Runden) aus dem Passwort abgeleitet. Nichts geht an einen Server.
- **Netz:** Nach dem ersten Laden läuft die App offline. Sie darf technisch nur Dateien von ihrem eigenen Ordner laden (Content-Security-Policy).
- **Eigener Ursprung:** Die App läuft unter `auth.verlegerei.de`, getrennt von der Verlagsplattform. Skripte von verlegerei.de kommen weder an ihren Speicher noch an ihr Fenster.
- **Zusätzlich gehärtet:**
  - Der Service Worker liefert nur Dateien aus, deren SHA-256-Prüfsumme zum Bau passt. Ein ausgetauschter Offline-Speicher wird erkannt; dann wird frisch geladen.
  - `Cross-Origin-Opener-Policy`, `X-Frame-Options DENY` und `frame-ancestors 'none'` verhindern, dass ein anderes Fenster oder ein Rahmen an das App-Fenster herankommt.
- **Sperre:**
  - nach der eingestellten Zeit ohne Bedienung,
  - nach über 1 Minute im Hintergrund,
  - wenn iOS die App beendet.
- **Passwort vergessen** = Codes verloren. Es gibt keine Hintertür.
- **Grenzen der Web-App gegenüber der Android-App:**
  - Bildschirmfotos lassen sich nicht sperren.
  - Die Zwischenablage wird nicht automatisch geleert.
  - Updates kommen beim Öffnen mit Netz von auth.verlegerei.de. Die App vertraut deshalb dem Webserver von verlegerei.de, auf dem auch die Subdomain liegt.
- „Verbindungen“ (MCP-Anmeldung) gibt es nur in der Chrome-Erweiterung.

## Neu bauen und hochladen (PC)
1. Bauen:
   ```powershell
   & "D:\zarbot\tenants\admin\scripts\Authenticator Chrome Plugin\Apple-APP\bauen.ps1" -Verlegerei
   ```
   Baut `web-app\` aus der Oberfläche der Erweiterung und verteilt sie:
   - nach `Verlegerei\auth-web\` (Subdomain),
   - mit Umzugshinweis nach `Verlegerei\web\assets\app\authenticator\` (alter Ort),
   - die Android-APK nach `Verlegerei\web\assets\app\`.
2. Hochladen: `Verlegerei\AUTHENTICATOR-APPS-HOCHLADEN.bat` doppelklicken. Es vergleicht zuerst, fragt dann J/N und lädt nur die App-Dateien und `seiten/konto.php` hoch. Die Subdomain geht über `werkzeuge\auth_deploy.py` nach `/auth.verlegerei.de`.
3. Der Symbolordner heißt `symbole/`, nicht `icons/`. Apache leitet `/icons/` an der Wurzel einer Domain auf seine eigenen Bilder um.
