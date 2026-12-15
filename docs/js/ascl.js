/* NEPHRO STUDIO — ASCL (A Script Capture Language): компилятор .asc → пиксели и декодер пиксели → .asc. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const P = NS.Palette;
  const DATA = NS.DATA = NS.DATA || {};

  const CLEAR = [0, 0, 0, 0];
  const WHITE = [255, 255, 255, 255];
  const TRANSPARENT_TOKENS = new Set(['-', '.', '_', 'x', 'none', 'null', 'nil', 'transparent', 'trnsp']);
  const STANDARD_ALIASES = new Set(['standard', 'standart', 'std', 's', 'normal', 'hex', 'rgb']);
  const CUSTOM_ALIASES = new Set(['custom', 'c', 'indexed', 'palette', 'idx', 'p']);
  const FORMATS = { png: ['PNG', '.png'], bmp: ['BMP', '.bmp'], jpg: ['JPEG', '.jpg'], jpeg: ['JPEG', '.jpg'], gif: ['GIF', '.gif'],
    tga: ['TGA', '.tga'], webp: ['WEBP', '.webp'], ico: ['ICO', '.ico'], ppm: ['PPM', '.ppm'] };
  const ALPHA_FORMATS = new Set(['PNG', 'TGA', 'WEBP', 'PPM', 'ICO']);
  const ASCII_RAMP = '@%#*+=-:. ';
  const HASHLESS = new Set(['standart', 'standard', 'std', 'hex', 'rgb', 'custom', 'palette', 'indexed']);

  class AsclError extends Error {
    constructor(message, line) { super(message); this.name = 'AsclError'; this.line = line || 0; }
  }

  function lineAt(text, index) {
    let n = 1;
    for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
    return n;
  }
  function at(ln) { return ln > 0 ? `line ${ln}: ` : ''; }
  function isTransparent(token) { return TRANSPARENT_TOKENS.has(String(token).trim().toLowerCase()); }

  function parseHexColor(token) {
    let s = String(token).trim();
    if (s.startsWith('#')) s = s.slice(1);
    if (!s || !/^[0-9a-fA-F]+$/.test(s)) return null;
    let r, g, b, a = 255;
    if (s.length === 3 || s.length === 4) {
      r = parseInt(s[0] + s[0], 16); g = parseInt(s[1] + s[1], 16); b = parseInt(s[2] + s[2], 16);
      if (s.length === 4) a = parseInt(s[3] + s[3], 16);
    } else if (s.length === 6 || s.length === 8) {
      r = parseInt(s.slice(0, 2), 16); g = parseInt(s.slice(2, 4), 16); b = parseInt(s.slice(4, 6), 16);
      if (s.length === 8) a = parseInt(s.slice(6, 8), 16);
    } else return null;
    return [r, g, b, a];
  }

  function nibble(token) {
    const s = String(token).trim();
    if (!s || s.length > 2 || !/^[0-9a-fA-F]+$/.test(s)) return null;
    return parseInt(s, 16);
  }

  function parseColor(token) {
    const t = String(token).trim().replace(/^["']|["']$/g, '');
    if (!t) throw new AsclError('empty color');
    if (isTransparent(t)) return CLEAR;
    const h = parseHexColor(t);
    if (h !== null && [3, 4, 6, 8].includes(t.replace(/^#/, '').length)) return h;
    const v = nibble(t);
    if (v !== null) return [v, v, v, 255];
    const named = P.resolveNamedColor(t);
    if (named) return [named[0], named[1], named[2], 255];
    throw new AsclError(`unknown color ${JSON.stringify(t)}`);
  }

  function parseColorField(text) {
    const parts = String(text).split(',').filter(p => p.trim() !== '');
    if (parts.length === 1) return parseColor(parts[0]);
    if (parts.length === 3 || parts.length === 4) {
      const vals = [];
      let fallback = false;
      for (const p of parts) {
        if (isTransparent(p)) { vals.push(0); continue; }
        let v = nibble(p);
        if (v === null && /^\s*\d+\s*$/.test(p)) v = Math.min(parseInt(p.trim(), 10), 255);
        if (v === null) { fallback = true; break; }
        vals.push(v);
      }
      if (!fallback) {
        if (vals.length === 3) vals.push(255);
        return vals;
      }
      return parseColor(parts.join(','));
    }
    return parseColor(text);
  }

  function parseAttrs(text) {
    const out = {};
    const re = /([A-Za-z_][\w-]*)\s*=\s*("[^"]*"|'[^']*'|[^\s,]+)/g;
    let m;
    while ((m = re.exec(text))) {
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      out[m[1].toLowerCase()] = v;
    }
    return out;
  }

  function splitLine(line, ln) {
    const cells = [];
    for (const group of line.trim().split(/\s+/)) {
      if (!group) continue;
      const comps = group.split(',').filter(c => c.trim() !== '');
      if (comps.length === 1 || comps.length === 3 || comps.length === 4) cells.push(comps);
      else if (comps.length % 3 === 0) { for (let i = 0; i < comps.length; i += 3) cells.push(comps.slice(i, i + 3)); }
      else if (comps.length % 4 === 0) { for (let i = 0; i < comps.length; i += 4) cells.push(comps.slice(i, i + 4)); }
      else throw new AsclError(`${at(ln)}could not parse pixel ${JSON.stringify(group)} (expected 1, 3 or 4 values)`, ln);
    }
    return cells;
  }

  function newDoc() {
    return { pixel: [1, 1], form: 'standard', size: null, bg: CLEAR, palette: {}, hasPalette: false,
      rows: [], outFormat: 'png', outName: null, quality: null, warnings: [] };
  }

  function cellStandard(comps, ln) {
    if (comps.length === 1) {
      const t = comps[0];
      if (isTransparent(t)) return CLEAR;
      const h = parseHexColor(t);
      if (h !== null && [3, 4, 6, 8].includes(t.replace(/^#/, '').length)) return h;
      const v = nibble(t);
      if (v !== null) return [v, v, v, 255];
      return parseColor(t);
    }
    if (comps.length !== 3 && comps.length !== 4) {
      throw new AsclError(`line ${ln}: a pixel must contain 1, 3 or 4 values, not ${comps.length}`, ln);
    }
    const vals = [];
    for (const t of comps) {
      if (isTransparent(t)) { vals.push(0); continue; }
      const v = nibble(t);
      if (v === null) throw new AsclError(`line ${ln}: ${JSON.stringify(t)} is not a hex value in 00..FF`, ln);
      vals.push(v);
    }
    if (vals.length === 3) vals.push(255);
    return vals;
  }

  function customToken(token, doc, ln) {
    const t = String(token).trim();
    if (isTransparent(t)) return CLEAR;
    if (/^\d+$/.test(t)) {
      const n = parseInt(t, 10);
      if (doc.hasPalette) {
        if (!(n in doc.palette)) throw new AsclError(`line ${ln}: index ${n} is missing from the palette`, ln);
        return doc.palette[n];
      }
      const v = Math.min(n, 255);
      return [v, v, v, 255];
    }
    return parseColor(t);
  }

  function cellCustom(comps, doc, ln) {
    if (comps.length === 1) return customToken(comps[0], doc, ln);
    if (comps.length !== 3 && comps.length !== 4) {
      throw new AsclError(`line ${ln}: a pixel must contain 1, 3 or 4 values, not ${comps.length}`, ln);
    }
    const parts = comps.map(c => customToken(c, doc, ln));
    if (parts.some(p => p[3] === 0)) return CLEAR;
    if (parts.length === 4) return [parts[0][0], parts[1][0], parts[2][0], parts[3][3]];
    return [Math.floor((parts[0][0] + parts[1][0] + parts[2][0]) / 3),
      Math.floor((parts[0][1] + parts[1][1] + parts[2][1]) / 3),
      Math.floor((parts[0][2] + parts[1][2] + parts[2][2]) / 3), 255];
  }

  function parsePalette(body, ln) {
    const out = {};
    const re = /(\d+)\s*[=:]\s*([^\s;|]+)/g;
    let m, count = 0;
    while ((m = re.exec(body))) { out[parseInt(m[1], 10)] = parseColorField(m[2]); count++; }
    if (!count) throw new AsclError(`${at(ln)}the palette must contain entries like 1=#FF0000`, ln);
    const rest = body.replace(re, ' ');
    for (const ch of rest) {
      if (!' \t\r\n;|'.includes(ch)) throw new AsclError(`${at(ln)}cannot read palette entry (${JSON.stringify(ch)}), expected 1=#FF0000`, ln);
    }
    return out;
  }

  function parseNumberPair(rest, tag, ln) {
    const nums = (String(rest).match(/\d+/g) || []).map(Number);
    let w, h;
    if (nums.length === 1) w = h = nums[0];
    else if (nums.length >= 2) { w = nums[0]; h = nums[1]; }
    else throw new AsclError(`line ${ln}: <${tag}=...> expects numbers, got ${JSON.stringify(rest)}`, ln);
    if (w < 1 || h < 1) throw new AsclError(`line ${ln}: <${tag}> must be >= 1`, ln);
    return [w, h];
  }

  function applyTag(doc, name, rest, ln) {
    if (name === 'type' || name === 'scale' || name === 'zoom' || name === 'size') {
      if (name === 'size') { doc.size = parseNumberPair(rest, name, ln); return; }
      const cleaned = String(rest).replace(/\s/g, '').toLowerCase();
      if (cleaned === 'auto' || cleaned === 'none' || cleaned === '1px1px') { doc.pixel = [1, 1]; return; }
      const [w, h] = parseNumberPair(rest, name, ln);
      if (w > 512 || h > 512) throw new AsclError(`line ${ln}: pixel size ${w}x${h} is too large`, ln);
      doc.pixel = [w, h];
      return;
    }
    if (name === 'form') {
      const v = String(rest).trim().replace(/^["']|["']$/g, '').toLowerCase();
      if (STANDARD_ALIASES.has(v)) doc.form = 'standard';
      else if (CUSTOM_ALIASES.has(v)) doc.form = 'custom';
      else throw new AsclError(`line ${ln}: unknown form ${JSON.stringify(rest)} (standart or custom)`, ln);
      return;
    }
    if (name === 'bg' || name === 'background') { doc.bg = parseColorField(rest); return; }
    if (name === 'palette' || name === 'pal') {
      doc.palette = parsePalette(rest, ln);
      if (!(0 in doc.palette)) doc.palette[0] = CLEAR;
      doc.hasPalette = true;
      return;
    }
    if (name === 'name' || name === 'output' || name === 'out') {
      doc.outName = String(rest).trim().replace(/^["']|["']$/g, '');
      return;
    }
    if (name === 'convert') {
      const attrs = parseAttrs(rest);
      const fmt = attrs.format || attrs.to || attrs.ext || '';
      if (fmt) {
        doc.outFormat = String(fmt).toLowerCase().replace(/^\.+/, '');
        if (!(doc.outFormat in FORMATS)) {
          throw new AsclError(`line ${ln}: format ${JSON.stringify(fmt)} is not supported (${Object.keys(FORMATS).sort().join(', ')})`, ln);
        }
      }
      for (const key of ['name', 'out', 'file', 'path']) if (key in attrs) doc.outName = attrs[key];
      if ('quality' in attrs) {
        const q = Number(attrs.quality);
        if (!isFinite(q)) throw new AsclError(`line ${ln}: quality must be a number`, ln);
        doc.quality = Math.trunc(q);
      }
      return;
    }
    throw new AsclError(`line ${ln}: unknown tag <${name}>`, ln);
  }

  function parseRows(pieces, doc) {
    const rows = [];
    for (const [text, startLine] of pieces) {
      const chunks = text.split('\n');
      for (let offset = 0; offset < chunks.length; offset++) {
        const ln = startLine + offset;
        for (const part of chunks[offset].split(/[;|]+/)) {
          if (!part.trim()) continue;
          const cells = splitLine(part, ln);
          rows.push(doc.form === 'custom' ? cells.map(c => cellCustom(c, doc, ln)) : cells.map(c => cellStandard(c, ln)));
        }
      }
    }
    return rows;
  }

  function parse(text, basePalette) {
    text = String(text == null ? '' : text).replace(/^\ufeff/, '');
    const original = text;
    text = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, m => m.replace(/[^\n]/g, ' '));
    const doc = newDoc();
    if (basePalette) {
      for (const k of Object.keys(basePalette)) doc.palette[k] = basePalette[k];
      if (!(0 in doc.palette)) doc.palette[0] = CLEAR;
      doc.hasPalette = true;
    }
    const pending = [];
    let container = null, containerLine = 0, containerBuf = [];
    let sawImg = false, pos = 0;
    const flush = () => {
      if (pending.length) { doc.rows.push(...parseRows(pending, doc)); pending.length = 0; }
    };
    const TAG_RE = /<([^<>]*)>/g;
    let m;
    while ((m = TAG_RE.exec(text))) {
      const start = m.index, end = TAG_RE.lastIndex;
      const chunk = text.slice(pos, start);
      if (chunk.trim()) {
        const piece = [chunk, lineAt(text, pos)];
        if (container !== null) containerBuf.push(piece);
        else if (sawImg) pending.push(piece);
        else throw new AsclError(`line ${piece[1]}: text outside of tags, expected <img ...>`, piece[1]);
      }
      pos = end;
      const ln = lineAt(text, start);
      const body = m[1];
      if (!body.trim()) throw new AsclError(`line ${ln}: empty tag <>`, ln);
      const head = /^\s*(\/?)\s*([A-Za-z_][\w-]*)/.exec(body);
      if (!head) throw new AsclError(`line ${ln}: a tag must start with a name, e.g. <type=4px4px>`, ln);
      const closing = head[1] === '/';
      const name = head[2].toLowerCase();
      let off = head[0].length;
      while (off < body.length && (body[off] === ' ' || body[off] === '\t')) off++;
      if (off < body.length && body[off] === '=') {
        off++;
        while (off < body.length && (body[off] === ' ' || body[off] === '\t')) off++;
      }
      const rest = body.slice(off);
      const restLine = lineAt(text, start + 1 + off);
      if (closing) {
        if (name === 'img') flush();
        else if (container !== null && name === container) {
          applyTag(doc, container, containerBuf.map(p => p[0]).join('\n'), ln);
          container = null; containerBuf = [];
        }
        continue;
      }
      if ((name === 'palette' || name === 'pal') && !rest.trim()) {
        if (container !== null) throw new AsclError(`line ${ln}: <${container}> is not closed`, ln);
        container = name; containerLine = ln; containerBuf = [];
        continue;
      }
      if (container !== null) {
        throw new AsclError(`line ${containerLine}: <${container}> is not closed by </${container}>`, containerLine);
      }
      if (name === 'img') {
        sawImg = true;
        if (rest.trim()) pending.push([rest, restLine]);
        continue;
      }
      flush();
      applyTag(doc, name, rest.trim(), ln);
    }
    if (container !== null) {
      throw new AsclError(`line ${containerLine}: <${container}> is not closed by </${container}>`, containerLine);
    }
    flush();
    if (!doc.rows.length) throw new AsclError('the file has no pixels at all (an <img ...> tag is required)');
    return doc;
  }

  function buildGrid(doc) {
    const maxW = doc.rows.reduce((m, r) => Math.max(m, r.length), 0);
    let width, height;
    if (doc.size) {
      [width, height] = doc.size;
      if (maxW > width || doc.rows.length > height) {
        doc.warnings.push(`данные ${maxW}x${doc.rows.length} не помещаются в <size=${width}x${height}>, лишнее обрезано`);
      }
    } else { width = maxW; height = doc.rows.length; }
    const grid = [];
    for (let y = 0; y < height; y++) {
      const row = new Array(width);
      for (let x = 0; x < width; x++) row[x] = doc.bg.slice();
      const src = doc.rows[y];
      if (src) for (let x = 0; x < Math.min(src.length, width); x++) row[x] = src[x].slice();
      grid.push(row);
    }
    return grid;
  }

  function gridToImageData(grid, pixel) {
    const rows = grid.length, cols = grid[0] ? grid[0].length : 0;
    const sx = pixel[0], sy = pixel[1];
    const width = cols * sx, height = rows * sy;
    if (width > 16384 || height > 16384 || width * height > 100e6) {
      throw new AsclError(`картинка ${width}x${height} слишком большая для браузера`);
    }
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < rows; y++) {
      const row = grid[y];
      for (let x = 0; x < cols; x++) {
        const c = row[x];
        for (let dy = 0; dy < sy; dy++) {
          let p = ((y * sy + dy) * width + x * sx) * 4;
          for (let dx = 0; dx < sx; dx++) {
            data[p] = c[0]; data[p + 1] = c[1]; data[p + 2] = c[2]; data[p + 3] = c[3];
            p += 4;
          }
        }
      }
    }
    return { width, height, data };
  }

  /** Компилирует ASCL-код в ImageData-подобный объект. */
  function compileCode(code) {
    const doc = parse(code);
    const grid = buildGrid(doc);
    const image = gridToImageData(grid, doc.pixel);
    return { image, doc, grid, cols: grid[0].length, rows: grid.length, pixel: doc.pixel.slice(),
      width: image.width, height: image.height, warnings: doc.warnings.slice() };
  }

  function asciiPreview(grid) {
    return grid.map(row => row.map(([r, g, b, a]) => {
      if (a === 0) return ' ';
      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return ASCII_RAMP[Math.min(9, Math.floor(luma * 10))];
    }).join('').replace(/\s+$/, '')).join('\n');
  }

  // ====================================================================== //
  //  Декодер: пиксели → .asc
  // ====================================================================== //
  function detectCell(img, maxBlock) {
    maxBlock = maxBlock || 512;
    const w = img.width, h = img.height, d = img.data;
    const same = (i, j) => d[i] === d[j] && d[i + 1] === d[j + 1] && d[i + 2] === d[j + 2] && d[i + 3] === d[j + 3];
    const minRunH = (y) => {
      let best = w, prev = y * w * 4, n = 0;
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        if (x === 0) { prev = p; n = 1; continue; }
        if (same(p, prev)) n++;
        else { if (n < best) best = n; prev = p; n = 1; }
      }
      return Math.min(best, n);
    };
    const minRunV = (x) => {
      let best = h, prev = x * 4, n = 0;
      for (let y = 0; y < h; y++) {
        const p = (y * w + x) * 4;
        if (y === 0) { prev = p; n = 1; continue; }
        if (same(p, prev)) n++;
        else { if (n < best) best = n; prev = p; n = 1; }
      }
      return Math.min(best, n);
    };
    const step = Math.max(1, Math.floor(Math.max(w, h) / 96));
    let minH = w, minV = h;
    for (let y = 0; y < h; y += step) minH = Math.min(minH, minRunH(y));
    for (let x = 0; x < w; x += step) minV = Math.min(minV, minRunV(x));
    const n = Math.min(minH, minV);
    if (n < 2 || n > maxBlock || w % n || h % n) return 1;
    return n;
  }

  function nearestSample(img, gw, gh) {
    const w = img.width, h = img.height, d = img.data;
    const data = new Uint8ClampedArray(gw * gh * 4);
    for (let y = 0; y < gh; y++) {
      const sy = Math.min(h - 1, Math.max(0, Math.floor(y * h / gh)));
      for (let x = 0; x < gw; x++) {
        const sx = Math.min(w - 1, Math.max(0, Math.floor(x * w / gw)));
        const si = (sy * w + sx) * 4, di = (y * gw + x) * 4;
        data[di] = d[si]; data[di + 1] = d[si + 1]; data[di + 2] = d[si + 2]; data[di + 3] = d[si + 3];
      }
    }
    return { width: gw, height: gh, data };
  }

  function boxSample(img, gw, gh) {
    const w = img.width, h = img.height, d = img.data;
    const data = new Uint8ClampedArray(gw * gh * 4);
    for (let y = 0; y < gh; y++) {
      const y0 = y * h / gh, y1 = (y + 1) * h / gh;
      const iy0 = Math.floor(y0), iy1 = Math.min(h, Math.ceil(y1));
      for (let x = 0; x < gw; x++) {
        const x0 = x * w / gw, x1 = (x + 1) * w / gw;
        const ix0 = Math.floor(x0), ix1 = Math.min(w, Math.ceil(x1));
        let sr = 0, sg = 0, sb = 0, sa = 0, sw = 0;
        for (let iy = iy0; iy < iy1; iy++) {
          const wy = Math.min(y1, iy + 1) - Math.max(y0, iy);
          if (wy <= 0) continue;
          for (let ix = ix0; ix < ix1; ix++) {
            const wx = Math.min(x1, ix + 1) - Math.max(x0, ix);
            if (wx <= 0) continue;
            const wt = wx * wy, p = (iy * w + ix) * 4, a = d[p + 3];
            sr += d[p] * a * wt; sg += d[p + 1] * a * wt; sb += d[p + 2] * a * wt; sa += a * wt; sw += wt;
          }
        }
        const di = (y * gw + x) * 4;
        if (sw <= 0 || sa <= 0) { data[di] = data[di + 1] = data[di + 2] = data[di + 3] = 0; }
        else {
          data[di] = Math.round(sr / sa); data[di + 1] = Math.round(sg / sa); data[di + 2] = Math.round(sb / sa);
          data[di + 3] = Math.round(sa / sw);
        }
      }
    }
    return { width: gw, height: gh, data };
  }

  function bilinearSample(img, gw, gh) {
    const w = img.width, h = img.height, d = img.data;
    const data = new Uint8ClampedArray(gw * gh * 4);
    const get = (x, y) => {
      x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(h - 1, y));
      const p = (y * w + x) * 4;
      return [d[p], d[p + 1], d[p + 2], d[p + 3]];
    };
    for (let y = 0; y < gh; y++) {
      const fy = (y + 0.5) * h / gh - 0.5, y0 = Math.floor(fy), ty = fy - y0;
      for (let x = 0; x < gw; x++) {
        const fx = (x + 0.5) * w / gw - 0.5, x0 = Math.floor(fx), tx = fx - x0;
        const p00 = get(x0, y0), p10 = get(x0 + 1, y0), p01 = get(x0, y0 + 1), p11 = get(x0 + 1, y0 + 1);
        let sa = 0; const acc = [0, 0, 0];
        const pts = [[p00, (1 - tx) * (1 - ty)], [p10, tx * (1 - ty)], [p01, (1 - tx) * ty], [p11, tx * ty]];
        for (const [p, wt] of pts) { const a = p[3] * wt; sa += a; acc[0] += p[0] * a; acc[1] += p[1] * a; acc[2] += p[2] * a; }
        const di = (y * gw + x) * 4;
        if (sa <= 0) { data[di] = data[di + 1] = data[di + 2] = data[di + 3] = 0; }
        else {
          data[di] = Math.round(acc[0] / sa); data[di + 1] = Math.round(acc[1] / sa); data[di + 2] = Math.round(acc[2] / sa);
          data[di + 3] = Math.round(sa);
        }
      }
    }
    return { width: gw, height: gh, data };
  }

  function sampleImage(img, gw, gh, method) {
    const m = String(method || 'BOX').toUpperCase();
    if (m === 'NEAREST') return nearestSample(img, gw, gh);
    if (gw >= img.width && gh >= img.height && (m === 'BILINEAR' || m === 'BICUBIC' || m === 'LANCZOS' || m === 'HAMMING')) {
      return bilinearSample(img, gw, gh);
    }
    return boxSample(img, gw, gh);
  }

  function defaultOptions() {
    return { gridMode: 'auto', cell: 1, cols: 64, resample: 'BOX', alphaThreshold: 8, form: 'standart',
      colorStyle: 'ascl', maxColors: 32, pixelX: 0, pixelY: 0, outFormat: 'png', quality: 0, outName: '',
      bg: '', maxSource: 2048, header: true, comments: true };
  }

  function normalizeOptions(o) {
    const d = defaultOptions();
    o = Object.assign({}, d, o || {});
    o.gridMode = ['auto', 'cells', 'fit'].includes(o.gridMode) ? o.gridMode : 'auto';
    o.form = ['standart', 'custom'].includes(o.form) ? o.form : 'standart';
    if (!['ascl', 'hex', 'hash', 'rgb', 'compact', 'named'].includes(o.colorStyle)) o.colorStyle = 'ascl';
    o.resample = ['NEAREST', 'BOX', 'MEDIAN', 'LANCZOS', 'HAMMING', 'BICUBIC', 'BILINEAR'].includes(String(o.resample).toUpperCase()) ? String(o.resample).toUpperCase() : 'BOX';
    if (!(String(o.outFormat).toLowerCase() in FORMATS)) o.outFormat = 'png'; else o.outFormat = String(o.outFormat).toLowerCase();
    o.cell = Math.max(1, Math.min(4096, parseInt(o.cell, 10) || 1));
    o.cols = Math.max(0, parseInt(o.cols, 10) || 0);
    o.maxColors = Math.max(2, Math.min(255, parseInt(o.maxColors, 10) || 2));
    o.alphaThreshold = Math.max(0, Math.min(255, parseInt(o.alphaThreshold, 10) || 0));
    o.pixelX = Math.max(0, parseInt(o.pixelX, 10) || 0);
    o.pixelY = Math.max(0, parseInt(o.pixelY, 10) || 0);
    o.quality = Math.max(0, Math.min(100, parseInt(o.quality, 10) || 0));
    o.maxSource = Math.max(0, parseInt(o.maxSource, 10) || 0);
    o.notes = [];
    return o;
  }

  const MAX_CELLS = 4096, MAX_TYPE = 512, MAX_BLOCK = 4096, COALESCE_LIMIT = 4096;

  function keyOf(c) { return ((c[0] << 24) | (c[1] << 16) | (c[2] << 8) | c[3]) >>> 0; }

  function colorCounts(img) {
    const counts = new Map();
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const k = ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return counts;
  }

  function coalesceCounts(counts, cap, notes) {
    if (counts.size <= cap) return counts;
    let step = 2, merged = new Map();
    while (true) {
      merged = new Map();
      for (const [k, n] of counts) {
        const r = (k >>> 24) & 255, g = (k >>> 16) & 255, b = (k >>> 8) & 255, a = k & 255;
        const kk = (((Math.floor(r / step) * 256 + Math.floor(g / step)) * 256 + Math.floor(b / step)) * 256 + Math.floor(a / step)) >>> 0;
        merged.set(kk, (merged.get(kk) || 0) + n);
      }
      if (merged.size <= cap || step >= 128) return merged;
      step *= 2;
    }
  }

  function unpack(k) { return [(k >>> 24) & 255, (k >>> 16) & 255, (k >>> 8) & 255, k & 255]; }

  function buildPalette(img, maxColors, notes) {
    let counts = colorCounts(img);
    if (!counts.size) return { colors: [], map: new Map() };
    const raw = counts.size;
    counts = coalesceCounts(counts, COALESCE_LIMIT);
    if (raw > COALESCE_LIMIT && notes) notes.push(`${raw} distinct colors - palette was reduced before matching`);
    const k = Math.max(2, Math.min(255, parseInt(maxColors, 10) || 32));
    let colors;
    if (counts.size > k) {
      const items = [];
      for (const [key, n] of counts) items.push({ c: unpack(key), n, key });
      colors = P.medianCut(items, k);
    } else {
      colors = Array.from(counts.entries()).sort((a, b) => (b[1] - a[1]) || (a[0] - b[0])).map(([key]) => unpack(key));
    }
    const map = new Map();
    for (const [key] of counts) {
      const c = unpack(key);
      let best = 0, bestD = Infinity;
      for (let i = 0; i < colors.length; i++) {
        const dd = P.weightedDist(c, colors[i]);
        if (dd < bestD) { bestD = dd; best = i; }
      }
      map.set(key, best + 1);
    }
    return { colors, map };
  }

  function hexColor(c, prefix) {
    const r = c[0], g = c[1], b = c[2], a = c[3];
    const h = (v) => v.toString(16).toUpperCase().padStart(2, '0');
    return (prefix || '') + h(r) + h(g) + h(b) + (a < 255 ? h(a) : '');
  }

  function byteTok(v) { return v < 16 ? v.toString(16).toUpperCase() : v.toString(16).toUpperCase().padStart(2, '0'); }

  function namedColor(c) {
    const list = P.BASIC_NAMES;
    let best = 'black', bestD = Infinity;
    for (const name of Object.keys(list)) {
      if (name === 'skyBlue' || name === 'chocolate2') continue;
      const d = P.weightedDist([c[0], c[1], c[2], 255], [list[name][0], list[name][1], list[name][2], 255]);
      if (d < bestD) { bestD = d; best = name; }
    }
    return best;
  }

  function cellToken(c, style) {
    const r = c[0], g = c[1], b = c[2], a = c[3];
    if (a === 0) return '.';
    if (style === 'ascl') {
      const parts = [byteTok(r), byteTok(g), byteTok(b)];
      if (a < 255) parts.push(byteTok(a));
      return parts.join(',');
    }
    if (style === 'rgb') return [r, g, b].map(v => v.toString(16).toUpperCase().padStart(2, '0')).join(',') + (a < 255 ? ',' + a.toString(16).toUpperCase().padStart(2, '0') : '');
    if (style === 'named') return a === 255 ? namedColor(c) : hexColor(c, '');
    if (style === 'compact' && Math.max(r, g, b, a) < 16) {
      const parts = [r, g, b].map(v => v.toString(16).toUpperCase());
      if (a < 255) parts.push(a.toString(16).toUpperCase());
      return parts.join(',');
    }
    return hexColor(c, style === 'hash' ? '#' : '');
  }

  function thousands(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'); }

  function pad2(n) { return String(n).padStart(2, '0'); }
  function nowStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  /** Картинка (ImageData-подобная) → текст ASCL. */
  function decodeImageData(img, opts, source) {
    const o = normalizeOptions(opts);
    const notes = o.notes;
    const w = img.width, h = img.height;
    if (w < 1 || h < 1) throw new Error('empty image');
    if (o.maxSource && (w > o.maxSource || h > o.maxSource)) {
      throw new Error(`исходник ${w}x${h} (${thousands(w * h)} пикселей) больше лимита ${o.maxSource}x${o.maxSource} — уменьши картинку или подними лимит (max_source=${Math.max(w, h)})`);
    }
    let mode = o.gridMode, cell = o.cell, small, autoPixel, desc;
    if (mode === 'auto') {
      cell = detectCell(img, Math.min(MAX_BLOCK, MAX_TYPE, Math.max(1, Math.min(w, h))));
      mode = cell > 1 ? 'cells' : 'fit';
      notes.push(cell > 1 ? `auto: cell ${cell}px` : 'auto: cell 1px (image is not upscaled)');
    }
    if (mode === 'cells') {
      let gw = Math.floor(w / cell), gh = Math.floor(h / cell);
      if (gw < 1 || gh < 1) {
        notes.push(`cell ${cell}px is larger than the image ${w}x${h} - using 1px`);
        cell = 1; gw = w; gh = h;
      } else if (w % cell || h % cell) {
        notes.push(`${w}x${h} is not divisible by ${cell}x${cell} - right/bottom edge is cut off`);
      }
      const data = new Uint8ClampedArray(gw * gh * 4);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const si = ((y * cell) * w + x * cell) * 4, di = (y * gw + x) * 4;
        data[di] = img.data[si]; data[di + 1] = img.data[si + 1]; data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
      }
      small = { width: gw, height: gh, data };
      desc = `${gw}x${gh} cells, cell ${cell}x${cell}px`;
      autoPixel = [cell, cell];
    } else {
      let gw;
      if (o.cols > 0) {
        gw = Math.max(1, Math.min(o.cols, w, MAX_CELLS));
        if (o.cols > MAX_CELLS) notes.push(`grid width is capped at ${MAX_CELLS} cells`);
      } else gw = Math.min(w, MAX_CELLS);
      const gh = Math.max(1, Math.min(Math.round(h * gw / w), MAX_CELLS));
      if (w > MAX_CELLS || h > MAX_CELLS) notes.push(`image ${w}x${h} is above ${MAX_CELLS}x${MAX_CELLS} - edges are cut off`);
      small = (gw === w && gh === h) ? { width: w, height: h, data: new Uint8ClampedArray(img.data) } : sampleImage(img, gw, gh, o.resample);
      desc = `${gw}x${gh} cells, filter ${o.resample}`;
      autoPixel = [1, 1];
    }
    if (o.alphaThreshold > 0) {
      const d = small.data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < o.alphaThreshold) d[i] = 0;
    }
    // ---- палитра / стиль ---- //
    let style = o.colorStyle;
    let palette = null, mapping = null;
    if (o.form === 'custom') {
      const bp = buildPalette(small, o.maxColors, notes);
      palette = bp.colors; mapping = bp.map;
    } else if (style === 'named') {
      const distinct = new Set();
      const d = small.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        distinct.add(keyOf([d[i], d[i + 1], d[i + 2], d[i + 3]]));
        if (distinct.size > 24) break;
      }
      if (distinct.size > 24) { style = 'hex'; notes.push(`named colors: ${distinct.size}+ distinct colors (max 24) - switched to hex`); }
    }
    // ---- шапка ---- //
    let px = Math.max(1, Math.min(MAX_TYPE, o.pixelX || autoPixel[0]));
    let py = Math.max(1, Math.min(MAX_TYPE, o.pixelY || autoPixel[1]));
    if ((o.pixelX || autoPixel[0]) > MAX_TYPE) notes.push(`<type> ${o.pixelX || autoPixel[0]}px on x is above ${MAX_TYPE}px - capped by the compiler`);
    if ((o.pixelY || autoPixel[1]) > MAX_TYPE) notes.push(`<type> ${o.pixelY || autoPixel[1]}px on y is above ${MAX_TYPE}px - capped by the compiler`);
    let code = '';
    const lines = [];
    if (o.header) {
      lines.push('', `// ASCL Studio - reverse conversion from ${source || 'an image'}`,
        `// ${desc} | form: ${o.form} | ${nowStamp()}`,
        `// source ${w}x${h} = ${thousands(w * h)} pixels`);
      for (const note of notes) lines.push(`// ! ${note}`);
      lines.push('');
    }
    if (o.comments) {
      lines.push(`<type=${px}px${py}px>`, `<form=${o.form}>`);
      const bg = String(o.bg || '').trim().replace(/^#/, '');
      if (bg) lines.push(`<bg=${bg}>`);
      if (palette) {
        lines.push('<palette>');
        palette.forEach((c, i) => lines.push(`  ${i + 1} = ${hexColor(c, '#')}`));
        lines.push('</palette>');
      }
    }
    lines.push('<img');
    const d = small.data;
    const gw = small.width, gh = small.height;
    for (let y = 0; y < gh; y++) {
      const cells = [];
      for (let x = 0; x < gw; x++) {
        const i = (y * gw + x) * 4;
        const a = d[i + 3];
        if (a === 0) { cells.push('.'); continue; }
        const c = [d[i], d[i + 1], d[i + 2], a];
        if (mapping) {
          const idx = mapping.get(keyOf(c));
          cells.push(idx != null ? String(idx) : nearestPaletteIndex(c, palette));
        } else cells.push(cellToken(c, style));
      }
      lines.push(' ' + cells.join(' '));
    }
    lines.push('>');
    if (o.comments) {
      let attrs = `format="${o.outFormat}"`;
      if (o.quality >= 1 && o.quality <= 100) attrs += ` quality="${o.quality}"`;
      lines.push(`<convert ${attrs}>`);
      if (String(o.outName).trim()) lines.push(`<name="${String(o.outName).trim()}">`);
    }
    code = lines.join('\n') + '\n';
    return {
      code, notes: notes.slice(), cells: [gw, gh], pixel: [px, py], form: o.form, palette: palette ? palette.map(c => hexColor(c, '#')) : []
    };
  }

  function nearestPaletteIndex(c, palette) {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const dd = P.weightedDist(c, palette[i]);
      if (dd < bestD) { bestD = dd; best = i; }
    }
    return best + 1;
  }

  function decodeImage(img, opts, source) { return decodeImageData(img, opts, source).code; }

  function exampleNames() { return Object.keys(DATA.examples || {}); }
  function exampleCode(name) {
    const ex = (DATA.examples || {})[name];
    if (!ex) throw new Error('пример не найден: ' + name);
    return ex;
  }

  NS.ASCL = {
    AsclError, parse, buildGrid, compileCode, gridToImageData, asciiPreview, detectCell, sampleImage,
    decodeImageData, decodeImage, defaultOptions, normalizeOptions, FORMATS, ALPHA_FORMATS,
    exampleNames, exampleCode, cellToken, hexColor, namedColor, keyOf, buildPalette, colorCounts,
    get prompt() { return DATA.asclPrompt || ''; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
