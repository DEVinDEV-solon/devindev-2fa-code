// DEVinDEV Authenticator · Service Worker. Nur hier werden Geheimnisse entschlüsselt; Popup und Seite bekommen Codes und Zustände,
// nie TOTP-Schlüssel oder Tokens.
import * as tresor from './lib/tresor.js';
import * as totp from './lib/totp.js';
import * as mcp from './lib/mcp.js';

const VOREINSTELLUNGEN = [
  { name: 'Verlegerei · Verlags-MCP', mcpUrl: 'https://verlegerei.de/mcp' },
];
const REDIRECT = chrome.identity.getRedirectURL('oauth');

chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'sperre') tresor.sperren(); });
chrome.runtime.onInstalled.addListener(() => chrome.storage.session.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }));
chrome.runtime.onStartup.addListener(() => chrome.storage.session.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }));

// Nur Nachrichten aus den eigenen Seiten der Erweiterung annehmen
chrome.runtime.onMessage.addListener((msg, absender, antworten) => {
  if (absender.id !== chrome.runtime.id || !absender.url?.startsWith(chrome.runtime.getURL(''))) return false;
  verarbeiten(msg).then(
    (d) => antworten({ ok: true, d }),
    (e) => antworten({ ok: false, fehler: e?.message === 'GESPERRT' ? 'GESPERRT' : String(e?.message || e) }),
  );
  return true;
});

async function verarbeiten(msg) {
  const art = msg?.art;
  if (art === 'zustand') {
    const eingerichtet = await tresor.eingerichtet();
    const alt = eingerichtet ? 0 : (await altbestandLesen()).reduce((s, f) => s + f.roh.length, 0);
    return { eingerichtet, offen: await tresor.offen(), redirect: REDIRECT, altbestand: alt, minLaenge: tresor.MIN_LAENGE };
  }
  if (art === 'einrichten') return einrichten(msg.kennwort);
  if (art === 'entsperren') { await tresor.entsperren(msg.kennwort); return altbestandNachtragen(); }
  if (art === 'sperren') return tresor.sperren();
  if (art === 'wiederherstellen') return tresor.wiederherstellen(msg.datei, msg.kennwort);
  if (art === 'zuruecksetzen') {
    if (msg.bestaetigung !== 'LÖSCHEN') throw new Error('Zum Löschen bitte LÖSCHEN eintippen.');
    return tresor.zuruecksetzen();
  }
  // ab hier nur entsperrt
  await tresor.aktivitaet();
  switch (art) {
    case 'codes': return codes();
    case 'code_neu': return tresor.aendern((d) => { const e = totp.eintragAus(msg.eintrag || {}); d.codes.push(e); return e.id; });
    case 'code_loeschen': return tresor.aendern((d) => { d.codes = d.codes.filter((c) => c.id !== msg.id); });
    case 'code_umbenennen': return tresor.aendern((d) => {
      const c = d.codes.find((x) => x.id === msg.id);
      if (!c) throw new Error('Eintrag nicht gefunden.');
      const name = String(msg.name || '').trim().slice(0, 80);
      const aussteller = String(msg.aussteller || '').trim().slice(0, 60);
      if (!name && !aussteller) throw new Error('Bitte einen Namen oder Aussteller angeben.');
      Object.assign(c, { name, aussteller });
    });
    case 'codes_reihenfolge': return tresor.aendern((d) => {
      // Nur umsortieren, nie verlieren: unbekannte IDs ignorieren, nicht genannte Einträge hinten anhängen
      const rest = new Map(d.codes.map((c) => [c.id, c]));
      const neu = [];
      for (const id of Array.isArray(msg.ids) ? msg.ids : []) {
        const c = rest.get(String(id));
        if (c) { neu.push(c); rest.delete(c.id); }
      }
      d.codes = [...neu, ...rest.values()];
    });
    case 'verbindungen': return verbindungenListe();
    case 'voreinstellungen': return VOREINSTELLUNGEN;
    case 'verbinden': return verbinden(msg.mcpUrl, msg.clientId);
    case 'trennen': return trennen(msg.id);
    case 'werkzeuge': return mitZugang(msg.id, (url, t) => mcp.aufruf(url, t, 'tools/list'));
    case 'werkzeug_aufrufen': return mitZugang(msg.id, (url, t) => mcp.aufruf(url, t, 'tools/call', { name: String(msg.name), arguments: msg.argumente || {} }));
    case 'einstellungen': {
      const e = await tresor.aendern((d) => {
        const m = Number(msg.sperreMinuten);
        if (m === 0 || (m >= 1 && m <= 1440)) d.einstellungen.sperreMinuten = Math.round(m);
        return d.einstellungen;
      });
      await tresor.aktivitaet();
      return e;
    }
    case 'einstellungen_lesen': return (await tresor.lesen()).einstellungen;
    case 'kennwort_wechseln': return tresor.kennwortWechseln(msg.alt, msg.neu);
    case 'sicherung': return tresor.sicherung();
    default: throw new Error('Unbekannte Anfrage.');
  }
}

