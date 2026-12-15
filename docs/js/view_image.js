/* NEPHRO STUDIO — Сглаживание пиксель-арта и 20 фильтров (браузер). */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const IL = NS.ImgLab, P = NS.Palette;

  NS.Views.image = function (mount) {
    let original = null, current = null, history = [], docName = 'picture.png';
    let opKey = 'gaussian';
    const smoothSt = { cell: 0, scale: 8, softness: 0.6, detail: 0, resample: 'LANCZOS' };

    const beforeCanvas = h('canvas', { class: 'preview-canvas' });
    const afterCanvas = h('canvas', { class: 'preview-canvas' });
    const pill = h('span', { class: 'status-pill' }, 'Картинка не выбрана');
    const smoothLbl = h('div', { class: 'hint', style: { marginTop: '8px', minHeight: '18px' } }, '');
    const palRow = h('div', { class: 'swatches' });
    const asciiPre = h('pre', { class: 'ascii-pre' }, 'ASCII-превью появится здесь…');
    const asciiInfo = h('span', { class: 'small muted' }, '');
    const asciiWidth = h('input', { type: 'number', min: 32, max: 180, step: 4, value: 84, style: { width: '76px' } });

    // ---------------- панель управления ----------------
    function numField(label, obj, key, min, max, step, onChange) {
      const inp = h('input', { type: 'number', value: obj[key], min, max, step: step || 1 });
      inp.addEventListener('input', () => { let v = Number(inp.value); if (isNaN(v)) return; v = Math.max(min, Math.min(max, v)); obj[key] = v; if (onChange) onChange(); });
      return UI.field(label, inp);
    }
    const smoothCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, '✨ Сглаживание пиксель-арта'),
      h('p', { class: 'hint' }, 'Находит сетку пикселей (или берёт указанную), уменьшает до честных пикселей, затем увеличивает хорошим фильтром и смягчает края.'),
      h('div', { class: 'params-grid', style: { gridTemplateColumns: '1fr', marginTop: '8px' } },
        numField('Ячейка, px (0 = авто)', smoothSt, 'cell', 0, 512, 1),
        numField('Увеличить в ×', smoothSt, 'scale', 2, 16, 1),
        numField('Мягкость краёв', smoothSt, 'softness', 0, 4, 0.1),
        numField('Детализация (unsharp)', smoothSt, 'detail', 0, 2, 0.1),
        UI.field('Фильтр увеличения', (() => { const s = h('select', {}, ['LANCZOS', 'BICUBIC', 'BILINEAR', 'NEAREST'].map(v => h('option', { value: v, selected: smoothSt.resample === v }, v))); s.addEventListener('change', () => { smoothSt.resample = s.value; }); return s; })())),
      h('button', { class: 'btn primary block mt8', onclick: () => doSmooth() }, '✨  Сгладить'),
      smoothLbl);

    const opSelect = h('select', {}, IL.opLabels().map(([key, label]) => h('option', { value: key }, label)));
    const opParamsBox = h('div', {});
    function renderOpParams() {
      opKey = opSelect.value;
      const spec = IL.OPS[opKey]; UI.clear(opParamsBox);
      if (!spec.params.length) { opParamsBox.appendChild(h('div', { class: 'hint' }, 'У этой операции нет параметров — применяй смело.')); return; }
      const box = h('div', { style: { display: 'grid', gap: '8px' } });
      for (const p of spec.params) {
        if (p.type === 'bool') {
          const cb = h('input', { type: 'checkbox', checked: !!p.default });
          cb.addEventListener('change', () => { p._value = cb.checked; });
          box.appendChild(UI.check(p.label, cb));
        } else if (p.type === 'choice') {
          const sel = h('select', {}, p.choices.map(c => h('option', { value: c, selected: p.default === c }, c)));
          sel.addEventListener('change', () => { p._value = sel.value; });
          box.appendChild(UI.field(p.label, sel));
        } else {
          const inp = h('input', { type: 'number', value: p.default, min: p.min, max: p.max, step: p.step || (p.type === 'int' ? 1 : 0.1) });
          inp.addEventListener('input', () => { const v = Number(inp.value); if (!isNaN(v)) p._value = v; });
          box.appendChild(UI.field(p.label, inp));
        }
      }
      opParamsBox.appendChild(box);
    }
    opSelect.addEventListener('change', renderOpParams);
    const filterCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Фильтр'),
      opSelect, h('div', { class: 'mt8' }, opParamsBox),
      h('button', { class: 'btn block mt12', onclick: () => applyFilter() }, 'Применить фильтр'));
    renderOpParams();

    const resultCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Результат'),
      h('div', { class: 'row' },
        h('button', { class: 'btn small cyan', onclick: () => saveResult() }, 'Сохранить…'),
        h('button', { class: 'btn small', onclick: sendToAscl }, '→ В ASCL-лабораторию')),
      h('div', { class: 'hint', style: { marginTop: '10px' } }, 'Палитра (клик по цвету — скопировать HEX):'),
      palRow,
      h('div', { class: 'hint mono', id: 'palHexes', style: { marginTop: '6px' } }, '—'));

    const beforeBox = h('div', { class: 'preview-box' },
      h('div', { class: 'preview-head' }, h('span', {}, h('span', { class: 'dot' }), 'ДО — исходник'), h('span', { class: 'small muted' }, 'можно перетащить картинку сюда')),
      h('div', { class: 'preview-body' }, beforeCanvas));
    const afterBox = h('div', { class: 'preview-box' },
      h('div', { class: 'preview-head' }, h('span', {}, h('span', { class: 'dot pink' }), 'ПОСЛЕ — результат')),
      h('div', { class: 'preview-body' }, afterCanvas));
    [beforeBox, afterBox].forEach(box => {
      box.addEventListener('dragover', (e) => { e.preventDefault(); });
      if (box === beforeBox) box.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) openImageFile(f); });
    });

    const asciiCard = h('div', { class: 'card', style: { marginTop: '14px' } },
      h('div', { class: 'row between', style: { marginBottom: '8px' } },
        h('div', { class: 'row' }, h('h3', { style: { margin: 0 } }, 'ASCII-превью'), h('span', { class: 'small muted' }, 'ширина'), asciiWidth, h('button', { class: 'btn small', onclick: () => UI.copyText(asciiPre.textContent, 'ASCII-арт скопирован') }, 'Копировать ASCII')),
        asciiInfo),
      asciiPre);

    const toolbar = h('div', { class: 'toolbar' },
      h('button', { class: 'btn small', onclick: openDialog }, 'Открыть картинку'),
      h('button', { class: 'btn small cyan', onclick: loadDemo }, '★ Демо-картинка'),
      h('button', { class: 'btn small', onclick: undo }, '↶ Отменить'),
      h('button', { class: 'btn small', onclick: reset }, 'Сброс к исходнику'),
      h('span', { class: 'sep' }),
      h('button', { class: 'btn small', onclick: saveResult }, 'Сохранить результат…'),
      h('button', { class: 'btn small', onclick: sendToAscl }, '→ В ASCL'),
      h('span', { style: { marginLeft: 'auto' } }, pill));

    mount.appendChild(toolbar);
    mount.appendChild(h('div', { class: 'split wide-left' },
      h('div', { class: 'control-stack' }, smoothCard, filterCard, resultCard),
      h('div', {}, h('div', { class: 'img-previews' }, beforeBox, afterBox), asciiCard)));

    // ---------------- обновление ----------------
    function refresh() {
      redrawPreviews();
      updatePalette();
      updateAscii();
      if (current) {
        pill.textContent = `${docName} · ${current.width}×${current.height} · шагов: ${history.length}`;
        pill.className = 'status-pill' + (history.length ? ' ok' : '');
      }
    }
    function redrawPreviews() {
      UI.drawPreview(beforeCanvas, original, { smooth: false, checker: true, placeholder: 'Открой картинку\nили нажми «Демо-картинка»' });
      UI.drawPreview(afterCanvas, current, { smooth: true, checker: true, placeholder: 'Здесь появится результат\nсглаживания или фильтра' });
    }
    function updatePalette() {
      UI.clear(palRow);
      const hexLabel = document.getElementById('palHexes');
      if (!current) { if (hexLabel) hexLabel.textContent = '—'; return; }
      let hexes = [];
      try { hexes = P.extractPalette(current, 6); } catch (e) { hexes = []; }
      for (const hx of hexes) {
        const rgb = P.parseColor(hx);
        palRow.appendChild(h('button', { class: 'swatch', style: { background: hx, color: P.readableTextColor(rgb) }, title: hx + ' — скопировать', onclick: () => UI.copyText(hx, hx + ' скопирован') }, 'Aa'));
      }
      if (hexLabel) hexLabel.textContent = hexes.join('  ') || '—';
    }
    function updateAscii() {
      if (!current) { asciiPre.textContent = 'ASCII-превью появится здесь…'; asciiInfo.textContent = ''; return; }
      const w = Math.max(32, Math.min(180, parseInt(asciiWidth.value, 10) || 84));
      try {
        const lines = current.height > 1500 ? 24 : 2000;
        let art = IL.toAscii(current, w);
        const arr = art.split('\n'); if (arr.length > lines) art = arr.slice(0, lines).join('\n');
        asciiPre.textContent = art;
        asciiInfo.textContent = `${w}×${art.split('\n').length} символов`;
      } catch (e) { asciiPre.textContent = 'Не удалось построить ASCII: ' + e.message; }
    }
    asciiWidth.addEventListener('input', UI.debounce(updateAscii, 180));

    // ---------------- операции ----------------
    function setOriginal(img, name) {
      original = img; current = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
      history = []; docName = name; smoothLbl.textContent = ''; refresh();
    }
    function pushResult(out, msg) {
      history.push(current); if (history.length > 12) history.shift();
      current = out; refresh(); UI.setStatus(msg, 'good');
    }
    async function openDialog() { const f = await UI.pickFile('image/*'); if (f) openImageFile(f); }
    async function openImageFile(file) {
      UI.setStatus('Читаю картинку…', 'busy');
      try {
        const img = await UI.loadImageFile(file);
        setOriginal({ width: img.width, height: img.height, data: img.data }, img.name);
        UI.setStatus(`Открыта картинка: ${img.name} (${img.width}×${img.height})`, 'good');
        UI.toast('Картинка загружена', 'good');
      } catch (e) { UI.toast('Не удалось открыть: ' + e.message, 'err'); UI.setStatus(e.message, 'err'); }
    }
    function loadDemo() {
      setOriginal(IL.demoPixelArt(), 'demo_sunset.png');
      UI.setStatus('Демо-картинка загружена — сглаживаю…', 'info');
      setTimeout(doSmooth, 30);
    }
    function doSmooth() {
      if (!current) { UI.toast('Сначала открой картинку или нажми «Демо-картинка»', 'warn'); return; }
      const img = current;
      UI.setStatus('Сглаживание пиксель-арта…', 'busy');
      setTimeout(() => {
        try {
          const res = IL.smoothPixelArt(img, Object.assign({}, smoothSt));
          const info = res.info;
          pushResult(res.image, `Сглажено: сетка ${info.grid[0]}×${info.grid[1]} → ${info.out[0]}×${info.out[1]} px`);
          smoothLbl.textContent = `Сетка: ${info.grid[0]}×${info.grid[1]} ячеек (блок ${info.cell} px) → ${info.out[0]}×${info.out[1]} px`;
        } catch (e) { UI.toast('Ошибка сглаживания: ' + e.message, 'err'); UI.setStatus(e.message, 'err'); }
      }, 30);
    }
    function applyFilter() {
      if (!current) { UI.toast('Сначала открой картинку или нажми «Демо-картинка»', 'warn'); return; }
      const spec = IL.OPS[opKey];
      const params = {};
      for (const p of spec.params) params[p.name] = p._value !== undefined ? p._value : p.default;
      const img = current;
      const mp = img.width * img.height;
      if (opKey === 'bilateral' && mp > 900000 && !window.confirm(`Bilateral на ${img.width}×${img.height} может занять несколько секунд. Продолжить?`)) return;
      if (opKey === 'median' && mp > 1500000 && !window.confirm('Медианный фильтр на большой картинке может занять несколько секунд. Продолжить?')) return;
      UI.setStatus('Фильтр: ' + spec.label.split(' — ')[0] + '…', 'busy');
      setTimeout(() => {
        try {
          const out = IL.applyOp(img, opKey, params);
          pushResult(out, `Фильтр применён: ${spec.label}`);
        } catch (e) { UI.toast('Ошибка фильтра: ' + e.message, 'err'); UI.setStatus('Ошибка фильтра: ' + e.message, 'err'); }
      }, 30);
    }
    function undo() {
      if (!history.length) { UI.toast('Отменять нечего — это исходная картинка', 'info'); return; }
      current = history.pop(); refresh(); UI.setStatus('Шаг отменён', 'info');
    }
    function reset() {
      if (!original) return;
      current = { width: original.width, height: original.height, data: new Uint8ClampedArray(original.data) };
      history = []; smoothLbl.textContent = ''; refresh(); UI.setStatus('Результат сброшен к исходнику', 'info');
    }
    async function saveResult() {
      if (!current) { UI.toast('Нечего сохранять — сначала загрузи картинку', 'warn'); return; }
      const stem = (docName || 'picture.png').replace(/\.[^.]+$/, '');
      const fmt = window.prompt('Формат файла: png, jpg или webp', 'png');
      if (!fmt) return;
      const f = fmt.trim().toLowerCase().replace('jpeg', 'jpg');
      const mime = f === 'jpg' ? 'image/jpeg' : f === 'webp' ? 'image/webp' : 'image/png';
      try {
        let blob;
        if (mime === 'image/png') blob = await UI.imageDataToBlob(current, 'image/png');
        else {
          const c = document.createElement('canvas'); c.width = current.width; c.height = current.height;
          const ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(UI.imageDataToCanvas(current), 0, 0);
          blob = await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('toBlob null')), mime, 0.95));
        }
        const ext = f === 'jpg' ? 'jpg' : f === 'webp' ? 'webp' : 'png';
        const name = `${stem}_nephro.${ext}`;
        UI.download(name, blob); UI.setStatus(`Результат сохранён: ${name} (${UI.fmtBytes(blob.size)})`, 'good'); UI.toast('Сохранено: ' + name, 'good');
      } catch (e) { UI.toast('Не удалось сохранить: ' + e.message, 'err'); }
    }
    function sendToAscl() {
      if (!current) { UI.toast('Нечего отправлять — сначала загрузи картинку', 'warn'); return; }
      const img = current, name = (docName || 'picture.png').replace(/\.[^.]+$/, '') + '_nephro.png';
      NS.App.navigate('ascl');
      setTimeout(() => { const fn = NS.ViewActions.openImageObject; if (fn) fn({ width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) }, name); }, 140);
    }

    NS.ViewActions.demo = () => { loadDemo(); };
    NS.ViewActions.openFile = () => { openDialog(); };
    NS.ViewActions.imageSave = () => { saveResult(); };
    UI.observeResize(beforeBox, redrawPreviews);
    redrawPreviews();
    UI.setStatus('Сглаживание и фильтры: загрузи картинку или нажми «Демо-картинка»', 'info');
  };
})(typeof window !== 'undefined' ? window : globalThis);
