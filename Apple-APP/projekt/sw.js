/* DEVinDEV Authenticator · Service Worker der Web-App: hält die App-Dateien für den Offline-Betrieb vor.
   Nur eigene Dateien dieses Ordners; Daten (Tresor) liegen nicht hier, sondern verschlüsselt im Speicher der App.
   STAND und DATEIEN (Pfad → SHA-256) setzt bauen.ps1 ein; ein neuer Stand ersetzt den alten Speicher vollständig.
   Härtung gleicher Ursprung: Der Cache-Speicher gehört dem ganzen Ursprung (verlegerei.de). Ein Skript von einer
   anderen Seite dort könnte vorgehaltene Dateien austauschen. Deshalb wird jede Datei vor der Auslieferung gegen
   ihre Prüfsumme aus diesem Skript geprüft; stimmt sie nicht, wird der Eintrag verworfen und frisch geladen. */
'use strict';
const STAND = 'devindev-auth-__STAND__';
const DATEIEN = __DATEIEN__;
const BASIS = new URL('./', self.location.href);
const PRUEF = new Map(Object.entries(DATEIEN).map(([pfad, sha]) => [new URL(pfad, BASIS).pathname, sha]));

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
async function stimmt(antwort, pfad) {
  const soll = PRUEF.get(pfad);
  if (!soll || !antwort || !antwort.ok) return false;
  return hex(await crypto.subtle.digest('SHA-256', await antwort.clone().arrayBuffer())) === soll;
}

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(STAND)
    .then((c) => c.addAll(Object.keys(DATEIEN).map((d) => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys()
    .then((namen) => Promise.all(namen.filter((n) => n.startsWith('devindev-auth-') && n !== STAND).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Nur aus dem eigenen Cache (nicht caches.match über alle Caches des Ursprungs) und nur mit passender Prüfsumme
async function geprueft(pfad) {
  const cache = await caches.open(STAND);
  const t = await cache.match(pfad);
  if (t && await stimmt(t, pfad)) return t;
  if (t) await cache.delete(pfad);
  const frisch = await fetch(new Request(pfad, { cache: 'reload', credentials: 'omit' }));
  if (await stimmt(frisch, pfad)) await cache.put(pfad, frisch.clone());
  return frisch;
}

self.addEventListener('fetch', (ev) => {
  const anf = ev.request;
  if (anf.method !== 'GET') return;
  const url = new URL(anf.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASIS.pathname)) return;
  // Download-Seite /share/ gehört nicht zur App: nie abfangen (sonst zeigte die installierte App sich selbst statt der Seite)
  const rest = url.pathname.slice(BASIS.pathname.length);
  if (rest === 'share' || rest.startsWith('share/')) return;
  // Seitenaufruf: immer die geprüfte index.html (offline), Abfrageteil egal
  if (anf.mode === 'navigate') { ev.respondWith(geprueft(new URL('index.html', BASIS).pathname)); return; }
  if (PRUEF.has(url.pathname)) { ev.respondWith(geprueft(url.pathname)); return; }
  // Unbekannte Datei im Ordner: nicht vorhalten, direkt vom Server
});
