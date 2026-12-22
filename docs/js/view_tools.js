/* NEPHRO HUB — Кухня инструментов (браузер): цвет, утилиты, генератор. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const P = NS.Palette, T = NS.Tools, TG = NS.TextGen, IL = NS.ImgLab, E = NS.Extras;

  NS.Views.tools = function (mount) {
    let activeTab = 'color';
    let tabCleanup = null;
    const tabContent = h('div', {});
    const tabs = [['color', 'Цвет'], ['text', 'Кодировки и JSON'], ['gen', 'Генератор'], ['random', 'Случайное'],
      ['dates', 'Даты и время'], ['units', 'Единицы'], ['jwt', 'JWT и URL'], ['qr', 'QR-код'],
      ['ciphers', 'Шифры и коды'], ['timer', 'Таймер'], ['style', 'Стиль текста'], ['notes', 'Блокнот']];
    const tabBar = h('div', { class: 'tabs' }, tabs.map(([k, l]) => h('button', { class: 'tab', dataset: { tab: k }, onclick: () => select(k) }, l)));
    function select(k) {
      if (tabCleanup) { try { tabCleanup(); } catch (e) { /* ignore */ } tabCleanup = null; }
      activeTab = k;
      UI.$$('.tab', tabBar).forEach(b => b.classList.toggle('active', b.dataset.tab === k));
      UI.clear(tabContent);
      if (k === 'color') tabContent.appendChild(buildColor());
      else if (k === 'text') tabContent.appendChild(buildTextUtils());
      else if (k === 'gen') tabContent.appendChild(buildGenerator());
      else if (k === 'random') tabContent.appendChild(buildRandom());
      else if (k === 'dates') tabContent.appendChild(buildDates());
      else if (k === 'units') tabContent.appendChild(buildUnits());
      else if (k === 'jwt') tabContent.appendChild(buildJwtUrl());
      else if (k === 'qr') tabContent.appendChild(buildQr());
      else if (k === 'ciphers') tabContent.appendChild(buildCiphers());
      else if (k === 'timer') tabContent.appendChild(buildTimer());
      else if (k === 'style') tabContent.appendChild(buildTextStyle());
      else tabContent.appendChild(buildNotes());
    }
    UI.onCleanup(() => { if (tabCleanup) { try { tabCleanup(); } catch (e) { /* ignore */ } tabCleanup = null; } });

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
      ttStatus = h('div', { class: 'stats-line' }, 'Base64, URL, HEX и двоичный код работают с UTF-8; JSON проверяется с указанием строки и колонки ошибки; хеши — MD5, SHA-1, SHA-256, SHA-512.');
      const btns = [['Base64 →', () => runTool('b64e')], ['← Base64', () => runTool('b64d')], ['URL →', () => runTool('urle')], ['← URL', () => runTool('urld')],
        ['HEX →', () => runTool('hexe')], ['← HEX', () => runTool('hexd')], ['Двоичный →', () => runTool('bine')], ['← Двоичный', () => runTool('bind')],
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
        else if (op === 'hexe') { out = E.textToHex(src); info = `Текст → HEX: ${T.utf8Encode(src).length} байт`; }
        else if (op === 'hexd') { out = E.hexToText(src); info = 'HEX → текст: ' + out.length + ' символов'; }
        else if (op === 'bine') { out = E.textToBinary(src); info = `Текст → двоичный код: ${T.utf8Encode(src).length} байт`; }
        else if (op === 'bind') { out = E.binaryToText(src); info = 'Двоичный код → текст: ' + out.length + ' символов'; }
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

    // ====================================================================== //
    //  Случайное
    // ====================================================================== //
    function buildRandom() {
      const numCount = h('input', { type: 'number', min: 1, max: 1000, value: 5, style: { width: '80px' } });
      const numMin = h('input', { type: 'number', value: 1, style: { width: '90px' } });
      const numMax = h('input', { type: 'number', value: 100, style: { width: '90px' } });
      const numUnique = h('input', { type: 'checkbox', checked: true });
      const numOut = h('textarea', { class: 'editor', readOnly: true, style: { height: '110px', minHeight: '80px', fontFamily: 'var(--mono)' } });
      const numInfo = h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Криптостойкий выбор через crypto.getRandomValues.');
      function genNumbers() {
        try {
          const vals = E.randomNumbers(numCount.value, numMin.value, numMax.value, numUnique.checked);
          numOut.value = vals.join(', ');
          numInfo.textContent = `Сгенерировано ${vals.length} чисел в диапазоне ${Math.ceil(Number(numMin.value))}…${Math.floor(Number(numMax.value))}${numUnique.checked ? ' (без повторов)' : ''}.`;
          UI.setStatus('Случайные числа готовы', 'good');
        } catch (e) { numInfo.textContent = '⚠ ' + e.message; numInfo.style.color = 'var(--err)'; }
      }
      const numbersCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Случайные числа'),
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Сколько'), numCount, h('span', { class: 'small muted' }, 'от'), numMin,
          h('span', { class: 'small muted' }, 'до'), numMax, UI.check('Без повторов', numUnique)),
        h('div', { class: 'row', style: { marginTop: '10px' } },
          h('button', { class: 'btn primary small', onclick: genNumbers }, 'Сгенерировать'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(numOut.value, 'Числа скопированы') }, 'Скопировать')),
        h('div', { style: { marginTop: '8px' } }, numOut), numInfo);

      const diceCount = h('input', { type: 'number', min: 1, max: 50, value: 2, style: { width: '70px' } });
      const diceSides = h('input', { type: 'number', min: 2, max: 1000, value: 6, style: { width: '80px' } });
      const diceOut = h('div', { class: 'out-box mono', style: { marginTop: '10px', minHeight: '64px', fontSize: '16px' } });
      const diceInfo = h('div', { class: 'hint', style: { marginTop: '6px' } }, '');
      function rollDice() {
        const vals = E.rollDice(diceCount.value, diceSides.value);
        const sum = vals.reduce((a, b) => a + b, 0);
        diceOut.textContent = vals.join(' + ') + ' = ' + sum;
        diceInfo.textContent = `Брошено кубиков: ${vals.length}, сумма: ${sum}.`;
        UI.setStatus('Кубики брошены: ' + sum, 'good');
      }
      const diceCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Кубики'),
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Кубиков'), diceCount,
          h('span', { class: 'small muted' }, 'граней'), diceSides,
          h('button', { class: 'btn primary small', onclick: rollDice }, 'Бросить')),
        diceOut, diceInfo);

      const shufIn = h('textarea', { class: 'editor', placeholder: 'По одному элементу на строку:\nяблоко\nбанан\nвишня\n…', style: { height: '140px', minHeight: '100px', whiteSpace: 'pre-wrap' } });
      const shufOut = h('textarea', { class: 'editor', readOnly: true, style: { height: '140px', minHeight: '100px', whiteSpace: 'pre-wrap' } });
      function shuffleLines() {
        const items = shufIn.value.split(/\r?\n/).filter(x => x.trim() !== '');
        if (items.length < 2) { UI.toast('Введите минимум две строки', 'warn'); return; }
        shufOut.value = E.shuffleArray(items).join('\n');
        UI.setStatus('Список перемешан: ' + items.length + ' строк', 'good');
      }
      const shuffleCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Перемешать список'),
        h('div', { class: 'text-areas' },
          h('div', { class: 'col' }, h('span', { class: 'small muted' }, 'Исходный список'), shufIn),
          h('div', { class: 'col' }, h('span', { class: 'small muted' }, 'Перемешанный'), shufOut)),
        h('div', { class: 'row', style: { marginTop: '10px' } },
          h('button', { class: 'btn primary small', onclick: shuffleLines }, 'Перемешать'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(shufOut.value, 'Список скопирован') }, 'Скопировать')));

      const pickIn = h('textarea', { class: 'editor', placeholder: 'Список вариантов — по одному на строку…', style: { height: '140px', minHeight: '100px', whiteSpace: 'pre-wrap' } });
      const pickCount = h('input', { type: 'number', min: 1, max: 1000, value: 1, style: { width: '74px' } });
      const pickUnique = h('input', { type: 'checkbox', checked: true });
      const pickOut = h('textarea', { class: 'editor', readOnly: true, style: { height: '110px', minHeight: '80px', whiteSpace: 'pre-wrap' } });
      function pickItems() {
        try {
          const items = pickIn.value.split(/\r?\n/).filter(x => x.trim() !== '');
          const picked = E.pickFromList(items, pickCount.value, pickUnique.checked);
          pickOut.value = picked.join('\n');
          UI.setStatus('Выбрано элементов: ' + picked.length, 'good');
        } catch (e) { UI.toast(e.message, 'err'); }
      }
      const pickCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Выбрать из списка'),
        pickIn,
        h('div', { class: 'row', style: { marginTop: '10px' } }, h('span', { class: 'small muted' }, 'Сколько'), pickCount,
          UI.check('Без повторов', pickUnique),
          h('button', { class: 'btn primary small', onclick: pickItems }, 'Выбрать')),
        h('div', { style: { marginTop: '8px' } }, pickOut));

      genNumbers(); rollDice();
      NS.ViewActions.randomNumbers = () => { if (activeTab !== 'random') select('random'); genNumbers(); };
      return h('div', { class: 'grid2' }, numbersCard, diceCard, shuffleCard, pickCard);
    }

    // ====================================================================== //
    //  Даты и время
    // ====================================================================== //
    function buildDates() {
      const dtIn = h('input', { type: 'text', value: new Date().toISOString(), class: 'mono', placeholder: '1766400000, 2026-12-22T18:30, 22.12.2026 18:30' });
      const dtOut = h('div', { class: 'out-box mono small', style: { minHeight: 'auto', marginTop: '10px', whiteSpace: 'pre-wrap' } });
      const dtInfo = h('div', { class: 'hint', style: { marginTop: '6px' } }, '');
      let lastDate = null;
      function parseDate() {
        try {
          const d = E.parseDateTimeInput(dtIn.value);
          lastDate = d;
          const info = E.dateInfo(d);
          dtOut.style.color = '';
          dtOut.textContent =
            `ISO        ${info.iso}\n` +
            `Unix (с)   ${info.unixSec}\n` +
            `Unix (мс)  ${info.unixMs}\n` +
            `Локально   ${info.local} (${info.tz})\n` +
            `UTC        ${info.utc}\n` +
            `День       ${info.weekday}\n` +
            `Прописью   ${info.dateLong}`;
          dtInfo.textContent = 'Можно вводить Unix-секунды/миллисекунды, ISO 8601, ДД.ММ.ГГГГ ЧЧ:ММ или любую дату, понятную браузеру.';
          dtInfo.style.color = 'var(--muted)';
        } catch (e) {
          lastDate = null;
          dtOut.style.color = 'var(--err)';
          dtOut.textContent = '⚠ ' + e.message;
        }
      }
      dtIn.addEventListener('input', parseDate);
      dtIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') parseDate(); });
      const dateCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Timestamp ⇄ дата'),
        h('div', { class: 'row' }, dtIn,
          h('button', { class: 'btn small', onclick: () => { dtIn.value = new Date().toISOString(); parseDate(); } }, 'Сейчас'),
          h('button', { class: 'btn small primary', onclick: parseDate }, 'Разобрать')),
        dtOut, dtInfo,
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn small', onclick: () => { if (lastDate) UI.copyText(E.dateInfo(lastDate).iso, 'ISO скопирован'); } }, 'Скопировать ISO'),
          h('button', { class: 'btn small', onclick: () => { if (lastDate) UI.copyText(String(E.dateInfo(lastDate).unixSec), 'Unix-время скопировано'); } }, 'Скопировать Unix')));

      const now = new Date();
      const diffA = h('input', { type: 'text', value: now.toISOString(), class: 'mono' });
      const diffB = h('input', { type: 'text', value: new Date(now.getTime() + 86400000).toISOString(), class: 'mono' });
      const diffOut = h('div', { class: 'out-box mono', style: { minHeight: 'auto', marginTop: '10px', fontSize: '15px' } });
      const diffInfo = h('div', { class: 'hint', style: { marginTop: '6px' } }, '');
      function calcDiff() {
        try {
          const a = E.parseDateTimeInput(diffA.value), b = E.parseDateTimeInput(diffB.value);
          const info = E.dateDiffInfo(a, b);
          diffOut.style.color = '';
          diffOut.textContent = info.text;
          diffInfo.textContent = `Всего: ${info.negative ? '−' : ''}${Math.abs(info.days)} дн. ${info.hours} ч. ${info.minutes} мин. ${info.seconds} с. · ` +
            `миллисекунд: ${Math.abs(info.ms).toLocaleString('ru-RU')}`;
          diffInfo.style.color = 'var(--muted)';
        } catch (e) {
          diffOut.style.color = 'var(--err)';
          diffOut.textContent = '⚠ ' + e.message;
        }
      }
      diffA.addEventListener('input', calcDiff); diffB.addEventListener('input', calcDiff);
      const diffCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Разница между датами'),
        h('label', { class: 'field' }, h('span', {}, 'Дата A'), diffA),
        h('label', { class: 'field', style: { marginTop: '8px' } }, h('span', {}, 'Дата B'), diffB),
        diffOut, diffInfo);

      parseDate(); calcDiff();
      return h('div', { class: 'grid2' }, dateCard, diffCard);
    }

    // ====================================================================== //
    //  Единицы измерения
    // ====================================================================== //
    function buildUnits() {
      const catSel = h('select', {});
      for (const [key, cat] of Object.entries(E.UNIT_CATEGORIES)) catSel.appendChild(h('option', { value: key }, cat.label));
      const valIn = h('input', { type: 'text', value: '1', class: 'mono', style: { fontSize: '18px', padding: '10px 12px' } });
      const fromSel = h('select', {});
      const toSel = h('select', {});
      const resultEl = h('div', { class: 'unit-result' }, '');
      const allOut = h('div', { class: 'out-box mono small', style: { marginTop: '12px', minHeight: 'auto', whiteSpace: 'pre-wrap' } });
      const unitInfo = h('div', { class: 'hint', style: { marginTop: '8px' } }, 'Температура переводится по формулам, остальные величины — через коэффициенты к базовой единице.');

      function fillUnits(reset) {
        const cat = E.UNIT_CATEGORIES[catSel.value];
        const keys = Object.keys(cat.units);
        UI.clear(fromSel); UI.clear(toSel);
        for (const k of keys) {
          fromSel.appendChild(h('option', { value: k }, cat.units[k][0] + ' (' + k + ')'));
          toSel.appendChild(h('option', { value: k }, cat.units[k][0] + ' (' + k + ')'));
        }
        if (reset) {
          fromSel.value = keys[0];
          toSel.value = keys[Math.min(1, keys.length - 1)];
        }
      }
      function convertUnits() {
        const cat = E.UNIT_CATEGORIES[catSel.value];
        try {
          const v = Number(String(valIn.value).replace(',', '.'));
          if (!isFinite(v)) throw new Error('Введите число');
          const out = E.convertUnits(catSel.value, valIn.value, fromSel.value, toSel.value);
          resultEl.style.color = '';
          resultEl.textContent = `${E.formatNumber(v, 6)} ${fromSel.value} = ${E.formatNumber(out, 6)} ${toSel.value}`;
          const lines = [];
          for (const [k, info] of Object.entries(cat.units)) {
            const converted = E.convertUnits(catSel.value, valIn.value, fromSel.value, k);
            lines.push((info[0] + ':').padEnd(30, ' ') + E.formatNumber(converted, 6) + ' ' + k);
          }
          allOut.textContent = lines.join('\n');
        } catch (e) {
          resultEl.style.color = 'var(--err)';
          resultEl.textContent = '⚠ ' + e.message;
          allOut.textContent = '';
        }
      }
      catSel.addEventListener('change', () => { fillUnits(true); convertUnits(); });
      [valIn, fromSel, toSel].forEach(el => { el.addEventListener('input', convertUnits); el.addEventListener('change', convertUnits); });

      const swap = h('button', { class: 'btn small', title: 'Поменять единицы местами', onclick: () => {
        const a = fromSel.value, b = toSel.value;
        fromSel.value = b; toSel.value = a; convertUnits();
      } }, '⇄');
      fillUnits(true);
      const unitsCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Конвертер единиц'),
        h('div', { class: 'params-grid' },
          h('label', { class: 'field' }, h('span', {}, 'Категория'), catSel),
          h('label', { class: 'field' }, h('span', {}, 'Значение'), valIn)),
        h('div', { class: 'row', style: { marginTop: '12px', flexWrap: 'nowrap' } },
          h('label', { class: 'field grow' }, h('span', {}, 'Из'), fromSel), swap,
          h('label', { class: 'field grow' }, h('span', {}, 'В'), toSel)),
        resultEl, allOut, unitInfo);
      convertUnits();
      return h('div', {}, unitsCard);
    }

    // ====================================================================== //
    //  JWT, URL, HEX / двоичный код
    // ====================================================================== //
    function buildJwtUrl() {
      const SAMPLE_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
      const jwtIn = h('textarea', { class: 'editor', placeholder: 'Вставьте JWT (header.payload.signature)…', style: { height: '110px', minHeight: '90px', whiteSpace: 'pre-wrap' } });
      jwtIn.value = SAMPLE_JWT;
      const jwtOut = h('div', { class: 'out-box mono small', style: { marginTop: '10px', minHeight: 'auto', whiteSpace: 'pre-wrap' } });
      const jwtStatus = h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Подпись не проверяется: для этого нужен секрет или публичный ключ.');
      function decodeJwt() {
        try {
          const info = E.decodeJwt(jwtIn.value);
          const lines = ['HEADER', JSON.stringify(info.header, null, 2), '', 'PAYLOAD', JSON.stringify(info.payload, null, 2), ''];
          lines.push('Подпись: ' + (info.hasSignature ? 'есть (не проверяется)' : 'отсутствует'));
          if (info.issuedAt) lines.push('Выдан (iat): ' + info.issuedAt);
          if (info.notBefore) lines.push('Действует с (nbf): ' + info.notBefore + (info.notYetValid ? ' — ещё не действует' : ''));
          if (info.expiresAt) lines.push('Истекает (exp): ' + info.expiresAt + (info.expired ? ' — СРОК ИСТЁК' : ' — действителен'));
          jwtOut.style.color = info.expired ? 'var(--warn)' : '';
          jwtOut.textContent = lines.join('\n');
          jwtStatus.textContent = info.expired ? '⚠ Токен просрочен.' : '✓ JWT разобран. Подпись не проверяется.';
          jwtStatus.style.color = info.expired ? 'var(--warn)' : 'var(--good)';
        } catch (e) {
          jwtOut.style.color = 'var(--err)';
          jwtOut.textContent = '⚠ ' + e.message;
          jwtStatus.textContent = 'Подпись не проверяется: для этого нужен секрет или публичный ключ.';
          jwtStatus.style.color = 'var(--muted)';
        }
      }
      jwtIn.addEventListener('input', decodeJwt);
      const jwtCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'JWT-декодер'),
        jwtIn,
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn primary small', onclick: decodeJwt }, 'Разобрать'),
          h('button', { class: 'btn small', onclick: () => { jwtIn.value = SAMPLE_JWT; decodeJwt(); } }, 'Пример'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(jwtIn.value, 'JWT скопирован') }, 'Скопировать')),
        jwtOut, jwtStatus);

      const urlIn = h('input', { type: 'text', value: 'https://nephro.rb-o.ru/api/catalog.json?x=1&lang=ru#top', class: 'mono', placeholder: 'https://example.com/path?a=1&b=2' });
      const urlOut = h('div', { class: 'out-box mono small', style: { minHeight: 'auto', marginTop: '10px', whiteSpace: 'pre-wrap' } });
      const urlParams = h('div', { style: { marginTop: '10px', display: 'grid', gap: '6px' } });
      function parseUrl() {
        try {
          const info = E.parseUrlInfo(urlIn.value);
          urlOut.style.color = '';
          urlOut.textContent =
            `Протокол   ${info.protocol}\nХост       ${info.host}\nИмя хоста  ${info.hostname}\nПорт       ${info.port}\n` +
            `Путь       ${info.pathname}\nЯкорь      ${info.hash || '—'}\nПараметров ${info.params.length}`;
          UI.clear(urlParams);
          if (!info.params.length) urlParams.appendChild(h('div', { class: 'hint' }, 'GET-параметров нет.'));
          for (const [k, v] of info.params) {
            urlParams.appendChild(h('div', { class: 'url-param' },
              h('span', { class: 'cyan mono' }, k), h('span', { class: 'muted' }, '='), h('span', { class: 'mono' }, v),
              h('button', { class: 'btn small ghost', style: { marginLeft: 'auto' }, onclick: () => UI.copyText(k + '=' + v, 'Параметр скопирован') }, 'Копировать')));
          }
        } catch (e) {
          urlOut.style.color = 'var(--err)';
          urlOut.textContent = '⚠ ' + e.message;
          UI.clear(urlParams);
        }
      }
      urlIn.addEventListener('input', parseUrl);
      const urlCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Разбор URL'),
        urlIn, urlOut, urlParams,
        h('div', { class: 'row', style: { marginTop: '10px' } },
          h('button', { class: 'btn small', onclick: parseUrl }, 'Разобрать'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(urlOut.textContent, 'Разбор скопирован') }, 'Скопировать разбор')));

      const hexIn = h('textarea', { class: 'editor', placeholder: 'Текст, HEX (68 65 6c 6c 6f) или двоичный код (01001000 01100101 …)', style: { height: '170px', minHeight: '130px', whiteSpace: 'pre-wrap' } });
      const hexOut = h('textarea', { class: 'editor', readOnly: true, placeholder: 'Результат…', style: { height: '170px', minHeight: '130px', whiteSpace: 'pre-wrap' } });
      const hexStatus = h('div', { class: 'stats-line' }, 'Работает с UTF-8: русские буквы и эмодзи кодируются в несколько байт.');
      function runHex(op) {
        const src = hexIn.value;
        try {
          let out = '', info = '';
          if (op === 'hexe') { out = E.textToHex(src); info = `Текст → HEX: ${T.utf8Encode(src).length} байт`; }
          else if (op === 'hexd') { out = E.hexToText(src); info = 'HEX → текст: ' + out.length + ' символов'; }
          else if (op === 'bine') { out = E.textToBinary(src); info = `Текст → двоичный код: ${T.utf8Encode(src).length} байт`; }
          else if (op === 'bind') { out = E.binaryToText(src); info = 'Двоичный код → текст: ' + out.length + ' символов'; }
          hexOut.value = out;
          hexStatus.textContent = info; hexStatus.style.color = 'var(--good)';
          UI.setStatus(info, 'good');
        } catch (e) {
          hexStatus.textContent = '⚠ ' + e.message; hexStatus.style.color = 'var(--err)';
          UI.toast(e.message, 'err');
        }
      }
      const hexCard = h('div', { class: 'card', style: { marginTop: '16px' } },
        h('div', { class: 'card-title' }, 'Текст ⇄ HEX и двоичный код'),
        h('div', { class: 'toolbar' },
          h('button', { class: 'btn small', onclick: () => runHex('hexe') }, 'Текст → HEX'),
          h('button', { class: 'btn small', onclick: () => runHex('bine') }, 'Текст → двоичный'),
          h('button', { class: 'btn small', onclick: () => runHex('hexd') }, 'HEX → текст'),
          h('button', { class: 'btn small', onclick: () => runHex('bind') }, 'Двоичный → текст'),
          h('button', { class: 'btn small', onclick: () => { if (hexOut.value) hexIn.value = hexOut.value; } }, '→ Во вход'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(hexOut.value, 'Результат скопирован') }, 'Скопировать')),
        h('div', { class: 'text-areas' },
          h('div', { class: 'col' }, h('h3', { style: { margin: 0 } }, 'Вход'), hexIn),
          h('div', { class: 'col' }, h('h3', { style: { margin: 0 } }, 'Результат'), hexOut)),
        hexStatus);

      decodeJwt(); parseUrl();
      return h('div', {}, h('div', { class: 'grid2' }, jwtCard, urlCard), hexCard);
    }

    // ====================================================================== //
    //  QR-код
    // ====================================================================== //
    function buildQr() {
      const qrIn = h('textarea', { class: 'editor', style: { height: '100px', minHeight: '80px', whiteSpace: 'pre-wrap' } }, 'https://nephro.rb-o.ru/');
      const qrSize = h('select', { style: { width: 'auto' } }, [['200', '200×200'], ['300', '300×300'], ['400', '400×400'], ['600', '600×600']].map(([v, l]) => h('option', { value: v, selected: v === '300' }, l)));
      const qrImg = h('img', { alt: 'QR-код', style: { display: 'block', width: '280px', maxWidth: '100%', height: 'auto', borderRadius: '10px' } });
      const qrBox = h('div', { class: 'qr-box' }, qrImg);
      const qrUrlBox = h('div', { class: 'out-box mono small', style: { minHeight: 'auto', marginTop: '10px', whiteSpace: 'pre-wrap', wordBreak: 'break-all' } });
      const qrInfo = h('div', { class: 'hint', style: { marginTop: '8px' } }, '');
      const qrLink = h('a', { class: 'btn small ghost', href: '#', target: '_blank', rel: 'noopener' }, 'Открыть PNG');
      let currentUrl = '';
      function updateQr() {
        const text = qrIn.value.trim();
        if (!text) { qrInfo.textContent = 'Введите текст или ссылку для QR-кода.'; qrInfo.style.color = 'var(--warn)'; return; }
        if (text.length > 1500) { qrInfo.textContent = '⚠ Слишком длинный текст для QR: максимум ~1500 символов.'; qrInfo.style.color = 'var(--err)'; return; }
        currentUrl = E.qrUrl(text, qrSize.value);
        qrImg.src = currentUrl;
        qrLink.href = currentUrl;
        qrUrlBox.textContent = currentUrl;
        qrInfo.textContent = 'QR-код сгенерирован. Наведите камеру телефона, чтобы открыть ссылку или прочитать текст.';
        qrInfo.style.color = 'var(--muted)';
        UI.setStatus('QR-код обновлён', 'good');
      }
      qrImg.addEventListener('error', () => { qrInfo.textContent = '⚠ Не удалось загрузить QR-код — проверьте интернет-соединение.'; qrInfo.style.color = 'var(--err)'; });
      async function downloadQr() {
        if (!currentUrl) updateQr();
        if (!currentUrl) return;
        try {
          const res = await fetch(currentUrl);
          if (!res.ok) throw new Error('сервис вернул ' + res.status);
          const blob = await res.blob();
          UI.download('qrcode.png', blob, 'image/png');
          UI.setStatus('QR-код сохранён в PNG', 'good');
        } catch (e) {
          window.open(currentUrl, '_blank', 'noopener');
          UI.toast('Не удалось скачать напрямую — открыл QR в новой вкладке', 'warn');
        }
      }
      const qrCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'QR-код'),
        h('div', { class: 'grid2' },
          h('div', {},
            h('label', { class: 'field' }, h('span', {}, 'Текст или ссылка'), qrIn),
            h('div', { class: 'row', style: { marginTop: '10px' } },
              h('span', { class: 'small muted' }, 'Размер'), qrSize,
              h('button', { class: 'btn primary small', onclick: updateQr }, 'Создать QR')),
            h('div', { class: 'row', style: { marginTop: '10px' } },
              h('button', { class: 'btn small', onclick: () => UI.copyText(currentUrl, 'Ссылка на QR скопирована') }, 'Скопировать ссылку'),
              h('button', { class: 'btn small cyan', onclick: downloadQr }, 'Скачать PNG'),
              qrLink),
            qrUrlBox, qrInfo),
          qrBox),
        h('div', { class: 'hint', style: { marginTop: '12px' } }, 'QR-код рисует внешний сервис api.qrserver.com: текст из поля передаётся в адресе запроса к нему. Не вставляйте туда пароли и другие секреты.'));
      qrIn.addEventListener('change', updateQr);
      qrIn.addEventListener('input', UI.debounce(updateQr, 450));
      qrSize.addEventListener('change', updateQr);
      NS.ViewActions.openQr = () => { if (activeTab !== 'qr') select('qr'); };
      updateQr();
      return qrCard;
    }

    // ====================================================================== //
    //  Шифры и коды
    // ====================================================================== //
    function buildCiphers() {
      const caesarIn = h('textarea', { class: 'editor', placeholder: 'Текст для шифра Цезаря…', style: { height: '120px', minHeight: '90px', whiteSpace: 'pre-wrap' } });
      const caesarOut = h('textarea', { class: 'editor', readOnly: true, style: { height: '120px', minHeight: '90px', whiteSpace: 'pre-wrap' } });
      const shiftRange = h('input', { type: 'range', min: 0, max: 32, value: 3 });
      const shiftLbl = h('span', { class: 'mono small', style: { minWidth: '28px', textAlign: 'right' } }, '3');
      shiftRange.addEventListener('input', () => { shiftLbl.textContent = shiftRange.value; });
      function runCaesar(dir) {
        try {
          caesarOut.value = E.caesar(caesarIn.value, dir < 0 ? -Number(shiftRange.value) : Number(shiftRange.value));
          UI.setStatus(dir < 0 ? 'Текст расшифрован шифром Цезаря' : 'Текст зашифрован шифром Цезаря', 'good');
        } catch (e) { UI.toast(e.message, 'err'); }
      }
      function runRot13() { caesarOut.value = E.rot13(caesarIn.value); UI.setStatus('ROT13 применён', 'good'); }
      const caesarCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Шифр Цезаря и ROT13'),
        caesarIn,
        h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'small muted' }, 'Сдвиг'), shiftRange, shiftLbl),
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn primary small', onclick: () => runCaesar(1) }, 'Зашифровать'),
          h('button', { class: 'btn small', onclick: () => runCaesar(-1) }, 'Расшифровать'),
          h('button', { class: 'btn small', onclick: runRot13 }, 'ROT13'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(caesarOut.value, 'Результат скопирован') }, 'Скопировать')),
        h('div', { style: { marginTop: '8px' } }, caesarOut),
        h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Работает с латиницей и кириллицей, регистр и пробелы сохраняются.'));

      const morseAlpha = h('select', {}, [['lat', 'Латиница'], ['cyr', 'Русский']].map(([v, l]) => h('option', { value: v }, l)));
      const morseIn = h('textarea', { class: 'editor', placeholder: 'Текст или код Морзе (буквы разделяйте пробелом, слова — /)…', style: { height: '120px', minHeight: '90px', whiteSpace: 'pre-wrap' } });
      const morseOut = h('textarea', { class: 'editor', readOnly: true, style: { height: '120px', minHeight: '90px', whiteSpace: 'pre-wrap' } });
      function runMorse(mode) {
        try {
          morseOut.value = mode === 'enc' ? E.morseEncode(morseIn.value, morseAlpha.value) : E.morseDecode(morseIn.value, morseAlpha.value);
          UI.setStatus(mode === 'enc' ? 'Текст переведён в азбуку Морзе' : 'Код Морзе расшифрован', 'good');
        } catch (e) { UI.toast(e.message, 'err'); }
      }
      const morseCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Азбука Морзе'),
        h('div', { class: 'row', style: { marginBottom: '8px' } }, h('span', { class: 'small muted' }, 'Алфавит'), morseAlpha),
        morseIn,
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn primary small', onclick: () => runMorse('enc') }, 'В Морзе'),
          h('button', { class: 'btn small', onclick: () => runMorse('dec') }, 'Из Морзе'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(morseOut.value, 'Результат скопирован') }, 'Скопировать')),
        h('div', { style: { marginTop: '8px' } }, morseOut),
        h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Для расшифровки выберите алфавит: латиница или русский.'));

      const romanIn = h('input', { type: 'text', class: 'mono', placeholder: '2026 или MMXXVI' });
      const romanOut = h('div', { class: 'out-box mono', style: { minHeight: 'auto', marginTop: '10px', fontSize: '18px' } });
      function runRoman(mode) {
        try {
          romanOut.style.color = '';
          romanOut.textContent = mode === 'enc' ? E.romanEncode(romanIn.value) : String(E.romanDecode(romanIn.value));
          UI.setStatus(mode === 'enc' ? 'Число записано римскими цифрами' : 'Римское число переведено', 'good');
        } catch (e) { romanOut.style.color = 'var(--err)'; romanOut.textContent = '⚠ ' + e.message; }
      }
      romanIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') runRoman('enc'); });
      const romanCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Римские числа'),
        romanIn,
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn primary small', onclick: () => runRoman('enc') }, 'Число → римское'),
          h('button', { class: 'btn small', onclick: () => runRoman('dec') }, 'Римское → число'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(romanOut.textContent, 'Результат скопирован') }, 'Скопировать')),
        romanOut,
        h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Поддерживаются числа от 1 до 3999.'));

      const htmlIn = h('textarea', { class: 'editor', placeholder: 'Текст или HTML-код с сущностями…', style: { height: '120px', minHeight: '90px', whiteSpace: 'pre-wrap' } });
      const htmlOut = h('textarea', { class: 'editor', readOnly: true, style: { height: '120px', minHeight: '90px', whiteSpace: 'pre-wrap' } });
      function runHtml(mode) {
        htmlOut.value = mode === 'enc' ? E.htmlEscape(htmlIn.value) : E.htmlUnescape(htmlIn.value);
        UI.setStatus(mode === 'enc' ? 'HTML-сущности экранированы' : 'HTML-сущности раскодированы', 'good');
      }
      const htmlCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'HTML-сущности'),
        htmlIn,
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn primary small', onclick: () => runHtml('enc') }, 'Экранировать'),
          h('button', { class: 'btn small', onclick: () => runHtml('dec') }, 'Раскодировать'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(htmlOut.value, 'Результат скопирован') }, 'Скопировать')),
        h('div', { style: { marginTop: '8px' } }, htmlOut),
        h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Заменяет & < > " \' на &amp; &lt; &gt; &quot; &#39; и обратно.'));

      return h('div', { class: 'grid2' }, caesarCard, morseCard, romanCard, htmlCard);
    }

    // ====================================================================== //
    //  Таймер и секундомер
    // ====================================================================== //
    function buildTimer() {
      function fmtTime(ms, tenths) {
        ms = Math.max(0, Math.round(ms));
        const totalSec = Math.floor(ms / 1000);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        const pad = (n) => String(n).padStart(2, '0');
        const base = (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
        return tenths ? base + '.' + Math.floor((ms % 1000) / 100) : base;
      }
      function beep() {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          const ctx = new AC();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine'; osc.frequency.value = 880;
          osc.connect(gain); gain.connect(ctx.destination);
          gain.gain.setValueAtTime(0.001, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
          osc.start(); osc.stop(ctx.currentTime + 0.85);
          setTimeout(() => { try { ctx.close(); } catch (e) { /* ignore */ } }, 1300);
        } catch (e) { /* ignore */ }
      }

      // --- обратный отсчёт ---
      let cdTimer = null, cdRemain = 5 * 60 * 1000, cdEnd = 0, cdRunning = false;
      const cdDisplay = h('div', { class: 'timer-display' }, '05:00');
      const cdMin = h('input', { type: 'number', min: 1, max: 600, value: 5, style: { width: '84px' } });
      const cdBtn = h('button', { class: 'btn primary', onclick: () => toggleCountdown() }, 'Старт');
      const cdInfo = h('div', { class: 'hint', style: { marginTop: '8px', minHeight: '20px' } }, '');
      function renderCd() { cdDisplay.textContent = fmtTime(cdRemain, false); }
      function tickCd() {
        const left = Math.max(0, cdEnd - Date.now());
        cdRemain = left; renderCd();
        if (left <= 0) {
          clearInterval(cdTimer); cdTimer = null; cdRunning = false;
          cdBtn.textContent = 'Старт';
          cdInfo.textContent = 'Таймер завершён!';
          UI.setStatus('Таймер завершён', 'good'); UI.toast('Таймер завершён!', 'good');
          beep();
        }
      }
      function startCountdown(ms) {
        if (ms != null) cdRemain = Math.max(1000, Math.round(ms));
        if (cdRemain <= 0) cdRemain = (parseInt(cdMin.value, 10) || 5) * 60000;
        cdEnd = Date.now() + cdRemain; cdRunning = true;
        cdBtn.textContent = 'Пауза'; cdInfo.textContent = 'Идёт отсчёт…';
        renderCd(); clearInterval(cdTimer); cdTimer = setInterval(tickCd, 200);
      }
      function pauseCountdown() {
        if (!cdRunning) return;
        clearInterval(cdTimer); cdTimer = null;
        cdRemain = Math.max(0, cdEnd - Date.now()); cdRunning = false;
        cdBtn.textContent = 'Продолжить'; cdInfo.textContent = 'Пауза'; renderCd();
      }
      function toggleCountdown() { if (cdRunning) pauseCountdown(); else startCountdown(); }
      function resetCountdown() {
        clearInterval(cdTimer); cdTimer = null; cdRunning = false;
        cdRemain = (parseInt(cdMin.value, 10) || 5) * 60000;
        cdBtn.textContent = 'Старт'; cdInfo.textContent = ''; renderCd();
      }
      const presets = h('div', { class: 'timer-presets' }, [[1, '1 мин'], [5, '5 мин'], [10, '10 мин'], [25, '25 мин']].map(([min, label]) =>
        h('button', { class: 'btn small', onclick: () => { cdMin.value = String(min); startCountdown(min * 60000); } }, label)));
      const countdownCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Таймер обратного отсчёта'),
        presets, cdDisplay,
        h('div', { class: 'row' },
          h('span', { class: 'small muted' }, 'Минут'), cdMin,
          h('button', { class: 'btn small', onclick: () => { const m = Math.max(1, Math.min(600, parseInt(cdMin.value, 10) || 5)); cdMin.value = String(m); startCountdown(m * 60000); } }, 'Задать и старт'),
          cdBtn,
          h('button', { class: 'btn small', onclick: resetCountdown }, 'Сброс')),
        cdInfo);

      // --- секундомер ---
      let swTimer = null, swStart = 0, swElapsed = 0, swRunning = false;
      const swLaps = [];
      const swDisplay = h('div', { class: 'timer-display' }, '00:00.0');
      const swBtn = h('button', { class: 'btn primary', onclick: () => toggleStopwatch() }, 'Старт');
      const swLapBtn = h('button', { class: 'btn small', onclick: () => addLap() }, 'Круг');
      const swResetBtn = h('button', { class: 'btn small', onclick: () => resetStopwatch() }, 'Сброс');
      const lapList = h('div', { class: 'lap-list' });
      function swTotal() { return swElapsed + (swRunning ? performance.now() - swStart : 0); }
      function swTick() { swDisplay.textContent = fmtTime(swTotal(), true); }
      function renderLaps() {
        UI.clear(lapList);
        swLaps.forEach((total, i) => {
          const prev = i > 0 ? swLaps[i - 1] : 0;
          lapList.appendChild(h('div', { class: 'lap-row' },
            h('span', {}, 'Круг ' + (i + 1)),
            h('span', {}, fmtTime(total - prev, true) + '  /  ' + fmtTime(total, true))));
        });
      }
      function toggleStopwatch() {
        if (swRunning) {
          swElapsed += performance.now() - swStart; swRunning = false;
          clearInterval(swTimer); swTimer = null;
          swBtn.textContent = 'Продолжить'; swDisplay.textContent = fmtTime(swElapsed, true);
        } else {
          swStart = performance.now(); swRunning = true;
          swBtn.textContent = 'Пауза'; swTimer = setInterval(swTick, 50);
        }
      }
      function addLap() {
        const total = swTotal();
        if (total <= 0) return;
        swLaps.push(total); renderLaps();
        UI.setStatus('Круг ' + swLaps.length + ': ' + fmtTime(total, true), 'info');
      }
      function resetStopwatch() {
        clearInterval(swTimer); swTimer = null;
        swRunning = false; swElapsed = 0; swLaps.length = 0;
        swBtn.textContent = 'Старт'; swDisplay.textContent = '00:00.0'; renderLaps();
      }
      const stopwatchCard = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Секундомер'),
        swDisplay,
        h('div', { class: 'row' }, swBtn, swLapBtn, swResetBtn),
        lapList,
        h('div', { class: 'hint', style: { marginTop: '8px' } }, 'Кнопка «Круг» запоминает промежуток и общее время.'));

      renderCd(); renderLaps();
      tabCleanup = () => { if (cdTimer) { clearInterval(cdTimer); cdTimer = null; } if (swTimer) { clearInterval(swTimer); swTimer = null; } };
      return h('div', { class: 'grid2' }, countdownCard, stopwatchCard);
    }

    // ====================================================================== //
    //  Стиль текста
    // ====================================================================== //
    function buildTextStyle() {
      const TS = NS.TextStyle;
      const ta = h('textarea', { class: 'editor', placeholder: 'Введите текст для стилизации…', style: { height: '130px', minHeight: '90px', whiteSpace: 'pre-wrap' } });
      ta.value = 'Nephro Hub 2026';
      const preview = h('div', { class: 'out-box', 'data-no-i18n': '', style: { minHeight: 'auto', marginTop: '10px', whiteSpace: 'pre-wrap', fontSize: '22px', lineHeight: '1.5' } });
      const grid = h('div', { class: 'style-grid' });
      const info = h('div', { class: 'hint', style: { marginTop: '8px' } }, 'Unicode-стили работают для латиницы и цифр; регистр, зачёркивание, подчёркивание, пробелы, перевёрнутый текст и Markdown — для любого текста, включая русский.');
      let currentKey = 'bold';
      const btns = [];
      function update() {
        if (!TS) { preview.textContent = ta.value; return; }
        preview.textContent = TS.applyStyle(ta.value, currentKey);
        btns.forEach(([k, b]) => b.classList.toggle('active-toggle', k === currentKey));
      }
      if (TS) {
        for (const st of TS.STYLES) {
          const b = h('button', { class: 'btn small ghost', onclick: () => { currentKey = st.key; update(); } }, st.label);
          btns.push([st.key, b]); grid.appendChild(b);
        }
      }
      ta.addEventListener('input', update);
      const card = h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Стиль текста'),
        ta,
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn primary small', onclick: () => UI.copyText(preview.textContent, 'Стилизованный текст скопирован') }, 'Скопировать результат'),
          h('button', { class: 'btn small', onclick: () => { ta.value = ''; update(); ta.focus(); } }, 'Очистить')),
        preview,
        h('div', { class: 'small muted', style: { marginTop: '14px', marginBottom: '6px' } }, 'Выберите стиль'),
        grid, info);
      update();
      return card;
    }

    // ====================================================================== //
    //  Блокнот
    // ====================================================================== //
    function buildNotes() {
      const KEY = 'nephro.notes.v1';
      let saved = '';
      try { saved = localStorage.getItem(KEY) || ''; } catch (e) { saved = ''; }
      const ta = h('textarea', { class: 'editor', placeholder: 'Пишите здесь… Текст сохраняется в браузере автоматически.', style: { height: '420px', minHeight: '300px', whiteSpace: 'pre-wrap' } });
      ta.value = saved;
      const statusEl = h('div', { class: 'stats-line' }, '');
      const statsEl = h('span', { class: 'small muted' }, '');
      let saveTimer = 0;
      function updateStats() {
        const s = ta.value;
        const words = s.trim() ? s.trim().split(/\s+/).length : 0;
        statsEl.textContent = `Символов: ${s.length} · слов: ${words} · строк: ${s.split('\n').length}`;
      }
      function save(showToast) {
        try {
          localStorage.setItem(KEY, ta.value);
          statusEl.textContent = 'Сохранено в ' + new Date().toLocaleTimeString('ru-RU');
          statusEl.style.color = 'var(--good)';
          if (showToast) { UI.toast('Блокнот сохранён', 'good'); UI.setStatus('Блокнот сохранён', 'good'); }
        } catch (e) {
          statusEl.textContent = '⚠ Не удалось сохранить: ' + e.message;
          statusEl.style.color = 'var(--err)';
        }
      }
      ta.addEventListener('input', () => {
        updateStats();
        statusEl.textContent = 'Сохраняю…';
        statusEl.style.color = 'var(--warn)';
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => save(false), 400);
      });
      function clearNotes() {
        if (!ta.value) return;
        const q = NS.I18N ? NS.I18N.t('Очистить блокнот?') : 'Очистить блокнот?';
        if (!window.confirm(q)) return;
        ta.value = ''; updateStats(); clearTimeout(saveTimer); save(false);
        UI.setStatus('Блокнот очищен', 'info');
      }
      const notesCard = h('div', { class: 'card' },
        h('div', { class: 'card-title', style: { justifyContent: 'space-between' } }, h('span', {}, 'Блокнот'), statsEl),
        ta,
        h('div', { class: 'row', style: { marginTop: '10px' } },
          h('button', { class: 'btn primary small', onclick: () => { clearTimeout(saveTimer); save(true); } }, 'Сохранить'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(ta.value, 'Текст скопирован') }, 'Скопировать'),
          h('button', { class: 'btn small cyan', onclick: () => { if (!ta.value.trim()) { UI.toast('Блокнот пуст', 'warn'); return; } UI.download('notes.txt', ta.value, 'text/plain;charset=utf-8'); UI.setStatus('Заметки сохранены в notes.txt', 'good'); } }, 'Скачать .txt'),
          h('button', { class: 'btn small danger', onclick: clearNotes }, 'Очистить')),
        statusEl,
        h('div', { class: 'hint', style: { marginTop: '6px' } }, 'Заметки хранятся только в localStorage этого браузера и не отправляются на сервер.'));
      updateStats();
      if (saved) statusEl.textContent = 'Загружено из браузера';
      tabCleanup = () => { clearTimeout(saveTimer); try { localStorage.setItem(KEY, ta.value); } catch (e) { /* ignore */ } };
      return notesCard;
    }

    // ---------------- сборка ----------------
    mount.appendChild(tabBar); mount.appendChild(tabContent);
    NS.ViewActions.randomColor = () => { if (activeTab !== 'color') select('color'); randomColor(); };
    NS.ViewActions.genPasswords = () => { if (activeTab !== 'gen') select('gen'); genPasswords(); };
    NS.ViewActions.genNames = () => { if (activeTab !== 'gen') select('gen'); genNames(); };
    NS.ViewActions.randomNumbers = () => { if (activeTab !== 'random') select('random'); };
    NS.ViewActions.openQr = () => { if (activeTab !== 'qr') select('qr'); };
    NS.ViewActions.toolsTab = (key) => { if (tabs.some(([k]) => k === key)) select(key); };
    select('color');
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
