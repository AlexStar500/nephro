/* NEPHRO STUDIO — текст: цепь Маркова, промпт-кузница, статистика, операции. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const T = NS.Tools;
  const DATA = NS.DATA = NS.DATA || {};

  const FALLBACK_CORPUS = 'Нейронная сеть ищет закономерности в данных и учится на ошибках. ' +
    'Текст — это поток сигналов, и вероятность следующего слова зависит от предыдущих. ' +
    'Хороший промпт похож на хороший чертёж: в нём есть роль, задача, контекст и формат ответа.';

  const TOKEN_RE = /[A-Za-zА-Яа-яЁё0-9]+(?:['’\-][A-Za-zА-Яа-яЁё0-9]+)*|[.,!?;:…—–()"«»]/g;
  const SENTENCE_END = '.!?…';
  const NO_SPACE_BEFORE = new Set('.,!?;:…)]»”'.split(''));
  const NO_SPACE_AFTER = new Set('([«„“'.split(''));

  function tokenize(text) {
    return (String(text || '').replace(/\u00a0/g, ' ').match(TOKEN_RE)) || [];
  }

  function detokenize(tokens) {
    const out = [];
    let prev = '';
    for (const tok of tokens) {
      if (!out.length) out.push(tok);
      else if (NO_SPACE_BEFORE.has(tok)) out.push(tok);
      else if (tok === '—' || prev === '—') out.push(' ' + tok);
      else if (NO_SPACE_AFTER.has(prev)) out.push(tok);
      else out.push(' ' + tok);
      prev = tok;
    }
    let text = out.join('').replace(/\s+/g, ' ').trim();
    text = text.replace(/\s+([,.;:!?…])/g, '$1').replace(/([(«])\s+/g, '$1');
    return text;
  }

  function sentenceSplits(text) {
    return String(text || '').trim().split(/(?<=[.!?…])\s+/).filter(s => s.trim());
  }

  function capitalizeFirst(tok) {
    for (let i = 0; i < tok.length; i++) {
      if (/[A-Za-zА-Яа-яЁё]/.test(tok[i])) return tok.slice(0, i) + tok[i].toUpperCase() + tok.slice(i + 1);
    }
    return tok;
  }

  class MarkovModel {
    constructor(order) {
      this.order = Math.max(1, Math.min(6, parseInt(order, 10) || 2));
      this.transitions = new Map();
      this.startKeys = [];
    }
    fit(text) {
      const tokens = tokenize(text);
      const n = this.order;
      if (tokens.length <= n) return this;
      for (let i = 0; i < tokens.length - n; i++) {
        const key = tokens.slice(i, i + n).join('\u0001');
        let counter = this.transitions.get(key);
        if (!counter) { counter = new Map(); this.transitions.set(key, counter); }
        const nxt = tokens[i + n];
        counter.set(nxt, (counter.get(nxt) || 0) + 1);
      }
      const seen = new Set();
      for (const sent of sentenceSplits(text)) {
        const toks = tokenize(sent);
        if (toks.length > n) {
          const key = toks.slice(0, n).join('\u0001');
          if (this.transitions.has(key) && !seen.has(key)) { seen.add(key); this.startKeys.push(key); }
        }
      }
      if (!this.startKeys.length) this.startKeys = Array.from(this.transitions.keys());
      return this;
    }
    get ready() { return this.transitions.size > 0 && this.startKeys.length > 0; }
    pickNext(key, rng) {
      const counter = this.transitions.get(key);
      if (!counter) return null;
      let total = 0;
      for (const w of counter.values()) total += w;
      let r = rng() * total, acc = 0, last = null;
      for (const [tok, w] of counter) { acc += w; last = tok; if (r <= acc) return tok; }
      return last;
    }
    sentenceOnce(rng, target) {
      const n = this.order;
      let key = this.startKeys[Math.floor(rng() * this.startKeys.length)];
      const tokens = key.split('\u0001');
      const minLen = Math.max(4, Math.floor(target * 0.7));
      const hardCap = Math.max(target + 10, Math.floor(target * 1.8));
      const visits = new Map();
      while (tokens.length < hardCap) {
        const v = (visits.get(key) || 0) + 1;
        visits.set(key, v);
        if (v > 8) break;
        const nxt = this.pickNext(key, rng);
        if (nxt == null) break;
        tokens.push(nxt);
        if (tokens.length >= minLen && SENTENCE_END.includes(nxt[nxt.length - 1]) && nxt !== '...') break;
        key = tokens.slice(-n).join('\u0001');
      }
      while (tokens.length && ',;:—-('.includes(tokens[tokens.length - 1]) && tokens[tokens.length - 1].length === 1) tokens.pop();
      if (tokens.length && !SENTENCE_END.includes(tokens[tokens.length - 1].slice(-1))) tokens.push('.');
      if (tokens.length) tokens[0] = capitalizeFirst(tokens[0]);
      return tokens;
    }
    sentence(rng, target) {
      let best = null, bestErr = 1e9;
      for (let attempt = 0; attempt < 4; attempt++) {
        const cand = this.sentenceOnce(rng, target);
        if (cand.length < 3) continue;
        const err = Math.abs(cand.length - target);
        if (err < bestErr) { best = cand; bestErr = err; }
        if (cand.length >= target * 0.7 && cand.length <= target * 1.45) return cand;
      }
      return best || [];
    }
    generate(words, sentences, rng) {
      if (!this.ready) return '';
      words = Math.max(8, Math.min(2000, parseInt(words, 10) || 80));
      sentences = Math.max(1, Math.min(20, parseInt(sentences, 10) || 1));
      const target = Math.max(6, Math.floor(words / sentences));
      const parts = [];
      let guard = 0;
      while (parts.length < sentences && guard < sentences * 6) {
        guard++;
        const sent = detokenize(this.sentence(rng, target));
        if (sent && !parts.includes(sent)) parts.push(sent);
      }
      return parts.join(' ');
    }
  }

  function generateText(corpus, opts) {
    opts = opts || {};
    const words = Math.max(8, Math.min(2000, parseInt(opts.words, 10) || 80));
    const order = Math.max(1, Math.min(5, parseInt(opts.order, 10) || 2));
    const sentences = Math.max(1, Math.min(20, parseInt(opts.sentences, 10) || 1));
    let seed = opts.seed;
    if (seed == null || seed === '' || isNaN(Number(seed))) {
      seed = Math.floor(Math.random() * 1000000) + 1;
    } else seed = Math.trunc(Number(seed));
    const includeBuiltin = opts.includeBuiltin !== false;
    const parts = [];
    const userText = String(corpus || '').trim();
    if (userText && tokenize(userText).length >= 12) parts.push(userText);
    if (includeBuiltin || !parts.length) parts.push(DATA.corpus || FALLBACK_CORPUS);
    const model = new MarkovModel(order).fit(parts.join('\n'));
    const rng = T.mulberry32(seed);
    return { text: model.generate(words, sentences, rng), seed };
  }

  const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor ' +
    'incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud ' +
    'exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure ' +
    'dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. ' +
    'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt ' +
    'mollit anim id est laborum. Sed ut perspiciatis unde omnis iste natus error sit ' +
    'voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab ' +
    'illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo.';

  function loremIpsum(paragraphs, sentencesPerPara, seed) {
    paragraphs = Math.max(1, Math.min(20, parseInt(paragraphs, 10) || 3));
    sentencesPerPara = Math.max(1, Math.min(10, parseInt(sentencesPerPara, 10) || 3));
    const sents = sentenceSplits(LOREM);
    const rng = T.mulberry32(seed == null || seed === '' ? Math.floor(Math.random() * 1e9) + 1 : seed);
    const out = [];
    for (let p = 0; p < paragraphs; p++) {
      const chosen = [];
      for (let s = 0; s < sentencesPerPara; s++) chosen.push(sents[Math.floor(rng() * sents.length)].trim());
      let para = chosen.join(' ');
      out.push(para[0].toUpperCase() + para.slice(1));
    }
    return out.join('\n\n');
  }

  const NAME_ADJ = ['Тихий', 'Синий', 'Глубокий', 'Быстрый', 'Лунный', 'Ясный', 'Дикий', 'Нежный', 'Грозный', 'Прозрачный',
    'Северный', 'Скрытый', 'Вечный', 'Ледяной', 'Бархатный', 'Квантовый', 'Синтетический', 'Медный', 'Стеклянный',
    'Полуночный', 'Туманный', 'Звёздный', 'Кибернетический', 'Хрустальный', 'Мягкий', 'Дерзкий', 'Полярный'];
  const NAME_NOUN = ['Нефрон', 'Аксон', 'Квант', 'Сигнал', 'Синус', 'Контур', 'Пиксель', 'Тензор', 'Вектор', 'Атлас',
    'Фрактал', 'Кристалл', 'Импульс', 'Модуль', 'Спектр', 'Штрих', 'Кодекс', 'Логос', 'Пульс', 'Мотив', 'Эфир', 'Компас',
    'Фантом', 'Осколок', 'Маяк', 'Поток', 'Каскад', 'Орнамент', 'Протон', 'Купол', 'Вихрь', 'Горизонт'];

  function randomNames(count, seed) {
    count = Math.max(1, Math.min(200, parseInt(count, 10) || 8));
    const rng = T.mulberry32(seed == null || seed === '' ? Math.floor(Math.random() * 1e9) + 1 : seed);
    const seen = new Set(), out = [];
    let guard = 0;
    while (out.length < count && guard < count * 40) {
      guard++;
      const name = NAME_ADJ[Math.floor(rng() * NAME_ADJ.length)] + ' ' + NAME_NOUN[Math.floor(rng() * NAME_NOUN.length)].toLowerCase();
      if (!seen.has(name)) { seen.add(name); out.push(name); }
    }
    return out;
  }

  // ---------------- промпты ---------------- //
  const PROMPT_FIELDS = [['role', 'Роль'], ['task', 'Задача'], ['context', 'Контекст'], ['constraints', 'Ограничения'],
    ['format', 'Формат ответа'], ['style', 'Стиль / тон'], ['examples', 'Примеры']];
  const PROMPT_SECTIONS = [['Роль', 'role'], ['Задача', 'task'], ['Контекст', 'context'], ['Ограничения', 'constraints'],
    ['Формат ответа', 'format'], ['Стиль и тон', 'style'], ['Примеры', 'examples']];

  function templates() { return DATA.templates || []; }

  function buildPrompt(fields) {
    const parts = [];
    for (const [title, key] of PROMPT_SECTIONS) {
      const val = String((fields || {})[key] || '').trim();
      if (val) parts.push('## ' + title + '\n' + val);
    }
    return parts.join('\n\n') + (parts.length ? '\n' : '');
  }

  // ---------------- статистика ---------------- //
  function textStats(text) {
    text = String(text || '');
    const words = text.match(/[A-Za-zА-Яа-яЁё0-9]+(?:['’\-][A-Za-zА-Яа-яЁё0-9]+)*/g) || [];
    const sentences = sentenceSplits(text);
    const paragraphs = text.trim() ? text.trim().split(/\n\s*\n/).filter(p => p.trim()) : [];
    const lines = text ? text.split('\n') : [];
    const unique = new Set(words.map(w => w.toLowerCase()));
    const avgLen = words.length ? words.reduce((s, w) => s + w.length, 0) / words.length : 0;
    return {
      chars: text.length, chars_no_space: text.replace(/\s/g, '').length, words: words.length,
      unique_words: unique.size, sentences: sentences.length, paragraphs: paragraphs.length, lines: lines.length,
      avg_word_len: avgLen, reading_min: words.length / 200, tokens_est: text ? Math.floor(text.length / 3.6) : 0
    };
  }

  function formatStats(st) {
    const read = st.reading_min;
    const readTxt = read >= 1 ? read.toFixed(1) + ' мин' : Math.max(1, Math.round(read * 60)) + ' сек';
    return `Символов: ${st.chars} · Слов: ${st.words} · Уникальных: ${st.unique_words} · Предложений: ${st.sentences} · ` +
      `Абзацев: ${st.paragraphs} · Ср. длина слова: ${st.avg_word_len.toFixed(1)} · Чтение: ${readTxt} · ~Токенов: ${st.tokens_est}`;
  }

  const STOPWORDS_RU = new Set(('и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь эту сказать всех никогда сегодня можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве сказал три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между').split(' '));

  function wordFrequency(text, top, skipStopwords) {
    top = parseInt(top, 10) || 12;
    const words = (String(text || '').toLowerCase().match(/[a-zа-яё]{3,}/g) || []);
    const filtered = skipStopwords === false ? words : words.filter(w => !STOPWORDS_RU.has(w));
    const counts = new Map();
    for (const w of filtered) counts.set(w, (counts.get(w) || 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top);
  }

  // ---------------- операции ---------------- //
  const ROT13 = { A: 'N', B: 'O', C: 'P', D: 'Q', E: 'R', F: 'S', G: 'T', H: 'U', I: 'V', J: 'W', K: 'X', L: 'Y', M: 'Z',
    N: 'A', O: 'B', P: 'C', Q: 'D', R: 'E', S: 'F', T: 'G', U: 'H', V: 'I', W: 'J', X: 'K', Y: 'L', Z: 'M',
    a: 'n', b: 'o', c: 'p', d: 'q', e: 'r', f: 's', g: 't', h: 'u', i: 'v', j: 'w', k: 'x', l: 'y', m: 'z',
    n: 'a', o: 'b', p: 'c', q: 'd', r: 'e', s: 'f', t: 'g', u: 'h', v: 'i', w: 'j', x: 'k', y: 'l', z: 'm' };

  function transformText(text, op) {
    text = String(text == null ? '' : text);
    switch (op) {
      case 'upper': return text.toUpperCase();
      case 'lower': return text.toLowerCase();
      case 'title': return text.replace(/[A-Za-zА-Яа-яЁё]+/g, m => m[0].toUpperCase() + m.slice(1).toLowerCase());
      case 'sentence': return text.toLowerCase().replace(/(^|[.!?…]\s+|\n)([a-zа-яё])/g, (m, a, b) => a + b.toUpperCase());
      case 'snake': return T.transliterate(text).split(' ').filter(Boolean).join('_');
      case 'kebab': return T.transliterate(text).split(' ').filter(Boolean).join('-');
      case 'slug': return T.slugify(text);
      case 'camel': { const w = T.transliterate(text).split(' ').filter(Boolean); return w.length ? w[0] + w.slice(1).map(x => x[0].toUpperCase() + x.slice(1)).join('') : ''; }
      case 'pascal': return T.transliterate(text).split(' ').filter(Boolean).map(x => x[0].toUpperCase() + x.slice(1)).join('');
      case 'alternating': {
        let out = '', up = true;
        for (const ch of text) {
          if (/[A-Za-zА-Яа-яЁё]/.test(ch)) { out += up ? ch.toUpperCase() : ch.toLowerCase(); up = !up; }
          else out += ch;
        }
        return out;
      }
      case 'reverse': return Array.from(text).reverse().join('');
      case 'rot13': return text.replace(/[A-Za-z]/g, ch => ROT13[ch] || ch);
      case 'sort_lines': return text.split('\n').filter(l => l.trim()).sort().join('\n');
      case 'unique_lines': {
        const seen = new Set(), out = [];
        for (const line of text.split('\n')) { const k = line.trim(); if (k && !seen.has(k)) { seen.add(k); out.push(line); } }
        return out.join('\n');
      }
      case 'strip_lines': return text.split('\n').map(l => l.trim()).join('\n');
      case 'remove_empty_lines': return text.split('\n').filter(l => l.trim()).join('\n');
      case 'trim_spaces': return text.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      case 'smart_quotes': return text.replace(/"([^"\n]+)"/g, '«$1»').replace(/(\w)'(?=\w)/g, '$1’');
      case 'number_lines': return text.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n');
      case 'bullet_lines': return text.split('\n').filter(l => l.trim()).map(l => '• ' + l.trim()).join('\n');
      case 'strip_punct': return text.replace(/[^\w\s]/g, '').replace(/_/g, '');
      case 'ascii_quotes': return text.replace(/[“”„«»]/g, '"').replace(/[’‘]/g, "'");
      default: throw new Error('неизвестная операция: ' + op);
    }
  }

  const TEXT_OPS = [
    ['Регистр', [['upper', 'ВЕРХНИЙ РЕГИСТР'], ['lower', 'нижний регистр'], ['title', 'Каждое Слово'], ['sentence', 'Как в предложении'], ['alternating', 'ЧеРеДоВаНиЕ']]],
    ['Имена и код', [['snake', 'snake_case'], ['kebab', 'kebab-case'], ['camel', 'camelCase'], ['pascal', 'PascalCase'], ['slug', 'slug / транслит']]],
    ['Строки', [['sort_lines', 'Сортировать'], ['unique_lines', 'Уникальные'], ['strip_lines', 'Обрезать пробелы'], ['remove_empty_lines', 'Убрать пустые'], ['number_lines', 'Нумеровать'], ['bullet_lines', 'Список •']]],
    ['Чистка и прочее', [['trim_spaces', 'Лишние пробелы'], ['smart_quotes', 'Умные кавычки'], ['strip_punct', 'Убрать пунктуацию'], ['ascii_quotes', 'Прямые кавычки'], ['reverse', 'Задом наперёд'], ['rot13', 'ROT13']]]
  ];

  NS.TextGen = {
    tokenize, detokenize, MarkovModel, generateText, loremIpsum, randomNames, templates, buildPrompt,
    textStats, formatStats, wordFrequency, transformText, TEXT_OPS, PROMPT_FIELDS, PROMPT_SECTIONS
  };
})(typeof window !== 'undefined' ? window : globalThis);
