// DEVinDEV Authenticator · Screenshots für die Share-Seite (auth.verlegerei.de/share/) erzeugen.
// Startet Chrome ohne Fenster (Steuerung über --remote-debugging-pipe, nichts lauscht im Netz),
// lädt die Erweiterung, die Web-App und die Android-Oberfläche mit DEMO-Konten (Zufallsschlüssel, keine echten Daten)
// und speichert jede Ansicht hell und dunkel als WebP nach ../bilder/.
// Aufruf:  node werkzeuge/screenshots.mjs      (vorher Apple-APP\bauen.ps1 und Android-APP\bauen.ps1 einmal laufen lassen)
import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.resolve(HIER, '..', '..');
const AUS = path.resolve(HIER, '..', 'bilder');
const CHROME = process.env.CHROME_PFAD || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 8861; // nur 127.0.0.1
const KENNWORT = 'Demo-' + crypto.randomBytes(9).toString('base64url'); // nur für diesen Lauf, Profil wird danach gelöscht

for (const p of [path.join(PLUGIN, 'Apple-APP', 'web-app', 'index.html'), path.join(PLUGIN, 'Android-APP', 'build', 'assets', 'www', 'index.html')]) {
  if (!fs.existsSync(p)) { console.error(`[ERR] fehlt: ${p} (zuerst bauen)`); process.exit(1); }
}
fs.mkdirSync(AUS, { recursive: true });

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const zufallsSchluessel = () => Array.from(crypto.randomBytes(20), (b) => B32[b & 31]).join('');
const DEMO = [
  { aussteller: 'verlegerei.de', name: 'demo@example.com' },
  { aussteller: 'GitHub', name: 'demo-entwickler' },
  { aussteller: 'Google', name: 'demo@example.com' },
  { aussteller: 'Nextcloud', name: 'demo' },
  { aussteller: 'Microsoft', name: 'demo@example.com' },
].map((e) => ({ ...e, geheimnis: zufallsSchluessel() }));

