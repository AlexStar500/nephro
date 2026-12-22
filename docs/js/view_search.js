/* NEPHRO STUDIO — поиск по сайту: разделы, инструменты, примеры, шаблоны, команды, API. */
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
      entries.push({ type: 'Версия', title: 'v' + v.version + ' — ' + (v.title || ''), desc: v.date || '', keywords: ['версия', 'история', 'обновление', 'changelog', v.version || ''],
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

  NS.Views.search = function (mount) {
    let index = buildIndex();
    let query = '';
    try {
      const m = /[?&]q=([^&]*)/.exec(location.hash);
      if (m) query = decodeURIComponent(m[1].replace(/\+/g, ' '));
    } catch (e) { query = ''; }
    const gs = document.getElementById('globalSearch');
    if (gs) gs.value = query;

    const input = h('input', { type: 'search', placeholder: 'Что найти? Например: пароль, QR, калькулятор, JSON…', autocomplete: 'off', spellcheck: 'false' });
    input.value = query;
    const meta = h('div', { class: 'search-meta' });
    const results = h('div', {});
    const chips = h('div', { class: 'search-chips' });

    function setQuery(q, updateUrl) {
      query = q;
      if (gs) gs.value = q;
      if (updateUrl) {
        try { history.replaceState(null, '', '#/search' + (q.trim() ? '?q=' + encodeURIComponent(q) : '')); } catch (e) { /* ignore */ }
      }
      drawResults();
    }

    function drawResults() {
      const q = query.trim();
      const tokens = norm(q).split(/\s+/).filter(Boolean);
      UI.clear(results);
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

    const onLang = () => { index = buildIndex(); drawChips(); drawResults(); };
    window.addEventListener('nephro:lang', onLang);
    UI.onCleanup(() => window.removeEventListener('nephro:lang', onLang));

    mount.appendChild(h('div', { class: 'card', style: { marginBottom: '16px' } },
      h('div', { class: 'card-title' }, 'Поиск по сайту'),
      h('div', { class: 'search-box' }, input,
        h('button', { class: 'btn small', onclick: () => { input.value = ''; setQuery('', true); input.focus(); } }, 'Очистить')),
      h('div', { class: 'hint' }, 'Ищет по разделам, вкладкам утилит, примерам ASCL, шаблонам промптов, командам палитры, версиям и файлам API. Строка поиска также есть в верхней панели, клавиша / фокусирует её.'),
      chips));
    mount.appendChild(h('div', {}, meta, results));

    drawChips();
    drawResults();
    if (!query) setTimeout(() => input.focus(), 30);
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
