# DEVinDEV Authenticator (Chrome-Erweiterung)

Stand 26.11.2026 · Version 1.2.1 · Manifest V3, ohne Build-Schritt. Einzige Fremdbibliothek ist jsQR 1.4.0 (Apache-2.0, `lib/jsqr.js`) für den QR-Scanner.

## Was sie kann
1. **Codes:** 2FA-Codes (TOTP nach RFC 6238) wie der Authenticator aus dem Chrome Web Store, der als Muster diente:
   - Codes per `otpauth://`-Adresse oder per Schlüssel eintragen
   - **QR-Code lesen (seit 1.2.0):** im Popup „QR-Code auf dieser Seite lesen“ fotografiert den sichtbaren Teil des aktiven Tabs (Recht `activeTab`, gilt nur nach dem Klick auf das Symbol). Android und iPhone scannen mit der Kamera, das iPhone liest auch ein Foto oder einen Screenshot. Das Bild bleibt im Gerät; übernommen wird nur `otpauth://totp/`, der Inhalt fremder QR-Codes wird nicht angezeigt. Google-Sammelexporte (`otpauth-migration://`) und HOTP werden mit Hinweis abgelehnt.
   - Klick auf den Code kopiert ihn; kurz vor dem Wechsel steht der nächste Code darunter
   - Restzeit als Ring, Suche
   - **Bearbeiten:** Einträge ziehen oder mit ↑ ↓ sortieren, „A–Z sortieren“, umbenennen (Aussteller/Konto), löschen mit Rückfrage
   - Einträge mit gleichem Schlüssel werden als „doppelt“ markiert
2. **Entsperren (seit 1.1.0):** Maske nach Vorbild „Authenticator-App“ (Überschrift, Hinweis, Passwortfeld mit Auge, „Bestätigen“).
   - Erster Start: Passwort festlegen (mit Wiederholung, Stärkeanzeige, Pflicht-Haken „Passwort vergessen = Daten weg“)
   - **Passwortregeln (seit 1.1.1):** mindestens 12 Zeichen und mindestens drei Zeichenarten (groß, klein, Ziffer, Sonderzeichen) — oder 16 Zeichen Länge. Einfache Reihen (123456, qwertz, abcdef) und Allerweltswörter werden abgelehnt.
   - „Passwort vergessen?“ erklärt, dass es keine Hintertür gibt, und bietet nur „Alles löschen“ (Eingabe `LÖSCHEN`)
   - Nach 3 Fehlversuchen wachsende Wartezeit (max. 60 s) — **seit 1.1.1 für alle Wege, auf denen ein Passwort geprüft wird** (Entsperren, Passwort ändern, Sicherung einspielen), und der Zähler liegt in `chrome.storage.local`, überlebt also einen Neustart von Chrome
   - **Passwort ändern geht nur bei entsperrter Sitzung** (seit 1.1.1) — der gesperrte Zustand ist über diesen Weg nicht mehr angreifbar
   - Unverschlüsselte Altdaten in `chrome.storage.local` werden beim Festlegen bzw. Entsperren verschlüsselt übernommen; Klartext wird erst nach dem Speichern des Tresors gelöscht, unlesbare Einträge bleiben unverändert liegen
3. **Updates (seit 1.2.1):** Einstellungen → „Updates“. Chrome fragt höchstens einmal am Tag `https://verlegerei.de/assets/app/authenticator-version.json` ab (ohne Cookies, ohne Referrer, nur Versionsnummern; gebaut von `Share-Webseite\bauen.ps1 -Verlegerei`) und zeigt bei neuerer Version oben einen Hinweis mit „Herunterladen“ (ausblendbar je Version). Die Web-App meldet den Wechsel des Service Workers mit „Neu laden“. Android hat kein Internet: „Download-Seite öffnen“ startet den Browser mit `auth.verlegerei.de/share/?android=<Version>`, die Seite vergleicht die Version.
4. **Erscheinungsbild:** Hell / Dunkel / System (folgt `prefers-color-scheme`), Knopf in der Kopfleiste und unter Einstellungen; gespeichert als `thema` (nicht geheim).
5. **Hilfe** über das ?-Symbol.
6. **Verbindungen:** Anmeldung an MCP-Servern mit OAuth 2.1:
   - Ablauf: Erkennung (RFC 9728, RFC 8414), Selbst-Registrierung (RFC 7591), PKCE S256, `resource` (RFC 8707), `iss`-Prüfung (RFC 9207)
   - Voreingestellt ist der Verlags-MCP der Verlegerei (`https://verlegerei.de/mcp`), andere Server sind möglich
   - „Werkzeuge anzeigen“ prüft die Verbindung und listet die Werkzeuge; auf der vollen Seite lassen sie sich aufrufen
   - Zugänge erneuern sich selbst
   - „Trennen“ widerruft den Zugang beim Server
