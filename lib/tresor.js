// DEVinDEV Authenticator · Tresor: alle Geheimnisse (TOTP-Schlüssel, OAuth-Tokens) liegen nur verschlüsselt in chrome.storage.local.
// Schlüssel = PBKDF2-SHA-256 (600.000 Runden) aus dem Hauptkennwort, Verschlüsselung AES-256-GCM mit frischem IV bei jedem Speichern.
// Entsperrt liegt nur der abgeleitete Schlüssel in chrome.storage.session (Arbeitsspeicher, weg beim Schließen von Chrome),
// nie das Kennwort. Sperre nach Untätigkeit über chrome.alarms.
// Fehlversuche werden an ALLEN Stellen gezählt (Entsperren, Passwort ändern, Sicherung einspielen) und liegen in
// chrome.storage.local, überleben also einen Neustart von Chrome. Ein Rücksetzen auf einen älteren Tresorstand wird erkannt.

const RUNDEN = 600000;
export const MIN_LAENGE = 12;
// Obergrenze für die beim Lesen akzeptierten Runden: schützt davor, dass ein manipuliertes runden-Feld das Entsperren aufhält.
export const MAX_RUNDEN = 5000000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64 = {
  aus(buf) { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); },
  ein(str) { const s = atob(str); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; },
};

// ── Kennwortprüfung: Länge, Sperrliste, Zeichenvielfalt ──
const SPERRLISTE = new Set([
  'passwort', 'kennwort', 'geheim', 'admin', 'benutzer', 'letmein', 'willkommen', 'qwertz', 'qwerty',
  'asdfgh', 'schatz', 'sonnenschein', 'devindev', 'authenticator', 'verlegerei', 'chromeextension',
]);
const REIHEN = ['123456', 'abcdef', 'qwertz', 'asdfgh', '111111'];

export function kennwortPruefen(kennwort) {
  if (typeof kennwort !== 'string' || kennwort.length < MIN_LAENGE) {
    throw new Error(`Das Passwort braucht mindestens ${MIN_LAENGE} Zeichen.`);
  }
  const klein = kennwort.toLowerCase();
  if (SPERRLISTE.has(klein)) throw new Error('Dieses Passwort steht auf der Liste der zu leichten Passwörter. Bitte ein anderes wählen.');
  if (/^(.)\1+$/.test(kennwort) || /^\d+$/.test(kennwort)) throw new Error('Dieses Passwort ist zu einförmig (nur eine Ziffer oder ein Zeichen wiederholt).');
  if (REIHEN.some((m) => klein.includes(m))) throw new Error('Dieses Passwort enthält eine einfache Reihe (z. B. 123456, qwertz). Bitte ein anderes wählen.');
  const arten = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(kennwort)).length;
  if (arten < 3 && kennwort.length < 16) {
    throw new Error('Das Passwort braucht mindestens drei Zeichenarten (groß, klein, Ziffer, Sonderzeichen) oder 16 Zeichen Länge.');
  }
}

async function ableiten(kennwort, salz, runden) {
  const basis = await crypto.subtle.importKey('raw', enc.encode(kennwort), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: runden }, basis, 256);
  return new Uint8Array(bits);
}

async function aesSchluessel(roh) {
  return crypto.subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function verschluesseln(roh, daten) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await aesSchluessel(roh);
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(daten)));
  return { iv: b64.aus(iv), daten: b64.aus(c) };
}

async function entschluesseln(roh, blatt) {
  const k = await aesSchluessel(roh);
  const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.ein(blatt.iv) }, k, b64.ein(blatt.daten));
  return JSON.parse(dec.decode(p));
}

/** Runden sind nicht authentifiziert – deshalb beim Lesen auf einen sinnvollen Bereich begrenzen statt blind abzuleiten. */
function rundenPruefen(t) {
  const r = t?.runden;
  if (!Number.isInteger(r) || r < 100000 || r > MAX_RUNDEN) {
    throw new Error(`Der Tresor hat ungültige Einstellungen (Runden: ${r}). Bitte eine Sicherung einspielen.`);
  }
  return r;
}

export const leer = () => ({ v: 1, codes: [], verbindungen: [], einstellungen: { sperreMinuten: 15 } });

export async function eingerichtet() {
  const { tresor } = await chrome.storage.local.get('tresor');
  return !!tresor;
}

