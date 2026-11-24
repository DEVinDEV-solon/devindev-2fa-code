// DEVinDEV Authenticator · Anmeldung an MCP-Servern (MCP-Autorisierung 2025-06-18: RFC 9728, 8414, 7591, 7636, 8707, 9207)
// und ein kleiner MCP-Client (Streamable HTTP: JSON oder text/event-stream).

export const PROTOKOLL = '2025-06-18';
const ZEIT_MS = 20000;

async function holen(url, opt = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ZEIT_MS);
  try {
    return await fetch(url, { ...opt, signal: ctl.signal, credentials: 'omit', cache: 'no-store', redirect: 'error' });
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? `Zeitüberschreitung bei ${new URL(url).host}` : `Keine Verbindung zu ${new URL(url).host}`);
  } finally {
    clearTimeout(t);
  }
}

async function json(antwort, was) {
  const text = await antwort.text();
  let d = null;
  try { d = text ? JSON.parse(text) : null; } catch { /* kein JSON */ }
  if (!antwort.ok) {
    const grund = d?.error_description || d?.error || text.slice(0, 160) || antwort.statusText;
    throw new Error(`${was}: HTTP ${antwort.status} – ${grund}`);
  }
  if (!d || typeof d !== 'object') throw new Error(`${was}: Antwort ist kein JSON.`);
  return d;
}

export function nurHttps(url, was = 'Adresse') {
  let u;
  try { u = new URL(url); } catch { throw new Error(`${was} ist ungültig.`); }
  const lokal = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && lokal)) throw new Error(`${was} muss https verwenden.`);
  if (u.username || u.password || u.hash) throw new Error(`${was} darf weder Benutzer noch Fragment enthalten.`);
  return u;
}

function wwwAuthResourceMetadata(kopf) {
  const m = /resource_metadata="([^"]+)"/i.exec(kopf || '');
  return m ? m[1] : null;
}

/** Schritt 1–3: Ressource und Anmeldedienst finden. */
export async function entdecken(mcpUrl) {
  const mcp = nurHttps(mcpUrl, 'MCP-Adresse');
  const probe = await holen(mcp.href, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': PROTOKOLL },
    body: JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: PROTOKOLL, capabilities: {}, clientInfo: { name: 'DEVinDEV Authenticator', version: '1.0.0' } } }),
  });
  let rmUrl = probe.status === 401 ? wwwAuthResourceMetadata(probe.headers.get('WWW-Authenticate')) : null;
  if (probe.ok) throw new Error('Dieser MCP-Server verlangt keine Anmeldung.');
  const kandidaten = rmUrl ? [rmUrl] : [
    `${mcp.origin}/.well-known/oauth-protected-resource${mcp.pathname === '/' ? '' : mcp.pathname}`,
    `${mcp.origin}/.well-known/oauth-protected-resource`,
  ];
  let rm = null;
  for (const k of kandidaten) {
    nurHttps(k, 'Ressourcen-Beschreibung');
    const a = await holen(k);
    if (a.ok) { rm = await json(a, 'Ressourcen-Beschreibung'); break; }
  }
  if (!rm?.resource || !Array.isArray(rm.authorization_servers) || !rm.authorization_servers.length) {
    throw new Error('Der Server beschreibt keinen Anmeldedienst (RFC 9728).');
  }
  const issuer = nurHttps(rm.authorization_servers[0], 'Anmeldedienst');
  const pfad = issuer.pathname === '/' ? '' : issuer.pathname;
  let as = null;
  for (const k of [`${issuer.origin}/.well-known/oauth-authorization-server${pfad}`, `${issuer.origin}/.well-known/openid-configuration${pfad}`]) {
    const a = await holen(k);
    if (a.ok) { as = await json(a, 'Anmeldedienst'); break; }
  }
  if (!as?.authorization_endpoint || !as?.token_endpoint) throw new Error('Beschreibung des Anmeldedienstes fehlt (RFC 8414).');
  if (as.issuer && as.issuer.replace(/\/$/, '') !== issuer.href.replace(/\/$/, '')) throw new Error('Anmeldedienst meldet einen anderen Aussteller (issuer).');
  if (Array.isArray(as.code_challenge_methods_supported) && !as.code_challenge_methods_supported.includes('S256')) {
    throw new Error('Der Anmeldedienst unterstützt kein PKCE mit S256.');
  }
  for (const k of ['authorization_endpoint', 'token_endpoint', 'registration_endpoint', 'revocation_endpoint']) if (as[k]) nurHttps(as[k], k);
  return {
    mcpUrl: mcp.href, resource: rm.resource, issuer: as.issuer || issuer.href.replace(/\/$/, ''),
    scope: (rm.scopes_supported || as.scopes_supported || []).join(' '),
    endpunkte: { authorize: as.authorization_endpoint, token: as.token_endpoint, register: as.registration_endpoint || '', revoke: as.revocation_endpoint || '' },
    issParam: !!as.authorization_response_iss_parameter_supported,
    name: rm.resource_name || new URL(rm.resource).host,
  };
}

/** Schritt 4: Selbst-Registrierung (RFC 7591) als öffentliche Anwendung ohne Geheimnis. */
export async function registrieren(info, redirect) {
  if (!info.endpunkte.register) throw new Error('Der Anmeldedienst erlaubt keine Selbst-Registrierung. Bitte eine Client-ID eintragen.');
  const a = await holen(info.endpunkte.register, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: 'DEVinDEV Authenticator', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'], token_endpoint_auth_method: 'none', ...(info.scope ? { scope: info.scope } : {}),
    }),
  });
  const d = await json(a, 'Registrierung');
  if (!d.client_id) throw new Error('Registrierung ohne client_id.');
  return d.client_id;
}

