# Sicherheitsprüfung DEVinDEV Authenticator — Abschlussprotokoll

**Datum:** 24.11.2026
**Auftrag:** Solon — Angriff auf den Authenticator, Härtung, danach Prüfung der Web-, Android- und Apple-Variante. Abschluss und Protokoll.
**Prüferin:** Carmen · **Zweitblick:** Hermetic (Security, lokales 9B-Modell, Ollama)

## 1. Umfang und Stand

| Variante | Stand geprüft | Art der Prüfung |
|---|---|---|
| Chrome-Erweiterung | 1.1.0 → nach Härtung 1.2.0 | Angriff mit echtem Code, danach Härtung, danach erneuter Angriff |
| Prüfstand (`pruefung/`) | vorher 36, jetzt 45 Prüfungen | echter Chromium (Playwright, headless) |
| Android-APP (APK 1.1.0) | verteilte Datei | lesende Prüfung: Manifest, Java, APK-Inhalt, Signatur |
| Apple-/Web-App (PWA) | verteilter Ordner | lesende Prüfung: CSP, Service Worker, Speicher-Attrappe |
| Brücke (`bruecke/`) | unverändert | lesende Sichtprüfung |

**Wichtig:** Die Codeänderungen der Härtung sind bereits eingebaut (Punkt 4). Ab dem 24.11.2026, 07:24, wurde am Code nichts mehr geändert — die Prüfung der drei Varianten war rein lesend.

## 2. Vorgehen

Im Container stand kein Browser bereit. Deshalb zwei Wege, beide mit echter Kryptografie:

1. **Angriffslauf:** `background.js`, `lib/tresor.js`, `lib/totp.js` unverändert geladen, nur `chrome.*` durch eine Attrappe ersetzt, Krypto über die echte WebCrypto von Node 26 (dieselben Verfahren AES-256-GCM, PBKDF2-SHA-256 wie in Chrome).
2. **Prüfstand:** nachinstalliertes Chromium, Seite `pruefung/index.html` geöffnet, „Automatische Prüfung" geklickt, Ergebnis ausgelesen.

Angreifer-Annahme durchgehend: am entsperrten Windows-Konto, kann die Erweiterung bedienen, die Oberfläche auch im **gesperrten** Zustand ansprechen, `chrome.storage.local` lesen und schreiben. Hauptkennwort unbekannt.

## 3. Befunde der Chrome-Erweiterung (Stand 1.1.0)

**Kurzfassung: die Verschlüsselung hielt, die Zugangsbremse nicht.** Kein Einstieg ohne Kennwort, aber zwei Nebenwege prüften das Kennwort völlig ungebremst — und ein Treffer dort entsperrte den ganzen Tresor.

| Nr. | Befund | Messung |
|---|---|---|
| B1 | Bremse auf „Passwort ändern" und „Sicherung einspielen" wirkungslos | 40 von 40 Rateversuchen ohne Verzögerung durch, Zähler blieb leer. Der Entsperr-Weg bremste dagegen nach 3 Versuchen. |
| B2 | Ein Treffer über „Passwort ändern" entsperrte den Tresor | bei gesperrter Sitzung mit richtigem Altpasswort: `ok=true`, danach 20 Codes lesbar, Altpasswort galt nicht mehr |
| B3 | Kein kumulativer Lockout | Zähler lag in `chrome.storage.session` → 3 frische Versuche pro Chrome-Neustart |
| B4 | `tresor.runden` ungeprüft | von außen auf 3.000.000 gesetzt: 331 ms Rechenzeit statt 79 ms; hochgerechnet auf 10⁹ Runden ≈ 110 s Aufhängung pro Entsperrversuch |
| B5 | Kennwort-Politik zu schwach | Mindestlänge 10, Stärkeanzeige nur Anzeige; `1111111111` wurde angenommen. Ein Rateversuch kostet 67–79 ms → 12,6–15/s je Kern |
| B6 | Kein Rücksetzschutz | alter Tresorstand ließ sich unverändert zurücklegen, gelöschte Einträge kamen unbemerkt zurück |
| B7 | **Was hielt:** 20 Schreibvorgänge → 20 verschiedene IVs, Salz 16 Byte zufällig und konstant, manipulierte Sicherung (Salz/IV/Daten) dreimal abgelehnt, kein Klartext in `storage.local`, Schlüssel nach Sperren nicht in der Sitzung, kein `innerHTML`/`eval` in `ui.js`, Nachrichten fremder Absender werden nicht beantwortet, TOTP-Grenzfälle sauber abgelehnt | — |