async function codes() {
  const d = await tresor.lesen();
  const jetzt = Date.now();
  const anzahl = new Map();
  for (const c of d.codes) anzahl.set(c.geheimnis, (anzahl.get(c.geheimnis) || 0) + 1);
  return Promise.all(d.codes.map(async (c) => {
    const rest = totp.restSekunden(c, jetzt);
    return {
      id: c.id, name: c.name, aussteller: c.aussteller, periode: c.periode,
      code: await totp.code(c, jetzt), rest,
      // kurz vor dem Wechsel schon den nächsten Code zeigen
      naechster: rest <= 7 ? await totp.code(c, jetzt + rest * 1000) : '',
      doppelt: anzahl.get(c.geheimnis) > 1,
    };
  }));
}

// ── Übernahme unverschlüsselter Altdaten (ältere Versionen/fremde Formate in chrome.storage.local) ──
const KEINE_ALTDATEN = new Set(['tresor', 'thema', 'bremse', 'standMax']);

async function altbestandLesen() {
  const alles = await chrome.storage.local.get(null);
  const funde = [];
  const istEintrag = (e) => e && typeof e === 'object' && !Array.isArray(e) && (e.geheimnis || e.secret || (typeof e.uri === 'string' && e.uri.startsWith('otpauth:')));
  for (const [schluessel, wert] of Object.entries(alles)) {
    if (KEINE_ALTDATEN.has(schluessel)) continue;
    let kandidaten = [];
    if (Array.isArray(wert)) kandidaten = wert;
    else if (istEintrag(wert)) kandidaten = [wert];
    else if (wert && typeof wert === 'object') kandidaten = Array.isArray(wert.codes) ? wert.codes : Object.values(wert);
    const roh = kandidaten.filter(istEintrag);
    if (roh.length) funde.push({ schluessel, roh });
  }
  return funde;
}

function altEintrag(e) {
  return totp.eintragAus({
    uri: typeof e.uri === 'string' ? e.uri : '',
    geheimnis: e.geheimnis || e.secret || '',
    name: e.name || e.account || e.label || '',
    aussteller: e.aussteller || e.issuer || '',
    stellen: e.stellen || e.digits, periode: e.periode || e.period, algorithmus: e.algorithmus || e.algorithm,
  });
}

/** Altdaten in `d` übernehmen. Ein Schlüssel wird nur dann zum Löschen vorgemerkt, wenn ALLE seine Einträge übernommen wurden. */
async function altbestandUebernehmen(d) {
  const funde = await altbestandLesen();
  const fertig = [];
  let neu = 0, fehler = 0;
  for (const f of funde) {
    let alleOk = true;
    for (const r of f.roh) {
      try {
        const e = altEintrag(r);
        if (!d.codes.some((c) => c.geheimnis === e.geheimnis && c.name === e.name && c.aussteller === e.aussteller)) { d.codes.push(e); neu++; }
      } catch { alleOk = false; fehler++; }
    }
    if (alleOk) fertig.push(f.schluessel);
  }
  return { fertig, neu, fehler };
}

async function einrichten(kennwort) {
  const start = tresor.leer();
  const r = await altbestandUebernehmen(start);
  await tresor.einrichten(kennwort, start);
  // Klartext erst entfernen, wenn der verschlüsselte Tresor sicher gespeichert ist
  if (r.fertig.length) await chrome.storage.local.remove(r.fertig);
  return { uebernommen: r.neu, fehler: r.fehler };
}

async function altbestandNachtragen() {
  if (!(await altbestandLesen()).length) return { uebernommen: 0, fehler: 0 };
  const r = await tresor.aendern((d) => altbestandUebernehmen(d));
  if (r.fertig.length) await chrome.storage.local.remove(r.fertig);
  return { uebernommen: r.neu, fehler: r.fehler };
}

