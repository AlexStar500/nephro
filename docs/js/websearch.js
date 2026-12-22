/* NEPHRO STUDIO — глобальный поиск через DuckDuckGo Instant Answer API. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const API = 'https://api.duckduckgo.com/';

  function buildUrl(query) {
    const p = new URLSearchParams();
    p.set('q', String(query == null ? '' : query));
    p.set('format', 'json');
    p.set('no_html', '1');
    p.set('skip_disambig', '1');
    p.set('t', 'nephro');
    return API + '?' + p.toString();
  }

  function fullSearchUrl(query) {
    return 'https://duckduckgo.com/?q=' + encodeURIComponent(String(query == null ? '' : query)) + '&ia=web';
  }

  function cleanText(s) {
    return String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  }

  function safeUrl(u) {
    try {
      const url = new URL(String(u || ''));
      return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : '';
    } catch (e) { return ''; }
  }

  function parseInstantAnswer(data) {
    data = data && typeof data === 'object' ? data : {};
    const out = { heading: cleanText(data.Heading), abstract: null, answer: cleanText(data.Answer), results: [], related: [] };
    const abstractText = cleanText(data.AbstractText);
    if (abstractText) {
      out.abstract = {
        text: abstractText,
        source: cleanText(data.AbstractSource),
        url: safeUrl(data.AbstractURL)
      };
    }
    const seen = new Set();
    function addItem(list, item, limit) {
      if (!item || typeof item !== 'object') return;
      const text = cleanText(item.Text || item.text);
      const url = safeUrl(item.FirstURL || item.url);
      if (!text || !url) return;
      const key = url + '|' + text;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({ text, url });
      if (limit && list.length >= limit) return;
    }
    if (Array.isArray(data.Results)) {
      for (const item of data.Results) {
        if (out.results.length >= 6) break;
        addItem(out.results, item);
      }
    }
    if (Array.isArray(data.RelatedTopics)) {
      for (const item of data.RelatedTopics) {
        if (out.related.length >= 10) break;
        if (item && Array.isArray(item.Topics)) {
          for (const sub of item.Topics) {
            if (out.related.length >= 10) break;
            addItem(out.related, sub);
          }
        } else {
          addItem(out.related, item);
        }
      }
    }
    return out;
  }

  async function search(query, opts) {
    opts = opts || {};
    const q = String(query == null ? '' : query).trim();
    if (!q) return parseInstantAnswer({});
    const ctrl = new AbortController();
    const timeout = Math.max(5, Number(opts.timeout) || 20);
    const timer = setTimeout(() => ctrl.abort(), timeout * 1000);
    const onAbort = () => ctrl.abort();
    if (opts.signal) {
      if (opts.signal.aborted) { clearTimeout(timer); throw new DOMException('Aborted', 'AbortError'); }
      opts.signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      const res = await fetch(buildUrl(q), { method: 'GET', headers: { 'Accept': 'application/json' }, signal: ctrl.signal });
      const text = await res.text();
      if (!res.ok) throw new Error('DuckDuckGo вернул ошибку ' + res.status);
      let data;
      try { data = JSON.parse(text || '{}'); } catch (e) { throw new Error('DuckDuckGo вернул не JSON'); }
      return parseInstantAnswer(data);
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (opts.signal && opts.signal.aborted) throw err;
        throw new Error('DuckDuckGo не ответил вовремя');
      }
      if (err && /DuckDuckGo/.test(err.message || '')) throw err;
      throw new Error('Не удалось подключиться к DuckDuckGo');
    } finally {
      clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
    }
  }

  NS.WebSearch = { buildUrl, fullSearchUrl, parseInstantAnswer, search, API };
})(typeof window !== 'undefined' ? window : globalThis);
