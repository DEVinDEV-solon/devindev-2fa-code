// Prüfstand: lädt popup.html mit der chrome.*-Attrappe in ein iframe und führt automatische Prüfungen gegen background.js aus.
// Nur für die lokale Entwicklung; Testpasswörter sind Wegwerfwerte ohne Bedeutung.
const $ = (s) => document.querySelector(s);
const basis = new URL('../', location.href).href;
const bericht = $('#bericht');
const zeile = (text, ok = true) => { const p = document.createElement('div'); p.className = ok ? 'ok' : 'nein'; p.textContent = `${ok ? '✓' : '✗'} ${text}`; bericht.append(p); };

async function seite(datei, meta = '') {
  const html = await (await fetch(`${basis}${datei}`, { cache: 'no-store' })).text();
  return html
    .replace('<head>', `<head><base href="${basis}">${meta}`)
    .replace('<script type="module" src="ui.js"></script>', '<script type="module" src="pruefung/attrappe.js"></script>');
}

// ?seite=app lädt die volle Seite (app.html) statt des Popups
const SEITE = new URLSearchParams(location.search).get('seite') === 'app' ? 'app.html' : 'popup.html';
async function popupLaden() { $('#popup').srcdoc = await seite(SEITE); }
const NS_POPUP = 'attrappe_local_popup';

$('#neu-laden').addEventListener('click', popupLaden);
$('#alarm').addEventListener('click', () => $('#popup').contentWindow.__alarmAusloesen?.('sperre'));
$('#neustart').addEventListener('click', () => { window.__attrappeSession = {}; popupLaden(); });
$('#leeren').addEventListener('click', () => { localStorage.removeItem(NS_POPUP); window.__attrappeSession = {}; popupLaden(); });
$('#altdaten').addEventListener('click', () => {
  // Muster eines alten, unverschlüsselten Speicherstands (Beispielschlüssel aus Anleitungen, kein echtes Konto)
  const a = JSON.parse(localStorage.getItem(NS_POPUP) || '{}');
  a.codes = [{ issuer: 'Altdienst', account: 'alt@example.com', secret: 'JBSWY3DPEHPK3PXP' }];
  localStorage.setItem(NS_POPUP, JSON.stringify(a));
  popupLaden();
});
$('#nach-oben').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

