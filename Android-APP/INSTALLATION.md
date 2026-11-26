# DEVinDEV Authenticator auf dem Android-Handy

Stand 26.11.2026 · Version 1.2.2 · Android 8.0 oder neuer

> **Schon 1.1.0 installiert?** 1.1.0 war mit dem Android-Debug-Schlüssel signiert, ab 1.1.1 gilt ein eigener Release-Schlüssel. Android nimmt 1.1.1 und neuer deshalb nicht als Update an („App nicht installiert“, Paket in Konflikt).
> 1. In der alten App: Einstellungen → **Sicherung herunterladen**.
> 2. Die alte App deinstallieren.
> 3. Die neue Version installieren und **kein neues Passwort festlegen**, sondern auf dem ersten Bildschirm **Sicherung einspielen** wählen und das **alte** Passwort eingeben (auch wenn es nur 10 Zeichen hat; die 12-Zeichen-Regel gilt nur für neue Passwörter).
>
> Ab 1.1.1 ist jedes weitere Update ein normales Update: einfach drüber installieren, die Codes bleiben.

Die App ist dieselbe Oberfläche wie die Chrome-Erweiterung: Passwort, Codes, Sortieren, Umbenennen, Löschen, Hell/Dunkel/System, verschlüsselte Sicherung.

## Installieren (Sideload)
1. **APK aufs Handy bringen.** Am einfachsten direkt auf dem Handy laden: verlegerei.de → Mein Konto → Konto & Kennwort → Zeile **„Zweiter Faktor“** → Knopf **Android** (Adresse `https://verlegerei.de/assets/app/devindev-authenticator.apk`). Oder `DEVinDEV-Authenticator-1.2.2.apk` aus diesem Ordner übertragen, z. B.:
   - per USB-Kabel in den Ordner „Download“ kopieren, oder
   - in eine eigene Cloud bzw. an sich selbst schicken.
2. **Datei öffnen.** Auf dem Handy die APK im Dateimanager („Dateien“) oder in den Downloads antippen.
3. **„Unbekannte Apps“ erlauben.** Android fragt beim ersten Mal nach:
   - „Aus dieser Quelle zulassen“ für die App einschalten, mit der Sie die APK öffnen (z. B. „Dateien“ oder Chrome).
   - Pfad je nach Hersteller: *Einstellungen → Apps → Spezieller App-Zugriff → Unbekannte Apps installieren*.
4. **Installieren** antippen. Meldet sich Google Play Protect („Unbekannte App“), auf **Trotzdem installieren** tippen. Die App ist nicht aus dem Play Store, deshalb diese Warnung.
5. Danach die Erlaubnis für „Unbekannte Apps“ wieder ausschalten.
6. **„DEVinDEV Auth“** öffnen und ein Passwort festlegen.

## Codes vom PC übernehmen
Die App und die Chrome-Erweiterung haben **getrennte** Tresore. Übernehmen geht über die verschlüsselte Sicherung:
1. In Chrome: Erweiterung → ganze Seite → Einstellungen → **Sicherung herunterladen**.
2. Die `.json`-Datei aufs Handy kopieren.
3. In der App: Einstellungen → **Sicherung einspielen**, Datei wählen, das Passwort der Sicherung eingeben.

Alternativ einzelne Codes neu eintragen (+): **QR-Code scannen** mit der Kamera, oder `otpauth://`-Adresse bzw. Schlüssel eingeben.

## Updates
Die App hat kein Internet und prüft deshalb nicht selbst. Einstellungen → **Updates** → **Download-Seite öffnen** zeigt im Browser, ob es eine neuere Version gibt. Die neue APK einfach über die alte installieren, die Codes bleiben.

## Sicherheit
- **Kein Internet:** Die App hat keine Netzwerkrechte und lädt nur ihre eingebauten Seiten.
- **Kamera nur für den QR-Scanner:** einziges Recht der App, abgefragt erst beim ersten Scan. Nur die eigene Seite bekommt das Kamerabild, kein Mikrofon; das Bild wird im Gerät ausgewertet und nicht gespeichert.
- **Verschlüsselung:** Codes liegen mit AES-256-GCM verschlüsselt im privaten Speicher der App; der Schlüssel wird mit PBKDF2 (600.000 Runden) aus dem Passwort abgeleitet.
- **Kein Backup:** Kein Google-Backup und kein Geräte-Umzug. Ein neues Handy geht nur über die eigene Sicherungsdatei.
- **Keine Bildschirmfotos:** Bildschirmfotos und die Vorschau im App-Wechsler sind gesperrt.
- **Sperre:**
  - nach der eingestellten Zeit ohne Bedienung,
  - wenn die App über 1 Minute im Hintergrund war,
  - immer, wenn Android die App beendet.
- **Zwischenablage:** Kopierte Codes werden als vertraulich markiert und nach 60 s geleert.
- **Passwort vergessen** = Codes verloren. Es gibt keine Hintertür.
- „Verbindungen“ (MCP-Anmeldung) gibt es nur in der Chrome-Erweiterung, weil die App kein Internet hat.

## Update
Eine neue APK einfach darüber installieren; die Daten bleiben erhalten. Voraussetzung: Sie wurde mit **demselben** Schlüssel signiert.

**Signatur (ab 1.1.1):** eigener Release-Schlüssel „CN=DEVinDEV Authenticator, O=DEVinDEV, C=DE“, RSA 4096.
- SHA-256-Fingerabdruck des Zertifikats: `40:39:87:41:B9:AD:6F:CB:3A:27:36:06:80:6A:BE:CC:E7:4A:AB:BE:85:F0:54:68:4D:95:5F:75:3C:48:99:8C`
- Schlüsseldatei: `D:\zsec\android\devindev-authenticator-release.p12`
- Kennwort: nur im zsec-Store, Dienst `devindev-android`, Key `AUTH_KS_PASS`. Es wurde von zsec erzeugt und nie angezeigt.
- **Beides sichern** (Schlüsseldatei und zsec-Store mit `age.key`). Geht eins davon verloren, lässt sich die App nicht mehr aktualisieren, nur noch deinstallieren und neu installieren.

## Neu bauen (PC)
Doppelklick auf `APK-BAUEN.bat`. Es holt das Kennwort über `zsec run` und ruft `bauen.ps1` auf.

Einmalig vorher:
- `werkzeuge-einrichten.ps1` ausführen. Es lädt JDK 21 und das Android SDK nach `D:\zarbot\werkzeuge\android-build` (~1 GB).
- Den Schlüssel gibt es schon. `RELEASE-SCHLUESSEL-ANLEGEN.bat` nur auf einem neuen PC ohne Sicherung benutzen; es überschreibt nichts.

Beim Bauen wird die Weboberfläche aus dem Erweiterungsordner übernommen; Änderungen an der Erweiterung landen so auch in der App. Für ein Update Version erhöhen, z. B. `APK-BAUEN.bat -VersionCode 6 -VersionName 1.2.3`.

Nur zum Ausprobieren gibt es `bauen.ps1 -DebugSchluessel`. Das erzeugt eine `…-PROBE.apk` mit Debug-Schlüssel: **nicht verteilen**.
