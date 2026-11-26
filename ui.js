// DEVinDEV Authenticator · Oberfläche für Popup (popup.html) und volle Seite (app.html).
// Texte nur über textContent, keine Inline-Skripte (CSP). Geheimnisse sieht die Oberfläche nie, nur fertige Codes.
const VOLL = document.body.dataset.ansicht === 'voll';
const PLATTFORM = document.body.dataset.plattform || 'chrome'; // chrome | android | pwa (Web-App, z. B. iPhone)
const ANDROID = PLATTFORM === 'android';
const APP = PLATTFORM !== 'chrome';
const BEENDEN = APP ? 'Beenden der App' : 'Schließen von Chrome';
const $ = (s) => document.querySelector(s);

function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kinder) if (k != null && k !== false) e.append(k);
  return e;
}

// ── Symbole (SVG per DOM, keine fremden Dateien) ──
const PFADE = {
  auge: ['M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z'],
  augeZu: ['M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94', 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19', 'M14.12 14.12a3 3 0 1 1-4.24-4.24', 'M1 1l22 22'],
  hilfe: ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', 'M12 17h.01'],
  schloss: ['M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  aufklappen: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
  sonne: ['M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10z', 'M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42'],
  mond: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
  monitor: ['M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', 'M8 21h8M12 17v4'],
  kopieren: ['M10 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z', 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'],
  stift: ['M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z'],
  muell: ['M3 6h18', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6', 'M10 11v6M14 11v6', 'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2'],
  hoch: ['M18 15l-6-6-6 6'],
  runter: ['M6 9l6 6 6-6'],
  griff: ['M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01'],
  plus: ['M12 5v14M5 12h14'],
  haken: ['M20 6L9 17l-5-5'],
  kreuz: ['M18 6L6 18M6 6l12 12'],
  qr: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h2v2h-2z', 'M18 18h2v2h-2z', 'M14 18h2M18 14h2', 'M7 7h.01M17 7h.01M7 17h.01'],
  kamera: ['M22 18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l2-3h6l2 3h3a2 2 0 0 1 2 2z', 'M12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7z'],
  bild: ['M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', 'M3 16l5-5 4 4 3-3 6 6', 'M15.5 8.5h.01'],
};
function ic(name, groesse) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ic');
  s.setAttribute('aria-hidden', 'true');
  if (name === 'griff') s.setAttribute('stroke-width', '3');
  if (groesse) { s.style.width = `${groesse}px`; s.style.height = `${groesse}px`; }
  for (const d of PFADE[name] || []) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); s.append(p); }
  return s;
}

// ── Erscheinungsbild: hell / dunkel / system (nicht geheim, daher unverschlüsselt in chrome.storage.local) ──
const THEMEN = [['system', 'System', 'monitor'], ['hell', 'Hell', 'sonne'], ['dunkel', 'Dunkel', 'mond']];
function themaSetzen(t, speichern = true) {
  if (!THEMEN.some((x) => x[0] === t)) t = 'system';
  document.documentElement.dataset.thema = t;
  const [, label, symbol] = THEMEN.find((x) => x[0] === t);
  const k = $('#thema');
  if (k) { k.replaceChildren(ic(symbol)); k.title = `Erscheinungsbild: ${label} (klicken zum Wechseln)`; }
  for (const b of document.querySelectorAll('[data-thema-wahl]')) b.setAttribute('aria-pressed', String(b.dataset.themaWahl === t));
  if (speichern) chrome.storage.local.set({ thema: t });
}

async function senden(art, daten = {}) {
  const r = await chrome.runtime.sendMessage({ art, ...daten });
  if (!r?.ok) {
    if (r?.fehler === 'GESPERRT') { await start(); throw new Error('Gesperrt.'); }
    throw new Error(r?.fehler || 'Keine Antwort vom Hintergrund.');
  }
  return r.d;
}

function meldung(text, art = 'ok') {
  const m = $('#meldung');
  m.textContent = text;
  m.className = `meldung ${art}`;
  m.hidden = !text;
  clearTimeout(meldung.t);
  if (text && art === 'ok') meldung.t = setTimeout(() => { m.hidden = true; }, 3500);
}

globalThis.__meldung = meldung; // für die Android-Hülle (Rückmeldung nach dem Speichern)

async function tun(knopf, fn) {
  const alt = [...(knopf?.childNodes || [])];
  if (knopf) { knopf.disabled = true; knopf.textContent = '…'; }
  try { await fn(); } catch (e) { if (e.message !== 'Gesperrt.') meldung(e.message, 'fehler'); } finally { if (knopf) { knopf.disabled = false; knopf.replaceChildren(...alt); } }
}

// ── Dialoge ──
function frage(text, { titel = 'Bitte bestätigen', ja = 'OK', gefahr = false } = {}) {
  return new Promise((fertig) => {
    const d = el('dialog', { 'aria-label': titel });
    const nein = el('button', { class: 'zweit', type: 'button', text: 'Abbrechen', onclick: () => d.close('nein') });
    const jaK = el('button', { class: gefahr ? 'haupt' : 'zweit', type: 'button', text: ja, onclick: () => d.close('ja') });
    d.append(el('h3', { text: titel }), el('p', { text }), el('div', { class: 'leiste' }, nein, jaK));
    d.addEventListener('close', () => { fertig(d.returnValue === 'ja'); d.remove(); });
    document.body.append(d);
    d.showModal();
    nein.focus();
  });
}

function hilfeDialog() {
  const d = el('dialog', { class: 'hilfe', 'aria-label': 'Hilfe' });
  const zu = el('button', { class: 'zweit', type: 'button', text: 'Schließen', onclick: () => d.close() });
  d.append(
    el('h3', { text: 'DEVinDEV Authenticator' }),
    el('p', { class: 'leise', text: APP ? 'Erzeugt 2FA-Codes (TOTP) lokal auf diesem Gerät, ohne Internet. Alle Schlüssel liegen verschlüsselt (AES-256-GCM, Schlüssel per PBKDF2 aus Ihrem Passwort).' : 'Erzeugt 2FA-Codes (TOTP) lokal in Chrome. Alle Schlüssel liegen verschlüsselt (AES-256-GCM, Schlüssel per PBKDF2 aus Ihrem Passwort).' }),
    el('ul', {},
      el('li', { text: 'Code anklicken = kopieren. Dann auf der Webseite einfügen (Strg+V). Kurz vor dem Wechsel steht der nächste Code schon darunter.' }),
      el('li', { text: '„Bearbeiten“: Einträge ziehen oder mit ↑ ↓ sortieren, A–Z sortieren, umbenennen, löschen.' }),
      el('li', { text: APP ? 'Neuer Code: + und „QR-Code scannen“, oder otpauth://-Adresse bzw. Schlüssel einfügen.' : 'Neuer Code: auf der Seite mit dem QR-Code das Symbol der Erweiterung klicken, dann + und „QR-Code auf dieser Seite lesen“. Oder otpauth://-Adresse bzw. Schlüssel einfügen.' }),
      ANDROID ? el('li', { text: 'Kopierte Codes verschwinden nach 60 s aus der Zwischenablage. Bildschirmfotos der App sind gesperrt.' })
        : APP ? el('li', { text: 'Web-App: Die Daten liegen nur in dieser App auf diesem Gerät. Wird sie vom Home-Bildschirm gelöscht, sind sie weg – deshalb regelmäßig eine Sicherung speichern.' }) : el('li', { text: 'Tastenkürzel zum Öffnen: Alt+Umschalt+A.' }),
      el('li', { text: APP ? 'Sperre: automatisch nach der eingestellten Zeit, nach über 1 Minute im Hintergrund und beim Beenden der App.' : 'Sperre: automatisch nach der eingestellten Zeit und immer beim Schließen von Chrome.' })),
    el('p', { class: 'warnung' }, el('strong', { text: 'Passwort vergessen? ' }),
      'Dann lassen sich die Codes nicht wiederherstellen – auch nicht durch DEVinDEV. Es gibt keine Hintertür. Sie können nur alles löschen und die 2FA bei den Diensten neu einrichten oder eine Sicherung einspielen, deren Passwort Sie kennen.'),
    el('div', { class: 'leiste' }, zu));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  zu.focus();
}

function loeschenDialog({ titel, text }) {
  const d = el('dialog', { 'aria-label': titel });
  const eingabe = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: 'LÖSCHEN', 'aria-label': 'Zur Bestätigung LÖSCHEN eintippen' });
  const fehler = el('p', { class: 'fehlertext', role: 'alert' });
  const los = el('button', { class: 'haupt', type: 'submit', text: 'Alles löschen', disabled: true });
  eingabe.addEventListener('input', () => { los.disabled = eingabe.value.trim() !== 'LÖSCHEN'; });
  const form = el('form', { onsubmit: async (ev) => {
    ev.preventDefault();
    try {
      await senden('zuruecksetzen', { bestaetigung: eingabe.value.trim() });
      d.close();
      await start();
      meldung('Alle Daten gelöscht. Legen Sie ein neues Passwort fest.');
    } catch (e) { fehler.textContent = e.message; }
  } },
  el('p', { text }), el('p', { class: 'leise', text: 'Zur Bestätigung LÖSCHEN eintippen:' }), eingabe, fehler,
  el('div', { class: 'leiste' }, el('button', { class: 'zweit', type: 'button', text: 'Abbrechen', onclick: () => d.close() }), los));
  d.append(el('h3', { text: titel }), form);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  eingabe.focus();
}

