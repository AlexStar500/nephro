/* NEPHRO STUDIO — главная страница / лендинг. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;
  const App = () => NS.App;

  NS.Views.home = function (mount) {
    const modules = [
      { route: 'ascl', icon: '◈', color: 'var(--cyan)', title: 'ASCL-лаборатория',
        desc: 'Картинка ⇄ код. Компилятор и декодер ASCL, редактор с живым превью, примеры и промпт для нейросетей.',
        bullets: ['PNG / JPG / WebP → .asc и обратно', '5 встроенных примеров, 6 стилей цвета', 'ASCL-промпт для LLM одной кнопкой'] },
      { route: 'text', icon: '✦', color: 'var(--accent-hi)', title: 'Текст-лаборатория',
        desc: 'Генератор текста на цепи Маркова, кузница промптов и 25+ текстовых операций со статистикой.',
        bullets: ['Встроенный русский корпус + свой текст', '9 шаблонов промптов для нейросетей', 'Регистры, чистка, частоты, ROT13'] },
      { route: 'image', icon: '◐', color: 'var(--pink)', title: 'Сглаживание и фильтры',
        desc: 'Пиксель-арт превращается в мягкие картинки: авто-поиск сетки, LANCZOS-подобное увеличение и 20 фильтров.',
        bullets: ['Пиксель-арт → гладкая картинка', 'Bilateral, median, unsharp, квантизация', 'Палитра, ASCII-арт, экспорт'] },
      { route: 'model', icon: '⬢', color: 'var(--cyan)', title: '3D-лаборатория',
        desc: 'Процедурные модели: узел, суперформа, ландшафт, рельеф из картинки. Рендер и экспорт.',
        bullets: ['10 генераторов + рельеф из картинки', 'OBJ, STL, PLY, GLTF 2.0', 'Поворот мышью, зум, каркас'] },
      { route: 'neural', icon: '✹', color: 'var(--accent-hi)', title: 'Нейро-чат',
        desc: 'Любой OpenAI-совместимый сервер: OpenAI, OpenRouter, Ollama, LM Studio, Groq, DeepSeek, Gemini.',
        bullets: ['Потоковый ответ и история диалога', 'ASCL-промпт одной кнопкой', 'Картинка → ASCL-код в сообщение'] },
      { route: 'api', icon: '⌘', color: 'var(--warn)', title: 'API для curl',
        desc: 'Статические GET-ресурсы прямо с GitHub Pages и локальный REST-сервер для всех POST-операций.',
        bullets: ['GET /api/catalog.json, /api/ascl/prompt.txt', 'python main.py serve → /api/compile, /api/smooth…', 'curl-рецепты для каждого модуля'] }
    ];

    const hero = h('section', { class: 'hero' },
      h('div', { class: 'hero-badge' }, '◉ НЕЙРО-МАСТЕРСКАЯ · 100% В БРАУЗЕРЕ · CORTEX EDITION'),
      h('h2', { class: 'hero-title gradient-text' }, 'NEPHRO STUDIO'),
      h('p', { class: 'hero-lead' }, 'ASCL, генерация текста, сглаженные картинки, 3D-модели, нейро-чат и кухня инструментов — в одном окне. Всё считается прямо в браузере, а для терминала есть curl API.'),
      h('div', { class: 'hero-actions' },
        h('button', { class: 'btn primary big', onclick: () => App().navigate('ascl') }, '◈ Открыть ASCL-лабораторию'),
        h('button', { class: 'btn cyan big', onclick: () => App().navigate('image') }, '◐ Сгладить пиксель-арт'),
        h('button', { class: 'btn ghost big', onclick: () => App().navigate('api') }, '⌘ API для curl'),
        h('a', { class: 'btn ghost big', href: 'https://github.com/AlexStar500/nephro', target: '_blank', rel: 'noopener' }, 'GitHub ↗')),
      h('div', { class: 'chips' },
        h('span', { class: 'chip cyan' }, 'v1.0.0'),
        h('span', { class: 'chip violet' }, 'Cortex edition'),
        h('span', { class: 'chip green' }, 'работает офлайн после загрузки'),
        h('span', { class: 'chip' }, 'ASCL пиксель-в-пиксель'),
        h('span', { class: 'chip' }, 'curl-ready REST')
      )
    );

    const cards = h('section', { class: 'module-grid' }, modules.map(m =>
      h('button', { class: 'module-card', style: { '--mc': m.color }, onclick: () => App().navigate(m.route) },
        h('div', { class: 'mc-head' }, h('span', { class: 'mc-icon' }, m.icon), h('h3', {}, m.title)),
        h('p', {}, m.desc),
        h('ul', {}, m.bullets.map(b => h('li', {}, b))),
        h('div', { class: 'mc-open' }, m.route === 'api' ? 'Документация →' : 'Открыть →')
      )));

    // ---------- живая витрина ----------
    const showAscl = h('canvas'), showModel = h('canvas'), showImage = h('canvas');
    const showcase = h('section', { class: 'card mb12', style: { marginBottom: '16px' } },
      h('div', { class: 'row between mb12' },
        h('h3', { style: { margin: 0 } }, 'Живая витрина'),
        h('span', { class: 'small muted' }, 'Всё нарисовано движками студии прямо сейчас, в твоём браузере')),
      h('div', { class: 'grid3' },
        [['ASCL: heart.asc → 70×70', showAscl], ['3D: торический узел (2, 3)', showModel], ['Сглаживание: закат ×8', showImage]].map(([title, cv]) =>
          h('div', { class: 'preview-box' },
            h('div', { class: 'preview-head' }, h('span', {}, h('span', { class: 'dot' }), title)),
            h('div', { class: 'preview-body', style: { height: '210px' } }, cv)))));

    // ---------- статус ----------
    const llm = App().getLLMConfig();
    const checks = [
      ['Версия', '1.0.0 · Cortex edition', false],
      ['Движки', 'JS: ASCL, текст, картинки, 3D, палитра, LLM', false],
      ['ASCL-модуль', '5 примеров · пиксель-в-пиксель как в Python', false],
      ['3D-экспорт', 'OBJ · STL · PLY · GLTF 2.0 · PNG', false],
      ['Нейросеть', llm.baseUrl ? (llm.provider + ' · ' + (llm.model || 'модель не указана')) : 'не настроена (открой Нейро-чат)', !llm.baseUrl],
      ['curl API', 'GitHub Pages (GET) + локальный REST-сервер (всё)', false]
    ];
    const info = h('section', { class: 'home-info' },
      h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Состояние системы'),
        h('div', { class: 'checks' }, checks.map(([k, v, warn]) => h('div', { class: 'check-row' }, h('span', { class: 'muted' }, k), h('span', { class: 'v' + (warn ? ' warn' : '') }, String.fromCharCode(0x2713) + ' ' + v))))),
      h('div', { class: 'card' },
        h('div', { class: 'card-title' }, 'Быстрый старт'),
        h('div', { class: 'steps' },
          [['1', 'Загляни в ASCL-лабораторию: выбери пример «heart.asc» — код и превью обновятся сразу.'],
           ['2', 'В «Сглаживании» нажми «Демо-картинка» — пиксельный закат станет гладким.'],
           ['3', 'В 3D выбери форму, покрути мышью и экспортируй в GLTF или PNG.'],
           ['4', 'В Нейро-чате подключи Ollama, OpenRouter или OpenAI — или забери API через curl.']].map(([n, t]) =>
            h('div', { class: 'step' }, h('span', { class: 'num' }, n), h('span', {}, t)))),
        h('div', { class: 'hint', style: { marginTop: '12px' } }, 'Подсказка: нажми ', h('span', { class: 'kbd' }, 'Ctrl+K'), ' — палитра команд, ', h('span', { class: 'kbd' }, 'F1'), ' — справка.'))
    );

    mount.appendChild(hero); mount.appendChild(cards); mount.appendChild(showcase); mount.appendChild(info);

    // отрисовка витрины после вставки в DOM
    requestAnimationFrame(() => {
      try {
        // ASCL сердце
        const heart = NS.ASCL.compileCode(NS.ASCL.exampleCode('heart.asc'));
        UI.drawPreview(showAscl, heart.image, { smooth: false, checker: true });
        // 3D узел
        const mesh = NS.Mesh3D.makeMesh('torus_knot', { segs: 110, sides: 8 });
        NS.Mesh3D.renderMesh(mesh, { canvas: showModel, width: 520, height: 360, yaw: 35, pitch: 24, zoom: 1, supersample: 2 });
        // сглаженный закат
        const demo = NS.ImgLab.demoPixelArt();
        const sm = NS.ImgLab.smoothPixelArt(demo, { scale: 8, softness: 0.6 }).image;
        UI.drawPreview(showImage, sm, { smooth: true, checker: false });
      } catch (e) { console.warn('showcase error', e); }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
