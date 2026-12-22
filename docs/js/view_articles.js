/* NEPHRO HUB — статьи и руководства. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;

  function tr(s) { return NS.I18N ? NS.I18N.t(s) : s; }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е'); }
  function getParam(name) {
    try {
      const re = new RegExp('[?&]' + name + '=([^&]*)');
      const m = re.exec(location.hash);
      return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
    } catch (e) { return ''; }
  }

  NS.Views.articles = function (mount) {
    let langHandler = null;
    function cleanup() { if (langHandler) { window.removeEventListener('nephro:lang', langHandler); langHandler = null; } }
    UI.onCleanup(cleanup);

    function draw() {
      cleanup();
      UI.clear(mount);
      const articles = Array.isArray(NS.ARTICLES) ? NS.ARTICLES : [];
      const id = getParam('id');
      if (id) {
        const art = articles.find(a => a.id === id);
        if (!art) {
          mount.appendChild(h('div', { class: 'card' },
            h('div', { class: 'card-title' }, tr('Статья не найдена')),
            h('a', { class: 'btn small', href: '#/articles' }, '← ' + tr('Все статьи'))));
          UI.setStatus('Статья не найдена', 'warn');
          return;
        }
        mount.appendChild(h('div', { class: 'row', style: { marginBottom: '12px' } },
          h('a', { class: 'btn small ghost', href: '#/articles' }, '← ' + tr('Все статьи')),
          h('a', { class: 'btn small ghost', href: '#/search?q=' + encodeURIComponent(art.title) }, tr('Искать по сайту'))));
        mount.appendChild(h('article', { class: 'card article-view' },
          h('div', { class: 'article-meta' }, h('span', { class: 'status-pill' }, tr(art.category || 'Статья')), ' · ', art.date || ''),
          h('h2', { style: { margin: '8px 0 12px' } }, art.title || ''),
          h('div', { html: UI.renderMarkdown(art.content || '') })));
        const others = articles.filter(a => a.id !== art.id).slice(0, 4);
        if (others.length) {
          mount.appendChild(h('h2', { style: { marginTop: '20px' } }, tr('Другие статьи')));
          mount.appendChild(h('div', { class: 'article-grid' }, others.map(a => articleCard(a))));
        }
        document.title = (art.title || 'Статья') + ' — NEPHRO HUB';
        UI.setStatus('Статья: ' + (art.title || ''), '');
        return;
      }

      let query = getParam('q');
      const input = h('input', { type: 'search', placeholder: 'Поиск по статьям…', autocomplete: 'off', spellcheck: 'false' });
      input.value = query;
      const listBox = h('div', { class: 'article-grid' });
      const meta = h('div', { class: 'search-meta' });
      const cats = Array.from(new Set(articles.map(a => a.category || 'Статья')));
      const chips = h('div', { class: 'search-chips' });
      let activeCat = '';

      function filtered() {
        const tokens = norm(query).split(/\s+/).filter(Boolean);
        return articles.filter(a => {
          if (activeCat && (a.category || 'Статья') !== activeCat) return false;
          if (!tokens.length) return true;
          const hay = norm([a.title, a.excerpt, a.category, (a.keywords || []).join(' '), a.content].join(' '));
          return tokens.every(t => hay.includes(t));
        });
      }
      function drawList() {
        UI.clear(listBox);
        const items = filtered();
        meta.textContent = tr('Найдено') + ': ' + items.length;
        if (!items.length) {
          listBox.appendChild(h('div', { class: 'card' }, h('div', { class: 'hint' }, tr('Ничего не найдено. Попробуйте другой запрос.'))));
          return;
        }
        for (const a of items) listBox.appendChild(articleCard(a));
      }
      function drawChips() {
        UI.clear(chips);
        const all = [['', 'Все'], ...cats.map(c => [c, c])];
        for (const [val, label] of all) {
          chips.appendChild(h('button', { class: 'btn small' + (activeCat === val ? ' active-toggle' : ' ghost'), onclick: () => { activeCat = val; drawChips(); drawList(); } }, tr(label)));
        }
      }
      input.addEventListener('input', () => {
        query = input.value;
        try { history.replaceState(null, '', '#/articles' + (query.trim() ? '?q=' + encodeURIComponent(query) : '')); } catch (e) { /* ignore */ }
        drawList();
      });
      mount.appendChild(h('div', { class: 'card', style: { marginBottom: '16px' } },
        h('div', { class: 'card-title' }, tr('Статьи и руководства')),
        h('div', { class: 'search-box' }, input,
          h('button', { class: 'btn small', onclick: () => { input.value = ''; query = ''; drawList(); input.focus(); } }, tr('Очистить'))),
        h('div', { class: 'hint' }, tr('Встроенные статьи о возможностях Nephro Hub: ASCL, нейросеть, пароли, поиск, градиенты и стиль текста.')),
        chips));
      mount.appendChild(meta);
      mount.appendChild(listBox);
      drawChips(); drawList();
      langHandler = () => draw();
      window.addEventListener('nephro:lang', langHandler);
      UI.setStatus('Готово', '');
    }

    function articleCard(a) {
      const href = '#/articles?id=' + encodeURIComponent(a.id);
      return h('a', { class: 'article-card', href },
        h('div', { class: 'article-meta' }, h('span', { class: 'status-pill' }, tr(a.category || 'Статья')), ' · ', a.date || ''),
        h('div', { class: 'article-title' }, a.title || ''),
        h('div', { class: 'article-excerpt' }, a.excerpt || ''),
        h('div', { class: 'article-read' }, tr('Читать') + ' →'));
    }

    draw();
  };
})(typeof window !== 'undefined' ? window : globalThis);
