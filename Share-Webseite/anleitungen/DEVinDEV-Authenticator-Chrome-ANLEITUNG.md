# DEVinDEV Authenticator für Chrome (PC und Mac)

Version 1.2.2 · Chrome 116 oder neuer. Läuft auch in Edge, Brave und anderen Chromium-Browsern.

Die Erweiterung erzeugt 2FA-Codes (TOTP) wie Google Authenticator. Alles bleibt verschlüsselt auf Ihrem Rechner, nichts geht an einen Server.

## Installieren
1. **`DEVinDEV-Authenticator-Chrome-1.2.2.zip` entpacken.** Den entpackten Ordner an einen festen Ort legen, z. B. unter „Dokumente“. Chrome lädt die Erweiterung aus diesem Ordner: wird er gelöscht oder verschoben, ist die Erweiterung weg.
2. In Chrome die Adresse **`chrome://extensions`** öffnen (in Edge `edge://extensions`).
3. Oben rechts den **Entwicklermodus** einschalten.
4. **„Entpackte Erweiterung laden“** klicken und den Ordner `DEVinDEV-Authenticator-Chrome-1.2.2` wählen (den Ordner, in dem `manifest.json` liegt).
5. Über das Puzzle-Symbol in der Leiste die Erweiterung **anheften**. Kurzbefehl zum Öffnen: **Alt+Umschalt+A**.
6. Beim ersten Öffnen ein **Passwort** festlegen.

Chrome zeigt beim Start gelegentlich einen Hinweis auf Erweiterungen im Entwicklermodus. Der Hinweis kommt, weil die Erweiterung nicht aus dem Chrome Web Store stammt.

## Codes eintragen
- Die Seite mit dem QR-Code des Dienstes öffnen, auf das Symbol der Erweiterung klicken, dann **+** und **QR-Code auf dieser Seite lesen**. Der QR-Code muss sichtbar im Fenster stehen.
- Oder den Schlüssel bzw. die `otpauth://`-Adresse des Dienstes eingeben.
- Codes von einem anderen Gerät mit DEVinDEV Authenticator übernehmen: dort Einstellungen → **Sicherung herunterladen**, hier Einstellungen → **Sicherung einspielen** und das Passwort der Sicherung eingeben.

## Sicherheit
- Codes liegen mit AES-256-GCM verschlüsselt im Browser. Der Schlüssel wird mit PBKDF2 (600.000 Runden) aus Ihrem Passwort abgeleitet.
- Die Erweiterung sperrt sich nach der eingestellten Zeit und immer, wenn Chrome geschlossen wird.
- **Passwort vergessen = Codes verloren.** Es gibt keine Hintertür. Deshalb regelmäßig über Einstellungen → **Sicherung herunterladen** sichern.

## Update
Gibt es eine neue Version, zeigt das Fenster der Erweiterung oben einen Hinweis mit **Herunterladen** (die Erweiterung fragt dafür einmal am Tag bei verlegerei.de die Versionsnummer ab, ohne Cookies). Einstellungen → **Updates** → **Jetzt prüfen** sucht sofort.

Neue Version entpacken, den alten Ordner durch den neuen ersetzen (gleicher Ort), dann in `chrome://extensions` bei der Erweiterung auf **Neu laden** (Kreispfeil) klicken. Die Codes bleiben erhalten. Wer sicher gehen will, lädt vorher eine Sicherung herunter.
