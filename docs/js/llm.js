/* NEPHRO STUDIO — нейро-чат: OpenAI-совместимый API, SSE-стриминг, поиск ASCL-блоков. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};

  const PRESETS = {
    'Ollama (локально)': { baseUrl: 'http://localhost:11434/v1', model: 'llama3.1', needsKey: false,
      hint: 'Запусти Ollama и разреши браузеру обращаться к ней: OLLAMA_ORIGINS=* ollama serve' },
    'LM Studio (локально)': { baseUrl: 'http://localhost:1234/v1', model: 'local-model', needsKey: false,
      hint: 'В LM Studio включи Local Server → Start и CORS' },
    'OpenAI': { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', needsKey: true },
    'OpenRouter': { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', needsKey: true },
    'Groq': { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', needsKey: true },
    'DeepSeek': { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', needsKey: true },
    'Gemini (OpenAI-совместимость)': { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash', needsKey: true },
    'Свой сервер': { baseUrl: 'http://localhost:8000/v1', model: 'local-model', needsKey: false }
  };
  const DEFAULT_PROVIDER = 'Ollama (локально)';

  class LLMError extends Error {
    constructor(message, status) { super(message); this.name = 'LLMError'; this.status = status || 0; }
  }

  function defaultConfig() {
    return { provider: DEFAULT_PROVIDER, baseUrl: PRESETS[DEFAULT_PROVIDER].baseUrl, model: PRESETS[DEFAULT_PROVIDER].model,
      apiKey: '', systemPrompt: '', temperature: 0.7, maxTokens: 1200, timeout: 120 };
  }

  function normalizeConfig(cfg) {
    const d = defaultConfig();
    const c = Object.assign({}, d, cfg || {});
    c.provider = c.provider || d.provider;
    c.baseUrl = String(c.baseUrl || '').trim();
    c.model = String(c.model || '').trim();
    c.apiKey = String(c.apiKey || '').trim();
    c.systemPrompt = String(c.systemPrompt || '');
    c.temperature = Math.max(0, Math.min(2, Number(c.temperature) || 0));
    c.maxTokens = Math.max(16, Math.min(32000, parseInt(c.maxTokens, 10) || 1200));
    c.timeout = Math.max(5, Math.min(600, parseInt(c.timeout, 10) || 120));
    return c;
  }

  function applyPreset(cfg, provider) {
    const info = PRESETS[provider];
    cfg.provider = provider;
    if (info) { cfg.baseUrl = info.baseUrl; cfg.model = info.model; }
    return cfg;
  }

  function chatEndpoint(cfg) {
    let base = String(cfg.baseUrl || '').trim().replace(/\/+$/, '');
    if (!base) throw new LLMError('Не указан адрес сервера (Base URL). Например: http://localhost:11434/v1');
    if (base.endsWith('/chat/completions')) base = base.slice(0, -'/chat/completions'.length);
    if (!/^https?:\/\//i.test(base)) base = 'http://' + base;
    return base + '/chat/completions';
  }
  function modelsEndpoint(cfg) { return chatEndpoint(cfg).replace('/chat/completions', '/models'); }

  function headersFor(cfg, stream) {
    const h = { 'Content-Type': 'application/json', 'Accept': stream ? 'text/event-stream' : 'application/json' };
    if (cfg.apiKey) h['Authorization'] = 'Bearer ' + cfg.apiKey;
    if (/openrouter/i.test(cfg.baseUrl || '')) { h['HTTP-Referer'] = 'https://alexstar500.github.io/nephro/'; h['X-Title'] = 'NEPHRO STUDIO'; }
    return h;
  }

  function serverMessage(text) {
    const t = String(text || '').trim();
    if (!t) return '';
    try {
      const obj = JSON.parse(t);
      const err = obj.error || obj;
      if (typeof err === 'string') return err.slice(0, 400);
      if (err && (err.message || err.detail || err.code)) return String(err.message || err.detail || err.code).slice(0, 400);
    } catch (e) { /* ignore */ }
    return t.slice(0, 300);
  }

  function friendlyHttp(status, bodyText) {
    let base;
    if (status === 401 || status === 403) base = `Доступ запрещён (код ${status}). Проверь API-ключ и его права.`;
    else if (status === 404) base = 'Не найдено (404). Проверь Base URL и название модели.';
    else if (status === 429) base = 'Слишком много запросов или закончилась квота (429). Попробуй позже.';
    else if (status === 400) base = 'Сервер отклонил запрос (400). Проверь название модели и параметры.';
    else if (status >= 500) base = `Ошибка на стороне сервера (код ${status}). Попробуй ещё раз.`;
    else base = `Сервер вернул ошибку ${status}.`;
    const server = serverMessage(bodyText);
    if (server) base += '\nОтвет сервера: ' + server;
    return new LLMError(base, status);
  }

  function friendlyNetwork(err, cfg) {
    if (err && err.name === 'AbortError') return err;
    const base = cfg.baseUrl || 'адрес';
    const msg = String((err && err.message) || err || '');
    if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
      return new LLMError(
        `Не удалось подключиться к ${base}.\n` +
        'Причины: сервер не запущен, неверный адрес или браузер заблокировал запрос (CORS).\n' +
        '• Ollama: запусти `OLLAMA_ORIGINS=* ollama serve` (или задай переменную окружения перед запуском Ollama).\n' +
        '• LM Studio: Local Server → Start, включи CORS.\n' +
        '• Облачный API: проверь интернет и адрес.');
    }
    if (/timeout|timed out|aborted/i.test(msg)) return new LLMError(`Сервер ${base} не ответил вовремя. Увеличь таймаут или попробуй другую модель.`);
    return new LLMError(`Ошибка сети при обращении к ${base}: ${msg}`);
  }

  async function fetchWithTimeout(url, options, timeoutSec) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.max(1, timeoutSec) * 1000);
    const onAbort = () => ctrl.abort();
    if (options.signal) {
      if (options.signal.aborted) { clearTimeout(timer); throw new DOMException('Aborted', 'AbortError'); }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      const res = await fetch(url, Object.assign({}, options, { signal: ctrl.signal }));
      return res;
    } finally {
      clearTimeout(timer);
      if (options.signal) options.signal.removeEventListener('abort', onAbort);
    }
  }

  async function listModels(cfg) {
    cfg = normalizeConfig(cfg);
    const url = modelsEndpoint(cfg);
    let res;
    try {
      res = await fetchWithTimeout(url, { method: 'GET', headers: headersFor(cfg, false) }, Math.min(cfg.timeout, 30));
    } catch (err) { throw friendlyNetwork(err, cfg); }
    const text = await res.text();
    if (!res.ok) throw friendlyHttp(res.status, text);
    let obj;
    try { obj = JSON.parse(text); } catch (e) { throw new LLMError('Сервер вернул не JSON — возможно, это не OpenAI-совместимый API.'); }
    const items = Array.isArray(obj && obj.data) ? obj.data : (Array.isArray(obj && obj.models) ? obj.models : []);
    const out = [];
    for (const it of items) {
      if (typeof it === 'string') out.push(it);
      else if (it && (it.id || it.name || it.model)) out.push(String(it.id || it.name || it.model));
    }
    return Array.from(new Set(out)).sort();
  }

  function withSystem(cfg, messages) {
    const msgs = (messages || []).map(m => ({ role: String(m.role || 'user'), content: String(m.content == null ? '' : m.content) }));
    const sys = String(cfg.systemPrompt || '').trim();
    if (sys && !(msgs.length && msgs[0].role === 'system')) msgs.unshift({ role: 'system', content: sys });
    return msgs;
  }

  function contentText(content) {
    if (content == null) return '';
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return content.map(p => typeof p === 'string' ? p : (p && p.text) ? String(p.text) : '').join('');
    return String(content);
  }

  async function chat(cfg, messages) {
    cfg = normalizeConfig(cfg);
    if (!cfg.model) throw new LLMError('Не указана модель. Нажми ↻ или впиши название вручную.');
    const body = { model: cfg.model, messages: withSystem(cfg, messages), temperature: cfg.temperature, max_tokens: cfg.maxTokens, stream: false };
    let res;
    try {
      res = await fetchWithTimeout(chatEndpoint(cfg), { method: 'POST', headers: headersFor(cfg, false), body: JSON.stringify(body) }, cfg.timeout);
    } catch (err) { throw friendlyNetwork(err, cfg); }
    const text = await res.text();
    if (!res.ok) throw friendlyHttp(res.status, text);
    let obj;
    try { obj = JSON.parse(text); } catch (e) { throw new LLMError('Сервер вернул не JSON.'); }
    const choices = obj.choices || [];
    if (!choices.length) throw new LLMError('Сервер не вернул ответ. ' + (obj.error ? JSON.stringify(obj.error) : ''));
    const msg = choices[0].message || choices[0].delta || {};
    return { content: contentText(msg.content) || contentText(choices[0].text), usage: obj.usage || {} };
  }

  /** Потоковый чат: onDelta(text) вызывается по мере поступления кусочков. */
  async function streamChat(cfg, messages, onDelta, signal) {
    cfg = normalizeConfig(cfg);
    if (!cfg.model) throw new LLMError('Не указана модель. Нажми ↻ или впиши название вручную.');
    const body = { model: cfg.model, messages: withSystem(cfg, messages), temperature: cfg.temperature, max_tokens: cfg.maxTokens, stream: true };
    const url = chatEndpoint(cfg);
    let res;
    try {
      res = await fetchWithTimeout(url, { method: 'POST', headers: headersFor(cfg, true), body: JSON.stringify(body), signal }, cfg.timeout);
    } catch (err) {
      if (err && err.name === 'AbortError' && signal && signal.aborted) return { content: '', aborted: true };
      throw friendlyNetwork(err, cfg);
    }
    if (!res.ok) {
      let t = ''; try { t = await res.text(); } catch (e) { /* ignore */ }
      throw friendlyHttp(res.status, t);
    }
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    let content = '';
    if (!res.body || !res.body.getReader || ctype.includes('application/json')) {
      // сервер проигнорировал stream и вернул обычный JSON
      const text = await res.text();
      let obj = null;
      try { obj = JSON.parse(text); } catch (e) { /* ignore */ }
      if (obj && obj.choices && obj.choices.length) {
        const piece = contentText((obj.choices[0].message || {}).content) || contentText(obj.choices[0].text);
        if (piece) { content += piece; if (onDelta) onDelta(piece); }
        return { content, aborted: false };
      }
      if (obj && obj.error) throw new LLMError('Ошибка генерации: ' + serverMessage(text));
      throw new LLMError('Сервер вернул неожиданный ответ (не SSE и не JSON).');
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '', sawSse = false, plain = '';
    const handleLine = (line) => {
      line = line.replace(/\r$/, '');
      if (!line) return false;
      if (line.startsWith('data:')) {
        sawSse = true;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') return true;
        if (!payload) return false;
        let obj;
        try { obj = JSON.parse(payload); } catch (e) { return false; }
        if (obj && obj.error && !obj.choices) throw new LLMError('Ошибка генерации: ' + (obj.error.message || JSON.stringify(obj.error)));
        const choices = obj.choices || [];
        if (!choices.length) return false;
        const ch = choices[0];
        const delta = ch.delta || ch.message || {};
        let piece = contentText(delta.content);
        if (!piece && ch.text) piece = contentText(ch.text);
        if (piece) { content += piece; if (onDelta) onDelta(piece); }
        return false;
      }
      if (!sawSse) plain += line + '\n';
      return false;
    };
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx); buf = buf.slice(idx + 1);
          if (handleLine(line)) { try { reader.cancel(); } catch (e) { /* ignore */ } return { content, aborted: false }; }
        }
      }
      if (buf) handleLine(buf);
      if (!sawSse && plain.trim()) {
        try {
          const obj = JSON.parse(plain);
          const piece = obj && obj.choices && obj.choices.length ? (contentText((obj.choices[0].message || {}).content) || contentText(obj.choices[0].text)) : '';
          if (piece) { content += piece; if (onDelta) onDelta(piece); }
          else if (obj && obj.error) throw new LLMError('Ошибка генерации: ' + serverMessage(plain));
        } catch (e) { if (e instanceof LLMError) throw e; }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return { content, aborted: true };
      if (err instanceof LLMError) throw err;
      throw friendlyNetwork(err, cfg);
    }
    return { content, aborted: false };
  }

  const FENCE_RE = /```([A-Za-z0-9_+\-]*)[ \t]*\r?\n([\s\S]*?)```/g;

  function extractAscBlocks(text) {
    const explicit = [], generic = [];
    const re = new RegExp(FENCE_RE.source, 'g');
    let m;
    while ((m = re.exec(String(text || '')))) {
      const lang = (m[1] || '').trim().toLowerCase(), body = m[2].replace(/^\n+|\n+$/g, '');
      const low = body.toLowerCase();
      if (!low.includes('<img') || !body.includes('>')) continue;
      if (['ascl', 'asc', 'ascl-code', 'asclcode', 'script'].includes(lang) || lang.includes('ascl')) explicit.push(body);
      else if (['', 'text', 'txt', 'plain', 'plaintext', 'html', 'xml'].includes(lang)) generic.push(body);
    }
    const out = [];
    for (const b of explicit.concat(generic)) if (!out.includes(b)) out.push(b);
    return out;
  }

  function extractCodeBlocks(text) {
    const out = [];
    const re = new RegExp(FENCE_RE.source, 'g');
    let m;
    while ((m = re.exec(String(text || '')))) out.push([(m[1] || '').trim().toLowerCase(), m[2].replace(/^\n+|\n+$/g, '')]);
    return out;
  }

  NS.LLM = { PRESETS, DEFAULT_PROVIDER, LLMError, defaultConfig, normalizeConfig, applyPreset, chatEndpoint,
    modelsEndpoint, listModels, chat, streamChat, extractAscBlocks, extractCodeBlocks };
})(typeof window !== 'undefined' ? window : globalThis);
