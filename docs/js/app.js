/* NEPHRO HUB — роутер, палитра команд, справка. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const UI = NS.UI, h = UI.h;

  const NAV = [
    { route: 'home', icon: '⌂', label: 'Главная', title: 'Главная', sub: 'Поиск, статьи, Википедия и все инструменты Nephro Hub' },
    { route: 'search', icon: '🔍', label: 'Поиск', title: 'Поиск по сайту', sub: 'Сайт, DuckDuckGo, Википедия и статьи' },
    { route: 'ascl', icon: '◈', label: 'ASCL', title: 'ASCL', sub: 'Компилятор и декодер: картинка ⇄ код' },
    { route: 'text', icon: '✦', label: 'Текст', title: 'Текст', sub: 'Генератор текста, шаблоны промптов, операции' },
    { route: 'image', icon: '◐', label: 'Изображения', title: 'Изображения', sub: 'Сглаживание пиксель-арта, фильтры, палитра, ASCII' },
    { route: 'model', icon: '⬢', label: '3D', title: '3D', sub: 'Процедурные модели, экспорт OBJ / STL / PLY / GLTF' },
    { route: 'neural', icon: '✹', label: 'Нейросеть', title: 'Чат с нейросетью', sub: '16 провайдеров, потоковый ответ, стиль текста' },
    { route: 'articles', icon: '✎', label: 'Статьи', title: 'Статьи и руководства', sub: 'Обзоры, инструкции и советы по Nephro Hub' },
    { route: 'wikipedia', icon: '📖', label: 'Википедия', title: 'Википедия', sub: 'Поиск и чтение статей Википедии' },
    { route: 'passwords', icon: '⚿', label: 'Пароли', title: 'Пароли', sub: 'Проверка надёжности, генератор и проверка утечек' },
    { route: 'gradients', icon: '◩', label: 'Градиенты', title: 'Градиенты', sub: 'CSS-градиенты и экспорт в PNG' },
    { route: 'translate', icon: '⇄', label: 'Перевод', title: 'Перевод', sub: 'Перевод текста на 90+ языков' },
    { route: 'calculator', icon: '∑', label: 'Калькулятор', title: 'Калькулятор', sub: 'Выражения, функции, проценты и история вычислений' },
    { route: 'tools', icon: '⚙', label: 'Утилиты', title: 'Утилиты', sub: 'Цвет, кодировки, JSON, случайное, даты, единицы, JWT, QR, шифры, таймер, стиль текста, блокнот' },
    { route: 'versions', icon: '◷', label: 'Версии', title: 'История версий', sub: 'Что нового в 1.2.1, 1.2.0 и 1.1.0' },
    { route: 'api', icon: '⌘', label: 'API', title: 'API', sub: 'статические файлы для curl' }
  ];
  const ROUTES = {};
  NAV.forEach(n => { ROUTES[n.route] = n; });
  const LLM_KEY = 'nephro.llm.v1';

  NS.Views = NS.Views || {};
  NS.ViewActions = {};

  function getLLMConfig() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(LLM_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved || typeof saved !== 'object') return NS.LLM.normalizeConfig({});
    const known = saved.provider && NS.LLM.PRESETS[saved.provider];
    if (!known || !/^https:\/\//i.test(String(saved.baseUrl || ''))) {
      // старые настройки с локальным сервером больше не используются — переходим на сервис по умолчанию
      const cfg = NS.LLM.normalizeConfig(Object.assign({}, NS.LLM.defaultConfig(), { systemPrompt: saved.systemPrompt || '' }));
      try { localStorage.setItem(LLM_KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ }
      return cfg;
    }
    return NS.LLM.normalizeConfig(saved);
  }
  function saveLLMConfig(cfg) {
    const c = NS.LLM.normalizeConfig(cfg);
    try { localStorage.setItem(LLM_KEY, JSON.stringify(c)); } catch (e) { /* приватный режим */ }
    updateLLMStatus(c);
    return c;
  }
  function updateLLMStatus(cfg) {
    const el = document.getElementById('llmStatus'); if (!el) return;
    cfg = cfg || getLLMConfig();
    const info = NS.LLM.PRESETS[cfg.provider] || {};
    if (cfg.baseUrl) {
      const needKey = info.needsKey !== false && !cfg.apiKey;
      el.textContent = cfg.provider + '\n' + (needKey ? 'ключ не указан' : (cfg.model || 'модель не указана'));
      el.classList.toggle('on', !needKey);
    } else {
      el.textContent = 'нейросеть не настроена';
      el.classList.remove('on');
    }
  }

  function navigate(route) {
    if (!ROUTES[route]) route = 'home';
    const target = '#/' + route;
    if (location.hash !== target) location.hash = target;
    else render(route);
  }

  function render(route) {
    if (!ROUTES[route]) route = 'home';
    UI.runCleanups();
    NS.ViewActions = {};
    const meta = ROUTES[route];
    document.getElementById('pageTitle').textContent = meta.title;
    document.getElementById('pageSub').textContent = meta.sub;
    document.title = (route === 'home' ? '' : meta.title + ' — ') + 'NEPHRO HUB';
    UI.$$('#nav .nav-item').forEach(b => b.classList.toggle('active', b.dataset.route === route));
    const mount = document.getElementById('view');
    UI.clear(mount);
    try {
      const fn = NS.Views[route];
      if (typeof fn === 'function') fn(mount);
      else mount.appendChild(h('div', { class: 'card' }, 'Раздел не найден.'));
    } catch (err) {
      console.error('NEPHRO view error:', err);
      mount.appendChild(h('div', { class: 'card' }, h('h3', { class: 'err' }, 'Ошибка раздела'), h('pre', { class: 'out-box' }, String(err && err.stack || err))));
      UI.setStatus('Ошибка раздела: ' + (err && err.message || err), 'err');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    updateLLMStatus();
  }

  function action(route, name, ...args) {
    const run = () => {
      const fn = NS.ViewActions[name];
      if (typeof fn === 'function') { try { fn(...args); } catch (e) { UI.toast('Ошибка: ' + e.message, 'err'); console.error(e); } }
    };
    if (App.current !== route) { navigate(route); setTimeout(run, 120); }
    else run();
  }

  // ---------------- палитра команд ----------------
  function commands() {
    const list = NAV.map(n => ({ title: 'Перейти: ' + n.title, hint: '', run: () => navigate(n.route) }));
    list.push(
      { title: 'Поиск по сайту', hint: '/', run: () => navigate('search') },
      { title: 'Статьи и руководства', hint: '', run: () => navigate('articles') },
      { title: 'Википедия: поиск статей', hint: '', run: () => navigate('wikipedia') },
      { title: 'Калькулятор: открыть', hint: '', run: () => navigate('calculator') },
      { title: 'История версий', hint: '', run: () => navigate('versions') },
      { title: 'ASCL: пример heart.asc', hint: '', run: () => action('ascl', 'loadExample', 'heart.asc') },
      { title: 'ASCL: пример roblox_noob.asc', hint: '', run: () => action('ascl', 'loadExample', 'roblox_noob.asc') },
      { title: 'ASCL: промпт для нейросети', hint: '', run: () => action('ascl', 'showPrompt') },
      { title: 'ASCL: инструкция по языку', hint: '', run: () => UI.openDocModal('ASCL — инструкция', NS.DATA.instruct || '') },
      { title: 'Текст: сгенерировать', hint: '', run: () => action('text', 'generate') },
      { title: 'Текст: вставить встроенный корпус', hint: '', run: () => action('text', 'fillBuiltinCorpus') },
      { title: 'Текст: шаблоны промптов', hint: '', run: () => action('text', 'tab', 'prompt') },
      { title: 'Текст: операции', hint: '', run: () => action('text', 'tab', 'tools') },
      { title: 'Изображения: демо-картинка и сглаживание', hint: '', run: () => action('image', 'demo') },
      { title: 'Изображения: открыть файл', hint: '', run: () => action('image', 'openFile') },
      { title: '3D: случайная форма', hint: '', run: () => action('model', 'randomize') },
      { title: '3D: сохранить PNG-рендер', hint: '', run: () => action('model', 'saveRender') },
      { title: '3D: экспорт GLTF', hint: '', run: () => action('model', 'export', 'gltf') },
      { title: 'Чат: ASCL-промпт в системный', hint: '', run: () => action('neural', 'asclPrompt') },
      { title: 'Чат: проверить связь', hint: '', run: () => action('neural', 'testConnection') },
      { title: 'Пароли: сгенерировать фразу-пароль', hint: '', run: () => action('passwords', 'genPassphrase') },
      { title: 'Пароли: сгенерировать 5 паролей', hint: '', run: () => action('passwords', 'genPasswords') },
      { title: 'Градиенты: случайный градиент', hint: '', run: () => action('gradients', 'randomGradient') },
      { title: 'Градиенты: скачать PNG', hint: '', run: () => action('gradients', 'downloadGradient') },
      { title: 'Перевод: открыть переводчик', hint: '', run: () => action('translate', 'translate') },
      { title: 'Утилиты: случайный цвет', hint: '', run: () => action('tools', 'randomColor') },
      { title: 'Утилиты: сгенерировать пароли', hint: '', run: () => action('tools', 'genPasswords') },
      { title: 'Утилиты: 12 случайных имён', hint: '', run: () => action('tools', 'genNames') },
      { title: 'Утилиты: случайные числа', hint: '', run: () => action('tools', 'randomNumbers') },
      { title: 'Утилиты: QR-код', hint: '', run: () => action('tools', 'openQr') },
      { title: 'Утилиты: шифры и коды', hint: '', run: () => action('tools', 'toolsTab', 'ciphers') },
      { title: 'Утилиты: таймер', hint: '', run: () => action('tools', 'toolsTab', 'timer') },
      { title: 'Утилиты: стиль текста', hint: '', run: () => action('tools', 'toolsTab', 'style') },
      { title: 'Утилиты: блокнот', hint: '', run: () => action('tools', 'toolsTab', 'notes') },
      { title: 'Справка', hint: 'F1', run: openHelp }
    );
    return list;
  }

  let paletteOpen = false;
  function closePalette() {
    paletteOpen = false;
    const r = document.getElementById('modalRoot'); UI.clear(r);
  }
  function openPalette() {
    if (paletteOpen) { closePalette(); return; }
    UI.closeModal();
    const root = document.getElementById('modalRoot'); UI.clear(root);
    paletteOpen = true;
    const all = commands();
    let filtered = all.slice(), sel = 0;
    const listEl = h('div', { class: 'palette-list', role: 'listbox' });
    const input = h('input', { class: 'palette-input', type: 'text', placeholder: 'Поиск команды…', autocomplete: 'off', spellcheck: 'false' });
    const overlay = h('div', { class: 'overlay', style: { paddingTop: '10vh' } });
    const modal = h('div', { class: 'modal palette-modal' }, input, listEl, h('div', { class: 'palette-foot' }, '↑↓ — выбор · Enter — выполнить · Esc — закрыть'));
    overlay.appendChild(modal);
    root.appendChild(overlay);

    function draw() {
      UI.clear(listEl);
      if (!filtered.length) { listEl.appendChild(h('div', { class: 'palette-item muted' }, 'Ничего не найдено')); return; }
      filtered.forEach((c, i) => {
        const el = h('div', { class: 'palette-item' + (i === sel ? ' sel' : ''), role: 'option' },
          h('span', {}, c.title), c.hint ? h('span', { class: 'hint' }, c.hint) : null);
        el.addEventListener('mouseenter', () => { if (sel !== i) { sel = i; UI.$$('.palette-item', listEl).forEach((x, k) => x.classList.toggle('sel', k === i)); } });
        el.addEventListener('click', () => runAt(i));
        listEl.appendChild(el);
      });
      const cur = listEl.children[sel]; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    }
    function filter() {
      const q = input.value.trim().toLowerCase();
      const tokens = q.split(/\s+/).filter(Boolean);
      const tr = (s) => (NS.I18N ? NS.I18N.t(s) : s);
      filtered = all.filter(c => {
        const hay = (c.title + ' ' + (c.hint || '') + ' ' + tr(c.title) + ' ' + tr(c.hint || '')).toLowerCase();
        return tokens.every(t => hay.includes(t));
      });
      sel = 0; draw();
    }
    function runAt(i) {
      const c = filtered[i]; if (!c) return;
      closePalette();
      setTimeout(() => { try { c.run(); } catch (e) { UI.toast('Ошибка: ' + e.message, 'err'); } }, 20);
    }
    input.addEventListener('input', filter);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (filtered.length) { sel = (sel + 1) % filtered.length; draw(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (filtered.length) { sel = (sel - 1 + filtered.length) % filtered.length; draw(); } }
      else if (e.key === 'Enter') { e.preventDefault(); runAt(sel); }
      else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
    });
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closePalette(); });
    window.__nephroClosePalette = () => { if (paletteOpen) { closePalette(); return true; } return false; };
    draw();
    input.focus();
  }

  // ---------------- справка ----------------
  function openHelp() {
    const hot = [
      ['Ctrl+K', 'Палитра команд'],
      ['/', 'Поиск по сайту'],
      ['F1', 'Справка'],
      ['Esc', 'Закрыть окно или палитру'],
      ['Ctrl+Enter / F5 в ASCL', 'Пересобрать превью из кода'],
      ['Ctrl+Enter в чате', 'Отправить сообщение'],
      ['ЛКМ / колесо / двойной клик в 3D', 'Вращение, зум, сброс камеры']
    ];
    const table = h('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: '13.5px' } },
      h('tbody', {}, hot.map(([k, v]) => h('tr', {},
        h('td', { style: { padding: '6px 10px 6px 0', whiteSpace: 'nowrap', verticalAlign: 'top' } }, h('span', { class: 'kbd' }, k)),
        h('td', { style: { padding: '6px 0', color: 'var(--text-soft)' } }, v)))));
    const body = h('div', { class: 'md' },
      h('p', {}, 'Nephro Hub работает в браузере: данные не отправляются на сервер, кроме запросов к нейросети, переводчику, проверке утечек и QR-сервису.'),
      h('h3', {}, 'Горячие клавиши'), table,
      h('h3', { style: { marginTop: '16px' } }, 'Разделы'),
      h('ul', {},
        h('li', {}, h('b', {}, 'Поиск'), ' — поиск по разделам, инструментам, примерам ASCL, шаблонам, командам, API, DuckDuckGo и Википедии (строка вверху или клавиша /).'),
        h('li', {}, h('b', {}, 'ASCL'), ' — компилятор и декодер ASCL, примеры, промпт для LLM.'),
        h('li', {}, h('b', {}, 'Текст'), ' — цепь Маркова, шаблоны промптов, операции.'),
        h('li', {}, h('b', {}, 'Изображения'), ' — сглаживание пиксель-арта, фильтры, палитра, ASCII.'),
        h('li', {}, h('b', {}, '3D'), ' — генераторы форм, экспорт OBJ / STL / PLY / GLTF, PNG-рендер.'),
        h('li', {}, h('b', {}, 'Нейросеть'), ' — чат с OpenAI-совместимым API, 16 провайдеров, стиль текста и Markdown.'),
        h('li', {}, h('b', {}, 'Статьи'), ' — руководства по возможностям Nephro Hub.'),
        h('li', {}, h('b', {}, 'Википедия'), ' — поиск и чтение статей Википедии.'),
        h('li', {}, h('b', {}, 'Пароли'), ' — проверка надёжности, генератор, фразы-пароли, проверка утечек.'),
        h('li', {}, h('b', {}, 'Градиенты'), ' — CSS-градиенты, пресеты, экспорт PNG.'),
        h('li', {}, h('b', {}, 'Перевод'), ' — перевод текста на 90+ языков.'),
        h('li', {}, h('b', {}, 'Калькулятор'), ' — выражения, функции, проценты, факториал и история.'),
        h('li', {}, h('b', {}, 'Язык интерфейса'), ' — переключатель RU / EN / PL в верхней панели.'),
        h('li', {}, h('b', {}, 'Утилиты'), ' — цвет, кодировки, JSON, хеши, случайное, даты, единицы, JWT, URL, QR, шифры, таймер, стиль текста, блокнот.'),
        h('li', {}, h('b', {}, 'Версии'), ' — история изменений.'),
        h('li', {}, h('b', {}, 'API'), ' — статические файлы для curl.')));
    UI.openModal({
      title: 'Справка', body, actions: [
        h('a', { class: 'btn small ghost', href: 'https://github.com/AlexStar500/nephro', target: '_blank', rel: 'noopener' }, 'GitHub'),
        h('button', { class: 'btn small', onclick: () => UI.openDocModal('ASCL — инструкция', NS.DATA.instruct || '') }, 'Инструкция ASCL'),
        h('button', { class: 'btn small cyan', onclick: () => { UI.closeModal(); navigate('api'); } }, 'API'),
        h('button', { class: 'btn small primary', onclick: UI.closeModal }, 'Закрыть')
      ]
    });
  }

  // ---------------- инициализация ----------------
  function buildNav() {
    const nav = document.getElementById('nav'); UI.clear(nav);
    for (const n of NAV) {
      nav.appendChild(h('button', { class: 'nav-item', dataset: { route: n.route }, title: n.title, onclick: () => navigate(n.route) },
        h('span', { class: 'ic' }, n.icon), h('span', {}, n.label)));
    }
  }

  const App = { current: '', NAV, commands, getLLMConfig, saveLLMConfig, updateLLMStatus, navigate, action, openPalette, openHelp };
  NS.App = App;

  function boot() {
    buildNav();
    const sidebar = document.getElementById('sidebar');
    const menuBtn = document.getElementById('menuBtn');
    const navBackdrop = document.getElementById('navBackdrop');
    const navClose = document.getElementById('navClose');
    function openNav() {
      if (!sidebar) return;
      sidebar.classList.add('open');
      if (navBackdrop) navBackdrop.classList.add('show');
      document.body.classList.add('nav-open');
      if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
    }
    function closeNav() {
      if (!sidebar) return;
      sidebar.classList.remove('open');
      if (navBackdrop) navBackdrop.classList.remove('show');
      document.body.classList.remove('nav-open');
      if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    }
    if (menuBtn) menuBtn.addEventListener('click', () => { if (sidebar && sidebar.classList.contains('open')) closeNav(); else openNav(); });
    if (navBackdrop) navBackdrop.addEventListener('click', closeNav);
    if (navClose) navClose.addEventListener('click', closeNav);
    const navEl = document.getElementById('nav');
    if (navEl) navEl.addEventListener('click', closeNav);
    const brandEl = document.querySelector('.brand');
    if (brandEl) brandEl.addEventListener('click', closeNav);
    window.addEventListener('resize', () => { if (window.innerWidth > 960) closeNav(); });
    document.getElementById('paletteBtn').addEventListener('click', openPalette);
    document.getElementById('paletteBtn').addEventListener('mousedown', (e) => e.preventDefault());
    const gs = document.getElementById('globalSearch');
    if (gs) {
      gs.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const q = gs.value.trim();
          const target = '#/search' + (q ? '?q=' + encodeURIComponent(q) : '');
          if (location.hash === target) render('search');
          else location.hash = target;
        } else if (e.key === 'Escape') {
          gs.value = ''; gs.blur();
        }
      });
    }
    window.addEventListener('hashchange', () => {
      closeNav();
      const r = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home');
      App.current = ROUTES[r] ? r : 'home';
      render(App.current);
    });
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
      if (e.key === 'F1') { e.preventDefault(); openHelp(); return; }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = e.target;
        const tag = t && t.tagName ? t.tagName.toLowerCase() : '';
        if (tag !== 'input' && tag !== 'textarea' && tag !== 'select' && !(t && t.isContentEditable)) {
          const inp = document.getElementById('globalSearch');
          if (inp) { e.preventDefault(); inp.focus(); inp.select(); }
          return;
        }
      }
      if (e.key === 'Escape') {
        if (sidebar && sidebar.classList.contains('open')) { closeNav(); return; }
        if (window.__nephroClosePalette && window.__nephroClosePalette()) return;
        const rootEl = document.getElementById('modalRoot');
        if (rootEl && rootEl.firstChild) UI.closeModal();
      }
    });
    const r = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home');
    App.current = ROUTES[r] ? r : 'home';
    if (!location.hash) history.replaceState(null, '', '#/' + App.current);
    render(App.current);
    updateLLMStatus();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
