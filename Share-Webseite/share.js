// DEVinDEV Authenticator · Share-Seite: Hell/Dunkel, Gerät erkennen, passende App vorwählen, Reiter, Großansicht, Nach-oben-Knopf.
// Ohne Skript bleibt alles lesbar (alle drei Apps untereinander). Keine Daten, keine Cookies, keine Anfragen nach außen.
'use strict';
document.documentElement.classList.add('js');
// Hell ist Standard; Dunkel nur nach Wahl über Sonne/Mond (gemerkt in diesem Browser, eigener Schlüssel, nichts mit der App)
const THEMA_KEY = 'devindev_share_thema';
try { if (localStorage.getItem(THEMA_KEY) === 'dunkel') document.documentElement.dataset.thema = 'dunkel'; } catch { /* Speicher gesperrt: hell */ }

document.addEventListener('DOMContentLoaded', () => {
  const $ = (s, w = document) => w.querySelector(s);
  const $$ = (s, w = document) => [...w.querySelectorAll(s)];
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const marken = navigator.userAgentData?.brands?.map((b) => b.brand).join(' ') || '';
  const chromium = /Chromium|Google Chrome|Microsoft Edge|Brave|Opera/.test(marken) || (/Chrome\/|Edg\//.test(ua) && !/Firefox|FxiOS/.test(ua));
  const geraet = ios ? 'iphone' : android ? 'android' : 'chrome';
  const NAMEN = { chrome: 'Computer', android: 'Android', iphone: 'iPhone/iPad' };
  const CTA = {
    chrome: { text: 'Für Chrome herunterladen', href: 'download/DEVinDEV-Authenticator-Chrome-1.2.2.zip', laden: true },
    android: { text: 'Für Android herunterladen', href: 'download/DEVinDEV-Authenticator-Android-1.2.2.apk', laden: true },
    iphone: { text: 'Web-App für iPhone öffnen', href: '/', laden: false },
  };
  const tabs = $$('[role="tab"]');

  function waehlen(name, { fokus = false, adresse = true } = {}) {
    if (!CTA[name]) name = geraet;
    for (const t of tabs) {
      const an = t.dataset.geraet === name;
      t.setAttribute('aria-selected', String(an));
      t.tabIndex = an ? 0 : -1;
      if (an && fokus) t.focus();
    }
    for (const p of $$('.tafel')) p.classList.toggle('aktiv', p.id === name);
    if (adresse) history.replaceState(null, '', `#${name}`);
  }

  // Hell/Dunkel: Screenshots passend tauschen (…-hell.webp / …-dunkel.webp), Knopf beschriften, Wahl merken
  const themaKnopf = $('[data-thema-knopf]');
  const meta = $('meta[name="theme-color"]');
  function thema(dunkel, merken) {
    const root = document.documentElement;
    if (dunkel) root.dataset.thema = 'dunkel'; else root.removeAttribute('data-thema');
    const alt = dunkel ? '-hell.webp' : '-dunkel.webp';
    const neu = dunkel ? '-dunkel.webp' : '-hell.webp';
    for (const img of $$('img[src$="' + alt + '"]')) img.src = img.getAttribute('src').replace(alt, neu);
    const text = dunkel ? 'Helles Design' : 'Dunkles Design';
    themaKnopf.title = text;
    themaKnopf.setAttribute('aria-label', `${text} einschalten`);
    meta?.setAttribute('content', dunkel ? '#101012' : '#ffffff');
    if (merken) try { localStorage.setItem(THEMA_KEY, dunkel ? 'dunkel' : 'hell'); } catch { /* egal */ }
  }
  thema(document.documentElement.dataset.thema === 'dunkel', false);
  themaKnopf.addEventListener('click', () => thema(document.documentElement.dataset.thema !== 'dunkel', true));

  // Ihr Gerät markieren, Startknopf passend machen
  $(`[data-geraet="${geraet}"] .dein`)?.removeAttribute('hidden');
  const cta = $('[data-held-cta]');
  const ziel = CTA[geraet];
  if (ziel && !(geraet === 'chrome' && !chromium)) {
    cta.href = ziel.href;
    if (ziel.laden) cta.setAttribute('download', '');
    $('[data-held-text]').textContent = ziel.text;
    const e = $('[data-erkannt]');
    e.replaceChildren(`Erkannt: ${NAMEN[geraet]}. Anderes Gerät? `, Object.assign(document.createElement('a'), { href: '#apps', textContent: 'Hier wählen' }));
    e.hidden = false;
  }
  if (!ios) $$('[data-nur-nicht-ios]').forEach((x) => { x.hidden = false; });
  if (!ios && !android) $$('[data-nur-computer]').forEach((x) => { x.hidden = false; });
  if (!ios && !android && !chromium) $$('[data-nur-ohne-chromium]').forEach((x) => { x.hidden = false; });

  // Reiter: Klick, Pfeiltasten, Adresse (#chrome, #android, #iphone)
  for (const t of tabs) {
    t.addEventListener('click', () => waehlen(t.dataset.geraet));
    t.addEventListener('keydown', (ev) => {
      const i = tabs.indexOf(t);
      const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[ev.key];
      if (n === undefined) return;
      ev.preventDefault();
      waehlen(tabs[(n + tabs.length) % tabs.length].dataset.geraet, { fokus: true });
    });
  }
  const ausAdresse = () => {
    const h = location.hash.slice(1);
    if (CTA[h]) { waehlen(h, { adresse: false }); $('#apps').scrollIntoView(); return true; }
    return false;
  };
  if (!ausAdresse()) waehlen(geraet, { adresse: false });

  // Von der App aus geöffnet (?android=1.2.0 bzw. ?chrome=1.2.0): installierte mit aktueller Version vergleichen
  const stand = $('[data-update-stand]');
  const MUSTER = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
  const neuer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  const frage = new URLSearchParams(location.search);
  for (const app of ['android', 'chrome']) {
    const da = frage.get(app);
    const aktuell = $(`meta[name="version-${app}"]`)?.content || '';
    if (!da || !MUSTER.test(da) || !MUSTER.test(aktuell)) continue;
    const name = app === 'android' ? 'Android-App' : 'Chrome-Erweiterung';
    if (neuer(aktuell, da)) {
      stand.textContent = `Ihre ${name} hat Version ${da}. Neu ist Version ${aktuell}: unten herunterladen und ${app === 'android' ? 'über die alte App installieren, die Codes bleiben' : 'den alten Ordner ersetzen, dann in chrome://extensions „Neu laden“'}.`;
      stand.classList.add('neu');
    } else {
      stand.textContent = `Ihre ${name} ist aktuell (Version ${da}).`;
    }
    stand.hidden = false;
    waehlen(app, { adresse: false });
    break;
  }
  addEventListener('hashchange', ausAdresse);

  // Link kopieren
  for (const k of $$('[data-kopieren]')) {
    k.addEventListener('click', async () => {
      const alt = k.lastChild.textContent;
      try { await navigator.clipboard.writeText(k.dataset.kopieren); k.lastChild.textContent = 'Kopiert'; }
      catch { k.lastChild.textContent = 'Bitte abschreiben'; }
      setTimeout(() => { k.lastChild.textContent = alt; }, 1800);
    });
  }

  // Menü: aktuellen Abschnitt markieren
  const links = $$('.menue a');
  const beobachter = new IntersectionObserver((eintraege) => {
    for (const e of eintraege) if (e.isIntersecting) for (const a of links) a.setAttribute('aria-current', String(a.getAttribute('href') === `#${e.target.id}`));
  }, { rootMargin: '-45% 0px -50% 0px' });
  for (const a of links) { const s = $(a.getAttribute('href')); if (s) beobachter.observe(s); }

  // Großansicht der Screenshots
  const dlg = $('dialog.gross');
  const bild = $('img', dlg);
  for (const img of $$('img[data-gross]')) {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    const oeffnen = () => { bild.src = img.currentSrc || img.src; bild.alt = img.alt; dlg.showModal(); };
    img.addEventListener('click', oeffnen);
    img.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); oeffnen(); } });
  }
  $('[data-schliessen]', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });

  // Nach oben
  const hoch = $('.nach-oben');
  const pruefen = () => { hoch.hidden = scrollY < 600; };
  addEventListener('scroll', pruefen, { passive: true });
  pruefen();
  hoch.addEventListener('click', () => { scrollTo({ top: 0 }); $('.marke')?.focus({ preventScroll: true }); });
});
