/* NEPHRO STUDIO — страница API для curl: статические ресурсы Pages + локальный REST-сервер. */
(function (root) {
  'use strict';
  const NS = root.Nephro, UI = NS.UI, h = UI.h;

  const PAGES = 'https://alexstar500.github.io/nephro/api';
  const LOCAL = 'http://localhost:8765';

  const ENDPOINTS = [
    ['Статические GET — доступны прямо на GitHub Pages', [
      ['GET', '/api/health', 'Статус и версия', true],
      ['GET', '/api/catalog', 'Каталог: модули, фильтры, генераторы, шаблоны, пресеты, примеры', true],
      ['GET', '/api/ascl/prompt', 'ASCL-промпт для нейросети (text/plain; есть и prompt.json)', true],
      ['GET', '/api/ascl/examples', 'Список встроенных примеров (index.json)', true],
      ['GET', '/api/ascl/examples/{name}.asc', 'Код примера: heart.asc, gem.asc, roblox_noob.asc, features.asc, spec_example.asc (+ .png)', true],
      ['GET', '/api/image/ops', 'Список фильтров и их параметров', true],
      ['GET', '/api/image/demo', 'Демо-картинка «Закат над морем»: demo.png, demo_x8.png, demo_smooth.png', true],
      ['GET', '/api/model/generators', '3D-генераторы и параметры', true],
      ['GET', '/api/model/samples', 'Готовые 3D-сэмплы: PNG-рендеры torus_knot / supershape / terrain / relief, GLTF, OBJ, STL, PLY', true],
      ['GET', '/api/text/templates', 'Шаблоны промптов', true],
      ['GET', '/api/text/operations', 'Список текстовых операций', true],
    ]],
    ['REST-сервер (python main.py serve) — вычисления по POST', [
      ['POST', '/api/ascl/compile', 'ASCL-код → PNG/JPG/WebP (тело — код или JSON {code})'],
      ['POST', '/api/ascl/decode', 'Картинка → .asc (тело — картинка или JSON {image: base64|dataURL})'],
      ['POST', '/api/ascl/validate', 'Проверка ASCL-кода: {valid, cells, error}'],
      ['POST', '/api/text/generate', 'Текст цепью Маркова: {corpus?, words, order, sentences, seed}'],
      ['POST', '/api/text/prompt', 'Сборка промпта из шаблона или полей'],
      ['POST', '/api/text/transform?op=snake', 'Текстовая операция (тело — текст или JSON {text})'],
      ['POST', '/api/text/stats', 'Статистика текста'],
      ['GET', '/api/text/names', 'Случайные имена: ?count=12&seed='],
      ['GET', '/api/text/lorem', 'Lorem ipsum: ?paragraphs=3&sentences=3'],
      ['POST', '/api/image/smooth', 'Сгладить пиксель-арт → картинка: ?cell=0&scale=8&softness=0.6&detail=0&resample=LANCZOS'],
      ['POST', '/api/image/filter?op=gaussian&radius=2', 'Фильтр → картинка (параметры в query или JSON {image, op, params})'],
      ['POST', '/api/image/resize?scale=2&resample=LANCZOS', 'Масштабировать картинку'],
      ['POST', '/api/image/ascii?width=80', 'ASCII-арт (text/plain)'],
      ['POST', '/api/image/palette?colors=8', 'Палитра из картинки (JSON)'],
      ['POST', '/api/model/make?generator=torus_knot&format=gltf', '3D-модель: obj / stl / ply / gltf / png; ?p=2&q=3… — параметры, ?random=1&seed=7'],
      ['POST', '/api/model/render?generator=terrain&seed=42', 'PNG-рендер: ?yaw=35&pitch=24&zoom=1&wireframe=0&size=960x720'],
      ['GET', '/api/tool/color?value=%238b5cf6&scheme=triadic', 'Цвет: HEX/RGB/HSL/HSV, яркость, гармония'],
      ['POST', '/api/tool/base64/encode · /decode', 'Base64 (тело — текст или JSON {text})'],
      ['POST', '/api/tool/url/encode · /decode', 'URL-кодирование'],
      ['POST', '/api/tool/hash?algo=sha256', 'MD5 / SHA-1 / SHA-256 / SHA-512 (algo=all)'],
      ['POST', '/api/tool/json/format · /minify · /validate', 'JSON: формат (?indent=2&sort_keys=1), сжатие, проверка'],
      ['GET', '/api/tool/password?length=20&count=5', 'Пароли (digits/symbols/upper = 0|1)'],
      ['GET', '/api/tool/uuid?count=5', 'UUID v4'],
      ['GET', '/api/tool/names?count=12', 'Случайные имена'],
      ['GET', '/api/tool/number?value=0xFF', 'Системы счисления'],
      ['POST', '/api/chat', 'Запрос к OpenAI-совместимой нейросети: JSON {base_url, model, api_key?, messages, system_prompt?}'],
    ]]
  ];

  const RECIPES = [
    {
      title: 'ASCL: код → картинка, картинка → код', icon: '◈',
      code: [
        ['# 1. Скомпилировать .asc в PNG (тело — сам текст кода)',
         `curl -X POST --data-binary @nephro/ascl/examples/heart.asc \\\n  "${LOCAL}/api/ascl/compile?format=png" -o heart.png`],
        ['# ...или передать код в JSON и получить JSON с base64',
         `curl -X POST "${LOCAL}/api/ascl/compile?response=json" \\\n  -H "Content-Type: application/json" \\\n  -d '{"code":"<type=8px8px>\\n<img\\n FF,0,0 0,0,FF\\n>\\n","format":"png"}'`],
        ['# 2. Картинка → ASCL-код (custom-палитра, 12 цветов, блок 8px)',
         `curl -X POST --data-binary @photo.png \\\n  "${LOCAL}/api/ascl/decode?form=custom&max_colors=12&grid=fit&cols=64&type=8" \\\n  -o photo.asc`],
        ['# 3. Проверка кода',
         `curl -X POST --data-binary @photo.asc "${LOCAL}/api/ascl/validate"`],
        ['# 4. Промпт для нейросети (статический ресурс, работает и с GitHub Pages)',
         `curl ${PAGES}/ascl/prompt.txt`]
      ]
    },
    {
      title: 'Текст: Марков, промпты, операции, статистика', icon: '✦',
      code: [
        ['# Генерация текста (seed для повтора)',
         `curl -X POST "${LOCAL}/api/text/generate" -H "Content-Type: application/json" \\\n  -d '{"words":70,"order":2,"sentences":2,"seed":42}'`],
        ['# Свой корпус: тело запроса — обычный текст',
         `curl -X POST --data-binary @corpus.txt \\\n  "${LOCAL}/api/text/generate?words=60&order=2&sentences=2&include_builtin=0"`],
        ['# Операции: текст в теле, op в query',
         `echo "Привет, мир! Это тест." | curl -X POST --data-binary @- \\\n  "${LOCAL}/api/text/transform?op=snake"`],
        ['# Промпт из шаблона',
         `curl -X POST "${LOCAL}/api/text/prompt" -H "Content-Type: application/json" \\\n  -d '{"template":"Ревью кода","fields":{"context":"def f(): pass"}}'`],
        ['# Статистика и имена',
         `curl -X POST --data-binary @story.txt "${LOCAL}/api/text/stats"\ncurl "${LOCAL}/api/text/names?count=5&seed=1"`]
      ]
    },
    {
      title: 'Картинки: сглаживание, фильтры, ASCII, палитра', icon: '◐',
      code: [
        ['# Сгладить пиксель-арт: авто-сетка, увеличение ×8, мягкость 0.6',
         `curl -X POST --data-binary @pixel_art.png \\\n  "${LOCAL}/api/image/smooth?cell=0&scale=8&softness=0.6&format=png" -o smooth.png`],
        ['# Демо-картинка и сглаживание без своих файлов',
         `curl -o demo.png ${PAGES}/image/demo.png\ncurl -X POST --data-binary @demo.png "${LOCAL}/api/image/smooth?scale=8" -o demo_smooth.png`],
        ['# Фильтры: параметры прямо в query',
         `curl -X POST --data-binary @photo.png \\\n  "${LOCAL}/api/image/filter?op=bilateral&d=9&sigma_color=60&sigma_space=60" -o clean.png\ncurl -X POST --data-binary @photo.png \\\n  "${LOCAL}/api/image/filter?op=unsharp&radius=2&percent=150&threshold=2" -o sharp.png`],
        ['# JSON-режим: op и params в теле, картинка — base64/dataURL',
         `curl -X POST "${LOCAL}/api/image/filter?response=json" -H "Content-Type: application/json" \\\n  -d '{"image":"<dataURL или base64>","op":"quantize","params":{"colors":8,"dither":true}}'`],
        ['# ASCII-арт и палитра',
         `curl -X POST --data-binary @photo.png "${LOCAL}/api/image/ascii?width=80"\ncurl -X POST --data-binary @photo.png "${LOCAL}/api/image/palette?colors=6"`]
      ]
    },
    {
      title: '3D: генерация, рендер, экспорт', icon: '⬢',
      code: [
        ['# Список генераторов и параметров',
         `curl ${LOCAL}/api/model/generators`],
        ['# Торический узел в GLTF и OBJ (параметры в query)',
         `curl -X POST "${LOCAL}/api/model/make?generator=torus_knot&format=gltf&p=2&q=3&segs=160" -o knot.gltf\ncurl -X POST "${LOCAL}/api/model/make?generator=torus_knot&format=obj" -o knot.obj`],
        ['# Случайный ландшафт (seed) + PNG-рендер с поворотом и каркасом',
         `curl -X POST "${LOCAL}/api/model/render?generator=terrain&random=1&seed=42&size=960x720&yaw=35&pitch=24" -o terrain.png\ncurl -X POST "${LOCAL}/api/model/render?generator=supershape&wireframe=1&size=800x600" -o shape_wire.png`],
        ['# Рельеф из своей картинки: JSON {generator, image: dataURL|base64, params, format}',
         `curl -X POST "${LOCAL}/api/model/make" -H "Content-Type: application/json" \\\n  -d '{"generator":"relief","image":"<dataURL>","params":{"resolution":96,"height":1.2},"format":"stl"}' -o relief.stl`],
        ['# Готовые сэмплы с GitHub Pages',
         `curl -o knot.gltf ${PAGES}/samples/torus_knot.gltf\ncurl -o terrain.png ${PAGES}/samples/terrain.png`]
      ]
    },
    {
      title: 'Утилиты и чат с нейросетью', icon: '⚙',
      code: [
        ['# Цвет и гармония',
         `curl "${LOCAL}/api/tool/color?value=%238b5cf6&scheme=triadic"`],
        ['# Base64 / URL / хеши / JSON',
         `echo -n "Привет, мир" | curl -X POST --data-binary @- "${LOCAL}/api/tool/base64/encode"\ncurl -X POST --data-binary "0J/RgNC40LLQtdGC" "${LOCAL}/api/tool/base64/decode"\ncurl -X POST --data-binary "abc" "${LOCAL}/api/tool/hash?algo=sha256"\ncurl -X POST --data-binary '{"b":1,"a":2}' "${LOCAL}/api/tool/json/format?indent=2"`],
        ['# Пароли, UUID, числа',
         `curl "${LOCAL}/api/tool/password?length=24&count=5"\ncurl "${LOCAL}/api/tool/uuid?count=3"\ncurl "${LOCAL}/api/tool/number?value=0xFF"`],
        ['# Запрос к нейросети через сервер (OpenAI-совместимый API)',
         `curl -X POST "${LOCAL}/api/chat" -H "Content-Type: application/json" \\\n  -d '{"base_url":"http://localhost:11434/v1","model":"llama3.1","messages":[{"role":"user","content":"Привет!"}]}'`]
      ]
    }
  ];

  NS.Views.api = function (mount) {
    const checkLbl = h('div', { class: 'hint', style: { marginTop: '8px', minHeight: '20px' } }, 'Сервер не проверялся.');
    async function checkLocal() {
      checkLbl.style.color = 'var(--warn)'; checkLbl.textContent = 'Проверяю ' + LOCAL + '/api/health …';
      try {
        const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 2500);
        const res = await fetch(LOCAL + '/api/health', { signal: ctrl.signal }); clearTimeout(t);
        const obj = await res.json();
        checkLbl.style.color = 'var(--good)';
        checkLbl.textContent = `✓ Сервер отвечает: ${obj.name} v${obj.version} · эндпоинтов: ${(obj.endpoints || []).length || 'ок'}`;
        UI.setStatus('Локальный REST API доступен: ' + LOCAL, 'good');
      } catch (e) {
        checkLbl.style.color = 'var(--warn)';
        checkLbl.textContent = 'Локальный сервер не запущен (или другой порт). Запусти: python main.py serve --port 8765';
        UI.setStatus('Локальный API не отвечает на ' + LOCAL, 'warn');
      }
    }

    const hero = h('div', { class: 'api-hero' },
      h('div', { class: 'card' },
        h('div', { class: 'card-title' }, '⌘ Статический API на GitHub Pages'),
        h('p', { class: 'hint' }, 'Сайт лежит на GitHub Pages — это статический хостинг, поэтому здесь доступны GET-файлы (каталог, промпт ASCL, примеры, демо-картинка, 3D-сэмплы). Их можно забирать обычным curl:'),
        UI.codeBlock(`curl ${PAGES}/health.json\ncurl ${PAGES}/catalog.json\ncurl ${PAGES}/ascl/prompt.txt\ncurl ${PAGES}/ascl/examples/heart.asc\ncurl -o demo.png ${PAGES}/image/demo.png\ncurl -o knot.gltf ${PAGES}/samples/torus_knot.gltf`),
        h('div', { class: 'chips', style: { marginTop: '10px' } },
          h('span', { class: 'chip cyan' }, 'base: ' + PAGES + '/'),
          h('span', { class: 'chip green' }, 'CORS: *'),
          h('span', { class: 'chip' }, 'без ключей и регистрации'))),
      h('div', { class: 'card' },
        h('div', { class: 'card-title' }, '⚡ REST-сервер: все операции через curl'),
        h('p', { class: 'hint' }, 'Компиляция ASCL, декодирование картинок, сглаживание, 3D, генерация текста, утилиты и чат выполняются тем же Python-ядром, что и десктопная студия. Запусти сервер одной командой из папки проекта:'),
        UI.codeBlock(`python main.py serve --port 8765\n# или: python -m nephro.server --port 8765\n\ncurl ${LOCAL}/api/health`),
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn primary small', onclick: checkLocal }, 'Проверить локальный API'),
          h('span', { class: 'small muted' }, 'Сервер также отдаёт этот сайт на http://localhost:8765/')),
        checkLbl,
        h('div', { class: 'hint', style: { marginTop: '10px' } }, 'Развернуть на своём сервере: ', h('span', { class: 'kbd' }, 'python main.py serve --host 0.0.0.0 --port 8765'), ' (нужны только pillow и numpy; OpenCV — по желанию).')));

    const epSections = ENDPOINTS.map(([title, items]) => h('div', { class: 'endpoint-group' },
      h('h3', { style: { marginTop: '4px' } }, title),
      items.map(([method, path, desc, isStatic]) => h('div', { class: 'ep' },
        h('div', { class: 'method ' + method.toLowerCase() }, method),
        h('div', {},
          h('div', { class: 'path', title: 'Клик — скопировать путь', onclick: () => UI.copyText(path, 'Путь скопирован: ' + path) }, path, isStatic ? h('span', { class: 'pill static' }, 'Pages GET') : h('span', { class: 'pill' }, 'сервер')),
          h('div', { class: 'desc' }, desc))))));

    const recipes = h('div', { class: 'stack' }, RECIPES.map(r => h('div', { class: 'card' },
      h('div', { class: 'card-title' }, h('span', { class: 'ic' }, r.icon), r.title),
      r.code.map(([comment, cmd]) => h('div', {}, h('div', { class: 'small muted', style: { marginTop: '6px' } }, comment), UI.codeBlock(cmd))))));

    mount.appendChild(hero);
    mount.appendChild(h('div', { class: 'card', style: { marginBottom: '16px' } },
      h('div', { class: 'card-title' }, 'Эндпоинты'),
      h('p', { class: 'hint', style: { marginBottom: '10px' } }, 'Ответ по умолчанию — «нативный»: картинка приходит как image/png, код ASCL — как text/plain, модель — файлом. Добавь ?response=json (или заголовок Accept: application/json), чтобы получить JSON с base64 и метаданными. CORS открыт: Access-Control-Allow-Origin: *.'),
      epSections));
    mount.appendChild(h('h2', {}, 'Рецепты для curl'));
    mount.appendChild(recipes);
    UI.setStatus('API для curl: статические GET доступны на GitHub Pages, POST — через python main.py serve', 'info');
  };
})(typeof window !== 'undefined' ? window : globalThis);