// ── Automatische Prüfung in einem unsichtbaren zweiten Rahmen (eigener Speicher „test“) ──
function b32(bytes) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, wert = 0, out = '';
  for (const b of bytes) { wert = (wert << 8) | b; bits += 8; while (bits >= 5) { out += abc[(wert >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += abc[(wert << (5 - bits)) & 31];
  return out;
}

async function pruefen() {
  bericht.replaceChildren();
  localStorage.removeItem('attrappe_local_test');
  window.__attrappeSession.test = {};
  const f = document.createElement('iframe');
  f.style.display = 'none';
  f.srcdoc = (await seite('popup.html', '<meta name="ns" content="test"><meta name="ohne-ui" content="1">'));
  document.body.append(f);
  for (let i = 0; i < 100 && !f.contentWindow?.__bereit; i++) await new Promise((r) => setTimeout(r, 50));
  const w = f.contentWindow;
  const send = (art, d = {}) => w.chrome.runtime.sendMessage({ art, ...d });
  const totp = await import(`${basis}lib/totp.js`);
  const roh = () => localStorage.getItem('attrappe_local_test') || '';
  const pw = 'Pruefstand-Wegwerf-1';
  const pruefe = (bed, text) => zeile(text, !!bed);
  try {
    // 1. TOTP gegen RFC-6238-Testvektoren
    const enc = new TextEncoder();
    const s1 = b32(enc.encode('12345678901234567890'));
    const s256 = b32(enc.encode('12345678901234567890123456789012'));
    const s512 = b32(enc.encode('1234567890123456789012345678901234567890123456789012345678901234'));
    const v = [
      [s1, 'SHA1', 59, '94287082'], [s1, 'SHA1', 1111111109, '07081804'], [s1, 'SHA1', 2000000000, '69279037'],
      [s256, 'SHA256', 59, '46119246'], [s512, 'SHA512', 59, '90693936'],
    ];
    for (const [g, a, t, soll] of v) pruefe(await totp.code({ geheimnis: g, algorithmus: a, stellen: 8, periode: 30 }, t * 1000) === soll, `RFC 6238 ${a} T=${t} → ${soll}`);

    // 2. Altdaten + Einrichten
    localStorage.setItem('attrappe_local_test', JSON.stringify({ thema: 'dunkel', codes: [{ issuer: 'Altdienst', account: 'alt@example.com', secret: 'JBSWY3DPEHPK3PXP' }], kaputt: [{ secret: '!!kein-base32!!' }] }));
    let z = (await send('zustand')).d;
    pruefe(!z.eingerichtet && z.altbestand === 2, `Vor dem Festlegen: nicht eingerichtet, 2 Alteinträge erkannt (${z.altbestand})`);
    let r = await send('einrichten', { kennwort: 'kurz' });
    pruefe(!r.ok && /mindestens/.test(r.fehler), 'Zu kurzes Passwort abgelehnt');
    r = await send('einrichten', { kennwort: pw });
    pruefe(r.ok && r.d.uebernommen === 1 && r.d.fehler === 1, `Festlegen: 1 übernommen, 1 unlesbar belassen (${JSON.stringify(r.d)})`);
    const lokal = JSON.parse(roh());
    pruefe(!('codes' in lokal) && 'kaputt' in lokal && lokal.thema === 'dunkel', 'Übernommener Klartext gelöscht, unlesbarer Eintrag und Thema unverändert');
    pruefe(!roh().includes('JBSWY3DPEHPK3PXP') && !roh().includes(pw), 'Kein Klartext-Schlüssel und kein Passwort in chrome.storage.local');
    pruefe(!JSON.stringify(window.__attrappeSession.test).includes(pw), 'Kein Passwort in chrome.storage.session (nur abgeleiteter Schlüssel)');

    // 3. Codes anlegen
    for (const [aussteller, name, g] of [['Zeta', 'z@example.com', 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'], ['alpha', 'a@example.com', 'MFRGGZDFMZTWQ2LKNNWG23TPOBYXE43U'], ['Mitte', '', 'ONSWG4TFOQYTEMZUGU3DOOBZ'], ['Mitte-Kopie', '', 'ONSWG4TFOQYTEMZUGU3DOOBZ']]) {
      r = await send('code_neu', { eintrag: { aussteller, name, geheimnis: g } });
      if (!r.ok) zeile(`code_neu ${aussteller}: ${r.fehler}`, false);
    }
    r = await send('code_neu', { eintrag: { uri: 'otpauth://totp/Beispiel:b%40example.com?secret=KRUGS4ZANFZSAYJAORSXG5A&issuer=Beispiel&digits=6&period=30' } });
    pruefe(r.ok, 'otpauth://-Adresse übernommen');
    let codes = (await send('codes')).d;
    pruefe(codes.length === 6, `6 Einträge vorhanden (${codes.length})`);
    const jetzt = Date.now();
    const zeta = codes.find((c) => c.aussteller === 'Zeta');
    const soll = await totp.code({ geheimnis: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' }, jetzt);
    const sollVorher = await totp.code({ geheimnis: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' }, jetzt - 2000);
    pruefe(zeta.code === soll || zeta.code === sollVorher, `Code korrekt (${zeta.code})`);
    pruefe(codes.filter((c) => c.doppelt).map((c) => c.aussteller).sort().join() === 'Mitte,Mitte-Kopie', 'Doppelte Schlüssel markiert');
    pruefe(!JSON.stringify(codes).includes('GEZDGNBVGY3TQOJQ'), 'Oberfläche bekommt keine Schlüssel, nur Codes');

    // 4. Sortieren A–Z (wie der Knopf) + Sperren/Entsperren
    const az = [...codes].sort((a, b) => (a.aussteller || a.name).localeCompare(b.aussteller || b.name, 'de', { sensitivity: 'base' })).map((c) => c.id);
    await send('codes_reihenfolge', { ids: az });
    await send('codes_reihenfolge', { ids: [az[1], az[0], 'gibt-es-nicht'] }); // ersten beiden tauschen, Rest anhängen
    await send('sperren');
    z = (await send('zustand')).d;
    r = await send('codes');
    pruefe(!z.offen && !r.ok && r.fehler === 'GESPERRT', 'Nach Sperren: keine Codes');
    r = await send('entsperren', { kennwort: 'falsches-Passwort-123' });
    pruefe(!r.ok && /falsch/.test(r.fehler), 'Falsches Passwort abgelehnt');
    r = await send('entsperren', { kennwort: pw });
    pruefe(r.ok, 'Richtiges Passwort entsperrt');
    codes = (await send('codes')).d;
    const erwartet = [az[1], az[0], ...az.slice(2)];
    pruefe(codes.map((c) => c.id).join() === erwartet.join(), `Reihenfolge bleibt nach Sperren erhalten (${codes.map((c) => c.aussteller).join(', ')})`);

    // 5. Umbenennen + Löschen bleiben erhalten (auch nach „Chrome-Neustart“)
    r = await send('code_umbenennen', { id: zeta.id, aussteller: '', name: '' });
    pruefe(!r.ok, 'Leerer Name abgelehnt');
    await send('code_umbenennen', { id: zeta.id, aussteller: 'Zeta Neu', name: 'neu@example.com' });
    const kopie = codes.find((c) => c.aussteller === 'Mitte-Kopie');
    await send('code_loeschen', { id: kopie.id });
    window.__attrappeSession.test = {};
    z = (await send('zustand')).d;
    pruefe(z.eingerichtet && !z.offen, 'Nach „Chrome-Neustart“ gesperrt');
    await send('entsperren', { kennwort: pw });
    codes = (await send('codes')).d;
    pruefe(codes.some((c) => c.aussteller === 'Zeta Neu' && c.name === 'neu@example.com'), 'Umbenennung bleibt erhalten');
    pruefe(codes.length === 5 && !codes.some((c) => c.id === kopie.id) && !codes.some((c) => c.doppelt), 'Löschen bleibt erhalten, keine Doppelten mehr');

    // 6. Automatische Sperre
    await send('einstellungen', { sperreMinuten: 5 });
    pruefe(!!(await w.chrome.alarms.get('sperre')), 'Sperre nach 5 min geplant');
    await send('einstellungen', { sperreMinuten: 0 });
    pruefe(!(await w.chrome.alarms.get('sperre')) && (await send('einstellungen_lesen')).d.sperreMinuten === 0, '„Erst beim Schließen von Chrome“: kein Alarm');
    await send('einstellungen', { sperreMinuten: 15 });
    w.__alarmAusloesen('sperre');
    await new Promise((res) => setTimeout(res, 50));
    pruefe(!(await send('zustand')).d.offen, 'Sperr-Alarm sperrt');

    // 7. Bremse gegen Durchprobieren
    for (let i = 0; i < 3; i++) await send('entsperren', { kennwort: `falsch-${i}-xxxxxxx` });
    r = await send('entsperren', { kennwort: pw });
    pruefe(!r.ok && /warten/.test(r.fehler), `Nach 3 Fehlversuchen Wartezeit (${r.fehler})`);
    // Die Bremse liegt jetzt in chrome.storage.local und überlebt einen Neustart – für den Test gezielt löschen
    const bremseWeg = () => { const l = JSON.parse(roh() || '{}'); delete l.bremse; localStorage.setItem('attrappe_local_test', JSON.stringify(l)); };
    const bremseN = () => (JSON.parse(roh() || '{}').bremse || {}).n || 0;
    bremseWeg();
    pruefe((await send('entsperren', { kennwort: pw })).ok, 'Danach entsperrbar');

    // 7b. Fehlversuche zählen auch auf den Nebenwegen; gesperrt ist kein Passwortwechsel möglich
    const sicherungJetzt = (await send('sicherung')).d;
    bremseWeg();
    await send('wiederherstellen', { datei: sicherungJetzt, kennwort: 'falsch-xxxx-nope' });
    pruefe(bremseN() === 1, `Fehlversuch beim Einspielen einer Sicherung wird gezählt (${bremseN()})`);
    await send('kennwort_wechseln', { alt: 'falsch-xxxx-nope', neu: 'Neues-Wegwerf-Passwort-3' });
    pruefe(bremseN() === 2, `Fehlversuch beim Passwortwechsel wird gezählt (${bremseN()})`);
    await send('sperren');
    r = await send('kennwort_wechseln', { alt: pw, neu: 'Neues-Wegwerf-Passwort-3' });
    pruefe(!r.ok && r.fehler === 'GESPERRT', 'Passwortwechsel bei gesperrter Sitzung abgelehnt');
    await send('entsperren', { kennwort: pw });

    // 8. Passwort ändern, Sicherung, Wiederherstellen
    const sicherung = (await send('sicherung')).d;
    pruefe(!JSON.stringify(sicherung).includes('GEZDGNBVGY3TQOJQ'), 'Sicherung enthält keinen Klartext');
    r = await send('kennwort_wechseln', { alt: 'falsch-falsch-falsch', neu: 'Neues-Wegwerf-Passwort-2' });
    pruefe(!r.ok, 'Passwortwechsel mit falschem alten Passwort abgelehnt');
    r = await send('kennwort_wechseln', { alt: pw, neu: 'Neues-Wegwerf-Passwort-2' });
    pruefe(r.ok, 'Passwort gewechselt');
    await send('sperren');
    pruefe(!(await send('entsperren', { kennwort: pw })).ok && (await send('entsperren', { kennwort: 'Neues-Wegwerf-Passwort-2' })).ok, 'Nur noch das neue Passwort gilt');
    r = await send('wiederherstellen', { datei: sicherung, kennwort: pw });
    pruefe(r.ok && (await send('codes')).d.length === 5, 'Sicherung mit ihrem Passwort eingespielt');

    // 8b. Schwache Kennwörter werden abgelehnt
    for (const [p, warum] of [['1111111111111', 'nur Ziffern'], ['Authenticator', 'Sperrliste'], ['abcdefghijklm', 'Buchstabenreihe'], ['nurkleinbuch12', 'zu wenige Zeichenarten']]) {
      const rr = await send('kennwort_wechseln', { alt: pw, neu: p });
      pruefe(!rr.ok && /Passwort/.test(rr.fehler), `Schwaches Passwort abgelehnt (${warum}): ${rr.fehler}`);
    }

    // 8c. Unplausible Runden werden abgelehnt statt berechnet
    const vorher = JSON.parse(roh());
    localStorage.setItem('attrappe_local_test', JSON.stringify({ ...vorher, tresor: { ...vorher.tresor, runden: 999999999 } }));
    r = await send('codes');
    pruefe(!r.ok && /Runden/.test(r.fehler), `Unplausible Runden abgelehnt (${r.fehler})`);
    localStorage.setItem('attrappe_local_test', JSON.stringify(vorher));

    // 8d. Rücksetzen auf einen älteren Tresorstand wird erkannt (der gespiegelte Höchststand bleibt stehen)
    await send('code_neu', { eintrag: { aussteller: 'Rollback', name: 'r@example.com', geheimnis: 'MFRGGZDFMZTWQ2LKNNWG23TPOBYXE43U' } });
    const mitNeuem = JSON.parse(roh());
    localStorage.setItem('attrappe_local_test', JSON.stringify({ ...mitNeuem, tresor: vorher.tresor }));
    await send('sperren');
    r = await send('entsperren', { kennwort: pw });
    pruefe(!r.ok && /älterer Stand/.test(r.fehler), `Älterer Tresorstand erkannt (${r.fehler})`);
    localStorage.setItem('attrappe_local_test', JSON.stringify(mitNeuem));
    await send('entsperren', { kennwort: pw });

    // 9. Zurücksetzen
    r = await send('zuruecksetzen', { bestaetigung: 'ja' });
    pruefe(!r.ok, 'Zurücksetzen ohne „LÖSCHEN“ abgelehnt');
    r = await send('zuruecksetzen', { bestaetigung: 'LÖSCHEN' });
    z = (await send('zustand')).d;
    pruefe(r.ok && !z.eingerichtet && !z.offen && !roh().includes('"tresor"'), 'Zurücksetzen löscht den Tresor');
  } catch (e) {
    zeile(`Abbruch: ${e.message}`, false);
  }
  const fehler = bericht.querySelectorAll('.nein').length;
  const gesamt = bericht.children.length;
  const s = document.createElement('div');
  s.className = fehler ? 'nein' : 'ok';
  s.textContent = `${gesamt - fehler}/${gesamt} bestanden`;
  bericht.prepend(s);
  f.remove();
  window.__pruefungFertig = { gesamt, fehler };
}
$('#tests').addEventListener('click', pruefen);
window.__pruefen = pruefen;

window.__attrappeSession ??= {};
popupLaden();
