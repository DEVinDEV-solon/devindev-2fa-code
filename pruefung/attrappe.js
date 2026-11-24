// NUR ZUM PRÜFEN im normalen Browser (nicht Teil der Erweiterung im Betrieb):
// ahmt chrome.storage/alarms/runtime/identity/tabs/permissions nach und lädt background.js + ui.js in dieselbe Seite.
// chrome.storage.local → localStorage des Prüfstands (bleibt beim Neuladen), chrome.storage.session → Objekt im Elternfenster
// (überlebt das Neuladen des Popups, nicht das „Chrome neu starten“ des Prüfstands).
const ELTERN = window.parent !== window ? window.parent : window;
const NS = document.querySelector('meta[name="ns"]')?.content || 'popup';
const OHNE_UI = !!document.querySelector('meta[name="ohne-ui"]');
const LS_KEY = `attrappe_local_${NS}`;
ELTERN.__attrappeSession ??= {};
ELTERN.__attrappeSession[NS] ??= {};
ELTERN.__attrappeAlarme ??= {};
ELTERN.__attrappeAlarme[NS] ??= {};
const tief = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const hoerer = { aenderung: [], nachricht: [], alarm: [] };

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

const local = bereich('local', () => JSON.parse(ELTERN.localStorage.getItem(LS_KEY) || '{}'), (a) => ELTERN.localStorage.setItem(LS_KEY, JSON.stringify(a)));
const session = bereich('session', () => ELTERN.__attrappeSession[NS], (a) => { ELTERN.__attrappeSession[NS] = a; });
const timer = {};

window.chrome = {
  storage: { local, session, onChanged: { addListener: (f) => hoerer.aenderung.push(f) } },
  alarms: {
    async create(name, { delayInMinutes }) {
      clearTimeout(timer[name]);
      ELTERN.__attrappeAlarme[NS][name] = Date.now() + delayInMinutes * 60000;
      timer[name] = setTimeout(() => window.__alarmAusloesen(name), Math.min(delayInMinutes * 60000, 2 ** 31 - 1));
    },
    async clear(name) { clearTimeout(timer[name]); return delete ELTERN.__attrappeAlarme[NS][name]; },
    async get(name) { const w = ELTERN.__attrappeAlarme[NS][name]; return w ? { name, scheduledTime: w } : undefined; },
    onAlarm: { addListener: (f) => hoerer.alarm.push(f) },
  },
  runtime: {
    id: 'attrappe',
    getURL: (p) => `chrome-extension://attrappe/${p}`,
    sendMessage(msg) {
      return new Promise((antwort) => {
        const absender = { id: 'attrappe', url: 'chrome-extension://attrappe/popup.html' };
        for (const h of hoerer.nachricht) if (h(tief(msg), absender, (r) => antwort(tief(r)))) return;
        antwort(undefined);
      });
    },
    onMessage: { addListener: (f) => hoerer.nachricht.push(f) },
    onInstalled: { addListener: () => {} },
    onStartup: { addListener: () => {} },
  },
  identity: { getRedirectURL: (p) => `https://attrappe.chromiumapp.org/${p}`, launchWebAuthFlow: async () => { throw new Error('In der Attrappe nicht verfügbar.'); } },
  tabs: { create: ({ url }) => { console.info('[attrappe] tabs.create', url); ELTERN.__attrappeTabs = [...(ELTERN.__attrappeTabs || []), url]; } },
  permissions: { request: async () => true },
};
window.__alarmAusloesen = (name) => { delete ELTERN.__attrappeAlarme[NS][name]; for (const h of hoerer.alarm) h({ name }); };

await import('../background.js');
if (!OHNE_UI) await import('../ui.js');
window.__bereit = true;
