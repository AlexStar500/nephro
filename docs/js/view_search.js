/* NEPHRO STUDIO — поиск по сайту и глобальный поиск через DuckDuckGo. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;

  function tr(s) { return NS.I18N ? NS.I18N.t(s) : s; }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е'); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  const TOOL_TABS = [
    ['color', 'Цвет и палитры', 'HEX, RGB, HSL, HSV, гармонии, контраст WCAG, палитра из картинки', 'цвет палитра hex rgb hsl контраст wcag'],
    ['text', 'Кодировки и JSON', 'Base64, URL, HEX, двоичный код, хеши MD5/SHA, форматирование и проверка JSON', 'base64 url hex binary json хеш md5 sha кодировка'],
    ['gen', 'Генератор', 'Пароли, UUID v4, имена, системы счисления', 'пароль uuid имя число системы счисления генератор'],
    ['random', 'Случайное', 'Случайные числа, кубики, перемешивание списка, выбор из списка', 'случайное число кубики кости перемешать выбор список'],
    ['dates', 'Даты и время', 'Timestamp, ISO, Unix, локальное и UTC время, разница дат', 'дата время timestamp unix iso календарь разница'],
    ['units', 'Единицы', 'Длина, масса, температура, данные, время, скорость, площадь', 'единицы конвертер длина масса температура байты скорость площадь'],
    ['jwt', 'JWT и URL', 'JWT-декодер, разбор URL, текст ⇄ HEX и двоичный код', 'jwt токен url ссылка параметры hex двоичный'],
    ['qr', 'QR-код', 'Генератор QR-кодов с выбором размера и скачиванием PNG', 'qr код ссылка png генератор'],
    ['ciphers', 'Шифры и коды', 'Шифр Цезаря, ROT13, азбука Морзе, римские числа, HTML-сущности', 'шифр цезарь rot13 морзе римские html сущности'],
    ['timer', 'Таймер и секундомер', 'Обратный отсчёт, пресеты, секундомер с кругами', 'таймер секундомер отсчёт время круги'],
    ['notes', 'Блокнот', 'Заметки с автосохранением в браузере и экспортом в .txt', 'блокнот заметки текст сохранить txt']
  ];

  const API_ENDPOINTS = [
    ['/api/health.json', 'Статус и версия'],
    ['/api/changelog.json', 'История версий'],
    ['/api/catalog.json', 'Каталог: разделы, фильтры, генераторы, шаблоны, примеры'],
    ['/api/ascl/prompt.txt', 'ASCL-промпт для нейросети'],
    ['/api/ascl/examples/index.json', 'Список встроенных примеров ASCL'],
    ['/api/image/ops.json', 'Список фильтров и их параметров'],
    ['/api/image/demo.png', 'Демо-картинка «Закат над морем»'],
    ['/api/model/generators.json', '3D-генераторы и параметры'],
    ['/api/model/samples.json', 'Список 3D-сэмплов'],
    ['/api/text/templates.json', 'Шаблоны промптов'],
    ['/api/text/operations.json', 'Текстовые операции'],
    ['/api/README.txt', 'Краткая справка по статическим файлам']
  ];

  function buildIndex() {
    const entries = [];
    const app = NS.App || {};
    const nav = Array.isArray(app.NAV) ? app.NAV : [];
    for (const n of nav) {
      entries.push({ type: 'Раздел', title: n.title, desc: n.sub || '', keywords: [n.label, n.route, 'раздел'], run: () => app.navigate(n.route) });
    }
    for (const [key, title, desc, kw] of TOOL_TABS) {
      entries.push({ type: 'Инструмент', title, desc, keywords: [kw, 'утилиты', 'tools'], run: () => app.action('tools', 'toolsTab', key) });
    }
    const examples = (NS.DATA && NS.DATA.examples) || {};
    for (const name of Object.keys(examples)) {
      entries.push({ type: 'Пример ASCL', title: name, desc: 'Встроенный пример кода ASCL — открыть в разделе ASCL', keywords: ['ascl', 'пример', 'example', name],
        run: () => app.action('ascl', 'loadExample', name) });
    }
    const templates = (NS.DATA && NS.DATA.templates) || [];
    templates.forEach((t, i) => {
      entries.push({ type: 'Шаблон', title: t.title || 'Шаблон', desc: t.hint || '', keywords: ['промпт', 'шаблон', 'текст', t.title || ''],
        run: () => app.action('text', 'template', i) });
    });
    for (const [path, desc] of API_ENDPOINTS) {
      entries.push({ type: 'API', title: path, desc, keywords: ['api', 'curl', 'get', path], run: () => app.navigate('api') });
    }
    const versions = (NS.DATA && NS.DATA.changelog) || [];
    for (const v of versions) {
      entries.push({ type: 'Версия', title: 'v' + v.version, desc: v.title || '', keywords: ['версия', 'история', 'обновление', 'changelog', v.version || '', v.date || ''],
        run: () => app.navigate('versions') });
    }
    if (typeof app.commands === 'function') {
      for (const c of app.commands()) {
        if (/^Перейти:/.test(c.title)) continue;
        entries.push({ type: 'Команда', title: c.title, desc: c.hint ? 'Клавиша: ' + c.hint : 'Команда палитры', keywords: ['команда', 'палитра', c.title], run: c.run });
      }
    }
    for (const e of entries) {
      const kw = e.keywords || [];
      const D = NS.I18N_DATA || { en: {}, pl: {} };
      const trKw = kw.map(k => tr(k)).join(' ');
      const allKw = kw.map(k => [D.en && D.en[k], D.pl && D.pl[k]].filter(Boolean).join(' ')).join(' ');
      const kwWords = kw.join(' ').split(/\s+/).filter(Boolean);
      const wordVariants = kwWords.map(w => [w, tr(w), D.en && D.en[w], D.pl && D.pl[w]].filter(Boolean).join(' ')).join(' ');
      e._title = norm([e.title, tr(e.title), D.en && D.en[e.title], D.pl && D.pl[e.title]].filter(Boolean).join(' '));
      e._desc = norm([e.desc, tr(e.desc), D.en && D.en[e.desc], D.pl && D.pl[e.desc]].filter(Boolean).join(' '));
      e._kw = norm([kw.join(' '), trKw, allKw, wordVariants].filter(Boolean).join(' '));
      e._hay = [e._title, e._desc, e._kw].join(' ');
    }
    return entries;
  }

  function searchEntries(index, query) {
    const tokens = norm(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    const out = [];
    for (const e of index) {
      if (!tokens.every(t => e._hay.includes(t))) continue;
      let score = 0;
      for (const t of tokens) {
        if (e._title === t) score += 30;
        else if (e._title.startsWith(t)) score += 18;
        else if (e._title.includes(t)) score += 12;
        if (e._desc.includes(t)) score += 5;
        if (e._kw.includes(t)) score += 3;
      }
      if (score > 0) out.push({ entry: e, score });
    }
    out.sort((a, b) => b.score - a.score || a.entry.type.localeCompare(b.entry.type));
    return out.slice(0, 80).map(x => x.entry);
  }

  function highlight(text, tokens) {
    const safe = UI.esc(text);
    if (!tokens.length) return safe;
    const re = new RegExp('(' + tokens.map(escRe).join('|') + ')', 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function domainOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  NS.Views.search = function (mount) {
    let index = buildIndex();
    let query = '';
    let mode = 'all';
    try {
      const m = /[?&]q=([^&]*)/.exec(location.hash);
      if (m) query = decodeURIComponent(m[1].replace(/\+/g, ' '));
      const mm = /[?&]mode=(site|web|all)/.exec(location.hash);
      if (mm) mode = mm[1];
    } catch (e) { query = ''; }
    const gs = document.getElementById('globalSearch');
    if (gs) gs.value = query;

    const input = h('input', { type: 'search', placeholder: 'Что найти? Например: пароль, QR, калькулятор, JSON…', autocomplete: 'off', spellcheck: 'false' });
    input.value = query;
    const meta = h('div', { class: 'search-meta' });
    const results = h('div', {});
    const webBox = h('div', {});
    const chips = h('div', { class: 'search-chips' });
    const modeBox = h('div', { class: 'row', style: { marginTop: '10px' } });

    const webCache = new Map();
    let webState = { query: '', loading: false, error: '', data: null };
    let webCtrl = null;
    let webTimer = 0;

    function setQuery(q, updateUrl) {
      query = q;
      if (gs) gs.value = q;
      if (updateUrl) {
        try { history.replaceState(null, '', '#/search' + (q.trim() ? '?q=' + encodeURIComponent(q) : '')); } catch (e) { /* ignore */ }
      }
      drawResults();
      scheduleWeb();
    }

    function setMode(m) {
      mode = m;
      drawModes();
      drawResults();
      scheduleWeb();
    }

    function drawModes() {
      UI.clear(modeBox);
      const items = [['all', 'Везде'], ['site', 'По сайту'], ['web', 'В интернете (DuckDuckGo)']];
      for (const [k, label] of items) {
        modeBox.appendChild(h('button', { class: 'btn small' + (mode === k ? ' active-toggle' : ' ghost'), onclick: () => setMode(k) }, tr(label)));
      }
    }

    function drawResults() {
      const q = query.trim();
      const tokens = norm(q).split(/\s+/).filter(Boolean);
      UI.clear(results);
      if (mode === 'web') { meta.textContent = ''; return; }
      if (!q) {
        meta.textContent = tr('Введите запрос — поиск идёт по разделам, инструментам, примерам ASCL, шаблонам промптов, командам и API.');
        return;
      }
      const found = searchEntries(index, q);
      if (!found.length) {
        meta.textContent = tr('Ничего не найдено. Попробуйте другой запрос.') + ' «' + q + '»';
        return;
      }
      meta.textContent = tr('Найдено') + ': ' + found.length;
      for (const e of found) {
        const title = tr(e.title);
        const desc = tr(e.desc);
        const btn = h('button', { class: 'search-item', onclick: () => { if (e.run) e.run(); else if (e.route) NS.App.navigate(e.route); } },
          h('span', { class: 'search-type' }, tr(e.type)),
          h('span', {},
            h('div', { class: 'search-title', html: highlight(title, tokens) }),
            h('div', { class: 'search-desc', html: highlight(desc, tokens) })),
          h('span', { class: 'search-arrow' }, '→'));
        results.appendChild(btn);
      }
    }

    function renderWeb() {
      UI.clear(webBox);
      const q = query.trim();
      if (mode === 'site' || !q) return;
      const full = NS.WebSearch.fullSearchUrl(q);
      webBox.appendChild(h('div', { class: 'row between', style: { marginTop: '18px', marginBottom: '10px' } },
        h('h2', { style: { margin: '0' } }, tr('В интернете · DuckDuckGo')),
        h('a', { class: 'btn small cyan', href: full, target: '_blank', rel: 'noopener' }, tr('Открыть в DuckDuckGo') + ' ↗')));
      const body = h('div', { 'data-no-i18n': '' });
      webBox.appendChild(body);
      if (webState.loading) {
        body.appendChild(h('div', { class: 'hint' }, tr('Ищу в DuckDuckGo…')));
        return;
      }
      if (webState.error) {
        body.appendChild(h('div', { class: 'hint err', style: { marginBottom: '8px' } }, '⚠ ' + tr(webState.error)));
        body.appendChild(h('div', { class: 'hint' }, tr('Можно открыть полный поиск DuckDuckGo по кнопке выше.')));
        return;
      }
      const data = webState.data;
      if (!data) return;
      let count = 0;
      if (data.answer) {
        body.appendChild(h('div', { class: 'card soft', style: { marginBottom: '10px' } },
          h('div', { class: 'card-title' }, tr('Мгновенный ответ')),
          h('div', { class: 'out-box', style: { minHeight: 'auto' } }, data.answer)));
        count++;
      }
      if (data.abstract) {
        body.appendChild(h('div', { class: 'card soft', style: { marginBottom: '10px' } },
          data.abstract.source ? h('div', { class: 'small muted' }, data.abstract.source) : null,
          h('div', { style: { marginTop: '6px', color: 'var(--text-soft)', lineHeight: '1.55' } }, data.abstract.text),
          data.abstract.url ? h('a', { class: 'btn small ghost', style: { marginTop: '10px' }, href: data.abstract.url, target: '_blank', rel: 'noopener' }, tr('Открыть источник') + ' ↗') : null));
        count++;
      }
      const addLink = (item) => {
        body.appendChild(h('a', { class: 'search-item', href: item.url, target: '_blank', rel: 'noopener' },
          h('span', { class: 'search-type' }, 'DuckDuckGo'),
          h('span', {},
            h('div', { class: 'search-title' }, item.text),
            h('div', { class: 'search-desc' }, domainOf(item.url))),
          h('span', { class: 'search-arrow' }, '↗')));
        count++;
      };
      for (const item of (data.results || [])) addLink(item);
      for (const item of (data.related || [])) addLink(item);
      if (!count) {
        body.appendChild(h('div', { class: 'hint' }, tr('DuckDuckGo не вернул мгновенных ответов. Откройте полный поиск по кнопке выше.')));
      }
    }

    function scheduleWeb() {
      clearTimeout(webTimer);
      if (webCtrl) { try { webCtrl.abort(); } catch (e) { /* ignore */ } webCtrl = null; }
      const q = query.trim();
      if (mode === 'site' || !q) {
        webState = { query: '', loading: false, error: '', data: null };
        renderWeb();
        return;
      }
      if (webCache.has(q)) {
        webState = { query: q, loading: false, error: '', data: webCache.get(q) };
        renderWeb();
        return;
      }
      webState = { query: q, loading: true, error: '', data: null };
      renderWeb();
      webTimer = setTimeout(() => fetchWeb(q), 450);
    }

    async function fetchWeb(q) {
      if (!NS.WebSearch) {
        webState = { query: q, loading: false, error: 'Глобальный поиск недоступен', data: null };
        renderWeb();
        return;
      }
      webCtrl = new AbortController();
      const ctrl = webCtrl;
      try {
        const data = await NS.WebSearch.search(q, { signal: ctrl.signal, timeout: 20 });
        if (ctrl.signal.aborted || query.trim() !== q) return;
        webCache.set(q, data);
        webState = { query: q, loading: false, error: '', data };
        renderWeb();
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (ctrl.signal.aborted || query.trim() !== q) return;
        webState = { query: q, loading: false, error: (err && err.message) ? err.message : 'Ошибка DuckDuckGo', data: null };
        renderWeb();
      }
    }

    const quick = ['пароль', 'градиент', 'QR', 'ASCL', 'JSON', 'калькулятор', 'таймер', 'перевод', 'блокнот'];
    function drawChips() {
      UI.clear(chips);
      for (const q of quick) {
        chips.appendChild(h('button', { class: 'btn small ghost', onclick: () => { input.value = q; setQuery(q, true); input.focus(); } }, tr(q)));
      }
    }

    input.addEventListener('input', () => setQuery(input.value, true));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { input.value = ''; setQuery('', true); }
      else if (e.key === 'Enter') { e.preventDefault(); const first = results.querySelector('.search-item'); if (first) first.click(); }
    });

    const onLang = () => {
      index = buildIndex();
      drawModes(); drawChips(); drawResults(); renderWeb();
      if (query.trim() && mode !== 'site' && !webCache.has(query.trim())) scheduleWeb();
    };
    window.addEventListener('nephro:lang', onLang);
    UI.onCleanup(() => {
      window.removeEventListener('nephro:lang', onLang);
      clearTimeout(webTimer);
      if (webCtrl) { try { webCtrl.abort(); } catch (e) { /* ignore */ } }
    });

    mount.appendChild(h('div', { class: 'card', style: { marginBottom: '16px' } },
      h('div', { class: 'card-title' }, 'Поиск по сайту и в интернете'),
      h('div', { class: 'search-box' }, input,
        h('button', { class: 'btn small', onclick: () => { input.value = ''; setQuery('', true); input.focus(); } }, 'Очистить')),
      h('div', { class: 'hint' }, 'Ищет по разделам, вкладкам утилит, примерам ASCL, шаблонам промптов, командам палитры, версиям и файлам API. Глобальный поиск — через DuckDuckGo: мгновенные ответы, связанные темы и переход к полному поиску.'),
      modeBox, chips));
    mount.appendChild(h('div', {}, meta, results, webBox));

    drawModes(); drawChips(); drawResults();
    if (query.trim() && mode !== 'site') scheduleWeb();
    if (!query) setTimeout(() => input.focus(), 30);
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