function zufall(n) {
  const a = crypto.getRandomValues(new Uint8Array(n));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function challenge(verifier) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Schritt 5–7: Freigabe im Browserfenster, Code gegen Tokens. */
export async function anmelden(info, clientId, redirect) {
  const verifier = zufall(48);
  const state = zufall(24);
  const u = new URL(info.endpunkte.authorize);
  u.search = new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: redirect, code_challenge: await challenge(verifier),
    code_challenge_method: 'S256', state, resource: info.resource, ...(info.scope ? { scope: info.scope } : {}),
  }).toString();
  let rueck;
  try {
    rueck = await chrome.identity.launchWebAuthFlow({ url: u.href, interactive: true });
  } catch (e) {
    throw new Error(/did not approve|canceled|closed/i.test(String(e?.message)) ? 'Anmeldung abgebrochen.' : `Anmeldefenster: ${e?.message || e}`);
  }
  const r = new URL(rueck);
  if (!rueck.startsWith(redirect)) throw new Error('Rückleitung an eine unerwartete Adresse.');
  const p = r.searchParams;
  if (p.get('state') !== state) throw new Error('Antwort gehört nicht zu dieser Anmeldung (state).');
  if (p.get('iss') && p.get('iss').replace(/\/$/, '') !== info.issuer.replace(/\/$/, '')) throw new Error('Antwort von einem anderen Anmeldedienst (iss).');
  if (info.issParam && !p.get('iss')) throw new Error('Antwort ohne Aussteller (iss).');
  if (p.get('error')) throw new Error(`Anmeldung abgelehnt: ${p.get('error_description') || p.get('error')}`);
  const code = p.get('code');
  if (!code) throw new Error('Antwort ohne Code.');
  return tokenAnfrage(info, { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect, client_id: clientId, resource: info.resource });
}

export async function erneuern(info, clientId, refreshToken) {
  return tokenAnfrage(info, { grant_type: 'refresh_token', refresh_token: refreshToken, client_id: clientId, resource: info.resource });
}

async function tokenAnfrage(info, felder) {
  const a = await holen(info.endpunkte.token, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(felder).toString(),
  });
  const d = await json(a, 'Token');
  if (!d.access_token || String(d.token_type || '').toLowerCase() !== 'bearer') throw new Error('Token-Antwort unvollständig.');
  return {
    zugang: d.access_token, zugangBis: Date.now() + Math.max(30, Number(d.expires_in) || 3600) * 1000,
    erneuern: d.refresh_token || felder.refresh_token || '', scope: d.scope || '',
  };
}

export async function widerrufen(info, clientId, token) {
  if (!info.endpunkte.revoke || !token) return false;
  const a = await holen(info.endpunkte.revoke, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token, client_id: clientId }).toString(),
  });
  return a.ok;
}

// ── MCP-Client ──
async function rpc(mcpUrl, token, sitzung, nachricht) {
  const kopf = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': PROTOKOLL, Authorization: `Bearer ${token}` };
  if (sitzung) kopf['Mcp-Session-Id'] = sitzung;
  const a = await holen(mcpUrl, { method: 'POST', headers: kopf, body: JSON.stringify(nachricht) });
  if (a.status === 401) { const e = new Error('Zugang abgelaufen oder widerrufen.'); e.code = 401; throw e; }
  if (a.status === 202 || a.status === 204) return { sitzung: a.headers.get('Mcp-Session-Id') || sitzung, d: null };
  const text = await a.text();
  if (!a.ok) throw new Error(`MCP: HTTP ${a.status} – ${text.slice(0, 160)}`);
  let d = null;
  if ((a.headers.get('Content-Type') || '').includes('text/event-stream')) {
    for (const block of text.split(/\r?\n\r?\n/)) {
      const daten = block.split(/\r?\n/).filter((z) => z.startsWith('data:')).map((z) => z.slice(5).trimStart()).join('\n');
      if (!daten) continue;
      try { const j = JSON.parse(daten); if (j.id === nachricht.id) d = j; } catch { /* nächster Block */ }
    }
  } else {
    try { d = JSON.parse(text); } catch { throw new Error('MCP-Antwort ist kein JSON.'); }
  }
  if (d?.error) throw new Error(`MCP-Fehler ${d.error.code}: ${d.error.message}`);
  return { sitzung: a.headers.get('Mcp-Session-Id') || sitzung, d: d?.result };
}

/** Sitzung öffnen, eine Anfrage stellen, Ergebnis zurück. */
export async function aufruf(mcpUrl, token, methode, params = {}) {
  const init = await rpc(mcpUrl, token, null, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: PROTOKOLL, capabilities: {}, clientInfo: { name: 'DEVinDEV Authenticator', version: '1.0.0' } } });
  await rpc(mcpUrl, token, init.sitzung, { jsonrpc: '2.0', method: 'notifications/initialized' });
  const r = await rpc(mcpUrl, token, init.sitzung, { jsonrpc: '2.0', id: 2, method: methode, params });
  return { server: init.d?.serverInfo || null, ergebnis: r.d };
}
