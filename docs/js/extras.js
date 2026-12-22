/* NEPHRO STUDIO — дополнительные инструменты: пароли, градиенты, перевод, даты, единицы, JWT, QR. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};
  const T = NS.Tools, P = NS.Palette;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // ====================================================================== //
  //  Пароли
  // ====================================================================== //
  const COMMON_PASSWORDS = new Set(('123456 password 123456789 12345678 qwerty abc123 111111 123123 admin letmein welcome monkey dragon football iloveyou master sunshine princess qwerty123 password1 1234567 12345 1234 000000 qwertyuiop 1q2w3e4r qazwsx 123qwe zxcvbnm password123 pass test login hello superman batman trustno1 whatever freedom starwars shadow michael jennifer jordan hunter buster soccer harley andrew tigger 2000 2001 2020 2021 2022 2023 2024 2025 2026 vkontakte privet moscow qwerty1 1qaz2wsx zaq12wsx q1w2e3r4 123321 666666 7777777 888888 555555 654321 1234567890 0987654321 asdfgh asdfghjkl zxcvbn ytsuken пароль привет любовь наташа москва россия йцукен йцукенгшщз').split(' '));
  const PASSPHRASE_WORDS = ('август автор адрес алмаз апельсин арбуз архив астроном берег берёза билет буран вагон ветер вечер волна воробей время гора город гроза дверь дельфин деревня доктор дорога друг дым жемчуг журавль забор замок звезда земля зеркало зима знамя золото игла игра изба иней камень капитан карта кедр книга колос компас конь корень костёр кот край круг крыло лагерь лампа ландыш лёд лес лето лимон линия лист лодка луна луг луч магазин маяк медведь мельница метель мечта море мост мотор мысль надежда небо неделя нить ножницы облако огонь озеро окно олень осень остров ответ парус парк паспорт перо песок письмо пламя планета плечо поле полёт помощь порт поезд пруд пчела радуга рассвет река робот роза ручей рыба сад салют свет север сестра сигнал скала снег сова солнце сосна спорт станция стол стриж тень тетрадь тигр тишина тропа труба туман утро улей учитель фонарь форель холод холм цветок чайка часы человек чашка шаг шарф шмель школа штора щука эхо юг яблоко якорь январь ясень').split(' ');

  function humanTime(seconds) {
    if (!isFinite(seconds)) return 'неизвестно';
    if (seconds < 1) return 'мгновенно';
    const units = [['сек', 60], ['мин', 60], ['ч', 24], ['дн', 365.25], ['лет', 1000], ['тыс. лет', 1000], ['млн лет', 1000]];
    let v = seconds, i = 0;
    while (i < units.length - 1 && v >= units[i][1]) { v /= units[i][1]; i++; }
    if (i === units.length - 1 && v >= 1000) return 'миллиарды лет';
    return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i][0]}`;
  }

  function analyzePassword(pw) {
    pw = String(pw == null ? '' : pw);
    const chars = Array.from(pw), length = chars.length;
    const classes = {
      lower: /[a-z]/.test(pw) || /[а-яё]/.test(pw),
      upper: /[A-Z]/.test(pw) || /[А-ЯЁ]/.test(pw),
      digits: /\d/.test(pw),
      symbols: /[^\p{L}\p{N}\s]/u.test(pw)
    };
    let pool = 0;
    if (/[a-z]/.test(pw)) pool += 26;
    if (/[а-яё]/.test(pw)) pool += 33;
    if (/[A-Z]/.test(pw)) pool += 26;
    if (/[А-ЯЁ]/.test(pw)) pool += 33;
    if (classes.digits) pool += 10;
    if (classes.symbols) pool += 33;
    if (/\s/.test(pw)) pool += 1;
    if (/[^\x00-\x7Fа-яА-ЯёЁ]/.test(pw)) pool += 100;
    let entropy = length > 0 && pool > 0 ? length * Math.log2(pool) : 0;
    const warnings = [], suggestions = [];
    const lower = pw.toLowerCase();
    const common = COMMON_PASSWORDS.has(lower);
    if (common) { warnings.push('Пароль есть в списке самых распространённых'); entropy = Math.min(entropy, 10); }
    if (length > 0 && length < 8) warnings.push('Короче 8 символов');
    const classCount = Object.values(classes).filter(Boolean).length;
    if (length > 0 && classCount === 1) warnings.push('Используется только один тип символов');
    if (length >= 3 && /^(.)\1+$/.test(pw)) { warnings.push('Состоит из одного повторяющегося символа'); entropy *= 0.25; }
    else if (length >= 4 && /^(.{1,4})\1+$/.test(pw)) { warnings.push('Состоит из повторов'); entropy *= 0.4; }
    if (/(.)\1{2,}/.test(pw)) { warnings.push('Есть три и более одинаковых символа подряд'); entropy *= 0.85; }
    if (/(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwer|wert|erty|asdf|sdfg|zxcv|йцук|цуке|укеy)/i.test(pw) || /(?:9876|8765|7654|6543|5432|4321|dcba|cbaz)/.test(pw)) {
      warnings.push('Есть последовательность символов (1234, abcd, qwerty…)'); entropy *= 0.7;
    }
    if (/(19|20)\d{2}/.test(pw)) warnings.push('Содержит год — такие пароли легко угадать');
    if (/^[A-ZА-ЯЁ][a-zа-яё]+\d{1,4}$/.test(pw)) warnings.push('Похоже на слово с цифрами на конце');
    if (length === 0) warnings.push('Пароль не введён');
    if (length > 0 && length < 12) suggestions.push('Увеличьте длину до 12–16 символов или используйте фразу из нескольких слов');
    if (classCount < 3 && length > 0) suggestions.push('Смешайте буквы разного регистра, цифры и знаки');
    if (common) suggestions.push('Не используйте распространённые пароли и их вариации');
    if (warnings.some(w => w.includes('последовательность') || w.includes('год') || w.includes('повтор'))) suggestions.push('Избегайте последовательностей, годов и повторов');
    if (!suggestions.length && entropy < 80) suggestions.push('Хороший пароль; для важных аккаунтов можно сделать ещё длиннее');
    let score;
    if (length === 0 || common) score = 0;
    else if (entropy < 28) score = 0;
    else if (entropy < 40) score = 1;
    else if (entropy < 60) score = 2;
    else if (entropy < 80) score = 3;
    else score = 4;
    const labels = ['очень слабый', 'слабый', 'средний', 'крепкий', 'очень крепкий'];
    const crackSeconds = entropy > 0 ? Math.pow(2, Math.max(0, entropy - 1)) / 1e10 : 0;
    return { length, classes, classCount, pool, entropy: Math.round(entropy * 10) / 10, score, label: labels[score], common,
      crackSeconds, crackText: entropy > 0 ? humanTime(crackSeconds) : '—', warnings, suggestions };
  }

  function generatePassphrase(words, sep, addNumber) {
    words = clamp(parseInt(words, 10) || 5, 3, 10);
    sep = sep == null ? '-' : String(sep);
    const parts = [];
    for (let i = 0; i < words; i++) {
      let w = PASSPHRASE_WORDS[randomIntCrypto(0, PASSPHRASE_WORDS.length - 1)];
      if (i === 0) w = w[0].toUpperCase() + w.slice(1);
      parts.push(w);
    }
    if (addNumber !== false) parts.push(String(randomIntCrypto(10, 99)));
    const text = parts.join(sep);
    const entropy = Math.round((words * Math.log2(PASSPHRASE_WORDS.length) + (addNumber !== false ? Math.log2(90) : 0)) * 10) / 10;
    return { text, entropy, words: PASSPHRASE_WORDS.length };
  }

  async function pwnedCount(password) {
    if (!password) return 0;
    const subtle = root.crypto && root.crypto.subtle;
    if (!subtle) throw new Error('WebCrypto (crypto.subtle) недоступен: открой сайт по HTTPS');
    const buf = await subtle.digest('SHA-1', T.utf8Encode(password));
    const hex = T.toHex(new Uint8Array(buf)).toUpperCase();
    const prefix = hex.slice(0, 5), suffix = hex.slice(5);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    let res;
    try { res = await fetch('https://api.pwnedpasswords.com/range/' + prefix, { headers: { 'Add-Padding': 'true' }, signal: ctrl.signal }); }
    catch (e) { clearTimeout(timer); throw new Error('Не удалось проверить утечки: нет связи с api.pwnedpasswords.com'); }
    clearTimeout(timer);
    if (!res.ok) throw new Error('Сервис проверки утечек вернул ошибку ' + res.status);
    const text = await res.text();
    for (const line of text.split(/\r?\n/)) {
      const i = line.indexOf(':');
      if (i > 0 && line.slice(0, i).trim().toUpperCase() === suffix) return parseInt(line.slice(i + 1), 10) || 0;
    }
    return 0;
  }

  // ====================================================================== //
  //  Градиенты
  // ====================================================================== //
  const GRADIENT_PRESETS = [
    { name: 'Закат', type: 'linear', angle: 120, stops: [{ color: '#ff9966', pos: 0 }, { color: '#ff5e62', pos: 50 }, { color: '#7b2ff7', pos: 100 }] },
    { name: 'Океан', type: 'linear', angle: 160, stops: [{ color: '#0f2027', pos: 0 }, { color: '#203a43', pos: 45 }, { color: '#2c5364', pos: 100 }] },
    { name: 'Неон', type: 'linear', angle: 90, stops: [{ color: '#8b5cf6', pos: 0 }, { color: '#ec4899', pos: 50 }, { color: '#22d3ee', pos: 100 }] },
    { name: 'Лес', type: 'linear', angle: 135, stops: [{ color: '#134e5e', pos: 0 }, { color: '#71b280', pos: 100 }] },
    { name: 'Лаванда', type: 'linear', angle: 45, stops: [{ color: '#a18cd1', pos: 0 }, { color: '#fbc2eb', pos: 100 }] },
    { name: 'Огонь', type: 'linear', angle: 160, stops: [{ color: '#f12711', pos: 0 }, { color: '#f5af19', pos: 100 }] },
    { name: 'Радуга', type: 'conic', angle: 0, stops: [{ color: '#ff0080', pos: 0 }, { color: '#ff8c00', pos: 20 }, { color: '#ffee00', pos: 40 }, { color: '#00d084', pos: 60 }, { color: '#0693e3', pos: 80 }, { color: '#9b51e0', pos: 100 }] },
    { name: 'Сияние', type: 'radial', angle: 0, stops: [{ color: '#00c9ff', pos: 0 }, { color: '#92fe9d', pos: 55 }, { color: '#7f00ff', pos: 100 }] }
  ];

  function normalizeStops(stops) {
    const arr = (stops || []).filter(s => s && s.color).map(s => ({ color: String(s.color), pos: clamp(Number(s.pos) || 0, 0, 100) }));
    if (arr.length < 2) arr.push({ color: '#22d3ee', pos: 100 });
    return arr.sort((a, b) => a.pos - b.pos);
  }

  function gradientCss(opts) {
    opts = opts || {};
    const type = ['linear', 'radial', 'conic'].includes(opts.type) ? opts.type : 'linear';
    const angle = Math.round(Number(opts.angle == null ? 90 : opts.angle));
    const list = normalizeStops(opts.stops).map(s => `${s.color} ${Math.round(s.pos)}%`).join(', ');
    if (type === 'radial') return `radial-gradient(circle at 50% 50%, ${list})`;
    if (type === 'conic') return `conic-gradient(from ${angle}deg at 50% 50%, ${list})`;
    return `linear-gradient(${angle}deg, ${list})`;
  }

  function randomGradient() {
    const hue = randomIntCrypto(0, 359);
    const mode = randomIntCrypto(0, 2);
    const sat = randomIntCrypto(62, 92), light = randomIntCrypto(48, 66);
    const c1 = P.rgbToHex(P.hslToRgb(hue, sat, light));
    const c2 = P.rgbToHex(P.hslToRgb(hue + (mode === 0 ? 40 : mode === 1 ? 120 : 180), sat, light - 8));
    const c3 = P.rgbToHex(P.hslToRgb(hue + (mode === 0 ? 80 : mode === 1 ? 240 : 320), sat, light + 6));
    const type = randomIntCrypto(0, 9) === 0 ? 'radial' : 'linear';
    const angle = randomIntCrypto(0, 23) * 15;
    return { name: 'Случайный', type, angle, stops: [{ color: c1, pos: 0 }, { color: c2, pos: randomIntCrypto(38, 62) }, { color: c3, pos: 100 }] };
  }

  function hexToRgbArr(hx) { try { return P.parseColor(hx); } catch (e) { return [0, 0, 0]; } }

  function colorAt(stops, t) {
    const arr = normalizeStops(stops);
    t = clamp(t, 0, 1) * 100;
    if (t <= arr[0].pos) return hexToRgbArr(arr[0].color);
    if (t >= arr[arr.length - 1].pos) return hexToRgbArr(arr[arr.length - 1].color);
    for (let i = 0; i < arr.length - 1; i++) {
      const a = arr[i], b = arr[i + 1];
      if (t >= a.pos && t <= b.pos) {
        const k = b.pos === a.pos ? 0 : (t - a.pos) / (b.pos - a.pos);
        return P.blend(hexToRgbArr(a.color), hexToRgbArr(b.color), k);
      }
    }
    return hexToRgbArr(arr[arr.length - 1].color);
  }

  /** Рисует градиент на canvas (для PNG-экспорта). */
  function drawGradient(canvas, opts, width, height) {
    opts = opts || {};
    const w = Math.round(width || 1200), h = Math.round(height || 630);
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const stops = normalizeStops(opts.stops);
    const type = opts.type || 'linear';
    if (type === 'conic') {
      const from = (Number(opts.angle) || 0) * Math.PI / 180;
      const cx = w / 2, cy = h / 2, R = Math.hypot(w, h);
      for (let deg = 0; deg < 360; deg += 1) {
        const t = (((deg - (Number(opts.angle) || 0)) % 360) + 360) % 360 / 360;
        const col = colorAt(stops, t);
        const a0 = from + deg * Math.PI / 180, a1 = from + (deg + 1.2) * Math.PI / 180;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R); ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R); ctx.closePath();
        ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; ctx.fill();
      }
      return canvas;
    }
    let grad;
    if (type === 'radial') {
      const cx = w / 2, cy = h / 2, R = Math.hypot(w / 2, h / 2);
      grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    } else {
      const a = (Number(opts.angle == null ? 90 : opts.angle)) * Math.PI / 180;
      const dx = Math.sin(a), dy = -Math.cos(a);
      const len = Math.abs(w * dx) + Math.abs(h * dy);
      const cx = w / 2, cy = h / 2;
      grad = ctx.createLinearGradient(cx - dx * len / 2, cy - dy * len / 2, cx + dx * len / 2, cy + dy * len / 2);
    }
    for (const s of stops) { const c = hexToRgbArr(s.color); grad.addColorStop(clamp(s.pos / 100, 0, 1), `rgb(${c[0]},${c[1]},${c[2]})`); }
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    return canvas;
  }

  // ====================================================================== //
  //  Перевод (Google Translate gtx + MyMemory как запасной)
  // ====================================================================== //
  const TRANSLATE_LANGS = [
    ['auto', 'Определить язык'], ['ru', 'Русский'], ['en', 'Английский'], ['pl', 'Польский'], ['uk', 'Украинский'], ['be', 'Белорусский'], ['kk', 'Казахский'],
    ['uz', 'Узбекский'], ['de', 'Немецкий'], ['fr', 'Французский'], ['es', 'Испанский'], ['it', 'Итальянский'],
    ['pt', 'Португальский'], ['nl', 'Нидерландский'], ['sv', 'Шведский'], ['no', 'Норвежский'], ['da', 'Датский'], ['fi', 'Финский'],
    ['cs', 'Чешский'], ['sk', 'Словацкий'], ['hu', 'Венгерский'], ['ro', 'Румынский'], ['bg', 'Болгарский'], ['sr', 'Сербский'],
    ['hr', 'Хорватский'], ['sl', 'Словенский'], ['lt', 'Литовский'], ['lv', 'Латышский'], ['et', 'Эстонский'], ['el', 'Греческий'],
    ['tr', 'Турецкий'], ['az', 'Азербайджанский'], ['hy', 'Армянский'], ['ka', 'Грузинский'], ['he', 'Иврит'], ['ar', 'Арабский'],
    ['fa', 'Персидский'], ['ur', 'Урду'], ['hi', 'Хинди'], ['bn', 'Бенгальский'], ['ta', 'Тамильский'], ['te', 'Телугу'],
    ['mr', 'Маратхи'], ['gu', 'Гуджарати'], ['kn', 'Каннада'], ['ml', 'Малаялам'], ['pa', 'Панджаби'], ['si', 'Сингальский'],
    ['ne', 'Непальский'], ['th', 'Тайский'], ['vi', 'Вьетнамский'], ['id', 'Индонезийский'], ['ms', 'Малайский'], ['tl', 'Тагальский'],
    ['zh-CN', 'Китайский (упрощённый)'], ['zh-TW', 'Китайский (традиционный)'], ['ja', 'Японский'], ['ko', 'Корейский'], ['mn', 'Монгольский'],
    ['my', 'Бирманский'], ['km', 'Кхмерский'], ['lo', 'Лаосский'], ['sw', 'Суахили'], ['af', 'Африкаанс'], ['sq', 'Албанский'],
    ['mk', 'Македонский'], ['bs', 'Боснийский'], ['is', 'Исландский'], ['ga', 'Ирландский'], ['cy', 'Валлийский'], ['ca', 'Каталанский'],
    ['eu', 'Баскский'], ['gl', 'Галисийский'], ['la', 'Латинский'], ['mt', 'Мальтийский'], ['ht', 'Гаитянский креольский'], ['am', 'Амхарский'],
    ['yo', 'Йоруба'], ['zu', 'Зулу'], ['ig', 'Игбо'], ['ha', 'Хауса'], ['so', 'Сомали'], ['mg', 'Малагасийский'],
    ['ky', 'Киргизский'], ['tg', 'Таджикский'], ['tt', 'Татарский'], ['ba', 'Башкирский'], ['cv', 'Чувашский'], ['ce', 'Чеченский'],
    ['ug', 'Уйгурский'], ['bo', 'Тибетский'], ['haw', 'Гавайский'], ['mi', 'Маори'], ['sm', 'Самоанский'], ['fy', 'Фризский'],
    ['lb', 'Люксембургский'], ['co', 'Корсиканский'], ['eo', 'Эсперанто'], ['gd', 'Шотландский гэльский'], ['jw', 'Яванский'], ['su', 'Сунданский']
  ];
  const LANG_NAMES = Object.fromEntries(TRANSLATE_LANGS.map(([code, name]) => [code, name]));

  function googleTranslateUrl(text, from, to) {
    return 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=' + encodeURIComponent(from || 'auto') + '&tl=' + encodeURIComponent(to || 'en') + '&q=' + encodeURIComponent(text);
  }
  function parseGoogleTranslate(data) {
    if (!Array.isArray(data) || !Array.isArray(data[0])) throw new Error('Неожиданный ответ переводчика');
    const text = data[0].map(seg => Array.isArray(seg) ? String(seg[0] || '') : '').join('');
    return { text, detected: typeof data[2] === 'string' ? data[2] : '' };
  }
  function myMemoryUrl(text, from, to) {
    const f = !from || from === 'auto' ? (/[а-яё]/i.test(String(text || '')) ? 'ru' : 'en') : from;
    return 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=' + encodeURIComponent(f + '|' + (to || 'en'));
  }
  function parseMyMemory(data) {
    const t = data && data.responseData && data.responseData.translatedText;
    if (!t) throw new Error('Сервис перевода не вернул текст');
    return { text: String(t), detected: '' };
  }

  /** Делит длинный текст на куски, чтобы не упереться в лимит длины GET-запроса. */
  function splitForTranslate(text, limit) {
    limit = limit || 1500;
    text = String(text == null ? '' : text);
    if (text.length <= limit) return [text];
    const chunks = [];
    let rest = text;
    while (rest.length > limit) {
      let cut = rest.lastIndexOf('\n', limit);
      if (cut < limit * 0.4) cut = rest.lastIndexOf('. ', limit);
      if (cut < limit * 0.4) cut = rest.lastIndexOf(' ', limit);
      if (cut < limit * 0.4) cut = limit;
      else cut += 1;
      chunks.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    if (rest) chunks.push(rest);
    return chunks;
  }

  async function fetchJson(url, opts) {
    opts = opts || {};
    const timeout = Math.max(5, Number(opts.timeout) || 25);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout * 1000);
    const onAbort = () => ctrl.abort();
    if (opts.signal) {
      if (opts.signal.aborted) { clearTimeout(timer); throw new DOMException('Aborted', 'AbortError'); }
      opts.signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      const res = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' }, signal: ctrl.signal });
      const text = await res.text();
      if (!res.ok) throw new Error('сервис перевода вернул ошибку ' + res.status);
      try { return JSON.parse(text); } catch (e) { throw new Error('сервис перевода вернул не JSON'); }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (opts.signal && opts.signal.aborted) throw err;
        throw new Error('сервис перевода не ответил вовремя');
      }
      if (err && /сервис перевода/.test(err.message || '')) throw err;
      throw new Error('нет связи с сервисом перевода');
    } finally {
      clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
    }
  }

  /** Перевод текста: Google Translate (gtx), при сбое — MyMemory. */
  async function translateText(text, from, to, opts) {
    text = String(text == null ? '' : text);
    if (!text.trim()) return { text: '', detected: '', provider: '' };
    if (from && from !== 'auto' && from === to) return { text, detected: from, provider: 'none' };
    const chunks = splitForTranslate(text, 1500);
    const out = [];
    let detected = '';
    let provider = 'google';
    for (const chunk of chunks) {
      try {
        const data = await fetchJson(googleTranslateUrl(chunk, from, to), opts);
        const parsed = parseGoogleTranslate(data);
        if (!detected && parsed.detected) detected = parsed.detected;
        out.push(parsed.text);
      } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        try {
          const data = await fetchJson(myMemoryUrl(chunk, from, to), opts);
          const parsed = parseMyMemory(data);
          provider = 'mymemory';
          out.push(parsed.text);
        } catch (err2) {
          if (err2 && err2.name === 'AbortError') throw err2;
          throw new Error('Не удалось перевести: ' + (err && err.message ? err.message : 'сервис недоступен'));
        }
      }
    }
    return { text: out.join(''), detected, provider };
  }

  // ====================================================================== //
  //  Дата и время
  // ====================================================================== //
  const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const pad2 = (n) => String(n).padStart(2, '0');

  function parseDateTimeInput(input) {
    const s = String(input == null ? '' : input).trim();
    if (!s) throw new Error('Введите timestamp или дату');
    if (/^-?\d{9,13}$/.test(s)) {
      const n = Number(s);
      const d = new Date(s.replace('-', '').length >= 12 ? n : n * 1000);
      if (isNaN(d.getTime())) throw new Error('Некорректный timestamp');
      return d;
    }
    let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (m) {
      const d = new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
      if (isNaN(d.getTime())) throw new Error('Некорректная дата');
      return d;
    }
    const d = new Date(s);
    if (isNaN(d.getTime())) throw new Error('Не удалось разобрать дату. Примеры: 1766400000, 2026-12-22T18:30, 22.12.2026 18:30');
    return d;
  }

  function dateInfo(d) {
    const tzMin = -d.getTimezoneOffset();
    const sign = tzMin >= 0 ? '+' : '-';
    const tz = 'UTC' + sign + pad2(Math.floor(Math.abs(tzMin) / 60)) + ':' + pad2(Math.abs(tzMin) % 60);
    const local = `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
    const utc = `${pad2(d.getUTCDate())}.${pad2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())} UTC`;
    return {
      unixSec: Math.floor(d.getTime() / 1000), unixMs: d.getTime(), iso: d.toISOString(), local, utc,
      weekday: WEEKDAYS[d.getDay()], tz, dateLong: `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} г.`
    };
  }

  function dateDiffInfo(a, b) {
    const ms = b.getTime() - a.getTime();
    const abs = Math.abs(ms);
    let sec = Math.floor(abs / 1000);
    const days = Math.floor(sec / 86400); sec -= days * 86400;
    const hours = Math.floor(sec / 3600); sec -= hours * 3600;
    const minutes = Math.floor(sec / 60); sec -= minutes * 60;
    const parts = [];
    if (days) parts.push(days + ' дн.');
    if (hours) parts.push(hours + ' ч.');
    if (minutes) parts.push(minutes + ' мин.');
    if (sec || !parts.length) parts.push(sec + ' с.');
    return { ms, negative: ms < 0, days, hours, minutes, seconds: sec, text: (ms < 0 ? '−' : '') + parts.join(' ') };
  }

  // ====================================================================== //
  //  Единицы измерения
  // ====================================================================== //
  const UNIT_CATEGORIES = {
    length: { label: 'Длина', units: { mm: ['Миллиметры', 0.001], cm: ['Сантиметры', 0.01], m: ['Метры', 1], km: ['Километры', 1000], in: ['Дюймы', 0.0254], ft: ['Футы', 0.3048], yd: ['Ярды', 0.9144], mi: ['Мили', 1609.344] } },
    mass: { label: 'Масса', units: { mg: ['Миллиграммы', 1e-6], g: ['Граммы', 0.001], kg: ['Килограммы', 1], t: ['Тонны', 1000], oz: ['Унции', 0.028349523125], lb: ['Фунты', 0.45359237], pood: ['Пуды', 16.3805] } },
    temperature: { label: 'Температура', units: { C: ['Градусы Цельсия', 1], F: ['Градусы Фаренгейта', 1], K: ['Кельвины', 1] } },
    data: { label: 'Данные', units: { bit: ['Биты', 0.125], B: ['Байты', 1], KB: ['Килобайты', 1024], MB: ['Мегабайты', 1024 ** 2], GB: ['Гигабайты', 1024 ** 3], TB: ['Терабайты', 1024 ** 4] } },
    time: { label: 'Время', units: { ms: ['Миллисекунды', 0.001], s: ['Секунды', 1], min: ['Минуты', 60], h: ['Часы', 3600], day: ['Сутки', 86400], week: ['Недели', 604800], year: ['Годы (365 дн.)', 31536000] } },
    speed: { label: 'Скорость', units: { ms: ['Метры в секунду', 1], kmh: ['Километры в час', 1 / 3.6], mph: ['Мили в час', 0.44704], knot: ['Узлы', 0.514444] } },
    area: { label: 'Площадь', units: { m2: ['Кв. метры', 1], km2: ['Кв. километры', 1e6], ha: ['Гектары', 10000], sotka: ['Сотки', 100], ft2: ['Кв. футы', 0.09290304], acre: ['Акры', 4046.8564224] } }
  };

  function convertUnits(category, value, from, to) {
    const cat = UNIT_CATEGORIES[category];
    if (!cat) throw new Error('Неизвестная категория');
    if (!(from in cat.units) || !(to in cat.units)) throw new Error('Неизвестная единица');
    const v = Number(String(value).replace(',', '.'));
    if (!isFinite(v)) throw new Error('Введите число');
    if (category === 'temperature') {
      let c;
      if (from === 'C') c = v; else if (from === 'F') c = (v - 32) * 5 / 9; else c = v - 273.15;
      if (to === 'C') return c; if (to === 'F') return c * 9 / 5 + 32; return c + 273.15;
    }
    return v * cat.units[from][1] / cat.units[to][1];
  }

  function formatNumber(n, digits) {
    if (!isFinite(n)) return '—';
    const a = Math.abs(n);
    if (a !== 0 && (a < 1e-6 || a >= 1e12)) return n.toExponential(6).replace('e+', 'e');
    const d = digits == null ? (a >= 1000 ? 4 : 6) : digits;
    return Number(n.toFixed(d)).toLocaleString('ru-RU', { maximumFractionDigits: d });
  }

  // ====================================================================== //
  //  Случайность
  // ====================================================================== //
  function randomIntCrypto(min, max) {
    min = Math.ceil(Number(min)); max = Math.floor(Number(max));
    if (!isFinite(min) || !isFinite(max) || max < min) throw new Error('Некорректный диапазон');
    const range = max - min + 1;
    if (range <= 0) throw new Error('Слишком большой диапазон');
    if (root.crypto && root.crypto.getRandomValues && range <= 0x100000000) {
      const a = new Uint32Array(1);
      const limit = Math.floor(0x100000000 / range) * range;
      let v;
      do { root.crypto.getRandomValues(a); v = a[0]; } while (v >= limit);
      return min + (v % range);
    }
    return min + Math.floor(Math.random() * range);
  }

  function randomNumbers(count, min, max, unique) {
    count = clamp(parseInt(count, 10) || 1, 1, 1000);
    min = Math.ceil(Number(min)); max = Math.floor(Number(max));
    if (!isFinite(min) || !isFinite(max) || max < min) throw new Error('Минимум должен быть не больше максимума');
    const range = max - min + 1;
    if (unique && count > range) throw new Error('Уникальных чисел больше, чем значений в диапазоне');
    const out = [], seen = new Set();
    let guard = 0;
    while (out.length < count && guard < count * 50) {
      guard++;
      const n = randomIntCrypto(min, max);
      if (unique) { if (seen.has(n)) continue; seen.add(n); }
      out.push(n);
    }
    return out;
  }

  function rollDice(count, sides) {
    count = clamp(parseInt(count, 10) || 1, 1, 50);
    sides = clamp(parseInt(sides, 10) || 6, 2, 1000);
    const out = []; for (let i = 0; i < count; i++) out.push(randomIntCrypto(1, sides));
    return out;
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = randomIntCrypto(0, i); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function pickFromList(items, count, unique) {
    const list = (items || []).filter(x => String(x).trim() !== '');
    if (!list.length) throw new Error('Список пуст');
    count = clamp(parseInt(count, 10) || 1, 1, 1000);
    if (unique) {
      if (count > list.length) throw new Error('Элементов для выбора больше, чем в списке');
      return shuffleArray(list).slice(0, count);
    }
    const out = []; for (let i = 0; i < count; i++) out.push(list[randomIntCrypto(0, list.length - 1)]);
    return out;
  }

  // ====================================================================== //
  //  JWT, hex, binary, URL
  // ====================================================================== //
  function b64UrlDecode(str) {
    let s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    s += '='.repeat((4 - (s.length % 4)) % 4);
    const bin = atob(s);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return T.utf8Decode(bytes);
  }

  function decodeJwt(token) {
    const parts = String(token || '').trim().split('.');
    if (parts.length < 2) throw new Error('JWT должен состоять из трёх частей через точку (header.payload.signature)');
    let header, payload;
    try { header = JSON.parse(b64UrlDecode(parts[0])); } catch (e) { throw new Error('Не удалось разобрать header (не Base64URL JSON)'); }
    try { payload = JSON.parse(b64UrlDecode(parts[1])); } catch (e) { throw new Error('Не удалось разобрать payload (не Base64URL JSON)'); }
    const now = Math.floor(Date.now() / 1000);
    const info = { header, payload, signature: parts[2] || '', hasSignature: !!parts[2] };
    if (typeof payload.exp === 'number') { info.expiresAt = new Date(payload.exp * 1000).toISOString(); info.expired = payload.exp < now; }
    if (typeof payload.iat === 'number') info.issuedAt = new Date(payload.iat * 1000).toISOString();
    if (typeof payload.nbf === 'number') { info.notBefore = new Date(payload.nbf * 1000).toISOString(); info.notYetValid = payload.nbf > now; }
    return info;
  }

  function textToHex(text) {
    const bytes = T.utf8Encode(text);
    const parts = [];
    for (let i = 0; i < bytes.length; i++) parts.push(bytes[i].toString(16).padStart(2, '0'));
    return parts.join(' ');
  }
  function hexToText(text) {
    const clean = String(text || '').replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '');
    if (clean.length % 2) throw new Error('В hex должно быть чётное количество цифр');
    const bytes = new Uint8Array(clean.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    return T.utf8Decode(bytes);
  }
  function textToBinary(text) {
    const bytes = T.utf8Encode(text);
    const parts = [];
    for (let i = 0; i < bytes.length; i++) parts.push(bytes[i].toString(2).padStart(8, '0'));
    return parts.join(' ');
  }
  function binaryToText(text) {
    const clean = String(text || '').replace(/[^01]/g, '');
    if (!clean.length) return '';
    if (clean.length % 8) throw new Error('В двоичном коде должно быть кратно 8 битам');
    const bytes = new Uint8Array(clean.length / 8);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 8, i * 8 + 8), 2);
    return T.utf8Decode(bytes);
  }

  function parseUrlInfo(url) {
    let u;
    try { u = new URL(String(url || '').trim()); } catch (e) { throw new Error('Некорректный URL — нужен адрес вида https://example.com/path?a=1'); }
    const params = [];
    u.searchParams.forEach((v, k) => params.push([k, v]));
    return { href: u.href, protocol: u.protocol.replace(':', ''), host: u.host, hostname: u.hostname, port: u.port || '(по умолчанию)', pathname: u.pathname, hash: u.hash || '', params };
  }

  function qrUrl(data, size) {
    const s = clamp(parseInt(size, 10) || 300, 80, 1000);
    return `https://api.qrserver.com/v1/create-qr-code/?size=${s}x${s}&margin=10&data=${encodeURIComponent(String(data || ''))}`;
  }

  // ====================================================================== //
  //  Шифры и коды: Цезарь, ROT13, Морзе, римские числа, HTML-сущности
  // ====================================================================== //
  const EN_ALPHA = 'abcdefghijklmnopqrstuvwxyz';
  const RU_ALPHA = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';

  function shiftLetter(ch, alpha, shift) {
    const idx = alpha.indexOf(ch.toLowerCase());
    if (idx < 0) return ch;
    const n = alpha.length;
    const out = alpha[((idx + shift) % n + n) % n];
    return ch === ch.toLowerCase() ? out : out.toUpperCase();
  }

  function caesar(text, shift) {
    shift = Math.round(Number(shift) || 0);
    let out = '';
    for (const ch of String(text == null ? '' : text)) {
      if (EN_ALPHA.includes(ch.toLowerCase())) out += shiftLetter(ch, EN_ALPHA, shift);
      else if (RU_ALPHA.includes(ch.toLowerCase())) out += shiftLetter(ch, RU_ALPHA, shift);
      else out += ch;
    }
    return out;
  }
  function rot13(text) { return caesar(text, 13); }

  const MORSE_LAT = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
    K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
    U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
    '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....',
    '7': '--...', '8': '---..', '9': '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--',
    "'": '.----.', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.',
    '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.'
  };
  const MORSE_CYR = {
    А: '.-', Б: '-...', В: '.--', Г: '--.', Д: '-..', Е: '.', Ж: '...-', З: '--..', И: '..', Й: '.---',
    К: '-.-', Л: '.-..', М: '--', Н: '-.', О: '---', П: '.--.', Р: '.-.', С: '...', Т: '-', У: '..-',
    Ф: '..-.', Х: '....', Ц: '-.-.', Ч: '---.', Ш: '----', Щ: '--.-', Ъ: '--.--', Ы: '-.--', Ь: '-..-',
    Э: '..-..', Ю: '..--', Я: '.-.-', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
    '6': '-....', '7': '--...', '8': '---..', '9': '----.', '0': '-----', '.': '.-.-.-', ',': '--..--',
    '?': '..--..', '!': '-.-.--', '-': '-....-', '/': '-..-.', ':': '---...', ';': '-.-.-.', '(': '-.--.',
    ')': '-.--.-', '"': '.-..-.', "'": '.----.'
  };

  function morseEncode(text, alphabet) {
    alphabet = alphabet || 'auto';
    const words = String(text == null ? '' : text).trim().split(/\s+/).filter(Boolean);
    return words.map(word => Array.from(word).map(ch => {
      const up = ch.toUpperCase();
      const isCyr = /[А-ЯЁ]/.test(up);
      const useCyr = alphabet === 'cyr' || (alphabet === 'auto' && isCyr);
      return (useCyr ? MORSE_CYR : MORSE_LAT)[up] || '?';
    }).join(' ')).join(' / ');
  }

  function morseDecode(code, alphabet) {
    const map = alphabet === 'cyr' ? MORSE_CYR : MORSE_LAT;
    const rev = {};
    for (const k of Object.keys(map)) rev[map[k]] = k;
    return String(code == null ? '' : code).trim().split(/\s*\/\s*/).map(word =>
      word.trim().split(/\s+/).filter(Boolean).map(tok => rev[tok] || '?').join('')).filter(Boolean).join(' ');
  }

  const ROMAN_TABLE = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  function romanEncode(num) {
    const n = Number(String(num == null ? '' : num).replace(',', '.').trim());
    if (!Number.isInteger(n) || n < 1 || n > 3999) throw new Error('Римские числа — целые от 1 до 3999');
    let v = n, out = '';
    for (const [val, sym] of ROMAN_TABLE) { while (v >= val) { out += sym; v -= val; } }
    return out;
  }
  function romanDecode(text) {
    const s = String(text == null ? '' : text).trim().toUpperCase();
    if (!s) throw new Error('Введите римское число');
    if (!/^[IVXLCDM]+$/.test(s)) throw new Error('В римском числе допустимы только I, V, X, L, C, D, M');
    const val = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    let total = 0;
    for (let i = 0; i < s.length; i++) {
      const cur = val[s[i]], next = val[s[i + 1]] || 0;
      total += cur < next ? -cur : cur;
    }
    if (total < 1 || total > 3999 || romanEncode(total) !== s) throw new Error('Некорректная запись римского числа');
    return total;
  }

  function htmlEscape(text) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(text == null ? '' : text).replace(/[&<>"']/g, c => map[c]);
  }
  function htmlUnescape(text) {
    const map = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: '\u00a0' };
    return String(text == null ? '' : text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
      if (code[0] === '#') {
        const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
      }
      const v = map[code.toLowerCase()];
      return v != null ? v : m;
    });
  }

  NS.Extras = {
    COMMON_PASSWORDS, PASSPHRASE_WORDS, analyzePassword, generatePassphrase, pwnedCount, humanTime,
    GRADIENT_PRESETS, normalizeStops, gradientCss, randomGradient, drawGradient, colorAt,
    TRANSLATE_LANGS, LANG_NAMES, googleTranslateUrl, parseGoogleTranslate, myMemoryUrl, parseMyMemory,
    splitForTranslate, translateText,
    parseDateTimeInput, dateInfo, dateDiffInfo, UNIT_CATEGORIES, convertUnits, formatNumber,
    randomIntCrypto, randomNumbers, rollDice, shuffleArray, pickFromList,
    b64UrlDecode, decodeJwt, textToHex, hexToText, textToBinary, binaryToText, parseUrlInfo, qrUrl,
    caesar, rot13, morseEncode, morseDecode, romanEncode, romanDecode, htmlEscape, htmlUnescape
  };
})(typeof window !== 'undefined' ? window : globalThis);
