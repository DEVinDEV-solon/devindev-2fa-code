# DEVinDEV Authenticator · Dateien zum Weitergeben

Stand __STAND__ · Version 1.2.2

Am bequemsten ist der Link zur Download-Seite: **https://auth.verlegerei.de/share/**. Sie erkennt das Gerät und zeigt die passende App mit Anleitung.

Jede App lässt sich auch einzeln verschicken: die Datei plus die passende Anleitung.

| System | Zu verschicken | Anleitung |
|---|---|---|
| Chrome, Edge, Brave (PC/Mac) | `DEVinDEV-Authenticator-Chrome-1.2.2.zip` (Anleitung liegt auch im Zip) | `DEVinDEV-Authenticator-Chrome-ANLEITUNG.md` |
| Android | `DEVinDEV-Authenticator-Android-1.2.2.apk` | `DEVinDEV-Authenticator-Android-ANLEITUNG.md` |
| iPhone / iPad | keine Datei, nur der Link **https://auth.verlegerei.de/** | `DEVinDEV-Authenticator-iPhone-ANLEITUNG.md` |

Alle drei Apps haben getrennte, verschlüsselte Tresore. Codes wandern zwischen Geräten über **Sicherung herunterladen** / **Sicherung einspielen**.

## Prüfsummen (SHA-256)
| Datei | SHA-256 |
|---|---|
| `DEVinDEV-Authenticator-Chrome-1.2.2.zip` | `__ZIP_SHA__` |
| `DEVinDEV-Authenticator-Android-1.2.2.apk` | `__APK_SHA__` |

Zertifikat der APK (SHA-256): `40:39:87:41:B9:AD:6F:CB:3A:27:36:06:80:6A:BE:CC:E7:4A:AB:BE:85:F0:54:68:4D:95:5F:75:3C:48:99:8C`

## Hinweise zu diesem Ordner
- Das Chrome-Zip enthält nur die Erweiterung. Nicht enthalten sind die Brücke für Claude (`bruecke/`, mit lokalen Pfaden), der Prüfstand, die Sicherungen und die Quellen der Android- und iPhone-App.
- Dieser Ordner entsteht mit `Share-Webseite/bauen.ps1` (Quellen der Anleitungen: `Share-Webseite/anleitungen/`). Er ist in der `.gitignore`, weil alles darin aus den Quellen entsteht.
