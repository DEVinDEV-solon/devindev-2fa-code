# DEVinDEV Authenticator für iPhone und iPad

Version 1.2.2 · iOS/iPadOS 16.4 oder neuer empfohlen

Für iPhone und iPad gibt es keine Datei zum Installieren. Der Authenticator ist dort eine **Web-App**: einmal in Safari öffnen, zum Home-Bildschirm hinzufügen, danach läuft er wie eine App, auch ohne Netz. Die Codes bleiben verschlüsselt auf dem Gerät, nichts geht an einen Server.

Adresse: **https://auth.verlegerei.de/**

## Installieren
1. Die Adresse in **Safari** öffnen. Andere Browser auf dem iPhone können je nach iOS-Version keine Web-Apps hinzufügen.
2. Unten auf **Teilen** tippen (Quadrat mit Pfeil nach oben).
3. **„Zum Home-Bildschirm“** wählen und **Hinzufügen** tippen.
4. Die App **vom Home-Bildschirm** öffnen (Symbol „DEVinDEV Auth“) und dort ein Passwort festlegen.

**Wichtig:** Der Safari-Tab und die App auf dem Home-Bildschirm haben **getrennte Speicher**. Codes, die im Safari-Tab angelegt werden, sieht die App nicht. Deshalb immer die App vom Home-Bildschirm benutzen.

## Codes eintragen
- In der App auf **+** und dann **QR-Code scannen** tippen und die Kamera auf den QR-Code richten. Safari fragt beim ersten Mal nach der Kamera. Im Scanner geht auch **Foto oder Screenshot**.
- Ohne Kamera: den Schlüssel oder die `otpauth://`-Adresse des Dienstes eingeben.
- Codes von einem anderen Gerät mit DEVinDEV Authenticator übernehmen: dort Einstellungen → **Sicherung herunterladen**, die Datei per AirDrop, iCloud Drive oder Mail aufs iPhone bringen und in „Dateien“ ablegen, dann in der App Einstellungen → **Sicherung einspielen** und das Passwort der Sicherung eingeben.

## Sicherung
- Einstellungen → **Sicherung herunterladen** öffnet das Teilen-Menü; dort **„In Dateien sichern“** wählen. Die Datei ist verschlüsselt und nur mit dem Passwort nutzbar.
- **Regelmäßig sichern:** Wird die App vom Home-Bildschirm gelöscht, sind ihre Codes weg.

## Updates
Die Web-App aktualisiert sich selbst, sobald das iPhone online ist. Danach erscheint oben ein Hinweis mit **Neu laden**; anschließend erneut entsperren.

## Sicherheit
- Codes liegen mit AES-256-GCM verschlüsselt auf dem Gerät. Der Schlüssel wird mit PBKDF2 (600.000 Runden) aus Ihrem Passwort abgeleitet.
- Die App läuft auf einer eigenen Adresse und lädt technisch nur ihre eigenen Dateien.
- **Passwort vergessen = Codes verloren.** Es gibt keine Hintertür.
