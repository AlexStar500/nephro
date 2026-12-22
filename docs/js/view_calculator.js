/* NEPHRO STUDIO — калькулятор выражений. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const C = NS.Calc;
  const HIST_KEY = 'nephro.calc.history.v1';

  NS.Views.calculator = function (mount) {
    let history = [];
    try { history = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch (e) { history = []; }
    if (!Array.isArray(history)) history = [];

    const display = h('input', { type: 'text', class: 'calc-display', placeholder: 'Например: (2 + 3) * sqrt(16)', autocomplete: 'off', spellcheck: 'false' });
    const resultEl = h('div', { class: 'calc-result' }, '');
    const histBox = h('div', { class: 'calc-history' });
    const histEmpty = h('div', { class: 'hint' }, 'Здесь появятся последние вычисления. Клик по записи вернёт выражение в поле.');

    function saveHistory() {
      try { localStorage.setItem(HIST_KEY, JSON.stringify(history.slice(0, 30))); } catch (e) { /* ignore */ }
    }

    function renderHistory() {
      UI.clear(histBox);
      if (!history.length) { histBox.appendChild(histEmpty); return; }
      history.slice(0, 30).forEach((item) => {
        const btn = h('button', { class: 'calc-hist-item', title: 'Подставить выражение', onclick: () => {
          display.value = item.expr; evaluateCurrent(false); display.focus();
        } },
        h('span', {}, item.expr),
        h('span', { class: 'r' }, '= ' + item.result));
        histBox.appendChild(btn);
      });
    }

    function addHistory(expr, result) {
      history = [{ expr, result }].concat(history.filter(x => !(x.expr === expr && x.result === result))).slice(0, 30);
      saveHistory(); renderHistory();
    }

    function evaluateCurrent(commit) {
      const expr = display.value.trim();
      if (!expr) { resultEl.textContent = ''; resultEl.style.color = ''; return; }
      try {
        const value = C.evaluate(expr);
        const text = C.format(value);
        resultEl.style.color = 'var(--cyan)';
        resultEl.textContent = '= ' + text;
        if (commit) {
          addHistory(expr, text);
          UI.setStatus('Результат: ' + text, 'good');
        }
      } catch (e) {
        resultEl.style.color = 'var(--err)';
        resultEl.textContent = '⚠ ' + e.message;
        if (commit) UI.toast(e.message, 'err');
      }
    }

    function insert(text) {
      const start = display.selectionStart == null ? display.value.length : display.selectionStart;
      const end = display.selectionEnd == null ? display.value.length : display.selectionEnd;
      display.value = display.value.slice(0, start) + text + display.value.slice(end);
      const pos = start + text.length;
      display.focus();
      try { display.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
      evaluateCurrent(false);
    }

    function backspace() {
      const start = display.selectionStart == null ? display.value.length : display.selectionStart;
      const end = display.selectionEnd == null ? display.value.length : display.selectionEnd;
      if (start !== end) {
        display.value = display.value.slice(0, start) + display.value.slice(end);
        try { display.setSelectionRange(start, start); } catch (e) { /* ignore */ }
      } else if (start > 0) {
        display.value = display.value.slice(0, start - 1) + display.value.slice(start);
        try { display.setSelectionRange(start - 1, start - 1); } catch (e) { /* ignore */ }
      }
      display.focus();
      evaluateCurrent(false);
    }

    display.addEventListener('input', () => evaluateCurrent(false));
    display.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); evaluateCurrent(true); }
      else if (e.key === 'Escape') { display.value = ''; evaluateCurrent(false); }
    });

    const keys = [
      ['C', 'clear', 'fn'], ['⌫', 'back', 'fn'], ['(', '(', 'fn'], [')', ')', 'fn'],
      ['7', '7', ''], ['8', '8', ''], ['9', '9', ''], ['÷', '/', ''],
      ['4', '4', ''], ['5', '5', ''], ['6', '6', ''], ['×', '*', ''],
      ['1', '1', ''], ['2', '2', ''], ['3', '3', ''], ['−', '-', ''],
      ['0', '0', ''], ['.', '.', ''], ['%', '%', ''], ['+', '+', ''],
      ['^', '^', 'fn'], ['√', 'sqrt(', 'fn'], ['sin', 'sin(', 'fn'], ['cos', 'cos(', 'fn'],
      ['tan', 'tan(', 'fn'], ['log', 'log(', 'fn'], ['ln', 'ln(', 'fn'], ['π', 'pi', 'fn'],
      ['e', 'e', 'fn'], ['!', '!', 'fn'], ['mod', ' mod ', 'fn'], ['=', 'equals', 'primary']
    ];
    const keypad = h('div', { class: 'calc-keys' }, keys.map(([label, val, cls]) =>
      h('button', { class: 'btn ' + (cls === 'primary' ? 'primary' : cls === 'fn' ? 'fn' : 'small'), onclick: () => {
        if (val === 'clear') { display.value = ''; evaluateCurrent(false); display.focus(); }
        else if (val === 'back') backspace();
        else if (val === 'equals') evaluateCurrent(true);
        else insert(val);
      } }, label)));

    const calcCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Калькулятор'),
      display, resultEl,
      h('div', { class: 'row', style: { marginTop: '10px' } },
        h('button', { class: 'btn small', onclick: () => UI.copyText(resultEl.textContent.replace(/^=\s*/, ''), 'Результат скопирован') }, 'Скопировать результат'),
        h('span', { class: 'hint' }, 'Enter — вычислить, Esc — очистить. Поддерживаются + − × ÷ ^, скобки, % (процент), ! (факториал), mod, pi, e, sin/cos/tan (в градусах), sqrt, log, ln, abs, round и другие функции.')),
      keypad);

    const historyCard = h('div', { class: 'card' },
      h('div', { class: 'card-title', style: { justifyContent: 'space-between' } },
        h('span', {}, 'История вычислений'),
        h('button', { class: 'btn small ghost', onclick: () => { history = []; saveHistory(); renderHistory(); UI.setStatus('История очищена', 'info'); } }, 'Очистить историю')),
      histBox);

    mount.appendChild(h('div', { class: 'grid2' }, calcCard, historyCard));
    renderHistory();
    evaluateCurrent(false);
    display.focus();
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
