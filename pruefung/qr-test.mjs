// DEVinDEV Authenticator · Prüfstand QR-Scanner: Ende-zu-Ende in Chrome ohne Fenster.
// Steuerung über --remote-debugging-pipe (nichts lauscht im Netz), Testseiten nur auf 127.0.0.1, Profil wird danach gelöscht.
// Prüft:
//   1. Chrome-Popup „QR-Code auf dieser Seite lesen“ mit echtem Bildschirmfoto eines Tabs (gültig, fremder QR, kein QR, Sammel-Export)
//   2. Web-App: Kamera (Chromes Test-Kamera spielt ein Bild mit QR-Code ab), Kamera aus nach Treffer und nach „Abbrechen“,
//      „Foto oder Screenshot“ mit fremdem, Sammel-Export- und gültigem QR-Code
//   3. Android-Oberfläche: Kamera, kein Knopf „Foto oder Screenshot“
// Außerdem die Update-Hinweise: Chrome (version.json abgefangen), Web-App (echter Wechsel des Service Workers),
// Android-Knopf „Download-Seite öffnen“ (Java-Schnittstelle nachgestellt) und die Rückmeldung der Share-Seite.
// Vorher Apple-APP\bauen.ps1 und Android-APP\bauen.ps1 einmal laufen lassen.
//   node pruefung/qr-test.mjs            (--live: Web-App-Teil gegen https://auth.verlegerei.de/, nur Wegwerfprofil)
import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { qrMatrix, qrRgba } from './qr-erzeugen.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.resolve(HIER, '..');
const CHROME = process.env.CHROME_PFAD || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const KENNWORT = 'Test-' + crypto.randomBytes(9).toString('base64url');
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const schluessel = () => Array.from(crypto.randomBytes(20), (b) => B32[b & 31]).join('');
const URI_SEITE = `otpauth://totp/Seitentest:seite%40example.com?secret=${schluessel()}&issuer=Seitentest`;
const URI_KAMERA = `otpauth://totp/Kameratest:kamera%40example.com?secret=${schluessel()}&issuer=Kameratest`;
const URI_FOTO = `otpauth://totp/Fototest:foto%40example.com?secret=${schluessel()}&issuer=Fototest`;
const FREMD = 'https://example.com/';
const MIGRATION = 'otpauth-migration://offline?data=CjEKCkhlbGxvId6tvu8SBGRlbW8aBERlbW8gASgBMAIQARgBIAA%3D';

