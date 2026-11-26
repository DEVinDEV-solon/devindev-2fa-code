// DEVinDEV Authenticator · Android-Brücke: ersetzt chrome.* für background.js und ui.js in der WebView.
// chrome.storage.local  → localStorage (privater App-Speicher, kein Backup; der Tresor darin ist ohnehin verschlüsselt)
// chrome.storage.session → nur Arbeitsspeicher dieser Seite (weg, sobald Android die App beendet)
// chrome.alarms          → Zeitgeber + Prüfung beim Zurückkehren in die App (__androidWieder)
// Zwischenablage / Datei speichern → Java-Schnittstelle DEVinDEVAndroid
const LS_KEY = 'devindev_authenticator_local';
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
    id: 'android',
    getURL: (p) => `chrome-extension://android/${p}`,
    sendMessage(msg) {
      return new Promise((antwort) => {
        const absender = { id: 'android', url: 'chrome-extension://android/app.html' };
        for (const h of hoerer.nachricht) if (h(tief(msg), absender, (r) => antwort(tief(r)))) return;
        antwort(undefined);
      });
    },
    onMessage: { addListener: (f) => hoerer.nachricht.push(f) },
    onInstalled: { addListener: () => {} },
    onStartup: { addListener: () => {} },
  },
  identity: { getRedirectURL: (p) => `https://android.invalid/${p}`, launchWebAuthFlow: async () => { throw new Error('Auf Android nicht verfügbar.'); } },
  tabs: { create: ({ url }) => { const h = String(url).split('#')[1]; if (h) location.hash = `#${h}`; } },
  permissions: { request: async () => false },
};

const nativ = globalThis.DEVinDEVAndroid;
globalThis.__plattform = {
  name: 'android',
  // Sicherung über den Android-Dateidialog speichern (kein Download-Ordner, keine Speicherrechte nötig)
  speichern: nativ ? (dateiname, text) => nativ.speichern(dateiname, text) : null,
  // Kein Internet in der App: öffnet die Download-Seite im Browser (feste Adresse in MainActivity)
  updateSeite: nativ ? () => nativ.updateSeite() : null,
  version: nativ ? () => nativ.version() : null,
};
if (nativ) {
  const schreiben = async (text) => { nativ.kopieren(String(text)); };
  if (navigator.clipboard) {
    try { navigator.clipboard.writeText = schreiben; } catch { Object.defineProperty(navigator, 'clipboard', { value: { writeText: schreiben } }); }
  } else {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: schreiben } });
  }
}

// Von MainActivity aufgerufen
globalThis.__androidWieder = () => { for (const [n, wann] of Object.entries(alarme)) if (Date.now() >= wann) alarmAusloesen(n); };
globalThis.__androidSperren = () => alarmAusloesen('sperre');

document.body.dataset.plattform = 'android';
await import('../background.js');
await import('../ui.js');