// ── Passwortfeld mit Auge ──
function pwFeld(attr) {
  const input = el('input', { type: 'password', spellcheck: 'false', autocapitalize: 'off', ...attr });
  const auge = el('button', { type: 'button', class: 'auge', title: 'Passwort anzeigen', 'aria-label': 'Passwort anzeigen', 'aria-pressed': 'false' }, ic('augeZu'));
  auge.addEventListener('click', () => {
    const zeigen = input.type === 'password';
    input.type = zeigen ? 'text' : 'password';
    auge.replaceChildren(ic(zeigen ? 'auge' : 'augeZu'));
    auge.title = zeigen ? 'Passwort verbergen' : 'Passwort anzeigen';
    auge.setAttribute('aria-label', auge.title);
    auge.setAttribute('aria-pressed', String(zeigen));
    input.focus();
  });
  return { feld: el('div', { class: 'pw' }, input, auge), input };
}

function staerkeVon(pw, min) {
  if (pw.length < min) return { stufe: pw ? 1 : 0, text: pw ? `noch ${min - pw.length} Zeichen` : '' };
  const arten = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  // gleiche Regel wie im Tresor: mindestens drei Zeichenarten oder 16 Zeichen
  if (arten < 3 && pw.length < 16) return { stufe: 1, text: 'zu einförmig – drei Zeichenarten oder 16 Zeichen nötig' };
  const punkte = (pw.length >= 16) + (pw.length >= 20) + (arten >= 3);
  return [{ stufe: 2, text: 'ausreichend' }, { stufe: 3, text: 'gut' }, { stufe: 4, text: 'stark' }, { stufe: 4, text: 'sehr stark' }][punkte];
}

function wackeln(e) { e.classList.remove('wackeln'); void e.offsetWidth; e.classList.add('wackeln'); }

let uhr = null;
let angezeigtOffen = null;
let startNr = 0;

// ── Start: festlegen / entsperren / Tresor ──
async function start() {
  document.querySelector('dialog.scanner')?.close(); // gesperrt oder neu gezeichnet: Kamera sofort aus
  const nr = ++startNr;
  clearInterval(uhr);
  uhr = null;
  const z = await chrome.runtime.sendMessage({ art: 'zustand' }).then((r) => r.d);
  if (nr !== startNr) return; // ein späterer Aufruf zeichnet
  angezeigtOffen = z.offen;
  const inhalt = $('#inhalt');
  inhalt.replaceChildren();
  $('#reiter').hidden = !z.offen;
  $('#sperren').hidden = !z.offen;
  if (!z.eingerichtet) return festlegenAnsicht(inhalt, z);
  if (!z.offen) return entsperrenAnsicht(inhalt);
  reiter(aktuellerReiter);
}

function festlegenAnsicht(ziel, z) {
  const min = z.minLaenge || 10;
  const a = pwFeld({ autocomplete: 'new-password', placeholder: `Passwort festlegen (mind. ${min} Zeichen)`, 'aria-label': 'Neues Passwort' });
  const b = pwFeld({ autocomplete: 'new-password', placeholder: 'Passwort wiederholen', 'aria-label': 'Passwort wiederholen' });
  const balken = el('i');
  const staerke = el('div', { class: 'staerke', 'aria-hidden': 'true' }, balken);
  const stText = el('p', { class: 'leise' });
  a.input.addEventListener('input', () => {
    const s = staerkeVon(a.input.value, min);
    staerke.dataset.stufe = s.stufe;
    balken.style.width = `${s.stufe * 25}%`;
    stText.textContent = s.text ? `Stärke: ${s.text}` : '';
  });
  const verstanden = el('input', { type: 'checkbox' });
  const fehler = el('p', { class: 'fehlertext', role: 'alert' });
  const knopf = el('button', { class: 'bestaetigen voll-rot', type: 'submit', text: 'Bestätigen' });
  const form = el('form', { novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    fehler.textContent = '';
    let problem = '';
    if (a.input.value.length < min) problem = `Das Passwort braucht mindestens ${min} Zeichen. Vom alten Gerät umziehen? Dann unten „Sicherung einspielen“, dort gilt das bisherige Passwort weiter.`;
    else if (a.input.value !== b.input.value) problem = 'Die Passwörter stimmen nicht überein.';
    else if (!verstanden.checked) problem = 'Bitte bestätigen Sie den Hinweis zum vergessenen Passwort.';
    if (problem) { fehler.textContent = problem; wackeln(form); return; }
    knopf.disabled = true; knopf.textContent = 'Verschlüssele …';
    try {
      const r = await senden('einrichten', { kennwort: a.input.value });
      a.input.value = b.input.value = '';
      await start();
      if (r?.uebernommen || r?.fehler) meldung(`${r.uebernommen === 1 ? '1 vorhandener Eintrag' : `${r.uebernommen} vorhandene Einträge`} verschlüsselt übernommen${r.fehler ? `, ${r.fehler} nicht lesbar (unverändert belassen)` : ''}.`, r.fehler ? 'fehler' : 'ok');
      else meldung('Passwort festgelegt. Ihre Codes sind jetzt verschlüsselt.');
    } catch (e) { fehler.textContent = e.message; } finally { knopf.disabled = false; knopf.textContent = 'Bestätigen'; }
  } },
  a.feld, staerke, stText, b.feld,
  el('p', { class: 'warnung' }, el('strong', { text: 'Wichtig: ' }), 'Das Passwort wird nirgends gespeichert und lässt sich nicht zurücksetzen. Wer es vergisst, verliert den Zugriff auf alle Codes – es gibt keine Hintertür.'),
  el('label', { class: 'haken' }, verstanden, el('span', { text: 'Verstanden. Ich bewahre das Passwort sicher auf, z. B. in einem Passwort-Manager.' })),
  fehler, knopf);
  ziel.append(el('section', { class: 'schloss' },
    el('h2', { text: 'Passwort festlegen' }),
    el('p', { class: 'hinweis', text: 'Mit diesem Passwort werden Ihre Authentifizierungscodes verschlüsselt und später freigeschaltet.' }),
    z.altbestand ? el('p', { class: 'leise', text: z.altbestand === 1 ? '1 vorhandener Eintrag wird dabei verschlüsselt übernommen.' : `${z.altbestand} vorhandene Einträge werden dabei verschlüsselt übernommen.` }) : null,
    form,
    el('p', { class: 'leise link' }, 'Schon eine Sicherung, z. B. vom alten Gerät oder einer anderen App? Dann hier kein neues Passwort festlegen, sondern:'),
    el('button', { class: 'zweit', type: 'button', text: 'Sicherung einspielen', onclick: sicherungOeffnen })));
  a.input.focus();
}

