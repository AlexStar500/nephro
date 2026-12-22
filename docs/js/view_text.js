/* NEPHRO STUDIO — Текст-лаборатория: генератор Маркова, промпт-кузница, инструменты. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const T = NS.TextGen;

  NS.Views.text = function (mount) {
    let activeTab = 'gen';
    const tabContent = h('div', {});
    const tabs = [
      ['gen', 'Генератор'], ['prompt', 'Шаблоны промптов'], ['tools', 'Операции']
    ];
    const tabBar = h('div', { class: 'tabs' }, tabs.map(([key, label]) => h('button', { class: 'tab', dataset: { tab: key }, onclick: () => selectTab(key) }, label)));

    function selectTab(key) {
      activeTab = key;
      UI.$$('.tab', tabBar).forEach(b => b.classList.toggle('active', b.dataset.tab === key));
      UI.clear(tabContent);
      if (key === 'gen') tabContent.appendChild(buildGenerator());
      else if (key === 'prompt') tabContent.appendChild(buildPromptForge());
      else tabContent.appendChild(buildTools());
      if (key === 'gen' && !corpusEl.value) updateCorpusInfo();
    }

    // ====================================================================== //
    //  Генератор
    // ====================================================================== //
    let corpusEl, resultEl, seedLbl, genStats, corpusInfo, genOrder, genWords, genSentences, genSeed, genBuiltin;
    function buildGenerator() {
      genOrder = h('input', { type: 'number', min: 1, max: 5, value: 2, style: { width: '72px' } });
      genWords = h('input', { type: 'number', min: 20, max: 800, step: 10, value: 80, style: { width: '84px' } });
      genSentences = h('input', { type: 'number', min: 1, max: 10, value: 2, style: { width: '72px' } });
      genSeed = h('input', { type: 'text', placeholder: 'авто', style: { width: '96px' } });
      genBuiltin = h('input', { type: 'checkbox', checked: true });
      corpusEl = h('textarea', { class: 'editor', placeholder: 'Вставь сюда свой текст для обучения цепи Маркова…\nИли оставь пустым — возьмётся встроенный русский корпус.', style: { height: '300px', whiteSpace: 'pre-wrap' } });
      resultEl = h('textarea', { class: 'editor', placeholder: 'Здесь появится сгенерированный текст…', style: { height: '300px', whiteSpace: 'pre-wrap' } });
      seedLbl = h('span', { class: 'mono small cyan' }, 'seed появится здесь');
      genStats = h('div', { class: 'stats-line' }, 'Слова подбираются по вероятностям из корпуса. Одинаковый seed даёт одинаковый текст.');
      corpusInfo = h('span', { class: 'small muted' }, '');
      corpusEl.addEventListener('input', updateCorpusInfo);
      corpusEl.addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); generate(); } });

      const bar = h('div', { class: 'toolbar' },
        h('label', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'small muted' }, 'Порядок цепи'), genOrder),
        h('label', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'small muted' }, 'Слов'), genWords),
        h('label', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'small muted' }, 'Предложений'), genSentences),
        h('label', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'small muted' }, 'Seed'), genSeed),
        h('button', { class: 'btn primary', style: { marginLeft: 'auto' }, onclick: generate }, 'Сгенерировать текст'));

      return h('div', {},
        bar,
        h('div', { class: 'text-areas' },
          h('div', { class: 'col' },
            h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, 'Корпус (текст для обучения)'), UI.check('Встроенный корпус', genBuiltin)),
            corpusEl,
            h('div', { class: 'row' },
              h('button', { class: 'btn small', onclick: loadCorpus }, 'Загрузить .txt'),
              h('button', { class: 'btn small', onclick: fillBuiltinCorpus }, 'Вставить встроенный'),
              h('button', { class: 'btn small', onclick: () => { corpusEl.value = ''; updateCorpusInfo(); } }, 'Очистить'),
              h('span', { style: { marginLeft: 'auto' } }, corpusInfo))),
          h('div', { class: 'col' },
            h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, 'Результат'), seedLbl),
            resultEl,
            h('div', { class: 'row' },
              h('button', { class: 'btn small', onclick: () => UI.copyText(resultEl.value, 'Текст скопирован') }, 'Скопировать'),
              h('button', { class: 'btn small', onclick: () => saveText(resultEl.value, 'text.txt') }, 'Сохранить .txt'),
              h('button', { class: 'btn small', onclick: () => { resultEl.value = ''; } }, 'Очистить')))),
        genStats);
      function loadCorpus() {
        UI.pickFile('.txt,.md,.csv,text/plain').then(async (f) => {
          if (!f) return;
          let text = await f.text();
          if (text.length > 400000) { text = text.slice(0, 400000); UI.toast('Файл большой — взяты первые 400 000 символов', 'warn'); }
          corpusEl.value = text; updateCorpusInfo();
          UI.setStatus(`Корпус загружен: ${f.name} (${T.tokenize(text).length} слов)`, 'good');
        }).catch((e) => UI.toast(e.message, 'err'));
      }
    }
    function updateCorpusInfo() {
      if (!corpusInfo) return;
      const n = T.tokenize(corpusEl.value).length;
      corpusInfo.textContent = n ? n + ' слов' : 'пусто — возьмём встроенный';
    }
    function fillBuiltinCorpus() {
      if (!corpusEl) return;
      corpusEl.value = NS.DATA.corpus || ''; updateCorpusInfo();
      UI.toast('Встроенный корпус вставлен в поле корпуса', 'info');
    }
    function generate() {
      if (!resultEl) return;
      try {
        const order = Math.max(1, Math.min(5, parseInt(genOrder.value, 10) || 2));
        const words = Math.max(20, Math.min(800, parseInt(genWords.value, 10) || 80));
        const sentences = Math.max(1, Math.min(10, parseInt(genSentences.value, 10) || 2));
        let seed = genSeed.value.trim(); if (seed !== '' && !/^-?\d+$/.test(seed)) { UI.toast('Seed должен быть целым числом или пустым', 'warn'); return; }
        const res = T.generateText(corpusEl.value, { words, order, sentences, seed: seed === '' ? null : Number(seed), includeBuiltin: genBuiltin.checked });
        resultEl.value = res.text;
        seedLbl.textContent = 'seed: ' + res.seed;
        const st = T.textStats(res.text);
        genStats.textContent = `Готово: ${st.words} слов · ${st.sentences} предл. · порядок ${order} · seed ${res.seed}  (впиши seed в поле и нажми ещё раз, чтобы повторить)`;
        UI.setStatus(`Текст сгенерирован: ${st.words} слов, seed ${res.seed}`, 'good');
      } catch (e) { UI.toast('Ошибка генерации: ' + e.message, 'err'); }
    }

    // ====================================================================== //
    //  Промпт-кузница
    // ====================================================================== //
    let tplSelect, tplHint, promptFields = {}, promptOut;
    function buildPromptForge() {
      const tpls = T.templates();
      promptFields = {};
      tplSelect = h('select', { style: { width: 'auto', minWidth: '250px' } }, tpls.map((t, i) => h('option', { value: String(i) }, t.title)));
      tplHint = h('span', { class: 'small muted grow' }, '');
      tplSelect.addEventListener('change', () => templateChanged());
      const heights = { role: 54, task: 54, context: 68, constraints: 54, format: 54, style: 40, examples: 68 };
      const fieldsBox = h('div', { class: 'prompt-fields' }, T.PROMPT_FIELDS.map(([key, label]) => {
        const ta = h('textarea', { class: 'editor', style: { height: (heights[key] || 54) + 'px', minHeight: '38px', whiteSpace: 'pre-wrap', resize: 'vertical', fontSize: '13px', padding: '6px 8px' } });
        promptFields[key] = ta;
        return h('div', { class: 'pf-row' }, h('span', {}, label), ta);
      }));
      promptOut = h('textarea', { class: 'editor', style: { height: '390px', whiteSpace: 'pre-wrap' }, placeholder: 'Готовый промпт (Markdown) появится здесь — его можно править.' });
      const top = h('div', { class: 'toolbar' },
        h('span', { class: 'small muted' }, 'Шаблон'), tplSelect, tplHint,
        h('button', { class: 'btn primary', style: { marginLeft: 'auto' }, onclick: buildPrompt }, 'Собрать промпт'));
      const body = h('div', {},
        top,
        h('div', { class: 'split' },
          h('div', { class: 'card' }, h('div', { class: 'card-title' }, 'Поля промпта'), fieldsBox),
          h('div', { class: 'card' },
            h('div', { class: 'card-title', style: { justifyContent: 'space-between' } }, h('span', {}, 'Промпт'), h('span', { class: 'small muted' }, 'можно править')),
            promptOut,
            h('div', { class: 'row mt8' },
              h('button', { class: 'btn small', onclick: () => UI.copyText(promptOut.value, 'Промпт скопирован') }, 'Скопировать'),
              h('button', { class: 'btn small', onclick: () => saveText(promptOut.value, 'prompt.md', 'text/markdown;charset=utf-8') }, 'Сохранить .md'),
              h('button', { class: 'btn small', onclick: clearPromptFields }, 'Очистить поля')))),
        h('div', { class: 'stats-line' }, 'Разделы: роль, задача, контекст, ограничения, формат, стиль, примеры. Пустые поля в промпт не попадают.'));
      templateChanged();
      return body;
    }
    function currentTemplate() { const tpls = T.templates(); return tpls[Number(tplSelect.value)] || tpls[0]; }
    function templateChanged() {
      const t = currentTemplate(); if (!t) return;
      tplHint.textContent = t.hint || '';
      for (const [key] of T.PROMPT_FIELDS) promptFields[key].value = (t.fields && t.fields[key]) || '';
      buildPrompt();
    }
    function buildPrompt() {
      const data = {}; for (const [key] of T.PROMPT_FIELDS) data[key] = promptFields[key].value;
      const p = T.buildPrompt(data); promptOut.value = p;
      UI.setStatus(`Промпт собран: ${p.length} символов, ${p.split('\n').length} строк`, 'good');
    }
    function clearPromptFields() { for (const k of Object.keys(promptFields)) promptFields[k].value = ''; promptOut.value = ''; UI.toast('Поля промпта очищены', 'info'); }

    // ====================================================================== //
    //  Текст-инструменты
    // ====================================================================== //
    let toolsIn, toolsOut, toolsStats, statsJob = 0;
    function buildTools() {
      toolsIn = h('textarea', { class: 'editor', placeholder: 'Введи или вставь текст…', style: { height: '320px', whiteSpace: 'pre-wrap' } });
      toolsOut = h('textarea', { class: 'editor', placeholder: 'Результат операции…', style: { height: '320px', whiteSpace: 'pre-wrap' } });
      toolsStats = h('div', { class: 'stats-line' }, '');
      toolsIn.addEventListener('input', () => { clearTimeout(statsJob); statsJob = setTimeout(updateToolsStats, 250); });
      const opsBox = h('div', { class: 'op-groups' },
        T.TEXT_OPS.map(([group, items]) => h('div', { class: 'op-row' },
          h('span', { class: 'g-name' }, group),
          h('div', { class: 'g-btns' }, items.map(([op, label]) => h('button', { class: 'btn small', onclick: () => applyOp(op) }, label))))),
        h('div', { class: 'op-row' }, h('span', { class: 'g-name' }, 'Анализ'),
          h('div', { class: 'g-btns' },
            h('button', { class: 'btn small', onclick: () => applyOp('wordfreq') }, 'Частоты слов'),
            h('button', { class: 'btn small', onclick: insertLorem }, 'Lorem ipsum'),
            h('button', { class: 'btn small', onclick: randomNames }, 'Случайные имена'))));
      updateToolsStats();
      return h('div', {},
        opsBox,
        h('div', { class: 'text-areas tall' },
          h('div', { class: 'col' }, h('h3', { style: { margin: 0 } }, 'Входной текст'), toolsIn),
          h('div', { class: 'col' }, h('h3', { style: { margin: 0 } }, 'Результат'), toolsOut)),
        h('div', { class: 'row mt8' },
          h('button', { class: 'btn small', onclick: () => UI.copyText(toolsOut.value, 'Результат скопирован') }, 'Скопировать результат'),
          h('button', { class: 'btn small', onclick: () => { if (toolsOut.value) { toolsIn.value = toolsOut.value; updateToolsStats(); } } }, 'Результат → во вход'),
          h('button', { class: 'btn small', onclick: () => { toolsIn.value = ''; toolsOut.value = ''; updateToolsStats(); } }, 'Очистить всё')),
        toolsStats);
    }
    function updateToolsStats() {
      if (!toolsStats) return;
      const st = T.textStats(toolsIn.value);
      const read = st.reading_min, readTxt = read >= 1 ? read.toFixed(1) + ' мин' : Math.max(1, Math.round(read * 60)) + ' сек';
      toolsStats.textContent = `Символов: ${st.chars} · слов: ${st.words} · уникальных: ${st.unique_words} · предложений: ${st.sentences} · абзацев: ${st.paragraphs} · строк: ${st.lines} · чтение: ${readTxt} · ~токенов: ${st.tokens_est}`;
    }
    function applyOp(op) {
      const src = toolsIn.value;
      if (!src.trim()) { UI.toast('Сначала введи текст во входное поле', 'warn'); return; }
      let res;
      try {
        if (op === 'wordfreq') {
          const freq = T.wordFrequency(src, 20);
          if (!freq.length) res = 'В тексте не найдено слов длиннее 2 символов.';
          else { const top = freq[0][1]; res = 'Частота слов (без служебных):\n\n' + freq.map(([w, c]) => `${w.padEnd(18)} ${String(c).padStart(4)}  ${'█'.repeat(Math.max(1, Math.round(c / top * 24)))}`).join('\n'); }
        } else res = T.transformText(src, op);
      } catch (e) { UI.toast('Операция не удалась: ' + e.message, 'err'); return; }
      toolsOut.value = res;
      UI.setStatus(`Операция «${op}» применена: ${src.length} → ${res.length} символов`, 'good');
    }
    function insertLorem() { toolsIn.value = T.loremIpsum(3, 3); updateToolsStats(); UI.toast('Lorem ipsum вставлен', 'info'); }
    function randomNames() { toolsOut.value = 'Случайные имена для моделей, проектов и персонажей:\n\n' + T.randomNames(12).map(n => '• ' + n).join('\n'); UI.setStatus('Сгенерировано 12 случайных имён', 'good'); }
    function saveText(text, name, mime) { if (!text.trim()) { UI.toast('Нечего сохранять', 'warn'); return; } UI.download(name, text, mime || 'text/plain;charset=utf-8'); UI.setStatus('Сохранено: ' + name, 'good'); }

    // ---------------- сборка ----------------
    mount.appendChild(tabBar); mount.appendChild(tabContent);
    NS.ViewActions.generate = () => { if (activeTab !== 'gen') selectTab('gen'); generate(); };
    NS.ViewActions.fillBuiltinCorpus = () => { if (activeTab !== 'gen') selectTab('gen'); fillBuiltinCorpus(); };
    NS.ViewActions.tab = (key) => selectTab(key);
    NS.ViewActions.template = (idx) => {
      if (activeTab !== 'prompt') selectTab('prompt');
      setTimeout(() => {
        if (!tplSelect) return;
        const tpls = T.templates();
        const n = Math.max(0, Math.min(tpls.length - 1, parseInt(idx, 10) || 0));
        tplSelect.value = String(n); templateChanged();
      }, 0);
    };
    selectTab('gen');
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
