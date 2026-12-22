/* NEPHRO HUB — Википедия: поиск и чтение статей через MediaWiki API. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};

  const LANGS = [
    ['ru', 'Русская'], ['en', 'English'], ['pl', 'Polska'], ['uk', 'Українська'],
    ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español']
  ];

  function apiUrl(lang, params) {
    const p = new URLSearchParams();
    p.set('action', 'query');
    p.set('format', 'json');
    p.set('origin', '*');
    p.set('utf8', '1');
    for (const k of Object.keys(params || {})) p.set(k, String(params[k]));
    return 'https://' + encodeURIComponent(lang) + '.wikipedia.org/w/api.php?' + p.toString();
  }

  function stripHtml(s) {
    const map = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };
    return String(s == null ? '' : s)
      .replace(/<[^>]*>/g, '')
      .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
        if (code[0] === '#') {
          const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
          return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
        }
        const v = map[code.toLowerCase()];
        return v != null ? v : m;
      })
      .replace(/\s+/g, ' ').trim();
  }

  function safeHttpUrl(u) {
    try {
      const url = new URL(String(u || ''));
      return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : '';
    } catch (e) { return ''; }
  }

  function pageUrl(lang, title) {
    return 'https://' + encodeURIComponent(lang) + '.wikipedia.org/wiki/' + encodeURIComponent(String(title || '').replace(/ /g, '_'));
  }

  function searchUrl(lang, query) {
    return 'https://' + encodeURIComponent(lang) + '.wikipedia.org/w/index.php?search=' + encodeURIComponent(String(query || ''));
  }

  async function fetchJson(url, opts) {
    opts = opts || {};
    const ctrl = new AbortController();
    const timeout = Math.max(5, Number(opts.timeout) || 20);
    const timer = setTimeout(() => ctrl.abort(), timeout * 1000);
    const onAbort = () => ctrl.abort();
    if (opts.signal) {
      if (opts.signal.aborted) { clearTimeout(timer); throw new DOMException('Aborted', 'AbortError'); }
      opts.signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      const res = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' }, signal: ctrl.signal });
      const text = await res.text();
      if (!res.ok) throw new Error('Википедия вернула ошибку ' + res.status);
      try { return JSON.parse(text || '{}'); } catch (e) { throw new Error('Википедия вернула не JSON'); }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (opts.signal && opts.signal.aborted) throw err;
        throw new Error('Википедия не ответила вовремя');
      }
      if (err && /Википедия/.test(err.message || '')) throw err;
      throw new Error('Не удалось подключиться к Википедии');
    } finally {
      clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
    }
  }

  async function search(lang, query, limit, opts) {
    lang = lang || 'ru';
    const q = String(query == null ? '' : query).trim();
    if (!q) return [];
    const data = await fetchJson(apiUrl(lang, {
      list: 'search', srsearch: q, srlimit: Math.max(1, Math.min(20, parseInt(limit, 10) || 8)), srnamespace: 0
    }), opts);
    const list = (data && data.query && Array.isArray(data.query.search)) ? data.query.search : [];
    return list.map(it => ({
      title: String(it.title || ''),
      snippet: stripHtml(it.snippet || ''),
      pageid: it.pageid || 0,
      size: it.size || 0,
      wordcount: it.wordcount || 0,
      url: pageUrl(lang, it.title || '')
    })).filter(x => x.title);
  }

  async function getPage(lang, title, opts) {
    lang = lang || 'ru';
    const t = String(title == null ? '' : title).trim();
    if (!t) throw new Error('Не указано название статьи');
    const data = await fetchJson(apiUrl(lang, {
      prop: 'extracts|pageimages|info', explaintext: 1, exsectionformat: 'plain',
      inprop: 'url', pithumbsize: 600, redirects: 1, titles: t
    }), opts);
    const pages = (data && data.query && data.query.pages) ? data.query.pages : {};
    const list = Object.keys(pages).map(k => pages[k]);
    const page = list[0];
    if (!page || page.missing !== undefined || !page.title) throw new Error('Статья не найдена');
    return {
      title: String(page.title || ''),
      extract: String(page.extract || '').trim(),
      thumbnail: safeHttpUrl(page.thumbnail && page.thumbnail.source),
      url: safeHttpUrl(page.fullurl) || pageUrl(lang, page.title || ''),
      pageid: page.pageid || 0,
      lang
    };
  }

  NS.Wiki = { LANGS, apiUrl, stripHtml, pageUrl, searchUrl, search, getPage };
})(typeof window !== 'undefined' ? window : globalThis);