7. **Einstellungen:**
   - automatische Sperre nach 1 min … 24 h oder „erst beim Schließen von Chrome“
   - Passwort ändern (volle Seite)
   - verschlüsselte Sicherung herunterladen und einspielen (Export/Import)
   - alle Daten löschen

Bewusst weggelassen: Entsperren per kurzer PIN (zu leicht zu erraten, Daten liegen lokal), Klartext-Export, Sync zwischen Geräten (dafür die verschlüsselte Sicherung).

## Sicherheit
- Alles liegt in einem **Tresor**: AES-256-GCM mit einem Schlüssel aus dem Hauptkennwort (PBKDF2-SHA-256, 600.000 Runden).
- Entsperrt liegt nur der abgeleitete Schlüssel in `chrome.storage.session`, also im Arbeitsspeicher. Er ist nicht für Inhaltsskripte freigegeben und verschwindet beim Schließen von Chrome oder nach der eingestellten Zeit.
- TOTP-Schlüssel und Tokens werden nur im Service Worker entschlüsselt. Popup und Seite sehen nur die fertigen Codes und den Zustand.
- Keine Inhaltsskripte, kein Zugriff auf Webseiten. Einzige Ausnahme ist das Bildschirmfoto des aktiven Tabs, wenn im Popup „QR-Code auf dieser Seite lesen“ geklickt wird; es wird nur im Arbeitsspeicher ausgewertet. Zugriff auf Server gibt es nur für verlegerei.de; andere Server fragt Chrome beim Verbinden einzeln ab.
- Ohne Hauptkennwort lässt sich nichts wiederherstellen. Eine Sicherung ist genauso verschlüsselt wie der Tresor.
- QR-Codes liest jsQR (`lib/jsqr.js`, unverändert aus dem npm-Paket 1.4.0, nur als ES-Modul verpackt, ohne Netz- oder DOM-Zugriff). Chrome unter Windows und Safari haben keinen eingebauten `BarcodeDetector`.

## Einrichten
1. `AUTHENTICATOR-START.bat` doppelklicken. Chrome öffnet `chrome://extensions`, der Explorer diesen Ordner.
2. **Entwicklermodus** einschalten, dann **Entpackte Erweiterung laden** und diesen Ordner wählen.
3. Symbol anheften und Hauptkennwort festlegen.
4. **Verbindungen → Neue Verbindung … → Verbinden.** Im Anmeldefenster bei verlegerei.de anmelden, Verlag und Laufzeit wählen, freigeben.

## Hinweise zur Verlegerei
- Die Rückleitung ist `https://<Erweiterungs-ID>.chromiumapp.org/oauth`. Der Server akzeptiert sie. Auf der Freigabeseite erscheint sie als unbekannter Dienst mit Warnhinweis, weil sie nicht in `VL_OAUTH_BEKANNT` steht (`web/kern/oauth.php`).
- Jede Verbindung ist ein normaler KI-Zugang. Er ist unter `/partner/ki-verbinden` sichtbar und sperrbar.
- Die Erweiterung ist **kein** MCP-Server für Claude. Sie meldet an, prüft und ruft Werkzeuge im Browser auf. Für Claude gibt es die Brücke (nächster Abschnitt).

## Brücke für Claude Code und Claude Desktop (`bruecke/`)
Der Konnektor in claude.ai und Claude Desktop meldet sich von Claudes Servern aus an, und das scheitert bei verlegerei.de. Die Brücke meldet sich stattdessen **von diesem Rechner aus** an, mit demselben Ablauf wie die Erweiterung. Für Claude ist sie ein gewöhnlicher lokaler MCP-Server (stdio), der jede Anfrage mit dem Zugang an `https://verlegerei.de/mcp` weiterreicht.

1. **`BRUECKE-ANMELDEN.bat`** doppelklicken. Der Browser öffnet die Freigabe auf verlegerei.de: anmelden, Verlag und Laufzeit wählen, freigeben. Die Rückleitung geht an `http://127.0.0.1:<Port>/callback` auf diesem Rechner.
2. Die Brücke in Claude eintragen, Muster in `bruecke/mcp-beispiel.json`:
   - **Claude Code:** in eine `.mcp.json` des Projekts übernehmen, oder in PowerShell (eine Zeile):
     `claude mcp add verlegerei -- python "D:/zarbot/tenants/admin/scripts/Authenticator Chrome Plugin/bruecke/devindev_bruecke.py"`
   - **Claude Desktop:** den Block `mcpServers` in die Konfiguration übernehmen (Einstellungen → Entwickler → Konfiguration bearbeiten). Danach Claude Desktop neu starten.
   - Den alten Konnektor bzw. Eintrag „verlegerei“, der die Anmeldung verlangt, vorher entfernen, damit sich die Namen nicht doppeln.
