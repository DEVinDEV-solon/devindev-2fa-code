// DEVinDEV Authenticator · Web-App (PWA, v. a. iPhone/iPad): ersetzt chrome.* für background.js und ui.js.
// chrome.storage.local  → localStorage dieser Web-App (eigener Speicher der Home-Bildschirm-App; der Tresor darin ist verschlüsselt)
// chrome.storage.session → nur Arbeitsspeicher dieser Seite (weg, sobald iOS die App beendet)
// chrome.alarms          → Zeitgeber + Prüfung beim Zurückkehren (visibilitychange)
// Sicherung speichern    → Teilen-Menü („In Dateien sichern“), sonst normaler Download
const LS_KEY = 'devindev_authenticator_local';
const SPERRE_NACH_HINTERGRUND_MS = 60000;
const tief = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const hoerer = { aenderung: [], nachricht: [], alarm: [] };
let sitzung = {};

function bereich(name, lesen, schreiben) {
  return {
    async get(k) {
      const alles = lesen();
      if (k == null) return tief(alles);
      const schluessel = typeof k === 'string' ? [k] : Array.isArray(k) ? k : Object.keys(k);
      const r = typeof k === 'object' && !Array.isArray(k) ? { ...k } : {};
      for (const s of schluessel) if (s in alles) r[s] = tief(alles[s]);
      return r;
    },
    async set(obj) {
      const alles = lesen();
      const c = {};
      for (const [s, v] of Object.entries(obj)) { c[s] = { oldValue: alles[s], newValue: tief(v) }; alles[s] = tief(v); }
      schreiben(alles);
      for (const h of hoerer.aenderung) h(tief(c), name);
    },
    async remove(k) {
      const alles = lesen();
      const c = {};
      for (const s of typeof k === 'string' ? [k] : k) if (s in alles) { c[s] = { oldValue: alles[s] }; delete alles[s]; }
      schreiben(alles);
      if (Object.keys(c).length) for (const h of hoerer.aenderung) h(c, name);
    },
    async clear() { schreiben({}); },
    setAccessLevel: async () => {},
  };
}

const local = bereich('local', () => JSON.parse(localStorage.getItem(LS_KEY) || '{}'), (a) => localStorage.setItem(LS_KEY, JSON.stringify(a)));
const session = bereich('session', () => sitzung, (a) => { sitzung = a; });
const alarme = {};
const timer = {};

function alarmAusloesen(name) {
  clearTimeout(timer[name]);
  delete alarme[name];
  for (const h of hoerer.alarm) h({ name });
}

globalThis.chrome = {
  storage: { local, session, onChanged: { addListener: (f) => hoerer.aenderung.push(f) } },
  alarms: {
    async create(name, { delayInMinutes }) {
      clearTimeout(timer[name]);
      alarme[name] = Date.now() + delayInMinutes * 60000;
      timer[name] = setTimeout(() => alarmAusloesen(name), Math.min(delayInMinutes * 60000, 2 ** 31 - 1));
    },
    async clear(name) { clearTimeout(timer[name]); return delete alarme[name]; },
    async get(name) { return alarme[name] ? { name, scheduledTime: alarme[name] } : undefined; },
    onAlarm: { addListener: (f) => hoerer.alarm.push(f) },
  },
  runtime: {
    id: 'pwa',
    getURL: (p) => `chrome-extension://pwa/${p}`,
    sendMessage(msg) {
      return new Promise((antwort) => {
        const absender = { id: 'pwa', url: 'chrome-extension://pwa/app.html' };
        for (const h of hoerer.nachricht) if (h(tief(msg), absender, (r) => antwort(tief(r)))) return;
        antwort(undefined);
      });
    },
    onMessage: { addListener: (f) => hoerer.nachricht.push(f) },
    onInstalled: { addListener: () => {} },
    onStartup: { addListener: () => {} },
  },
  identity: { getRedirectURL: (p) => `https://pwa.invalid/${p}`, launchWebAuthFlow: async () => { throw new Error('In der Web-App nicht verfügbar.'); } },
  tabs: { create: ({ url }) => { const h = String(url).split('#')[1]; if (h) location.hash = `#${h}`; } },
  permissions: { request: async () => false },
};

function herunterladen(dateiname, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = dateiname;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// Updates: der Service Worker lädt neue Versionen selbst (sw.js, skipWaiting). Übernimmt ein neuer Worker eine schon
// gesteuerte Seite, zeigt ui.js einen Hinweis zum Neuladen. Beim Zurückkehren in die App höchstens stündlich nachsehen.
let swAnmeldung = null;
let swGeprueft = Date.now();
const swHatteSteuerung = !!navigator.serviceWorker?.controller;

globalThis.__plattform = {
  name: 'pwa',
  async updatePruefen() {
    if (!swAnmeldung) return 'offline';
    await swAnmeldung.update();
    swGeprueft = Date.now();
    return swAnmeldung.installing || swAnmeldung.waiting ? 'neu' : 'aktuell';
  },
  // iPhone: Teilen-Menü mit „In Dateien sichern“; wo das nicht geht, normaler Download
  async speichern(dateiname, text) {
    const datei = new File([text], dateiname, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [datei] })) {
        await navigator.share({ files: [datei], title: 'DEVinDEV Authenticator – Sicherung' });
        globalThis.__meldung?.('Sicherung übergeben (verschlüsselt). Unter iPhone: „In Dateien sichern“ wählen.');
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') { globalThis.__meldung?.('Speichern abgebrochen.', 'fehler'); return; }
      // NotAllowedError o. Ä.: auf Download ausweichen
    }
    herunterladen(dateiname, text);
    globalThis.__meldung?.('Sicherung gespeichert (verschlüsselt).');
  },
};

// Sperre bei Rückkehr nach über 1 Minute im Hintergrund; überfällige Sperr-Alarme nachholen
let versteckt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { versteckt = Date.now(); return; }
  const lange = versteckt && Date.now() - versteckt > SPERRE_NACH_HINTERGRUND_MS;
  versteckt = 0;
  if (swAnmeldung && Date.now() - swGeprueft > 60 * 60 * 1000) { swGeprueft = Date.now(); swAnmeldung.update().catch(() => {}); }
  if (lange) { alarmAusloesen('sperre'); return; }
  for (const [n, wann] of Object.entries(alarme)) if (Date.now() >= wann) alarmAusloesen(n);
});

// Offline-Betrieb und Schutz vor Speicher-Räumung
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then((r) => { swAnmeldung = r; }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (swHatteSteuerung) globalThis.__updateGeladen?.(); });
}
navigator.storage?.persist?.().catch(() => {});

document.body.dataset.plattform = 'pwa';
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) document.body.dataset.installiert = '1';
await import('../background.js');
await import('../ui.js');