function entsperrenAnsicht(ziel) {
  const p = pwFeld({ autocomplete: 'current-password', placeholder: 'Passwort eingeben', 'aria-label': 'Passwort' });
  const fehler = el('p', { class: 'fehlertext', role: 'alert' });
  const knopf = el('button', { class: 'bestaetigen', type: 'submit', text: 'Bestätigen' });
  const form = el('form', { onsubmit: async (ev) => {
    ev.preventDefault();
    if (!p.input.value) { p.input.focus(); return; }
    fehler.textContent = '';
    knopf.disabled = true; knopf.textContent = 'Prüfe …';
    try {
      const r = await senden('entsperren', { kennwort: p.input.value });
      p.input.value = '';
      await start();
      if (r?.uebernommen) meldung(`${r.uebernommen} ältere unverschlüsselte Einträge verschlüsselt übernommen.`);
    } catch (e) {
      fehler.textContent = e.message;
      p.input.value = '';
      wackeln(p.feld);
      p.input.focus();
    } finally { knopf.disabled = false; knopf.textContent = 'Bestätigen'; }
  } }, p.feld, fehler, knopf);
  ziel.append(el('section', { class: 'schloss' },
    el('h2', { text: 'Entsperren' }),
    el('p', { class: 'hinweis', text: 'Geben Sie Ihr Passwort ein, um Ihre Authentifizierungscodes freizuschalten.' }),
    form,
    el('a', { href: '#', class: 'link', text: 'Passwort vergessen?', onclick: (ev) => { ev.preventDefault(); loeschenDialog({
      titel: 'Passwort vergessen',
      text: 'Ohne Passwort lassen sich Ihre Codes nicht entschlüsseln – auch nicht durch DEVinDEV, es gibt keine Hintertür. Sie können nur alles löschen und neu beginnen: 2FA bei den Diensten neu einrichten oder eine Sicherung einspielen, deren Passwort Sie kennen.',
    }); } })));
  p.input.focus();
}

function adresseMerken(reiterName) { try { history.replaceState(null, '', `#${reiterName}`); } catch { /* z. B. im Prüfstand (srcdoc) */ } }