// ── Rücksetzschutz: der Tresor trägt einen fortlaufenden Stand; der höchste gesehene Wert wird gespiegelt. ──
async function standMaxWert() {
  const { standMax } = await chrome.storage.local.get('standMax');
  return Number.isInteger(standMax) ? standMax : 0;
}

async function standPruefen(t) {
  const stand = Number.isInteger(t?.stand) ? t.stand : 0;
  const max = await standMaxWert();
  if (max > stand) {
    throw new Error('Der Tresor ist ein älterer Stand (Zurücksetzen erkannt). Bitte die aktuelle Sicherung einspielen.');
  }
}

async function standMerken(stand) {
  if (stand > (await standMaxWert())) await chrome.storage.local.set({ standMax: stand });
}

/** Tresor anlegen; `start` = Anfangsdaten (z. B. übernommene unverschlüsselte Altdaten). */
export async function einrichten(kennwort, start = leer()) {
  if (await eingerichtet()) throw new Error('Der Tresor ist schon eingerichtet.');
  kennwortPruefen(kennwort);
  const salz = crypto.getRandomValues(new Uint8Array(16));
  const roh = await ableiten(kennwort, salz, RUNDEN);
  const stand = (await standMaxWert()) + 1;
  const blatt = await verschluesseln(roh, start);
  await chrome.storage.local.set({ tresor: { v: 1, salz: b64.aus(salz), runden: RUNDEN, stand, ...blatt }, standMax: stand });
  await merken(roh);
}

// Bremse gegen Durchprobieren: ab dem 3. Fehlversuch wachsende Wartezeit (max. 60 s).
// Gilt für JEDEN Weg, auf dem ein Kennwort geprüft wird, und liegt in chrome.storage.local – ein Neustart von Chrome
// verschenkt also keine drei frischen Versuche mehr.
async function bremse() {
  const { bremse: f } = await chrome.storage.local.get('bremse');
  const warten = f?.bis ? Math.ceil((f.bis - Date.now()) / 1000) : 0;
  if (warten > 0) throw new Error(`Zu viele Fehlversuche. Bitte ${warten} s warten.`);
  return Number(f?.n) || 0;
}

async function fehlschlag(n) {
  const neu = (Number(n) || 0) + 1;
  const bis = neu >= 3 ? Date.now() + Math.min(60000, 1000 * 2 ** (neu - 2)) : 0;
  await chrome.storage.local.set({ bremse: { n: neu, bis, zuletzt: new Date().toISOString() } });
}

async function bremseLoeschen() {
  await chrome.storage.local.remove('bremse');
  await chrome.storage.session.remove('fehlversuche');
}

export async function entsperren(kennwort) {
  const { tresor } = await chrome.storage.local.get('tresor');
  if (!tresor) throw new Error('Noch kein Tresor eingerichtet.');
  const n = await bremse();
  rundenPruefen(tresor);
  await standPruefen(tresor);
  const roh = await ableiten(String(kennwort || ''), b64.ein(tresor.salz), tresor.runden);
  try {
    await entschluesseln(roh, tresor);
  } catch {
    await fehlschlag(n);
    throw new Error('Das Passwort ist falsch.');
  }
  await bremseLoeschen();
  await standMerken(Number.isInteger(tresor.stand) ? tresor.stand : 0);
  await merken(roh);
}

/** Alles löschen (Passwort vergessen). Entschlüsselt nichts und gibt nichts preis – keine Hintertür, nur Neuanfang. */
export async function zuruecksetzen() {
  await chrome.storage.local.remove(['tresor', 'standMax', 'bremse']);
  await chrome.storage.session.remove(['schluessel', 'fehlversuche']);
  await chrome.alarms.clear('sperre');
}

async function merken(roh) {
  await chrome.storage.session.set({ schluessel: b64.aus(roh) });
  await aktivitaet();
}

export async function sperren() {
  await chrome.storage.session.remove('schluessel');
  await chrome.alarms.clear('sperre');
}

export async function offen() {
  const { schluessel } = await chrome.storage.session.get('schluessel');
  return !!schluessel;
}

/** Untätigkeits-Uhr neu starten (bei jeder Bedienung). */
export async function aktivitaet() {
  const { schluessel } = await chrome.storage.session.get('schluessel');
  if (!schluessel) return;
  const d = await lesen().catch(() => null);
  const wert = Number(d?.einstellungen?.sperreMinuten ?? 15);
  // 0 = erst sperren, wenn Chrome geschlossen wird (chrome.storage.session ist dann leer)
  if (wert === 0) { await chrome.alarms.clear('sperre'); return; }
  const min = Math.max(1, Math.min(1440, Number.isFinite(wert) ? wert : 15));
  await chrome.alarms.create('sperre', { delayInMinutes: min });
}