## 4. Härtung (Version 1.2.0, eingebaut 24.11.2026, 07:24)

Sicherung des vorherigen Standes: `sicherungen/stand-vor-haertung-20261124-072414/` (vollständige Kopie von `lib`, `background.js`, `ui.js`, `manifest.json`, `LIESMICH.md`, `pruefung/`).

| Nr. | Änderung | Datei / Funktion |
|---|---|---|
| 1 | Fehlversuche werden auf **allen** Wegen gezählt, auf denen ein Kennwort geprüft wird | `lib/tresor.js` → `entsperren`, `kennwortWechseln`, `wiederherstellen` über `bremse()` / `fehlschlag()` |
| 2 | Zähler wandert nach `chrome.storage.local` und überlebt einen Neustart | `lib/tresor.js` → `bremse()`, `fehlschlag()`, `bremseLoeschen()` |
| 3 | Passwortwechsel nur bei **offener** Sitzung | `lib/tresor.js` → `kennwortWechseln()` prüft `offen()` |
| 4 | `runden` beim Lesen auf 100.000–5.000.000 begrenzt | `lib/tresor.js` → `rundenPruefen()`, benutzt in `entsperren`, `lesen`, `aendern`, `wiederherstellen` |
| 5 | Kennwortregeln: mind. 12 Zeichen, drei Zeichenarten oder 16 Zeichen, Sperrliste, keine Reihen | `lib/tresor.js` → `kennwortPruefen()`, `MIN_LAENGE = 12`; Stärkeanzeige in `ui.js` an dieselbe Regel angepasst |
| 6 | Rücksetzschutz: fortlaufender `stand` im Tresor, gespiegelter Höchststand in `standMax`, Erkennung beim Entsperren | `lib/tresor.js` → `standPruefen()`, `standMerken()` |
| — | `bremse` und `standMax` von der Altdaten-Übernahme ausgenommen | `background.js` → `KEINE_ALTDATEN` |

Die Kryptografie selbst wurde **nicht** angefasst: dieselben Verfahren, dieselbe Rundenzahl, derselbe IV-Mechanismus, dasselbe Sicherungsformat. Bestehende Tresore und Sicherungen bleiben gültig.

## 5. Nachprüfung nach der Härtung

Gleicher Angriff, gleiche Anlage (`angriff/nachher/harness4.mjs`):

| Prüfung | Ergebnis |
|---|---|
| „Passwort ändern" im gesperrten Zustand | 12 von 12 Versuchen: `GESPERRT`, kein Zähler verbraucht |
| „Sicherung einspielen" mit falschem Kennwort | 1. Versuch normal geprüft, ab dem 4. „Zu viele Fehlversuche" |
| Richtiges Altpasswort bei gesperrter Sitzung | abgelehnt (`GESPERRT`), Codes nicht lesbar, Altpasswort gilt weiter |
| Vier Chrome-Neustarts, je ein Fehlversuch | 4. Versuch gebremst — der Zähler überlebt |
| `runden` auf 1.000.000.000 | in 0 ms abgelehnt statt gerechnet |
| `1111111111`, `1111111111111`, `Authenticator`, `nurkleinbuch12` | alle abgelehnt, jeweils mit Begründung |
| Alter Tresorstand zurückgelegt | „Der Tresor ist ein älterer Stand (Zurücksetzen erkannt)" |
| Krypto unverändert | 10 Schreibvorgänge → 10 verschiedene IVs, kein Klartext |
| Prüfstand im echten Chromium | **45 von 45 bestanden** (vorher 36, die 9 neuen dokumentieren die Härtung) |

**Bekannte Grenze (bewusst offen):** Wer `chrome.storage.local` schreiben darf, kann `stand` **und** `standMax` gemeinsam zurückdrehen oder den Zähler `bremse` löschen. Das ist nicht sauber zu verhindern, solange es keinen externen Anker gibt: derselbe Angreifer kann die Tresordatei auch einfach kopieren und offline raten. Die Bremse schützt gegen Durchprobieren über die Oberfläche, nicht gegen jemanden mit Schreibrecht auf den Speicher. Ehrlich benannt, nicht kaschiert.