function sicherungOeffnen() {
  if (VOLL) {
    adresseMerken('einstellungen');
    let k = $('#inhalt .wiederherstellen');
    if (!k) { k = wiederherstellenKarte(); $('#inhalt').append(k); }
    k.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  else chrome.tabs.create({ url: 'app.html#einstellungen' });
}

// ── Reiter ──
let aktuellerReiter = (location.hash || '#codes').slice(1);
function reiter(name) {
  if (!['codes', 'verbindungen', 'einstellungen'].includes(name)) name = 'codes';
  aktuellerReiter = name;
  for (const b of document.querySelectorAll('#reiter button')) b.setAttribute('aria-selected', String(b.dataset.reiter === name));
  clearInterval(uhr);
  uhr = null;
  const inhalt = $('#inhalt');
  inhalt.replaceChildren();
  ({ codes: codesAnsicht, verbindungen: verbindungenAnsicht, einstellungen: einstellungenAnsicht })[name](inhalt);
}

// ── Codes ──
const titel = (c) => c.aussteller || c.name;
const gruppiert = (code) => { const h = Math.ceil(code.length / 2); return `${code.slice(0, h)} ${code.slice(h)}`; };
let ordnen = false;

async function codesAnsicht(ziel) {
  const suche = el('input', { type: 'search', placeholder: 'Suchen …', 'aria-label': 'Codes durchsuchen' });
  const neuK = el('button', { class: 'icon plus', type: 'button', title: 'Code hinzufügen', 'aria-label': 'Code hinzufügen' }, ic('plus'));
  const ordnenK = el('button', { class: 'zweit', type: 'button', title: 'Sortieren, umbenennen, löschen' });
  const azK = el('button', { class: 'zweit rechts', type: 'button', text: 'A–Z sortieren' });
  const ordnenLeiste = el('div', { class: 'leiste' }, el('span', { class: 'leise', text: 'Am Griff ⠿ ziehen oder mit ↑ ↓ sortieren.' }), azK);
  const liste = el('ul', { class: 'codes' });
  const formular = codeFormular(() => { formular.remove(); zeichnen(true); });
  neuK.addEventListener('click', () => {
    if (ziel.contains(formular)) return formular.remove();
    ziel.insertBefore(formular, liste);
    formular.querySelector('input')?.focus();
  });
  ziel.append(el('div', { class: 'leiste' }, suche, neuK, ordnenK), ordnenLeiste, liste);

  let stand = [];
  let zeilen = new Map();

  function aktualisieren(c) {
    const z = zeilen.get(c.id);
    if (!z) return;
    z.code.textContent = gruppiert(c.code);
    z.naechster.textContent = c.naechster ? `nächster ${gruppiert(c.naechster)}` : '';
    z.ring.style.setProperty('--anteil', String(c.rest / c.periode));
    z.ring.className = `ring${c.rest <= 5 ? ' knapp' : ''}`;
    z.ring.textContent = String(c.rest);
    z.ring.title = `noch ${c.rest} s gültig`;
  }

  async function kopieren(id) {
    const c = stand.find((x) => x.id === id);
    if (!c) return;
    try { await navigator.clipboard.writeText(c.code); meldung(`Code für ${titel(c)} kopiert.`); } catch { meldung('Kopieren nicht möglich.', 'fehler'); }
  }

  function wer(c) {
    return el('div', { class: 'wer' },
      el('strong', {}, titel(c), c.doppelt ? el('span', { class: 'marke', title: 'Gleicher Schlüssel wie ein anderer Eintrag – vermutlich doppelt', text: 'doppelt' }) : null),
      c.aussteller && c.name ? el('span', { class: 'leise', text: c.name }) : null);
  }

  function codeZeile(c) {
    const code = el('button', { class: 'code', type: 'button', title: 'Klicken zum Kopieren', onclick: () => kopieren(c.id) });
    const naechster = el('span', { class: 'naechster' });
    const ring = el('span', { class: 'ring' });
    const kopierK = el('button', { class: 'icon nackt kopieren', type: 'button', title: 'Code kopieren', 'aria-label': `Code für ${titel(c)} kopieren`, onclick: () => kopieren(c.id) }, ic('kopieren'));
    zeilen.set(c.id, { code, naechster, ring });
    aktualisieren(c);
    return el('li', {}, wer(c), el('div', { class: 'codefeld' }, code, naechster), kopierK, ring);
  }

  function ordnenZeile(c, i, n) {
    const li = el('li', { 'data-id': c.id });
    const name = wer(c);
    const knopf = (aktion, symbol, text, fn, aus) => el('button', { class: `icon nackt${aktion === 'loeschen' ? ' gefahr' : ''}`, type: 'button', 'data-aktion': aktion, title: text, 'aria-label': `${titel(c)}: ${text}`, disabled: aus, onclick: fn }, ic(symbol));
    const griff = el('span', { class: 'griff', title: 'Am Griff ziehen zum Sortieren', 'aria-hidden': 'true' }, ic('griff'));
    li.append(
      griff, name,
      knopf('hoch', 'hoch', 'Nach oben', () => verschieben(c.id, -1), i === 0),
      knopf('runter', 'runter', 'Nach unten', () => verschieben(c.id, 1), i === n - 1),
      knopf('umbenennen', 'stift', 'Umbenennen', () => umbenennen(li, name, c)),
      knopf('loeschen', 'muell', 'Löschen', () => loeschen(c)));
    griffZiehen(li, griff);
    return li;
  }

  // Ziehen per Zeiger (Maus, Finger, Stift) am Griff – HTML5-Drag&Drop geht auf Touchscreens nicht
  function griffZiehen(li, griff) {
    griff.addEventListener('pointerdown', (ev) => {
      if (ev.button > 0) return;
      ev.preventDefault();
      try { griff.setPointerCapture(ev.pointerId); } catch { /* synthetische Ereignisse */ }
      li.classList.add('zieht');
      const bewegen = (e) => {
        const unter = document.elementFromPoint(e.clientX, e.clientY)?.closest('li[data-id]');
        if (!unter || unter === li || !liste.contains(unter)) return;
        const r = unter.getBoundingClientRect();
        unter[e.clientY > r.top + r.height / 2 ? 'after' : 'before'](li);
      };
      const ende = async () => {
        griff.removeEventListener('pointermove', bewegen);
        griff.removeEventListener('pointerup', ende);
        griff.removeEventListener('pointercancel', ende);
        li.classList.remove('zieht');
        const ids = [...liste.querySelectorAll('li[data-id]')].map((x) => x.dataset.id);
        if (ids.join() !== stand.map((x) => x.id).join()) await reihenfolge(ids);
      };
      griff.addEventListener('pointermove', bewegen);
      griff.addEventListener('pointerup', ende);
      griff.addEventListener('pointercancel', ende);
    });
  }

  function darstellen() {
    ordnenLeiste.hidden = !ordnen;
    suche.disabled = ordnen;
    liste.classList.toggle('ordnen', ordnen);
    ordnenK.replaceChildren(ic(ordnen ? 'haken' : 'stift', 16), document.createTextNode(ordnen ? ' Fertig' : ' Bearbeiten'));
    ordnenK.setAttribute('aria-pressed', String(ordnen));
    liste.replaceChildren();
    zeilen = new Map();
    const q = ordnen ? '' : suche.value.trim().toLowerCase();
    const treffer = stand.filter((c) => !q || `${c.aussteller} ${c.name}`.toLowerCase().includes(q));
    if (!treffer.length) liste.append(el('li', { class: 'leer', text: stand.length ? 'Keine Treffer.' : 'Noch keine Codes. Mit + fügen Sie einen hinzu.' }));
    treffer.forEach((c, i) => liste.append(ordnen ? ordnenZeile(c, i, treffer.length) : codeZeile(c)));
  }

  async function zeichnen(neuAufbauen = false) {
    let neu;
    try { neu = await senden('codes'); } catch (e) { if (e.message !== 'Gesperrt.') meldung(e.message, 'fehler'); return; }
    const gleich = neu.length === stand.length && neu.every((c, i) => c.id === stand[i].id && c.name === stand[i].name && c.aussteller === stand[i].aussteller && c.doppelt === stand[i].doppelt);
    stand = neu;
    if (gleich && !neuAufbauen) { if (!ordnen) for (const c of stand) aktualisieren(c); } else darstellen();
  }

  async function reihenfolge(ids, fokus) {
    await tun(null, async () => {
      await senden('codes_reihenfolge', { ids });
      await zeichnen(true);
      meldung('Reihenfolge gespeichert.');
    });
    if (fokus) {
      const li = liste.querySelector(`li[data-id="${CSS.escape(fokus.id)}"]`);
      const b = li?.querySelector(`[data-aktion="${fokus.aktion}"]:not(:disabled)`) || li?.querySelector('[data-aktion]:not(:disabled)');
      b?.focus();
    }
  }

  function verschieben(id, richtung) {
    const ids = stand.map((x) => x.id);
    const i = ids.indexOf(id);
    const j = i + richtung;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reihenfolge(ids, { id, aktion: richtung < 0 ? 'hoch' : 'runter' });
  }

  function umbenennen(li, name, c) {
    li.draggable = false;
    const aussteller = el('input', { value: c.aussteller || '', placeholder: 'Aussteller, z. B. GitHub', 'aria-label': 'Aussteller', maxlength: 60 });
    const konto = el('input', { value: c.name || '', placeholder: 'Konto, z. B. …@example.com', 'aria-label': 'Konto', maxlength: 80 });
    const abbrechen = () => darstellen();
    const form = el('form', { class: 'umbenennen', onsubmit: (ev) => { ev.preventDefault(); tun(null, async () => {
      await senden('code_umbenennen', { id: c.id, aussteller: aussteller.value, name: konto.value });
      await zeichnen(true);
      meldung('Umbenannt.');
    }); } },
    aussteller, konto,
    el('div', { class: 'leiste' },
      el('button', { class: 'klein', type: 'submit' }, ic('haken', 14), document.createTextNode(' Speichern')),
      el('button', { class: 'klein', type: 'button', onclick: abbrechen }, ic('kreuz', 14), document.createTextNode(' Abbrechen'))));
    form.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); abbrechen(); } });
    name.replaceWith(form);
    for (const b of li.querySelectorAll('[data-aktion]')) b.hidden = true;
    aussteller.focus();
    aussteller.select();
  }

  async function loeschen(c) {
    const ok = await frage(`„${titel(c)}${c.aussteller && c.name ? ` (${c.name})` : ''}“ wirklich löschen? Ohne diesen Schlüssel kommen Sie ggf. nicht mehr in das Konto. Das lässt sich nicht rückgängig machen.`, { titel: 'Eintrag löschen', ja: 'Löschen', gefahr: true });
    if (!ok) return;
    await tun(null, async () => { await senden('code_loeschen', { id: c.id }); await zeichnen(true); meldung('Gelöscht.'); });
  }

  suche.addEventListener('input', () => darstellen());
  ordnenK.addEventListener('click', () => { ordnen = !ordnen; if (ordnen) { suche.value = ''; formular.remove(); } zeichnen(true); });
  azK.addEventListener('click', () => {
    const ids = [...stand].sort((a, b) => titel(a).localeCompare(titel(b), 'de', { sensitivity: 'base' }) || (a.name || '').localeCompare(b.name || '', 'de', { sensitivity: 'base' })).map((x) => x.id);
    reihenfolge(ids);
  });

  await zeichnen(true);
  if (!liste.isConnected) return; // inzwischen anderer Reiter oder gesperrt
  clearInterval(uhr);
  uhr = setInterval(() => { if (!ordnen) zeichnen(); }, 1000);
}

// ── QR-Code lesen: alles lokal, Bild und Kamerabild verlassen das Gerät nie und werden nicht gespeichert ──
// Chrome-Popup: sichtbaren Tab abfotografieren (Berechtigung activeTab, gilt nur nach dem Klick auf das Symbol).
// Android und Web-App: Kamera live; Web-App zusätzlich Foto oder Screenshot wählen.
let jsqrVersprechen = null;
const qrDecoder = () => (jsqrVersprechen ||= import('./lib/jsqr.js').then((m) => m.default));