async function schluesselRoh() {
  const { schluessel } = await chrome.storage.session.get('schluessel');
  if (!schluessel) throw new Error('GESPERRT');
  return b64.ein(schluessel);
}

export async function lesen() {
  const roh = await schluesselRoh();
  const { tresor } = await chrome.storage.local.get('tresor');
  rundenPruefen(tresor);
  return entschluesseln(roh, tresor);
}

// Schreibvorgänge nacheinander, damit sich zwei Änderungen (z. B. Token-Erneuerung + neuer Code) nicht überschreiben.
let kette = Promise.resolve();
export function aendern(fn) {
  const lauf = kette.then(async () => {
    const roh = await schluesselRoh();
    const { tresor } = await chrome.storage.local.get('tresor');
    rundenPruefen(tresor);
    const daten = await entschluesseln(roh, tresor);
    const ergebnis = await fn(daten);
    const blatt = await verschluesseln(roh, daten);
    const stand = (Number.isInteger(tresor.stand) ? tresor.stand : 0) + 1;
    await chrome.storage.local.set({ tresor: { ...tresor, ...blatt, stand }, standMax: stand });
    return ergebnis;
  });
  kette = lauf.catch(() => {});
  return lauf;
}

/** Hauptkennwort wechseln (neues Salz, alles neu verschlüsselt). Nur bei offener Sitzung – sonst wäre der gesperrte
    Zustand über diesen Weg zu umgehen. */
export async function kennwortWechseln(alt, neu) {
  if (!(await offen())) throw new Error('GESPERRT');
  kennwortPruefen(neu);
  const { tresor } = await chrome.storage.local.get('tresor');
  const n = await bremse();
  rundenPruefen(tresor);
  const altRoh = await ableiten(String(alt || ''), b64.ein(tresor.salz), tresor.runden);
  let daten;
  try { daten = await entschluesseln(altRoh, tresor); } catch { await fehlschlag(n); throw new Error('Das bisherige Passwort ist falsch.'); }
  await bremseLoeschen();
  const salz = crypto.getRandomValues(new Uint8Array(16));
  const roh = await ableiten(neu, salz, RUNDEN);
  const stand = (Number.isInteger(tresor.stand) ? tresor.stand : 0) + 1;
  const blatt = await verschluesseln(roh, daten);
  await chrome.storage.local.set({ tresor: { v: 1, salz: b64.aus(salz), runden: RUNDEN, stand, ...blatt }, standMax: stand });
  await merken(roh);
}

/** Sicherung = der verschlüsselte Tresor, so wie er gespeichert ist (ohne Kennwort nutzlos). */
export async function sicherung() {
  const { tresor } = await chrome.storage.local.get('tresor');
  return { art: 'devindev-authenticator-sicherung', v: 1, erstellt: new Date().toISOString(), tresor };
}

/** Sicherung einspielen: nur wenn sie sich mit dem angegebenen Kennwort öffnen lässt; ersetzt den aktuellen Tresor.
    Ein Fehlversuch zählt in dieselbe Bremse wie das Entsperren. Der Stand wird auf den aktuellen Wert gehoben,
    damit ein absichtlich eingespielter älterer Stand nicht als Rücksetzangriff gilt. */
export async function wiederherstellen(datei, kennwort) {
  const t = datei?.tresor;
  if (datei?.art !== 'devindev-authenticator-sicherung' || !t?.salz || !t?.iv || !t?.daten || !Number.isInteger(t?.runden) || t.runden < 100000) {
    throw new Error('Keine gültige Sicherung des DEVinDEV Authenticators.');
  }
  rundenPruefen(t);
  const n = await bremse();
  const roh = await ableiten(String(kennwort || ''), b64.ein(t.salz), t.runden);
  try { await entschluesseln(roh, t); } catch { await fehlschlag(n); throw new Error('Das Passwort passt nicht zur Sicherung.'); }
  await bremseLoeschen();
  const stand = Math.max(await standMaxWert(), Number.isInteger(t.stand) ? t.stand : 0) + 1;
  await chrome.storage.local.set({ tresor: { v: 1, salz: t.salz, runden: t.runden, stand, iv: t.iv, daten: t.daten }, standMax: stand });
  await merken(roh);
}
