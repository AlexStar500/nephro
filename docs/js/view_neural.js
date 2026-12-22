/* NEPHRO HUB — Нейро-чат в браузере: OpenAI-совместимый API, стриминг, ASCL-режим. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const L = NS.LLM, A = NS.ASCL;

  NS.Views.neural = function (mount) {
    let cfg = NS.App.getLLMConfig();
    const persist = NS._chatPersist = NS._chatPersist || { messages: [] };
    let streaming = false, abortCtrl = null, models = [], lastAssistantText = '';
    let pendingUser = '', currentAssistant = '', activeAssistantEl = null;

    // ---------------- левая панель ----------------
    const providerSel = h('select', {}, Object.keys(L.PRESETS).map(k => h('option', { value: k, selected: cfg.provider === k }, k)));
    const presetHint = h('div', { class: 'hint', style: { marginTop: '6px' } }, (L.PRESETS[cfg.provider] || {}).hint || '');
    const baseInput = h('input', { type: 'text', value: cfg.baseUrl, placeholder: 'https://…', spellcheck: 'false' });
    const keyInput = h('input', { type: 'password', value: cfg.apiKey, placeholder: 'вставьте API-ключ', autocomplete: 'off' });
    const modelInput = h('input', { type: 'text', value: cfg.model, placeholder: 'openai/gpt-4o-mini', list: 'nephroModelList', spellcheck: 'false' });
    const modelList = h('datalist', { id: 'nephroModelList' });
    const tempInput = h('input', { type: 'number', value: cfg.temperature, min: 0, max: 2, step: 0.1 });
    const tokensInput = h('input', { type: 'number', value: cfg.maxTokens, min: 64, max: 32000, step: 128 });
    const timeoutInput = h('input', { type: 'number', value: cfg.timeout, min: 10, max: 600, step: 10 });
    const connLbl = h('div', { class: 'hint', style: { marginTop: '8px', whiteSpace: 'pre-line' } }, 'Нажми «Проверить связь», чтобы получить список моделей.');
    const sysText = h('textarea', { class: 'editor', style: { height: '150px', minHeight: '110px', whiteSpace: 'pre-wrap' }, placeholder: 'Системный промпт (роль модели). Нажми «ASCL-промпт», чтобы модель рисовала картинки кодом.' });
    sysText.value = cfg.systemPrompt || '';

    function collectCfg(save) {
      cfg = L.normalizeConfig({ provider: providerSel.value, baseUrl: baseInput.value, model: modelInput.value, apiKey: keyInput.value,
        systemPrompt: sysText.value, temperature: tempInput.value, maxTokens: tokensInput.value, timeout: timeoutInput.value });
      if (save) NS.App.saveLLMConfig(cfg);
      return cfg;
    }
    providerSel.addEventListener('change', () => {
      cfg = collectCfg(false); L.applyPreset(cfg, providerSel.value);
      baseInput.value = cfg.baseUrl; modelInput.value = cfg.model;
      presetHint.textContent = (L.PRESETS[providerSel.value] || {}).hint || '';
      saveBtnClick(); UI.setStatus('Пресет «' + providerSel.value + '»: ' + cfg.baseUrl, 'info');
    });
    function saveBtnClick() { collectCfg(true); UI.setStatus('Настройки нейросети сохранены: ' + cfg.provider + ' · ' + (cfg.model || 'модель не указана'), 'good'); }
    [baseInput, keyInput, modelInput, tempInput, tokensInput, timeoutInput].forEach(inp => inp.addEventListener('change', () => collectCfg(true)));
    sysText.addEventListener('change', () => collectCfg(true));

    const settingsCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Подключение'),
      UI.field('Провайдер / пресет', providerSel), presetHint,
      h('div', { style: { height: '8px' } }),
      UI.field('Base URL (адрес API)', baseInput),
      h('div', { style: { height: '8px' } }),
      UI.field('API-ключ (хранится только в этом браузере)', keyInput),
      h('div', { style: { height: '8px' } }),
      UI.field('Модель', h('div', { class: 'row', style: { flexWrap: 'nowrap' } }, modelInput, modelList, h('button', { class: 'btn small', title: 'Проверить связь и обновить список моделей', onclick: testConnection }, '↻'))),
      h('div', { class: 'grid3', style: { marginTop: '10px' } },
        UI.field('Температура', tempInput), UI.field('Токенов', tokensInput), UI.field('Таймаут, с', timeoutInput)),
      h('div', { class: 'row', style: { marginTop: '12px' } },
        h('button', { class: 'btn small', onclick: testConnection }, 'Проверить связь'),
        h('button', { class: 'btn primary small', onclick: saveBtnClick }, 'Сохранить')),
      connLbl);
    const systemCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Системный промпт'),
      sysText,
      h('div', { class: 'row', style: { marginTop: '8px' } },
        h('button', { class: 'btn cyan small', onclick: injectAsclPrompt }, 'ASCL-промпт'),
        h('button', { class: 'btn small', onclick: () => { sysText.value = ''; collectCfg(true); } }, 'Очистить')),
      h('div', { class: 'hint', style: { marginTop: '8px' } }, 'ASCL-промпт учит модель рисовать картинки кодом: <img ...> → PNG. Работает с любой текстовой LLM.'));
    const localNote = h('div', { class: 'card soft' },
      h('div', { class: 'hint' }, h('b', { class: 'cyan' }, 'Нужен API-ключ '), 'выбранного сервиса. Ключ хранится только в localStorage и отправляется только этому сервису. Доступно 16 сервисов: OpenRouter, OpenAI, Groq, DeepSeek, Gemini, Mistral, Cerebras, Together, Fireworks, xAI, Perplexity, Moonshot, Qwen, GitHub Models, SambaNova и Nebius. У OpenRouter есть бесплатные модели — добавьте суффикс :free к названию.'));

    // ---------------- чат ----------------
    const chatLog = h('div', { class: 'chat-log' });
    const chatStatus = h('span', { class: 'small muted' }, 'Готов к диалогу · Ctrl+Enter — отправить');
    const input = h('textarea', { class: 'editor', placeholder: 'Сообщение… Например: «Нарисуй домик 16×16 в формате ASCL»', spellcheck: 'false' });
    const sendBtn = h('button', { class: 'btn primary', onclick: sendMessage }, 'Отправить');
    const stopBtn = h('button', { class: 'btn danger', disabled: true, onclick: stopStream }, '■ Стоп');

    const bar = h('div', { class: 'toolbar' },
      h('button', { class: 'btn small', onclick: newDialog }, 'Новый диалог'),
      h('button', { class: 'btn small', onclick: copyLast }, 'Копировать ответ'),
      h('button', { class: 'btn small', onclick: saveChat }, 'В .md'),
      h('button', { class: 'btn cyan small', onclick: sendAsclFromAnswer }, 'ASCL из ответа → открыть'),
      h('button', { class: 'btn small', onclick: attachImageAscl }, 'Картинка → ASCL'));
    const formatBar = h('div', { class: 'toolbar chat-format' },
      h('span', { class: 'small muted' }, 'Формат:'),
      h('button', { class: 'btn small', title: 'Жирный', onclick: () => applyMd('bold') }, 'Жирный'),
      h('button', { class: 'btn small', title: 'Курсив', onclick: () => applyMd('italic') }, 'Курсив'),
      h('button', { class: 'btn small', title: 'Заголовок', onclick: () => applyMd('heading') }, 'Заголовок'),
      h('button', { class: 'btn small', title: 'Список', onclick: () => applyMd('list') }, 'Список'),
      h('button', { class: 'btn small', title: 'Цитата', onclick: () => applyMd('quote') }, 'Цитата'),
      h('button', { class: 'btn small', title: 'Код', onclick: () => applyMd('code') }, 'Код'),
      h('button', { class: 'btn small cyan', title: 'Стили текста', onclick: openStyleModal }, 'Стиль текста'));
    const chatCard = h('div', { class: 'chat-card' }, bar, formatBar, chatLog,
      h('div', { class: 'chat-input-row' }, input, h('div', { class: 'chat-btns' }, sendBtn, stopBtn)),
      h('div', { class: 'row between' }, chatStatus, h('span', { class: 'small dim' }, 'Ключ хранится в браузере')));

    mount.appendChild(h('div', { class: 'neural-layout' }, h('div', { class: 'control-stack' }, settingsCard, systemCard, localNote), chatCard));

    // ---------------- отрисовка сообщений ----------------
    function esc(s) { return UI.esc(s); }
    function richHtml(content) {
      // экранируем и размечаем код + базовый markdown
      const fences = [];
      let txt = String(content || '').replace(/```([A-Za-z0-9_+\-]*)[ \t]*\r?\n([\s\S]*?)```/g, (m, lang, body) => {
        fences.push({ lang: lang || 'код', body: body.replace(/\n$/, '') });
        return `\u0000FENCE${fences.length - 1}\u0000`;
      });
      txt = esc(txt);
      txt = txt.replace(/`([^`\n]+)`/g, '<code class="inline">$1</code>');
      txt = txt.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
      txt = txt.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      txt = txt.replace(/^#{1,4}\s+(.+)$/gm, '<div class="md-h">$1</div>');
      txt = txt.replace(/^>\s+(.+)$/gm, '<div class="md-quote">$1</div>');
      txt = txt.replace(/^(\s*)[-*]\s+(.+)$/gm, '$1<span class="md-li">• $2</span>');
      txt = txt.replace(/\u0000FENCE(\d+)\u0000/g, (m, i) => {
        const f = fences[Number(i)];
        return `<pre><b style="color:#8b95b8;font-weight:600">${esc(f.lang)}</b>\n${esc(f.body)}</pre>`;
      });
      return txt;
    }
    function msgEl(m) {
      const who = m.role === 'user' ? 'Вы' : m.role === 'assistant' ? 'Нейросеть' + (cfg.model ? ' · ' + cfg.model : '') : 'Ошибка';
      const cls = m.role === 'user' ? 'user' : m.role === 'assistant' ? 'bot' : 'error';
      const body = h('div', { class: 'body' });
      if (m.role === 'assistant' && m.streaming) body.textContent = m.content || ''; else body.innerHTML = richHtml(m.content);
      return h('div', { class: 'msg ' + cls }, h('div', { class: 'who' }, who), body);
    }
    function renderChat() {
      UI.clear(chatLog);
      if (!persist.messages.length) {
        chatLog.appendChild(h('div', { class: 'msg welcome' },
          h('div', { class: 'body' }, 'Выберите сервис слева, вставьте API-ключ и напишите сообщение. Доступно 16 облачных провайдеров; ключ хранится только в вашем браузере. У OpenRouter есть бесплатные модели с суффиксом :free.\n\nКнопка «ASCL-промпт» добавляет в системный промпт инструкцию, по которой модель рисует картинки кодом ASCL. Готовый код из ответа открывается кнопкой «ASCL из ответа». Кнопки «Формат» и «Стиль текста» помогают оформить сообщение. Ctrl+Enter — отправить.')));
      } else {
        for (const m of persist.messages) chatLog.appendChild(msgEl(m));
      }
      chatLog.scrollTop = chatLog.scrollHeight;
    }
    function scrollChat() { chatLog.scrollTop = chatLog.scrollHeight; }
    function applyMd(action) {
      if (!NS.TextStyle) return;
      const start = input.selectionStart == null ? input.value.length : input.selectionStart;
      const end = input.selectionEnd == null ? start : input.selectionEnd;
      const sel = input.value.slice(start, end) || 'текст';
      const wrapped = NS.TextStyle.wrapMarkdown(sel, action);
      input.value = input.value.slice(0, start) + wrapped + input.value.slice(end);
      const pos = start + wrapped.length;
      input.focus();
      try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function openStyleModal() {
      const TS = NS.TextStyle;
      if (!TS) { UI.toast('Стиль текста недоступен', 'err'); return; }
      const selStart = input.selectionStart == null ? input.value.length : input.selectionStart;
      const selEnd = input.selectionEnd == null ? selStart : input.selectionEnd;
      const selected = input.value.slice(selStart, selEnd);
      const initial = selected || input.value.trim() || 'Привет, мир! 123';
      let currentKey = 'bold';
      const ta = h('textarea', { class: 'editor', style: { height: '110px', minHeight: '80px', whiteSpace: 'pre-wrap' } });
      ta.value = initial;
      const preview = h('div', { class: 'out-box', 'data-no-i18n': '', style: { minHeight: 'auto', marginTop: '10px', whiteSpace: 'pre-wrap', fontSize: '18px' } });
      const grid = h('div', { class: 'style-grid' });
      const btns = [];
      function update() {
        preview.textContent = TS.applyStyle(ta.value, currentKey);
        btns.forEach(([k, b]) => b.classList.toggle('active-toggle', k === currentKey));
      }
      for (const st of TS.STYLES) {
        const b = h('button', { class: 'btn small ghost', onclick: () => { currentKey = st.key; update(); } }, st.label);
        btns.push([st.key, b]); grid.appendChild(b);
      }
      ta.addEventListener('input', update);
      UI.openModal({
        title: 'Стиль текста',
        body: h('div', {},
          h('div', { class: 'hint', style: { marginBottom: '8px' } }, 'Выберите стиль, отредактируйте текст и вставьте результат в сообщение. Unicode-стили работают для латиницы и цифр; регистр, зачёркивание, подчёркивание, пробелы, перевёрнутый текст и Markdown — для любого текста.'),
          ta, preview, grid),
        actions: [
          h('button', { class: 'btn small', onclick: () => UI.copyText(preview.textContent, 'Стилизованный текст скопирован') }, 'Копировать'),
          h('button', { class: 'btn small primary', onclick: () => {
            const text = preview.textContent;
            input.value = input.value.slice(0, selStart) + text + input.value.slice(selEnd);
            const pos = selStart + text.length;
            UI.closeModal(); input.focus();
            try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
            input.dispatchEvent(new Event('input', { bubbles: true }));
          } }, 'Вставить в сообщение'),
          h('button', { class: 'btn small', onclick: UI.closeModal }, 'Закрыть')
        ]
      });
      update();
    }
    function setChatStatus(text, color) { chatStatus.textContent = text; chatStatus.style.color = color || ''; }
    function setStreamingUI(on) {
      streaming = on; sendBtn.disabled = on; stopBtn.disabled = !on; input.disabled = false;
    }

    // ---------------- связь ----------------
    async function testConnection() {
      if (streaming) { UI.toast('Дождитесь конца ответа или нажмите «Стоп»', 'warn'); return; }
      collectCfg(true);
      const info = L.PRESETS[cfg.provider] || {};
      if (info.needsKey !== false && !cfg.apiKey) { connLbl.style.color = 'var(--warn)'; connLbl.textContent = 'Укажите API-ключ выбранного сервиса.'; keyInput.focus(); return; }
      connLbl.textContent = 'Проверяю связь…'; connLbl.style.color = 'var(--warn)';
      UI.setStatus('Проверяю связь с сервером нейросети…', 'busy');
      try {
        models = await L.listModels(cfg);
        UI.clear(modelList);
        for (const m of models) modelList.appendChild(h('option', { value: m }));
        const cur = modelInput.value.trim();
        const defaults = ['openai', 'gpt-4o-mini', ''];
        if (models.length && !models.includes(cur) && defaults.includes(cur)) { modelInput.value = models[0]; collectCfg(true); }
        connLbl.style.color = 'var(--good)';
        connLbl.textContent = models.length ? `✓ Связь есть · моделей: ${models.length}\n${models.slice(0, 6).join(', ')}${models.length > 6 ? '…' : ''}` : '✓ Сервер отвечает, но список моделей пуст — впиши название вручную';
        UI.setStatus(`Связь установлена: доступно моделей — ${models.length}`, 'good');
      } catch (e) {
        connLbl.style.color = 'var(--err)'; connLbl.textContent = '✕ ' + e.message;
        UI.setStatus('Связь не установлена — смотри подсказку слева', 'err');
        UI.toast('Не удалось подключиться: ' + String(e.message).split('\n')[0], 'err');
      }
    }

    // ---------------- отправка ----------------
    async function sendMessage() {
      if (streaming) { UI.toast('Нейросеть ещё отвечает — дождись конца или нажми «Стоп»', 'warn'); return; }
      const text = input.value.trim();
      if (!text) { setChatStatus('Сообщение пустое — напиши что-нибудь.', 'var(--warn)'); return; }
      collectCfg(true);
      if (!cfg.baseUrl) { setChatStatus('Укажите адрес сервиса (Base URL).', 'var(--err)'); return; }
      if (!cfg.model) { setChatStatus('Укажите модель: нажмите ↻ для списка или впишите название вручную.', 'var(--err)'); return; }
      const pinfo = L.PRESETS[cfg.provider] || {};
      if (pinfo.needsKey !== false && !cfg.apiKey) { setChatStatus('Вставьте API-ключ выбранного сервиса в поле слева.', 'var(--warn)'); keyInput.focus(); return; }
      pendingUser = text;
      persist.messages.push({ role: 'user', content: text });
      input.value = ''; lastAssistantText = ''; currentAssistant = '';
      const placeholder = { role: 'assistant', content: '', streaming: true };
      persist.messages.push(placeholder);
      renderChat();
      activeAssistantEl = chatLog.lastElementChild ? chatLog.lastElementChild.querySelector('.body') : null;
      setStreamingUI(true); setChatStatus('Нейросеть думает… (' + cfg.provider + ' · ' + cfg.model + ')', 'var(--warn)');
      UI.setStatus('Запрос к ' + cfg.model + '…', 'busy');
      abortCtrl = new AbortController();
      const history = persist.messages.slice(0, -1).map(m => ({ role: m.role, content: m.content }));
      // индикатор печати
      if (activeAssistantEl) activeAssistantEl.classList.add('typing');
      try {
        const res = await L.streamChat(cfg, history, (piece) => {
          currentAssistant += piece; lastAssistantText = currentAssistant;
          if (activeAssistantEl) { activeAssistantEl.classList.remove('typing'); activeAssistantEl.textContent = currentAssistant; scrollChat(); }
        }, abortCtrl.signal);
        if (activeAssistantEl) activeAssistantEl.classList.remove('typing');
        const idx = persist.messages.indexOf(placeholder);
        if (res.aborted) {
          if (currentAssistant.trim()) { placeholder.content = currentAssistant; placeholder.streaming = false; setChatStatus(`Остановлено · получено ${currentAssistant.length} символов`, 'var(--warn)'); UI.setStatus('Генерация остановлена', 'warn'); }
          else {
            persist.messages.splice(idx, 1);
            // возвращаем вопрос в историю, чтобы можно было повторить
            if (!input.value.trim()) input.value = pendingUser;
            setChatStatus('Остановлено до начала ответа', 'var(--warn)'); UI.setStatus('Генерация остановлена', 'warn');
          }
        } else if (currentAssistant.trim()) {
          placeholder.content = currentAssistant; placeholder.streaming = false;
          setChatStatus(`Готово · ${currentAssistant.length} символов`, 'var(--good)'); UI.setStatus(`Ответ получен: ${currentAssistant.length} символов`, 'good');
        } else {
          persist.messages.splice(idx, 1);
          if (!input.value.trim()) input.value = pendingUser;
          persist.messages.push({ role: 'error', content: 'Сервер вернул пустой ответ.' });
          setChatStatus('Сервер вернул пустой ответ', 'var(--warn)');
        }
      } catch (err) {
        if (activeAssistantEl) activeAssistantEl.classList.remove('typing');
        const idx = persist.messages.indexOf(placeholder);
        if (idx >= 0) persist.messages.splice(idx, 1);
        // убираем последнее сообщение пользователя и возвращаем его в поле ввода
        if (persist.messages.length && persist.messages[persist.messages.length - 1].role === 'user') persist.messages.pop();
        if (!input.value.trim()) input.value = pendingUser;
        const msg = String(err && err.message || err);
        persist.messages.push({ role: 'error', content: msg });
        setChatStatus('Ошибка: ' + msg.split('\n')[0], 'var(--err)');
        UI.setStatus('Ошибка: ' + msg.split('\n')[0], 'err');
        UI.toast('Ошибка нейросети: ' + msg.split('\n')[0], 'err');
      } finally {
        setStreamingUI(false); abortCtrl = null; renderChat(); input.focus();
      }
    }
    function stopStream() {
      if (!streaming || !abortCtrl) return;
      abortCtrl.abort(); setChatStatus('Останавливаю…', 'var(--warn)'); stopBtn.disabled = true;
    }
    input.addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); sendMessage(); } });

    // ---------------- действия ----------------
    function newDialog() {
      if (streaming) { UI.toast('Нельзя начать новый диалог, пока идёт ответ. Нажми «Стоп».', 'warn'); return; }
      persist.messages.length = 0; renderChat(); setChatStatus('Новый диалог. Ctrl+Enter — отправить.', '');
      UI.setStatus('Начат новый диалог', '');
    }
    function copyLast() {
      let text = '';
      for (let i = persist.messages.length - 1; i >= 0; i--) if (persist.messages[i].role === 'assistant') { text = persist.messages[i].content; break; }
      if (!text) { UI.toast('Пока нет ответа, который можно скопировать', 'warn'); return; }
      UI.copyText(text, 'Ответ нейросети скопирован');
    }
    function saveChat() {
      if (!persist.messages.length) { UI.toast('Диалог пуст — сохранять нечего', 'warn'); return; }
      const lines = ['# Диалог с нейросетью — NEPHRO HUB', '', `- Провайдер: ${cfg.provider}`, `- Модель: ${cfg.model}`, ''];
      for (const m of persist.messages) { lines.push(m.role === 'user' ? '## ▸ Ты' : m.role === 'assistant' ? '## ◆ Нейросеть' : '## ⚠ Ошибка', '', m.content, ''); }
      UI.download('nephro_chat.md', lines.join('\n'), 'text/markdown;charset=utf-8');
      UI.setStatus('Диалог сохранён: nephro_chat.md', 'good');
    }
    function sendAsclFromAnswer() {
      if (streaming) { UI.toast('Дождись конца ответа', 'warn'); return; }
      let blocks = [];
      for (let i = persist.messages.length - 1; i >= 0 && !blocks.length; i--) {
        if (persist.messages[i].role === 'assistant') blocks = L.extractAscBlocks(persist.messages[i].content);
      }
      if (!blocks.length) { setChatStatus('В ответе нет ASCL-кода. Включи «ASCL-промпт» и попроси нарисовать картинку кодом.', 'var(--warn)'); UI.toast('В ответе нет ASCL-кода', 'warn'); return; }
      const code = blocks[blocks.length - 1];
      NS.App.navigate('ascl');
      setTimeout(() => { if (NS.ViewActions.loadCode) NS.ViewActions.loadCode(code, 'из ответа нейросети'); }, 120);
      setChatStatus(`ASCL-код из ответа (${code.length} символов) открыт в разделе ASCL`, 'var(--good)');
    }
    async function attachImageAscl() {
      if (streaming) { UI.toast('Дождись конца ответа или нажми «Стоп»', 'warn'); return; }
      const f = await UI.pickFile('image/*');
      if (!f) return;
      UI.setStatus('Кодирую картинку в ASCL…', 'busy');
      try {
        const img = await UI.loadImageFile(f);
        const imgData = { width: img.width, height: img.height, data: img.data };
        const res = A.decodeImageData(imgData, { gridMode: 'fit', cols: 44, resample: 'BOX', form: 'custom', colorStyle: 'ascl', maxColors: 24, outFormat: 'png', pixelX: 8, pixelY: 8, header: false, comments: true }, img.name);
        const block = `\n[Картинка «${img.name}» в формате ASCL — нарисуй, опиши или улучши её]\n\`\`\`ascl\n${res.code.replace(/\n+$/, '')}\n\`\`\`\n`;
        input.value = (input.value ? input.value.replace(/\n*$/, '\n') : '') + block.replace(/^\n/, '');
        input.scrollTop = input.scrollHeight;
        setChatStatus(`Картинка «${img.name}» добавлена в сообщение как ASCL-код (${res.code.length} символов).`, 'var(--good)');
        UI.setStatus(`Картинка закодирована в ASCL: ${res.code.length} символов`, 'good');
        UI.toast('Картинка добавлена в сообщение как ASCL-код', 'good');
      } catch (e) { UI.toast('Не удалось закодировать картинку: ' + e.message, 'err'); UI.setStatus(e.message, 'err'); }
    }
    function injectAsclPrompt() { sysText.value = A.prompt; collectCfg(true); UI.toast('ASCL-промпт установлен в системный промпт — модель будет рисовать картинки кодом', 'good'); }

    NS.ViewActions.asclPrompt = injectAsclPrompt;
    NS.ViewActions.testConnection = testConnection;
    NS.ViewActions.newDialog = newDialog;

    UI.onCleanup(() => { if (abortCtrl) { try { abortCtrl.abort(); } catch (e) { /* ignore */ } } });
    renderChat();
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