for (const p of [path.join(PLUGIN, 'Apple-APP', 'web-app', 'index.html'), path.join(PLUGIN, 'Android-APP', 'build', 'assets', 'www', 'index.html')]) {
  if (!fs.existsSync(p)) { console.error(`[ERR] fehlt: ${p} (zuerst bauen)`); process.exit(1); }
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-qr-'));

// ── Bilder: PNG und Y4M (Test-Kamera) aus der QR-Matrix ──
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png({ daten, breite, hoehe }) {
  const roh = Buffer.alloc((breite * 4 + 1) * hoehe);
  for (let y = 0; y < hoehe; y++) Buffer.from(daten.buffer, y * breite * 4, breite * 4).copy(roh, y * (breite * 4 + 1) + 1);
  const stueck = (typ, inhalt) => {
    const l = Buffer.alloc(4); l.writeUInt32BE(inhalt.length);
    const t = Buffer.concat([Buffer.from(typ), inhalt]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc32(t));
    return Buffer.concat([l, t, c]);
  };
  const kopf = Buffer.alloc(13); kopf.writeUInt32BE(breite, 0); kopf.writeUInt32BE(hoehe, 4); kopf[8] = 8; kopf[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), stueck('IHDR', kopf), stueck('IDAT', zlib.deflateSync(roh)), stueck('IEND', Buffer.alloc(0))]);
}
const qrPng = (text, modul = 8) => png(qrRgba(qrMatrix(text), modul));
function y4m(text, w = 640, h = 480) {
  const m = qrMatrix(text), n = m.length, modul = Math.floor(330 / (n + 8)), seite = (n + 8) * modul;
  const ox = Math.floor((w - seite) / 2), oy = Math.floor((h - seite) / 2);
  const Y = Buffer.alloc(w * h, 90); // grauer Hintergrund wie ein Raum
  for (let y = 0; y < seite; y++) for (let x = 0; x < seite; x++) {
    const mx = Math.floor(x / modul) - 4, my = Math.floor(y / modul) - 4;
    Y[(oy + y) * w + ox + x] = mx >= 0 && my >= 0 && mx < n && my < n && m[my][mx] ? 20 : 235;
  }
  const UV = Buffer.alloc((w / 2) * (h / 2) * 2, 128);
  const bild = Buffer.concat([Buffer.from('FRAME\n'), Y, UV]);
  return Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F10:1 Ip A1:1 C420jpeg\n`), bild, bild]);
}
const KAMERA = path.join(tmp, 'kamera.y4m');
const ALT_PW = 'Kurz2026xy'; // 10 Zeichen: unter 1.1.0 erlaubt, heute zu kurz für ein neues Passwort
async function alteSicherung() {
  const salz = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const basis = await crypto.webcrypto.subtle.importKey('raw', new TextEncoder().encode(ALT_PW), 'PBKDF2', false, ['deriveBits']);
  const roh = await crypto.webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: 600000 }, basis, 256);
  const k = await crypto.webcrypto.subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt']);
  const inhalt = { v: 1, codes: [{ id: crypto.randomUUID(), name: 'alt@example.com', aussteller: 'Alt-Dienst', geheimnis: schluessel(), stellen: 6, periode: 30, algorithmus: 'SHA1', angelegt: '2026-11-24T08:00:00.000Z' }], verbindungen: [], einstellungen: { sperreMinuten: 15 } };
  const c = await crypto.webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(inhalt)));
  const datei = { art: 'devindev-authenticator-sicherung', v: 1, erstellt: '2026-11-24T08:00:00.000Z', tresor: { v: 1, salz: salz.toString('base64'), runden: 600000, iv: iv.toString('base64'), daten: Buffer.from(c).toString('base64') } };
  fs.writeFileSync(path.join(tmp, 'alt-sicherung.json'), JSON.stringify(datei));
}
await alteSicherung();
fs.writeFileSync(KAMERA, y4m(URI_KAMERA));
const FOTOS = { fremd: FREMD, migration: MIGRATION, gueltig: URI_FOTO };
for (const [n, t] of Object.entries(FOTOS)) fs.writeFileSync(path.join(tmp, `${n}.png`), qrPng(t, 10));

// ── Testserver nur auf 127.0.0.1: Plugin-Ordner + Testseiten mit QR-Code ──
const SEITEN = { gueltig: URI_SEITE, fremd: FREMD, migration: MIGRATION };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
let swZusatz = '';
const server = http.createServer((q, a) => {
  const u = new URL(q.url, 'http://127.0.0.1');
  const m = u.pathname.match(/^\/qr-seite\/(\w+)(\.png)?$/);
  if (m && (m[1] in SEITEN || m[1] === 'leer')) {
    if (m[2]) { a.writeHead(200, { 'content-type': 'image/png' }); return a.end(qrPng(SEITEN[m[1]], 6)); }
    a.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return a.end(`<!doctype html><meta charset="utf-8"><title>2FA einrichten</title><body style="font:16px system-ui;margin:40px">
      <h1>Zwei-Faktor-Anmeldung einrichten</h1><p>Scannen Sie diesen QR-Code mit Ihrer Authenticator-App.</p>
      ${m[1] === 'leer' ? '<p>(hier ist kein QR-Code)</p>' : `<img src="/qr-seite/${m[1]}.png" alt="QR-Code">`}</body>`);
  }
  if (u.pathname === '/Apple-APP/web-app/sw.js' && swZusatz) {
    a.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-store' });
    return a.end(fs.readFileSync(path.join(PLUGIN, 'Apple-APP', 'web-app', 'sw.js'), 'utf8') + `\n// Test ${swZusatz}\n`);
  }
  const datei = path.join(PLUGIN, decodeURIComponent(u.pathname));
  if (!datei.startsWith(PLUGIN + path.sep) || !fs.existsSync(datei) || !fs.statSync(datei).isFile()) { a.writeHead(404); return a.end(); }
  a.writeHead(200, { 'content-type': MIME[path.extname(datei)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(datei).pipe(a);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const PORT = server.address().port;

// Erweiterung als Kopie, nur für den Test mit <all_urls>: das Popup lässt sich ohne Fenster nicht über das Symbol öffnen,
// deshalb gibt es kein activeTab. Der Code der Erweiterung bleibt unverändert.
const ERW = path.join(tmp, 'erweiterung');
fs.cpSync(PLUGIN, ERW, { recursive: true, filter: (q) => !/[\\/](Android-APP|Apple-APP|Share-Webseite|share|bruecke|pruefung|\.github|\.git)([\\/]|$)/.test(q.slice(PLUGIN.length)) });
const man = JSON.parse(fs.readFileSync(path.join(ERW, 'manifest.json'), 'utf8'));
if (!man.permissions.includes('activeTab')) throw new Error('manifest.json: activeTab fehlt');
man.host_permissions = [...man.host_permissions, '<all_urls>'];
fs.writeFileSync(path.join(ERW, 'manifest.json'), JSON.stringify(man, null, 2));

const profil = path.join(tmp, 'profil');
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
  `--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check', '--disable-sync', '--lang=de-DE',
  '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${KAMERA}`, '--use-fake-ui-for-media-stream', 'about:blank'],
{ stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
let nr = 0;
const offen = new Map();
const dec = new StringDecoder('utf8');
let puffer = '';
chrome.stdio[4].on('data', (d) => {
  puffer += dec.write(d);
  let i;
  while ((i = puffer.indexOf('\0')) >= 0) {
    const m = JSON.parse(puffer.slice(0, i));
    puffer = puffer.slice(i + 1);
    if (m.id && offen.has(m.id)) { const w = offen.get(m.id); offen.delete(m.id); m.error ? w.nein(new Error(m.error.message)) : w.ja(m.result); }
    else if (m.method) for (const h of ereignisse) h(m);
  }
});
const ereignisse = [];
const senden = (method, params = {}, sessionId) => {
  const id = ++nr;
  chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
  return new Promise((ja, nein) => offen.set(id, { ja, nein }));
};
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

const HELFER = `
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const bis = async (f, t = 20000) => { const e = Date.now() + t; while (Date.now() < e) { const v = f(); if (v) return v; await warte(100); } throw new Error('Zeitüberschreitung: ' + f); };
  const setze = (i, v) => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
  const knopf = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
  const meldung = () => { const m = document.querySelector('#meldung'); return m && !m.hidden ? m.className + ' | ' + m.textContent : ''; };
  const uri = () => document.querySelector('input[aria-label="otpauth-Adresse"]');`;
const ANMELDEN = `
  const pw = await bis(() => { const f = document.querySelectorAll('.schloss input[type=password]'); return f.length >= 2 && f; });
  setze(pw[0], ${JSON.stringify(KENNWORT)}); setze(pw[1], ${JSON.stringify(KENNWORT)});
  document.querySelector('.schloss input[type=checkbox]').click();
  document.querySelector('.schloss button[type=submit]').click();
  await bis(() => !document.querySelector('#reiter').hidden, 60000);
  document.querySelector('button[title="Code hinzufügen"]').click();
  await bis(() => uri());`;
// Kamera beobachten: jeder Strom wird gemerkt, damit sich prüfen lässt, ob er wieder beendet ist
const KAMERA_SPION = `(() => { const md = navigator.mediaDevices; if (!md) return; const o = md.getUserMedia.bind(md); window.__stroeme = [];
  md.getUserMedia = async (c) => { if (window.__keineKamera) throw new DOMException(window.__keineKamera, window.__keineKamera);
    let s;
    if (window.__leerBild) { const k = document.createElement('canvas'); k.width = 320; k.height = 240; k.getContext('2d').fillRect(0, 0, 320, 240); s = k.captureStream(5); }
    else s = await o(c);
    window.__stroeme.push(s); return s; }; })();`;

async function seite(url, { w = 400, h = 700, mobil = false, vorher = '', fenster = false, versionJson = null } = {}) {
  const { targetId } = await senden('Target.createTarget', { url: 'about:blank', newWindow: fenster });
  const { sessionId } = await senden('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => senden(m, p, sessionId);
  await s('Page.enable');
  await s('Runtime.enable');
  await s('DOM.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: mobil });
  if (vorher) await s('Page.addScriptToEvaluateOnNewDocument', { source: vorher });
  const abfragen = { n: 0 };
  if (versionJson) {
    // Update-Quelle der Erweiterung (verlegerei.de) im Test beantworten, nichts geht ins Netz
    ereignisse.push((m) => {
      if (m.method !== 'Fetch.requestPaused' || m.sessionId !== sessionId) return;
      abfragen.n++;
      abfragen.cookie = Object.keys(m.params.request.headers || {}).some((k) => k.toLowerCase() === 'cookie');
      const body = Buffer.from(versionJson()).toString('base64');
      senden('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body }, sessionId);
    });
    await s('Fetch.enable', { patterns: [{ urlPattern: 'https://verlegerei.de/assets/app/authenticator-version.json*' }] });
  }
  const js = async (ausdruck) => {
    const r = await s('Runtime.evaluate', { expression: `(async () => { ${HELFER}; ${ausdruck} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await s('Page.navigate', { url });
  await warte(500);
  await js('await bis(() => document.readyState === "complete" && document.querySelector("#inhalt")?.childElementCount);');
  return { s, js, abfragen, zu: () => senden('Target.closeTarget', { targetId }) };
}

let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${ok || !info ? '' : ` → ${info}`}`); if (!ok) fehler++; };

try {
  await warte(1200);
  // ── 1. Chrome-Popup ──
  console.log('Chrome-Erweiterung (Popup)');
  const { id } = await senden('Extensions.loadUnpacked', { path: ERW });
  const tab = await senden('Target.createTarget', { url: `http://127.0.0.1:${PORT}/qr-seite/gueltig`, newWindow: true });
  const { sessionId: tabS } = await senden('Target.attachToTarget', { targetId: tab.targetId, flatten: true });
  await senden('Page.enable', {}, tabS);
  const tabLaden = async (n) => { await senden('Page.navigate', { url: `http://127.0.0.1:${PORT}/qr-seite/${n}` }, tabS); await warte(900); };
  await warte(900);
  // Ohne Fenster kein Klick aufs Symbol: der Test lenkt die Aufnahme auf das Fenster mit der Testseite um.
  const UMLEITUNG = `(() => { if (!globalThis.chrome?.tabs) return; const o = chrome.tabs.captureVisibleTab.bind(chrome.tabs);
    chrome.tabs.captureVisibleTab = async (a, b) => { const [t] = await chrome.tabs.query({ url: 'http://127.0.0.1/qr-seite/*' });
      return o(t.windowId, typeof a === 'object' ? a : b); }; })();`;
  const popup = await seite(`chrome-extension://${id}/popup.html`, { w: 400, h: 600, vorher: UMLEITUNG, fenster: true });
  await popup.js(ANMELDEN);
  if (process.argv.includes('--live')) {
    // echte Update-Abfrage der Erweiterung bei verlegerei.de (beim Öffnen des Popups ausgelöst)
    const u = await popup.js(`for (let i = 0; i < 150; i++) { const { updatePruefung: x } = await chrome.storage.local.get('updatePruefung'); if (x) return x; await warte(100); } return null;`);
    pruefe('Live: Erweiterung liest authenticator-version.json von verlegerei.de', /^\d+\.\d+\.\d+$/.test(u?.neu || '') && u.geprueft > 0, JSON.stringify(u));
  }
  pruefe('Popup: Knopf „QR-Code auf dieser Seite lesen“ da, kein Kamera-Knopf', await popup.js(`return !!knopf('QR-Code auf dieser Seite lesen') && !knopf('QR-Code scannen');`));
  const lesen = (n) => popup.js(`uri().value = ''; knopf('QR-Code auf dieser Seite lesen').click();
    await bis(() => knopf('QR-Code auf dieser Seite lesen') && (uri().value || meldung()), 20000); return { uri: uri().value, meldung: meldung() };`);
  if (process.argv.includes('--debug')) {
    const d = await popup.js(`const t = await chrome.tabs.query({}); const u = await chrome.tabs.captureVisibleTab({ format: 'png' });
      const bin = atob(u.slice(u.indexOf(',') + 1)); const by = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) by[i] = bin.charCodeAt(i);
      const bm = await createImageBitmap(new Blob([by], { type: 'image/png' }));
      return { tabs: t.map((x) => [x.url, x.windowId, x.active, x.width, x.height]), w: bm.width, h: bm.height, u };`);
    fs.writeFileSync(path.join(os.tmpdir(), 'qr-debug.png'), Buffer.from(d.u.split(',')[1], 'base64'));
    console.log(JSON.stringify({ ...d, u: undefined }));
  }
  let r = await lesen('gueltig');
  pruefe('Popup: gültiger QR übernommen', r.uri === URI_SEITE, JSON.stringify(r));
  pruefe('Popup: Felder Aussteller/Konto gefüllt', await popup.js(`return document.querySelector('input[aria-label="Aussteller"]').value === 'Seitentest' && document.querySelector('input[aria-label="Konto"]').value === 'seite@example.com';`));
  pruefe('Popup: Meldung „QR-Code erkannt“', /QR-Code erkannt: Seitentest/.test(r.meldung), r.meldung);
  const gespeichert = await popup.js(`knopf('Speichern').click(); await bis(() => /gespeichert/.test(meldung())); await warte(400);
    return [...document.querySelectorAll('ul.codes .wer strong')].some((e) => e.textContent.includes('Seitentest'));`);
  pruefe('Popup: Code gespeichert und in der Liste', gespeichert);
  await popup.js(`if (!uri()) { document.querySelector('button[title="Code hinzufügen"]').click(); await bis(() => uri()); }`);
  for (const [n, muster] of [['fremd', /keine 2FA-Adresse/], ['migration', /Sammel-Export/], ['leer', /Kein QR-Code im sichtbaren Teil/]]) {
    await tabLaden(n);
    r = await lesen(n);
    pruefe(`Popup: ${n} → Hinweis, nichts übernommen`, !r.uri && muster.test(r.meldung) && r.meldung.includes('fehler'), JSON.stringify(r));
    pruefe(`Popup: ${n} → Inhalt fremder QR-Codes nicht angezeigt`, !r.meldung.includes('example.com') && !r.meldung.includes('CjEK'));
  }
  await popup.zu();
  await senden('Target.closeTarget', { targetId: tab.targetId });
  const voll = await seite(`chrome-extension://${id}/app.html#codes`, { w: 800, h: 600 });
  pruefe('Volle Seite: Tipp statt Knopf', await voll.js(`document.querySelector('button[title="Code hinzufügen"]').click(); await bis(() => uri());
    return !knopf('QR-Code auf dieser Seite lesen') && [...document.querySelectorAll('p.leise')].some((p) => p.textContent.includes('QR-Code auf dieser Seite lesen'));`));
  await voll.zu();

  // ── Update-Hinweis Chrome ──
  let antwort = '{"chrome":"9.9.9","android":"9.9.9"}';
  const upd = await seite(`chrome-extension://${id}/popup.html`, { w: 400, h: 600, fenster: true, versionJson: () => antwort });
  await upd.js(`await chrome.storage.local.remove('updatePruefung');`);
  await upd.s('Page.reload');
  await warte(600);
  r = await upd.js(`const p = await bis(() => document.querySelector('#update'), 10000); return p.textContent;`);
  pruefe('Chrome: beim Öffnen „Version 9.9.9 ist verfügbar“', /Version 9\.9\.9 ist verfügbar/.test(r), r);
  pruefe('Chrome: Abfrage ohne Cookies', upd.abfragen.n >= 1 && !upd.abfragen.cookie, JSON.stringify(upd.abfragen));
  const vorher = (await senden('Target.getTargets')).targetInfos.map((t) => t.targetId);
  await upd.js(`[...document.querySelectorAll('#update button')].find((b) => b.textContent === 'Herunterladen').click(); await warte(800);`);
  const neuTab = (await senden('Target.getTargets')).targetInfos.find((t) => !vorher.includes(t.targetId) && t.type === 'page');
  pruefe('Chrome: „Herunterladen“ öffnet die Download-Seite mit Version', neuTab?.url === 'https://auth.verlegerei.de/share/?chrome=1.2.2#chrome', neuTab?.url);
  if (neuTab) await senden('Target.closeTarget', { targetId: neuTab.targetId });
  const n1 = upd.abfragen.n;
  await upd.js(`document.querySelector('#update button[aria-label="Hinweis ausblenden"]').click(); await warte(200);`);
  await upd.s('Page.reload');
  await warte(1200);
  r = await upd.js(`await bis(() => document.querySelector('#inhalt')?.childElementCount); await warte(500); return { leiste: !!document.querySelector('#update') };`);
  pruefe('Chrome: ausgeblendet bleibt aus, keine neue Abfrage am selben Tag', !r.leiste && upd.abfragen.n === n1, JSON.stringify({ ...r, n: upd.abfragen.n, n1 }));
  antwort = '{"chrome":"1.2.2","android":"1.2.2"}';
  r = await upd.js(`document.querySelector('#reiter button[data-reiter=einstellungen]').click();
    const k = await bis(() => [...document.querySelectorAll('.karte')].find((x) => x.querySelector('h3')?.textContent === 'Updates'));
    const text = k.querySelector('p').textContent; k.querySelector('button').click();
    await bis(() => /aktuell/.test(meldung())); return { text, m: meldung(), leiste: !!document.querySelector('#update') };`);
  pruefe('Chrome: Karte „Updates“ mit installierter Version, „Jetzt prüfen“ → aktuell', /Installiert: Version 1\.2\.2/.test(r.text) && /Version 1\.2\.2 ist aktuell/.test(r.m) && !r.leiste, JSON.stringify(r));
  antwort = '<html>kaputt';
  r = await upd.js(`const k = [...document.querySelectorAll('.karte')].find((x) => x.querySelector('h3')?.textContent === 'Updates');
    k.querySelector('button').click(); await bis(() => /fehler/.test(meldung())); return meldung();`);
  pruefe('Chrome: kaputte Antwort → Fehlermeldung statt Absturz', /Keine Verbindung/.test(r), r);
  await upd.zu();

  // ── 2. Web-App ──
  console.log('Web-App (iPhone/iPad)');
  // --live: die Web-App von https://auth.verlegerei.de/ (mit den echten Server-Kopfzeilen wie CSP und Permissions-Policy)
  const pwa = await seite(process.argv.includes('--live') ? 'https://auth.verlegerei.de/' : `http://127.0.0.1:${PORT}/Apple-APP/web-app/index.html`, { w: 390, h: 844, mobil: true, vorher: KAMERA_SPION });
  await pwa.js(ANMELDEN);
  r = await pwa.js(`knopf('QR-Code scannen').click(); await bis(() => document.querySelector('dialog.scanner[open]'));
    const foto = [...document.querySelectorAll('dialog.scanner button')].some((b) => b.textContent.includes('Foto oder Screenshot'));
    await bis(() => uri().value, 20000); await warte(200);
    return { uri: uri().value, foto, offen: !!document.querySelector('dialog.scanner'), stroeme: window.__stroeme.length,
      aus: window.__stroeme.every((s) => s.getTracks().every((t) => t.readyState === 'ended')),
      ton: window.__stroeme.some((s) => s.getAudioTracks().length), meldung: meldung() };`);
  pruefe('Web-App: Kamera liest QR-Code', r.uri === URI_KAMERA, JSON.stringify(r));
  pruefe('Web-App: Knopf „Foto oder Screenshot“ im Scanner', r.foto);
  pruefe('Web-App: Scanner zu, Kamera aus, kein Mikrofon', !r.offen && r.stroeme === 1 && r.aus && !r.ton, JSON.stringify(r));
  pruefe('Web-App: Meldung „QR-Code erkannt“', /QR-Code erkannt: Kameratest/.test(r.meldung), r.meldung);
  await pwa.js(`window.__leerBild = true; knopf('QR-Code scannen').click(); await bis(() => window.__stroeme.length === 2); await warte(600);`);
  if (process.argv.includes('--debug')) {
    const bild = await pwa.s('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(os.tmpdir(), 'qr-scanner.png'), Buffer.from(bild.data, 'base64'));
  }
  r = await pwa.js(`knopf('Abbrechen').click(); await warte(300);
    return { offen: !!document.querySelector('dialog.scanner'), aus: window.__stroeme[1].getTracks().every((t) => t.readyState === 'ended') };`);
  pruefe('Web-App: „Abbrechen“ schließt und beendet die Kamera', !r.offen && r.aus, JSON.stringify(r));
  r = await pwa.js(`knopf('QR-Code scannen').click(); await bis(() => window.__stroeme.length === 3); await warte(400);
    document.querySelector('#sperren').click(); await bis(() => document.querySelector('.schloss input[type=password]')); await warte(200);
    return { offen: !!document.querySelector('dialog.scanner'), aus: window.__stroeme[2].getTracks().every((t) => t.readyState === 'ended') };`);
  pruefe('Web-App: Sperren schließt den Scanner und beendet die Kamera', !r.offen && r.aus, JSON.stringify(r));
  await pwa.js(`const p = await bis(() => document.querySelector('.schloss input[type=password]')); setze(p, ${JSON.stringify(KENNWORT)});
    document.querySelector('.schloss button[type=submit]').click(); await bis(() => !document.querySelector('#reiter').hidden, 60000);
    if (!uri()) { document.querySelector('button[title="Code hinzufügen"]').click(); await bis(() => uri()); }`);
  // Fehlerwege der Kamera (nachgestellt), danach Foto oder Screenshot ohne Kamera, damit die Test-Kamera nicht dazwischenfunkt
  const ohneKamera = (grund) => pwa.js(`window.__keineKamera = ${JSON.stringify(grund)}; knopf('QR-Code scannen').click();
    const h = await bis(() => document.querySelector('dialog.scanner p.fehlertext')); const t = h.textContent;
    return { t, foto: !!document.querySelector('dialog.scanner input[type=file]') };`);
  r = await ohneKamera('NotAllowedError');
  pruefe('Web-App: Kamera verweigert → Hinweis auf Freigabe', /nicht erlaubt/.test(r.t), r.t);
  await pwa.js(`knopf('Abbrechen').click(); await warte(200);`);
  r = await ohneKamera('NotFoundError');
  pruefe('Web-App: keine Kamera → Hinweis, Foto bleibt möglich', /Keine Kamera gefunden/.test(r.t) && r.foto, JSON.stringify(r));
  const foto = async (n) => {
    await pwa.js(`uri().value = ''; const h = document.querySelector('dialog.scanner p[role=status]'); h.textContent = ''; h.className = 'leise';`);
    const { root } = await pwa.s('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId } = await pwa.s('DOM.querySelector', { nodeId: root.nodeId, selector: 'dialog.scanner input[type=file]' });
    await pwa.s('DOM.setFileInputFiles', { nodeId, files: [path.join(tmp, `${n}.png`)] });
    return pwa.js(`await bis(() => uri().value || document.querySelector('dialog.scanner p.fehlertext')?.textContent, 15000); await warte(200);
      return { uri: uri().value, offen: !!document.querySelector('dialog.scanner'), hinweis: document.querySelector('dialog.scanner p[role=status]')?.textContent || '' };`);
  };
  r = await foto('fremd');
  pruefe('Foto: fremder QR → Hinweis, Scanner bleibt offen', !r.uri && r.offen && /keine 2FA-Adresse/.test(r.hinweis) && !r.hinweis.includes('example.com'), JSON.stringify(r));
  r = await foto('migration');
  pruefe('Foto: Sammel-Export → eigener Hinweis', !r.uri && /Sammel-Export/.test(r.hinweis), JSON.stringify(r));
  r = await foto('gueltig');
  pruefe('Foto: gültiger QR übernommen, Scanner zu', r.uri === URI_FOTO && !r.offen, JSON.stringify(r));
  if (!process.argv.includes('--live')) {
    // Seite neu laden (jetzt vom Service Worker gesteuert), dann eine neue sw.js ausliefern und „Jetzt prüfen“
    await pwa.js(`await navigator.serviceWorker.ready; await bis(() => navigator.serviceWorker.controller, 10000);`);
    await pwa.s('Page.reload');
    await warte(800);
    await pwa.js(`const p = await bis(() => document.querySelector('.schloss input[type=password]')); setze(p, ${JSON.stringify(KENNWORT)});
      document.querySelector('.schloss button[type=submit]').click(); await bis(() => !document.querySelector('#reiter').hidden, 60000);`);
    swZusatz = 'v2';
    r = await pwa.js(`document.querySelector('#reiter button[data-reiter=einstellungen]').click();
      const k = await bis(() => [...document.querySelectorAll('.karte')].find((x) => x.querySelector('h3')?.textContent === 'Updates'));
      const text = k.querySelector('p').textContent; k.querySelector('button').click();
      const m = await bis(() => meldung()); const l = await bis(() => document.querySelector('#update'), 20000);
      return { text, m, leiste: l.textContent };`);
    pruefe('Web-App: „Jetzt prüfen“ lädt die neue Version, Hinweis „Neu laden“', /Version 1\.2\.2/.test(r.text) && /Neue Version wird geladen/.test(r.m) && /neue Version ist geladen/.test(r.leiste), JSON.stringify(r));
    r = await pwa.js(`const k = [...document.querySelectorAll('.karte')].find((x) => x.querySelector('h3')?.textContent === 'Updates');
      k.querySelector('button').click(); return await bis(() => /aktuell/.test(meldung()) && meldung(), 15000);`);
    pruefe('Web-App: danach „Jetzt prüfen“ → aktuell', /ist aktuell/.test(r), r);
  }
  await pwa.zu();

  // ── 3. Android-Oberfläche ──
  console.log('Android-Oberfläche');
  const NATIV = `window.DEVinDEVAndroid = { version: () => '1.2.2', updateSeite: () => { window.__updateSeite = (window.__updateSeite || 0) + 1; }, kopieren: () => {}, speichern: () => {} };`;
  const and = await seite(`http://localhost:${PORT}/Android-APP/build/assets/www/index.html`, { w: 390, h: 844, mobil: true, vorher: KAMERA_SPION + NATIV });
  await and.js(ANMELDEN);
  r = await and.js(`knopf('QR-Code scannen').click(); await bis(() => document.querySelector('dialog.scanner[open]'));
    const foto = [...document.querySelectorAll('dialog.scanner button')].some((b) => b.textContent.includes('Foto'));
    await bis(() => uri().value, 20000); await warte(200);
    return { uri: uri().value, foto, aus: window.__stroeme.every((s) => s.getTracks().every((t) => t.readyState === 'ended')) };`);
  pruefe('Android: Kamera liest QR-Code, Kamera danach aus', r.uri === URI_KAMERA && r.aus, JSON.stringify(r));
  pruefe('Android: kein Knopf „Foto oder Screenshot“', !r.foto);
  r = await and.js(`document.querySelector('#reiter button[data-reiter=einstellungen]').click();
    const k = await bis(() => [...document.querySelectorAll('.karte')].find((x) => x.querySelector('h3')?.textContent === 'Updates'));
    const b = k.querySelector('button'); const text = k.querySelector('p').textContent; b.click(); await warte(200);
    return { text, knopf: b.textContent, auf: window.__updateSeite || 0 };`);
  pruefe('Android: Karte „Updates“, Knopf öffnet die Download-Seite (nativ)', /Installiert: Version 1\.2\.2/.test(r.text) && r.knopf === 'Download-Seite öffnen' && r.auf === 1, JSON.stringify(r));
  // Neu installiert (leerer Speicher): Sicherung aus 1.1.0 mit 10-Zeichen-Passwort über den Link auf dem Festlegen-Bildschirm einspielen
  const altPruefen = async () => {
    await and.js(`localStorage.clear(); sessionStorage.clear();`);
    await and.s('Page.reload');
    await warte(800);
    await and.js(`await bis(() => document.querySelector('.schloss h2')?.textContent === 'Passwort festlegen');
      // erst der typische Fehlgriff: altes 10-Zeichen-Passwort als neues festlegen → Hinweis auf die Sicherung
      const f = document.querySelectorAll('.schloss input[type=password]'); setze(f[0], ${JSON.stringify(ALT_PW)}); setze(f[1], ${JSON.stringify(ALT_PW)});
      document.querySelector('.schloss button[type=submit]').click(); await warte(200);
      window.__hinweis = document.querySelector('.schloss .fehlertext').textContent;
      knopf('Sicherung einspielen').click();
      await bis(() => document.querySelector('input[aria-label="Sicherungsdatei"]'));`);
    const { root } = await and.s('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId } = await and.s('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[aria-label="Sicherungsdatei"]' });
    await and.s('DOM.setFileInputFiles', { nodeId, files: [path.join(tmp, 'alt-sicherung.json')] });
    return and.js(`setze(document.querySelector('input[aria-label="Passwort der Sicherung"]'), ${JSON.stringify(ALT_PW)});
      knopf('Einspielen').click();
      const d = await bis(() => document.querySelector('dialog[open]'), 5000);
      [...d.querySelectorAll('button')].find((b) => b.textContent === 'Einspielen').click();
      await bis(() => [...document.querySelectorAll('ul.codes .wer strong')].some((e) => e.textContent.includes('Alt-Dienst')) || /fehler/.test(meldung()), 60000);
      return { codes: [...document.querySelectorAll('ul.codes .wer strong')].map((e) => e.textContent), m: meldung(), hinweis: window.__hinweis };`);
  };
  const alt = await altPruefen();
  pruefe('Android: zu kurzes neues Passwort → Hinweis auf „Sicherung einspielen“', /Sicherung einspielen/.test(alt.hinweis || ''), alt.hinweis);
  pruefe('Android: Sicherung aus 1.1.0 (10-Zeichen-Passwort) eingespielt, danach direkt die Codes', alt.codes.some((c) => c.includes('Alt-Dienst')) && /eingespielt/.test(alt.m), JSON.stringify(alt));
  r = await and.js(`document.querySelector('#sperren').click(); const p = await bis(() => document.querySelector('.schloss input[type=password]'));
    setze(p, ${JSON.stringify(ALT_PW)}); document.querySelector('.schloss button[type=submit]').click();
    await bis(() => !document.querySelector('#reiter').hidden || document.querySelector('.schloss .fehlertext')?.textContent, 60000);
    return { offen: !document.querySelector('#reiter').hidden, f: document.querySelector('.schloss .fehlertext')?.textContent || '' };`);
  pruefe('Android: danach mit dem alten 10-Zeichen-Passwort entsperrbar', r.offen, JSON.stringify(r));
  // Zweiter Weg: erst ein neues langes Passwort festlegen, dann unter Einstellungen die alte Sicherung (10 Zeichen) einspielen
  await and.js(`localStorage.clear(); sessionStorage.clear();`);
  await and.s('Page.reload');
  await warte(800);
  await and.js(`${ANMELDEN} document.querySelector('#reiter button[data-reiter=einstellungen]').click();
    await bis(() => document.querySelector('input[aria-label="Sicherungsdatei"]'));`);
  {
    const { root } = await and.s('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId } = await and.s('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[aria-label="Sicherungsdatei"]' });
    await and.s('DOM.setFileInputFiles', { nodeId, files: [path.join(tmp, 'alt-sicherung.json')] });
  }
  r = await and.js(`setze(document.querySelector('input[aria-label="Passwort der Sicherung"]'), ${JSON.stringify(ALT_PW)});
    knopf('Einspielen').click();
    const d = await bis(() => document.querySelector('dialog[open]'), 5000);
    [...d.querySelectorAll('button')].find((b) => b.textContent === 'Einspielen').click();
    await bis(() => [...document.querySelectorAll('ul.codes .wer strong')].some((e) => e.textContent.includes('Alt-Dienst')) || /fehler/.test(meldung()), 60000);
    return { codes: [...document.querySelectorAll('ul.codes .wer strong')].map((e) => e.textContent), m: meldung() };`);
  pruefe('Android: nach neuem langem Passwort alte Sicherung (10 Zeichen) unter Einstellungen eingespielt', r.codes.some((c) => c.includes('Alt-Dienst')), JSON.stringify(r));
  r = await and.js(`document.querySelector('#sperren').click(); const p = await bis(() => document.querySelector('.schloss input[type=password]'));
    setze(p, ${JSON.stringify(ALT_PW)}); document.querySelector('.schloss button[type=submit]').click();
    await bis(() => !document.querySelector('#reiter').hidden || document.querySelector('.schloss .fehlertext')?.textContent, 60000);
    return { offen: !document.querySelector('#reiter').hidden };`);
  pruefe('Android: danach gilt das kurze Passwort der Sicherung', r.offen, JSON.stringify(r));
  await and.zu();

  // ── Share-Seite: Rückmeldung zur Version ──
  console.log('Share-Seite');
  for (const [abfrage, muster, klasse] of [['?android=1.1.1#android', /hat Version 1\.1\.1\. Neu ist Version 1\.2\.2/, true], ['?android=1.2.2#android', /ist aktuell \(Version 1\.2\.2\)/, false],
    ['?chrome=1.1.1#chrome', /Chrome-Erweiterung hat Version 1\.1\.1/, true], ['?android=<b>x</b>', null, false]]) {
    const { targetId: st } = await senden('Target.createTarget', { url: `http://127.0.0.1:${PORT}/Share-Webseite/fertig/index.html${abfrage}` });
    const { sessionId: ss } = await senden('Target.attachToTarget', { targetId: st, flatten: true });
    let e;
    for (let i = 0; i < 50 && !e; i++) {
      await warte(200);
      e = (await senden('Runtime.evaluate', { expression: `(() => { const p = document.querySelector('[data-update-stand]'); if (!p || document.readyState !== 'complete') return undefined; return { text: p.textContent, sichtbar: !p.hidden, neu: p.classList.contains('neu'), b: document.querySelectorAll('[data-update-stand] *').length }; })()`, returnByValue: true }, ss)).result?.value;
    }
    pruefe(`Share-Seite ${abfrage}`, muster ? e.sichtbar && muster.test(e.text) && e.neu === klasse && e.b === 0 : !e.sichtbar, JSON.stringify(e));
    await senden('Target.closeTarget', { targetId: st });
  }

  // ── 4. Bestehender Prüfstand (chrome.*-Attrappe): bleibt alles andere heil? ──
  console.log('Prüfstand (Attrappe)');
  const { targetId: pt } = await senden('Target.createTarget', { url: `http://127.0.0.1:${PORT}/pruefung/index.html` });
  const { sessionId: ps } = await senden('Target.attachToTarget', { targetId: pt, flatten: true });
  await warte(2500);
  const pr = await senden('Runtime.evaluate', { expression: `(async () => { await window.__pruefen(); const e = Date.now() + 120000;
    while (!window.__pruefungFertig && Date.now() < e) await new Promise((r) => setTimeout(r, 200));
    return { ...window.__pruefungFertig, falsch: [...document.querySelectorAll('#bericht .nein')].map((x) => x.textContent).slice(0, 5) }; })()`,
  awaitPromise: true, returnByValue: true }, ps);
  const v = pr.result?.value || {};
  pruefe(`Prüfstand: ${v.gesamt - v.fehler}/${v.gesamt} bestanden`, v.gesamt > 0 && v.fehler === 0, JSON.stringify(v.falsch));
} catch (e) {
  console.error('[ERR]', e.message);
  fehler++;
} finally {
  try { await senden('Browser.close'); } catch { /* schon zu */ }
  await warte(800);
  chrome.kill();
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
console.log(fehler ? `${fehler} Fehler` : 'Alle Prüfungen bestanden.');
process.exitCode = fehler ? 1 : 0;
