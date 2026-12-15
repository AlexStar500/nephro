/* NEPHRO STUDIO — 3D: 10 процедурных генераторов, экспорт OBJ/STL/PLY/GLTF, рендер на Canvas 2D. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const T = NS.Tools;
  const IL = NS.ImgLab;

  function meshOf(vertices, faces, name, colors) {
    return { vertices, faces, name: name || 'mesh', colors: colors || null };
  }

  function bounds(mesh) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const v of mesh.vertices) for (let i = 0; i < 3; i++) { if (v[i] < lo[i]) lo[i] = v[i]; if (v[i] > hi[i]) hi[i] = v[i]; }
    return [lo, hi];
  }
  function centerOf(mesh) { const [lo, hi] = bounds(mesh); return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]; }
  function sizeOf(mesh) { const [lo, hi] = bounds(mesh); return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]]; }
  function normalizeMesh(mesh, target) {
    const c = centerOf(mesh);
    for (const v of mesh.vertices) { v[0] -= c[0]; v[1] -= c[1]; v[2] -= c[2]; }
    const sz = sizeOf(mesh), mx = Math.max(sz[0], sz[1], sz[2]);
    if (mx > 1e-12) { const k = (target || 2) / mx; for (const v of mesh.vertices) { v[0] *= k; v[1] *= k; v[2] *= k; } }
    return mesh;
  }
  function cloneMesh(mesh) {
    return meshOf(mesh.vertices.map(v => v.slice()), mesh.faces.map(f => f.slice()), mesh.name,
      mesh.colors ? mesh.colors.map(c => c.slice()) : null);
  }
  function triangles(mesh) {
    const tris = [];
    for (const f of mesh.faces) {
      if (f.length === 3) tris.push([f[0], f[1], f[2]]);
      else for (let i = 1; i < f.length - 1; i++) tris.push([f[0], f[i], f[i + 1]]);
    }
    return tris;
  }
  function stats(mesh) {
    const [lo, hi] = bounds(mesh);
    return { vertices: mesh.vertices.length, faces: mesh.faces.length, triangles: triangles(mesh).length,
      size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], min: lo, max: hi };
  }

  // ====================================================================== //
  //  Генераторы
  // ====================================================================== //
  function cube(size) {
    const h = (Number(size) || 1.4) / 2;
    const verts = [[-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h], [-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]];
    const faces = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    return meshOf(verts, faces, 'cube');
  }

  function uvSphere(radius, segs, rings) {
    const r = Number(radius) || 1;
    segs = Math.max(6, Math.min(96, Math.round(segs) || 32));
    rings = Math.max(4, Math.min(64, Math.round(rings) || 18));
    const verts = [[0, 0, r]];
    for (let i = 1; i < rings; i++) {
      const phi = Math.PI * i / rings, z = r * Math.cos(phi), rr = r * Math.sin(phi);
      for (let j = 0; j < segs; j++) { const th = 2 * Math.PI * j / segs; verts.push([rr * Math.cos(th), rr * Math.sin(th), z]); }
    }
    const south = verts.length; verts.push([0, 0, -r]);
    const faces = [];
    for (let j = 0; j < segs; j++) faces.push([0, 1 + j, 1 + (j + 1) % segs]);
    for (let i = 0; i < rings - 2; i++) {
      const a = 1 + i * segs, b = a + segs;
      for (let j = 0; j < segs; j++) { const jn = (j + 1) % segs; faces.push([a + j, b + j, b + jn, a + jn]); }
    }
    const last = 1 + (rings - 2) * segs;
    for (let j = 0; j < segs; j++) faces.push([last + j, south, last + (j + 1) % segs]);
    return meshOf(verts, faces, 'sphere');
  }

  function icosphere(radius, subdivisions) {
    const r = Number(radius) || 1;
    subdivisions = Math.max(0, Math.min(5, Math.round(subdivisions) || 0));
    const t = (1 + Math.sqrt(5)) / 2;
    const base = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const verts = base.map(norm);
    let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let s = 0; s < subdivisions; s++) {
      const cache = new Map();
      const midpoint = (a, b) => {
        const key = a < b ? a + '_' + b : b + '_' + a;
        if (cache.has(key)) return cache.get(key);
        const m = norm([verts[a][0] + verts[b][0], verts[a][1] + verts[b][1], verts[a][2] + verts[b][2]]);
        verts.push(m); cache.set(key, verts.length - 1); return verts.length - 1;
      };
      const nf = [];
      for (const [a, b, c] of faces) {
        const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
        nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      faces = nf;
    }
    for (const v of verts) { v[0] *= r; v[1] *= r; v[2] *= r; }
    return meshOf(verts, faces, 'icosphere');
  }

  function torus(R, r, segMajor, segMinor) {
    R = Number(R) || 1; r = Number(r) || 0.35;
    segMajor = Math.max(8, Math.min(96, Math.round(segMajor) || 36));
    segMinor = Math.max(5, Math.min(48, Math.round(segMinor) || 16));
    const verts = [], faces = [];
    for (let i = 0; i < segMajor; i++) {
      const u = 2 * Math.PI * i / segMajor, cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j < segMinor; j++) {
        const v = 2 * Math.PI * j / segMinor, rr = R + r * Math.cos(v);
        verts.push([rr * cu, rr * su, r * Math.sin(v)]);
      }
    }
    for (let i = 0; i < segMajor; i++) {
      const i2 = (i + 1) % segMajor;
      for (let j = 0; j < segMinor; j++) {
        const j2 = (j + 1) % segMinor;
        faces.push([i * segMinor + j, i2 * segMinor + j, i2 * segMinor + j2, i * segMinor + j2]);
      }
    }
    return meshOf(verts, faces, 'torus');
  }

  function cylinder(radius, height, segs) {
    const r = Number(radius) || 0.65, h = (Number(height) || 1.7) / 2;
    segs = Math.max(6, Math.min(96, Math.round(segs) || 28));
    const verts = [], faces = [];
    for (const z of [h, -h]) for (let j = 0; j < segs; j++) { const th = 2 * Math.PI * j / segs; verts.push([r * Math.cos(th), r * Math.sin(th), z]); }
    const topC = verts.length; verts.push([0, 0, h]);
    const botC = verts.length; verts.push([0, 0, -h]);
    for (let j = 0; j < segs; j++) {
      const jn = (j + 1) % segs;
      faces.push([j, jn, segs + jn, segs + j], [topC, jn, j], [botC, segs + j, segs + jn]);
    }
    return meshOf(verts, faces, 'cylinder');
  }

  function cone(radius, height, segs) {
    const r = Number(radius) || 0.75, h = (Number(height) || 1.7) / 2;
    segs = Math.max(6, Math.min(96, Math.round(segs) || 28));
    const verts = [], faces = [];
    for (let j = 0; j < segs; j++) { const th = 2 * Math.PI * j / segs; verts.push([r * Math.cos(th), r * Math.sin(th), -h]); }
    const apex = verts.length; verts.push([0, 0, h]);
    const baseC = verts.length; verts.push([0, 0, -h]);
    for (let j = 0; j < segs; j++) { const jn = (j + 1) % segs; faces.push([j, jn, apex], [baseC, jn, j]); }
    return meshOf(verts, faces, 'cone');
  }

  function torusKnot(p, q, radius, tube, segs, sides) {
    p = Math.max(1, Math.min(12, Math.round(Number(p) || 2)));
    q = Math.max(1, Math.min(12, Math.round(Number(q) || 3)));
    radius = Math.max(0.3, Math.min(3, Number(radius) || 1));
    tube = Math.max(0.02, Math.min(0.9, Number(tube) || 0.28)) * radius;
    segs = Math.max(24, Math.min(360, Math.round(segs) || 120));
    sides = Math.max(4, Math.min(32, Math.round(sides) || 8));
    const curve = [], k = radius / 3;
    for (let i = 0; i < segs; i++) {
      const t = 2 * Math.PI * i / segs, rr = 2 + Math.cos(q * t);
      curve.push([rr * Math.cos(p * t) * k, rr * Math.sin(p * t) * k, -Math.sin(q * t) * k]);
    }
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const len = (v) => Math.hypot(v[0], v[1], v[2]);
    const verts = [], faces = [];
    for (let i = 0; i < segs; i++) {
      const prev = curve[(i - 1 + segs) % segs], next = curve[(i + 1) % segs], cur = curve[i];
      let tan = [next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]];
      const tl = len(tan) || 1; tan = [tan[0] / tl, tan[1] / tl, tan[2] / tl];
      let nv = cross(tan, [0, 0, 1]);
      if (len(nv) < 1e-6) nv = cross(tan, [1, 0, 0]);
      const nl = len(nv) || 1; nv = [nv[0] / nl, nv[1] / nl, nv[2] / nl];
      let bv = cross(tan, nv);
      const bl = len(bv) || 1; bv = [bv[0] / bl, bv[1] / bl, bv[2] / bl];
      for (let j = 0; j < sides; j++) {
        const ang = 2 * Math.PI * j / sides, ca = Math.cos(ang) * tube, sa = Math.sin(ang) * tube;
        verts.push([cur[0] + ca * nv[0] + sa * bv[0], cur[1] + ca * nv[1] + sa * bv[1], cur[2] + ca * nv[2] + sa * bv[2]]);
      }
    }
    for (let i = 0; i < segs; i++) {
      const i2 = (i + 1) % segs;
      for (let j = 0; j < sides; j++) {
        const j2 = (j + 1) % sides;
        faces.push([i * sides + j, i2 * sides + j, i2 * sides + j2, i * sides + j2]);
      }
    }
    return normalizeMesh(meshOf(verts, faces, 'torus_knot'), 2);
  }

  function superformula(angle, m, n1, n2, n3) {
    const t1 = Math.pow(Math.abs(Math.cos(m * angle / 4)), n2);
    const t2 = Math.pow(Math.abs(Math.sin(m * angle / 4)), n3);
    const base = t1 + t2;
    if (base < 1e-12) return 0;
    return Math.pow(base, -1 / n1);
  }

  function supershape(radius, m1, m2, n1, n2, n3, segs, rings) {
    m1 = Math.max(1, Math.min(20, Number(m1) || 7)); m2 = Math.max(1, Math.min(20, Number(m2) || 7));
    n1 = Math.max(0.05, Math.min(8, Number(n1) || 0.2)); n2 = Math.max(0.05, Math.min(8, Number(n2) || 1.7));
    n3 = Math.max(0.05, Math.min(8, Number(n3) || 0.2));
    segs = Math.max(8, Math.min(96, Math.round(segs) || 44)); rings = Math.max(4, Math.min(64, Math.round(rings) || 22));
    const point = (theta, phi) => {
      const r1 = superformula(theta, m1, n1, n2, n3), r2 = superformula(phi, m2, n1, n2, n3);
      return [r1 * Math.cos(theta) * r2 * Math.cos(phi), r1 * Math.sin(theta) * r2 * Math.cos(phi), r2 * Math.sin(phi)];
    };
    const verts = [[0, 0, superformula(Math.PI / 2, m2, n1, n2, n3)]];
    for (let i = 1; i < rings; i++) {
      const phi = Math.PI / 2 - Math.PI * i / rings;
      for (let j = 0; j < segs; j++) verts.push(point(-Math.PI + 2 * Math.PI * j / segs, phi));
    }
    const south = verts.length; verts.push([0, 0, -superformula(-Math.PI / 2, m2, n1, n2, n3)]);
    const faces = [];
    for (let j = 0; j < segs; j++) faces.push([0, 1 + j, 1 + (j + 1) % segs]);
    for (let i = 0; i < rings - 2; i++) {
      const a = 1 + i * segs, b = a + segs;
      for (let j = 0; j < segs; j++) { const jn = (j + 1) % segs; faces.push([a + j, b + j, b + jn, a + jn]); }
    }
    const last = 1 + (rings - 2) * segs;
    for (let j = 0; j < segs; j++) faces.push([last + j, south, last + (j + 1) % segs]);
    return normalizeMesh(meshOf(verts, faces, 'supershape'), 2 * Math.max(0.1, Number(radius) || 1));
  }

  function valueNoise(res, seed, octaves, roughness) {
    const rng = T.mulberry32((Number(seed) >>> 0) || 7);
    const n = res + 1;
    const total = new Float64Array(n * n);
    let amp = 1, norm = 0;
    octaves = Math.max(1, Math.min(7, Math.round(octaves) || 4));
    roughness = Math.max(0.05, Math.min(0.95, Number(roughness) || 0.5));
    for (let o = 0; o < octaves; o++) {
      const cells = Math.pow(2, o + 1);
      const lat = new Float64Array((cells + 1) * (cells + 1));
      for (let i = 0; i < lat.length; i++) lat[i] = rng();
      const coord = [], i0 = [], t = [];
      for (let i = 0; i < n; i++) {
        const c = cells * i / (n - 1);
        let ii = Math.floor(c); if (ii > cells - 1) ii = cells - 1; if (ii < 0) ii = 0;
        let tt = c - ii; tt = tt * tt * (3 - 2 * tt);
        i0.push(ii); t.push(tt);
      }
      const y0 = [], y1 = [], ty = [], x0 = [], x1 = [], tx = [];
      for (let i = 0; i < n; i++) {
        let ii = Math.floor(cells * i / (n - 1)); if (ii > cells - 1) ii = cells - 1; if (ii < 0) ii = 0;
        let tt = cells * i / (n - 1) - ii; tt = tt * tt * (3 - 2 * tt);
        y0.push(ii); y1.push(ii + 1); ty.push(tt);
        let jj = i0[i]; x0.push(jj); x1.push(jj + 1); tx.push(t[i]);
      }
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const a = lat[y0[y] * (cells + 1) + x0[x]], b = lat[y0[y] * (cells + 1) + x1[x]];
          const c = lat[y1[y] * (cells + 1) + x0[x]], d = lat[y1[y] * (cells + 1) + x1[x]];
          const bottom = a * (1 - tx[x]) + b * tx[x], top = c * (1 - tx[x]) + d * tx[x];
          total[y * n + x] += (bottom * (1 - ty[y]) + top * ty[y]) * amp;
        }
      }
      norm += amp; amp *= roughness;
    }
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < total.length; i++) { total[i] /= norm; if (total[i] < lo) lo = total[i]; if (total[i] > hi) hi = total[i]; }
    const span = hi - lo || 1;
    for (let i = 0; i < total.length; i++) total[i] = (total[i] - lo) / span;
    return total;
  }

  function terrain(size, res, height, seed, octaves, roughness) {
    size = Number(size) || 2.4; height = Number(height) || 0.7;
    res = Math.max(8, Math.min(96, Math.round(res) || 40));
    const n = res + 1, noise = valueNoise(res, seed == null ? 7 : seed, octaves, roughness);
    const verts = [], colors = [], low = [52, 38, 118], mid = [139, 92, 246], high = [186, 240, 255];
    const faces = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -size / 2 + size * i / res, y = -size / 2 + size * j / res;
        const h = noise[j * n + i], z = (h - 0.5) * height;
        verts.push([x, y, z]);
        const t1 = Math.max(0, Math.min(1, h * 2)), t2 = Math.max(0, Math.min(1, (h - 0.5) * 2));
        const c1 = [0, 1, 2].map(k => low[k] + (mid[k] - low[k]) * t1);
        colors.push([0, 1, 2].map(k => Math.round(c1[k] * (1 - t2) + high[k] * t2)));
      }
    }
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const a = j * n + i; faces.push([a, a + 1, a + n + 1, a + n]); }
    return meshOf(verts, faces, 'terrain', colors);
  }

  function reliefFromImage(img, resolution, height, invert) {
    const res = Math.max(8, Math.min(160, Math.round(resolution) || 56));
    height = Number(height) || 0.9;
    const n = res + 1;
    // композит на тёмный фон и ресемплинг
    const comp = IL.createImage(img.width, img.height, [12, 16, 30, 255]);
    for (let i = 0; i < img.data.length; i += 4) {
      const a = img.data[i + 3] / 255;
      comp.data[i] = img.data[i] * a + 12 * (1 - a); comp.data[i + 1] = img.data[i + 1] * a + 16 * (1 - a); comp.data[i + 2] = img.data[i + 2] * a + 30 * (1 - a); comp.data[i + 3] = 255;
    }
    const small = IL.resample(comp, n, n, 'BICUBIC');
    const verts = [], colors = [], faces = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const p = (j * n + i) * 4, r = small.data[p], g = small.data[p + 1], b = small.data[p + 2];
        let l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (invert) l = 1 - l;
        verts.push([-1 + 2 * i / res, -1 + 2 * j / res, (l - 0.5) * height]);
        colors.push([r, g, b]);
      }
    }
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const a = j * n + i; faces.push([a, a + 1, a + n + 1, a + n]); }
    return meshOf(verts, faces, 'relief', colors);
  }

  // ====================================================================== //
  //  Реестр генераторов
  // ====================================================================== //
  const GENERATORS = {
    torus_knot: {
      label: 'Торический узел (переплетённая трубка)', desc: 'Кривая (p, q), обёрнутая трубкой. Классическая форма (2, 3) похожа на сердечко из шнура.',
      params: [
        { name: 'p', label: 'Обвитие p', type: 'int', default: 2, min: 1, max: 9, step: 1 },
        { name: 'q', label: 'Обвитие q', type: 'int', default: 3, min: 1, max: 9, step: 1 },
        { name: 'radius', label: 'Радиус', type: 'float', default: 1.0, min: 0.6, max: 1.6, step: 0.05 },
        { name: 'tube', label: 'Толщина трубки', type: 'float', default: 0.28, min: 0.06, max: 0.5, step: 0.02 },
        { name: 'segs', label: 'Сегментов вдоль', type: 'int', default: 120, min: 32, max: 240, step: 8 },
        { name: 'sides', label: 'Сторон трубки', type: 'int', default: 8, min: 4, max: 16, step: 1 }]
    },
    icosphere: {
      label: 'Икосаэдр (Icosphere)', desc: 'Максимально ровная сфера из треугольников: идеальна для игр и низкополигональных моделей.',
      params: [
        { name: 'radius', label: 'Радиус', type: 'float', default: 1.0, min: 0.5, max: 2.0, step: 0.05 },
        { name: 'subdivisions', label: 'Подразбиений (0–4)', type: 'int', default: 2, min: 0, max: 4, step: 1 }]
    },
    sphere: {
      label: 'Сфера (UV-сфера)', desc: 'Классическая сфера из параллелей и меридианов.',
      params: [
        { name: 'radius', label: 'Радиус', type: 'float', default: 1.0, min: 0.5, max: 2.0, step: 0.05 },
        { name: 'segs', label: 'Сегментов', type: 'int', default: 32, min: 6, max: 72, step: 2 },
        { name: 'rings', label: 'Колец', type: 'int', default: 18, min: 4, max: 48, step: 1 }]
    },
    supershape: {
      label: 'Суперформа (звезда / капля / цветок)', desc: 'Формула Гьелвига–Гранлунда: меняй m и n — и шар превращается в звезду, цветок или каплю.',
      params: [
        { name: 'm1', label: 'm1 (лучи по долготе)', type: 'int', default: 7, min: 1, max: 16, step: 1 },
        { name: 'm2', label: 'm2 (лучи по широте)', type: 'int', default: 7, min: 1, max: 16, step: 1 },
        { name: 'n1', label: 'n1 (острота)', type: 'float', default: 0.2, min: 0.1, max: 2.0, step: 0.05 },
        { name: 'n2', label: 'n2', type: 'float', default: 1.7, min: 0.1, max: 4.0, step: 0.1 },
        { name: 'n3', label: 'n3', type: 'float', default: 0.2, min: 0.1, max: 4.0, step: 0.05 },
        { name: 'segs', label: 'Сегментов', type: 'int', default: 44, min: 8, max: 80, step: 4 },
        { name: 'rings', label: 'Колец', type: 'int', default: 22, min: 6, max: 48, step: 2 }]
    },
    torus: {
      label: 'Тор (бублик)', desc: 'Поверхность вращения окружности.',
      params: [
        { name: 'R', label: 'Большой радиус', type: 'float', default: 1.0, min: 0.6, max: 1.6, step: 0.05 },
        { name: 'r', label: 'Малый радиус', type: 'float', default: 0.38, min: 0.1, max: 0.6, step: 0.02 },
        { name: 'seg_major', label: 'Сегментов кольца', type: 'int', default: 36, min: 8, max: 72, step: 2 },
        { name: 'seg_minor', label: 'Сегментов трубки', type: 'int', default: 16, min: 6, max: 32, step: 1 }]
    },
    cube: {
      label: 'Куб', desc: 'Шесть квадратных граней. Основа воксельных и блочных моделей.',
      params: [{ name: 'size', label: 'Ребро', type: 'float', default: 1.4, min: 0.5, max: 3.0, step: 0.1 }]
    },
    cylinder: {
      label: 'Цилиндр', desc: 'Тело вращения с крышками.',
      params: [
        { name: 'radius', label: 'Радиус', type: 'float', default: 0.65, min: 0.2, max: 1.5, step: 0.05 },
        { name: 'height', label: 'Высота', type: 'float', default: 1.7, min: 0.3, max: 3.0, step: 0.1 },
        { name: 'segs', label: 'Сегментов', type: 'int', default: 28, min: 6, max: 64, step: 2 }]
    },
    cone: {
      label: 'Конус', desc: 'Остроконечная форма с круглым основанием.',
      params: [
        { name: 'radius', label: 'Радиус основания', type: 'float', default: 0.75, min: 0.2, max: 1.5, step: 0.05 },
        { name: 'height', label: 'Высота', type: 'float', default: 1.7, min: 0.3, max: 3.0, step: 0.1 },
        { name: 'segs', label: 'Сегментов', type: 'int', default: 28, min: 6, max: 64, step: 2 }]
    },
    terrain: {
      label: 'Ландшафт (фрактальный шум)', desc: 'Горы и долины из многослойного value-шума. Меняй seed — получай новый мир.',
      params: [
        { name: 'res', label: 'Сетка (res)', type: 'int', default: 40, min: 8, max: 72, step: 2 },
        { name: 'size', label: 'Размер', type: 'float', default: 2.4, min: 1.0, max: 4.0, step: 0.1 },
        { name: 'height', label: 'Высота гор', type: 'float', default: 0.7, min: 0.05, max: 2.0, step: 0.05 },
        { name: 'seed', label: 'Seed', type: 'int', default: 7, min: 0, max: 99999, step: 1 },
        { name: 'octaves', label: 'Октав', type: 'int', default: 4, min: 1, max: 6, step: 1 },
        { name: 'roughness', label: 'Шероховатость', type: 'float', default: 0.5, min: 0.2, max: 0.85, step: 0.05 }]
    },
    relief: {
      label: 'Рельеф из картинки', desc: 'Яркость картинки становится высотой. Можно выбрать свою картинку или взять демо-пейзаж.',
      params: [
        { name: 'resolution', label: 'Разрешение сетки', type: 'int', default: 56, min: 8, max: 128, step: 4 },
        { name: 'height', label: 'Высота рельефа', type: 'float', default: 0.9, min: 0.1, max: 2.5, step: 0.05 },
        { name: 'invert', label: 'Инвертировать высоты', type: 'bool', default: false }]
    }
  };

  function randomParams(key, seed) {
    const rng = T.mulberry32(seed == null ? Math.floor(Math.random() * 1e9) + 1 : seed);
    const out = {};
    for (const p of GENERATORS[key].params) {
      if (p.type === 'int') out[p.name] = p.min + Math.floor(rng() * (p.max - p.min + 1));
      else if (p.type === 'float') out[p.name] = Math.round((p.min + rng() * (p.max - p.min)) * 100) / 100;
      else if (p.type === 'choice') out[p.name] = p.choices[Math.floor(rng() * p.choices.length)];
      else out[p.name] = !!p.default;
    }
    if (key === 'torus_knot') { out.segs = Math.min(out.segs, 160); out.sides = Math.min(out.sides, 12); }
    if (key === 'terrain') out.res = Math.min(out.res, 56);
    if (key === 'relief') { out.resolution = Math.min(out.resolution, 96); out.invert = false; }
    return out;
  }

  function makeMesh(key, params, extra) {
    if (!GENERATORS[key]) throw new Error('неизвестный генератор: ' + key);
    const p = {};
    params = params || {};
    for (const spec of GENERATORS[key].params) {
      let v = params[spec.name] != null ? params[spec.name] : spec.default;
      if (spec.type === 'int') { v = Math.round(Number(v)); if (isNaN(v)) v = spec.default; if (spec.min != null) v = Math.max(spec.min, Math.min(spec.max, v)); }
      else if (spec.type === 'float') { v = Number(String(v).replace(',', '.')); if (isNaN(v)) v = spec.default; if (spec.min != null) v = Math.max(spec.min, Math.min(spec.max, v)); }
      else if (spec.type === 'bool') v = !(v === false || v === 'false' || v === '0' || v === 0 || v === 'нет' || v === 'no');
      p[spec.name] = v;
    }
    extra = extra || {};
    switch (key) {
      case 'torus_knot': return torusKnot(p.p, p.q, p.radius, p.tube, p.segs, p.sides);
      case 'icosphere': return icosphere(p.radius, p.subdivisions);
      case 'sphere': return uvSphere(p.radius, p.segs, p.rings);
      case 'supershape': return supershape(p.radius, p.m1, p.m2, p.n1, p.n2, p.n3, p.segs, p.rings);
      case 'torus': return torus(p.R, p.r, p.seg_major, p.seg_minor);
      case 'cube': return cube(p.size);
      case 'cylinder': return cylinder(p.radius, p.height, p.segs);
      case 'cone': return cone(p.radius, p.height, p.segs);
      case 'terrain': return terrain(p.size, p.res, p.height, p.seed, p.octaves, p.roughness);
      case 'relief': return reliefFromImage(extra.image || IL.demoPixelArt(), p.resolution, p.height, p.invert);
      default: throw new Error('неизвестный генератор: ' + key);
    }
  }

  // ====================================================================== //
  //  Экспорт
  // ====================================================================== //
  function fmt6(v) { return Number(v).toFixed(6); }
  function fmt5(v) { return Number(v).toFixed(5); }

  function toOBJ(mesh) {
    const st = stats(mesh);
    const lines = ['# NEPHRO STUDIO — procedural mesh', '# generator: ' + mesh.name,
      `# vertices: ${st.vertices}  faces: ${st.faces}  triangles: ${st.triangles}`, 'o ' + mesh.name];
    for (const v of mesh.vertices) lines.push(`v ${fmt6(v[0])} ${fmt6(v[1])} ${fmt6(v[2])}`);
    for (const f of mesh.faces) lines.push('f ' + f.map(i => i + 1).join(' '));
    return lines.join('\n') + '\n';
  }

  function toSTLBytes(mesh) {
    const tris = triangles(mesh), buf = new ArrayBuffer(84 + tris.length * 50), dv = new DataView(buf);
    const header = 'NEPHRO STUDIO binary STL';
    for (let i = 0; i < Math.min(80, header.length); i++) dv.setUint8(i, header.charCodeAt(i));
    dv.setUint32(80, tris.length, true);
    let off = 84;
    for (const [ia, ib, ic] of tris) {
      const a = mesh.vertices[ia], b = mesh.vertices[ib], c = mesh.vertices[ic];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      dv.setFloat32(off, nx, true); dv.setFloat32(off + 4, ny, true); dv.setFloat32(off + 8, nz, true); off += 12;
      for (const p of [a, b, c]) { dv.setFloat32(off, p[0], true); dv.setFloat32(off + 4, p[1], true); dv.setFloat32(off + 8, p[2], true); off += 12; }
      dv.setUint16(off, 0, true); off += 2;
    }
    return new Uint8Array(buf);
  }

  function toPLY(mesh) {
    const tris = triangles(mesh);
    const hasCol = mesh.colors && mesh.colors.length === mesh.vertices.length;
    const lines = ['ply', 'format ascii 1.0', 'comment NEPHRO STUDIO', `element vertex ${mesh.vertices.length}`,
      'property float x', 'property float y', 'property float z'];
    if (hasCol) lines.push('property uchar red', 'property uchar green', 'property uchar blue');
    lines.push(`element face ${tris.length}`, 'property list uchar int vertex_indices', 'end_header');
    mesh.vertices.forEach((v, i) => {
      let line = `${fmt5(v[0])} ${fmt5(v[1])} ${fmt5(v[2])}`;
      if (hasCol) { const c = mesh.colors[i]; line += ` ${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])}`; }
      lines.push(line);
    });
    for (const [a, b, c] of tris) lines.push(`3 ${a} ${b} ${c}`);
    return lines.join('\n') + '\n';
  }

  function toGLTF(mesh) {
    const pos = new Float32Array(mesh.vertices.length * 3);
    mesh.vertices.forEach((v, i) => { pos[i * 3] = v[0]; pos[i * 3 + 1] = v[1]; pos[i * 3 + 2] = v[2]; });
    const hasCol = mesh.colors && mesh.colors.length === mesh.vertices.length;
    const col = hasCol ? new Float32Array(mesh.vertices.length * 3) : null;
    if (hasCol) mesh.colors.forEach((c, i) => { col[i * 3] = Math.min(1, c[0] / 255); col[i * 3 + 1] = Math.min(1, c[1] / 255); col[i * 3 + 2] = Math.min(1, c[2] / 255); });
    const tris = triangles(mesh), idx = new Uint32Array(tris.length * 3);
    tris.forEach((t, i) => { idx[i * 3] = t[0]; idx[i * 3 + 1] = t[1]; idx[i * 3 + 2] = t[2]; });
    const chunks = [], views = [], accessors = [];
    const addView = (bytes, target) => {
      const offset = chunks.reduce((s, c) => s + c.length, 0);
      chunks.push(bytes);
      const pad = (4 - (bytes.length % 4)) % 4;
      if (pad) chunks.push(new Uint8Array(pad));
      views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
      return views.length - 1;
    };
    const toBytes = (arr) => new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const posView = addView(toBytes(pos), 34962);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const v of mesh.vertices) for (let i = 0; i < 3; i++) { if (v[i] < min[i]) min[i] = v[i]; if (v[i] > max[i]) max[i] = v[i]; }
    accessors.push({ bufferView: posView, componentType: 5126, count: mesh.vertices.length, type: 'VEC3', min, max });
    const attributes = { POSITION: 0 };
    if (hasCol) {
      const colView = addView(toBytes(col), 34962);
      accessors.push({ bufferView: colView, componentType: 5126, count: mesh.vertices.length, type: 'VEC3' });
      attributes.COLOR_0 = 1;
    }
    const idxView = addView(toBytes(idx), 34963);
    accessors.push({ bufferView: idxView, componentType: 5125, count: idx.length, type: 'SCALAR' });
    const total = chunks.reduce((s, c) => s + c.length, 0);
    const blob = new Uint8Array(total);
    let off = 0; for (const c of chunks) { blob.set(c, off); off += c.length; }
    const doc = {
      asset: { version: '2.0', generator: 'NEPHRO STUDIO' }, scene: 0, scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: mesh.name }],
      meshes: [{ name: mesh.name, primitives: [{ attributes, indices: accessors.length - 1, mode: 4 }] }],
      buffers: [{ byteLength: total, uri: 'data:application/octet-stream;base64,' + T.bytesToB64(blob) }],
      bufferViews: views, accessors
    };
    return JSON.stringify(doc, null, 1);
  }

  // ====================================================================== //
  //  Рендер (браузер, Canvas 2D)
  // ====================================================================== //
  function rotation(yawDeg, pitchDeg) {
    const y = yawDeg * Math.PI / 180, p = pitchDeg * Math.PI / 180;
    const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p);
    // R = Rx(pitch) * Rz(yaw)
    return [
      [cy, -sy, 0],
      [cp * sy, cp * cy, sp],
      [-sp * sy, -sp * cy, cp]
    ];
  }

  function renderMesh(mesh, opts) {
    opts = opts || {};
    const W = Math.max(64, Math.round(opts.width || 720)), H = Math.max(64, Math.round(opts.height || 560));
    const yaw = opts.yaw == null ? 35 : Number(opts.yaw), pitch = opts.pitch == null ? 24 : Number(opts.pitch);
    const zoom = opts.zoom == null ? 1 : Number(opts.zoom), wire = !!opts.wireframe;
    const finalCanvas = opts.canvas || document.createElement('canvas');
    finalCanvas.width = W; finalCanvas.height = H;
    const fctx = finalCanvas.getContext('2d');
    const tris = triangles(mesh);
    const ss = (opts.supersample === 1 || !tris.length || mesh.faces.length > 16000) ? 1 : 2;
    const tmp = document.createElement('canvas');
    tmp.width = W * ss; tmp.height = H * ss;
    const ctx = tmp.getContext('2d');
    ctx.setTransform(ss, 0, 0, ss, 0, 0);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgb(9,12,24)'); grad.addColorStop(1, 'rgb(18,24,48)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    if (!tris.length) {
      fctx.fillStyle = '#090c18'; fctx.fillRect(0, 0, W, H);
      return finalCanvas;
    }
    const c0 = centerOf(mesh);
    const R = rotation(yaw, pitch);
    const pv = mesh.vertices.map(v => {
      const x = v[0] - c0[0], y = v[1] - c0[1], z = v[2] - c0[2];
      return [R[0][0] * x + R[0][1] * y + R[0][2] * z, R[1][0] * x + R[1][1] * y + R[1][2] * z, R[2][0] * x + R[2][1] * y + R[2][2] * z];
    });
    let radius = 0;
    for (const p of pv) radius = Math.max(radius, Math.hypot(p[0], p[1], p[2]));
    radius = radius || 1;
    const scale = Math.min(W, H) * 0.44 * zoom / radius;
    const sx = pv.map(p => W / 2 + p[0] * scale), sy = pv.map(p => H / 2 - p[1] * scale);
    const light = [-0.32, 0.58, 0.75], ll = Math.hypot(light[0], light[1], light[2]);
    const lx = light[0] / ll, ly = light[1] / ll, lz = light[2] / ll;
    const hasCol = mesh.colors && mesh.colors.length === mesh.vertices.length;
    let zmin = Infinity, zmax = -Infinity;
    const data = [];
    for (const [ia, ib, ic] of tris) {
      const a = pv[ia], b = pv[ib], c = pv[ic];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const cz = (a[2] + b[2] + c[2]) / 3;
      if (cz < zmin) zmin = cz; if (cz > zmax) zmax = cz;
      data.push({ ia, ib, ic, nx, ny, nz, cz, mx: (a[0] + b[0] + c[0]) / 3, my: (a[1] + b[1] + c[1]) / 3 });
    }
    const zr = (zmax - zmin) || 1;
    for (const t of data) {
      const lam = Math.max(0, t.nx * lx + t.ny * ly + t.nz * lz);
      const inten = 0.22 + 0.82 * lam, spec = Math.pow(lam, 10) * 0.35;
      let base;
      if (hasCol) {
        const ca = mesh.colors[t.ia], cb = mesh.colors[t.ib], cc = mesh.colors[t.ic];
        base = [0, 1, 2].map(k => (ca[k] + cb[k] + cc[k]) / 3);
      } else {
        const tv = (t.cz - zmin) / zr;
        base = [124 + (34 - 124) * tv, 92 + (211 - 92) * tv, 246 + (238 - 246) * tv];
      }
      t.rgb = [0, 1, 2].map(k => Math.max(0, Math.min(255, Math.round(base[k] * inten + 255 * spec))));
      t.lamp = lam;
    }
    data.sort((a, b) => a.cz - b.cz);
    if (wire) {
      ctx.lineWidth = 1.1; ctx.lineJoin = 'round';
      for (const t of data) {
        if (t.nz < 0.02) continue;
        const base = hasCol ? [80, 190, 240] : [70 + 90 * t.lamp, 160 + 60 * t.lamp, 235];
        ctx.strokeStyle = `rgb(${Math.round(Math.min(255, base[0]))},${Math.round(Math.min(255, base[1]))},${Math.round(Math.min(255, base[2]))})`;
        ctx.beginPath(); ctx.moveTo(sx[t.ia], sy[t.ia]); ctx.lineTo(sx[t.ib], sy[t.ib]); ctx.lineTo(sx[t.ic], sy[t.ic]); ctx.closePath(); ctx.stroke();
      }
    } else {
      ctx.lineJoin = 'round'; ctx.lineWidth = 0.7;
      for (const t of data) {
        const col = `rgb(${t.rgb[0]},${t.rgb[1]},${t.rgb[2]})`;
        ctx.fillStyle = col; ctx.strokeStyle = col;
        ctx.beginPath(); ctx.moveTo(sx[t.ia], sy[t.ia]); ctx.lineTo(sx[t.ib], sy[t.ib]); ctx.lineTo(sx[t.ic], sy[t.ic]); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
    if (ss > 1) { fctx.imageSmoothingEnabled = true; fctx.imageSmoothingQuality = 'high'; fctx.drawImage(tmp, 0, 0, W, H); }
    else fctx.drawImage(tmp, 0, 0);
    return finalCanvas;
  }

  NS.Mesh3D = {
    GENERATORS, meshOf, bounds, sizeOf, centerOf, stats, triangles, normalizeMesh, cloneMesh,
    cube, uvSphere, icosphere, torus, cylinder, cone, torusKnot, supershape, terrain, reliefFromImage,
    randomParams, makeMesh, toOBJ, toSTLBytes, toPLY, toGLTF, renderMesh, rotation
  };
})(typeof window !== 'undefined' ? window : globalThis);
