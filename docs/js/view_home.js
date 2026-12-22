/* NEPHRO HUB — главная страница: поиск, быстрые плитки и статьи. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;

  function tr(s) { return NS.I18N ? NS.I18N.t(s) : s; }

  NS.Views.home = function (mount) {
    let mode = 'all';
    const modes = [['all', 'Везде'], ['site', 'Сайт'], ['web', 'Интернет'], ['wiki', 'Википедия'], ['articles', 'Статьи']];
    const searchInput = h('input', { class: 'home-search-input', type: 'search', placeholder: 'Поиск по сайту, интернету, Википедии и статьям…', 'aria-label': 'Поиск', autocomplete: 'off', spellcheck: 'false' });
    const modeBox = h('div', { class: 'home-modes' });

    function drawModes() {
      UI.clear(modeBox);
      for (const [k, label] of modes) {
        modeBox.appendChild(h('button', { class: 'home-mode' + (mode === k ? ' active' : ''), onclick: () => { mode = k; drawModes(); searchInput.focus(); } }, tr(label)));
      }
    }

    function goSearch() {
      const q = searchInput.value.trim();
      if (mode === 'wiki') {
        location.hash = '#/wikipedia' + (q ? '?lang=' + encodeURIComponent((NS.I18N && NS.I18N.lang) || 'ru') + '&q=' + encodeURIComponent(q) : '');
      } else if (mode === 'articles') {
        location.hash = '#/articles' + (q ? '?q=' + encodeURIComponent(q) : '');
      } else {
        const m = mode === 'site' ? 'site' : mode === 'web' ? 'web' : 'all';
        location.hash = '#/search' + (q ? '?q=' + encodeURIComponent(q) + (m !== 'all' ? '&mode=' + m : '') : '');
      }
    }

    function lucky() {
      const articles = Array.isArray(NS.ARTICLES) ? NS.ARTICLES : [];
      const routes = ['ascl', 'text', 'image', 'model', 'neural', 'passwords', 'gradients', 'translate', 'calculator', 'tools', 'wikipedia', 'articles'];
      if (articles.length && Math.random() < 0.5) {
        const a = articles[Math.floor(Math.random() * articles.length)];
        location.hash = '#/articles?id=' + encodeURIComponent(a.id);
      } else {
        const r = routes[Math.floor(Math.random() * routes.length)];
        location.hash = '#/' + r;
      }
    }

    searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goSearch(); } });

    const hero = h('section', { class: 'home-hero' },
      h('div', { class: 'home-brand' }, 'Nephro Hub'),
      h('div', { class: 'home-tagline' }, tr('Поиск по сайту, интернету, Википедии и статьям — и все инструменты в одном месте')),
      h('div', { class: 'home-search-form' },
        searchInput,
        h('button', { class: 'btn primary', onclick: goSearch }, tr('Найти')),
        h('button', { class: 'btn ghost', onclick: lucky }, tr('Мне повезёт'))),
      modeBox,
      h('div', { class: 'home-quick-links' },
        h('a', { href: '#/search' }, tr('Поиск')),
        h('a', { href: '#/wikipedia' }, tr('Википедия')),
        h('a', { href: '#/articles' }, tr('Статьи')),
        h('a', { href: '#/versions' }, tr('История версий')),
        h('a', { href: '#/api' }, 'API'),
        h('a', { href: 'https://github.com/AlexStar500/nephro', target: '_blank', rel: 'noopener' }, 'GitHub')));

    const tiles = [
      ['ascl', '◈', 'ASCL', 'Компилятор и декодер: картинка ⇄ код'],
      ['text', '✦', 'Текст', 'Генератор, шаблоны промптов, операции'],
      ['image', '◐', 'Изображения', 'Сглаживание, фильтры, палитра, ASCII'],
      ['model', '⬢', '3D', 'Процедурные модели и экспорт OBJ / STL / GLTF'],
      ['neural', '✹', 'Нейросеть', '16 провайдеров, ключ в браузере, стиль текста'],
      ['articles', '✎', 'Статьи', 'Руководства по возможностям Nephro Hub'],
      ['wikipedia', '📖', 'Википедия', 'Поиск и чтение статей на разных языках'],
      ['passwords', '⚿', 'Пароли', 'Проверка надёжности, генератор, утечки'],
      ['gradients', '◩', 'Градиенты', 'CSS-градиенты и экспорт в PNG'],
      ['translate', '⇄', 'Перевод', '90+ языков, быстрые пары'],
      ['calculator', '∑', 'Калькулятор', 'Выражения, функции, история'],
      ['search', '🔍', 'Поиск', 'Сайт, DuckDuckGo и Википедия'],
      ['tools', '⚙', 'Утилиты', 'Цвет, JSON, даты, единицы, QR, шифры, таймер, блокнот'],
      ['versions', '◷', 'Версии', 'Что нового в 1.2.1, 1.2.0 и 1.1.0'],
      ['api', '⌘', 'API', 'Статические файлы для curl']
    ];
    const tileGrid = h('div', { class: 'home-tiles' }, tiles.map(([route, icon, title, desc]) =>
      h('button', { class: 'home-tile', onclick: () => NS.App.navigate(route) },
        h('span', { class: 'home-tile-icon' }, icon),
        h('span', { class: 'home-tile-body' },
          h('span', { class: 'home-tile-title' }, tr(title)),
          h('span', { class: 'home-tile-desc' }, tr(desc))))));

    const articles = (Array.isArray(NS.ARTICLES) ? NS.ARTICLES.slice(0, 3) : []);
    const articlesBox = h('section', { class: 'home-section' },
      h('div', { class: 'home-section-head' },
        h('h2', {}, tr('Статьи')),
        h('a', { href: '#/articles' }, tr('Все статьи') + ' →')),
      h('div', { class: 'article-grid' }, articles.map(a => h('a', { class: 'article-card', href: '#/articles?id=' + encodeURIComponent(a.id) },
        h('div', { class: 'article-meta' }, h('span', { class: 'status-pill' }, tr(a.category || 'Статья')), ' · ', a.date || ''),
        h('div', { class: 'article-title' }, a.title || ''),
        h('div', { class: 'article-excerpt' }, a.excerpt || ''),
        h('div', { class: 'article-read' }, tr('Читать') + ' →')))));

    const sections = h('section', { class: 'home-section' },
      h('div', { class: 'home-section-head' }, h('h2', {}, tr('Все разделы'))),
      tileGrid);

    mount.appendChild(h('div', { class: 'home-page home-hub' },
      hero, sections, articlesBox,
      h('div', { class: 'home-foot muted small' }, 'Nephro Hub 1.2.1 · (c) R.b.o. 2026 · ',
        h('a', { href: '#/versions' }, tr('История версий')), ' · ', h('a', { href: '#/api' }, 'API'), ' · ',
        h('a', { href: 'https://github.com/AlexStar500/nephro', target: '_blank', rel: 'noopener' }, 'GitHub'))));

    drawModes();
    const onLang = () => {
      window.removeEventListener('nephro:lang', onLang);
      UI.clear(mount);
      NS.Views.home(mount);
    };
    window.addEventListener('nephro:lang', onLang);
    UI.onCleanup(() => window.removeEventListener('nephro:lang', onLang));
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
