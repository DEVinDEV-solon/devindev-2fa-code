# DEVinDEV 2FA Code

**Ihre 2FA-Codes. Verschlüsselt auf Ihrem Gerät.**

[![DEVinDEV Authenticator: Download-Seite für Chrome, Android und iPhone](.github/startseite.png)](https://auth.verlegerei.de/share/)

Der DEVinDEV Authenticator erzeugt die Sicherheitscodes für Ihre Anmeldungen (TOTP), so wie Google oder Microsoft Authenticator. Ohne Cloud, ohne Werbung, ohne Tracking, ohne Konto. Für Chrome, Android und iPhone.

**Download und Anleitung:** https://auth.verlegerei.de/share/

| Gerät | App | Voraussetzung |
|---|---|---|
| Computer | Chrome-Erweiterung (.zip) | Chrome 116+, Edge, Brave |
| Android | App (.apk) | Android 8.0+ |
| iPhone und iPad | Web-App über Safari, „Zum Home-Bildschirm“ | iOS/iPadOS 16.4+ |

## Sicherheit
- **Verschlüsselung:** AES-256-GCM. Den Schlüssel leitet PBKDF2 mit 600.000 Runden aus Ihrem Passwort ab; er wird nirgends gespeichert.
- **Kein Server:** Es gibt weder Server noch Konto, und keine Daten verlassen das Gerät. Die Android-App hat keine Internet-Berechtigung; ihr einziges Recht ist die Kamera für den QR-Scanner. QR-Bilder werden nur im Gerät ausgewertet.
- **Automatische Sperre:** nach der eingestellten Zeit, beim Schließen und im Hintergrund. Auf Android sind Bildschirmfotos gesperrt, und kopierte Codes werden nach 60 Sekunden aus der Zwischenablage gelöscht.
- **Keine Hintertür:** Wer das Passwort vergisst, verliert die Codes. Deshalb gibt es eine verschlüsselte Sicherungsdatei. Mit ihr ziehen Sie Ihre Codes zwischen allen drei Apps um.
- **Signatur:** Die APK ist mit dem Release-Schlüssel von DEVinDEV signiert. SHA-256 des Zertifikats:
  `40:39:87:41:B9:AD:6F:CB:3A:27:36:06:80:6A:BE:CC:E7:4A:AB:BE:85:F0:54:68:4D:95:5F:75:3C:48:99:8C`

## Aufbau
| Ordner | Inhalt |
|---|---|
| `/` | Chrome-Erweiterung (Manifest V3): `manifest.json`, `popup.html`, `app.html`, `ui.js`, `background.js`, `lib/` |
| `Android-APP/` | WebView-App, Bau mit `APK-BAUEN.bat` (Release-Schlüssel liegt nicht im Repo) |
| `Apple-APP/` | Web-App (PWA) für auth.verlegerei.de, Bau mit `bauen.ps1 -Verlegerei` |
| `Share-Webseite/` | Download-Seite auth.verlegerei.de/share/ mit Screenshots, Bau mit `bauen.ps1 -Verlegerei` |
| `pruefung/` | Prüfstand der Erweiterung |
| `bruecke/` | lokaler MCP-Zugang für Claude (nur für den eigenen Rechner) |

Ausführlich: [LIESMICH.md](LIESMICH.md) · Sicherheitsprüfung: [SICHERHEITSPRUEFUNG-2026-11-24.md](SICHERHEITSPRUEFUNG-2026-11-24.md)

Version 1.2.0 · DEVinDEV
