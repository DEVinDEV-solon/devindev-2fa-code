// DEVinDEV Authenticator · TOTP nach RFC 6238 (HOTP RFC 4226) mit WebCrypto; otpauth://-Adressen lesen.

const ALGO = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' };

export function base32(text) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const s = String(text || '').toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  if (!s || /[^A-Z2-7]/.test(s)) throw new Error('Der Schlüssel ist kein gültiges Base32 (nur A–Z und 2–7).');
  let bits = 0, wert = 0;
  const aus = [];
  for (const z of s) {
    wert = (wert << 5) | abc.indexOf(z);
    bits += 5;
    if (bits >= 8) { aus.push((wert >>> (bits - 8)) & 255); bits -= 8; }
  }
  if (aus.length < 10) throw new Error('Der Schlüssel ist zu kurz (mindestens 16 Base32-Zeichen).');
  return new Uint8Array(aus);
}

export async function code(eintrag, zeit = Date.now()) {
  const periode = eintrag.periode || 30;
  const zaehler = Math.floor(zeit / 1000 / periode);
  const msg = new Uint8Array(8);
  let z = zaehler;
  for (let i = 7; i >= 0; i--) { msg[i] = z & 255; z = Math.floor(z / 256); }
  const k = await crypto.subtle.importKey('raw', base32(eintrag.geheimnis), { name: 'HMAC', hash: ALGO[eintrag.algorithmus] || 'SHA-1' }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', k, msg));
  const o = h[h.length - 1] & 15;
  const bin = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  const stellen = eintrag.stellen || 6;
  return String(bin % 10 ** stellen).padStart(stellen, '0');
}

export function restSekunden(eintrag, zeit = Date.now()) {
  const p = eintrag.periode || 30;
  return p - (Math.floor(zeit / 1000) % p);
}

/** Eintrag prüfen und vereinheitlichen (aus Formular oder otpauth://). */
export function eintragAus(roh) {
  let e = { ...roh };
  if (typeof roh.uri === 'string' && roh.uri.trim()) e = { ...otpauth(roh.uri.trim()), ...stripLeer(roh, ['uri']) };
  const geheimnis = String(e.geheimnis || '').toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  base32(geheimnis);
  const stellen = Number(e.stellen) || 6;
  const periode = Number(e.periode) || 30;
  const algorithmus = String(e.algorithmus || 'SHA1').toUpperCase().replace('-', '');
  if (![6, 7, 8].includes(stellen)) throw new Error('Stellen: 6, 7 oder 8.');
  if (periode < 10 || periode > 120) throw new Error('Periode: 10 bis 120 Sekunden.');
  if (!ALGO[algorithmus]) throw new Error('Algorithmus: SHA1, SHA256 oder SHA512.');
  const name = String(e.name || '').trim().slice(0, 80);
  const aussteller = String(e.aussteller || '').trim().slice(0, 60);
  if (!name && !aussteller) throw new Error('Bitte einen Namen oder Aussteller angeben.');
  return { id: crypto.randomUUID(), name, aussteller, geheimnis, stellen, periode, algorithmus, angelegt: new Date().toISOString() };
}

function stripLeer(o, ohne) {
  const r = {};
  for (const [k, v] of Object.entries(o)) if (!ohne.includes(k) && v !== '' && v != null) r[k] = v;
  return r;
}

export function otpauth(uri) {
  let u;
  try { u = new URL(uri); } catch { throw new Error('Keine gültige otpauth://-Adresse.'); }
  if (u.protocol !== 'otpauth:') throw new Error('Die Adresse muss mit otpauth:// beginnen.');
  // In Chrome landet bei unbekannten Schemata „totp“ im pathname (//totp/Label) – beide Formen abfangen
  const pfad = decodeURIComponent((u.host ? u.host + u.pathname : u.pathname).replace(/^\/+/, ''));
  const [typ, ...rest] = pfad.split('/');
  if (typ.toLowerCase() !== 'totp') throw new Error('Nur zeitbasierte Codes (totp) werden unterstützt.');
  const label = rest.join('/');
  const p = u.searchParams;
  let aussteller = p.get('issuer') || '';
  let name = label;
  const i = label.indexOf(':');
  if (i > 0) { if (!aussteller) aussteller = label.slice(0, i); name = label.slice(i + 1); }
  return {
    name: name.trim(), aussteller: aussteller.trim(), geheimnis: p.get('secret') || '',
    algorithmus: p.get('algorithm') || 'SHA1', stellen: p.get('digits') || 6, periode: p.get('period') || 30,
  };
}