## 6. Android-APP (APK 1.1.0)

Inhalt der APK: 22 Dateien, `assets/www/lib/tresor.js` mit 12.021 Zeichen — **die gehärtete Fassung** (`MIN_LAENGE = 12`, `standPruefen`, `standMax`, `MAX_RUNDEN`). Die App wurde also nach der Härtung gebaut.

| Nr. | Befund | Bewertung |
|---|---|---|
| A1 | **APK ist mit dem Android-Debug-Zertifikat signiert** (`CN=Android Debug, O=Android`) | 🔴 Auslieferungsfehler. Der Standard-Debug-Schlüssel ist öffentlich bekannt (Alias `androiddebugkey`, Passwort `android`). Jeder kann eine APK mit gleichem Paketnamen und gleicher Signatur bauen; Android nimmt sie als Update desselben Apps an und übernimmt den privaten App-Speicher. Der Tresor bleibt verschlüsselt, aber die Passworteingabe wäre abgreifbar. Vor der Verteilung ein eigenes Release-Zertifikat, danach ist eine Neuinstallation nötig (Signaturwechsel = anderes App). |
| A2 | Kein `INTERNET`-Recht, keine weiteren Berechtigungen im Manifest | 🟢 Stark. Folge: die Verbindungen (MCP/OAuth) sind auf Android nicht nutzbar. |
| A3 | `FLAG_SECURE`, kein Backup, `dataExtractionRules` schließt alle Domänen aus, `usesCleartextTraffic=false`, WebView-Debugging aus | 🟢 Sauber umgesetzt |
| A4 | WebView: eigene Assets nur, alles andere 404, `..` gesperrt, Navigation auf fremde Hosts blockiert, CSP als Header, JS-Brücke mit Längenlimits und escapten Texten | 🟢 Kein Weg von außen in die Brücke erkennbar |
| A5 | Code landet in der Zwischenablage (als vertraulich markiert, nach 60 s geleert) | 🟡 Auf Android unter 10 kann jede App mitlesen. Hinweis, kein Fehler — die Codes gelten ohnehin 30 s. |
| A6 | `Bruecke.version()` meldet fest „1.1.0", Fußzeile ebenso | 🟡 Versionsangabe passt nicht zum gehärteten Inhalt. Reine Kennzeichnung. |

## 7. Apple-/Web-App (PWA)