function qrInBild(jsQR, quelle, breite, hoehe, maxSeite, versuche = 'attemptBoth') {
  const f = Math.min(1, maxSeite / Math.max(breite, hoehe));
  const w = Math.max(1, Math.round(breite * f));
  const h = Math.max(1, Math.round(hoehe * f));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(quelle, 0, 0, w, h);
  return jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: versuche })?.data ?? null;
}

async function qrInDatei(blob) {
  const [jsQR, bild] = await Promise.all([qrDecoder(), createImageBitmap(blob)]);
  try { return qrInBild(jsQR, bild, bild.width, bild.height, 2400) ?? qrInBild(jsQR, bild, bild.width, bild.height, 1000); }
  finally { bild.close?.(); }
}

/** Ergebnis prüfen: nur otpauth://totp/ wird übernommen; der Inhalt fremder QR-Codes wird nie angezeigt. */
function qrAuswerten(text) {
  const t = String(text || '').trim();
  if (/^otpauth:\/\/totp\//i.test(t)) {
    let aussteller = '', konto = '';
    try {
      const u = new URL(t);
      const label = decodeURIComponent(u.pathname.replace(/^\/+/, ''));
      const i = label.indexOf(':');
      aussteller = (u.searchParams.get('issuer') || (i > 0 ? label.slice(0, i) : '')).trim();
      konto = (i > 0 ? label.slice(i + 1) : label).trim();
    } catch { /* Prüfung übernimmt beim Speichern der Hintergrund */ }
    return { uri: t, aussteller, konto };
  }
  if (/^otpauth:\/\/hotp\//i.test(t)) return { fehler: 'Zählerbasierte Codes (HOTP) werden nicht unterstützt, nur zeitbasierte (TOTP).' };
  if (/^otpauth-migration:/i.test(t)) return { fehler: 'Das ist ein Sammel-Export aus Google Authenticator. Bitte den QR-Code direkt beim Dienst scannen.' };
  return { fehler: 'Dieser QR-Code enthält keine 2FA-Adresse (otpauth://).' };
}

async function qrVonSeite() {
  let url;
  try { url = await chrome.tabs.captureVisibleTab({ format: 'png' }); }
  catch { throw new Error('Diese Seite lässt sich nicht lesen (z. B. Chrome-eigene Seiten oder der Web Store).'); }
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const text = await qrInDatei(new Blob([bytes], { type: 'image/png' }));
  if (!text) throw new Error('Kein QR-Code im sichtbaren Teil der Seite gefunden. QR-Code ganz ins Bild scrollen und erneut versuchen.');
  return text;
}

function kameraScanner(treffer) {
  const video = el('video', { 'aria-hidden': 'true' });
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  const hinweis = el('p', { class: 'leise', role: 'status', text: 'QR-Code in den Rahmen halten.' });
  const abbrechen = el('button', { class: 'zweit', type: 'button', text: 'Abbrechen' });
  let bildWahl = null;
  let datei = null;
  if (PLATTFORM === 'pwa') {
    datei = el('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true' });
    bildWahl = el('button', { class: 'zweit', type: 'button', onclick: () => datei.click() }, ic('bild'), 'Foto oder Screenshot');
    datei.addEventListener('change', async () => {
      const f = datei.files?.[0];
      datei.value = '';
      if (!f) return;
      try {
        const r = qrAuswerten(await qrInDatei(f) || '');
        if (r.uri) { treffer(r); d.close(); } else { hinweis.textContent = r.fehler; hinweis.className = 'fehlertext'; }
      } catch { hinweis.textContent = 'Das Bild lässt sich nicht lesen.'; hinweis.className = 'fehlertext'; }
    });
  }
  const d = el('dialog', { class: 'scanner', 'aria-label': 'QR-Code scannen' },
    el('h3', { text: 'QR-Code scannen' }),
    el('div', { class: 'sucher' }, video, el('i', { class: 'rahmen', 'aria-hidden': 'true' })),
    hinweis,
    el('div', { class: 'leiste' }, bildWahl, abbrechen), datei);
  let strom = null;
  let aus = false;
  let zuletzt = 0;
  const stopp = () => { aus = true; strom?.getTracks().forEach((t) => t.stop()); strom = null; video.srcObject = null; };
  const weg = () => { if (document.hidden) d.close(); };
  d.addEventListener('close', () => { stopp(); document.removeEventListener('visibilitychange', weg); d.remove(); });
  document.addEventListener('visibilitychange', weg);
  abbrechen.addEventListener('click', () => d.close());
  document.body.append(d);
  d.showModal();
  (async () => {
    if (!navigator.mediaDevices?.getUserMedia) { hinweis.textContent = 'Kamera ist hier nicht verfügbar.'; return; }
    try {
      strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    } catch (e) {
      hinweis.className = 'fehlertext';
      hinweis.textContent = e?.name === 'NotAllowedError' ? 'Kamera nicht erlaubt. Bitte in den Einstellungen des Geräts für diese App freigeben.'
        : e?.name === 'NotFoundError' ? 'Keine Kamera gefunden.' : 'Die Kamera lässt sich nicht starten.';
      return;
    }
    if (aus) { strom.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = strom;
    try { await video.play(); } catch { /* startet mit dem nächsten Bild */ }
    const jsQR = await qrDecoder();
    const runde = () => {
      if (aus) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const t = qrInBild(jsQR, video, video.videoWidth, video.videoHeight, 720, 'dontInvert');
        if (t) {
          const r = qrAuswerten(t);
          if (r.uri) { navigator.vibrate?.(60); treffer(r); d.close(); return; }
          if (Date.now() - zuletzt > 1500) { hinweis.textContent = r.fehler; hinweis.className = 'fehlertext'; zuletzt = Date.now(); }
        }
      }
      setTimeout(runde, 120);
    };
    runde();
  })();
}

function codeFormular(fertig) {
  const uri = el('input', { placeholder: 'otpauth://totp/… (aus dem QR-Code)', 'aria-label': 'otpauth-Adresse', autocomplete: 'off', spellcheck: 'false' });
  const aussteller = el('input', { placeholder: 'Aussteller, z. B. GitHub', 'aria-label': 'Aussteller' });
  const name = el('input', { placeholder: 'Konto, z. B. …@example.com', 'aria-label': 'Konto' });
  const geheimnis = pwFeld({ placeholder: 'Schlüssel (Base32)', autocomplete: 'off', 'aria-label': 'Schlüssel (Base32)' });
  const knopf = el('button', { class: 'haupt', type: 'submit', text: 'Speichern' });
  const uebernehmen = (r) => {
    uri.value = r.uri;
    aussteller.value = r.aussteller || '';
    name.value = r.konto || '';
    geheimnis.input.value = '';
    meldung(`QR-Code erkannt${r.aussteller || r.konto ? `: ${[r.aussteller, r.konto].filter(Boolean).join(' · ')}` : ''}. Mit „Speichern“ übernehmen.`);
    knopf.focus();
  };
  let scan = null;
  if (APP) {
    scan = el('button', { class: 'zweit scan', type: 'button', onclick: () => kameraScanner(uebernehmen) }, ic('kamera'), 'QR-Code scannen');
  } else if (!VOLL) {
    const k = el('button', { class: 'zweit scan', type: 'button', title: 'Liest den QR-Code im sichtbaren Teil der aktuellen Webseite' }, ic('qr'), 'QR-Code auf dieser Seite lesen');
    k.addEventListener('click', () => tun(k, async () => {
      const r = qrAuswerten(await qrVonSeite());
      if (!r.uri) throw new Error(r.fehler);
      uebernehmen(r);
    }));
    scan = k;
  } else {
    scan = el('p', { class: 'leise', text: 'Tipp: Im Fenster über das Erweiterungssymbol liest „QR-Code auf dieser Seite lesen“ den QR-Code direkt von der Webseite.' });
  }
  return el('form', { class: 'karte', onsubmit: (ev) => { ev.preventDefault(); tun(knopf, async () => {
    await senden('code_neu', { eintrag: { uri: uri.value, aussteller: aussteller.value, name: name.value, geheimnis: geheimnis.input.value } });
    for (const f of [uri, aussteller, name, geheimnis.input]) f.value = '';
    meldung('Code gespeichert.');
    fertig();
  }); } },
  el('h3', { text: 'Code hinzufügen' }),
  scan,
  el('p', { class: 'leise', text: 'Oder die otpauth://-Adresse einfügen bzw. Aussteller, Konto und Schlüssel eintippen.' }), uri, aussteller, name, geheimnis.feld, knopf);
}

