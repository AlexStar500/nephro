/* NEPHRO STUDIO — утилиты: кодировки, хеши, JSON, пароли, UUID, числа, транслит. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8');

  const TRANSLIT_MAP = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e', 'ж': 'zh',
    'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o',
    'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts',
    'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya'
  };

  function transliterate(text) {
    const out = [];
    for (const ch of String(text || '').toLowerCase()) {
      if (Object.prototype.hasOwnProperty.call(TRANSLIT_MAP, ch)) out.push(TRANSLIT_MAP[ch]);
      else if (/[a-z0-9]/.test(ch)) out.push(ch);
      else out.push(' ');
    }
    return out.join('').replace(/\s+/g, ' ').trim();
  }

  function slugify(text) {
    return transliterate(text).split(' ').filter(Boolean).join('-').toLowerCase();
  }

  // ---------------- bytes / base64 / utf8 ---------------- //
  function utf8Encode(text) { return enc.encode(String(text == null ? '' : text)); }
  function utf8Decode(bytes) { return dec.decode(bytes); }

  function bytesToB64(bytes) {
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(bin);
  }

  function b64ToBytes(text) {
    const clean = String(text || '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!clean) return new Uint8Array(0);
    const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
    let bin;
    try { bin = atob(padded); } catch (e) { throw new Error('это не похоже на Base64'); }
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function b64Encode(text) { return bytesToB64(utf8Encode(text)); }
  function b64Decode(text) { return dec.decode(b64ToBytes(text)); }

  function urlEncode(text) { return encodeURIComponent(String(text || '')); }
  function urlDecode(text) {
    try { return decodeURIComponent(String(text || '')); }
    catch (e) { throw new Error('некорректная URL-кодировка'); }
  }

  // ---------------- MD5 (чистый JS; SubtleCrypto его не умеет) ---------------- //
  const MD5_S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  const MD5_K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;

  function md5Hex(bytes) {
    const len = bytes.length;
    const padLen = Math.ceil((len + 1 + 8) / 64) * 64;
    const msg = new Uint8Array(padLen);
    msg.set(bytes);
    msg[len] = 0x80;
    const dv = new DataView(msg.buffer);
    const bitLen = len * 8;
    dv.setUint32(padLen - 8, bitLen >>> 0, true);
    dv.setUint32(padLen - 4, Math.floor(bitLen / 4294967296), true);
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    const M = new Uint32Array(16);
    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + MD5_K[i] + M[g]) >>> 0;
        A = D; D = C; C = B;
        const sh = MD5_S[i];
        B = (B + ((F << sh) | (F >>> (32 - sh)))) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    let hex = '';
    for (const n of [a0, b0, c0, d0]) {
      for (let i = 0; i < 4; i++) hex += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
    }
    return hex;
  }

  function toHex(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
    return s;
  }

  async function hashText(text, algo) {
    const bytes = utf8Encode(text);
    const want = (algo || 'all').toLowerCase();
    const out = {};
    if (want === 'all' || want === 'md5') out.md5 = md5Hex(bytes);
    const subtle = root.crypto && root.crypto.subtle;
    const algos = { sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' };
    for (const key of Object.keys(algos)) {
      if (want !== 'all' && want !== key) continue;
      if (!subtle) throw new Error('WebCrypto (crypto.subtle) недоступен: открой сайт по HTTPS или localhost');
      const buf = await subtle.digest(algos[key], bytes);
      out[key] = toHex(new Uint8Array(buf));
    }
    if (want !== 'all' && !(want in out)) throw new Error('неизвестный алгоритм хеширования: ' + algo);
    return want === 'all' ? out : out[want];
  }

  // ---------------- JSON ---------------- //
  function jsonLocate(text, err) {
    const m = /position\s+(\d+)/i.exec(err.message || '');
    if (m) {
      const pos = Math.min(Number(m[1]), text.length);
      const before = text.slice(0, pos);
      const line = before.split('\n').length;
      const col = pos - before.lastIndexOf('\n');
      return { line, col };
    }
    return { line: 0, col: 0 };
  }

  function jsonParse(text) {
    try { return JSON.parse(text); }
    catch (err) {
      const loc = jsonLocate(String(text || ''), err);
      const where = loc.line ? `строка ${loc.line}, колонка ${loc.col} — ` : '';
      throw new Error(`JSON сломан: ${where}${err.message}`);
    }
  }

  function jsonPretty(text, indent, sortKeys) {
    const obj = jsonParse(text);
    const ind = Math.max(0, Math.min(10, indent == null ? 2 : Number(indent) || 0));
    if (!sortKeys) return JSON.stringify(obj, null, ind);
    const sort = (v) => {
      if (Array.isArray(v)) return v.map(sort);
      if (v && typeof v === 'object') {
        const o = {};
        for (const k of Object.keys(v).sort()) o[k] = sort(v[k]);
        return o;
      }
      return v;
    };
    return JSON.stringify(sort(obj), null, ind);
  }

  function jsonMinify(text) { return JSON.stringify(jsonParse(text)); }

  // ---------------- пароли / UUID ---------------- //
  function randomInt(max) {
    if (root.crypto && root.crypto.getRandomValues) {
      const a = new Uint32Array(1);
      const limit = Math.floor(0x100000000 / max) * max;
      let v;
      do { root.crypto.getRandomValues(a); v = a[0]; } while (v >= limit);
      return v % max;
    }
    return Math.floor(Math.random() * max);
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function generatePassword(length, opts) {
    opts = opts || {};
    length = Math.max(4, Math.min(256, parseInt(length, 10) || 20));
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const digits = '0123456789';
    const symbols = '!@#$%^&*()-_=+[]{}:,.?/|~';
    let alphabet = lower;
    const required = [lower[randomInt(lower.length)]];
    if (opts.upper !== false) { alphabet += upper; required.push(upper[randomInt(upper.length)]); }
    if (opts.digits !== false) { alphabet += digits; required.push(digits[randomInt(digits.length)]); }
    if (opts.symbols !== false) { alphabet += symbols; required.push(symbols[randomInt(symbols.length)]); }
    const chars = required.slice();
    while (chars.length < length) chars.push(alphabet[randomInt(alphabet.length)]);
    return shuffle(chars).join('');
  }

  function passwordStrength(pw) {
    pw = String(pw || '');
    let pool = 0;
    if (/[a-z]/.test(pw)) pool += 26;
    if (/[A-Z]/.test(pw)) pool += 26;
    if (/\d/.test(pw)) pool += 10;
    if (/[^\w\s]/.test(pw)) pool += 32;
    const bits = pool ? pw.length * Math.log2(pool) : 0;
    if (bits < 30) return { score: 0, label: 'очень слабый', bits };
    if (bits < 50) return { score: 1, label: 'слабый', bits };
    if (bits < 70) return { score: 2, label: 'средний', bits };
    if (bits < 100) return { score: 3, label: 'крепкий', bits };
    return { score: 4, label: 'очень крепкий', bits };
  }

  function newUuid() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') return root.crypto.randomUUID();
    const b = new Uint8Array(16);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(b);
    else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = toHex(b);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // ---------------- числа ---------------- //
  function parseIntAuto(text) {
    let s = String(text == null ? '' : text).trim().replace(/[_\s]/g, '');
    if (!s) throw new Error('введи число');
    let sign = 1;
    if (s[0] === '+' || s[0] === '-') { if (s[0] === '-') sign = -1; s = s.slice(1); }
    const low = s.toLowerCase();
    const parseRadix = (str, radix) => {
      if (!str || ![...str].every(ch => parseInt(ch, radix) >= 0 && parseInt(ch, radix) < radix)) {
        throw new Error('не получается прочитать число: ' + text);
      }
      let v = 0n;
      for (const ch of str.toLowerCase()) v = v * BigInt(radix) + BigInt(parseInt(ch, radix));
      return v;
    };
    try {
      let v;
      if (low.startsWith('0x')) v = parseRadix(s.slice(2), 16);
      else if (low.startsWith('hex:')) v = parseRadix(s.slice(4), 16);
      else if (low.startsWith('0b')) v = parseRadix(s.slice(2), 2);
      else if (low.startsWith('bin:')) v = parseRadix(s.slice(4), 2);
      else if (low.startsWith('0o')) v = parseRadix(s.slice(2), 8);
      else if (low.startsWith('oct:')) v = parseRadix(s.slice(4), 8);
      else v = parseRadix(s, 10);
      const n = Number(v);
      if (!Number.isSafeInteger(n)) throw new Error('слишком большое число');
      return sign * n;
    } catch (e) {
      throw new Error('не получается прочитать число: ' + text);
    }
  }

  function numberBases(value) {
    const neg = value < 0 ? '-' : '';
    const a = Math.abs(value);
    return { DEC: String(value), HEX: neg + a.toString(16).toUpperCase(), BIN: neg + a.toString(2), OCT: neg + a.toString(8) };
  }

  // ---------------- детерминированный ГПСЧ ---------------- //
  function mulberry32(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function downloadText(text, filename, mime) {
    downloadBlob(new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' }), filename);
  }

  NS.Tools = {
    transliterate, slugify, utf8Encode, utf8Decode, bytesToB64, b64ToBytes, b64Encode, b64Decode,
    urlEncode, urlDecode, md5Hex, hashText, jsonParse, jsonPretty, jsonMinify,
    generatePassword, passwordStrength, newUuid, parseIntAuto, numberBases,
    mulberry32, downloadBlob, downloadText, toHex
  };
})(typeof window !== 'undefined' ? window : globalThis);
