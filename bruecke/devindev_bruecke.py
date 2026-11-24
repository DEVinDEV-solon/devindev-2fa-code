#!/usr/bin/env python3
"""DEVinDEV Authenticator · Brücke: lokaler MCP-Server (stdio) für Claude Code / Claude Desktop, der an einen MCP-Server mit
OAuth-Anmeldung weiterreicht (Standard: Verlags-MCP der Verlegerei, https://verlegerei.de/mcp).

Warum: Der Konnektor in claude.ai/Claude Desktop registriert sich von Claudes Servern aus; das scheitert bei verlegerei.de.
Die Brücke meldet sich von diesem Rechner aus an (RFC 9728, 8414, 7591, PKCE S256, RFC 8707, RFC 9207), wie die Chrome-Erweiterung.

Aufrufe:
  python devindev_bruecke.py anmelden [--url https://verlegerei.de/mcp]   Freigabe im Browser, Zugang speichern
  python devindev_bruecke.py status                                      Zustand ohne Geheimnisse
  python devindev_bruecke.py abmelden                                    Zugang beim Server widerrufen und löschen
  python devindev_bruecke.py                                             stdio-MCP (so startet ihn Claude)

Sicherheit: Tokens liegen nur mit Windows-DPAPI verschlüsselt (an dieses Windows-Konto gebunden) in
%APPDATA%\\DEVinDEV\\Authenticator\\<name>.zugang. stdout gehört allein dem MCP-Protokoll; Meldungen gehen nach stderr, nie Tokens.
Nur Python-Standardbibliothek.
"""
from __future__ import annotations

import base64
import ctypes
import ctypes.wintypes as wt
import hashlib
import http.server
import json
import msvcrt
import os
import re
import secrets
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

VERSION = "1.0.0"
STANDARD_URL = "https://verlegerei.de/mcp"
PROTOKOLL = "2025-06-18"
ZEIT = 30
ORDNER = Path(os.environ.get("APPDATA", str(Path.home()))) / "DEVinDEV" / "Authenticator"


def meldung(text: str) -> None:
    print(f"[devindev-bruecke] {text}", file=sys.stderr, flush=True)


