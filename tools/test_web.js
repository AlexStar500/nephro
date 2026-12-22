/* Тесты браузерных движков NEPHRO HUB (Node 18+): node tools/test_web.js */
'use strict';
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
for (const f of ['tools.js', 'palette.js', 'extras.js', 'calc.js', 'textstyle.js', 'websearch.js', 'wiki.js', 'i18n_data.js', 'data.js', 'articles.js', 'textgen.js', 'ascl.js', 'imglab.js', 'mesh3d.js', 'llm.js']) {
  require(path.join(ROOT, 'docs', 'js', f));
}
const N = globalThis.Nephro;
const { Tools, Palette, Extras, Calc, TextStyle, WebSearch, Wiki, I18N_DATA, TextGen, ASCL, ImgLab, Mesh3D, LLM, DATA, ARTICLES } = N;

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  [ OK ] ' + name); }
  else { failed++; console.log('  [FAIL] ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
function threw(fn, re) {
  try { fn(); return false; } catch (e) { return re ? re.test(String(e.message)) : true; }
}
const md5 = (bytes) => Tools.md5Hex(bytes);

(async () => {
  console.log('NEPHRO HUB — тесты веб-движков\n');

  // ================= Tools =================
  check('Tools: MD5("abc")', md5(Tools.utf8Encode('abc')) === '900150983cd24fb0d6963f7d28e17f72', md5(Tools.utf8Encode('abc')));
  check('Tools: MD5("")', md5(new Uint8Array(0)) === 'd41d8cd98f00b204e9800998ecf8427e');
  const h = await Tools.hashText('abc');
  check('Tools: SHA-1/256/512', h.sha1 === 'a9993e364706816aba3e25717850c26c9cd0d89d' && h.sha256 === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' && h.sha512.startsWith('ddaf35a193617aba'), JSON.stringify(h).slice(0, 120));
  const s = 'Привет, мир! 🚀 ~ 100%';
  check('Tools: Base64 туда-обратно (UTF-8)', Tools.b64Decode(Tools.b64Encode(s)) === s);
  check('Tools: URL туда-обратно', Tools.urlDecode(Tools.urlEncode(s)) === s);
  check('Tools: JSON pretty/minify', Tools.jsonPretty('{"a":1}') === '{\n  "a": 1\n}' && Tools.jsonMinify('{ "a" : 1 }') === '{"a":1}');
  check('Tools: JSON ошибка с позицией', threw(() => Tools.jsonPretty('{"a": }'), /JSON сломан/));
  check('Tools: JSON sort keys', Tools.jsonPretty('{"b":1,"a":2}', 2, true).indexOf('"a"') < Tools.jsonPretty('{"b":1,"a":2}', 2, true).indexOf('"b"'));
  const pw = Tools.generatePassword(24);
  check('Tools: пароль 24 символа, крепкий', pw.length === 24 && Tools.passwordStrength(pw).score >= 3);
  check('Tools: UUID v4', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(Tools.newUuid()));
  check('Tools: parseIntAuto', Tools.parseIntAuto('0xFF') === 255 && Tools.parseIntAuto('0b1010') === 10 && Tools.parseIntAuto('0o17') === 15 && Tools.parseIntAuto('-42') === -42);
  check('Tools: numberBases', JSON.stringify(Tools.numberBases(255)) === JSON.stringify({ DEC: '255', HEX: 'FF', BIN: '11111111', OCT: '377' }));
  check('Tools: slugify', Tools.slugify('Привет, мир! 2026') === 'privet-mir-2026');

  // ================= Palette =================
  check('Palette: parseColor', JSON.stringify(Palette.parseColor('#8b5cf6')) === '[139,92,246]' && Palette.parseColor('8b5cf6')[2] === 246 && Palette.parseColor('rgb(139, 92, 246)')[0] === 139 && Palette.parseColor('white')[1] === 255);
  check('Palette: ошибка цвета', threw(() => Palette.parseColor('не-цвет')) || Palette.resolveNamedColor('не-цвет') === null);
  let hslOk = true;
  for (const rgb of [[139, 92, 246], [0, 0, 0], [255, 255, 255], [12, 200, 90], [250, 3, 77]]) {
    const [h1, s1, l1] = Palette.rgbToHsl(rgb); const b1 = Palette.hslToRgb(h1, s1, l1);
    const [h2, s2, v2] = Palette.rgbToHsv(rgb); const b2 = Palette.hsvToRgb(h2, s2, v2);
    if (b1.some((v, i) => Math.abs(v - rgb[i]) > 2) || b2.some((v, i) => Math.abs(v - rgb[i]) > 2)) hslOk = false;
  }
  check('Palette: HSL/HSV туда-обратно', hslOk);
  check('Palette: контраст белый/чёрный = 21', Math.abs(Palette.contrastRatio([255, 255, 255], [0, 0, 0]) - 21) < 0.01);
  check('Palette: 8 гармоний по 5 цветов', Palette.HARMONY_SCHEMES.every(([k]) => { const c = Palette.harmony('#8b5cf6', k); return c.length === 5 && c.every(x => /^#[0-9A-F]{6}$/.test(x)); }));

  // ================= TextGen =================
  check('DATA: корпус, 5 примеров, 9 шаблонов, промпт', (DATA.corpus || '').length > 1000 && Object.keys(DATA.examples).length === 5 && DATA.templates.length === 9 && DATA.asclPrompt.includes('```ascl'));
  const g1 = TextGen.generateText('', { words: 80, order: 2, seed: 42, sentences: 2 });
  const g2 = TextGen.generateText('', { words: 80, order: 2, seed: 42, sentences: 2 });
  check('TextGen: детерминизм seed', g1.text === g2.text && g1.seed === 42 && g1.text.length > 60 && g1.text[0] === g1.text[0].toUpperCase(), g1.text.slice(0, 80));
  let ordersOk = true;
  for (const order of [1, 2, 3, 4, 5]) { const r = TextGen.generateText('', { words: 60, order, seed: 7, sentences: 2 }); if (r.text.split(/\s+/).length < 15) ordersOk = false; }
  check('TextGen: порядки 1–5 дают текст', ordersOk);
  const custom = TextGen.generateText('Кот сидит на окне. Кот смотрит на птиц. Птицы летают в небе. Небо синее и высокое. Высокое небо манит кота.', { words: 40, order: 1, seed: 3, includeBuiltin: false });
  check('TextGen: свой корпус', custom.text.length > 20 && /Кот|Птиц|Неб/i.test(custom.text));
  const st = TextGen.textStats('Привет, мир! Это тест текста.\n\nВторой абзац здесь.');
  check('TextGen: статистика', st.words === 8 && st.sentences === 3 && st.paragraphs === 2, JSON.stringify(st));
  check('TextGen: операции', TextGen.transformText('Привет мир', 'upper') === 'ПРИВЕТ МИР' && TextGen.transformText('Привет мир', 'snake') === 'privet_mir' &&
    TextGen.transformText('привет. пока!', 'sentence') === 'Привет. Пока!' && TextGen.transformText('a\nb\na', 'unique_lines') === 'a\nb' &&
    TextGen.transformText('"да"', 'smart_quotes') === '«да»' && TextGen.transformText('abc', 'rot13') === 'nop');
  check('TextGen: все операции не падают', TextGen.TEXT_OPS.every(([, items]) => items.every(([op]) => typeof TextGen.transformText('Тест 123, привет мир!', op) === 'string')));
  check('TextGen: частоты слов', TextGen.wordFrequency('кот кот пёс небо кот', 3)[0][0] === 'кот' && TextGen.wordFrequency('кот кот пёс небо кот', 3)[0][1] === 3);
  const names = TextGen.randomNames(8, 5);
  check('TextGen: 8 уникальных имён', names.length === 8 && new Set(names).size === 8, names.join(', '));
  check('TextGen: шаблоны промптов собираются', DATA.templates.every(t => { const p = TextGen.buildPrompt(t.fields); return p.startsWith('## ') && p.length > 80; }) &&
    TextGen.buildPrompt({ role: 'R', task: '', context: '' }) === '## Роль\nR\n');
  check('TextGen: lorem ipsum', TextGen.loremIpsum(2, 2, 1).split('\n\n').length === 2);

  // ================= ASCL compiler =================
  const expectedHashes = {
    'features.asc': '2c325c92c11142548f60703f7ad35ccd', 'gem.asc': 'bdfcff44828d4c6d21a53ba81f99279a',
    'heart.asc': '465e6c4b0c3fb8097171ee48ea4fce51', 'roblox_noob.asc': 'b6cc43486b51209f179485c0ed17afd8',
    'spec_example.asc': '6b8b89e30d2e0048fcfc5aba1b9fc823'
  };
  let asclAll = true;
  for (const [name, want] of Object.entries(expectedHashes)) {
    const res = ASCL.compileCode(ASCL.exampleCode(name));
    const got = md5(res.image.data);
    if (got !== want) { asclAll = false; console.log('    пример', name, got, '!=', want, res.width, res.height); }
  }
  check('ASCL: все 5 примеров компилируются пиксель-в-пиксель как в Python', asclAll);

  const spec = ASCL.compileCode(ASCL.exampleCode('spec_example.asc'));
  const px = (res, x, y) => { const p = (y * res.width + x) * 4; return Array.from(res.image.data.slice(p, p + 4)); };
  const specOk = spec.width === 9 && spec.height === 9 && JSON.stringify(px(spec, 1, 1)) === '[1,0,0,255]' && JSON.stringify(px(spec, 4, 1)) === '[0,0,1,255]' &&
    JSON.stringify(px(spec, 7, 1)) === '[1,1,1,255]' && JSON.stringify(px(spec, 1, 4)) === '[1,0,1,255]' && JSON.stringify(px(spec, 7, 4)) === '[18,21,16,255]' &&
    JSON.stringify(px(spec, 1, 7)) === '[10,0,11,255]' && JSON.stringify(px(spec, 4, 7)) === '[12,15,13,255]' && JSON.stringify(px(spec, 7, 7)) === '[14,0,0,255]';
  check('ASCL: spec_example — все 9 ячеек как в ТЗ', specOk, JSON.stringify([px(spec, 7, 4), px(spec, 4, 7), px(spec, 7, 7)]));

  check('ASCL: ошибка hex с номером строки', threw(() => ASCL.compileCode('<type=2px2px>\n<img\n ZZ,0,0\n>\n'), /line 3: .*not a hex value/));
  check('ASCL: ошибка неизвестного тега', threw(() => ASCL.compileCode('<img\n 1\n>\n<unknown=1>\n'), /unknown tag <unknown>/));
  check('ASCL: ошибка индекса палитры', threw(() => ASCL.compileCode('<form=custom>\n<palette>\n 1 = #FF0000\n</palette>\n<img\n 2\n>\n'), /index 2 is missing/));
  check('ASCL: пустой файл', threw(() => ASCL.compileCode('// только комментарий'), /no pixels/));
  check('ASCL: прозрачность и bg для недописанных ячеек', (() => { const r = ASCL.compileCode('<bg=FF0000>\n<size=3x1>\n<img\n . 0\n>\n'); return JSON.stringify(px(r, 0, 0)) === '[0,0,0,0]' && JSON.stringify(px(r, 1, 0)) === '[0,0,0,255]' && JSON.stringify(px(r, 2, 0)) === '[255,0,0,255]' && r.warnings.length === 0; })());
  check('ASCL: custom без палитры (255 = серый)', (() => { const r = ASCL.compileCode('<form=custom>\n<img\n 255 0\n>\n'); return px(r, 0, 0)[0] === 255 && px(r, 1, 0)[0] === 0; })());
  check('ASCL: <size> обрезает и предупреждает', (() => { const r = ASCL.compileCode('<size=1x1>\n<img\n 1,2,3 4,5,6\n>\n'); return r.width === 1 && r.height === 1 && r.warnings.length === 1; })());
  check('ASCL: именованные цвета и rgba', (() => { const r = ASCL.compileCode('<img\n red 0,0,0,80 #00FF00FF F0A\n>\n'); return px(r, 0, 0)[0] === 255 && px(r, 1, 0)[3] === 128 && px(r, 2, 0)[1] === 255 && px(r, 3, 0)[0] === 255 && px(r, 3, 0)[2] === 170; })());
  check('ASCL: промпт доступен', ASCL.prompt.includes('```ascl') && ASCL.prompt.includes('<img'));

  // ================= ASCL decoder =================
  const heartImg = ASCL.compileCode(ASCL.exampleCode('heart.asc')).image;
  const dec = ASCL.decodeImageData(heartImg, { form: 'standart', colorStyle: 'hex', gridMode: 'auto' }, 'heart.asc');
  check('ASCL decode: heart → hex-код → пиксели совпали', dec.code.includes('<type=10px10px>') && dec.code.includes('FF4040') &&
    md5(ASCL.compileCode(dec.code).image.data) === expectedHashes['heart.asc'] && dec.cells[0] === 7 && dec.cells[1] === 7, dec.code.slice(0, 220));
  const gemImg = ASCL.compileCode(ASCL.exampleCode('gem.asc')).image;
  const decGem = ASCL.decodeImageData(gemImg, { form: 'custom', maxColors: 64, gridMode: 'auto' }, 'gem.asc');
  check('ASCL decode: gem → custom-палитра → пиксели совпали', decGem.code.includes('<palette>') && md5(ASCL.compileCode(decGem.code).image.data) === expectedHashes['gem.asc'], decGem.code.slice(0, 300));
  const decFit = ASCL.decodeImageData(heartImg, { form: 'standart', gridMode: 'fit', cols: 14 }, 'heart.asc');
  check('ASCL decode: grid=fit cols=14', decFit.cells[0] === 14 && decFit.cells[1] === 14 && decFit.code.includes('filter BOX'));
  const decCells = ASCL.decodeImageData(heartImg, { form: 'standart', gridMode: 'cells', cell: 13, style: 'ascl' }, 'heart.asc');
  check('ASCL decode: grid=cells cell=13 (край обрезается)', decCells.cells[0] === 5 && decCells.cells[1] === 5 && decCells.notes.some(n => n.includes('cut off')), JSON.stringify(decCells.notes));
  const decCells14 = ASCL.decodeImageData(heartImg, { form: 'standart', gridMode: 'cells', cell: 14, style: 'ascl' }, 'heart.asc');
  check('ASCL decode: grid=cells cell=14 (ровно 5×5)', decCells14.cells[0] === 5 && decCells14.cells[1] === 5 && decCells14.notes.length === 0);
  const decNamed = ASCL.decodeImageData(ASCL.decodeImageData ? ASCL.compileCode('<img\n red blue\n>\n').image : heartImg, { colorStyle: 'named', gridMode: 'fit', cols: 0, header: false }, '');
  check('ASCL decode: named стиль', decNamed.code.includes('red') && decNamed.code.includes('blue'), decNamed.code);
  // прозрачность
  const trImg = ASCL.compileCode('<img\n . FF,00,00\n>\n').image;
  const decTr = ASCL.decodeImageData(trImg, { gridMode: 'fit', cols: 0, header: false }, '');
  check('ASCL decode: прозрачные ячейки → точки', decTr.code.includes('.') && md5(ASCL.compileCode(decTr.code).image.data) === md5(trImg.data));

  // ================= ImgLab =================
  const demo = ImgLab.demoPixelArt();
  check('ImgLab: демо 36×28', demo.width === 36 && demo.height === 28 && demo.data[3] === 255);
  const sm = ImgLab.smoothPixelArt(demo, { scale: 8, softness: 0.6 });
  check('ImgLab: smooth demo → 288×224, cell 1', sm.image.width === 288 && sm.image.height === 224 && sm.info.cell === 1 && sm.info.grid[0] === 36);
  const blocky = ImgLab.resample(demo, 36 * 6, 28 * 6, 'NEAREST');
  const sm2 = ImgLab.smoothPixelArt(blocky, { cell: 0, scale: 4 });
  check('ImgLab: авто-ячейка 6px на увеличенном блоке', sm2.info.cell === 6 && sm2.image.width === 144 && sm2.image.height === 112, JSON.stringify(sm2.info));
  let opsOk = true, badOp = '';
  for (const key of Object.keys(ImgLab.OPS)) {
    try {
      const out = ImgLab.applyOp(demo, key, {});
      if (!out || out.width < 1 || out.height < 1) { opsOk = false; badOp = key; }
    } catch (e) { opsOk = false; badOp = key + ': ' + e.message; }
  }
  check('ImgLab: все 20 фильтров работают на демо', opsOk, badOp);
  check('ImgLab: фильтров ≥ 20', Object.keys(ImgLab.OPS).length >= 20);
  const inv = ImgLab.applyOp(demo, 'invert', {});
  check('ImgLab: invert точен', inv.data[0] === 255 - demo.data[0] && inv.data[1] === 255 - demo.data[1] && inv.data[2] === 255 - demo.data[2] && inv.data[3] === 255);
  const gray = ImgLab.applyOp(demo, 'grayscale', {});
  check('ImgLab: grayscale (R=G=B)', gray.data[0] === gray.data[1] && gray.data[1] === gray.data[2]);
  const gb = ImgLab.applyOp(ImgLab.createImage(9, 9, [0, 0, 0, 255]), 'gaussian', { radius: 1 });
  check('ImgLab: gaussian на чёрном остаётся чёрным', gb.data[0] === 0 && gb.data[3] === 255);
  const q = ImgLab.applyOp(demo, 'quantize', { colors: 8, dither: false });
  const qColors = new Set(); for (let i = 0; i < q.data.length; i += 4) qColors.add((q.data[i] << 16) | (q.data[i + 1] << 8) | q.data[i + 2]);
  check('ImgLab: quantize ≤ 8 цветов', qColors.size <= 8, qColors.size);
  const qd = ImgLab.applyOp(demo, 'quantize', { colors: 8, dither: true });
  check('ImgLab: quantize с дизерингом', qd.width === 36 && qd.height === 28);
  const bil = ImgLab.applyOp(ImgLab.resample(demo, 72, 56, 'NEAREST'), 'bilateral', { d: 5, sigma_color: 50, sigma_space: 50 });
  check('ImgLab: bilateral работает', bil.width === 72 && bil.height === 56);
  const ascii = ImgLab.toAscii(sm.image, 60);
  check('ImgLab: ASCII-арт', ascii.split('\n').length > 10 && ascii.split('\n')[0].length <= 60);
  const pal = Palette.extractPalette(demo, 6);
  check('ImgLab: палитра из демо', pal.length >= 2 && pal.length <= 6 && pal.every(c => /^#[0-9A-F]{6}$/.test(c)), pal.join(' '));
  const resized = ImgLab.applyOp(demo, 'resize_smooth', { scale: 2, resample: 'LANCZOS' });
  check('ImgLab: resize ×2', resized.width === 72 && resized.height === 56);

  // ================= Mesh3D =================
  let meshOk = true, meshErr = '';
  for (const key of Object.keys(Mesh3D.GENERATORS)) {
    try {
      const m = Mesh3D.makeMesh(key, {}, { image: demo });
      const s = Mesh3D.stats(m);
      const tris = Mesh3D.triangles(m);
      if (!(s.vertices > 0 && s.faces > 0 && s.triangles > 0 && tris.every(t => t.every(i => i >= 0 && i < s.vertices)))) { meshOk = false; meshErr = key; }
      const rnd = Mesh3D.makeMesh(key, Mesh3D.randomParams(key, 11), { image: demo });
      if (!rnd.vertices.length) { meshOk = false; meshErr = key + ' random'; }
    } catch (e) { meshOk = false; meshErr = key + ': ' + e.message; }
  }
  check('Mesh3D: все 10 генераторов + случайные параметры', meshOk, meshErr);
  check('Mesh3D: икосаэдр subdiv 0 = 12 вершин / 20 граней', (() => { const m = Mesh3D.makeMesh('icosphere', { subdivisions: 0 }); return m.vertices.length === 12 && m.faces.length === 20; })());
  check('Mesh3D: икосаэдр subdiv 2 = 162 вершины / 320 граней', (() => { const m = Mesh3D.makeMesh('icosphere', { subdivisions: 2 }); return m.vertices.length === 162 && m.faces.length === 320; })());
  const t1 = Mesh3D.makeMesh('terrain', { res: 16, seed: 9 }), t2 = Mesh3D.makeMesh('terrain', { res: 16, seed: 9 }), t3 = Mesh3D.makeMesh('terrain', { res: 16, seed: 10 });
  check('Mesh3D: ландшафт детерминирован по seed', JSON.stringify(t1.vertices) === JSON.stringify(t2.vertices) && JSON.stringify(t1.vertices) !== JSON.stringify(t3.vertices));
  check('Mesh3D: у ландшафта есть цвета вершин', Array.isArray(t1.colors) && t1.colors.length === t1.vertices.length);
  const knot = Mesh3D.makeMesh('torus_knot', {});
  const sz = Mesh3D.sizeOf(knot);
  check('Mesh3D: торический узел нормализован (max ~2.0)', Math.abs(Math.max(...sz) - 2) < 1e-6, JSON.stringify(sz));
  const relief = Mesh3D.makeMesh('relief', { resolution: 24 }, { image: demo });
  check('Mesh3D: рельеф 25×25 вершин', relief.vertices.length === 625 && relief.faces.length === 576);
  const obj = Mesh3D.toOBJ(t1);
  check('Mesh3D: OBJ содержит v/f', obj.startsWith('# NEPHRO HUB') && obj.split('\n').filter(l => l.startsWith('v ')).length === t1.vertices.length && obj.split('\n').filter(l => l.startsWith('f ')).length === t1.faces.length);
  const stl = Mesh3D.toSTLBytes(t1);
  check('Mesh3D: STL binary размер и счётчик', stl.length === 84 + 50 * Mesh3D.triangles(t1).length && new DataView(stl.buffer).getUint32(80, true) === Mesh3D.triangles(t1).length);
  const ply = Mesh3D.toPLY(t1);
  check('Mesh3D: PLY с цветами', ply.startsWith('ply') && ply.includes('property uchar red') && ply.includes('element vertex ' + t1.vertices.length));
  const gltfText = Mesh3D.toGLTF(t1), gltf = JSON.parse(gltfText);
  check('Mesh3D: GLTF 2.0 + встроенный буфер', gltf.asset.version === '2.0' && gltf.meshes[0].primitives[0].attributes.COLOR_0 === 1 && gltf.accessors[0].count === t1.vertices.length && gltf.buffers[0].uri.startsWith('data:application/octet-stream;base64,'));
  const blob = Tools.b64ToBytes(gltf.buffers[0].uri.split(',')[1]);
  check('Mesh3D: GLTF буфер декодируется и совпадает по длине', blob.length === gltf.buffers[0].byteLength);
  const gltf2 = JSON.parse(Mesh3D.toGLTF(Mesh3D.makeMesh('torus_knot', { segs: 40, sides: 6 })));
  check('Mesh3D: GLTF без цветов (torus_knot)', !('COLOR_0' in gltf2.meshes[0].primitives[0].attributes));

  // ================= LLM =================
  const cfg = LLM.normalizeConfig({ baseUrl: 'https://api.openai.com/v1/', temperature: 9 });
  check('LLM: normalizeConfig ограничивает температуру', cfg.temperature === 2 && LLM.chatEndpoint(cfg) === 'https://api.openai.com/v1/chat/completions');
  check('LLM: эндпоинты', LLM.modelsEndpoint(cfg) === 'https://api.openai.com/v1/models' && LLM.chatEndpoint(LLM.normalizeConfig({ baseUrl: 'https://x.test/v1/chat/completions' })) === 'https://x.test/v1/chat/completions');
  check('LLM: пустой адрес → ошибка', threw(() => LLM.chatEndpoint(LLM.normalizeConfig({ baseUrl: '' })), /Base URL/));
  const ans = 'Вот:\n```ascl\n<type=4px4px>\n<img\n FF,0,0 .\n . FF,0,0\n>\n<convert format="png">\n```\nи\n```python\nprint(1)\n```';
  const blocks = LLM.extractAscBlocks(ans);
  check('LLM: поиск ASCL-блока в ответе', blocks.length === 1 && blocks[0].startsWith('<type=4px4px>') && ASCL.compileCode(blocks[0]).width === 8);
  check('LLM: нет блока — пусто', LLM.extractAscBlocks('просто текст').length === 0);
  check('LLM: пресеты и пресет-применение', Object.keys(LLM.PRESETS).length === 16 && LLM.applyPreset(LLM.defaultConfig(), 'OpenAI').baseUrl === 'https://api.openai.com/v1' && LLM.PRESETS.Mistral.baseUrl === 'https://api.mistral.ai/v1' && LLM.PRESETS.Cerebras.baseUrl === 'https://api.cerebras.ai/v1' && LLM.PRESETS.Nebius.needsKey === true);
  const pcfg = LLM.defaultConfig();
  check('LLM: по умолчанию OpenRouter и требуется ключ', pcfg.provider === 'OpenRouter' && pcfg.baseUrl === 'https://openrouter.ai/api/v1' && LLM.PRESETS[pcfg.provider].needsKey === true);
  check('LLM: в пресетах нет локальных адресов', Object.values(LLM.PRESETS).every(p => !/localhost|127\.0\.0\.1/.test(p.baseUrl)));
  const fakeRes = { ok: false, status: 401, text: async () => JSON.stringify({ error: { message: 'Incorrect API key provided' } }) };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => fakeRes;
  let err401 = '';
  try { await LLM.listModels({ baseUrl: 'http://localhost:1/v1', model: 'x' }); } catch (e) { err401 = e.message; }
  check('LLM: 401 → понятная ошибка с ответом сервера', err401.includes('401') && err401.includes('Incorrect API key'));
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  let errNet = '';
  try { await LLM.chat({ baseUrl: 'https://example.invalid/v1', model: 'x' }, [{ role: 'user', content: 'hi' }]); } catch (e) { errNet = e.message; }
  check('LLM: сетевая ошибка → понятное сообщение без локальных сервисов', errNet.includes('CORS') && errNet.includes('Не удалось подключиться') && !/Ollama|LM Studio|localhost/i.test(errNet));
  globalThis.fetch = origFetch;

  // ================= Extras: пароли, градиенты, перевод, конвертеры =================
  const weak = Extras.analyzePassword('123456');
  check('Extras: слабый пароль — низкая оценка и предупреждения', weak.score <= 1 && weak.common && weak.warnings.length >= 2, JSON.stringify(weak));
  const strongPw = Extras.analyzePassword('kX9!mQ2#vL7@zR4$');
  check('Extras: крепкий пароль — высокая оценка и энтропия', strongPw.score >= 3 && strongPw.entropy >= 80 && strongPw.warnings.length === 0, JSON.stringify(strongPw));
  check('Extras: пустой пароль', Extras.analyzePassword('').score === 0 && Extras.analyzePassword('').warnings.length > 0);
  const ph = Extras.generatePassphrase(6, '-', true);
  check('Extras: фраза-пароль из 6 слов + число', ph.text.split('-').length === 7 && ph.entropy > 50 && /^[А-Я]/.test(ph.text), ph.text);
  const sha1pw = (await Tools.hashText('password', 'sha1')).toUpperCase();
  const keepFetch = globalThis.fetch;
  let leakUrl = '';
  globalThis.fetch = async (url) => { leakUrl = String(url); return { ok: true, text: async () => `AAAA:1\r\n${sha1pw.slice(5)}:42\r\nBBBB:3` }; };
  const leakCount = await Extras.pwnedCount('password');
  check('Extras: проверка утечек по k-anonymity', leakCount === 42 && leakUrl === 'https://api.pwnedpasswords.com/range/' + sha1pw.slice(0, 5), leakUrl);
  globalThis.fetch = keepFetch;

  const lin = Extras.gradientCss({ type: 'linear', angle: 90, stops: [{ color: '#000000', pos: 0 }, { color: '#FFFFFF', pos: 100 }] });
  check('Extras: CSS linear-gradient', lin === 'linear-gradient(90deg, #000000 0%, #FFFFFF 100%)', lin);
  check('Extras: radial/conic и сортировка точек',
    Extras.gradientCss({ type: 'radial', stops: [{ color: '#FFF', pos: 100 }, { color: '#000', pos: 0 }] }).startsWith('radial-gradient(circle at 50% 50%, #000 0%, #FFF 100%)') &&
    Extras.gradientCss({ type: 'conic', angle: 45, stops: [{ color: '#000', pos: 0 }, { color: '#FFF', pos: 100 }] }).startsWith('conic-gradient(from 45deg'));
  const rg = Extras.randomGradient();
  check('Extras: случайный градиент', rg.stops.length === 3 && rg.stops.every(s => /^#[0-9A-F]{6}$/.test(s.color)) && ['linear', 'radial'].includes(rg.type));
  const mid = Extras.colorAt([{ color: '#000000', pos: 0 }, { color: '#FFFFFF', pos: 100 }], 0.5);
  check('Extras: цвет в середине градиента', Math.abs(mid[0] - 128) <= 1 && mid[0] === mid[1] && mid[1] === mid[2], JSON.stringify(mid));

  const gt = Extras.googleTranslateUrl('Привет', 'ru', 'en');
  check('Extras: URL переводчика', gt.includes('translate.googleapis.com/translate_a/single') && gt.includes('sl=ru') && gt.includes('tl=en') && Extras.myMemoryUrl('Привет', 'auto', 'en').includes('langpair=ru%7Cen'));
  const gparsed = Extras.parseGoogleTranslate([[['Hello ', 'Привет', null, null, 10], ['world', 'мир', null, null, 10]], null, 'ru']);
  check('Extras: разбор ответа Google Translate', gparsed.text === 'Hello world' && gparsed.detected === 'ru');
  check('Extras: разбор ответа MyMemory', Extras.parseMyMemory({ responseData: { translatedText: 'Hi' } }).text === 'Hi');
  check('Extras: нарезка длинного текста для перевода', Extras.splitForTranslate('a'.repeat(3500), 1500).length === 3);
  globalThis.fetch = async (url) => {
    if (String(url).includes('translate.googleapis.com')) return { ok: true, text: async () => JSON.stringify([[['Hello world', 'Привет мир', null, null, 10]], null, 'ru']) };
    throw new Error('unexpected');
  };
  const tr = await Extras.translateText('Привет мир', 'auto', 'en');
  check('Extras: перевод через Google (mock)', tr.text === 'Hello world' && tr.detected === 'ru' && tr.provider === 'google');
  globalThis.fetch = async (url) => {
    if (String(url).includes('translate.googleapis.com')) return { ok: false, status: 503, text: async () => 'err' };
    return { ok: true, text: async () => JSON.stringify({ responseData: { translatedText: 'Hello fallback' } }) };
  };
  const tr2 = await Extras.translateText('Привет', 'ru', 'en');
  check('Extras: запасной MyMemory при сбое Google (mock)', tr2.text === 'Hello fallback' && tr2.provider === 'mymemory');
  globalThis.fetch = keepFetch;

  const dt = Extras.parseDateTimeInput('1766400000');
  check('Extras: timestamp → дата', dt.getTime() === 1766400000 * 1000 && Extras.dateInfo(dt).unixSec === 1766400000);
  const dt2 = Extras.parseDateTimeInput('22.12.2026 18:30');
  check('Extras: дата из строки', dt2.getFullYear() === 2026 && dt2.getMonth() === 11 && dt2.getDate() === 22 && dt2.getHours() === 18 && dt2.getMinutes() === 30);
  check('Extras: разница дат', Extras.dateDiffInfo(new Date(0), new Date(90061000)).text === '1 дн. 1 ч. 1 мин. 1 с.');
  check('Extras: единицы длины', Math.abs(Extras.convertUnits('length', 1, 'km', 'm') - 1000) < 1e-9 && Math.abs(Extras.convertUnits('length', 1, 'in', 'cm') - 2.54) < 1e-9);
  check('Extras: температура', Math.abs(Extras.convertUnits('temperature', 100, 'C', 'F') - 212) < 1e-9 && Math.abs(Extras.convertUnits('temperature', 0, 'C', 'K') - 273.15) < 1e-9);
  check('Extras: формат чисел', Extras.formatNumber(1234.5678, 2).replace(/\s/g, ' ') === '1 234,57');
  const rnums = Extras.randomNumbers(10, 1, 10, true);
  check('Extras: уникальные случайные числа', rnums.length === 10 && new Set(rnums).size === 10 && rnums.every(n => n >= 1 && n <= 10));
  check('Extras: ошибка диапазона случайных чисел', threw(() => Extras.randomNumbers(11, 1, 10, true), /Уникальных/));
  const dice = Extras.rollDice(5, 6);
  check('Extras: кубики', dice.length === 5 && dice.every(n => n >= 1 && n <= 6));
  const shuf = Extras.shuffleArray([1, 2, 3, 4, 5]);
  check('Extras: перемешивание — перестановка', shuf.length === 5 && new Set(shuf).size === 5 && [1, 2, 3, 4, 5].every(x => shuf.includes(x)));
  const picked = Extras.pickFromList(['a', 'b', 'c'], 2, true);
  check('Extras: выбор из списка', picked.length === 2 && new Set(picked).size === 2 && picked.every(x => ['a', 'b', 'c'].includes(x)));
  const sampleJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
  const jw = Extras.decodeJwt(sampleJwt);
  check('Extras: JWT декодирован', jw.header.alg === 'HS256' && jw.payload.name === 'John Doe' && jw.issuedAt.startsWith('2018-01-18') && jw.hasSignature);
  const expTok = 'eyJhbGciOiJub25lIn0.' + Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url') + '.';
  check('Extras: JWT срок истёк', Extras.decodeJwt(expTok).expired === true);
  check('Extras: HEX и двоичный туда-обратно', Extras.hexToText(Extras.textToHex('Привет 🚀')) === 'Привет 🚀' && Extras.binaryToText(Extras.textToBinary('Привет')) === 'Привет');
  const uinfo = Extras.parseUrlInfo('https://example.com:8443/path/x?a=1&b=two#frag');
  check('Extras: разбор URL', uinfo.protocol === 'https' && uinfo.hostname === 'example.com' && uinfo.port === '8443' && uinfo.pathname === '/path/x' && uinfo.hash === '#frag' && uinfo.params.length === 2 && uinfo.params[1][1] === 'two');
  const qr = Extras.qrUrl('a b', 300);
  check('Extras: QR URL', qr.startsWith('https://api.qrserver.com/v1/create-qr-code/?size=300x300') && qr.includes('a%20b'));
  check('Extras: Цезарь и ROT13', Extras.caesar(Extras.caesar('Привет, World! 123', 7), -7) === 'Привет, World! 123' && Extras.caesar('Abc', 1) === 'Bcd' && Extras.rot13('Hello') === 'Uryyb' && Extras.rot13(Extras.rot13('Hello')) === 'Hello');
  check('Extras: азбука Морзе', Extras.morseEncode('SOS', 'lat') === '... --- ...' && Extras.morseDecode('... --- ...', 'lat') === 'SOS' && Extras.morseDecode(Extras.morseEncode('привет', 'cyr'), 'cyr') === 'ПРИВЕТ');
  check('Extras: римские числа', Extras.romanEncode(2026) === 'MMXXVI' && Extras.romanDecode('MMXXVI') === 2026 && Extras.romanDecode('MCMXCIV') === 1994 && threw(() => Extras.romanEncode(4000), /1 до 3999/) && threw(() => Extras.romanDecode('IIII'), /Некорректная/));
  check('Extras: HTML-сущности', Extras.htmlEscape('<a href="x">&\'') === '&lt;a href=&quot;x&quot;&gt;&amp;&#39;' && Extras.htmlUnescape('&lt;b&gt; &amp; &#39;x&#39;') === "<b> & 'x'");
  check('Calc: приоритет операций и скобки', Calc.evaluate('2 + 3 * 4') === 14 && Calc.evaluate('(2 + 3) * 4') === 20);
  check('Calc: степень и унарный минус', Calc.evaluate('2^3^2') === 512 && Calc.evaluate('-2^2') === -4 && Calc.evaluate('2 + -3') === -1);
  check('Calc: функции, проценты, факториал', Math.abs(Calc.evaluate('sin(30)') - 0.5) < 1e-9 && Calc.evaluate('50%') === 0.5 && Calc.evaluate('5!') === 120 && Calc.evaluate('sqrt(16) + pi') > 7.14);
  check('Calc: неявное умножение и mod', Calc.evaluate('2pi') > 6.28 && Calc.evaluate('10 mod 3') === 1 && Calc.evaluate('2(3+4)') === 14);
  check('Calc: ошибки выражений', threw(() => Calc.evaluate('1/0'), /Деление на ноль/) && threw(() => Calc.evaluate('abc'), /Неизвестная/) && threw(() => Calc.evaluate(''), /Введите/));
  check('Calc: форматирование результата', Calc.format(2) === '2' && Calc.format(1 / 3) === '0.333333333333' && Calc.format(1e20) === '1e+20');
  check('Версия 1.2.1 и история версий', DATA.version === '1.2.1' && Array.isArray(DATA.changelog) && DATA.changelog[0].version === '1.2.1' && DATA.changelog.some(v => v.version === '1.2.0') && DATA.changelog.some(v => v.version === '1.1.0') && DATA.changelog.some(v => v.version === '1.0.0'));
  check('Extras: 90+ языков перевода, включая польский', Extras.TRANSLATE_LANGS.length >= 90 && Extras.TRANSLATE_LANGS.some(([c]) => c === 'pl') && Extras.TRANSLATE_LANGS.some(([c]) => c === 'zh-CN'));
  check('i18n: словари EN/PL и шаблоны загружены', Object.keys(I18N_DATA.en).length >= 1700 && Object.keys(I18N_DATA.pl).length >= 1700 && I18N_DATA.patterns.length >= 70);
  check('i18n: ключевые строки переведены', I18N_DATA.en['Пароли'] === 'Passwords' && I18N_DATA.pl['Пароли'] === 'Hasła' && I18N_DATA.en['Статические файлы'] === 'Static files' && I18N_DATA.pl['Статические файлы'] === 'Pliki statyczne');
  check('i18n: шаблоны с плейсхолдерами', I18N_DATA.patterns.every(p => p.src && p.en && p.pl && p.ru));
  const idxHtml = fs.readFileSync(path.join(ROOT, 'docs', 'index.html'), 'utf8');
  check('Сайт: (c) R.b.o. 2026 в подвале и NOTICE', idxHtml.includes('(c) R.b.o. 2026') && fs.existsSync(path.join(ROOT, 'NOTICE')));
  check('Сайт: бренд NEPHRO HUB и версия 1.2.1', idxHtml.includes('NEPHRO HUB') && idxHtml.includes('1.2.1') && idxHtml.includes('textstyle.js') && idxHtml.includes('view_wikipedia.js') && idxHtml.includes('view_articles.js'));
  const idxCss = fs.readFileSync(path.join(ROOT, 'docs', 'css', 'style.css'), 'utf8');
  check('Мобильная версия: меню, затемнение и адаптивные правила', idxHtml.includes('id="menuBtn"') && idxHtml.includes('id="navBackdrop"') && idxHtml.includes('id="navClose"') && idxCss.includes('.sidebar.open') && idxCss.includes('mobile 1.2.1') && idxCss.includes('.home-tiles { grid-template-columns: repeat(2'));
  const ddgUrl = WebSearch.buildUrl('привет мир');
  check('WebSearch: URL DuckDuckGo', ddgUrl.startsWith('https://api.duckduckgo.com/?') && ddgUrl.includes('format=json') && ddgUrl.includes('no_html=1') && ddgUrl.includes('skip_disambig=1') && WebSearch.fullSearchUrl('a b') === 'https://duckduckgo.com/?q=a%20b&ia=web');
  const ddgParsed = WebSearch.parseInstantAnswer({
    Heading: 'Python', AbstractText: 'Python is a language', AbstractSource: 'Wikipedia', AbstractURL: 'https://en.wikipedia.org/wiki/Python',
    Results: [{ Text: 'Python docs', FirstURL: 'https://docs.python.org' }],
    RelatedTopics: [{ Text: 'Topic 1', FirstURL: 'https://example.com/1' }, { Topics: [{ Text: 'Sub', FirstURL: 'https://example.com/2' }] }]
  });
  check('WebSearch: разбор ответа DuckDuckGo', ddgParsed.abstract.text === 'Python is a language' && ddgParsed.abstract.url === 'https://en.wikipedia.org/wiki/Python' && ddgParsed.results.length === 1 && ddgParsed.related.length === 2 && ddgParsed.related[1].text === 'Sub');
  check('WebSearch: небезопасные ссылки отбрасываются', WebSearch.parseInstantAnswer({ AbstractText: 'x', AbstractURL: 'javascript:alert(1)' }).abstract.url === '');
  const keepFetch2 = globalThis.fetch;
  let ddgRequested = '';
  globalThis.fetch = async (url) => { ddgRequested = String(url); return { ok: true, text: async () => JSON.stringify({ AbstractText: 'Hello', AbstractURL: 'https://example.com', RelatedTopics: [{ Text: 'One', FirstURL: 'https://example.com/1' }] }) }; };
  const ddgRes = await WebSearch.search('test query');
  check('WebSearch: запрос к DuckDuckGo (mock)', ddgRes.abstract.text === 'Hello' && ddgRes.related.length === 1 && ddgRequested.startsWith('https://api.duckduckgo.com/?') && ddgRequested.includes('q=test+query'));
  globalThis.fetch = async () => ({ ok: false, status: 503, text: async () => '' });
  let ddgErr = '';
  try { await WebSearch.search('x'); } catch (e) { ddgErr = e.message; }
  check('WebSearch: ошибка DuckDuckGo', /DuckDuckGo/.test(ddgErr) && ddgErr.includes('503'));
  globalThis.fetch = keepFetch2;
  check('TextStyle: Unicode-шрифты', TextStyle.applyStyle('Hi', 'bold') === '𝐇𝐢' && TextStyle.applyStyle('abc', 'italic') === '𝑎𝑏𝑐' && TextStyle.applyStyle('A1', 'fullwidth') === 'Ａ１' && TextStyle.applyStyle('abc', 'smallCaps') === 'ᴀʙᴄ');
  check('TextStyle: регистр, декор и Markdown', TextStyle.applyStyle('привет', 'upper') === 'ПРИВЕТ' && TextStyle.applyStyle('ab', 'strike').includes('\u0336') && TextStyle.applyStyle('ab', 'underline').includes('\u0332') && TextStyle.applyStyle('a b', 'spaced') === 'a   b' && TextStyle.applyStyle('abc', 'markdownBold') === '**abc**' && TextStyle.applyStyle('abc', 'markdownHeading') === '## abc');
  check('TextStyle: перевёрнутый текст и неизвестный стиль', TextStyle.applyStyle('abc', 'upsideDown') === 'ɔqɐ' && TextStyle.applyStyle('abc', 'nope') === 'abc' && TextStyle.wrapMarkdown('x', 'codeblock') === '```\nx\n```');
  const wikiApi = Wiki.apiUrl('ru', { list: 'search', srsearch: 'кофе' });
  check('Wiki: URL API, страницы и поиска', wikiApi.startsWith('https://ru.wikipedia.org/w/api.php?') && wikiApi.includes('origin=*') && wikiApi.includes('format=json') && Wiki.pageUrl('ru', 'Кофе') === 'https://ru.wikipedia.org/wiki/%D0%9A%D0%BE%D1%84%D0%B5' && Wiki.searchUrl('en', 'python').includes('search=python'));
  check('Wiki: очистка HTML и сущностей', Wiki.stripHtml('<span class="searchmatch">Кофе</span> &amp; <b>напиток</b>') === 'Кофе & напиток');
  const keepFetch3 = globalThis.fetch;
  let wikiUrl = '';
  globalThis.fetch = async (url) => {
    wikiUrl = String(url);
    if (wikiUrl.includes('list=search')) return { ok: true, text: async () => JSON.stringify({ query: { search: [{ title: 'Кофе', snippet: '<span>Кофе</span> — напиток', pageid: 1 }] } }) };
    return { ok: true, text: async () => JSON.stringify({ query: { pages: { 1: { pageid: 1, title: 'Кофе', extract: 'Кофе — напиток.', fullurl: 'https://ru.wikipedia.org/wiki/Кофе', thumbnail: { source: 'https://upload.wikimedia.org/x.jpg' } } } } }) };
  };
  const wikiRes = await Wiki.search('ru', 'кофе', 5);
  check('Wiki: поиск (mock)', wikiRes.length === 1 && wikiRes[0].title === 'Кофе' && wikiRes[0].snippet === 'Кофе — напиток' && wikiUrl.includes('srsearch=%D0%BA%D0%BE%D1%84%D0%B5'));
  const wikiPage = await Wiki.getPage('ru', 'Кофе');
  check('Wiki: чтение статьи (mock)', wikiPage.title === 'Кофе' && wikiPage.extract === 'Кофе — напиток.' && wikiPage.thumbnail.startsWith('https://upload.wikimedia.org/'));
  globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => '' });
  let wikiErr = '';
  try { await Wiki.search('ru', 'x'); } catch (e) { wikiErr = e.message; }
  check('Wiki: ошибка API', /Википедия/.test(wikiErr) && wikiErr.includes('500'));
  globalThis.fetch = keepFetch3;
  check('Статьи: встроенные руководства', Array.isArray(ARTICLES) && ARTICLES.length >= 5 && ARTICLES.every(a => a.id && a.title && a.excerpt && a.content && a.content.length > 100) && ARTICLES.some(a => a.id === 'ascl-guide') && ARTICLES.some(a => a.id === 'ai-chat'));

  console.log(`\nИтого: ${passed} пройдено, ${failed} провалено`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('Крэш тестов:', e); process.exit(2); });
