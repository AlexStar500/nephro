/* NEPHRO STUDIO — перевод текста (Google Translate gtx + MyMemory). */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const E = NS.Extras;

  NS.Views.translate = function (mount) {
    let fromSel, toSel, input, output, statusEl, btn, swapBtn, abortCtrl = null, lastDetected = '';

    const langName = (code) => E.LANG_NAMES[code] || code || '—';

    function fillSelects() {
      for (const [code, name] of E.TRANSLATE_LANGS) fromSel.appendChild(h('option', { value: code }, name));
      for (const [code, name] of E.TRANSLATE_LANGS) if (code !== 'auto') toSel.appendChild(h('option', { value: code }, name));
      fromSel.value = 'auto';
      toSel.value = 'en';
    }

    function setStatus(text, color) {
      statusEl.textContent = text;
      statusEl.style.color = color || 'var(--muted)';
    }

    async function doTranslate() {
      const text = input.value;
      if (!text.trim()) { setStatus('Введите текст для перевода.', 'var(--warn)'); input.focus(); return; }
      if (abortCtrl) abortCtrl.abort();
      abortCtrl = new AbortController();
      const ctrl = abortCtrl;
      btn.disabled = true;
      setStatus('Перевожу…', 'var(--warn)');
      output.value = '';
      const t0 = performance.now();
      try {
        const res = await E.translateText(text, fromSel.value, toSel.value, { signal: ctrl.signal, timeout: 30 });
        if (ctrl.signal.aborted) return;
        output.value = res.text;
        lastDetected = res.detected || '';
        const parts = [];
        if (res.detected) parts.push('Определён язык: ' + langName(res.detected));
        parts.push(res.provider === 'mymemory' ? 'MyMemory' : res.provider === 'none' ? 'языки совпадают' : 'Google Translate');
        parts.push(Math.round(performance.now() - t0) + ' мс');
        setStatus('✓ ' + parts.join(' · '), 'var(--good)');
        UI.setStatus('Перевод готов: ' + langName(fromSel.value === 'auto' ? res.detected : fromSel.value) + ' → ' + langName(toSel.value), 'good');
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        setStatus('⚠ ' + (err && err.message ? err.message : 'ошибка перевода'), 'var(--err)');
        UI.setStatus('Ошибка перевода', 'err');
      } finally {
        if (abortCtrl === ctrl) btn.disabled = false;
      }
    }

    function swap() {
      if (fromSel.value === 'auto') {
        const detected = lastDetected || (/[а-яё]/i.test(input.value) ? 'ru' : 'en');
        const target = toSel.value;
        fromSel.value = target;
        toSel.value = detected === target ? (target === 'ru' ? 'en' : 'ru') : detected;
      } else {
        const a = fromSel.value, b = toSel.value;
        fromSel.value = b; toSel.value = a;
      }
      if (output.value.trim()) { const tmp = input.value; input.value = output.value; output.value = tmp; }
      updateCount();
    }

    function updateCount() {
      countEl.textContent = `${input.value.length} симв. · ${input.value.trim() ? input.value.trim().split(/\s+/).length : 0} слов`;
    }

    fromSel = h('select', {});
    toSel = h('select', {});
    fillSelects();
    input = h('textarea', { class: 'editor', placeholder: 'Введите текст…', style: { height: '240px', whiteSpace: 'pre-wrap' } });
    output = h('textarea', { class: 'editor', readOnly: true, placeholder: 'Перевод появится здесь…', style: { height: '240px', whiteSpace: 'pre-wrap' } });
    const countEl = h('span', { class: 'small muted' }, '0 симв.');
    statusEl = h('div', { class: 'stats-line', style: { minHeight: '20px' } }, 'Выберите языки и нажмите «Перевести».');
    input.addEventListener('input', updateCount);
    input.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); doTranslate(); } });

    btn = h('button', { class: 'btn primary', onclick: doTranslate }, 'Перевести');
    swapBtn = h('button', { class: 'btn small', title: 'Поменять языки местами', onclick: swap }, '⇄ Поменять');

    const quick = h('div', { class: 'row', style: { marginTop: '8px' } },
      h('span', { class: 'small muted' }, 'Быстрый выбор:'),
      [['auto', 'en', 'Авто → English'], ['auto', 'ru', 'Авто → Русский'], ['auto', 'pl', 'Авто → Polski'], ['ru', 'en', 'Русский → English'], ['en', 'ru', 'English → Русский'], ['ru', 'pl', 'Русский → Polski'], ['pl', 'ru', 'Polski → Русский'], ['ru', 'zh-CN', 'Русский → 中文']]
        .map(([f, t, l]) => h('button', { class: 'btn small ghost', onclick: () => { fromSel.value = f; toSel.value = t; doTranslate(); } }, l)));

    const card = h('div', { class: 'card' },
      h('div', { class: 'row between', style: { marginBottom: '12px' } },
        h('div', { class: 'row' },
          h('label', { class: 'field' }, h('span', {}, 'С языка'), fromSel),
          swapBtn,
          h('label', { class: 'field' }, h('span', {}, 'На язык'), toSel)),
        h('div', { class: 'row' },
          h('button', { class: 'btn small', onclick: () => { input.value = ''; output.value = ''; lastDetected = ''; updateCount(); setStatus('Поля очищены.', 'var(--muted)'); input.focus(); } }, 'Очистить'),
          h('button', { class: 'btn small', onclick: () => UI.copyText(output.value, 'Перевод скопирован') }, 'Скопировать'))),
      h('div', { class: 'text-areas' },
        h('div', { class: 'col' }, h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, 'Исходный текст'), countEl), input),
        h('div', { class: 'col' }, h('h3', { style: { margin: 0 } }, 'Перевод'), output)),
      h('div', { class: 'row', style: { marginTop: '12px' } }, btn, h('span', { class: 'hint' }, 'Ctrl+Enter — перевести')),
      statusEl, quick);

    const info = h('div', { class: 'card soft', style: { marginTop: '16px' } },
      h('div', { class: 'card-title' }, 'Как это работает'),
      h('div', { class: 'hint', style: { lineHeight: '1.65' } },
        '· Текст отправляется в сервис перевода из браузера: основной — translate.googleapis.com (gtx), запасной — api.mymemory.translated.net.\n',
        '· Длинные тексты автоматически делятся на куски до 1500 символов и переводятся по частям.\n',
        '· Поддерживается 90+ языков; при исходном языке «Определить язык» сервис сам угадывает язык.\n',
        '· Ничего не сохраняется на сайте: текст уходит только выбранному сервису перевода.'));

    mount.appendChild(h('div', {}, card, info));
    NS.ViewActions.translate = () => { input.focus(); };
    updateCount();
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
