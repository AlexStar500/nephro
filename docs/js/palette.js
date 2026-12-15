/* NEPHRO STUDIO — цвет, палитры, гармонии, контраст WCAG, медианное разбиение. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};

  const BASIC_NAMES = {
    black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255],
    yellow: [255, 255, 0], cyan: [0, 255, 255], aqua: [0, 255, 255], magenta: [255, 0, 255], fuchsia: [255, 0, 255],
    gray: [128, 128, 128], grey: [128, 128, 128], silver: [192, 192, 192], maroon: [128, 0, 0], olive: [128, 128, 0],
    lime: [0, 255, 0], teal: [0, 128, 128], navy: [0, 0, 128], purple: [128, 0, 128], orange: [255, 165, 0],
    pink: [255, 192, 203], brown: [165, 42, 42], gold: [255, 215, 0], coral: [255, 127, 80], crimson: [220, 20, 60],
    skyblue: [135, 206, 235], skyBlue: [135, 206, 235], violet: [238, 130, 238], indigo: [75, 0, 130],
    turquoise: [64, 224, 208], salmon: [250, 128, 114], khaki: [240, 230, 140], beige: [245, 245, 220],
    ivory: [255, 255, 240], lavender: [230, 230, 250], plum: [221, 160, 221], orchid: [218, 112, 214],
    tan: [210, 180, 140], tomato: [255, 99, 71], chocolate: [210, 105, 30], firebrick: [178, 34, 34],
    forestgreen: [34, 139, 34], darkgreen: [0, 100, 0], darkblue: [0, 0, 139], darkred: [139, 0, 0],
    darkgray: [169, 169, 169], darkgrey: [169, 169, 169], lightgray: [211, 211, 211], lightgrey: [211, 211, 211],
    lightblue: [173, 216, 230], lightgreen: [144, 238, 144], lightpink: [255, 182, 193], lightyellow: [255, 255, 224],
    hotpink: [255, 105, 180], deeppink: [255, 20, 147], deepskyblue: [0, 191, 255], dodgerblue: [30, 144, 255],
    royalblue: [65, 105, 225], steelblue: [70, 130, 180], seagreen: [46, 139, 87], limegreen: [50, 205, 50],
    goldenrod: [218, 165, 32], sandybrown: [244, 164, 96], sienna: [160, 82, 45], slategray: [112, 128, 144],
    midnightblue: [25, 25, 112], rebeccapurple: [102, 51, 153], springgreen: [0, 255, 127], aquamarine: [127, 255, 212],
    wheat: [245, 222, 179], snow: [255, 250, 250], ghostwhite: [248, 248, 255], whitesmoke: [245, 245, 245],
    mintcream: [245, 255, 250], peachpuff: [255, 218, 185], papayawhip: [255, 239, 213], moccasin: [255, 228, 181],
    peru: [205, 133, 63], indianred: [205, 92, 92], palevioletred: [219, 112, 147], mediumpurple: [147, 112, 219],
    cornflowerblue: [100, 149, 237], mediumseagreen: [60, 179, 113], mediumvioletred: [199, 21, 133],
    darkorange: [255, 140, 0], darkviolet: [148, 0, 211], darkmagenta: [139, 0, 139], darkcyan: [0, 139, 139],
    darkolivegreen: [85, 107, 47], darkslategray: [47, 79, 79], dimgray: [105, 105, 105], gainsboro: [220, 220, 220],
    linen: [250, 240, 230], oldlace: [253, 245, 230], cornsilk: [255, 248, 220], lemonchiffon: [255, 250, 205],
    honeydew: [240, 255, 240], aliceblue: [240, 248, 255], azure: [240, 255, 255], bisque: [255, 228, 196],
    blanchedalmond: [255, 235, 205], burlywood: [222, 184, 135], cadetblue: [95, 158, 160], chartreuse: [127, 255, 0],
    chocolate2: [210, 105, 30], copper: [184, 115, 51], corn: [251, 236, 93], denim: [21, 96, 189],
    emerald: [80, 200, 120], jade: [0, 168, 107], mint: [62, 180, 137], amber: [255, 191, 0], apricot: [251, 206, 177]
  };

  const NAMED_LIST = Object.keys(BASIC_NAMES).filter(k => k !== 'skyBlue' && k !== 'chocolate2').map(k => [k, BASIC_NAMES[k]]);
  let _ctx = null;
  function domCtx() {
    if (_ctx !== null) return _ctx;
    if (typeof document !== 'undefined') {
      try { _ctx = document.createElement('canvas').getContext('2d'); } catch (e) { _ctx = false; }
    } else _ctx = false;
    return _ctx;
  }

  function clamp(v, lo, hi) {
    lo = lo == null ? 0 : lo; hi = hi == null ? 255 : hi;
    return Math.max(lo, Math.min(hi, Math.round(v)));
  }

  function resolveNamedColor(name) {
    const key = String(name || '').trim().toLowerCase();
    if (!key) return null;
    if (Object.prototype.hasOwnProperty.call(BASIC_NAMES, key)) return BASIC_NAMES[key].slice();
    if (key === 'transparent') return null;
    const ctx = domCtx();
    if (ctx) {
      ctx.fillStyle = '#000000';
      const before = ctx.fillStyle;
      ctx.fillStyle = key;
      const got = ctx.fillStyle;
      if (got !== before || key === 'black') {
        if (/^#[0-9a-f]{6}$/i.test(got)) return hexToRgb(got);
        const m = /^rgba?\(([^)]+)\)$/i.exec(got);
        if (m) {
          const parts = m[1].split(',').map(s => parseFloat(s));
          if (parts.length >= 3) return [clamp(parts[0]), clamp(parts[1]), clamp(parts[2])];
        }
      }
    }
    return null;
  }

  function hexToRgb(hex) {
    let s = String(hex || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }

  function parseColor(text) {
    const s = String(text == null ? '' : text).trim();
    if (!s) throw new Error('пустой цвет');
    const m = /^rgba?\(\s*([^)]*)\)$/i.exec(s);
    if (m) {
      const parts = m[1].replace(/\//g, ',').split(',').map(p => p.trim()).filter(Boolean);
      if (parts.length >= 3) {
        const vals = parts.slice(0, 3).map(p => p.endsWith('%') ? parseFloat(p) * 2.55 : parseFloat(p));
        if (vals.every(v => !isNaN(v))) return [clamp(vals[0]), clamp(vals[1]), clamp(vals[2])];
      }
    }
    let hex = s;
    if (!hex.startsWith('#') && /^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(hex)) hex = '#' + hex;
    const rgb = hexToRgb(hex);
    if (rgb) return rgb;
    const named = resolveNamedColor(s);
    if (named) return named;
    throw new Error('не понимаю цвет: ' + JSON.stringify(text));
  }

  function rgbToHex(rgb, withHash) {
    const h = (withHash === false ? '' : '#') + [0, 1, 2].map(i => clamp(rgb[i]).toString(16).padStart(2, '0')).join('').toUpperCase();
    return h;
  }

  function rgbToHsl(rgb) {
    const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [Math.round(h) % 360, Math.round(s * 100), Math.round(l * 100)];
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    if (s === 0) { const v = clamp(l * 255); return [v, v, v]; }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [clamp(hue2rgb(p, q, h / 360 + 1 / 3) * 255), clamp(hue2rgb(p, q, h / 360) * 255), clamp(hue2rgb(p, q, h / 360 - 1 / 3) * 255)];
  }

  function rgbToHsv(rgb) {
    const r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return [Math.round(h) % 360, Math.round((max === 0 ? 0 : d / max) * 100), Math.round(max * 100)];
  }

  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; v = clamp(v, 0, 100) / 100;
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [clamp((r + m) * 255), clamp((g + m) * 255), clamp((b + m) * 255)];
  }

  function relativeLuminance(rgb) {
    const lin = (v) => { v = v / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  }

  function contrastRatio(c1, c2) {
    const a = relativeLuminance(c1), b = relativeLuminance(c2);
    const hi = Math.max(a, b), lo = Math.min(a, b);
    return (hi + 0.05) / (lo + 0.05);
  }

  function readableTextColor(bg) { return relativeLuminance(bg) > 0.36 ? '#0B0F1A' : '#FFFFFF'; }

  function blend(c1, c2, t) {
    t = Math.max(0, Math.min(1, t));
    return [clamp(c1[0] + (c2[0] - c1[0]) * t), clamp(c1[1] + (c2[1] - c1[1]) * t), clamp(c1[2] + (c2[2] - c1[2]) * t)];
  }

  const HARMONY_SCHEMES = [
    ['complementary', 'Комплементарная'], ['analogous', 'Аналоговая'], ['triadic', 'Триада'],
    ['split', 'Раздельно-комплементарная'], ['tetradic', 'Тетрада / квадрат'], ['mono', 'Монохромная'],
    ['warm', 'Тёплая'], ['cool', 'Холодная']
  ];

  function harmony(color, scheme) {
    const rgb = Array.isArray(color) ? color : parseColor(color);
    const [h, s, l] = rgbToHsl(rgb);
    scheme = String(scheme || 'complementary').toLowerCase();
    let angles;
    if (scheme === 'complementary' || scheme === 'comp') angles = [[0, 0], [180, 0], [180, -14], [0, 16], [0, -16]];
    else if (scheme === 'analogous' || scheme === 'analog') angles = [[-30, 0], [0, 0], [30, 0], [60, 0], [-60, 0]];
    else if (scheme === 'triadic' || scheme === 'triad') angles = [[0, 0], [120, 0], [240, 0], [120, 12], [240, -12]];
    else if (scheme === 'split' || scheme === 'split-complementary') angles = [[0, 0], [150, 0], [210, 0], [150, 12], [210, -12]];
    else if (scheme === 'tetradic' || scheme === 'square') angles = [[0, 0], [90, 0], [180, 0], [270, 0], [0, 18]];
    else if (scheme === 'mono' || scheme === 'monochrome') angles = [[0, -24], [0, -12], [0, 0], [0, 12], [0, 24]];
    else if (scheme === 'warm' || scheme === 'sunset') angles = [[0, 0], [24, 8], [48, 4], [-20, 10], [-42, 0]];
    else if (scheme === 'cool' || scheme === 'ocean') angles = [[0, 0], [180, 8], [205, -4], [225, 10], [250, 0]];
    else angles = [[0, 0], [180, 0]];
    return angles.map(([dh, dl]) => rgbToHex(hslToRgb(h + dh, s, Math.max(6, Math.min(94, l + dl)))));
  }

  // ---------------- медианное разбиение ---------------- //
  function weightedDist(a, b) {
    const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2], da = ((a[3] == null ? 255 : a[3]) - (b[3] == null ? 255 : b[3])) * 3;
    return dr * dr * 2 + dg * dg * 4 + db * db * 3 + da * da;
  }

  function boxRange(box) {
    let r0 = 255, r1 = 0, g0 = 255, g1 = 0, b0 = 255, b1 = 0;
    for (const it of box) {
      const c = it.c;
      if (c[0] < r0) r0 = c[0]; if (c[0] > r1) r1 = c[0];
      if (c[1] < g0) g0 = c[1]; if (c[1] > g1) g1 = c[1];
      if (c[2] < b0) b0 = c[2]; if (c[2] > b1) b1 = c[2];
    }
    return [r1 - r0, g1 - g0, b1 - b0];
  }

  function splitBox(box) {
    const rng = boxRange(box);
    const axis = rng[0] >= rng[1] && rng[0] >= rng[2] ? 0 : (rng[1] >= rng[2] ? 1 : 2);
    const items = box.slice().sort((x, y) => x.c[axis] - y.c[axis]);
    const half = items.reduce((s, it) => s + it.n, 0) / 2;
    let acc = 0, cut = 1;
    for (let i = 0; i < items.length; i++) {
      acc += items[i].n;
      if (acc >= half) { cut = Math.max(1, Math.min(i + 1, items.length - 1)); break; }
    }
    return [items.slice(0, cut), items.slice(cut)];
  }

  function averageBox(box) {
    let total = 0; const acc = [0, 0, 0, 0];
    for (const it of box) {
      total += it.n;
      const c = it.c;
      acc[0] += c[0] * it.n; acc[1] += c[1] * it.n; acc[2] += c[2] * it.n; acc[3] += (c[3] == null ? 255 : c[3]) * it.n;
    }
    total = total || 1;
    return [Math.floor(acc[0] / total), Math.floor(acc[1] / total), Math.floor(acc[2] / total), Math.floor(acc[3] / total)];
  }

  /** Медианное разбиение по массиву [{c:[r,g,b,a], n}] -> <= k цветов */
  function medianCut(items, k) {
    if (!items.length) return [];
    let boxes = [items.slice()];
    while (boxes.length < k) {
      boxes.sort((a, b) => {
        const ra = boxRange(a), rb = boxRange(b);
        const sa = ra[0] + ra[1] + ra[2], sb = rb[0] + rb[1] + rb[2];
        return (sb - sa) || (b.length - a.length);
      });
      let target = null;
      for (const b of boxes) {
        const r = boxRange(b);
        if (b.length > 1 && (r[0] + r[1] + r[2]) > 0) { target = b; break; }
      }
      if (!target) break;
      boxes.splice(boxes.indexOf(target), 1);
      const [l, r] = splitBox(target);
      if (l.length) boxes.push(l);
      if (r.length) boxes.push(r);
    }
    return boxes.map(averageBox);
  }

  /** Палитра из массива пикселей {width,height,data} (RGBA) — HEX по убыванию частоты. */
  function extractPalette(img, colors) {
    colors = Math.max(2, Math.min(64, parseInt(colors, 10) || 8));
    const w = img.width, h = img.height, data = img.data;
    const counts = new Map();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] <= 16) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const key = (r << 16) | (g << 8) | b;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    if (!counts.size) return [];
    const items = [];
    for (const [key, n] of counts) items.push({ c: [(key >> 16) & 255, (key >> 8) & 255, key & 255, 255], n });
    items.sort((a, b) => b.n - a.n);
    const chosen = items.length <= colors ? items.map(it => it.c) : medianCut(items, colors);
    const hexes = chosen.map(c => rgbToHex(c));
    return [...new Set(hexes)].slice(0, colors);
  }

  NS.Palette = {
    BASIC_NAMES, resolveNamedColor, clamp, hexToRgb, parseColor, rgbToHex, rgbToHsl, hslToRgb,
    rgbToHsv, hsvToRgb, relativeLuminance, contrastRatio, readableTextColor, blend, harmony,
    HARMONY_SCHEMES, extractPalette, medianCut, weightedDist, boxRange, averageBox
  };
})(typeof window !== 'undefined' ? window : globalThis);