// ── Verbindungen ──
async function verbindungenAnsicht(ziel) {
  const liste = el('div', { class: 'karten' });
  liste.style.display = 'grid';
  liste.style.gap = '10px';
  ziel.append(liste);
  async function zeichnen() {
    let vs = [];
    try { vs = await senden('verbindungen'); } catch (e) { return meldung(e.message, 'fehler'); }
    liste.replaceChildren();
    if (!vs.length) liste.append(el('p', { class: 'leer', text: 'Noch keine Verbindung.' }));
    for (const v of vs) liste.append(verbindungKarte(v, zeichnen));
    liste.append(verbindenFormular(zeichnen));
  }
  await zeichnen();
}

function verbindungKarte(v, neu) {
  const gueltig = v.zugangBis > Date.now();
  const stand = v.letzterFehler ? `Fehler: ${v.letzterFehler}` : gueltig ? `Zugang gültig bis ${new Date(v.zugangBis).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}, erneuert sich selbst` : 'wird beim nächsten Aufruf erneuert';
  const werkzeugBox = el('div', { class: 'werkzeuge' });
  const test = el('button', { class: 'zweit', type: 'button', text: 'Werkzeuge anzeigen', onclick: () => tun(test, async () => {
    const r = await senden('werkzeuge', { id: v.id });
    werkzeugBox.replaceChildren(el('p', { class: 'leise', text: `${r.server?.name || 'Server'} ${r.server?.version || ''} · ${r.ergebnis?.tools?.length || 0} Werkzeuge` }));
    for (const w of r.ergebnis?.tools || []) werkzeugBox.append(werkzeugZeile(v, w));
    meldung('Verbindung funktioniert.');
  }) });
  const trennen = el('button', { class: 'zweit gefahr', type: 'button', text: 'Trennen', onclick: async () => {
    if (!(await frage(`Verbindung zu ${v.name} trennen? Der Zugang wird beim Server widerrufen.`, { titel: 'Verbindung trennen', ja: 'Trennen', gefahr: true }))) return;
    tun(trennen, async () => { await senden('trennen', { id: v.id }); meldung('Getrennt und widerrufen.'); neu(); });
  } });
  return el('div', { class: 'karte' },
    el('h3', { text: v.name }),
    el('p', { class: 'leise', text: v.mcpUrl }),
    el('p', { class: v.letzterFehler ? 'fehlertext' : 'leise', text: `${stand}${v.scope ? ` · Rechte: ${v.scope}` : ''}` }),
    el('div', { class: 'leiste' }, test, trennen), werkzeugBox);
}

function werkzeugZeile(v, w) {
  const details = el('details', {}, el('summary', {}, el('code', { text: w.name }), el('span', { class: 'leise', text: ` ${String(w.description || '').slice(0, 140)}` })));
  if (!VOLL) return details;
  const args = el('textarea', { rows: 3, spellcheck: 'false', 'aria-label': 'Argumente als JSON' });
  args.value = '{}';
  const aus = el('pre', { class: 'ausgabe' });
  const los = el('button', { class: 'klein', type: 'button', text: 'Aufrufen', onclick: () => tun(los, async () => {
    let a;
    try { a = JSON.parse(args.value || '{}'); } catch { throw new Error('Argumente sind kein gültiges JSON.'); }
    const r = await senden('werkzeug_aufrufen', { id: v.id, name: w.name, argumente: a });
    const teile = (r.ergebnis?.content || []).map((c) => (c.type === 'text' ? c.text : `[${c.type}]`));
    aus.textContent = teile.join('\n\n') || JSON.stringify(r.ergebnis, null, 2);
  }) });
  details.append(el('p', { class: 'leise', text: 'Eingabe-Schema:' }), el('pre', { class: 'ausgabe', text: JSON.stringify(w.inputSchema || {}, null, 2) }), args, los, aus);
  return details;
}

function verbindenFormular(neu) {
  const auswahl = el('select', { 'aria-label': 'Dienst' });
  const url = el('input', { placeholder: 'https://…/mcp', type: 'url' });
  const client = el('input', { placeholder: 'Client-ID (nur falls vorgegeben, sonst leer)', autocomplete: 'off' });
  const knopf = el('button', { class: 'haupt', type: 'submit', text: 'Verbinden' });
  senden('voreinstellungen').then((vs) => {
    for (const v of vs) auswahl.append(el('option', { value: v.mcpUrl, text: v.name }));
    auswahl.append(el('option', { value: '', text: 'Anderer MCP-Server …' }));
    url.value = auswahl.value;
  }).catch(() => {});
  auswahl.addEventListener('change', () => { url.value = auswahl.value; if (!url.value) url.focus(); });
  if (!VOLL) {
    // Das Anmeldefenster schließt das Popup; deshalb auf der vollen Seite verbinden
    return el('div', { class: 'karte' }, el('button', { class: 'haupt', type: 'button', text: 'Neue Verbindung …', onclick: () => chrome.tabs.create({ url: 'app.html#verbindungen' }) }));
  }
  return el('form', { class: 'karte', onsubmit: (ev) => { ev.preventDefault(); tun(knopf, async () => {
    const ziel = new URL(url.value.trim());
    // Rechte für fremde Server erst jetzt und nur für diesen Ursprung anfragen (Klick des Nutzers)
    const herkunft = `${ziel.origin}/*`;
    // request direkt als Erstes: nach einem anderen await wäre der Klick des Nutzers verbraucht; bereits erteilte Rechte gibt Chrome ohne Rückfrage zurück
    if (!(await chrome.permissions.request({ origins: [herkunft] }))) {
      throw new Error('Ohne Zugriff auf diesen Server geht es nicht.');
    }
    meldung('Anmeldefenster öffnet sich …');
    await senden('verbinden', { mcpUrl: ziel.href, clientId: client.value.trim() });
    meldung('Verbunden.');
    neu();
  }); } },
  el('h3', { text: 'Neue Verbindung' }), auswahl, url, client,
  el('p', { class: 'leise', text: 'Sie melden sich im Anmeldefenster beim Dienst an und geben den Zugang frei. Andere Server (nicht verlegerei.de) fragt Chrome einmal um Erlaubnis.' }), knopf);
}

// ── Einstellungen ──
const SPERRE = [[1, 'nach 1 Minute'], [5, 'nach 5 Minuten'], [15, 'nach 15 Minuten'], [30, 'nach 30 Minuten'], [60, 'nach 1 Stunde'], [240, 'nach 4 Stunden'], [480, 'nach 8 Stunden'], [1440, 'nach 24 Stunden'], [0, `erst beim ${BEENDEN}`]];

