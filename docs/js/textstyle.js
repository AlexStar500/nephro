/* NEPHRO HUB — стили текста: Unicode-шрифты, регистр, декор и Markdown. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};

  function buildRange(upperStart, lowerStart, digitStart, opts) {
    opts = opts || {};
    const up = {}, low = {}, dig = {};
    for (let i = 0; i < 26; i++) {
      up[String.fromCharCode(65 + i)] = String.fromCodePoint(upperStart + i);
      low[String.fromCharCode(97 + i)] = String.fromCodePoint(lowerStart + i);
    }
    if (digitStart) for (let i = 0; i < 10; i++) dig[String.fromCharCode(48 + i)] = String.fromCodePoint(digitStart + i);
    for (const k of Object.keys(opts.exceptions || {})) {
      const v = opts.exceptions[k];
      if (k >= 'A' && k <= 'Z') up[k] = v; else low[k] = v;
    }
    return { up, low, dig };
  }

  const MAPS = {
    bold: buildRange(0x1D400, 0x1D41A, 0x1D7CE),
    italic: buildRange(0x1D434, 0x1D44E, 0, { exceptions: { h: 'ℎ' } }),
    boldItalic: buildRange(0x1D468, 0x1D482, 0),
    sansBold: buildRange(0x1D5D4, 0x1D5EE, 0x1D7EC),
    sansItalic: buildRange(0x1D608, 0x1D622, 0),
    sans: buildRange(0x1D5A0, 0x1D5BA, 0x1D7E2),
    monospace: buildRange(0x1D670, 0x1D68A, 0x1D7F6),
    script: buildRange(0x1D49C, 0x1D4B6, 0, { exceptions: { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' } }),
    boldScript: buildRange(0x1D4D0, 0x1D4EA, 0),
    fraktur: buildRange(0x1D504, 0x1D51E, 0, { exceptions: { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' } }),
    boldFraktur: buildRange(0x1D56C, 0x1D586, 0),
    doubleStruck: buildRange(0x1D538, 0x1D552, 0x1D7D8, { exceptions: { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' } })
  };

  const SMALL_CAPS = {
    a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ',
    m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ'
  };

  const CIRCLED = {};
  for (let i = 0; i < 26; i++) {
    CIRCLED[String.fromCharCode(65 + i)] = String.fromCodePoint(0x24B6 + i);
    CIRCLED[String.fromCharCode(97 + i)] = String.fromCodePoint(0x24D0 + i);
  }
  for (let i = 0; i < 10; i++) CIRCLED[String.fromCharCode(48 + i)] = i === 0 ? '⓪' : String.fromCodePoint(0x2460 + i - 1);

  const UPSIDE = {
    a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ',
    n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
    A: '∀', B: '𐐒', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H', I: 'I', J: 'ſ', K: 'ʞ', L: '˥', M: 'W',
    N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ᴚ', S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
    '.': '˙', ',': "'", '?': '¿', '!': '¡', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<'
  };

  function mapChars(text, mapFn) {
    return Array.from(String(text == null ? '' : text)).map(mapFn).join('');
  }

  function mapFont(text, map) {
    return mapChars(text, (ch) => {
      if (map.up[ch]) return map.up[ch];
      if (map.low[ch]) return map.low[ch];
      if (map.dig && map.dig[ch]) return map.dig[ch];
      return ch;
    });
  }

  function titleCase(text) {
    return String(text == null ? '' : text).replace(/(^|\s)(\S)/gu, (m, sp, ch) => sp + ch.toUpperCase());
  }

  function markLines(text, prefix) {
    return String(text == null ? '' : text).split('\n').map(line => line ? prefix + line : line).join('\n');
  }

  const STYLES = [
    { key: 'bold', label: 'Жирный', sample: 'Bold' },
    { key: 'italic', label: 'Курсив', sample: 'Italic' },
    { key: 'boldItalic', label: 'Жирный курсив', sample: 'Bold italic' },
    { key: 'sansBold', label: 'Жирный без засечек', sample: 'Sans bold' },
    { key: 'sansItalic', label: 'Курсив без засечек', sample: 'Sans italic' },
    { key: 'sans', label: 'Без засечек', sample: 'Sans' },
    { key: 'monospace', label: 'Моноширинный', sample: 'Mono' },
    { key: 'script', label: 'Рукописный', sample: 'Script' },
    { key: 'boldScript', label: 'Жирный рукописный', sample: 'Bold script' },
    { key: 'fraktur', label: 'Готический', sample: 'Fraktur' },
    { key: 'boldFraktur', label: 'Жирный готический', sample: 'Bold fraktur' },
    { key: 'doubleStruck', label: 'Контурный', sample: 'Double' },
    { key: 'smallCaps', label: 'Капитель', sample: 'Small caps' },
    { key: 'circled', label: 'В кружках', sample: 'Circled' },
    { key: 'fullwidth', label: 'Широкий', sample: 'Fullwidth' },
    { key: 'upper', label: 'ЗАГЛАВНЫЕ', sample: 'Upper' },
    { key: 'lower', label: 'строчные', sample: 'Lower' },
    { key: 'title', label: 'Каждое Слово', sample: 'Title Case' },
    { key: 'strike', label: 'Зачёркнутый', sample: 'Strike' },
    { key: 'underline', label: 'Подчёркнутый', sample: 'Underline' },
    { key: 'spaced', label: 'С пробелами', sample: 'Spaced' },
    { key: 'upsideDown', label: 'Вверх ногами', sample: 'Upside down' },
    { key: 'markdownBold', label: 'Markdown: жирный', sample: '**Bold**' },
    { key: 'markdownItalic', label: 'Markdown: курсив', sample: '*Italic*' },
    { key: 'markdownHeading', label: 'Markdown: заголовок', sample: '## Heading' },
    { key: 'markdownQuote', label: 'Markdown: цитата', sample: '> Quote' },
    { key: 'markdownCode', label: 'Markdown: код', sample: '`code`' }
  ];

  function applyStyle(text, key) {
    const s = String(text == null ? '' : text);
    if (MAPS[key]) return mapFont(s, MAPS[key]);
    switch (key) {
      case 'smallCaps': return mapChars(s, ch => SMALL_CAPS[ch.toLowerCase()] || ch);
      case 'circled': return mapChars(s, ch => CIRCLED[ch] || ch);
      case 'fullwidth': return mapChars(s, ch => { const c = ch.codePointAt(0); return c >= 0x21 && c <= 0x7e ? String.fromCodePoint(c + 0xfee0) : ch; });
      case 'upper': return s.toUpperCase();
      case 'lower': return s.toLowerCase();
      case 'title': return titleCase(s);
      case 'strike': return mapChars(s, ch => ch === ' ' || ch === '\n' ? ch : ch + '\u0336');
      case 'underline': return mapChars(s, ch => ch === ' ' || ch === '\n' ? ch : ch + '\u0332');
      case 'spaced': return Array.from(s).join(' ');
      case 'upsideDown': return Array.from(s).reverse().map(ch => UPSIDE[ch] || ch).join('');
      case 'markdownBold': return s.trim() ? '**' + s + '**' : s;
      case 'markdownItalic': return s.trim() ? '*' + s + '*' : s;
      case 'markdownHeading': return markLines(s, '## ');
      case 'markdownQuote': return markLines(s, '> ');
      case 'markdownCode': return s.trim() ? '`' + s + '`' : s;
      default: return s;
    }
  }

  function wrapMarkdown(text, action) {
    const s = String(text == null ? '' : text);
    switch (action) {
      case 'bold': return '**' + s + '**';
      case 'italic': return '*' + s + '*';
      case 'heading': return '## ' + s;
      case 'list': return markLines(s, '- ');
      case 'quote': return markLines(s, '> ');
      case 'code': return '`' + s + '`';
      case 'codeblock': return '```\n' + s + '\n```';
      default: return s;
    }
  }

  NS.TextStyle = { STYLES, applyStyle, wrapMarkdown, mapFont, MAPS };
})(typeof window !== 'undefined' ? window : globalThis);