function oeffentlich(v) {
  return {
    id: v.id, name: v.name, mcpUrl: v.mcpUrl, issuer: v.info.issuer, scope: v.scope || v.info.scope,
    verbunden: v.verbunden, zugangBis: v.zugangBis, eigeneClientId: !!v.eigeneClientId, letzterFehler: v.letzterFehler || '',
  };
}

async function verbindungenListe() {
  return (await tresor.lesen()).verbindungen.map(oeffentlich);
}

async function verbinden(mcpUrl, clientIdVorgabe) {
  const info = await mcp.entdecken(mcpUrl);
  const bestand = (await tresor.lesen()).verbindungen.find((v) => v.mcpUrl === info.mcpUrl);
  let clientId = String(clientIdVorgabe || '').trim();
  if (clientId && !/^[\x21-\x7e]{1,200}$/.test(clientId)) throw new Error('Client-ID enthält ungültige Zeichen.');
  if (!clientId && bestand?.clientId && bestand.info.issuer === info.issuer) clientId = bestand.clientId;
  if (!clientId) clientId = await mcp.registrieren(info, REDIRECT);
  const t = await mcp.anmelden(info, clientId, REDIRECT);
  return tresor.aendern((d) => {
    d.verbindungen = d.verbindungen.filter((v) => v.mcpUrl !== info.mcpUrl);
    const v = {
      id: bestand?.id || crypto.randomUUID(), name: info.name, mcpUrl: info.mcpUrl, info, clientId, eigeneClientId: !!clientIdVorgabe,
      zugang: t.zugang, zugangBis: t.zugangBis, erneuern: t.erneuern, scope: t.scope, verbunden: new Date().toISOString(), letzterFehler: '',
    };
    d.verbindungen.push(v);
    return oeffentlich(v);
  });
}

async function trennen(id) {
  const v = (await tresor.lesen()).verbindungen.find((x) => x.id === id);
  if (!v) return;
  // Erneuerungs-Token widerrufen zieht beim Verlegerei-Server den ganzen Zugang zurück; Fehler dabei hindern das Löschen nicht
  await mcp.widerrufen(v.info, v.clientId, v.erneuern || v.zugang).catch(() => false);
  await tresor.aendern((d) => { d.verbindungen = d.verbindungen.filter((x) => x.id !== id); });
}

// Erneuerung je Verbindung nur einmal gleichzeitig: ein Erneuerungs-Token zweimal benutzt sperrt beim Server den Zugang
const laufend = new Map();
async function gueltigerZugang(id) {
  const v = (await tresor.lesen()).verbindungen.find((x) => x.id === id);
  if (!v) throw new Error('Verbindung nicht gefunden.');
  if (v.zugang && v.zugangBis - Date.now() > 60000) return v;
  if (!v.erneuern) throw new Error('Zugang abgelaufen. Bitte neu verbinden.');
  if (!laufend.has(id)) {
    laufend.set(id, (async () => {
      try {
        const t = await mcp.erneuern(v.info, v.clientId, v.erneuern);
        return await tresor.aendern((d) => {
          const x = d.verbindungen.find((y) => y.id === id);
          Object.assign(x, { zugang: t.zugang, zugangBis: t.zugangBis, erneuern: t.erneuern, letzterFehler: '' });
          return { ...x };
        });
      } catch (e) {
        await tresor.aendern((d) => {
          const x = d.verbindungen.find((y) => y.id === id);
          if (x) { x.letzterFehler = String(e.message); x.zugang = ''; x.erneuern = ''; }
        });
        throw new Error(`Erneuerung fehlgeschlagen: ${e.message} – bitte neu verbinden.`);
      } finally {
        laufend.delete(id);
      }
    })());
  }
  return laufend.get(id);
}

async function mitZugang(id, fn) {
  const v = await gueltigerZugang(id);
  try {
    return await fn(v.mcpUrl, v.zugang);
  } catch (e) {
    if (e.code !== 401) throw e;
    await tresor.aendern((d) => { const x = d.verbindungen.find((y) => y.id === id); if (x) x.zugangBis = 0; });
    const neu = await gueltigerZugang(id);
    return fn(neu.mcpUrl, neu.zugang);
  }
}