async function einstellungenAnsicht(ziel) {
  const e = await senden('einstellungen_lesen').catch(() => ({ sperreMinuten: 15 }));

  const segment = el('div', { class: 'segment', role: 'group', 'aria-label': 'Erscheinungsbild' });
  for (const [wert, label, symbol] of THEMEN) {
    segment.append(el('button', { type: 'button', 'data-thema-wahl': wert, 'aria-pressed': String(document.documentElement.dataset.thema === wert), onclick: () => themaSetzen(wert) }, ic(symbol, 16), document.createTextNode(label)));
  }
  ziel.append(el('div', { class: 'karte' }, el('h3', { text: 'Erscheinungsbild' }), segment,
    el('p', { class: 'leise', text: APP ? '„System“ folgt der Hell-/Dunkel-Einstellung des Geräts.' : '„System“ folgt der Hell-/Dunkel-Einstellung von Windows bzw. Chrome.' })));

  const wahl = el('select', { 'aria-label': 'Automatisch sperren' });
  const liste = SPERRE.some(([m]) => m === e.sperreMinuten) ? SPERRE : [...SPERRE, [e.sperreMinuten, `nach ${e.sperreMinuten} Minuten`]];
  for (const [m, text] of liste) wahl.append(el('option', { value: String(m), text }));
  wahl.value = String(e.sperreMinuten);
  wahl.addEventListener('change', () => tun(null, async () => { await senden('einstellungen', { sperreMinuten: Number(wahl.value) }); meldung('Gespeichert.'); }));
  const jetzt = el('button', { class: 'zweit', type: 'button', onclick: sperrenJetzt }, ic('schloss', 16), document.createTextNode(' Jetzt sperren'));
  ziel.append(el('div', { class: 'karte' }, el('h3', { text: 'Automatisch sperren' }), el('p', { class: 'leise', text: APP ? 'Ohne Bedienung wird der Tresor gesperrt, ebenso nach über 1 Minute im Hintergrund und beim Beenden der App.' : 'Ohne Bedienung wird der Tresor gesperrt. Beim Schließen von Chrome ist er immer gesperrt.' }), wahl, el('div', { class: 'leiste' }, jetzt)));

  ziel.append(updateKarte());

  if (!VOLL) {
    ziel.append(el('div', { class: 'karte' }, el('h3', { text: 'Passwort & Sicherung' }),
      el('p', { class: 'leise', text: 'Passwort ändern, verschlüsselte Sicherung exportieren oder einspielen.' }),
      el('div', { class: 'leiste' }, el('button', { class: 'zweit', type: 'button', text: 'Auf ganzer Seite öffnen', onclick: () => chrome.tabs.create({ url: 'app.html#einstellungen' }) }))));
    return;
  }

  const alt = pwFeld({ autocomplete: 'current-password', placeholder: 'Bisheriges Passwort', 'aria-label': 'Bisheriges Passwort' });
  const neu1 = pwFeld({ autocomplete: 'new-password', placeholder: 'Neues Passwort (mind. 10 Zeichen)', 'aria-label': 'Neues Passwort' });
  const neu2 = pwFeld({ autocomplete: 'new-password', placeholder: 'Neues Passwort wiederholen', 'aria-label': 'Neues Passwort wiederholen' });
  const kw = el('button', { class: 'zweit', type: 'submit', text: 'Passwort ändern' });
  ziel.append(el('form', { class: 'karte', onsubmit: (ev) => { ev.preventDefault(); tun(kw, async () => {
    if (neu1.input.value !== neu2.input.value) throw new Error('Die neuen Passwörter stimmen nicht überein.');
    await senden('kennwort_wechseln', { alt: alt.input.value, neu: neu1.input.value });
    alt.input.value = neu1.input.value = neu2.input.value = '';
    meldung('Passwort geändert. Ältere Sicherungen bleiben mit dem alten Passwort verschlüsselt.');
  }); } },
  el('h3', { text: 'Passwort ändern' }), alt.feld, neu1.feld, neu2.feld, el('div', { class: 'leiste' }, kw)));

  const sich = el('button', { class: 'zweit', type: 'button', text: 'Sicherung herunterladen', onclick: () => tun(sich, async () => {
    const d = await senden('sicherung');
    const text = JSON.stringify(d, null, 2);
    const dateiname = `devindev-authenticator-${new Date().toISOString().slice(0, 10)}.json`;
    // Android-App: Speicherort über den Dateidialog des Systems wählen (Meldung kommt danach von dort)
    if (globalThis.__plattform?.speichern) { globalThis.__plattform.speichern(dateiname, text); return; }
    const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: dateiname });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    meldung('Sicherung gespeichert (verschlüsselt).');
  }) });
  ziel.append(el('div', { class: 'karte' }, el('h3', { text: 'Sicherung (Export)' }), el('p', { class: 'leise', text: 'Die Datei ist mit Ihrem aktuellen Passwort verschlüsselt und nur damit nutzbar – z. B. für einen zweiten Rechner.' }), el('div', { class: 'leiste' }, sich)));
  ziel.append(wiederherstellenKarte());
  ziel.append(el('div', { class: 'karte' }, el('h3', { text: 'Alles löschen' }),
    el('p', { class: 'leise', text: 'Entfernt alle Codes, Verbindungen und das Passwort aus dieser Erweiterung.' }),
    el('div', { class: 'leiste' }, el('button', { class: 'zweit gefahr', type: 'button', text: 'Alle Daten löschen …', onclick: () => loeschenDialog({ titel: 'Alle Daten löschen', text: 'Alle Codes und Verbindungen werden unwiderruflich gelöscht. Vorher eine Sicherung herunterladen, falls Sie sie noch brauchen.' }) }))));
}

function wiederherstellenKarte() {
  const datei = el('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Sicherungsdatei' });
  const kw = pwFeld({ autocomplete: 'off', placeholder: 'Passwort der Sicherung', 'aria-label': 'Passwort der Sicherung' });
  const knopf = el('button', { class: 'zweit gefahr', type: 'submit', text: 'Einspielen' });
  return el('form', { class: 'karte wiederherstellen', onsubmit: (ev) => { ev.preventDefault(); tun(knopf, async () => {
    const f = datei.files?.[0];
    if (!f) throw new Error('Bitte eine Sicherungsdatei wählen.');
    if (f.size > 5e6) throw new Error('Datei zu groß.');
    let d;
    try { d = JSON.parse(await f.text()); } catch { throw new Error('Datei ist kein JSON.'); }
    if (!(await frage('Die Sicherung ersetzt alle aktuellen Codes und Verbindungen. Danach gilt das Passwort der Sicherung.', { titel: 'Sicherung einspielen', ja: 'Einspielen', gefahr: true }))) return;
    await senden('wiederherstellen', { datei: d, kennwort: kw.input.value });
    aktuellerReiter = 'codes';
    if (VOLL) adresseMerken('codes');
    await start();
    meldung('Sicherung eingespielt. Es gilt das Passwort der Sicherung.');
  }); } }, el('h3', { text: 'Sicherung einspielen (Import)' }),
  el('p', { class: 'leise', text: 'Datei wählen und das Passwort eingeben, mit dem die Sicherung erstellt wurde. Es gilt danach weiter, auch ein älteres mit 10 Zeichen.' }),
  datei, kw.feld, el('div', { class: 'leiste' }, knopf));
}

