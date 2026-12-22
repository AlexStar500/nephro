/* NEPHRO STUDIO — калькулятор выражений: рекурсивный разбор без eval. */
(function (root) {
  'use strict';
  const NS = root.Nephro = root.Nephro || {};

  const CONSTANTS = { pi: Math.PI, e: Math.E };
  const FUNCTIONS = {
    sin: (x) => Math.sin(x * Math.PI / 180),
    cos: (x) => Math.cos(x * Math.PI / 180),
    tan: (x) => Math.tan(x * Math.PI / 180),
    asin: (x) => Math.asin(x) * 180 / Math.PI,
    acos: (x) => Math.acos(x) * 180 / Math.PI,
    atan: (x) => Math.atan(x) * 180 / Math.PI,
    sqrt: Math.sqrt,
    cbrt: Math.cbrt,
    abs: Math.abs,
    ln: Math.log,
    log: Math.log10,
    log2: Math.log2,
    exp: Math.exp,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    sign: Math.sign,
    deg: (x) => x * 180 / Math.PI,
    rad: (x) => x * Math.PI / 180
  };

  function tokenize(input) {
    let s = String(input == null ? '' : input);
    s = s.replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
      .replace(/√/g, 'sqrt').replace(/π/g, 'pi').replace(/²/g, '^2').replace(/³/g, '^3');
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        const raw = s.slice(i, j);
        if ((raw.match(/\./g) || []).length > 1 || raw === '.') throw new Error('Некорректное число: ' + raw);
        const value = parseFloat(raw);
        if (!isFinite(value)) throw new Error('Некорректное число: ' + raw);
        tokens.push({ type: 'num', value });
        i = j; continue;
      }
      if (/[A-Za-zА-Яа-яЁё_]/.test(ch)) {
        let j = i;
        while (j < s.length && /[A-Za-zА-Яа-яЁё0-9_]/.test(s[j])) j++;
        const name = s.slice(i, j).toLowerCase();
        if (name === 'пи') tokens.push({ type: 'ident', value: 'pi' });
        else if (name === 'мод') tokens.push({ type: 'ident', value: 'mod' });
        else tokens.push({ type: 'ident', value: name });
        i = j; continue;
      }
      if ('+-*/^%!(),'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++; continue;
      }
      throw new Error('Неизвестный символ: ' + ch);
    }
    return tokens;
  }

  function factorial(n) {
    if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) throw new Error('Факториал — только для целых неотрицательных чисел');
    if (n > 170) throw new Error('Слишком большое число для факториала');
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }

  function evaluate(expr) {
    const tokens = tokenize(expr);
    if (!tokens.length) throw new Error('Введите выражение');
    let pos = 0;
    const peek = () => tokens[pos];
    const isOp = (v) => { const t = peek(); return t && t.type === 'op' && t.value === v; };
    const expectOp = (v) => { if (!isOp(v)) throw new Error('Ожидается «' + v + '»'); pos++; };

    function parseExpression() {
      let v = parseTerm();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = tokens[pos++].value;
        const r = parseTerm();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    function parseTerm() {
      let v = parseUnary();
      while (peek()) {
        if (peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
          const op = tokens[pos++].value;
          const r = parseUnary();
          if (op === '/') {
            if (r === 0) throw new Error('Деление на ноль');
            v = v / r;
          } else v = v * r;
        } else if (peek().type === 'ident' && peek().value === 'mod') {
          pos++;
          const r = parseUnary();
          if (r === 0) throw new Error('Деление на ноль');
          v = v % r;
        } else if (peek().type === 'num' || peek().type === 'ident' || isOp('(')) {
          // неявное умножение: 2pi, 3(4+5), 2sqrt(9)
          v = v * parseUnary();
        } else break;
      }
      return v;
    }
    function parseUnary() {
      if (isOp('-')) { pos++; return -parseUnary(); }
      if (isOp('+')) { pos++; return parseUnary(); }
      return parsePower();
    }
    function parsePower() {
      const base = parsePostfix();
      if (isOp('^')) {
        pos++;
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    }
    function parsePostfix() {
      let v = parsePrimary();
      while (isOp('!') || isOp('%')) {
        const op = tokens[pos++].value;
        if (op === '!') v = factorial(v);
        else v = v / 100;
      }
      return v;
    }
    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error('Неожиданный конец выражения');
      if (t.type === 'num') { pos++; return t.value; }
      if (t.type === 'ident') {
        pos++;
        if (Object.prototype.hasOwnProperty.call(CONSTANTS, t.value)) return CONSTANTS[t.value];
        if (Object.prototype.hasOwnProperty.call(FUNCTIONS, t.value)) {
          expectOp('(');
          const arg = parseExpression();
          expectOp(')');
          return FUNCTIONS[t.value](arg);
        }
        throw new Error('Неизвестная функция или константа: ' + t.value);
      }
      if (isOp('(')) {
        pos++;
        const v = parseExpression();
        expectOp(')');
        return v;
      }
      throw new Error('Неожиданный символ: ' + t.value);
    }

    const result = parseExpression();
    if (pos < tokens.length) throw new Error('Лишний символ: ' + tokens[pos].value);
    if (!isFinite(result)) throw new Error('Результат не является числом');
    return result;
  }

  function format(value) {
    if (!Number.isFinite(value)) return String(value);
    if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
    const a = Math.abs(value);
    if (a !== 0 && (a >= 1e15 || a < 1e-9)) return value.toExponential(8).replace(/\.?0+e/, 'e');
    return String(Number(value.toPrecision(12)));
  }

  NS.Calc = { evaluate, format, tokenize, CONSTANTS, FUNCTIONS };
})(typeof window !== 'undefined' ? window : globalThis);
