/* NEPHRO STUDIO — картинки: сглаживание пиксель-арта, 20 фильтров, ASCII, демо-пейзаж. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const P = NS.Palette;
  const clamp = (v) => v < 0 ? 0 : (v > 255 ? 255 : Math.round(v));
  const clamp01 = (v) => v < 0 ? 0 : (v > 1 ? 1 : v);

  function createImage(width, height, fill) {
    const data = new Uint8ClampedArray(width * height * 4);
    if (fill) for (let i = 0; i < data.length; i += 4) { data[i] = fill[0]; data[i + 1] = fill[1]; data[i + 2] = fill[2]; data[i + 3] = fill[3] == null ? 255 : fill[3]; }
    return { width, height, data };
  }
  function cloneImage(img) { return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) }; }

  // ---------------- размытия ---------------- //
  function gaussianKernel(sigma) {
    const r = Math.max(1, Math.ceil(sigma * 3));
    const k = new Float32Array(r * 2 + 1);
    let sum = 0;
    for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k[i + r] = v; sum += v; }
    for (let i = 0; i < k.length; i++) k[i] /= sum;
    return { k, r };
  }

  function gaussianBlur(img, sigma) {
    sigma = Math.max(0.05, Number(sigma) || 0);
    if (sigma < 0.08) return cloneImage(img);
    const w = img.width, h = img.height, src = img.data;
    const { k, r } = gaussianKernel(sigma);
    // премультиплицируем альфу, чтобы на прозрачных краях не было тёмной каймы
    const tmp = new Float32Array(w * h * 4);
    const out = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let a = 0, rr = 0, gg = 0, bb = 0;
        for (let i = -r; i <= r; i++) {
          const sx = Math.max(0, Math.min(w - 1, x + i));
          const p = (y * w + sx) * 4, wt = k[i + r], al = src[p + 3] * wt;
          a += al; rr += src[p] * al; gg += src[p + 1] * al; bb += src[p + 2] * al;
        }
        const o = (y * w + x) * 4;
        tmp[o] = rr; tmp[o + 1] = gg; tmp[o + 2] = bb; tmp[o + 3] = a;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let a = 0, rr = 0, gg = 0, bb = 0;
        for (let i = -r; i <= r; i++) {
          const sy = Math.max(0, Math.min(h - 1, y + i));
          const p = (sy * w + x) * 4, wt = k[i + r];
          a += tmp[p + 3] * wt; rr += tmp[p] * wt; gg += tmp[p + 1] * wt; bb += tmp[p + 2] * wt;
        }
        const o = (y * w + x) * 4;
        if (a > 0.0001) { out[o] = rr / a; out[o + 1] = gg / a; out[o + 2] = bb / a; }
        out[o + 3] = a;
      }
    }
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i++) data[i] = Math.round(out[i]);
    return { width: w, height: h, data };
  }

  function boxBlur(img, radius) {
    radius = Math.max(1, Math.min(60, Math.round(Number(radius) || 1)));
    const w = img.width, h = img.height, src = img.data;
    const tmp = new Float32Array(w * h * 4), out = new Uint8ClampedArray(w * h * 4);
    const win = radius * 2 + 1;
    for (let y = 0; y < h; y++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += src[(y * w + Math.max(0, Math.min(w - 1, i))) * 4 + c];
        for (let x = 0; x < w; x++) {
          tmp[(y * w + x) * 4 + c] = sum / win;
          const add = Math.max(0, Math.min(w - 1, x + radius + 1));
          const sub = Math.max(0, Math.min(w - 1, x - radius));
          sum += src[(y * w + add) * 4 + c] - src[(y * w + sub) * 4 + c];
        }
      }
    }
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += tmp[(Math.max(0, Math.min(h - 1, i)) * w + x) * 4 + c];
        for (let y = 0; y < h; y++) {
          out[(y * w + x) * 4 + c] = sum / win;
          const add = Math.max(0, Math.min(h - 1, y + radius + 1));
          const sub = Math.max(0, Math.min(h - 1, y - radius));
          sum += tmp[(add * w + x) * 4 + c] - tmp[(sub * w + x) * 4 + c];
        }
      }
    }
    return { width: w, height: h, data: out };
  }

  function medianFilter(img, size) {
    size = Math.max(3, Math.min(21, Math.round(Number(size) || 3)));
    if (size % 2 === 0) size++;
    const rad = Math.floor(size / 2), w = img.width, h = img.height, src = img.data;
    const out = new Uint8ClampedArray(src.length);
    const buf = new Float64Array(size * size);
    const N = size * size;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 4; c++) {
          let n = 0;
          for (let dy = -rad; dy <= rad; dy++) {
            const sy = Math.max(0, Math.min(h - 1, y + dy));
            for (let dx = -rad; dx <= rad; dx++) {
              const sx = Math.max(0, Math.min(w - 1, x + dx));
              buf[n++] = src[(sy * w + sx) * 4 + c];
            }
          }
          const arr = Array.prototype.slice.call(buf, 0, N).sort((a, b) => a - b);
          out[(y * w + x) * 4 + c] = arr[N >> 1];
        }
      }
    }
    return { width: w, height: h, data: out };
  }

  function bilateral(img, d, sigmaColor, sigmaSpace) {
    d = Math.max(3, Math.min(25, Math.round(Number(d) || 9)));
    sigmaColor = Math.max(1, Number(sigmaColor) || 50);
    sigmaSpace = Math.max(1, Number(sigmaSpace) || 50);
    const rad = Math.floor(d / 2), w = img.width, h = img.height, src = img.data;
    const out = new Uint8ClampedArray(src.length);
    const sw = [], rc = 2 * sigmaColor * sigmaColor;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) sw.push(Math.exp(-(dx * dx + dy * dy) / (2 * sigmaSpace * sigmaSpace)));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ci = (y * w + x) * 4, cr = src[ci], cg = src[ci + 1], cb = src[ci + 2];
        let sr = cr, sg = cg, sb = cb, ws = 1;
        let n = 0;
        for (let dy = -rad; dy <= rad; dy++) {
          const sy = y + dy;
          for (let dx = -rad; dx <= rad; dx++, n++) {
            const sx = x + dx;
            if (sx < 0 || sy < 0 || sx >= w || sy >= h || (dx === 0 && dy === 0)) continue;
            const pi = (sy * w + sx) * 4;
            const dr = src[pi] - cr, dg = src[pi + 1] - cg, db = src[pi + 2] - cb;
            const wt = sw[n] * Math.exp(-(dr * dr + dg * dg + db * db) / rc);
            sr += src[pi] * wt; sg += src[pi + 1] * wt; sb += src[pi + 2] * wt; ws += wt;
          }
        }
        out[ci] = sr / ws; out[ci + 1] = sg / ws; out[ci + 2] = sb / ws; out[ci + 3] = src[ci + 3];
      }
    }
    return { width: w, height: h, data: out };
  }

  function convolve3(img, kernel) {
    const w = img.width, h = img.height, src = img.data;
    const out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          let sum = 0, k = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const sy = Math.max(0, Math.min(h - 1, y + dy));
            for (let dx = -1; dx <= 1; dx++, k++) {
              const sx = Math.max(0, Math.min(w - 1, x + dx));
              sum += src[(sy * w + sx) * 4 + c] * kernel[k];
            }
          }
          out[o + c] = clamp(sum);
        }
        out[o + 3] = src[o + 3];
      }
    }
    return { width: w, height: h, data: out };
  }

  function unsharpMask(img, radius, percent, threshold) {
    radius = Math.max(0.2, Number(radius) || 2);
    percent = Math.max(0, Number(percent) || 0);
    threshold = Math.max(0, Number(threshold) || 0);
    const blur = gaussianBlur(img, radius);
    const w = img.width, h = img.height, a = img.data, b = blur.data;
    const out = new Uint8ClampedArray(a);
    const k = percent / 100;
    for (let i = 0; i < a.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const diff = a[i + c] - b[i + c];
        if (Math.abs(diff) > threshold) out[i + c] = clamp(a[i + c] + diff * k);
      }
    }
    return { width: w, height: h, data: out };
  }

  // ---------------- цвет / коррекции ---------------- //
  function mapRGB(img, fn) {
    const out = new Uint8ClampedArray(img.data);
    for (let i = 0; i < out.length; i += 4) {
      const r = fn(out[i], 0), g = fn(out[i + 1], 1), b = fn(out[i + 2], 2);
      out[i] = r; out[i + 1] = g; out[i + 2] = b;
    }
    return { width: img.width, height: img.height, data: out };
  }

  function brightness(img, factor) {
    factor = Number(factor) || 1;
    const out = new Uint8ClampedArray(img.data);
    for (let i = 0; i < out.length; i += 4) { out[i] = clamp(out[i] * factor); out[i + 1] = clamp(out[i + 1] * factor); out[i + 2] = clamp(out[i + 2] * factor); }
    return { width: img.width, height: img.height, data: out };
  }

  function contrast(img, factor) {
    factor = Number(factor) || 1;
    const out = new Uint8ClampedArray(img.data);
    for (let i = 0; i < out.length; i += 4) {
      for (let c = 0; c < 3; c++) out[i + c] = clamp((out[i + c] - 128) * factor + 128);
    }
    return { width: img.width, height: img.height, data: out };
  }

  function saturation(img, factor) {
    factor = Number(factor) || 1;
    const out = new Uint8ClampedArray(img.data);
    for (let i = 0; i < out.length; i += 4) {
      const r = out[i], g = out[i + 1], b = out[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      out[i] = clamp(l + (r - l) * factor); out[i + 1] = clamp(l + (g - l) * factor); out[i + 2] = clamp(l + (b - l) * factor);
    }
    return { width: img.width, height: img.height, data: out };
  }

  function sharpness(img, factor) {
    factor = Number(factor) || 1;
    if (Math.abs(factor - 1) < 0.001) return cloneImage(img);
    const blur = gaussianBlur(img, 2);
    const a = img.data, b = blur.data, out = new Uint8ClampedArray(a);
    for (let i = 0; i < a.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        if (factor >= 1) out[i + c] = clamp(a[i + c] + (a[i + c] - b[i + c]) * (factor - 1));
        else out[i + c] = clamp(b[i + c] + (a[i + c] - b[i + c]) * factor);
      }
    }
    return { width: img.width, height: img.height, data: out };
  }

  function autocontrast(img, cutoff) {
    cutoff = Math.max(0, Math.min(30, Number(cutoff) || 0));
    const w = img.width, h = img.height, src = img.data;
    const out = new Uint8ClampedArray(src);
    const total = w * h;
    for (let c = 0; c < 3; c++) {
      const hist = new Uint32Array(256);
      for (let i = c; i < src.length; i += 4) hist[src[i]]++;
      let lo = 0, hi = 255;
      if (cutoff > 0) {
        const cut = total * cutoff / 100;
        let acc = 0;
        for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > cut) { lo = v; break; } }
        acc = 0;
        for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > cut) { hi = v; break; } }
      } else {
        while (lo < 255 && !hist[lo]) lo++;
        while (hi > 0 && !hist[hi]) hi--;
      }
      const lut = new Uint8ClampedArray(256);
      const range = Math.max(1, hi - lo);
      for (let v = 0; v < 256; v++) lut[v] = v <= lo ? 0 : (v >= hi ? 255 : Math.round((v - lo) * 255 / range));
      for (let i = c; i < out.length; i += 4) out[i] = lut[src[i]];
    }
    return { width: w, height: h, data: out };
  }

  function grayscale(img) {
    const out = new Uint8ClampedArray(img.data);
    for (let i = 0; i < out.length; i += 4) {
      const l = Math.round((out[i] * 299 + out[i + 1] * 587 + out[i + 2] * 114) / 1000);
      out[i] = out[i + 1] = out[i + 2] = l;
    }
    return { width: img.width, height: img.height, data: out };
  }

  function sepia(img) {
    const out = new Uint8ClampedArray(img.data);
    const blk = [43, 29, 14], wht = [255, 232, 196];
    for (let i = 0; i < out.length; i += 4) {
      const l = (out[i] * 299 + out[i + 1] * 587 + out[i + 2] * 114) / 1000 / 255;
      out[i] = clamp(blk[0] + (wht[0] - blk[0]) * l); out[i + 1] = clamp(blk[1] + (wht[1] - blk[1]) * l); out[i + 2] = clamp(blk[2] + (wht[2] - blk[2]) * l);
    }
    return { width: img.width, height: img.height, data: out };
  }

  function invert(img) {
    const out = new Uint8ClampedArray(img.data);
    for (let i = 0; i < out.length; i += 4) { out[i] = 255 - out[i]; out[i + 1] = 255 - out[i + 1]; out[i + 2] = 255 - out[i + 2]; }
    return { width: img.width, height: img.height, data: out };
  }

  function posterize(img, bits) {
    bits = Math.max(1, Math.min(7, Math.round(Number(bits) || 2)));
    const step = Math.pow(2, 8 - bits);
    const lut = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) lut[v] = Math.floor(v / step) * step;
    const out = new Uint8ClampedArray(img.data);
    for (let i = 0; i < out.length; i += 4) { out[i] = lut[out[i]]; out[i + 1] = lut[out[i + 1]]; out[i + 2] = lut[out[i + 2]]; }
    return { width: img.width, height: img.height, data: out };
  }

  function nearestIndex(r, g, b, pal, cache) {
    const key = (r << 16) | (g << 8) | b;
    if (cache) { const hit = cache.get(key); if (hit != null) return hit; }
    let best = 0, bestD = Infinity;
    for (let i = 0; i < pal.length; i++) {
      const p = pal[i]; const dr = r - p[0], dg = g - p[1], db = b - p[2];
      const dd = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (dd < bestD) { bestD = dd; best = i; }
    }
    if (cache) cache.set(key, best);
    return best;
  }

  function buildRGBPalette(img, colors) {
    colors = Math.max(2, Math.min(256, parseInt(colors, 10) || 12));
    const d = img.data, counts = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    let items = [];
    for (const [key, n] of counts) items.push({ c: [(key >> 16) & 255, (key >> 8) & 255, key & 255, 255], n, key });
    items.sort((a, b) => b.n - a.n);
    if (items.length <= colors) return items.map(it => it.c);
    // coalesce, если цветов очень много
    if (items.length > 8192) {
      const merged = new Map();
      for (const it of items) {
        const k = ((it.c[0] >> 3) << 10) | ((it.c[1] >> 3) << 5) | (it.c[2] >> 3);
        const cur = merged.get(k) || { c: [0, 0, 0, 255], n: 0 };
        cur.c[0] += it.c[0] * it.n; cur.c[1] += it.c[1] * it.n; cur.c[2] += it.c[2] * it.n; cur.n += it.n;
        merged.set(k, cur);
      }
      items = Array.from(merged.values()).map(it => ({ c: [Math.round(it.c[0] / it.n), Math.round(it.c[1] / it.n), Math.round(it.c[2] / it.n), 255], n: it.n }));
    }
    return P.medianCut(items, colors);
  }

  function quantize(img, colors, dither) {
    const w = img.width, h = img.height, src = img.data;
    const pal = buildRGBPalette(img, colors);
    if (!pal.length) return cloneImage(img);
    const out = new Uint8ClampedArray(src.length);
    if (!dither) {
      const cache = new Map();
      for (let i = 0; i < src.length; i += 4) {
        const idx = nearestIndex(src[i], src[i + 1], src[i + 2], pal, cache);
        out[i] = pal[idx][0]; out[i + 1] = pal[idx][1]; out[i + 2] = pal[idx][2]; out[i + 3] = src[i + 3];
      }
      return { width: w, height: h, data: out };
    }
    const buf = new Float32Array(w * h * 3);
    for (let i = 0, j = 0; i < src.length; i += 4, j += 3) { buf[j] = src[i]; buf[j + 1] = src[i + 1]; buf[j + 2] = src[i + 2]; }
    const addErr = (x, y, er, eg, eb, f) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const j = (y * w + x) * 3; buf[j] += er * f; buf[j + 1] += eg * f; buf[j + 2] += eb * f;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const j = (y * w + x) * 3;
        const r = Math.max(0, Math.min(255, Math.round(buf[j]))), g = Math.max(0, Math.min(255, Math.round(buf[j + 1]))), b = Math.max(0, Math.min(255, Math.round(buf[j + 2])));
        const idx = nearestIndex(r, g, b, pal, null);
        const pr = pal[idx][0], pg = pal[idx][1], pb = pal[idx][2];
        const er = buf[j] - pr, eg = buf[j + 1] - pg, eb = buf[j + 2] - pb;
        const o = (y * w + x) * 4;
        out[o] = pr; out[o + 1] = pg; out[o + 2] = pb; out[o + 3] = src[o + 3];
        addErr(x + 1, y, er, eg, eb, 7 / 16); addErr(x - 1, y + 1, er, eg, eb, 3 / 16);
        addErr(x, y + 1, er, eg, eb, 5 / 16); addErr(x + 1, y + 1, er, eg, eb, 1 / 16);
      }
    }
    return { width: w, height: h, data: out };
  }

  // ---------------- ресемплинг ---------------- //
  function resample(src, nw, nh, method) {
    const w = src.width, h = src.height, d = src.data;
    method = String(method || 'LANCZOS').toUpperCase();
    nw = Math.max(1, Math.round(nw)); nh = Math.max(1, Math.round(nh));
    if (nw === w && nh === h) return cloneImage(src);
    const out = new Uint8ClampedArray(nw * nh * 4);
    if (method === 'NEAREST') {
      for (let y = 0; y < nh; y++) {
        const sy = Math.min(h - 1, Math.floor(y * h / nh));
        for (let x = 0; x < nw; x++) {
          const sx = Math.min(w - 1, Math.floor(x * w / nw));
          const si = (sy * w + sx) * 4, di = (y * nw + x) * 4;
          out[di] = d[si]; out[di + 1] = d[si + 1]; out[di + 2] = d[si + 2]; out[di + 3] = d[si + 3];
        }
      }
      return { width: nw, height: nh, data: out };
    }
    if (nw < w || nh < h) {
      // уменьшение: площадное усреднение (премультиплицированная альфа)
      for (let y = 0; y < nh; y++) {
        const y0 = y * h / nh, y1 = (y + 1) * h / nh, iy0 = Math.floor(y0), iy1 = Math.min(h, Math.ceil(y1));
        for (let x = 0; x < nw; x++) {
          const x0 = x * w / nw, x1 = (x + 1) * w / nw, ix0 = Math.floor(x0), ix1 = Math.min(w, Math.ceil(x1));
          let sr = 0, sg = 0, sb = 0, sa = 0, sw = 0;
          for (let iy = iy0; iy < iy1; iy++) {
            const wy = Math.min(y1, iy + 1) - Math.max(y0, iy); if (wy <= 0) continue;
            for (let ix = ix0; ix < ix1; ix++) {
              const wx = Math.min(x1, ix + 1) - Math.max(x0, ix); if (wx <= 0) continue;
              const wt = wx * wy, p = (iy * w + ix) * 4, a = d[p + 3];
              sr += d[p] * a * wt; sg += d[p + 1] * a * wt; sb += d[p + 2] * a * wt; sa += a * wt; sw += wt;
            }
          }
          const di = (y * nw + x) * 4;
          if (sw <= 0 || sa <= 0) { out[di] = out[di + 1] = out[di + 2] = out[di + 3] = 0; }
          else { out[di] = Math.round(sr / sa); out[di + 1] = Math.round(sg / sa); out[di + 2] = Math.round(sb / sa); out[di + 3] = Math.round(sa / sw); }
        }
      }
      return { width: nw, height: nh, data: out };
    }
    // увеличение: билинейное или бикубическое (Catmull-Rom), альфа премультиплицируется
    const cubic = method !== 'BILINEAR' && method !== 'BOX' && method !== 'HAMMING';
    const weights = (t) => {
      if (!cubic) return [[0, 1 - t], [1, t]];
      const t2 = t * t, t3 = t2 * t;
      return [[-1, -0.5 * t3 + t2 - 0.5 * t], [0, 1.5 * t3 - 2.5 * t2 + 1], [1, -1.5 * t3 + 2 * t2 + 0.5 * t], [2, 0.5 * t3 - 0.5 * t2]];
    };
    for (let y = 0; y < nh; y++) {
      const fy = (y + 0.5) * h / nh - 0.5;
      const y0 = Math.floor(fy), ty = fy - y0, yW = weights(ty);
      for (let x = 0; x < nw; x++) {
        const fx = (x + 0.5) * w / nw - 0.5;
        const x0 = Math.floor(fx), tx = fx - x0;
        const xW = cubic ? weights(tx) : [[0, 1 - tx], [1, tx]];
        let sr = 0, sg = 0, sb = 0, sa = 0;
        for (let ky = 0; ky < yW.length; ky++) {
          const sy = Math.max(0, Math.min(h - 1, cubic ? y0 + yW[ky][0] : y0 + ky));
          const aW = yW[ky][1];
          let rr = 0, gg = 0, bb = 0, aa = 0;
          for (let kx = 0; kx < xW.length; kx++) {
            const sx = Math.max(0, Math.min(w - 1, cubic ? x0 + xW[kx][0] : x0 + kx));
            const p = (sy * w + sx) * 4, wgt = xW[kx][1], al = d[p + 3] * wgt;
            aa += al; rr += d[p] * al; gg += d[p + 1] * al; bb += d[p + 2] * al;
          }
          sa += aa * aW; sr += rr * aW; sg += gg * aW; sb += bb * aW;
        }
        const di = (y * nw + x) * 4;
        if (Math.abs(sa) < 0.0001) { out[di] = out[di + 1] = out[di + 2] = out[di + 3] = 0; }
        else {
          out[di] = Math.max(0, Math.min(255, Math.round(sr / sa)));
          out[di + 1] = Math.max(0, Math.min(255, Math.round(sg / sa)));
          out[di + 2] = Math.max(0, Math.min(255, Math.round(sb / sa)));
          out[di + 3] = Math.max(0, Math.min(255, Math.round(sa)));
        }
      }
    }
    return { width: nw, height: nh, data: out };
  }

  // ---------------- операции (OPS) ---------------- //
  const OPS = {};
  function defOp(key, label, group, params, fn) { OPS[key] = { key, label, group, params, fn }; }

  defOp('gaussian', 'Гауссово размытие — мягкое сглаживание', 'Сглаживание',
    [{ name: 'radius', label: 'Радиус', type: 'float', default: 2.0, min: 0.1, max: 60, step: 0.5 }],
    (img, p) => gaussianBlur(img, Math.max(0.1, Math.min(80, Number(p.radius) || 2))));
  defOp('bilateral', 'Bilateral — сглаживание с сохранением краёв', 'Сглаживание',
    [{ name: 'd', label: 'Диаметр окна', type: 'int', default: 9, min: 3, max: 21, step: 2 },
     { name: 'sigma_color', label: 'Сигма цвета', type: 'float', default: 50, min: 5, max: 150, step: 5 },
     { name: 'sigma_space', label: 'Сигма пространства', type: 'float', default: 50, min: 5, max: 150, step: 5 }],
    (img, p) => bilateral(img, p.d, p.sigma_color, p.sigma_space));
  defOp('smooth_more', 'Smooth more — лёгкое многократное сглаживание', 'Сглаживание',
    [{ name: 'passes', label: 'Проходов', type: 'int', default: 2, min: 1, max: 6, step: 1 }],
    (img, p) => { let out = img; for (let i = 0; i < Math.max(1, Math.min(6, p.passes | 0)); i++) out = boxBlur(out, 1); return out; });
  defOp('box', 'Box blur — блочное размытие', 'Сглаживание',
    [{ name: 'radius', label: 'Радиус', type: 'int', default: 3, min: 1, max: 40, step: 1 }],
    (img, p) => boxBlur(img, p.radius));
  defOp('median', 'Медианный фильтр — убирает шум/пылинки', 'Сглаживание',
    [{ name: 'size', label: 'Размер окна', type: 'int', default: 5, min: 3, max: 15, step: 2 }],
    (img, p) => medianFilter(img, p.size));
  defOp('auto_enhance', 'Авто-улучшение — контраст + сочность + резкость', 'Сглаживание',
    [{ name: 'strength', label: 'Сила', type: 'float', default: 1.0, min: 0.2, max: 3.0, step: 0.1 }],
    (img, p) => {
      const s = Math.max(0.2, Math.min(3, Number(p.strength) || 1));
      let out = autocontrast(img, 1);
      out = saturation(out, 1 + 0.12 * s);
      out = contrast(out, 1 + 0.06 * s);
      return unsharpMask(out, 1.4, 70 * s, 2);
    });
  defOp('unsharp', 'Unsharp mask — контурная резкость', 'Резкость',
    [{ name: 'radius', label: 'Радиус', type: 'float', default: 2.0, min: 0.3, max: 20, step: 0.5 },
     { name: 'percent', label: 'Сила, %', type: 'int', default: 120, min: 10, max: 400, step: 10 },
     { name: 'threshold', label: 'Порог', type: 'int', default: 2, min: 0, max: 30, step: 1 }],
    (img, p) => unsharpMask(img, p.radius, p.percent, p.threshold));
  defOp('sharpen', 'Sharpen — резкость', 'Резкость', [], (img) => convolve3(img, [0, -1, 0, -1, 5, -1, 0, -1, 0]));
  defOp('detail', 'Detail — подчеркнуть детали', 'Резкость', [], (img) => convolve3(img, [0, -0.5, 0, -0.5, 3, -0.5, 0, -0.5, 0]));
  defOp('brightness', 'Яркость', 'Цвет', [{ name: 'factor', label: 'Множитель', type: 'float', default: 1.15, min: 0.2, max: 2.5, step: 0.05 }],
    (img, p) => brightness(img, p.factor));
  defOp('contrast', 'Контраст', 'Цвет', [{ name: 'factor', label: 'Множитель', type: 'float', default: 1.15, min: 0.2, max: 2.5, step: 0.05 }],
    (img, p) => contrast(img, p.factor));
  defOp('saturation', 'Насыщенность', 'Цвет', [{ name: 'factor', label: 'Множитель', type: 'float', default: 1.2, min: 0.0, max: 2.5, step: 0.05 }],
    (img, p) => saturation(img, p.factor));
  defOp('sharpness', 'Sharpness (плавная резкость)', 'Цвет', [{ name: 'factor', label: 'Множитель', type: 'float', default: 1.4, min: 0.0, max: 3.0, step: 0.1 }],
    (img, p) => sharpness(img, p.factor));
  defOp('autocontrast', 'Автоконтраст', 'Цвет', [{ name: 'cutoff', label: 'Отсечение, %', type: 'int', default: 1, min: 0, max: 20, step: 1 }],
    (img, p) => autocontrast(img, p.cutoff));
  defOp('grayscale', 'Чёрно-белое', 'Цвет', [], (img) => grayscale(img));
  defOp('sepia', 'Сепия', 'Цвет', [], (img) => sepia(img));
  defOp('invert', 'Инвертировать цвета', 'Цвет', [], (img) => invert(img));
  defOp('posterize', 'Постеризация — сократить оттенки', 'Стилизация',
    [{ name: 'bits', label: 'Биты на канал (1=2 уровня, 2=4…)', type: 'int', default: 2, min: 1, max: 6, step: 1 }],
    (img, p) => posterize(img, p.bits));
  defOp('quantize', 'Квантование палитры (пиксель-стиль)', 'Стилизация',
    [{ name: 'colors', label: 'Цветов', type: 'int', default: 12, min: 2, max: 128, step: 1 },
     { name: 'dither', label: 'Дизеринг (Floyd–Steinberg)', type: 'bool', default: true }],
    (img, p) => quantize(img, p.colors, p.dither !== false));
  defOp('resize_smooth', 'Масштабировать (ресайз)', 'Размер',
    [{ name: 'scale', label: 'Множитель', type: 'float', default: 2.0, min: 0.05, max: 8.0, step: 0.25 },
     { name: 'resample', label: 'Фильтр', type: 'choice', default: 'LANCZOS', choices: ['LANCZOS', 'BICUBIC', 'BILINEAR', 'BOX', 'NEAREST'] }],
    (img, p) => {
      const s = Math.max(0.05, Math.min(16, Number(p.scale) || 2));
      const nw = Math.max(1, Math.round(img.width * s)), nh = Math.max(1, Math.round(img.height * s));
      if (nw > 12000 || nh > 12000) throw new Error(`слишком большой результат: ${nw}x${nh} (предел 12000)`);
      return resample(img, nw, nh, p.resample || 'LANCZOS');
    });

  function opLabels() { return Object.values(OPS).map(op => [op.key, `${op.group}: ${op.label}`]); }

  function coerceParams(opKey, params) {
    const spec = OPS[opKey];
    if (!spec) throw new Error('неизвестная операция: ' + opKey);
    const out = {};
    for (const p of spec.params) {
      let v = params && Object.prototype.hasOwnProperty.call(params, p.name) ? params[p.name] : p.default;
      if (p.type === 'int') { v = Math.round(Number(v)); if (isNaN(v)) v = p.default; }
      else if (p.type === 'float') { v = Number(String(v).replace(',', '.')); if (isNaN(v)) v = p.default; }
      else if (p.type === 'bool') v = !(v === false || v === 'false' || v === '0' || v === 0 || v === 'нет' || v === 'no');
      else if (p.type === 'choice') { v = String(v || p.default).toUpperCase(); if (!p.choices.includes(v)) v = p.default; }
      else v = String(v == null ? p.default : v);
      if (p.min != null) v = Math.max(p.min, v);
      if (p.max != null) v = Math.min(p.max, v);
      out[p.name] = v;
    }
    return out;
  }

  function applyOp(img, op, params) {
    const spec = OPS[op];
    if (!spec) throw new Error('неизвестная операция: ' + op);
    return spec.fn(img, coerceParams(op, params));
  }

  function applyPipeline(img, steps) {
    let out = img;
    for (const [op, params] of steps) out = applyOp(out, op, params);
    return out;
  }

  // ---------------- сглаживание пиксель-арта ---------------- //
  function smoothPixelArt(img, opts) {
    opts = opts || {};
    const src = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
    let w = src.width, h = src.height;
    let cell = Math.max(0, parseInt(opts.cell, 10) || 0);
    if (cell <= 0) cell = NS.ASCL.detectCell(src);
    cell = Math.max(1, Math.min(cell, Math.min(w, h) || 1, 512));
    let grid;
    if (cell > 1 && Math.floor(w / cell) >= 1 && Math.floor(h / cell) >= 1) {
      const gw = Math.floor(w / cell), gh = Math.floor(h / cell);
      grid = createImage(gw, gh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const si = ((y * cell) * w + x * cell) * 4, di = (y * gw + x) * 4;
        for (let c = 0; c < 4; c++) grid.data[di + c] = src.data[si + c];
      }
    } else { cell = 1; grid = src; }
    const scale = Math.max(1, Math.min(32, Math.round(Number(opts.scale) || 8)));
    const resampleName = String(opts.resample || 'LANCZOS').toUpperCase();
    let out = resample(grid, grid.width * scale, grid.height * scale, resampleName);
    const soft = Math.max(0, Math.min(6, Number(opts.softness) || 0));
    if (soft > 0.01) out = gaussianBlur(out, soft);
    const det = Math.max(0, Math.min(3, Number(opts.detail) || 0));
    if (det > 0.01) out = unsharpMask(out, 1.6, 110 * det, 2);
    return { image: out, info: { cell, grid: [grid.width, grid.height], out: [out.width, out.height] } };
  }

  // ---------------- ASCII ---------------- //
  const ASCII_RAMP = ' .:-=+*#%@';
  function toAscii(img, width, invert) {
    width = Math.max(16, Math.min(240, parseInt(width, 10) || 80));
    const w = img.width, h = img.height, d = img.data;
    const rows = Math.max(1, Math.round(h * width / w * 0.5));
    const lines = [];
    const ramp = invert ? ASCII_RAMP.split('').reverse().join('') : ASCII_RAMP;
    for (let ry = 0; ry < rows; ry++) {
      const y0 = ry * h / rows, y1 = (ry + 1) * h / rows;
      let line = '';
      for (let rx = 0; rx < width; rx++) {
        const x0 = rx * w / width, x1 = (rx + 1) * w / width;
        let sum = 0, cnt = 0;
        const iy0 = Math.floor(y0), iy1 = Math.max(iy0 + 1, Math.ceil(y1));
        const ix0 = Math.floor(x0), ix1 = Math.max(ix0 + 1, Math.ceil(x1));
        for (let y = iy0; y < iy1 && y < h; y++) {
          for (let x = ix0; x < ix1 && x < w; x++) {
            const p = (y * w + x) * 4, a = d[p + 3] / 255;
            const r = d[p] * a + 10 * (1 - a), g = d[p + 1] * a + 13 * (1 - a), b = d[p + 2] * a + 22 * (1 - a);
            sum += 0.299 * r + 0.587 * g + 0.114 * b; cnt++;
          }
        }
        const lum = cnt ? sum / cnt : 0;
        line += ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(lum / 255 * (ramp.length - 1))))];
      }
      lines.push(line.replace(/\s+$/, ''));
    }
    return lines.join('\n');
  }

  // ---------------- демо-пиксель-арт «Закат над морем» ---------------- //
  function demoPixelArt() {
    const W = 36, H = 28, img = createImage(W, H, [0, 0, 0, 255]), d = img.data;
    const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const p = (y * W + x) * 4; d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255; };
    const lerp3 = (a, b, t) => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
    const skyTop = [26, 32, 92], skyMid = [108, 62, 148], skyLow = [255, 138, 92], skyHor = [255, 214, 120];
    const horizon = 19;
    for (let y = 0; y < horizon; y++) {
      const t = y / (horizon - 1);
      let c;
      if (t < 0.55) c = lerp3(skyTop, skyMid, t / 0.55);
      else c = lerp3(skyMid, skyLow, (t - 0.55) / 0.45);
      if (y >= horizon - 3) c = lerp3(c, skyHor, (y - (horizon - 4)) / 4);
      for (let x = 0; x < W; x++) put(x, y, c);
    }
    for (const [x, y] of [[3, 2], [8, 4], [14, 1], [20, 3], [27, 2], [32, 5], [11, 6], [24, 6], [30, 1], [5, 7]]) put(x, y, [232, 238, 255]);
    const cx = 25, cy = 13, r = 4;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const dd = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (dd <= r * r + 1 && x >= 0 && x < W && y >= 0 && y < horizon) put(x, y, dd >= r * r - 2 ? [255, 190, 96] : [255, 236, 150]);
    }
    const farH = [8, 9, 11, 10, 12, 14, 13, 11, 10, 9, 10, 12, 13, 12, 10, 9, 8, 9, 10, 11, 10, 7, 6, 5, 4, 4, 4, 5, 6, 7, 8, 7, 8, 9, 8, 8];
    for (let x = 0; x < W; x++) {
      const top = horizon - farH[x % farH.length];
      for (let y = Math.max(0, top); y < horizon; y++) put(x, y, y < top + 2 ? [196, 186, 232] : [58, 42, 104]);
    }
    const nearH = [4, 5, 6, 7, 6, 5, 4, 5, 6, 5, 4, 3, 4, 5, 6, 7, 6, 5, 4, 3, 4, 5, 5, 4, 3, 4, 5, 4, 3, 4, 5, 4, 3, 4, 5, 4];
    for (let x = 0; x < W; x++) {
      const top = horizon - nearH[x % nearH.length];
      for (let y = Math.max(0, top); y < horizon; y++) put(x, y, [28, 24, 62]);
    }
    for (let y = horizon; y < H; y++) {
      const t = (y - horizon) / Math.max(1, (H - 1 - horizon));
      const c = lerp3([64, 72, 146], [14, 20, 54], t);
      for (let x = 0; x < W; x++) put(x, y, c);
    }
    const glint = { 20: [27, 28], 21: [25, 26], 22: [24, 26], 23: [24, 27], 24: [25, 27], 25: [24, 28], 26: [25, 27], 27: [26, 26] };
    for (const [ys, [x0, x1]] of Object.entries(glint)) {
      const y = Number(ys);
      for (let x = x0; x <= x1; x++) put(x, y, (x + y) % 2 === 0 ? [255, 176, 98] : [255, 224, 132]);
    }
    for (let x = 0; x < W; x++) { const p = (horizon * W + x) * 4; if (d[p] < 200) put(x, horizon, [255, 206, 128]); }
    return img;
  }

  NS.ImgLab = {
    createImage, cloneImage, gaussianBlur, boxBlur, medianFilter, bilateral, convolve3, unsharpMask,
    brightness, contrast, saturation, sharpness, autocontrast, grayscale, sepia, invert, posterize, quantize,
    resample, OPS, opLabels, coerceParams, applyOp, applyPipeline, smoothPixelArt, toAscii, demoPixelArt, ASCII_RAMP
  };
})(typeof window !== 'undefined' ? window : globalThis);