// ── Chrome und kleiner Webserver ──
const server = spawn('python', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', PLUGIN], { stdio: 'ignore' });
const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-shots-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
  `--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb',
  '--lang=de-DE', '--accept-lang=de-DE,de', '--disable-sync', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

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
  }
});
function senden(method, params = {}, sessionId) {
  const id = ++nr;
  chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
  return new Promise((ja, nein) => offen.set(id, { ja, nein }));
}
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

async function seite(url, { w, h, dpr = 2, mobil = false }) {
  const { targetId } = await senden('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await senden('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => senden(m, p, sessionId);
  await s('Page.enable');
  await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: mobil });
  if (mobil) await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const thema = async (dunkel) => { await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dunkel ? 'dark' : 'light' }] }); await warte(350); };
  const js = async (ausdruck) => {
    const r = await s('Runtime.evaluate', { expression: `(async () => { ${HELFER}; ${ausdruck} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const laden = async (u) => { await s('Page.navigate', { url: u }); await warte(400); await js(u.startsWith('chrome://') ? 'await bis(() => document.readyState === "complete");' : 'await bis(() => document.readyState === "complete" && document.querySelector("#inhalt")?.childElementCount);'); await warte(500); };
  const foto = async (name) => {
    // nicht kurz vor dem Codewechsel fotografieren (roter Ring, „nächster“ Code)
    await js('await bis(() => [...document.querySelectorAll(".ring")].every((r) => Number(r.textContent) >= 12), 40000);');
    for (const dunkel of [true, false]) {
      await thema(dunkel);
      const r = await s('Page.captureScreenshot', { format: 'webp', quality: 86 });
      fs.writeFileSync(path.join(AUS, `${name}-${dunkel ? 'dunkel' : 'hell'}.webp`), Buffer.from(r.data, 'base64'));
    }
    await thema(true);
    console.log(`  ${name}`);
  };
  await thema(true);
  await laden(url);
  return { s, js, laden, foto, zu: () => senden('Target.closeTarget', { targetId }) };
}

const HELFER = `
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const bis = async (f, t = 20000) => { const e = Date.now() + t; while (Date.now() < e) { const v = f(); if (v) return v; await warte(100); } throw new Error('Zeitüberschreitung: ' + f); };
  const setze = (i, v) => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
  const still = () => { const m = document.querySelector('#meldung'); if (m) m.hidden = true; document.activeElement?.blur?.();
    if (document.body.dataset.plattform === 'pwa') document.body.dataset.installiert = '1'; }; /* wie die App vom Home-Bildschirm: ohne Safari-Hinweis */`;

const FESTLEGEN = `
  const pw = await bis(() => { const f = document.querySelectorAll('.schloss input[type=password]'); return f.length >= 2 && f; });
  setze(pw[0], ${JSON.stringify(KENNWORT)}); setze(pw[1], ${JSON.stringify(KENNWORT)});
  document.querySelector('.schloss input[type=checkbox]').click(); still();`;
const ABSCHICKEN = `
  document.querySelector('.schloss button[type=submit]').click();
  await bis(() => !document.querySelector('#reiter').hidden, 60000);`;
const DEMO_EINTRAGEN = `
  for (const e of ${JSON.stringify(DEMO)}) { const r = await chrome.runtime.sendMessage({ art: 'code_neu', eintrag: e }); if (!r?.ok) throw new Error(r?.fehler); }`;
const REITER = (n) => `document.querySelector('#reiter button[data-reiter=${n}]').click(); await warte(600); still();`;
const CODES = `${REITER('codes')} await bis(() => document.querySelectorAll('ul.codes > li').length >= ${DEMO.length}); await warte(400); still();`;
const ENTSPERREN = `
  const p = await bis(() => document.querySelector('.schloss input[type=password]'));
  setze(p, ${JSON.stringify(KENNWORT)}); document.querySelector('.schloss button[type=submit]').click();
  await bis(() => !document.querySelector('#reiter').hidden, 60000); await warte(300); still();`;

try {
  await warte(1500);
  // ── Chrome-Erweiterung ──
  console.log('Chrome-Erweiterung');
  const { id } = await senden('Extensions.loadUnpacked', { path: PLUGIN });
  const popup = await seite(`chrome-extension://${id}/popup.html`, { w: 400, h: 580 });
  await popup.js(FESTLEGEN); await popup.foto('chrome-festlegen');
  await popup.js(ABSCHICKEN + DEMO_EINTRAGEN + CODES); await popup.foto('chrome-popup');
  const voll = await seite(`chrome-extension://${id}/app.html#codes`, { w: 880, h: 560, dpr: 2 });
  await voll.js(CODES); await voll.foto('chrome-seite');
  await voll.zu(); await popup.zu();
  const erw = await seite('chrome://extensions/', { w: 1280, h: 720, dpr: 1.5 });
  try {
    await erw.js(`const t = await bis(() => document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-toolbar')?.shadowRoot?.querySelector('#devMode'));
      if (!t.checked) t.click(); await warte(800);
      // nur die eigene Erweiterung zeigen (keine anderen installierten Erweiterungen auf dem Bild)
      const leiste = document.querySelector('extensions-manager').shadowRoot.querySelector('extensions-toolbar').shadowRoot.querySelector('cr-toolbar');
      const feld = leiste.shadowRoot ? leiste.shadowRoot.querySelector('cr-toolbar-search-field') : leiste.querySelector('cr-toolbar-search-field');
      feld.setValue('DEVinDEV'); await warte(900); document.activeElement?.blur?.(); feld.shadowRoot?.querySelector('input')?.blur(); await warte(300);`);
    await erw.foto('chrome-erweiterungen');
  } catch (e) { console.log(`  (chrome://extensions übersprungen: ${e.message})`); }
  await erw.zu();

  // ── Web-App (iPhone/iPad), Ursprung 127.0.0.1 ──
  console.log('Web-App');
  const pwa = await seite(`http://127.0.0.1:${PORT}/Apple-APP/web-app/index.html`, { w: 390, h: 844, dpr: 2, mobil: true });
  await pwa.js(FESTLEGEN); await pwa.foto('mobil-festlegen');
  await pwa.js(ABSCHICKEN + DEMO_EINTRAGEN + CODES); await pwa.foto('mobil-codes');
  await pwa.js(`document.querySelector('button[title="Sortieren, umbenennen, löschen"]').click(); await warte(400); still();`); await pwa.foto('mobil-bearbeiten');
  await pwa.js(`document.querySelector('button[title="Sortieren, umbenennen, löschen"]').click(); await warte(300);`);
  await pwa.js(`document.querySelector('button[title="Code hinzufügen"]').click(); await warte(400); still();`); await pwa.foto('mobil-hinzufuegen');
  await pwa.js(`document.querySelector('button[title="Code hinzufügen"]').click(); await warte(300);`); // Formular wieder zu
  await pwa.js(REITER('einstellungen') + `[...document.querySelectorAll('#inhalt h3')].find((h) => h.textContent.startsWith('Sicherung'))?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -12); await warte(300);`);
  await pwa.foto('mobil-sicherung');
  await pwa.js('window.scrollTo(0, 0); await warte(200);');
  await pwa.js(`document.querySelector('#sperren').click(); await bis(() => document.querySelector('.schloss input[type=password]')); await warte(300); still();`);
  await pwa.foto('mobil-entsperren');
  await pwa.zu();

  // ── Android-Oberfläche (dieselben Dateien wie in der APK), eigener Ursprung localhost ──
  console.log('Android');
  const and = await seite(`http://localhost:${PORT}/Android-APP/build/assets/www/index.html`, { w: 390, h: 844, dpr: 2, mobil: true });
  await and.js(FESTLEGEN + ABSCHICKEN + DEMO_EINTRAGEN + CODES); await and.foto('android-codes');
  await and.js(REITER('einstellungen')); await and.foto('android-einstellungen');
  await and.zu();
  console.log(`Fertig: ${AUS}`);
} catch (e) {
  console.error('[ERR]', e.message);
  process.exitCode = 1;
} finally {
  try { await senden('Browser.close'); } catch { /* schon zu */ }
  await warte(800);
  chrome.kill(); server.kill();
  fs.rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
