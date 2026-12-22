/* NEPHRO STUDIO — статические файлы для curl. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;

  const PAGES = 'https://nephro.rb-o.ru/api';

  const ENDPOINTS = [
    ['GET', '/api/health.json', 'Статус и версия'],
    ['GET', '/api/changelog.json', 'История версий'],
    ['GET', '/api/catalog.json', 'Каталог: разделы, фильтры, генераторы, шаблоны промптов, примеры'],
    ['GET', '/api/ascl/prompt.txt', 'ASCL-промпт для нейросети (text/plain; есть также prompt.json)'],
    ['GET', '/api/ascl/examples/index.json', 'Список встроенных примеров ASCL'],
    ['GET', '/api/ascl/examples/{name}.asc', 'Код примера: heart.asc, gem.asc, roblox_noob.asc, features.asc, spec_example.asc (+ .png)'],
    ['GET', '/api/image/ops.json', 'Список фильтров и их параметров'],
    ['GET', '/api/image/demo.png', 'Демо-картинка «Закат над морем» 36×28 (есть demo_x8.png и demo_smooth.png)'],
    ['GET', '/api/model/generators.json', '3D-генераторы и параметры'],
    ['GET', '/api/model/samples.json', 'Список готовых 3D-сэмплов'],
    ['GET', '/api/samples/{file}', 'PNG-рендеры и модели: torus_knot.gltf / .obj, terrain.stl / .ply, relief.png и др.'],
    ['GET', '/api/text/templates.json', 'Шаблоны промптов'],
    ['GET', '/api/text/operations.json', 'Текстовые операции'],
    ['GET', '/api/text/sample_generate.json', 'Пример ответа генератора текста (seed 42)'],
    ['GET', '/api/README.txt', 'Краткая справка по файлам']
  ];

  const RECIPES = [
    {
      title: 'ASCL',
      code: [
        ['# Промпт для нейросети',
         `curl ${PAGES}/ascl/prompt.txt`],
        ['# Примеры: код и собранная картинка',
         `curl ${PAGES}/ascl/examples/heart.asc\ncurl -o heart.png ${PAGES}/ascl/examples/heart.png\ncurl ${PAGES}/ascl/examples/index.json`]
      ]
    },
    {
      title: 'Каталог и параметры',
      code: [
        ['# Что есть в студии: фильтры, генераторы, шаблоны, примеры',
         `curl ${PAGES}/catalog.json`],
        ['# Отдельные списки',
         `curl ${PAGES}/image/ops.json\ncurl ${PAGES}/model/generators.json\ncurl ${PAGES}/text/templates.json\ncurl ${PAGES}/text/operations.json`]
      ]
    },
    {
      title: 'Изображения и 3D',
      code: [
        ['# Демо-картинка: обычная, увеличенная и сглаженная',
         `curl -o demo.png ${PAGES}/image/demo.png\ncurl -o demo_x8.png ${PAGES}/image/demo_x8.png\ncurl -o demo_smooth.png ${PAGES}/image/demo_smooth.png`],
        ['# 3D-сэмплы',
         `curl -o knot.gltf ${PAGES}/samples/torus_knot.gltf\ncurl -o knot.obj ${PAGES}/samples/torus_knot.obj\ncurl -o terrain.png ${PAGES}/samples/terrain.png\ncurl -o terrain.stl ${PAGES}/samples/terrain.stl`],
        ['# Пример сгенерированного текста и список файлов',
         `curl ${PAGES}/text/sample_generate.json\ncurl ${PAGES}/model/samples.json`]
      ]
    }
  ];

  NS.Views.api = function (mount) {
    mount.appendChild(h('div', { class: 'card', style: { marginBottom: '16px' } },
      h('div', { class: 'card-title' }, 'Статические файлы'),
      h('p', { class: 'hint' }, 'Сайт размещён на GitHub Pages, поэтому все файлы доступны обычным GET-запросом: каталог, промпт ASCL, примеры, демо-картинки и 3D-сэмплы.'),
      UI.codeBlock(`curl ${PAGES}/health.json\ncurl ${PAGES}/changelog.json\ncurl ${PAGES}/catalog.json\ncurl ${PAGES}/ascl/prompt.txt\ncurl ${PAGES}/ascl/examples/heart.asc\ncurl -o demo.png ${PAGES}/image/demo.png\ncurl -o knot.gltf ${PAGES}/samples/torus_knot.gltf`),
      h('p', { class: 'hint', style: { marginTop: '8px' } }, 'Базовый адрес: ', h('code', {}, PAGES + '/'), '. Ответы отдаются с заголовком ', h('code', {}, 'Access-Control-Allow-Origin: *'), '.')));

    mount.appendChild(h('div', { class: 'card', style: { marginBottom: '16px' } },
      h('div', { class: 'card-title' }, 'Файлы'),
      h('p', { class: 'hint', style: { marginBottom: '10px' } }, 'Клик по пути копирует его.'),
      ENDPOINTS.map(([method, path, desc]) => h('div', { class: 'ep' },
        h('div', { class: 'method ' + method.toLowerCase() }, method),
        h('div', {},
          h('div', { class: 'path', title: 'Клик — скопировать путь', onclick: () => UI.copyText(path, 'Путь скопирован: ' + path) }, path),
          h('div', { class: 'desc' }, desc))))));

    mount.appendChild(h('h2', {}, 'Примеры запросов'));
    mount.appendChild(h('div', { class: 'stack' }, RECIPES.map(r => h('div', { class: 'card' },
      h('div', { class: 'card-title' }, r.title),
      r.code.map(([comment, cmd]) => h('div', {}, h('div', { class: 'small muted', style: { marginTop: '6px' } }, comment), UI.codeBlock(cmd)))))));

    UI.setStatus('Готово', '');
  };
})(typeof window !== 'undefined' ? window : globalThis);
