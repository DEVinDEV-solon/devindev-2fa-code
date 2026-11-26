# DEVinDEV Authenticator für Android

Version 1.2.2 · Android 8.0 oder neuer · Datei `DEVinDEV-Authenticator-Android-1.2.2.apk`

Die App erzeugt 2FA-Codes (TOTP) wie Google Authenticator. Sie hat **keine Internet-Berechtigung**; alles bleibt verschlüsselt auf dem Handy. Einziges Recht ist die **Kamera** für den QR-Scanner, abgefragt erst beim ersten Scan.

## Installieren
1. **APK aufs Handy bringen**, z. B. per Messenger, Mail, USB-Kabel (Ordner „Download“) oder Cloud.
2. Die APK auf dem Handy **antippen** (im Messenger, in den Downloads oder in „Dateien“).
3. **„Unbekannte Apps“ erlauben.** Android fragt beim ersten Mal nach. „Aus dieser Quelle zulassen“ für die App einschalten, mit der Sie die APK öffnen (z. B. „Dateien“, Chrome oder den Messenger). Pfad je nach Hersteller: *Einstellungen → Apps → Spezieller App-Zugriff → Unbekannte Apps installieren*.
4. **Installieren** antippen. Warnt Google Play Protect („Unbekannte App“), **Trotzdem installieren** wählen. Die Warnung kommt, weil die App nicht aus dem Play Store stammt.
5. Danach die Erlaubnis für „Unbekannte Apps“ wieder **ausschalten**.
6. **„DEVinDEV Auth“** öffnen und ein Passwort festlegen.

> **Schon Version 1.1.0 installiert?** Android nimmt die neue Version nicht als Update an („App nicht installiert“), weil 1.1.0 anders signiert war. Dann: in der alten App Einstellungen → **Sicherung herunterladen**, alte App deinstallieren, die neue Version installieren und auf dem ersten Bildschirm **Sicherung einspielen** wählen, mit dem alten Passwort (die 12-Zeichen-Regel gilt nur für neue Passwörter).

## Codes eintragen
- In der App auf **+** und dann **QR-Code scannen** tippen und die Kamera auf den QR-Code des Dienstes richten. Beim ersten Mal fragt Android nach der Kamera.
- Ohne Kamera: den Schlüssel oder die `otpauth://`-Adresse des Dienstes eingeben.
- Codes von einem anderen Gerät mit DEVinDEV Authenticator übernehmen: dort Einstellungen → **Sicherung herunterladen**, die `.json`-Datei aufs Handy bringen, hier Einstellungen → **Sicherung einspielen** und das Passwort der Sicherung eingeben.

## Updates
Die App hat kein Internet und prüft deshalb nicht selbst: Einstellungen → **Updates** → **Download-Seite öffnen** zeigt im Browser, ob es eine neuere Version gibt. Die neue APK über die alte installieren, die Codes bleiben (ab Version 1.1.1; von 1.1.0 einmalig über die Sicherung umziehen, siehe oben).

## Sicherheit
- Codes liegen mit AES-256-GCM verschlüsselt im privaten Speicher der App. Der Schlüssel wird mit PBKDF2 (600.000 Runden) aus Ihrem Passwort abgeleitet.
- Kein Google-Backup, keine Bildschirmfotos, keine Vorschau im App-Wechsler.
- Die App sperrt sich nach der eingestellten Zeit, nach über 1 Minute im Hintergrund und immer, wenn Android sie beendet. Kopierte Codes werden nach 60 Sekunden aus der Zwischenablage gelöscht.
- **Passwort vergessen = Codes verloren.** Es gibt keine Hintertür. Ein neues Handy geht nur über die eigene Sicherungsdatei; deshalb regelmäßig sichern.

## Echtheit prüfen (optional)
Die APK ist mit dem Release-Schlüssel von DEVinDEV signiert. SHA-256 des Zertifikats:
`40:39:87:41:B9:AD:6F:CB:3A:27:36:06:80:6A:BE:CC:E7:4A:AB:BE:85:F0:54:68:4D:95:5F:75:3C:48:99:8C`

Prüfen mit den Android-Build-Tools: `apksigner verify --print-certs DEVinDEV-Authenticator-Android-1.2.2.apk`
