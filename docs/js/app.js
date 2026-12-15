/* NEPHRO STUDIO — SPA-роутер, палитра команд, справка, навигация. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const UI = NS.UI, h = UI.h;

  const NAV = [
    { route: 'home', icon: '⌂', label: 'Главная', title: 'Главная', sub: 'Нейро-мастерская: обзор, возможности и быстрый старт' },
    { route: 'ascl', icon: '◈', label: 'ASCL-лаборатория', title: 'ASCL-лаборатория', sub: 'A Script Capture Language: картинка ⇄ код, компилятор и декодер' },
    { route: 'text', icon: '✦', label: 'Текст-лаборатория', title: 'Текст-лаборатория', sub: 'Генератор текста, кузница промптов и 20+ операций' },
    { route: 'image', icon: '◐', label: 'Сглаживание и фильтры', title: 'Сглаживание и фильтры', sub: 'Пиксель-арт → гладкая картинка, 20 фильтров, палитра и ASCII-арт' },
    { route: 'model', icon: '⬢', label: '3D-лаборатория', title: '3D-лаборатория', sub: '10 генераторов, рельеф из картинки, экспорт OBJ / STL / PLY / GLTF и PNG-рендер' },
    { route: 'neural', icon: '✹', label: 'Нейро-чат', title: 'Нейро-чат', sub: 'Чат с любой нейросетью по OpenAI-совместимому API + ASCL-режим' },
    { route: 'tools', icon: '⚙', label: 'Кухня инструментов', title: 'Кухня инструментов', sub: 'Цвет, палитры, кодировки, JSON, хеши, пароли, UUID, имена и системы счисления' },
    { route: 'api', icon: '⌘', label: 'API для curl', title: 'API для curl', sub: 'Статические GET-ресурсы GitHub Pages и локальный REST-сервер для всех операций' }
  ];
  const ROUTES = {};
  NAV.forEach(n => { ROUTES[n.route] = n; });
  const LLM_KEY = 'nephro.llm.v1';
  const SHORT = { home: 'Ctrl+1', ascl: 'Ctrl+2', text: 'Ctrl+3', image: 'Ctrl+4', model: 'Ctrl+5', neural: 'Ctrl+6', tools: 'Ctrl+7', api: 'curl' };

  NS.Views = NS.Views || {};
  NS.ViewActions = {};

  function getLLMConfig() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(LLM_KEY) || 'null'); } catch (e) { saved = null; }
    return NS.LLM.normalizeConfig(saved || {});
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
    if (cfg.baseUrl) { el.textContent = '● ' + cfg.provider + '\n' + (cfg.model || 'модель не указана') + ' · ' + (cfg.apiKey ? 'с ключом' : 'без ключа'); el.classList.add('on'); }
    else { el.textContent = '○ нейросеть не настроена'; el.classList.remove('on'); }
  }

  function navigate(route) {
    if (!ROUTES[route]) route = 'home';
    const target = '#/' + route;
    if (location.hash !== target) { location.hash = target; }
    else { render(route); }
  }

  function render(route) {
    if (!ROUTES[route]) route = 'home';
    UI.runCleanups();
    NS.ViewActions = {};
    const meta = ROUTES[route];
    document.getElementById('pageTitle').textContent = meta.title;
    document.getElementById('pageSub').textContent = meta.sub;
    document.title = meta.title + ' · NEPHRO STUDIO';
    UI.$$('#nav .nav-item').forEach(b => b.classList.toggle('active', b.dataset.route === route));
    const mount = document.getElementById('view');
    UI.clear(mount);
    try {
      const fn = NS.Views[route];
      if (typeof fn === 'function') fn(mount);
      else mount.appendChild(h('div', { class: 'card' }, 'Раздел в разработке.'));
    } catch (err) {
      console.error('NEPHRO view error:', err);
      mount.appendChild(h('div', { class: 'card' }, h('h3', { class: 'err' }, 'Ошибка раздела'), h('pre', { class: 'out-box' }, String(err && err.stack || err))));
      UI.setStatus('Ошибка раздела: ' + (err && err.message || err), 'err');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    updateLLMStatus();
  }

  function registerAction(name, fn) { NS.ViewActions[name] = fn; }

  function action(route, name, ...args) {
    const run = () => {
      const fn = NS.ViewActions[name];
      if (typeof fn === 'function') { try { fn(...args); } catch (e) { UI.toast('Ошибка действия: ' + e.message, 'err'); console.error(e); } }
      else UI.toast('Действие доступно после открытия раздела', 'warn');
    };
    if (App.current !== route) { navigate(route); setTimeout(run, 120); }
    else run();
  }

  // ---------------- палитра команд ----------------
  function commands() {
    const list = NAV.map(n => ({ icon: n.icon, title: 'Перейти: ' + n.title, hint: SHORT[n.route] || '', run: () => navigate(n.route) }));
    list.push(
      { icon: '◈', title: 'ASCL: пример «сердце»', hint: 'heart.asc', run: () => action('ascl', 'loadExample', 'heart.asc') },
      { icon: '◈', title: 'ASCL: пример «роблокс»', hint: 'roblox_noob.asc', run: () => action('ascl', 'loadExample', 'roblox_noob.asc') },
      { icon: '◈', title: 'ASCL: промпт для нейросети', hint: 'LLM', run: () => action('ascl', 'showPrompt') },
      { icon: '◈', title: 'ASCL: инструкция по языку', hint: 'instruct.md', run: () => UI.openDocModal('ASCL — инструкция', NS.DATA.instruct || '') },
      { icon: '✦', title: 'Текст: сгенерировать текст', hint: 'Марков', run: () => action('text', 'generate') },
      { icon: '✦', title: 'Текст: вставить встроенный корпус', hint: 'корпус', run: () => action('text', 'fillBuiltinCorpus') },
      { icon: '✦', title: 'Текст: открыть Промпт-кузницу', hint: 'шаблоны', run: () => action('text', 'tab', 'prompt') },
      { icon: '✦', title: 'Текст: открыть Текст-инструменты', hint: 'операции', run: () => action('text', 'tab', 'tools') },
      { icon: '◐', title: 'Картинки: демо-картинка и сглаживание', hint: 'pixel art', run: () => action('image', 'demo') },
      { icon: '◐', title: 'Картинки: открыть изображение', hint: 'файл', run: () => action('image', 'openFile') },
      { icon: '⬢', title: '3D: случайная форма', hint: 'random', run: () => action('model', 'randomize') },
      { icon: '⬢', title: '3D: сохранить PNG-рендер', hint: 'render', run: () => action('model', 'saveRender') },
      { icon: '⬢', title: '3D: экспорт GLTF', hint: 'gltf', run: () => action('model', 'export', 'gltf') },
      { icon: '✹', title: 'Нейро-чат: ASCL-промпт в системный', hint: 'prompt', run: () => action('neural', 'asclPrompt') },
      { icon: '✹', title: 'Нейро-чат: проверить связь', hint: 'connection', run: () => action('neural', 'testConnection') },
      { icon: '⚙', title: 'Кухня: случайный цвет', hint: 'color', run: () => action('tools', 'randomColor') },
      { icon: '⚙', title: 'Кухня: сгенерировать пароли', hint: 'password', run: () => action('tools', 'genPasswords') },
      { icon: '⚙', title: 'Кухня: 12 случайных имён', hint: 'names', run: () => action('tools', 'genNames') },
      { icon: '?', title: 'Справка NEPHRO STUDIO', hint: 'F1', run: openHelp },
      { icon: '⌘', title: 'API для curl: документация', hint: 'REST', run: () => navigate('api') }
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
    const input = h('input', { class: 'palette-input', type: 'text', placeholder: 'Что сделать? Например: ASCL, сгладить, 3D, API, пароль…', autocomplete: 'off', spellcheck: 'false' });
    const overlay = h('div', { class: 'overlay', style: { paddingTop: '10vh' } });
    const modal = h('div', { class: 'modal palette-modal' }, input, listEl, h('div', { class: 'palette-foot' }, '↑↓ — выбор · Enter — выполнить · Esc — закрыть'));
    overlay.appendChild(modal);
    root.appendChild(overlay);

    function draw() {
      UI.clear(listEl);
      if (!filtered.length) { listEl.appendChild(h('div', { class: 'palette-item muted' }, 'Ничего не найдено — попробуй другой запрос')); return; }
      filtered.forEach((c, i) => {
        const el = h('div', { class: 'palette-item' + (i === sel ? ' sel' : ''), role: 'option' },
          h('span', { class: 'ic' }, c.icon || '›'), h('span', {}, c.title), h('span', { class: 'hint' }, c.hint || ''));
        el.addEventListener('mouseenter', () => { if (sel !== i) { sel = i; UI.$$('.palette-item', listEl).forEach((x, k) => x.classList.toggle('sel', k === i)); } });
        el.addEventListener('click', () => runAt(i));
        listEl.appendChild(el);
      });
      const cur = listEl.children[sel]; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    }
    function filter() {
      const q = input.value.trim().toLowerCase();
      const tokens = q.split(/\s+/).filter(Boolean);
      filtered = all.filter(c => tokens.every(t => (c.title + ' ' + (c.hint || '')).toLowerCase().includes(t)));
      sel = 0; draw();
    }
    function runAt(i) {
      const c = filtered[i]; if (!c) return;
      closePalette();
      setTimeout(() => { try { c.run(); } catch (e) { UI.toast('Ошибка команды: ' + e.message, 'err'); } }, 20);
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
      ['Ctrl+K', 'Палитра команд — быстрый переход и действия'],
      ['F1', 'Эта справка'],
      ['Esc', 'Закрыть окно / палитру'],
      ['Ctrl+Enter / F5 в ASCL', 'Код → картинка (пересобрать превью)'],
      ['«Картинка → Код» в ASCL', 'Открыть картинку или перетащить её на превью — код получится сам'],
      ['Ctrl+Enter в чате', 'Отправить сообщение'],
      ['ЛКМ / колесо / 2 клика в 3D', 'Вращать · зум · сбросить камеру'],
      ['Ctrl+1…7', 'Быстрый переход по разделам (если не занято браузером)']
    ];
    const table = h('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: '13.5px' } },
      h('tbody', {}, hot.map(([k, v]) => h('tr', {}, h('td', { style: { padding: '6px 10px 6px 0', whiteSpace: 'nowrap', verticalAlign: 'top' } }, h('span', { class: 'kbd' }, k)), h('td', { style: { padding: '6px 0', color: 'var(--text-soft)' } }, v)))));
    const body = h('div', { class: 'md' },
      h('p', {}, 'NEPHRO STUDIO — нейро-мастерская, которая целиком работает в браузере: ничего не устанавливается, картинки и текст не уходят на сервер. Для доступа из терминала есть curl API.'),
      h('h3', {}, 'Горячие клавиши'), table,
      h('h3', { style: { marginTop: '16px' } }, 'Разделы'),
      h('ul', {},
        h('li', {}, h('b', {}, '◈ ASCL-лаборатория'), ' — компилятор и декодер ASCL, 5 примеров, ASCL-промпт для нейросетей.'),
        h('li', {}, h('b', {}, '✦ Текст-лаборатория'), ' — цепь Маркова, 9 шаблонов промптов, 25+ операций.'),
        h('li', {}, h('b', {}, '◐ Сглаживание и фильтры'), ' — пиксель-арт → гладкая картинка, 20 фильтров, палитра, ASCII.'),
        h('li', {}, h('b', {}, '⬢ 3D-лаборатория'), ' — 10 генераторов, экспорт OBJ / STL / PLY / GLTF, PNG-рендер.'),
        h('li', {}, h('b', {}, '✹ Нейро-чат'), ' — любой OpenAI-совместимый API, стриминг, ASCL-режим.'),
        h('li', {}, h('b', {}, '⚙ Кухня инструментов'), ' — цвет, Base64/URL/JSON/хеши, пароли, UUID, числа.'),
        h('li', {}, h('b', {}, '⌘ API для curl'), ' — статические ресурсы GitHub Pages и команды локального REST-сервера.')));
    UI.openModal({
      title: 'Справка NEPHRO STUDIO · v1.0.0 Cortex', body, actions: [
        h('a', { class: 'btn small ghost', href: 'https://github.com/AlexStar500/nephro', target: '_blank', rel: 'noopener' }, 'GitHub ↗'),
        h('button', { class: 'btn small', onclick: () => UI.openDocModal('ASCL — инструкция (instruct.md)', NS.DATA.instruct || '') }, 'Инструкция ASCL'),
        h('button', { class: 'btn small cyan', onclick: () => { UI.closeModal(); navigate('api'); } }, 'API для curl'),
        h('button', { class: 'btn small primary', onclick: UI.closeModal }, 'Закрыть')
      ]
    });
  }

  // ---------------- инициализация ----------------
  function buildNav() {
    const nav = document.getElementById('nav'); UI.clear(nav);
    for (const n of NAV) {
      const b = h('button', { class: 'nav-item', dataset: { route: n.route }, title: n.title, onclick: () => navigate(n.route) },
        h('span', { class: 'ic' }, n.icon), h('span', {}, n.label), h('span', { class: 'badge' }, SHORT[n.route] || ''));
      nav.appendChild(b);
    }
  }

  const App = {
    current: '',
    getLLMConfig, saveLLMConfig, updateLLMStatus, navigate, action, registerAction, openPalette, openHelp
  };
  NS.App = App;

  function boot() {
    buildNav();
    document.getElementById('paletteBtn').addEventListener('click', openPalette);
    document.getElementById('paletteBtn').addEventListener('mousedown', (e) => e.preventDefault());
    window.addEventListener('hashchange', () => {
      const r = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home');
      App.current = ROUTES[r] ? r : 'home';
      render(App.current);
    });
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
      if (e.key === 'F1') { e.preventDefault(); openHelp(); return; }
      if (e.key === 'Escape') {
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
