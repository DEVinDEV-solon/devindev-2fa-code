// DEVinDEV Authenticator · Prüfstand: kleiner QR-Erzeuger NUR für Tests des QR-Scanners (Byte-Modus, Fehlerstufe L, Version 1–6, Maske 0).
// Nicht Teil der Apps. Aufbau nach ISO/IEC 18004 (Finder, Timing, Ausrichtung, Reed-Solomon, Formatinfo).
//   node pruefung/qr-erzeugen.mjs                 Selbsttest: erzeugen und mit lib/jsqr.js zurücklesen
//   import { qrMatrix, qrRgba } from './qr-erzeugen.mjs'

const ROH = [0, 26, 44, 70, 100, 134, 172];        // Codewörter je Version
const EC_L = [0, 7, 10, 15, 20, 26, 18];           // Fehlerkorrektur-Codewörter je Block (Stufe L)
const BLOECKE_L = [0, 1, 1, 1, 1, 1, 2];
const AUSRICHTUNG = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34]];

function gfMal(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
  return z & 0xff;
}
function rsTeiler(grad) {
  const t = new Array(grad).fill(0); t[grad - 1] = 1;
  let wurzel = 1;
  for (let i = 0; i < grad; i++) {
    for (let j = 0; j < grad; j++) { t[j] = gfMal(t[j], wurzel); if (j + 1 < grad) t[j] ^= t[j + 1]; }
    wurzel = gfMal(wurzel, 2);
  }
  return t;
}
function rsRest(daten, teiler) {
  const r = new Array(teiler.length).fill(0);
  for (const b of daten) { const f = b ^ r.shift(); r.push(0); teiler.forEach((t, i) => { r[i] ^= gfMal(t, f); }); }
  return r;
}

export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1;
  while (v <= 6 && ROH[v] - EC_L[v] * BLOECKE_L[v] < Math.ceil((4 + 8 + bytes.length * 8) / 8)) v++;
  if (v > 6) throw new Error('Text zu lang für Version 6-L');
  const datenCw = ROH[v] - EC_L[v] * BLOECKE_L[v];
  // Bitstrom
  const bits = [];
  const schreib = (wert, n) => { for (let i = n - 1; i >= 0; i--) bits.push((wert >>> i) & 1); };
  schreib(0b0100, 4); schreib(bytes.length, 8); for (const b of bytes) schreib(b, 8);
  schreib(0, Math.min(4, datenCw * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let p = 0xec; bits.length < datenCw * 8; p ^= 0xec ^ 0x11) schreib(p, 8);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  // Blöcke + Reed-Solomon, verschränkt
  const nb = BLOECKE_L[v], proBlock = datenCw / nb, teiler = rsTeiler(EC_L[v]);
  const bl = []; for (let i = 0; i < nb; i++) bl.push(cw.slice(i * proBlock, (i + 1) * proBlock));
  const ec = bl.map((b) => rsRest(b, teiler));
  const alle = [];
  for (let i = 0; i < proBlock; i++) for (const b of bl) alle.push(b[i]);
  for (let i = 0; i < EC_L[v]; i++) for (const e of ec) alle.push(e[i]);
  // Matrix
  const n = 17 + 4 * v;
  const m = Array.from({ length: n }, () => new Array(n).fill(false));
  const fest = Array.from({ length: n }, () => new Array(n).fill(false));
  const setz = (x, y, d) => { m[y][x] = d; fest[y][x] = true; };
  for (let i = 0; i < n; i++) { setz(6, i, i % 2 === 0); setz(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < n && y >= 0 && y < n) setz(x, y, d !== 2 && d !== 4);
    }
  }
  const pos = AUSRICHTUNG[v], l = pos.length - 1;
  for (let i = 0; i <= l; i++) for (let j = 0; j <= l; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === l) || (i === l && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setz(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const format = (maske) => {
    const daten = (1 << 3) | maske; // Stufe L = 01
    let rest = daten; for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const b = ((daten << 10) | rest) ^ 0x5412;
    const bit = (i) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) setz(8, i, bit(i));
    setz(8, 7, bit(6)); setz(8, 8, bit(7)); setz(7, 8, bit(8));
    for (let i = 9; i < 15; i++) setz(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) setz(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) setz(8, n - 15 + i, bit(i));
    setz(8, n - 8, true);
  };
  format(0);
  let k = 0;
  for (let rechts = n - 1; rechts >= 1; rechts -= 2) {
    if (rechts === 6) rechts = 5;
    for (let s = 0; s < n; s++) for (let j = 0; j < 2; j++) {
      const x = rechts - j, hoch = ((rechts + 1) & 2) === 0, y = hoch ? n - 1 - s : s;
      if (!fest[y][x] && k < alle.length * 8) { m[y][x] = ((alle[k >>> 3] >>> (7 - (k & 7))) & 1) === 1; k++; }
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fest[y][x] && (x + y) % 2 === 0) m[y][x] = !m[y][x];
  format(0);
  return m;
}

/** RGBA-Pixel (schwarz auf weiß) mit 4 Modulen Ruhezone. */
export function qrRgba(matrix, modul = 6, rand = 4) {
  const n = matrix.length, b = (n + 2 * rand) * modul;
  const px = new Uint8ClampedArray(b * b * 4).fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!matrix[y][x]) continue;
    for (let yy = 0; yy < modul; yy++) for (let xx = 0; xx < modul; xx++) {
      const i = (((y + rand) * modul + yy) * b + (x + rand) * modul + xx) * 4;
      px[i] = px[i + 1] = px[i + 2] = 0;
    }
  }
  return { daten: px, breite: b, hoehe: b };
}

// Selbsttest
if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('qr-erzeugen.mjs')) {
  const { default: jsQR } = await import('../lib/jsqr.js');
  const proben = [
    'otpauth://totp/Demo:demo@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Demo',
    'otpauth://totp/verlegerei.de:demo%40example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=verlegerei.de',
    'otpauth-migration://offline?data=CjEKCkhlbGxvId6tvu8SBGRlbW8aBERlbW8gASgBMAIQARgBIAA%3D',
    'https://example.com/',
  ];
  let fehler = 0;
  for (const t of proben) {
    const m = qrMatrix(t);
    const { daten, breite, hoehe } = qrRgba(m);
    const r = jsQR(daten, breite, hoehe);
    const ok = r?.data === t;
    if (!ok) fehler++;
    console.log(`${ok ? 'OK  ' : 'FEHL'} v${(m.length - 17) / 4} ${t.slice(0, 48)}…`);
  }
  process.exitCode = fehler ? 1 : 0;
}
