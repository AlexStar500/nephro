/* NEPHRO HUB — Википедия: поиск и чтение статей. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;

  function tr(s) { return NS.I18N ? NS.I18N.t(s) : s; }
  function getParam(name) {
    try {
      const re = new RegExp('[?&]' + name + '=([^&]*)');
      const m = re.exec(location.hash);
      return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
    } catch (e) { return ''; }
  }
  function setHash(params) {
    const p = new URLSearchParams();
    for (const k of Object.keys(params)) if (params[k]) p.set(k, params[k]);
    const s = p.toString();
    location.hash = '#/wikipedia' + (s ? '?' + s : '');
  }

  NS.Views.wikipedia = function (mount) {
    let langHandler = null;
    let ctrl = null;
    function cleanup() {
      if (ctrl) { try { ctrl.abort(); } catch (e) { /* ignore */ } ctrl = null; }
      if (langHandler) { window.removeEventListener('nephro:lang', langHandler); langHandler = null; }
    }
    UI.onCleanup(cleanup);

    function draw() {
      cleanup();
      UI.clear(mount);
      const lang = getParam('lang') || 'ru';
      const title = getParam('title');
      const q = getParam('q');
      if (title) drawArticle(lang, title, q);
      else drawSearch(lang, q);
      langHandler = () => draw();
      window.addEventListener('nephro:lang', langHandler);
    }

    function drawSearch(lang, q) {
      const input = h('input', { type: 'search', placeholder: 'Что найти в Википедии?', autocomplete: 'off', spellcheck: 'false' });
      input.value = q || '';
      const langSel = h('select', { style: { width: 'auto' } }, NS.Wiki.LANGS.map(([code, label]) => h('option', { value: code, selected: code === lang }, label)));
      const results = h('div', {});
      const meta = h('div', { class: 'search-meta' });
      const status = h('div', { class: 'hint', style: { marginBottom: '10px' } }, '');
      function go() {
        const qq = input.value.trim();
        setHash({ lang: langSel.value, q: qq });
      }
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      langSel.addEventListener('change', () => { if (q || input.value.trim()) go(); else setHash({ lang: langSel.value }); });
      const quick = ['Python', 'Кофе', 'ASCL', 'Нейросеть', 'DuckDuckGo'];
      const chips = h('div', { class: 'search-chips' }, quick.map(word => h('button', { class: 'btn small ghost', onclick: () => { input.value = word; go(); } }, word)));

      mount.appendChild(h('div', { class: 'card', style: { marginBottom: '16px' } },
        h('div', { class: 'card-title' }, tr('Википедия')),
        h('div', { class: 'search-box' },
          input, langSel,
          h('button', { class: 'btn primary small', onclick: go }, tr('Найти')),
          h('button', { class: 'btn small', onclick: () => { input.value = ''; setHash({ lang: langSel.value }); input.focus(); } }, tr('Очистить'))),
        h('div', { class: 'hint' }, tr('Поиск и чтение статей Википедии через MediaWiki API. Выберите язык: русский, английский, польский и другие. Текст статей остаётся на языке Википедии.')),
        chips));
      mount.appendChild(meta); mount.appendChild(status); mount.appendChild(results);

      if (!q || !q.trim()) {
        status.textContent = tr('Введите запрос, чтобы найти статьи в Википедии.');
        UI.setStatus('Готово', '');
        setTimeout(() => input.focus(), 30);
        return;
      }
      meta.textContent = tr('Ищу в Википедии…');
      ctrl = new AbortController();
      const myCtrl = ctrl;
      NS.Wiki.search(lang, q, 10, { signal: myCtrl.signal, timeout: 20 }).then(items => {
        if (myCtrl.signal.aborted) return;
        UI.clear(results);
        meta.textContent = tr('Найдено') + ': ' + items.length;
        status.textContent = '';
        if (!items.length) {
          results.appendChild(h('div', { class: 'card' }, h('div', { class: 'hint' }, tr('Ничего не найдено. Попробуйте другой запрос.'))));
          return;
        }
        const box = h('div', { 'data-no-i18n': '' });
        for (const it of items) {
          const href = '#/wikipedia?lang=' + encodeURIComponent(lang) + '&title=' + encodeURIComponent(it.title) + '&q=' + encodeURIComponent(q);
          box.appendChild(h('a', { class: 'search-item', href },
            h('span', { class: 'search-type' }, tr('Википедия')),
            h('span', {},
              h('div', { class: 'search-title' }, it.title),
              h('div', { class: 'search-desc' }, it.snippet)),
            h('span', { class: 'search-arrow' }, '→')));
        }
        results.appendChild(box);
        results.appendChild(h('div', { class: 'row', style: { marginTop: '10px' } },
          h('a', { class: 'btn small ghost', href: NS.Wiki.searchUrl(lang, q), target: '_blank', rel: 'noopener' }, tr('Открыть поиск в Википедии') + ' ↗')));
        UI.setStatus('Википедия: найдено ' + items.length, 'good');
      }).catch(err => {
        if (err && err.name === 'AbortError') return;
        if (myCtrl.signal.aborted) return;
        meta.textContent = '';
        status.textContent = '⚠ ' + tr(err && err.message ? err.message : 'Ошибка Википедии');
        UI.setStatus('Ошибка Википедии', 'err');
      });
      UI.setStatus('Поиск в Википедии…', 'busy');
    }

    function drawArticle(lang, title, q) {
      const backHash = '#/wikipedia?lang=' + encodeURIComponent(lang) + (q ? '&q=' + encodeURIComponent(q) : '');
      mount.appendChild(h('div', { class: 'row', style: { marginBottom: '12px' } },
        h('a', { class: 'btn small ghost', href: backHash }, '← ' + tr('К поиску')),
        h('span', { class: 'status-pill' }, lang.toUpperCase()),
        h('span', { class: 'hint' }, tr('Статья из Википедии'))));
      const loading = h('div', { class: 'card' }, h('div', { class: 'hint' }, tr('Загружаю статью из Википедии…')));
      mount.appendChild(loading);
      UI.setStatus('Загрузка статьи…', 'busy');
      ctrl = new AbortController();
      const myCtrl = ctrl;
      NS.Wiki.getPage(lang, title, { signal: myCtrl.signal, timeout: 25 }).then(page => {
        if (myCtrl.signal.aborted) return;
        UI.clear(mount);
        mount.appendChild(h('div', { class: 'row', style: { marginBottom: '12px', flexWrap: 'wrap' } },
          h('a', { class: 'btn small ghost', href: backHash }, '← ' + tr('К поиску')),
          h('span', { class: 'status-pill' }, lang.toUpperCase()),
          h('a', { class: 'btn small cyan', href: page.url, target: '_blank', rel: 'noopener' }, tr('Открыть в Википедии') + ' ↗')));
        const extract = page.extract || '';
        const shown = extract.length > 16000 ? extract.slice(0, 16000) + '\n\n…' : extract;
        const card = h('article', { class: 'card wiki-article', 'data-no-i18n': '' },
          h('h2', { style: { margin: '0 0 12px' } }, page.title),
          page.thumbnail ? h('img', { class: 'wiki-thumb', src: page.thumbnail, alt: page.title, loading: 'lazy' }) : null,
          h('div', { class: 'wiki-text' }, shown || tr('Нет текста статьи.')));
        mount.appendChild(card);
        if (extract.length > 16000) {
          mount.appendChild(h('div', { class: 'row', style: { marginTop: '10px' } },
            h('a', { class: 'btn small ghost', href: page.url, target: '_blank', rel: 'noopener' }, tr('Читать полностью в Википедии') + ' ↗')));
        }
        document.title = page.title + ' — Википедия — NEPHRO HUB';
        UI.setStatus('Статья: ' + page.title, 'good');
      }).catch(err => {
        if (err && err.name === 'AbortError') return;
        if (myCtrl.signal.aborted) return;
        UI.clear(mount);
        mount.appendChild(h('div', { class: 'card' },
          h('div', { class: 'card-title' }, tr('Не удалось открыть статью')),
          h('div', { class: 'hint err' }, '⚠ ' + tr(err && err.message ? err.message : 'Ошибка Википедии')),
          h('div', { class: 'row', style: { marginTop: '10px' } },
            h('a', { class: 'btn small ghost', href: backHash }, '← ' + tr('К поиску')),
            h('a', { class: 'btn small cyan', href: NS.Wiki.pageUrl(lang, title), target: '_blank', rel: 'noopener' }, tr('Открыть в Википедии') + ' ↗'))));
        UI.setStatus('Ошибка Википедии', 'err');
      });
    }

    draw();
  };
})(typeof window !== 'undefined' ? window : globalThis);
