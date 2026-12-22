/* NEPHRO STUDIO — главная страница. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;

  NS.Views.home = function (mount) {
    const sections = [
      ['Поиск', 'search', 'Поиск по разделам, инструментам, примерам ASCL, шаблонам промптов, командам и API.'],
      ['ASCL', 'ascl', 'Компилятор и декодер: .asc → PNG/JPG/WebP и обратно, примеры, промпт для LLM.'],
      ['Текст', 'text', 'Генератор на цепи Маркова, шаблоны промптов, операции над текстом и статистика.'],
      ['Изображения', 'image', 'Сглаживание пиксель-арта, 20 фильтров, палитра из картинки, ASCII-арт.'],
      ['3D', 'model', 'Процедурные модели (узел, суперформа, ландшафт, рельеф из картинки), экспорт OBJ / STL / PLY / GLTF.'],
      ['Нейросеть', 'neural', 'Чат с нейросетью: OpenRouter, OpenAI, Groq, DeepSeek или Gemini по API-ключу.'],
      ['Пароли', 'passwords', 'Проверка надёжности и утечек, генератор паролей и фраз-паролей.'],
      ['Градиенты', 'gradients', 'CSS-градиенты: линейный, радиальный, конический, пресеты и экспорт в PNG.'],
      ['Перевод', 'translate', 'Перевод текста на 90+ языков через Google Translate и MyMemory.'],
      ['Калькулятор', 'calculator', 'Выражения, скобки, функции, проценты, факториал и история вычислений.'],
      ['Утилиты', 'tools', 'Цвет и палитры, Base64 / URL / JSON / хеши, HEX и двоичный код, случайные числа, даты, единицы, JWT, QR, шифры, таймер, блокнот.'],
      ['Версии', 'versions', 'История версий: что нового в 1.1.0 и 1.0.0.'],
      ['API', 'api', 'Статические файлы для curl: каталог, промпт ASCL, примеры, демо-картинка, 3D-сэмплы.']
    ];
    const list = h('div', { class: 'tool-list' }, sections.map(([name, route, desc]) =>
      h('button', { class: 'tool-row', onclick: () => NS.App.navigate(route) },
        h('span', { class: 'tool-name' }, name),
        h('span', { class: 'tool-desc' }, desc),
        h('span', { class: 'tool-arrow' }, '→'))));

    mount.appendChild(h('div', { class: 'home-page' },
      h('div', { class: 'card home-intro' },
        h('h2', {}, 'Nephro Studio'),
        h('p', {}, 'Набор инструментов для работы с ASCL, текстом, изображениями, 3D, паролями, градиентами, переводом и вычислениями. Всё считается в браузере, установка не нужна.'),
        h('p', { class: 'hint' }, 'Исходники и десктопная версия: ',
          h('a', { href: 'https://github.com/AlexStar500/nephro', target: '_blank', rel: 'noopener' }, 'github.com/AlexStar500/nephro'),
          '. Статические файлы для curl — в разделе ', h('a', { href: '#/api' }, 'API'), '.')),
      h('div', { class: 'card home-tools' }, h('h3', {}, 'Разделы'), list),
      h('div', { class: 'home-foot muted small' }, 'Nephro Studio 1.1.0 · (c) R.b.o. 2026 · ', h('a', { href: '#/versions' }, 'История версий'), ' · ', h('a', { href: '#/api' }, 'API'), ' · ',
        h('a', { href: 'https://github.com/AlexStar500/nephro', target: '_blank', rel: 'noopener' }, 'GitHub'))));

    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
