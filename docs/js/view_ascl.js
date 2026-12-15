/* NEPHRO STUDIO — ASCL-лаборатория (браузер): редактор, превью, примеры, декодер. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const A = NS.ASCL;
  const OPTS_KEY = 'nephro.ascl.opts.v1';
  const ZOOMS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];

  NS.Views.ascl = function (mount) {
    let source = null;          // {image, name}
    let compiled = null;        // результат compileCode
    let zoomIdx = 0;            // 0 = вписать
    let compileTimer = 0;
    let autoCompile = true;

    const saved = (() => { try { return JSON.parse(localStorage.getItem(OPTS_KEY) || '{}') || {}; } catch (e) { return {}; } })();
    const st = Object.assign({ gridMode: 'auto', cell: 1, cols: 64, resample: 'BOX', alpha: 8, form: 'standart',
      style: 'ascl', maxColors: 32, pixel: '', outFormat: 'png', quality: 90, outName: '', maxSource: 2048, header: true }, saved);

    const saveOpts = UI.debounce(() => { try { localStorage.setItem(OPTS_KEY, JSON.stringify(st)); } catch (e) { /* ignore */ } }, 300);

    // ---------------- элементы ----------------
    const previewCanvas = h('canvas', { class: 'preview-canvas' });
    const zoomLbl = h('span', { class: 'mono small muted' }, 'Вписать');
    const infoLbl = h('span', { class: 'small muted', style: { marginLeft: 'auto' } }, 'Картинки пока нет');
    const pill = h('span', { class: 'status-pill' }, 'Готов');
    const editor = h('textarea', { class: 'editor', spellcheck: 'false', autocomplete: 'off', placeholder: '<type=8px8px>\n<form=standart>\n<img\n FFFFFF  FF4040  00FF00\n ...\n>\n<convert format="png">', style: { height: '430px', minHeight: '320px' } });
    const previewBox = h('div', { class: 'preview-box ascl-preview' },
      h('div', { class: 'preview-head' }, h('span', {}, h('span', { class: 'dot' }), 'Превью'), h('span', { class: 'small muted' }, 'ASCL → пиксели')),
      h('div', { class: 'preview-body' }, previewCanvas),
      h('div', { class: 'zoom-bar' },
        h('button', { class: 'btn small', title: 'Уменьшить', onclick: () => zoomStep(-1) }, '−'),
        h('button', { class: 'btn small', onclick: zoomFit }, 'Вписать'),
        h('button', { class: 'btn small', title: 'Увеличить', onclick: () => zoomStep(1) }, '+'),
        zoomLbl, infoLbl));

    previewCanvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomStep(e.deltaY < 0 ? 1 : -1); }, { passive: false });

    // drag & drop картинки на превью
    ['dragenter', 'dragover'].forEach(ev => previewBox.addEventListener(ev, (e) => { e.preventDefault(); previewBox.style.borderColor = 'var(--cyan)'; }));
    ['dragleave', 'drop'].forEach(ev => previewBox.addEventListener(ev, () => { previewBox.style.borderColor = ''; }));
    previewBox.addEventListener('drop', async (e) => {
      e.preventDefault();
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) openImageFile(f);
    });

    // ---------------- опции ----------------
    function fieldWrap(label, control) { return UI.field(label, control); }
    function numInput(key, min, max, step, transform) {
      const inp = h('input', { type: 'number', value: st[key], min, max, step: step || 1 });
      inp.addEventListener('input', () => { let v = Number(inp.value); if (isNaN(v)) return; if (min != null) v = Math.max(min, v); if (max != null) v = Math.min(max, v); st[key] = transform ? transform(v) : v; saveOpts(); scheduleCompile(); });
      return inp;
    }
    function selInput(key, options) {
      const sel = h('select', {}, options.map(([val, lbl]) => h('option', { value: val, selected: st[key] === val }, lbl)));
      sel.addEventListener('change', () => { st[key] = sel.value; saveOpts(); scheduleCompile(); });
      return sel;
    }
    function textInput(key, placeholder, width) {
      const inp = h('input', { type: 'text', value: st[key] || '', placeholder: placeholder || '', style: width ? { width } : null });
      inp.addEventListener('input', () => { st[key] = inp.value; saveOpts(); });
      return inp;
    }
    const pixelInput = textInput('pixel', 'авто');
    pixelInput.addEventListener('input', () => scheduleCompile());

    const optsCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Параметры конвертера'),
      h('div', { class: 'params-grid' },
        fieldWrap('Сетка', selInput('gridMode', [['auto', 'auto'], ['cells', 'cells'], ['fit', 'fit']])),
        fieldWrap('Блок px (cells)', numInput('cell', 1, 4096, 1)),
        fieldWrap('Ширина (cols, fit)', numInput('cols', 0, 4096, 1)),
        fieldWrap('Фильтр', selInput('resample', [['BOX', 'BOX'], ['NEAREST', 'NEAREST'], ['LANCZOS', 'LANCZOS'], ['MEDIAN', 'MEDIAN']])),
        fieldWrap('Порог α (0–255)', numInput('alpha', 0, 255, 1)),
        fieldWrap('Форма', selInput('form', [['standart', 'standart'], ['custom', 'custom']])),
        fieldWrap('Цвет', selInput('style', [['ascl', 'ascl'], ['hex', 'hex'], ['hash', 'hash'], ['rgb', 'rgb'], ['compact', 'compact'], ['named', 'named']])),
        fieldWrap('Макс. цветов', numInput('maxColors', 2, 255, 1)),
        fieldWrap('<type> ячейки', pixelInput),
        fieldWrap('Формат', selInput('outFormat', [['png', 'png'], ['webp', 'webp'], ['jpg', 'jpg']])),
        fieldWrap('Качество (1–100)', numInput('quality', 1, 100, 1)),
        fieldWrap('Имя файла', textInput('outName', 'picture.png')),
        fieldWrap('Лимит исходника (0=нет)', numInput('maxSource', 0, 1000000, 256)),
        h('label', { class: 'check', style: { alignSelf: 'end', paddingBottom: '8px' } }, (() => { const cb = h('input', { type: 'checkbox', checked: !!st.header }); cb.addEventListener('change', () => { st.header = cb.checked; saveOpts(); }); return cb; })(), h('span', {}, 'Шапка-комментарий в коде')),
      ),
      h('div', { class: 'hint mt8' }, 'Параметры используются кнопкой «Картинка → Код». В браузере LANCZOS ≈ BICUBIC/BOX; полный набор фильтров — в Python-версии.'));

    // ---------------- панель инструментов ----------------
    const exNames = A.exampleNames();
    const exSelect = h('select', { style: { width: 'auto', minWidth: '150px' } }, h('option', { value: '' }, 'Примеры ▾'), exNames.map(n => h('option', { value: n }, n)));
    exSelect.addEventListener('change', () => { if (exSelect.value) loadExample(exSelect.value); exSelect.value = ''; });

    const toolbar1 = h('div', { class: 'toolbar' },
      h('button', { class: 'btn small', onclick: openImageDialog }, 'Открыть картинку'),
      h('button', { class: 'btn small', onclick: openAscDialog }, 'Открыть .asc'),
      h('button', { class: 'btn small', onclick: saveAsc }, 'Сохранить .asc'),
      h('button', { class: 'btn small cyan', onclick: downloadImage }, 'Скачать картинку'),
      h('span', { class: 'sep' }), exSelect,
      h('button', { class: 'btn small', onclick: showPrompt }, 'Промпт для LLM'),
      h('button', { class: 'btn small', onclick: () => UI.openDocModal('ASCL — инструкция (instruct.md)', NS.DATA.instruct || '') }, 'Инструкция ASCL'));
    const toolbar2 = h('div', { class: 'toolbar' },
      h('button', { class: 'btn primary', onclick: () => decodeImage() }, '◈ Картинка → Код'),
      h('button', { class: 'btn primary', onclick: () => compile(false) }, '▣ Код → Картинка · Ctrl+Enter'),
      h('button', { class: 'btn', onclick: () => validate() }, 'Проверить код'),
      h('button', { class: 'btn small', onclick: clearAll }, 'Очистить'),
      h('span', { style: { marginLeft: 'auto' } }, pill));

    const editorCard = h('div', { class: 'card' },
      h('div', { class: 'row between mb8' }, h('h3', { style: { margin: 0 } }, 'Код ASCL'), h('span', { class: 'small muted' }, 'живое превью · ошибки с номером строки · F5 / Ctrl+Enter')),
      editor,
      h('div', { class: 'hint mt8' }, 'Подсказка: перетащи картинку прямо на превью слева — она автоматически превратится в ASCL-код. Примеры: heart, gem, roblox_noob, features, spec_example.'));

    const layout = h('div', { class: 'ascl-layout' },
      h('div', { class: 'control-stack' }, previewBox, optsCard),
      h('div', { class: 'control-stack' }, editorCard));
    mount.appendChild(toolbar1); mount.appendChild(toolbar2); mount.appendChild(layout);

    // ---------------- превью ----------------
    function getZoom() { return zoomIdx === 0 ? null : ZOOMS[zoomIdx]; }
    function redraw() {
      const img = compiled ? compiled.image : (source ? source.image : null);
      if (!img) {
        UI.drawPreview(previewCanvas, null, { placeholder: 'Здесь появится картинка.\n\nОткрой изображение или загрузи пример —\nи он превратится в ASCL-код.' });
        zoomLbl.textContent = 'Вписать';
        return;
      }
      const res = UI.drawPreview(previewCanvas, img, { checker: true, zoom: getZoom(), smooth: false });
      if (zoomIdx === 0) zoomLbl.textContent = res ? 'Вписать · ' + (res.k < 1 ? res.k.toFixed(2) : res.k.toFixed(1)) + '×' : 'Вписать';
      else zoomLbl.textContent = '×' + ZOOMS[zoomIdx];
    }
    function zoomStep(dir) {
      if (!compiled && !source) return;
      const rect = previewCanvas.getBoundingClientRect();
      const img = compiled ? compiled.image : source.image;
      const fit = Math.min((rect.width - 24) / img.width, (rect.height - 24) / img.height);
      if (dir > 0) {
        if (zoomIdx === 0) zoomIdx = Math.max(0, ZOOMS.findIndex(z => z >= fit * 1.35));
        else zoomIdx = Math.min(ZOOMS.length - 1, zoomIdx + 1);
      } else {
        if (zoomIdx === 0) { let prev = 0; for (let i = ZOOMS.length - 1; i >= 0; i--) if (ZOOMS[i] <= fit * 0.75) { prev = i; break; } zoomIdx = prev; }
        else zoomIdx = Math.max(0, zoomIdx - 1);
      }
      if (zoomIdx > 0 && Math.abs(ZOOMS[zoomIdx] - fit) < 0.08) zoomIdx = 0;
      redraw();
    }
    function zoomFit() { zoomIdx = 0; redraw(); }

    // ---------------- компиляция ----------------
    function setPill(text, kind) { pill.textContent = text; pill.className = 'status-pill' + (kind ? ' ' + kind : ''); }
    function compile(silent) {
      compileTimer = 0;
      const code = editor.value;
      if (!code.trim()) {
        compiled = null; setPill('Код пуст — вставь ASCL или загрузи пример', 'warn'); redraw();
        if (!silent) UI.setStatus('ASCL: код пуст', 'warn');
        return null;
      }
      try {
        const res = A.compileCode(code);
        compiled = res; zoomIdx = 0;
        infoLbl.textContent = `${res.cols}×${res.rows} → ${res.width}×${res.height} px · ${res.doc.form}/${res.doc.outFormat}`;
        redraw();
        const warn = res.warnings.length ? ' · ' + res.warnings.join('; ') : '';
        setPill(`OK · ${code.length} символов${warn}`, warn ? 'warn' : 'ok');
        if (!silent) UI.setStatus(`ASCL: собрано ${res.cols}×${res.rows} ячеек → ${res.width}×${res.height} px (${res.doc.form}, ${res.doc.outFormat})${warn}`, 'good');
        return res;
      } catch (err) {
        const msg = 'Ошибка ASCL: ' + (err && err.message || err);
        setPill(msg, 'bad');
        if (!silent) UI.setStatus(msg, 'err');
        return null;
      }
    }
    function scheduleCompile() {
      if (compileTimer) clearTimeout(compileTimer);
      if (editor.value.length > 300000) { setPill('Код большой — нажми Ctrl+Enter для сборки', 'warn'); return; }
      compileTimer = setTimeout(() => compile(true), 550);
    }
    function validate() { const res = compile(false); if (res) UI.toast(`Код корректен: ${res.cols}×${res.rows} ячеек → ${res.width}×${res.height} px`, 'good'); }

    editor.addEventListener('input', scheduleCompile);
    editor.addEventListener('keydown', (e) => {
      if (e.key === 'F5' || (e.ctrlKey && e.key === 'Enter')) { e.preventDefault(); compile(false); }
      if (e.key === 'Tab') { e.preventDefault(); const s = editor.selectionStart, en = editor.selectionEnd; editor.value = editor.value.slice(0, s) + '  ' + editor.value.slice(en); editor.selectionStart = editor.selectionEnd = s + 2; }
    });

    // ---------------- декодер ----------------
    function readOptions() {
      const o = {
        gridMode: st.gridMode, cell: st.cell, cols: st.cols, resample: st.resample, alphaThreshold: st.alpha,
        form: st.form, colorStyle: st.style, maxColors: st.maxColors, outFormat: st.outFormat, quality: st.quality,
        outName: st.outName, maxSource: st.maxSource, header: st.header, comments: true
      };
      const nums = String(st.pixel || '').match(/\d+/g) || [];
      if (nums.length) { o.pixelX = Math.min(512, Number(nums[0]) || 1); o.pixelY = nums.length > 1 ? Math.min(512, Number(nums[1]) || 1) : o.pixelX; }
      return A.normalizeOptions(o);
    }
    function decodeImage() {
      if (!source) { UI.toast('Сначала открой картинку или перетащи её на превью', 'warn'); UI.setStatus('ASCL: сначала открой картинку', 'warn'); return; }
      UI.setStatus('ASCL: кодирую картинку в текст…', 'busy');
      setPill('Кодирую…', 'warn');
      setTimeout(() => {
        try {
          const res = A.decodeImageData(source.image, readOptions(), source.name);
          if (res.code.length > 2500000) { UI.toast('Код слишком большой для редактора (' + res.code.length + ' символов) — уменьши картинку или cols', 'warn'); setPill('Код слишком большой', 'warn'); return; }
          editor.value = res.code; editor.scrollTop = 0;
          const notes = res.notes.length ? ' · ' + res.notes.join('; ') : '';
          const r2 = compile(true);
          setPill(`Картинка → код: ${res.code.length} символов, ${res.cells[0]}×${res.cells[1]} ячеек${notes}`, 'ok');
          UI.setStatus(`ASCL: картинка → код, ${res.code.length} символов, ${res.cells[0]}×${res.cells[1]} ячеек${notes}`, 'good');
          if (!r2) UI.toast('Код сгенерирован, но превью не собралось — смотри статус под кнопками', 'warn');
        } catch (err) {
          const msg = String(err && err.message || err);
          setPill(msg, 'bad'); UI.setStatus('ASCL: ' + msg, 'err'); UI.toast(msg, 'err');
        }
      }, 20);
    }

    // ---------------- файлы ----------------
    async function openImageDialog() {
      const f = await UI.pickFile('image/*');
      if (f) openImageFile(f);
    }
    async function openImageFile(file) {
      UI.setStatus('ASCL: читаю картинку…', 'busy');
      try {
        const img = await UI.loadImageFile(file);
        source = { image: { width: img.width, height: img.height, data: img.data }, name: img.name };
        compiled = null; zoomIdx = 0;
        infoLbl.textContent = `Исходник: ${img.name} · ${img.width}×${img.height} px`;
        setPill('Исходник загружен — кодирую…', 'warn');
        redraw();
        UI.setStatus(`ASCL: открыта картинка ${img.name} (${img.width}×${img.height}) — превращаю в код…`, 'good');
        setTimeout(decodeImage, 40);
      } catch (err) { UI.toast('Не удалось открыть картинку: ' + err.message, 'err'); UI.setStatus('ASCL: ' + err.message, 'err'); setPill('Ошибка: ' + err.message, 'bad'); }
    }
    function openImageObject(image, name) {
      source = { image: { width: image.width, height: image.height, data: new Uint8ClampedArray(image.data) }, name: name || 'image.png' };
      compiled = null; zoomIdx = 0;
      infoLbl.textContent = `Исходник: ${source.name} · ${image.width}×${image.height} px`;
      setPill('Исходник получен — кодирую…', 'warn');
      redraw();
      setTimeout(decodeImage, 40);
    }
    async function openAscDialog() {
      const f = await UI.pickFile('.asc,.txt,text/plain');
      if (!f) return;
      try {
        const text = await f.text();
        editor.value = text; compile(true);
        UI.setStatus(`ASCL: открыт файл ${f.name} (${text.length} символов)`, 'good');
        setPill(`Файл ${f.name}: ${text.length} символов`, 'ok');
      } catch (err) { UI.toast('Не удалось прочитать файл: ' + err.message, 'err'); }
    }
    function saveAsc() {
      if (!editor.value.trim()) { UI.toast('Редактор пуст — нечего сохранять', 'warn'); return; }
      UI.download('picture.asc', editor.value, 'text/plain;charset=utf-8');
      UI.setStatus('ASCL: код сохранён в picture.asc', 'good');
    }
    function downloadImage() {
      if (!compiled) { if (!compile(true)) { UI.toast('Нечего сохранять — сначала собери картинку из кода', 'warn'); return; } }
      const img = compiled.image;
      const mimeMap = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
      const fmt = (st.outFormat || 'png').toLowerCase();
      const mime = mimeMap[fmt] || 'image/png';
      const q = Math.max(1, Math.min(100, Number(st.quality) || 90)) / 100;
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#12141c'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(UI.imageDataToCanvas(img), 0, 0);
      c.toBlob((blob) => {
        if (!blob) { UI.toast('Браузер не смог собрать файл', 'err'); return; }
        const ext = fmt === 'jpeg' ? 'jpg' : fmt;
        const name = (String(st.outName || '').trim() || 'picture.' + ext).replace(/[\\/:*?"<>|]/g, '_');
        UI.download(/(\.\w+)$/.test(name) ? name : name + '.' + ext, blob);
        UI.setStatus(`ASCL: картинка сохранена — ${name} (${UI.fmtBytes(blob.size)})`, 'good');
      }, mime, fmt === 'png' ? undefined : q);
    }
    function clearAll() {
      editor.value = ''; compiled = null; source = null; zoomIdx = 0;
      infoLbl.textContent = 'Картинки пока нет'; setPill('Готов', ''); redraw();
      UI.setStatus('ASCL: редактор очищен', 'info');
    }
    function loadExample(name) {
      try {
        editor.value = A.exampleCode(name); editor.scrollTop = 0; source = null;
        compile(true);
        UI.setStatus(`ASCL: загружен пример ${name}`, 'good');
        setPill(`Пример ${name} · ${editor.value.length} символов`, 'ok');
      } catch (err) { UI.toast(err.message, 'err'); }
    }

    // ---------------- промпт ----------------
    function showPrompt() {
      const ta = h('textarea', { class: 'editor', readonly: true, style: { height: '46vh', minHeight: '260px', whiteSpace: 'pre-wrap' } });
      ta.value = A.prompt;
      const body = h('div', {},
        h('p', { class: 'hint', style: { marginBottom: '10px' } }, 'Вставь это в системный промпт чата — и нейросеть начнёт рисовать картинки кодом ASCL. Потом нажми в чате «ASCL из ответа → в лабораторию».'),
        ta);
      UI.openModal({ title: 'ASCL-промпт для нейросети', body, actions: [
        h('button', { class: 'btn small', onclick: () => UI.copyText(A.prompt, 'ASCL-промпт скопирован') }, 'Скопировать'),
        h('button', { class: 'btn small cyan', onclick: () => {
          const cfg = NS.App.getLLMConfig(); cfg.systemPrompt = A.prompt; NS.App.saveLLMConfig(cfg);
          UI.closeModal(); NS.App.navigate('neural'); UI.toast('ASCL-промпт установлен в системный промпт Нейро-чата', 'good');
        } }, 'Отправить в Нейро-чат'),
        h('button', { class: 'btn small primary', onclick: UI.closeModal }, 'Закрыть')
      ] });
    }

    // ---------------- регистрация действий и ресайз ----------------
    function loadCode(code, sourceLabel) {
      editor.value = code; editor.scrollTop = 0; source = null;
      compile(true);
      UI.setStatus(`ASCL: код загружен${sourceLabel ? ' — ' + sourceLabel : ''} (${code.length} символов)`, 'good');
      setPill(`Код загружен${sourceLabel ? ' · ' + sourceLabel : ''} · ${code.length} символов`, 'ok');
    }
    NS.ViewActions.loadExample = loadExample;
    NS.ViewActions.loadCode = loadCode;
    NS.ViewActions.openImageObject = openImageObject;
    NS.ViewActions.showPrompt = showPrompt;
    NS.ViewActions.compileCode = () => compile(false);
    NS.ViewActions.decodeImage = decodeImage;
    NS.ViewActions.downloadPng = downloadImage;

    UI.observeResize(previewBox, redraw);
    redraw();
    // стартовый пример, если редактор пуст
    loadExample('heart.asc');
    UI.setStatus('ASCL-лаборатория: пример heart.asc собран · Ctrl+Enter / F5 — пересобрать', 'good');
  };
})(typeof window !== 'undefined' ? window : globalThis);