| Nr. | Befund | Bewertung |
|---|---|---|
| W1 | **Gleicher Origin wie die Verlagsseite.** Der Tresor liegt im `localStorage` dieses Origins, der abgeleitete Schlüssel nur in einer JavaScript-Variablen. Jedes XSS irgendwo auf `verlegerei.de` kann im entsperrten Zustand den Schlüssel abgreifen und damit alle 2FA-Geheimnisse lesen. | 🔴 strukturell. CSP ist strikt (`script-src 'self'`), aber `'self'` ist die ganze Domain. Empfehlung: eigene Subdomain für die Web-App (z. B. `auth.verlegerei.de`), damit Shop-CMS und Tresor nicht im selben Origin liegen. Das ist eine Bauentscheidung, keine Codeänderung. |
| W2 | Abgeleiteter Schlüssel liegt **nicht** in `localStorage`/`sessionStorage`, nur in der Variable `sitzung` | 🟢 Neuladen der Seite sperrt zuverlässig |
| W3 | CSP doppelt gesetzt (Meta-Tag und `.htaccess`), `frame-ancestors 'none'`, `form-action 'none'`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` alles aus | 🟢 Sauber |
| W4 | Service Worker hält 16 eigene Dateien vor, keine Tresordaten, alter Stand wird beim Aktivieren gelöscht | 🟢 Kein Geheimnis im Cache |
| W5 | Nach 60 s im Hintergrund wird gesperrt; überfällige Alarme werden beim Zurückkehren nachgeholt | 🟢 |
| W6 | Bremse und `standMax` liegen auch hier im `localStorage` | 🟡 Gleiche bekannte Grenze wie in Punkt 5. |
| W7 | iPhone: Daten im Safari-Tab und in der Home-Bildschirm-App sind getrennt | 🟡 Korrekt dokumentiert, kann Nutzer verwirren. |

## 8. Zweitblick Hermetic (Security)

Erster Lauf: 1.904 Sekunden, 28.553 Denk-Token, keine verwertbare Ausgabe (nur Denkspur). Zweiter Lauf ohne Denkmodus: 15 Sekunden, 211 Token, fünf Punkte. Drei davon taugen nichts, einer ist die bekannte Grenze:

| Hermetics Punkt | Urteil |
|---|---|
| 1. `kennwortPruefen` prüfe nur die Eingabe, nicht gespeicherte Passwörter | Kein Befund — die Prüfung passiert beim Setzen, das ist der richtige Ort |
| 2. `standPruefen` akzeptiere nur kleinere Stände | **Trifft zu** und ist die in Punkt 5 benannte Grenze |
| 3. Bremse in `chrome.storage.local` bleibe nach Neustart aktiv | Beschreibt die Härtung, ist kein Mangel |
| 4. „beim Lesen wird derselbe IV erwartet" | Falsch — der IV gehört zum gespeicherten Blatt, so ist AES-GCM richtig benutzt |
| 5. `aendern` ohne Transaktionssperren | Kein Befund — Schreibvorgänge laufen bereits über eine Promise-Kette |

Ergebnis: Hermetic ist als Zweitblick brauchbar, aber seine Trefferquote bei Krypto-Aussagen ist schwach. Für die Architekturfragen (A1, W1) kam von ihm nichts — die stammen aus der eigenen Prüfung.

## 9. Was offen bleibt

1. **Release-Zertifikat für Android** (A1) — vor jeder Verteilung.
2. **Eigener Origin für die Web-App** (W1) — die wirksamste einzelne Maßnahme für die Web-Variante.
3. **Versionen angleichen:** `manifest.json`, `Apple-APP/web-app/index.html` (Fußzeile), `Android-APP/bauen.ps1`, beide `INSTALLATION.md` und `Bruecke.version()` melden 1.1.0, das `LIESMICH.md` und der Inhalt sagen 1.2.0. Nur Kennzeichnung, aber bei drei Varianten wird das sonst zur Fehlerquelle.
4. **Bewusste Grenzen:** Rücksetzschutz ohne externen Anker, löschbarer Zähler, Klartext-Codes in der Zwischenablage. Alle drei sind dokumentiert und mit dem Bedrohungsmodell vereinbar.

## 10. Abschluss

Die Angriffsserie ist damit **beendet**. Ergebnis:

- Kein Weg in den Tresor ohne Kennwort — weder in der Erweiterung noch in einer der drei Varianten.
- Sechs Schwachstellen in der Zugangssicherung der Erweiterung gefunden und behoben, mit Vorher-Nachher-Messung belegt.
- Zwei Auslieferungsbefunde in den mobilen Varianten (Debug-Signatur, gemeinsamer Origin) — beide keine Codefehler, beide vor Verteilung zu entscheiden.
- Prüfstand wächst von 36 auf 45 Prüfungen und deckt die Härtung dauerhaft ab.

Weitere Angriffe erst wieder auf Zuruf oder nach einer Änderung am Code.

## 11. Reproduktion

```
scripts/Authenticator Chrome Plugin/
  pruefung/index.html            Prüfstand (45 Prüfungen) — im Browser öffnen
  pruefung/angriff.html          Angriffsseite gegen die Attrappe (Entwicklung)

workdir/hermetic-tests/runde-zwei/
  ANGRIFF-2026-11-24.md          Bericht der ersten Runde
  hermetic-zweitblick.md         Hermetics Ausgabe im Wortlaut
  pruefstand_lauf.py             Prüfstand headless ausführen
  angriff/harness.mjs            Angriff vor der Härtung
  angriff/harness2.mjs           Bremse, Runden, Kosten
  angriff/harness3.mjs           Rollback, Kennwortpolitik, TOTP
  angriff/nachher/harness4.mjs   gleicher Angriff nach der Härtung
```

Aufruf: `node angriff/nachher/harness4.mjs` · `PLAYWRIGHT_BROWSERS_PATH=/opt/data/cache/playwright /opt/data/cache/pwenv/bin/python pruefstand_lauf.py`

---
Carmen
