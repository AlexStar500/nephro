/* NEPHRO STUDIO — Кухня инструментов (браузер): цвет, утилиты, генератор. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const P = NS.Palette, T = NS.Tools, TG = NS.TextGen, IL = NS.ImgLab;

  NS.Views.tools = function (mount) {
    let activeTab = 'color';
    const tabContent = h('div', {});
    const tabs = [['color', '🎨  Цвет и палитры'], ['text', '🔤  Текст-утилиты'], ['gen', '⚡  Генератор']];
    const tabBar = h('div', { class: 'tabs' }, tabs.map(([k, l]) => h('button', { class: 'tab', dataset: { tab: k }, onclick: () => select(k) }, l)));
    function select(k) {
      activeTab = k;
      UI.$$('.tab', tabBar).forEach(b => b.classList.toggle('active', b.dataset.tab === k));
      UI.clear(tabContent);
      if (k === 'color') tabContent.appendChild(buildColor());
      else if (k === 'text') tabContent.appendChild(buildTextUtils());
      else tabContent.appendChild(buildGenerator());
    }

    // ====================================================================== //
    //  Цвет
    // ====================================================================== //
    let rgb = [139, 92, 246], scheme = 'analogous', lastPaletteImg = null;
    let colorPick, rgbaInput, hexInput, sliders = {}, valLbls = {}, readout, harmonyRow, schemeSel, hex2Input, contrastDemo, contrastLbl, palRow, palLbl, palFileLbl, palCount;
    function buildColor() {
      colorPick = h('input', { type: 'color', value: P.rgbToHex(rgb), style: { width: '100%', height: '92px', padding: '3px' } });
      colorPick.addEventListener('input', () => applyColor(P.hexToRgb(colorPick.value), true));
      hexInput = h('input', { type: 'text', value: P.rgbToHex(rgb), class: 'mono', style: { maxWidth: '130px' } });
      hexInput.addEventListener('change', () => { try { applyColor(P.parseColor(hexInput.value)); } catch (e) { UI.toast(e.message, 'err'); hexInput.value = P.rgbToHex(rgb); } });
      readout = h('div', { class: 'out-box mono small', style: { minHeight: 'auto', marginTop: '10px' } });
      const sl = h('div', { style: { display: 'grid', gap: '6px', marginTop: '12px' } });
      [['R', 0], ['G', 1], ['B', 2]].forEach(([ch, i]) => {
        const inp = h('input', { type: 'range', min: 0, max: 255, value: rgb[i] });
        const lbl = h('span', { style: { textAlign: 'right' } }, String(rgb[i]));
        inp.addEventListener('input', () => { rgb[i] = Number(inp.value); applyColor(rgb, false); });
        sliders[ch] = inp; valLbls[ch] = lbl;
        sl.appendChild(h('div', { class: 'slider-row' }, h('span', { style: { color: i === 0 ? '#ff6b6b' : i === 1 ? '#4ade80' : '#60a5fa' } }, ch), inp, lbl));
      });
      const colorCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Цвет'),
        colorPick,
        h('div', { class: 'row', style: { marginTop: '10px' } }, h('span', { class: 'small muted' }, 'HEX'), hexInput,
          h('button', { class: 'btn small', onclick: randomColor }, 'Случайный цвет'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(P.rgbToHex(rgb), 'HEX скопирован') }, 'Скопировать HEX')),
        sl, readout);

      harmonyRow = h('div', { class: 'harmony-row' });
      schemeSel = h('select', {}, P.HARMONY_SCHEMES.map(([k, l]) => h('option', { value: k, selected: k === scheme }, l)));
      schemeSel.addEventListener('change', () => { scheme = schemeSel.value; updateHarmony(); });
      const harmonyCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Гармония палитры'),
        schemeSel, harmonyRow,
        h('div', { class: 'hint', style: { marginTop: '10px' } }, 'Клик по цвету копирует HEX в буфер обмена.'));

      hex2Input = h('input', { type: 'text', value: '#0B0F1A', class: 'mono', style: { maxWidth: '130px' } });
      hex2Input.addEventListener('change', updateContrast);
      contrastDemo = h('div', { class: 'contrast-demo' }, 'Aa  Пример текста');
      contrastLbl = h('div', { class: 'hint', style: { marginTop: '8px' } }, '');
      const contrastCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Контраст текста (WCAG)'),
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Цвет текста'), hex2Input,
          h('button', { class: 'btn small', onclick: swapContrast }, 'Поменять местами')),
        contrastDemo, contrastLbl);

      palRow = h('div', { class: 'pal-grid' }); palLbl = h('div', { class: 'small muted', style: { marginTop: '8px' } }, 'Картинка не выбрана');
      palFileLbl = h('div', { class: 'small muted', style: { marginTop: '6px' } }, '');
      palCount = h('input', { type: 'number', min: 3, max: 16, value: 8, style: { width: '70px' } });
      palCount.addEventListener('change', () => updatePaletteFromImage());
      const paletteCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Палитра из картинки'),
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: pickPaletteImage }, 'Загрузить картинку…'), h('span', { class: 'small muted' }, 'цветов:'), palCount),
        palFileLbl, palRow, palLbl);

      applyColor(rgb, true);
      return h('div', { class: 'grid2' }, colorCard, harmonyCard, contrastCard, paletteCard);
    }
    function applyColor(newRgb, syncColorInput) {
      rgb = newRgb.map(v => Math.max(0, Math.min(255, Math.round(v))));
      const hx = P.rgbToHex(rgb);
      if (colorPick && syncColorInput) colorPick.value = hx.toLowerCase();
      if (hexInput) hexInput.value = hx;
      if (sliders.R) { sliders.R.value = rgb[0]; sliders.G.value = rgb[1]; sliders.B.value = rgb[2]; }
      if (valLbls.R) { valLbls.R.textContent = rgb[0]; valLbls.G.textContent = rgb[1]; valLbls.B.textContent = rgb[2]; }
      if (readout) {
        const [h1, s1, l1] = P.rgbToHsl(rgb), [h2, s2, v2] = P.rgbToHsv(rgb);
        readout.textContent = `RGB   ${rgb[0]}, ${rgb[1]}, ${rgb[2]}\nHSL   ${h1}°, ${s1}%, ${l1}%\nHSV   ${h2}°, ${s2}%, ${v2}%\nHEX   ${hx}`;
      }
      updateHarmony(); updateContrast();
    }
    function randomColor() { applyColor([Math.floor(Math.random() * 256), Math.floor(Math.random() * 256), Math.floor(Math.random() * 256)], true); UI.setStatus('Случайный цвет: ' + P.rgbToHex(rgb), 'info'); }
    function updateHarmony() {
      if (!harmonyRow) return; UI.clear(harmonyRow);
      let colors = []; try { colors = P.harmony(rgb, scheme); } catch (e) { colors = []; }
      for (const hx of colors) {
        harmonyRow.appendChild(h('button', { class: 'harmony-cell', title: hx + ' — скопировать', onclick: () => UI.copyText(hx, hx + ' скопирован') },
          h('span', { class: 'box', style: { background: hx } }), h('span', {}, hx)));
      }
    }
    function swapContrast() {
      const a = P.rgbToHex(rgb), b = hex2Input.value.trim();
      hex2Input.value = a;
      try { applyColor(P.parseColor(b)); } catch (e) { updateContrast(); }
    }
    function updateContrast() {
      if (!contrastDemo) return;
      let c2; try { c2 = P.parseColor(hex2Input.value); } catch (e) { contrastLbl.textContent = 'Второй цвет не распознан. Пример: #0B0F1A или white.'; return; }
      const hx2 = P.rgbToHex(c2); hex2Input.value = hx2;
      const ratio = P.contrastRatio(rgb, c2);
      contrastDemo.style.background = P.rgbToHex(rgb); contrastDemo.style.color = hx2;
      let verdict, col;
      if (ratio >= 7) { verdict = 'AAA ✓ отлично читается'; col = 'var(--good)'; }
      else if (ratio >= 4.5) { verdict = 'AA ✓ читается хорошо'; col = 'var(--good)'; }
      else if (ratio >= 3) { verdict = 'AA для крупного текста ✓, для мелкого мало'; col = 'var(--warn)'; }
      else { verdict = '✕ плохо читается — увеличь контраст'; col = 'var(--err)'; }
      contrastLbl.innerHTML = `Контраст <b style="color:${col}">${ratio.toFixed(2)} : 1</b> · ${verdict}<br>Порог WCAG AA — 4.5 : 1, AAA — 7 : 1.`;
    }
    async function pickPaletteImage() {
      const f = await UI.pickFile('image/*'); if (!f) return;
      try {
        const img = await UI.loadImageFile(f);
        lastPaletteImg = img; palFileLbl.textContent = f.name + ' · ' + img.width + '×' + img.height;
        updatePaletteFromImage(); UI.setStatus('Палитра из картинки: ' + f.name, 'good');
      } catch (e) { UI.toast('Не удалось открыть: ' + e.message, 'err'); }
    }
    function updatePaletteFromImage() {
      if (!lastPaletteImg) return;
      UI.clear(palRow);
      const n = Math.max(3, Math.min(16, parseInt(palCount.value, 10) || 8));
      let hexes = []; try { hexes = P.extractPalette(lastPaletteImg, n); } catch (e) { toastErr(e); return; }
      palLbl.textContent = hexes.join('  ') || '—';
      for (const hx of hexes) {
        const c = P.parseColor(hx), tc = P.readableTextColor(c);
        palRow.appendChild(h('button', { class: 'swatch', style: { width: '58px', height: '46px', background: hx, color: tc }, title: hx, onclick: () => UI.copyText(hx, hx + ' скопирован') }, 'Aa'));
      }
    }
    function toastErr(e) { UI.toast(String(e && e.message || e), 'err'); }

    // ====================================================================== //
    //  Текст-утилиты
    // ====================================================================== //
    let ttIn, ttOut, ttStatus;
    function buildTextUtils() {
      ttIn = h('textarea', { class: 'editor', placeholder: 'Входные данные: текст, Base64, URL, JSON…', style: { height: '330px', whiteSpace: 'pre-wrap' } });
      ttOut = h('textarea', { class: 'editor', placeholder: 'Результат…', style: { height: '330px', whiteSpace: 'pre-wrap' } });
      ttStatus = h('div', { class: 'stats-line' }, 'Base64 и URL работают с UTF-8; JSON проверяется с указанием строки и колонки ошибки; хеши — MD5, SHA-1, SHA-256, SHA-512.');
      const btns = [['Base64 →', () => runTool('b64e')], ['← Base64', () => runTool('b64d')], ['URL →', () => runTool('urle')], ['← URL', () => runTool('urld')],
        ['Хеши MD5/SHA', () => runTool('hash')], ['JSON формат', () => runTool('json_pretty')], ['JSON мин', () => runTool('json_min')], ['JSON проверить', () => runTool('json_check')]];
      return h('div', {},
        h('div', { class: 'toolbar' }, btns.map(([l, fn]) => h('button', { class: 'btn small', onclick: fn }, l))),
        h('div', { class: 'text-areas' },
          h('div', { class: 'col' }, h('h3', { style: { margin: 0 } }, 'Входные данные'), ttIn),
          h('div', { class: 'col' },
            h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, 'Результат'),
              h('div', { class: 'row' },
                h('button', { class: 'btn small', onclick: () => { if (ttOut.value) ttIn.value = ttOut.value; } }, '→ Во вход'),
                h('button', { class: 'btn small', onclick: () => UI.copyText(ttOut.value, 'Результат скопирован') }, 'Скопировать'))),
            ttOut)),
        ttStatus);
    }
    async function runTool(op) {
      const src = ttIn.value; let out = '', info = '';
      try {
        if (op === 'b64e') { out = T.b64Encode(src); info = `Base64: ${src.length} → ${out.length} символов`; }
        else if (op === 'b64d') { out = T.b64Decode(src); info = 'Base64 декодирован: ' + out.length + ' символов'; }
        else if (op === 'urle') { out = T.urlEncode(src); info = `URL-кодирование: ${src.length} → ${out.length} символов`; }
        else if (op === 'urld') { out = T.urlDecode(src); info = 'URL-декодирование выполнено'; }
        else if (op === 'hash') {
          ttStatus.textContent = 'Считаю хеши…'; ttStatus.style.color = 'var(--warn)';
          const h = await T.hashText(src);
          out = Object.keys(h).map(k => k.toUpperCase().padEnd(7) + ' ' + h[k]).join('\n'); info = 'Хеши посчитаны (UTF-8)';
        }
        else if (op === 'json_pretty') { out = T.jsonPretty(src, 2); info = 'JSON отформатирован: ' + out.length + ' символов'; }
        else if (op === 'json_min') { out = T.jsonMinify(src); info = 'JSON сжат: ' + out.length + ' символов'; }
        else if (op === 'json_check') { out = T.jsonPretty(src, 2); info = 'JSON корректен ✓ (показан отформатированный вариант)'; }
      } catch (e) { ttStatus.textContent = '⚠ ' + e.message; ttStatus.style.color = 'var(--err)'; UI.setStatus('Ошибка: ' + e.message, 'err'); if (op === 'hash') UI.toast(e.message, 'err'); return; }
      ttOut.value = out; ttStatus.textContent = info; ttStatus.style.color = 'var(--good)'; UI.setStatus(info, 'good');
    }

    // ====================================================================== //
    //  Генератор
    // ====================================================================== //
    function buildGenerator() {
      const pwLen = h('input', { type: 'number', min: 6, max: 128, value: 20, style: { width: '84px' } });
      const cbDigits = h('input', { type: 'checkbox', checked: true }), cbSymbols = h('input', { type: 'checkbox', checked: true }), cbUpper = h('input', { type: 'checkbox', checked: true });
      const pwOut = h('textarea', { class: 'editor', readonly: true, style: { height: '160px', minHeight: '120px', fontFamily: 'var(--mono)' } });
      const pwStrength = h('div', { class: 'hint', style: { marginTop: '8px', minHeight: '34px' } }, '');
      genPasswords = function () {
        const len = Math.max(4, Math.min(256, parseInt(pwLen.value, 10) || 20));
        const pws = []; for (let i = 0; i < 5; i++) pws.push(T.generatePassword(len, { digits: cbDigits.checked, symbols: cbSymbols.checked, upper: cbUpper.checked }));
        pwOut.value = pws.join('\n');
        const st = T.passwordStrength(pws[0]);
        const alphabet = 26 + (cbUpper.checked ? 26 : 0) + (cbDigits.checked ? 10 : 0) + (cbSymbols.checked ? 25 : 0);
        const colors = ['var(--err)', 'var(--warn)', 'var(--warn)', 'var(--good)', 'var(--good)'];
        pwStrength.innerHTML = `<span style="color:${colors[st.score]}">Надёжность: ${'●'.repeat(st.score + 1)}${'○'.repeat(4 - st.score)} ${st.label}</span><br>Длина: ${len} · алфавит: ${alphabet} символов`;
        UI.setStatus(`Сгенерировано 5 паролей по ${len} символов (${st.label})`, 'good');
      };
      const pwCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Пароли'),
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Длина'), pwLen, UI.check('Цифры', cbDigits), UI.check('Символы', cbSymbols), UI.check('Заглавные', cbUpper)),
        h('div', { class: 'row', style: { marginTop: '10px' } },
          h('button', { class: 'btn primary small', onclick: () => genPasswords() }, 'Сгенерировать пароли'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(pwOut.value, 'Скопировано') }, 'Скопировать')),
        h('div', { style: { marginTop: '8px' } }, pwOut), pwStrength);

      const genOut = h('textarea', { class: 'editor', readonly: true, style: { height: '160px', minHeight: '120px', whiteSpace: 'pre-wrap' } });
      const genInfo = h('div', { class: 'hint', style: { marginTop: '8px' } }, 'UUID v4 — криптостойкий (crypto.randomUUID); имена собираются из прилагательных и существительных.');
      genUuids = function () { genOut.value = Array.from({ length: 5 }, () => T.newUuid()).join('\n'); genInfo.textContent = 'UUID v4 сгенерированы. Нажми «Скопировать», чтобы забрать все.'; UI.setStatus('Сгенерировано 5 UUID v4', 'good'); };
      genNames = function () { genOut.value = TG.randomNames(12).join('\n'); genInfo.textContent = '12 случайных имён для моделей, проектов или персонажей.'; UI.setStatus('Сгенерировано 12 имён', 'good'); };
      const idsCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'UUID и имена'),
        h('div', { class: 'row' },
          h('button', { class: 'btn small', onclick: () => genUuids() }, '5 UUID'),
          h('button', { class: 'btn small', onclick: () => genNames() }, '12 имён для моделей'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(genOut.value, 'Скопировано') }, 'Скопировать')),
        h('div', { style: { marginTop: '8px' } }, genOut), genInfo);

      const numIn = h('input', { type: 'text', value: '255', class: 'mono', style: { maxWidth: '220px' } });
      const numOut = h('div', { class: 'out-box mono', style: { marginTop: '10px', minHeight: 'auto' } });
      function convert() {
        try {
          const v = T.parseIntAuto(numIn.value), b = T.numberBases(v);
          numOut.style.color = ''; numOut.textContent = `DEC  ${b.DEC}\nHEX  ${b.HEX}   (0x${b.HEX})\nBIN  ${b.BIN}\nOCT  ${b.OCT}   (0o${b.OCT})`;
        } catch (e) { numOut.style.color = 'var(--err)'; numOut.textContent = '⚠ ' + e.message; }
      }
      numIn.addEventListener('input', convert);
      numIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') convert(); });
      const numCard = h('div', { class: 'card', style: { gridColumn: '1 / -1' } },
        h('div', { class: 'card-title' }, 'Системы счисления'),
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Число'), numIn,
          h('button', { class: 'btn small', onclick: convert }, 'Перевести'),
          h('button', { class: 'btn small', onclick: () => { numIn.value = String(Math.floor(Math.random() * 100000)); convert(); } }, 'Случайное'),
          h('span', { class: 'small muted' }, 'понимает 0x…, 0b…, 0o… и десятичное')),
        numOut);
      convert(); genPasswords();
      return h('div', { class: 'grid2' }, pwCard, idsCard, numCard);
    }
    let genPasswords = () => {}, genUuids = () => {}, genNames = () => {};

    // ---------------- сборка ----------------
    mount.appendChild(tabBar); mount.appendChild(tabContent);
    NS.ViewActions.randomColor = () => { if (activeTab !== 'color') select('color'); randomColor(); };
    NS.ViewActions.genPasswords = () => { if (activeTab !== 'gen') select('gen'); genPasswords(); };
    NS.ViewActions.genNames = () => { if (activeTab !== 'gen') select('gen'); genNames(); };
    select('color');
    UI.setStatus('Кухня инструментов готова', 'info');
  };
})(typeof window !== 'undefined' ? window : globalThis);