3. Zustand prüfen: `python bruecke/devindev_bruecke.py status`. Abmelden mit `BRUECKE-ABMELDEN.bat`; das widerruft den Zugang auch beim Server.

**Sicherheit der Brücke:**
- Tokens liegen nur **mit Windows-DPAPI verschlüsselt** in `%APPDATA%\DEVinDEV\Authenticator\`, gebunden an dein Windows-Konto.
- Nur Python-Standardbibliothek.
- Das Zugangs-Token gilt 1 Stunde und erneuert sich selbst. Eine Dateisperre sorgt dafür, dass nie zwei Prozesse gleichzeitig erneuern; ein doppelt benutztes Erneuerungs-Token würde den Zugang beim Server sperren.
- Meldungen gehen nur nach stderr, nie mit Tokens.
- Ist die Laufzeit des Zugangs vorbei, antwortet die Brücke Claude mit dem Hinweis, `BRUECKE-ANMELDEN.bat` erneut auszuführen.
- Ein anderer Server geht mit `--url https://…/mcp` (gilt für `anmelden`, `status`, `abmelden` und den Betrieb) oder mit der Umgebungsvariablen `DEVINDEV_MCP_URL`.

Die Brücke hat einen **eigenen** Zugang, unabhängig von der Chrome-Erweiterung. Beide erscheinen getrennt unter `/partner/ki-verbinden`.

## Dateien
| Datei | Inhalt |
|---|---|
| `manifest.json` | Rechte: storage, identity, alarms, clipboardWrite, activeTab (QR-Code auf der Seite); Host nur verlegerei.de |
| `background.js` | Service Worker: Tresor, Codes, Verbindungen, Token-Erneuerung (nur eine gleichzeitig) |
| `lib/tresor.js` | Verschlüsselung, Sperre, Sicherung |
| `lib/totp.js` | TOTP, Base32, `otpauth://` |
| `lib/jsqr.js` | jsQR 1.4.0 (Apache-2.0), QR-Codes aus Bildpunkten lesen; wird erst beim Scannen geladen |
| `lib/mcp.js` | Erkennung, Registrierung, Anmeldung, Erneuerung, Widerruf, MCP-Aufrufe (JSON und SSE) |
| `ui.js`, `popup.html`, `app.html`, `style.css` | Oberfläche (Popup und volle Seite mit ↑-Knopf) |
| `icons/` | aus `logo64.jpg` erzeugt (128 px hochgerechnet, für den Web Store ein schärferes Logo nehmen) |
| `pruefung/` | Nur Entwicklung: Prüfstand mit `chrome.*`-Attrappe (36 automatische Prüfungen + Popup zum Durchklicken). Beim Packen für den Web Store weglassen. `pruefung/qr-erzeugen.mjs` erzeugt Test-QR-Codes und prüft sie mit jsQR (`node pruefung/qr-erzeugen.mjs`). |

## Prüfstand
Ohne Chrome-Erweiterung im normalen Browser prüfen (Server nur auf 127.0.0.1):

```powershell
python -m http.server 8863 --bind 127.0.0.1 --directory "D:/zarbot/tenants/admin/scripts/Authenticator Chrome Plugin"
```

Dann `http://127.0.0.1:8863/pruefung/index.html` öffnen (`?seite=app` für die volle Seite) und „Automatische Prüfung“ klicken. Die Attrappe speichert im `localStorage` des Prüfstands, nie in Chrome.

QR-Scanner Ende-zu-Ende (Chrome ohne Fenster, Test-Kamera, Wegwerfprofil; vorher Web-App und APK bauen): `node pruefung/qr-test.mjs`, mit `--live` läuft der Web-App-Teil gegen https://auth.verlegerei.de/. Der Test prüft auch die Update-Hinweise (Chrome mit abgefangener version.json, Web-App mit echtem Wechsel des Service Workers, Android-Knopf, Rückmeldung der Share-Seite).

## Eigenes Repo „DEVinDEV 2FA Code“
Dieser Ordner wird zusätzlich als eigenes privates Repo veröffentlicht: https://github.com/DEVinDEV-solon/devindev-2fa-code (Startseite = `README.md` mit `.github/startseite.png`).
Die Quelle bleibt hier im admin-Repo. Nach einem Commit hier übernimmt man den Stand so (im admin-Repo ausführen):

```powershell
git subtree split --prefix="scripts/Authenticator Chrome Plugin" -b devindev-2fa
git push 2fa devindev-2fa:main
```