# ── DPAPI (CryptProtectData), an das Windows-Konto gebunden ──
class _BLOB(ctypes.Structure):
    _fields_ = [("cbData", wt.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]


def _blob(b: bytes) -> _BLOB:
    puffer = ctypes.create_string_buffer(b, len(b))
    return _BLOB(len(b), ctypes.cast(puffer, ctypes.POINTER(ctypes.c_char)))


def _dpapi(daten: bytes, schuetzen: bool) -> bytes:
    crypt32, kernel32 = ctypes.windll.crypt32, ctypes.windll.kernel32
    ein, aus = _blob(daten), _BLOB()
    zusatz = _blob(b"devindev-authenticator-bruecke")
    fn = crypt32.CryptProtectData if schuetzen else crypt32.CryptUnprotectData
    ok = fn(ctypes.byref(ein), "DEVinDEV Bruecke" if schuetzen else None, ctypes.byref(zusatz), None, None, 0x1, ctypes.byref(aus))
    if not ok:
        raise RuntimeError("Windows-DPAPI konnte die Zugangsdatei nicht " + ("verschlüsseln." if schuetzen else "entschlüsseln (anderes Windows-Konto?)."))
    try:
        return ctypes.string_at(aus.pbData, aus.cbData)
    finally:
        kernel32.LocalFree(aus.pbData)


# ── Ablage mit Dateisperre (mehrere Brücken-Prozesse dürfen nicht gleichzeitig erneuern) ──
def _name(url: str) -> str:
    u = urllib.parse.urlsplit(url)
    return re.sub(r"[^a-z0-9.-]+", "_", (u.hostname or "server") + u.path.lower()).strip("_")[:80]


class Ablage:
    def __init__(self, url: str):
        ORDNER.mkdir(parents=True, exist_ok=True)
        self.datei = ORDNER / f"{_name(url)}.zugang"
        self.sperrdatei = ORDNER / f"{_name(url)}.sperre"

    def lesen(self) -> dict | None:
        if not self.datei.exists():
            return None
        return json.loads(_dpapi(self.datei.read_bytes(), False).decode("utf-8"))

    def schreiben(self, d: dict) -> None:
        tmp = self.datei.with_suffix(".tmp")
        tmp.write_bytes(_dpapi(json.dumps(d).encode("utf-8"), True))
        os.replace(tmp, self.datei)

    def loeschen(self) -> None:
        self.datei.unlink(missing_ok=True)

    def sperre(self):
        ablage = self

        class _S:
            def __enter__(self):
                self.f = open(ablage.sperrdatei, "a+b")
                for _ in range(600):
                    try:
                        self.f.seek(0)
                        msvcrt.locking(self.f.fileno(), msvcrt.LK_NBLCK, 1)
                        return self
                    except OSError:
                        time.sleep(0.1)
                raise RuntimeError("Zugangsdatei ist gesperrt (anderer Brücken-Prozess hängt?).")

            def __exit__(self, *a):
                try:
                    self.f.seek(0)
                    msvcrt.locking(self.f.fileno(), msvcrt.LK_UNLCK, 1)
                finally:
                    self.f.close()

        return _S()


# ── HTTP ──
class Antwort:
    def __init__(self, status: int, kopf, body: bytes):
        self.status, self.kopf, self.body = status, kopf, body

    def json(self, was: str) -> dict:
        try:
            d = json.loads(self.body.decode("utf-8") or "null")
        except ValueError:
            d = None
        if not 200 <= self.status < 300:
            grund = (d or {}).get("error_description") or (d or {}).get("error") or self.body[:160].decode("utf-8", "replace")
            raise RuntimeError(f"{was}: HTTP {self.status} – {grund}")
        if not isinstance(d, dict):
            raise RuntimeError(f"{was}: Antwort ist kein JSON-Objekt.")
        return d


class _KeineWeiterleitung(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


_OEFFNER = urllib.request.build_opener(_KeineWeiterleitung)


def anfrage(url: str, methode: str = "GET", kopf: dict | None = None, body: bytes | None = None) -> Antwort:
    pruefe_https(url)
    r = urllib.request.Request(url, data=body, method=methode, headers={"User-Agent": f"DEVinDEV-Bruecke/{VERSION}", **(kopf or {})})
    try:
        with _OEFFNER.open(r, timeout=ZEIT) as a:
            return Antwort(a.status, a.headers, a.read(8_000_000))
    except urllib.error.HTTPError as e:
        return Antwort(e.code, e.headers, e.read(200_000) if e.fp else b"")
    except urllib.error.URLError as e:
        raise RuntimeError(f"Keine Verbindung zu {urllib.parse.urlsplit(url).hostname}: {e.reason}") from None


def pruefe_https(url: str) -> None:
    u = urllib.parse.urlsplit(url)
    lokal = u.hostname in ("localhost", "127.0.0.1", "::1")
    if u.scheme != "https" and not (u.scheme == "http" and lokal):
        raise RuntimeError(f"Nur https erlaubt: {url}")
    if u.username or u.password or u.fragment:
        raise RuntimeError("Adresse mit Benutzer, Kennwort oder Fragment ist nicht erlaubt.")


def b64url(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode("ascii")


# ── Anmeldung ──
def entdecken(mcp_url: str) -> dict:
    pruefe_https(mcp_url)
    probe = anfrage(mcp_url, "POST", {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": PROTOKOLL},
                    json.dumps({"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {"protocolVersion": PROTOKOLL, "capabilities": {},
                                "clientInfo": {"name": "DEVinDEV Bruecke", "version": VERSION}}}).encode())
    if 200 <= probe.status < 300:
        raise RuntimeError("Dieser MCP-Server verlangt keine Anmeldung.")
    m = re.search(r'resource_metadata="([^"]+)"', probe.kopf.get("WWW-Authenticate", "") or "")
    u = urllib.parse.urlsplit(mcp_url)
    herkunft = f"{u.scheme}://{u.netloc}"
    kandidaten = [m.group(1)] if m else [f"{herkunft}/.well-known/oauth-protected-resource{u.path if u.path not in ('', '/') else ''}",
                                         f"{herkunft}/.well-known/oauth-protected-resource"]
    rm = None
    for k in kandidaten:
        a = anfrage(k)
        if a.status == 200:
            rm = a.json("Ressourcen-Beschreibung")
            break
    if not rm or not rm.get("resource") or not rm.get("authorization_servers"):
        raise RuntimeError("Der Server beschreibt keinen Anmeldedienst (RFC 9728).")
    issuer = str(rm["authorization_servers"][0]).rstrip("/")
    iu = urllib.parse.urlsplit(issuer)
    pfad = iu.path if iu.path not in ("", "/") else ""
    asm = None
    for k in (f"{iu.scheme}://{iu.netloc}/.well-known/oauth-authorization-server{pfad}", f"{iu.scheme}://{iu.netloc}/.well-known/openid-configuration{pfad}"):
        a = anfrage(k)
        if a.status == 200:
            asm = a.json("Anmeldedienst")
            break
    if not asm or not asm.get("authorization_endpoint") or not asm.get("token_endpoint"):
        raise RuntimeError("Beschreibung des Anmeldedienstes fehlt (RFC 8414).")
    if asm.get("issuer") and str(asm["issuer"]).rstrip("/") != issuer:
        raise RuntimeError("Anmeldedienst meldet einen anderen Aussteller (issuer).")
    if "S256" not in asm.get("code_challenge_methods_supported", ["S256"]):
        raise RuntimeError("Der Anmeldedienst unterstützt kein PKCE mit S256.")
    for k in ("authorization_endpoint", "token_endpoint", "registration_endpoint", "revocation_endpoint"):
        if asm.get(k):
            pruefe_https(asm[k])
    return {"mcp_url": mcp_url, "resource": rm["resource"], "issuer": issuer, "scope": " ".join(rm.get("scopes_supported") or asm.get("scopes_supported") or []),
            "authorize": asm["authorization_endpoint"], "token": asm["token_endpoint"], "register": asm.get("registration_endpoint", ""),
            "revoke": asm.get("revocation_endpoint", ""), "iss_pflicht": bool(asm.get("authorization_response_iss_parameter_supported"))}


class _Rueckruf(http.server.BaseHTTPRequestHandler):
    ergebnis: dict | None = None
    erwarteter_pfad = "/callback"

    def do_GET(self):
        u = urllib.parse.urlsplit(self.path)
        if u.path != self.erwarteter_pfad:
            self.send_error(404)
            return
        type(self).ergebnis = dict(urllib.parse.parse_qsl(u.query))
        text = "Anmeldung abgeschlossen. Sie können dieses Fenster schließen." if "code" in type(self).ergebnis else "Anmeldung nicht erfolgreich. Details im Fenster der Brücke."
        body = f"<!doctype html><meta charset=utf-8><title>DEVinDEV Brücke</title><body style='font-family:system-ui;background:#070707;color:#f2f2f2;padding:40px'><h2>{text}</h2>".encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def _server_auf(port: int) -> http.server.HTTPServer:
    return http.server.HTTPServer(("127.0.0.1", port), _Rueckruf)


def anmelden(mcp_url: str) -> None:
    info = entdecken(mcp_url)
    ablage = Ablage(mcp_url)
    alt = ablage.lesen() if ablage.datei.exists() else None
    # Port der registrierten Rückleitung weiterverwenden (der Server vergleicht die Adresse exakt), sonst neuen wählen
    port, client_id, redirect = None, None, None
    if alt and alt.get("issuer") == info["issuer"] and alt.get("client_id") and alt.get("redirect"):
        try:
            srv = _server_auf(int(urllib.parse.urlsplit(alt["redirect"]).port))
            port, client_id, redirect = srv.server_port, alt["client_id"], alt["redirect"]
        except OSError:
            pass
    if not client_id:
        srv = _server_auf(0)
        port = srv.server_port
        redirect = f"http://127.0.0.1:{port}/callback"
        if not info["register"]:
            raise RuntimeError("Der Anmeldedienst erlaubt keine Selbst-Registrierung.")
        reg = anfrage(info["register"], "POST", {"Content-Type": "application/json"}, json.dumps({
            "client_name": "DEVinDEV Brücke (Claude, lokal)", "redirect_uris": [redirect], "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"], "token_endpoint_auth_method": "none", **({"scope": info["scope"]} if info["scope"] else {})}).encode()).json("Registrierung")
        client_id = reg["client_id"]
    verifier = b64url(secrets.token_bytes(48))
    state = b64url(secrets.token_bytes(24))
    params = {"response_type": "code", "client_id": client_id, "redirect_uri": redirect,
              "code_challenge": b64url(hashlib.sha256(verifier.encode()).digest()), "code_challenge_method": "S256",
              "state": state, "resource": info["resource"], **({"scope": info["scope"]} if info["scope"] else {})}
    url = info["authorize"] + ("&" if "?" in info["authorize"] else "?") + urllib.parse.urlencode(params)
    _Rueckruf.ergebnis = None
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    print("Der Browser öffnet die Freigabe. Dort anmelden, Verlag und Laufzeit wählen, freigeben.", file=sys.stderr)
    print("Falls sich nichts öffnet, diese Adresse im Browser aufrufen:\n" + url, file=sys.stderr)
    webbrowser.open(url)
    ende = time.time() + 300
    while _Rueckruf.ergebnis is None and time.time() < ende:
        time.sleep(0.2)
    srv.shutdown()
    p = _Rueckruf.ergebnis
    if p is None:
        raise RuntimeError("Keine Antwort innerhalb von 5 Minuten.")
    if p.get("state") != state:
        raise RuntimeError("Antwort gehört nicht zu dieser Anmeldung (state).")
    if p.get("iss") and p["iss"].rstrip("/") != info["issuer"]:
        raise RuntimeError("Antwort von einem anderen Anmeldedienst (iss).")
    if info["iss_pflicht"] and not p.get("iss"):
        raise RuntimeError("Antwort ohne Aussteller (iss).")
    if p.get("error"):
        raise RuntimeError(f"Anmeldung abgelehnt: {p.get('error_description') or p['error']}")
    tok = _token(info, {"grant_type": "authorization_code", "code": p.get("code", ""), "code_verifier": verifier,
                        "redirect_uri": redirect, "client_id": client_id, "resource": info["resource"]})
    with ablage.sperre():
        ablage.schreiben({**info, "client_id": client_id, "redirect": redirect, **tok, "seit": time.strftime("%Y-%m-%dT%H:%M:%S")})
    print(f"Verbunden mit {info['mcp_url']} (Rechte: {tok.get('scope') or info['scope'] or '–'}).", file=sys.stderr)


def _token(info: dict, felder: dict) -> dict:
    d = anfrage(info["token"], "POST", {"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"},
                urllib.parse.urlencode(felder).encode()).json("Token")
    if not d.get("access_token") or str(d.get("token_type", "")).lower() != "bearer":
        raise RuntimeError("Token-Antwort unvollständig.")
    return {"zugang": d["access_token"], "zugang_bis": time.time() + max(30, int(d.get("expires_in") or 3600)),
            "erneuern": d.get("refresh_token") or felder.get("refresh_token", ""), "scope": d.get("scope", "")}


def zugang(ablage: Ablage, erzwingen: bool = False) -> dict:
    """Gültigen Zugang liefern; Erneuerung unter Dateisperre, danach neu lesen (ein anderer Prozess war evtl. schneller)."""
    d = ablage.lesen()
    if not d:
        raise PermissionError("Nicht angemeldet.")
    if not erzwingen and d.get("zugang") and d.get("zugang_bis", 0) - time.time() > 60:
        return d
    with ablage.sperre():
        d = ablage.lesen() or {}
        if not erzwingen and d.get("zugang") and d.get("zugang_bis", 0) - time.time() > 60:
            return d
        if not d.get("erneuern"):
            raise PermissionError("Zugang abgelaufen.")
        try:
            tok = _token(d, {"grant_type": "refresh_token", "refresh_token": d["erneuern"], "client_id": d["client_id"], "resource": d["resource"]})
        except RuntimeError as e:
            d.update({"zugang": "", "erneuern": "", "fehler": str(e)})
            ablage.schreiben(d)
            raise PermissionError(f"Erneuerung fehlgeschlagen: {e}") from None
        d.update(tok)
        d.pop("fehler", None)
        ablage.schreiben(d)
        return d


def abmelden(mcp_url: str) -> None:
    ablage = Ablage(mcp_url)
    d = ablage.lesen()
    if not d:
        print("Keine Anmeldung gespeichert.", file=sys.stderr)
        return
    if d.get("revoke") and (d.get("erneuern") or d.get("zugang")):
        a = anfrage(d["revoke"], "POST", {"Content-Type": "application/x-www-form-urlencoded"},
                    urllib.parse.urlencode({"token": d.get("erneuern") or d["zugang"], "client_id": d["client_id"]}).encode())
        print("Zugang beim Server widerrufen." if a.status == 200 else f"Widerruf: HTTP {a.status} (lokal trotzdem gelöscht).", file=sys.stderr)
    ablage.loeschen()
    print("Lokale Zugangsdatei gelöscht.", file=sys.stderr)


def status(mcp_url: str) -> None:
    d = Ablage(mcp_url).lesen()
    if not d:
        print(f"{mcp_url}: nicht angemeldet. → BRUECKE-ANMELDEN.bat")
        return
    rest = int(d.get("zugang_bis", 0) - time.time())
    print(f"{mcp_url}: angemeldet seit {d.get('seit', '?')}, Rechte: {d.get('scope') or d.get('scope', '–')}, "
          f"Zugang {'gültig noch ' + str(rest // 60) + ' min' if rest > 0 else 'wird beim nächsten Aufruf erneuert'}"
          f"{', Erneuerung möglich' if d.get('erneuern') else ', NEU ANMELDEN nötig'}"
          f"{' · letzter Fehler: ' + d['fehler'] if d.get('fehler') else ''}")


# ── stdio-MCP: jede Zeile von Claude weiterreichen ──
def _ausgeben(nachricht) -> None:
    sys.stdout.write(json.dumps(nachricht, ensure_ascii=False, separators=(",", ":")) + "\n")
    sys.stdout.flush()


def _fehler(id_, text: str, code: int = -32001) -> None:
    if id_ is not None:
        _ausgeben({"jsonrpc": "2.0", "id": id_, "error": {"code": code, "message": text}})


def bedienen(mcp_url: str) -> None:
    ablage = Ablage(mcp_url)
    sitzung: str | None = None
    meldung(f"Brücke {VERSION} bereit für {mcp_url}")
    for zeile in sys.stdin:
        zeile = zeile.strip()
        if not zeile:
            continue
        try:
            nachricht = json.loads(zeile)
        except ValueError:
            _ausgeben({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}})
            continue
        id_ = nachricht.get("id") if isinstance(nachricht, dict) else None
        try:
            for versuch in (0, 1):
                d = zugang(ablage, erzwingen=versuch == 1)
                kopf = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream",
                        "MCP-Protocol-Version": PROTOKOLL, "Authorization": f"Bearer {d['zugang']}"}
                if sitzung:
                    kopf["Mcp-Session-Id"] = sitzung
                a = anfrage(mcp_url, "POST", kopf, zeile.encode("utf-8"))
                if a.status == 401 and versuch == 0:
                    continue
                break
            if a.status == 404 and sitzung:
                sitzung = None   # Sitzung beim Server abgelaufen: Claude startet bei Bedarf neu
            if a.kopf.get("Mcp-Session-Id"):
                sitzung = a.kopf.get("Mcp-Session-Id")
            if a.status in (202, 204):
                continue
            if a.status == 401:
                raise PermissionError("Zugang vom Server abgewiesen.")
            if not 200 <= a.status < 300:
                _fehler(id_, f"MCP-Server: HTTP {a.status} – {a.body[:200].decode('utf-8', 'replace')}", -32603)
                continue
            if "text/event-stream" in (a.kopf.get("Content-Type") or ""):
                for block in re.split(r"\r?\n\r?\n", a.body.decode("utf-8", "replace")):
                    daten = "\n".join(z[5:].lstrip() for z in block.splitlines() if z.startswith("data:"))
                    if daten:
                        try:
                            _ausgeben(json.loads(daten))
                        except ValueError:
                            meldung("SSE-Block ohne JSON übersprungen")
            elif a.body.strip():
                _ausgeben(json.loads(a.body.decode("utf-8")))
        except PermissionError as e:
            meldung(str(e))
            _fehler(id_, f"DEVinDEV Brücke: {e} Bitte BRUECKE-ANMELDEN.bat ausführen (Ordner Authenticator Chrome Plugin).")
        except (RuntimeError, ValueError) as e:
            meldung(str(e))
            _fehler(id_, f"DEVinDEV Brücke: {e}", -32603)


def main(argv: list[str]) -> int:
    url = os.environ.get("DEVINDEV_MCP_URL") or STANDARD_URL   # --url hat Vorrang vor der Umgebungsvariablen
    if "--url" in argv:
        i = argv.index("--url")
        url = argv[i + 1] if i + 1 < len(argv) else ""
        del argv[i:i + 2]
    befehl = argv[0] if argv else "bedienen"
    try:
        if befehl == "anmelden":
            anmelden(url)
        elif befehl == "abmelden":
            abmelden(url)
        elif befehl == "status":
            status(url)
        elif befehl == "bedienen":
            if os.name != "nt":
                raise RuntimeError("Die Brücke nutzt Windows-DPAPI und läuft nur unter Windows.")
            bedienen(url)
        else:
            print(__doc__, file=sys.stderr)
            return 2
    except (RuntimeError, PermissionError) as e:
        print(f"Fehler: {e}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", newline="\n")
        sys.stdin.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1:]))