async function sperrenJetzt() {
  await chrome.runtime.sendMessage({ art: 'sperren' });
  ordnen = false;
  await start();
}

// ── Updates ──
// Chrome: höchstens einmal am Tag die Versionsnummer bei verlegerei.de abfragen (ohne Cookies, nur die Nummer wird gelesen).
// Web-App: der Service Worker aktualisiert selbst, bruecke.js meldet den Wechsel. Android: kein Internet, Knopf öffnet die Download-Seite.
const UPDATE_SEITE = 'https://auth.verlegerei.de/share/';
const UPDATE_QUELLE = 'https://verlegerei.de/assets/app/authenticator-version.json';
const VERSION_MUSTER = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const UPDATE_ABSTAND_MS = 24 * 60 * 60 * 1000;

function appVersion() {
  const v = globalThis.chrome?.runtime?.getManifest?.()?.version || globalThis.__plattform?.version?.()
    || document.querySelector('footer span')?.textContent.match(/v(\d+\.\d+\.\d+)/)?.[1] || '';
  return VERSION_MUSTER.test(v) ? v : '';
}
const versionNeuer = (a, b) => {
  const x = a.split('.').map(Number), y = (b || '0.0.0').split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

function updateLeiste(text, knopfText, aktion, ausblenden) {
  $('#update')?.remove();
  const leiste = el('div', { id: 'update', class: 'update', role: 'status' },
    el('span', { text }),
    el('button', { class: 'klein', type: 'button', text: knopfText, onclick: aktion }),
    el('button', { class: 'icon nackt', type: 'button', title: 'Ausblenden', 'aria-label': 'Hinweis ausblenden', onclick: () => { leiste.remove(); ausblenden?.(); } }, ic('kreuz', 16)));
  $('#meldung').before(leiste);
}
// von bruecke.js der Web-App aufgerufen, sobald der neue Service Worker übernommen hat
globalThis.__updateGeladen = () => updateLeiste('Eine neue Version ist geladen.', 'Neu laden', () => location.reload());

const chromeUpdateSeite = () => chrome.tabs.create({ url: `${UPDATE_SEITE}?chrome=${appVersion()}#chrome` });
async function chromeUpdatePruefen(sofort = false) {
  const { updatePruefung: u = {} } = await chrome.storage.local.get('updatePruefung');
  let neu = VERSION_MUSTER.test(u.neu || '') ? u.neu : null;
  if (sofort || !(Date.now() - (u.geprueft || 0) < UPDATE_ABSTAND_MS)) {
    try {
      const r = await fetch(UPDATE_QUELLE, { cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      neu = VERSION_MUSTER.test(j?.chrome) ? j.chrome : null;
      await chrome.storage.local.set({ updatePruefung: { ...u, geprueft: Date.now(), neu } });
    } catch {
      if (sofort) throw new Error('Keine Verbindung zu verlegerei.de, bitte später erneut versuchen.');
      return null;
    }
  }
  return neu && versionNeuer(neu, appVersion()) ? neu : null;
}
async function chromeUpdateHinweis(sofort = false) {
  const neu = await chromeUpdatePruefen(sofort);
  if (!neu) return null;
  const { updatePruefung: u = {} } = await chrome.storage.local.get('updatePruefung');
  if (sofort || u.ausgeblendet !== neu) {
    updateLeiste(`Version ${neu} ist verfügbar.`, 'Herunterladen', chromeUpdateSeite,
      () => chrome.storage.local.set({ updatePruefung: { ...u, ausgeblendet: neu } }));
  }
  return neu;
}

function updateKarte() {
  const v = appVersion();
  const knopf = el('button', { class: 'zweit', type: 'button' });
  let text;
  if (ANDROID) {
    text = 'Die App hat keinen Internetzugang und prüft deshalb nicht selbst. Die Download-Seite zeigt im Browser, ob es eine neuere Version gibt. Zum Aktualisieren die neue APK einfach darüber installieren, die Codes bleiben.';
    knopf.textContent = 'Download-Seite öffnen';
    knopf.addEventListener('click', () => (globalThis.__plattform?.updateSeite ? globalThis.__plattform.updateSeite() : meldung('Nicht verfügbar.', 'fehler')));
  } else if (PLATTFORM === 'pwa') {
    text = 'Die Web-App aktualisiert sich selbst, sobald das Gerät online ist. Danach erscheint oben ein Hinweis zum Neuladen.';
    knopf.textContent = 'Jetzt prüfen';
    knopf.addEventListener('click', () => tun(knopf, async () => {
      const r = await globalThis.__plattform?.updatePruefen?.();
      if (r === 'neu') meldung('Neue Version wird geladen …');
      else if (r === 'aktuell') meldung(`Version ${v} ist aktuell.`);
      else throw new Error('Keine Verbindung, bitte später erneut versuchen.');
    }));
  } else {
    text = 'Einmal am Tag fragt die Erweiterung bei verlegerei.de die aktuelle Versionsnummer ab, ohne Cookies und ohne Daten von Ihnen. Neue Versionen gibt es auf der Download-Seite.';
    knopf.textContent = 'Jetzt prüfen';
    knopf.addEventListener('click', () => tun(knopf, async () => {
      const neu = await chromeUpdateHinweis(true);
      meldung(neu ? `Version ${neu} ist verfügbar.` : `Version ${v} ist aktuell.`);
    }));
  }
  return el('div', { class: 'karte' }, el('h3', { text: 'Updates' }),
    el('p', { class: 'leise', text: `Installiert: Version ${v || 'unbekannt'}. ${text}` }), el('div', { class: 'leiste' }, knopf));
}

// ── Rahmen ──
$('#voll')?.append(ic('aufklappen'));
$('#sperren').append(ic('schloss'));
$('#hilfe').append(ic('hilfe'));
$('#hilfe').addEventListener('click', hilfeDialog);
$('#thema').addEventListener('click', () => {
  const i = THEMEN.findIndex((x) => x[0] === document.documentElement.dataset.thema);
  themaSetzen(THEMEN[(i + 1) % THEMEN.length][0]);
});
chrome.storage.onChanged.addListener((c, bereich) => {
  if (bereich === 'local' && c.thema) themaSetzen(c.thema.newValue || 'system', false);
  // Automatische Sperre (Alarm im Hintergrund) oder Entsperren in einem anderen Fenster: Ansicht nachziehen
  if (bereich === 'session' && 'schluessel' in c && !!c.schluessel.newValue !== angezeigtOffen && angezeigtOffen !== null) start();
});
for (const b of document.querySelectorAll('#reiter button')) b.addEventListener('click', () => { if (VOLL) adresseMerken(b.dataset.reiter); reiter(b.dataset.reiter); });
$('#sperren').addEventListener('click', sperrenJetzt);
$('#voll')?.addEventListener('click', () => chrome.tabs.create({ url: `app.html#${aktuellerReiter}` }));
const hoch = $('#nach-oben');
if (hoch) {
  addEventListener('scroll', () => { hoch.hidden = scrollY < 300; }, { passive: true });
  hoch.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
}

chrome.storage.local.get('thema').then(({ thema }) => themaSetzen(thema || 'system', false));
// Wiederherstellen geht auch ohne Tresor (neues Gerät): auf der vollen Seite unter #einstellungen anbieten
start().then(async () => {
  if (PLATTFORM === 'chrome' && chrome.runtime.getManifest) chromeUpdateHinweis().catch(() => {});
  const z = await chrome.runtime.sendMessage({ art: 'zustand' }).then((r) => r.d);
  if (VOLL && !z.offen && location.hash === '#einstellungen') $('#inhalt').append(wiederherstellenKarte());
});
