/* NEPHRO STUDIO — пароли: проверка надёжности, генератор, фразы, проверка утечек. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const T = NS.Tools, E = NS.Extras;

  NS.Views.passwords = function (mount) {
    const scoreColors = ['var(--err)', 'var(--err)', 'var(--warn)', 'var(--good)', 'var(--good)'];

    // ====================================================================== //
    //  Проверка пароля
    // ====================================================================== //
    let pwInput, pwMeter, pwScore, pwDetails, pwWarn, pwTips, leakOut, leakBtn;
    let leakSeq = 0;

    function buildMeter() {
      pwMeter = h('div', { class: 'pw-meter' });
      for (let i = 0; i < 5; i++) pwMeter.appendChild(h('span', {}));
      return pwMeter;
    }

    function updateCheck() {
      const val = pwInput.value;
      const res = E.analyzePassword(val);
      const segs = UI.$$('span', pwMeter);
      segs.forEach((seg, i) => {
        seg.style.background = i <= res.score && val ? scoreColors[res.score] : 'var(--line)';
      });
      if (!val) {
        pwScore.textContent = 'Введите пароль — оценка появится сразу';
        pwScore.style.color = 'var(--muted)';
        pwDetails.textContent = '';
      } else {
        pwScore.textContent = `Надёжность: ${res.label} · ${res.score + 1}/5`;
        pwScore.style.color = scoreColors[res.score];
        const cls = [];
        if (res.classes.lower) cls.push('строчные');
        if (res.classes.upper) cls.push('заглавные');
        if (res.classes.digits) cls.push('цифры');
        if (res.classes.symbols) cls.push('символы');
        pwDetails.textContent = `Длина: ${res.length} · алфавит: ${res.pool} символов · энтропия: ${res.entropy} бит\n` +
          `Символы: ${cls.join(', ') || '—'}\n` +
          `Взлом перебором: ${res.crackText} (оценка при 10 млрд попыток/с)`;
      }
      UI.clear(pwWarn);
      if (res.warnings.length) {
        for (const w of res.warnings) pwWarn.appendChild(h('div', { class: 'pw-note err' }, '✕ ' + w));
      } else if (val) {
        pwWarn.appendChild(h('div', { class: 'pw-note good' }, '✓ Явных слабых мест не найдено'));
      }
      UI.clear(pwTips);
      for (const s of res.suggestions) pwTips.appendChild(h('div', { class: 'pw-note muted' }, '· ' + s));
      leakOut.textContent = '';
      leakOut.style.color = '';
      leakBtn.disabled = !val;
    }

    async function checkLeaks() {
      const val = pwInput.value;
      if (!val) { UI.toast('Сначала введите пароль', 'warn'); return; }
      const seq = ++leakSeq;
      leakBtn.disabled = true;
      leakOut.style.color = 'var(--warn)';
      leakOut.textContent = 'Проверяю базу утечек (пароль никуда не отправляется)…';
      try {
        const count = await E.pwnedCount(val);
        if (seq !== leakSeq) return;
        if (count > 0) {
          leakOut.style.color = 'var(--err)';
          leakOut.textContent = `⚠ Пароль найден в утечках ${count.toLocaleString('ru-RU')} раз(а). Не используйте его — придумайте новый.`;
          UI.setStatus('Пароль найден в утечках: ' + count, 'warn');
        } else {
          leakOut.style.color = 'var(--good)';
          leakOut.textContent = '✓ В базе HaveIBeenPwned этот пароль не найден.';
          UI.setStatus('Пароль не найден в известных утечках', 'good');
        }
      } catch (err) {
        if (seq !== leakSeq) return;
        leakOut.style.color = 'var(--err)';
        leakOut.textContent = '⚠ ' + (err && err.message ? err.message : 'не удалось проверить утечки');
      } finally {
        if (seq === leakSeq) leakBtn.disabled = !pwInput.value;
      }
    }

    const showToggle = h('input', { type: 'checkbox' });
    showToggle.addEventListener('change', () => { pwInput.type = showToggle.checked ? 'text' : 'password'; });
    pwInput = h('input', { type: 'password', placeholder: 'Введите пароль для проверки…', autocomplete: 'off', spellcheck: 'false', style: { fontSize: '16px', padding: '11px 12px' } });
    pwInput.addEventListener('input', updateCheck);
    pwScore = h('div', { class: 'pw-score' }, '');
    pwDetails = h('div', { class: 'out-box mono small', style: { minHeight: 'auto', marginTop: '10px', whiteSpace: 'pre-wrap' } });
    pwWarn = h('div', { style: { marginTop: '10px', display: 'grid', gap: '4px' } });
    pwTips = h('div', { style: { marginTop: '8px', display: 'grid', gap: '4px' } });
    leakOut = h('div', { class: 'pw-leak', style: { marginTop: '10px', minHeight: '20px' } }, '');
    leakBtn = h('button', { class: 'btn small cyan', onclick: checkLeaks }, 'Проверить утечки');

    const checkCard = h('div', { class: 'card', style: { gridColumn: '1 / -1' } },
      h('div', { class: 'card-title' }, 'Проверка пароля'),
      pwInput,
      h('div', { class: 'row', style: { marginTop: '8px' } },
        h('label', { class: 'check' }, showToggle, h('span', {}, 'Показать пароль')),
        h('span', { class: 'hint' }, 'Оценка считается прямо в браузере и никуда не отправляется.')),
      buildMeter(), pwScore, pwDetails, pwWarn, pwTips,
      h('div', { class: 'row', style: { marginTop: '12px' } }, leakBtn,
        h('span', { class: 'hint' }, 'Проверка утечек через HaveIBeenPwned: отправляются только первые 5 символов SHA-1-хеша (k-anonymity), сам пароль не передаётся.')),
      leakOut);

    // ====================================================================== //
    //  Генератор паролей
    // ====================================================================== //
    let pwLen, cbUpper, cbDigits, cbSymbols, genOut, genInfo;
    function genPasswords() {
      const len = Math.max(6, Math.min(128, parseInt(pwLen.value, 10) || 20));
      const opts = { upper: cbUpper.checked, digits: cbDigits.checked, symbols: cbSymbols.checked };
      const list = [];
      for (let i = 0; i < 5; i++) list.push(T.generatePassword(len, opts));
      genOut.value = list.join('\n');
      const st = E.analyzePassword(list[0]);
      genInfo.innerHTML = `<span style="color:${scoreColors[st.score]}">Надёжность: ${st.label} · ${st.entropy} бит</span><br>Сгенерировано 5 паролей по ${len} символов. Нажмите «Скопировать», чтобы забрать все.`;
      UI.setStatus('Сгенерировано 5 паролей по ' + len + ' символов', 'good');
    }

    pwLen = h('input', { type: 'number', min: 6, max: 128, value: 20, style: { width: '84px' } });
    cbUpper = h('input', { type: 'checkbox', checked: true });
    cbDigits = h('input', { type: 'checkbox', checked: true });
    cbSymbols = h('input', { type: 'checkbox', checked: true });
    genOut = h('textarea', { class: 'editor', readOnly: true, style: { height: '150px', minHeight: '120px', fontFamily: 'var(--mono)' } });
    genInfo = h('div', { class: 'hint', style: { marginTop: '8px', minHeight: '34px' } }, '');

    const genCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Генератор паролей'),
      h('div', { class: 'row' },
        h('span', { class: 'small muted' }, 'Длина'), pwLen,
        UI.check('Заглавные', cbUpper), UI.check('Цифры', cbDigits), UI.check('Символы', cbSymbols)),
      h('div', { class: 'row', style: { marginTop: '10px' } },
        h('button', { class: 'btn primary small', onclick: genPasswords }, 'Сгенерировать'),
        h('button', { class: 'btn small', onclick: () => UI.copyText(genOut.value, 'Пароли скопированы') }, 'Скопировать')),
      h('div', { style: { marginTop: '8px' } }, genOut), genInfo);

    // ====================================================================== //
    //  Фраза-пароль
    // ====================================================================== //
    let phWords, phSep, phNum, phOut, phInfo;
    function genPassphrase() {
      const res = E.generatePassphrase(parseInt(phWords.value, 10) || 5, phSep.value, phNum.checked);
      phOut.value = res.text;
      phInfo.textContent = `Слов в словаре: ${res.words} · энтропия: ${res.entropy} бит · такой пароль легко запомнить и трудно подобрать.`;
      UI.setStatus('Фраза-пароль сгенерирована', 'good');
    }
    phWords = h('select', {}, [4, 5, 6, 7, 8].map(n => h('option', { value: n, selected: n === 5 }, n + ' слов')));
    phSep = h('select', {}, [['-', 'через дефис'], ['_', 'через подчёркивание'], [' ', 'через пробел'], ['.', 'через точку'], [',', 'через запятую']].map(([v, l]) => h('option', { value: v }, l)));
    phNum = h('input', { type: 'checkbox', checked: true });
    phOut = h('input', { type: 'text', readOnly: true, class: 'mono', style: { fontSize: '16px', padding: '11px 12px' } });
    phInfo = h('div', { class: 'hint', style: { marginTop: '8px', minHeight: '34px' } }, '');

    const phraseCard = h('div', { class: 'card' },
      h('div', { class: 'card-title' }, 'Фраза-пароль'),
      h('div', { class: 'row' },
        h('span', { class: 'small muted' }, 'Длина'), phWords,
        h('span', { class: 'small muted' }, 'Разделитель'), phSep,
        UI.check('Добавить число', phNum)),
      h('div', { class: 'row', style: { marginTop: '10px' } },
        h('button', { class: 'btn primary small', onclick: genPassphrase }, 'Сгенерировать фразу'),
        h('button', { class: 'btn small', onclick: () => UI.copyText(phOut.value, 'Фраза скопирована') }, 'Скопировать')),
      h('div', { style: { marginTop: '8px' } }, phOut), phInfo);

    mount.appendChild(h('div', { class: 'grid2' }, checkCard, genCard, phraseCard,
      h('div', { class: 'card soft' },
        h('div', { class: 'card-title' }, 'Как выбрать пароль'),
        h('div', { class: 'hint', style: { lineHeight: '1.65' } },
          '· Для важных аккаунтов — не короче 12–16 символов или фраза из 5–7 случайных слов.\n',
          '· Не используйте один пароль на нескольких сайтах и не храните его в открытом виде.\n',
          '· Пароль из генератора создаётся через crypto.getRandomValues и не зависит от Math.random.\n',
          '· Проверка утечек работает по k-anonymity: браузер считает SHA-1 локально и отправляет на api.pwnedpasswords.com только первые 5 hex-символов.'))));

    NS.ViewActions.genPassphrase = () => { genPassphrase(); phOut.focus(); };
    NS.ViewActions.genPasswords = () => { genPasswords(); genOut.focus(); };
    genPasswords();
    genPassphrase();
    updateCheck();
    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
