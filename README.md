# NEPHRO STUDIO · Cortex edition

**Нейро-мастерская в одном окне:** ASCL (картинка ⇄ код), генерация и обработка текста, сглаживание пиксель-арта и фильтры для картинок, процедурные 3D-модели с экспортом в OBJ / STL / PLY / GLTF и чат с любой нейросетью по OpenAI-совместимому API.

> «Нефрон» — фильтрующая единица почки, «нейрон» — единица мышления. Nephro Studio очищает шум и превращает его в смысл: текст → картинку → 3D → ответ нейросети.

Версия `1.0.0` · кодовое имя **Cortex** · Python 3.9+ · Windows / Linux / macOS.

## Содержание

- [Возможности](#возможности)
- [Сайт на GitHub Pages и curl API](#сайт-на-github-pages-и-curl-api)
- [Установка и запуск](#установка-и-запуск)
- [Горячие клавиши](#горячие-клавиши)
- [ASCL-лаборатория](#ascl-лаборатория-встроенный-модуль-ascl)
- [Нейро-чат: подключение](#нейро-чат-подключение)
- [Командная строка](#командная-строка)
- [Структура проекта](#структура-проекта)
- [Как это устроено](#как-это-устроено)
- [Самопроверка](#самопроверка)
- [Что нового в 1.0.0](#что-нового-в-100-cortex)
- [Частые вопросы](#частые-вопросы)
- [Примечания](#примечания)

---

## Возможности

| Раздел | Что умеет |
|--------|-----------|
| **⌂ Главная** | Обзор мастерской, состояние системы (Python, Pillow, NumPy, OpenCV, ASCL, нейросеть), быстрый старт, совет дня |
| **◈ ASCL-лаборатория** | Встроенный модуль ASCL из проекта ASCL: компилятор `.asc → PNG` и декодер `PNG/JPG/WebP → .asc`; редактор с подсветкой и живым превью, 13 параметров конвертера, 5 примеров, зум, справка `instruct.md`, ASCL-промпт для нейросетей |
| **✦ Текст-лаборатория** | Генератор текста на цепи Маркова (порядок 1–5, встроенный русский корпус или свой `.txt`, seed для повтора); «Промпт-кузница» с 9 шаблонами и сборкой Markdown; 25+ операций (регистры, snake/kebab/camel/Pascal, чистка, кавычки, ROT13, частоты слов, статистика, Lorem ipsum, имена) |
| **◐ Сглаживание и фильтры** | Главная фича — сглаживание пиксель-арта: авто-определение сетки, увеличение LANCZOS/BICUBIC, мягкость краёв, детализация. Ещё 20 фильтров (Gaussian, bilateral, median, unsharp, авто-улучшение, постеризация, квантизация и др.), отмена шагов, палитра из картинки, ASCII-арт, экспорт PNG/JPG/WebP/BMP, отправка результата в ASCL |
| **⬢ 3D-лаборатория** | 10 генераторов: торический узел, икосаэдр, сфера, суперформа, тор, куб, цилиндр, конус, ландшафт (фрактальный шум), рельеф из картинки. Интерактивный предпросмотр (вращение мышью, зум, каркас, автоповорот), экспорт OBJ / STL / PLY / GLTF 2.0, PNG-рендер 1280×960 |
| **✹ Нейро-чат** | Любой OpenAI-совместимый сервер (Ollama, LM Studio, OpenAI, OpenRouter, Groq, DeepSeek, Gemini, свой). Потоковый ответ, история диалога, ASCL-промпт одной кнопкой, автопереход «ASCL из ответа → в лабораторию», вложение картинки как ASCL-кода, сохранение диалога в `.md` |
| **⚙ Кухня инструментов** | Цвет (HEX/RGB/HSL/HSV, ползунки, случайный цвет), 8 схем гармонии, проверка контраста WCAG, палитра из картинки; Base64/URL/хеши MD5–SHA512/JSON (формат, сжатие, проверка с указанием строки и колонки); пароли, UUID v4, имена, системы счисления |
| **Командная строка** | Все движки доступны из терминала: `ascl`, `text`, `image`, `model`, `tool` |

---

## Сайт на GitHub Pages и curl API

**Сайт-студия (работает в браузере, ничего не нужно устанавливать):**
**https://alexstar500.github.io/nephro/** · страница API: https://alexstar500.github.io/nephro/#/api

Веб-версия повторяет все разделы десктопной студии на JavaScript — ASCL (компилятор и декодер работают пиксель-в-пиксель как Python-версия), текст, сглаживание картинок и 20 фильтров, 3D (экспорт OBJ/STL/PLY/GLTF и PNG-рендер), нейро-чат, кухня инструментов. Всё считается локально в браузере, картинки и текст никуда не отправляются.

### curl: что доступно прямо с GitHub Pages (статические GET-ресурсы)

GitHub Pages — статический хостинг, поэтому здесь доступны готовые GET-файлы с CORS `*`:

```bash
curl https://alexstar500.github.io/nephro/api/health.json
curl https://alexstar500.github.io/nephro/api/catalog.json
curl https://alexstar500.github.io/nephro/api/ascl/prompt.txt
curl https://alexstar500.github.io/nephro/api/ascl/examples/heart.asc
curl https://alexstar500.github.io/nephro/api/ascl/examples/index.json
curl -o demo.png   https://alexstar500.github.io/nephro/api/image/demo.png
curl -o knot.gltf  https://alexstar500.github.io/nephro/api/samples/torus_knot.gltf
curl -o terrain.png https://alexstar500.github.io/nephro/api/samples/terrain.png
```

### curl: все операции через REST-сервер

Любые POST-вычисления (ASCL compile/decode, сглаживание, фильтры, 3D, генерация текста, утилиты, чат) выполняет REST-сервер из этого же репозитория — тот же Python-код, что и в десктопной студии:

```bash
python main.py serve --port 8765          # сайт: http://localhost:8765/  ·  API: http://localhost:8765/api
curl http://localhost:8765/api/health

# ASCL: код → картинка и картинка → код
curl -X POST --data-binary @nephro/ascl/examples/heart.asc \
  "http://localhost:8765/api/ascl/compile?format=png" -o heart.png
curl -X POST --data-binary @photo.png \
  "http://localhost:8765/api/ascl/decode?form=custom&max_colors=12&cols=64&type=8" -o photo.asc

# Текст, картинки, 3D, утилиты
curl -X POST "http://localhost:8765/api/text/generate" -H "Content-Type: application/json" \
  -d '{"words":70,"order":2,"sentences":2,"seed":42}'
curl -X POST --data-binary @pixel_art.png \
  "http://localhost:8765/api/image/smooth?scale=8&softness=0.6" -o smooth.png
curl -X POST --data-binary @photo.png \
  "http://localhost:8765/api/image/filter?op=bilateral&d=9&sigma_color=60" -o clean.png
curl -X POST "http://localhost:8765/api/model/make?generator=torus_knot&format=gltf&p=2&q=3" -o knot.gltf
curl -X POST "http://localhost:8765/api/model/render?generator=terrain&seed=42&size=960x720" -o terrain.png
curl "http://localhost:8765/api/tool/color?value=%238b5cf6&scheme=triadic"
```

* Полный список эндпоинтов: `GET /api`, `GET /api/catalog`, страница `#/api` на сайте и `docs/api/README.txt`.
* Ответ по умолчанию «нативный»: картинка — `image/png`, код ASCL — `text/plain`, модель — файлом. Добавьте `?response=json` (или `Accept: application/json`), чтобы получить JSON с base64 и метаданными.
* В JSON-режиме картинки можно передавать как `{"image": "data:image/png;base64,..."}` или чистый base64.
* Развёртывание на своём сервере: `python main.py serve --host 0.0.0.0 --port 8765` (нужны `pillow` и `numpy`).
* Пересобрать статический API для Pages: `python main.py build-site`.

---

## Установка и запуск

```bash
pip install -r requirements.txt     # обязательно: pillow; рекомендуется: numpy
python main.py                      # открыть графическое окно
python main.py serve --port 8765    # сайт + REST API для curl
python main.py build-site           # пересобрать статический API для GitHub Pages
python main.py --self               # самопроверка всех модулей (19 проверок)
python main.py --help               # все команды CLI
node tools/test_web.js              # 82 теста браузерных JS-движков (Node 18+)
```

Или двойной клик по `Nephro.bat` в Windows.

* **Обязательно:** Pillow.
* **Рекомендуется:** NumPy — нужен для 3D-лаборатории и быстрой палитры из полупрозрачных картинок.
* **Необязательно:** OpenCV (`opencv-python`) — даёт более качественный фильтр Bilateral; без него используется запасной вариант на Pillow.

Настройки, история последних папок и ключ API хранятся локально:
`%LOCALAPPDATA%\NephroStudio\settings.json` (Windows) или `~/.config/NephroStudio/settings.json` (Linux/macOS).
Каталог можно переопределить переменной окружения `NEPHRO_CONFIG_DIR`.

---

## Горячие клавиши

| Клавиши | Действие |
|---------|----------|
| `Ctrl+K` | Палитра команд: быстрый переход по разделам и полезные действия |
| `F1` | Справка (обзор, инструкция ASCL, горячие клавиши) |
| `Ctrl+1` … `Ctrl+7` | Главная · ASCL · Текст · Картинки · 3D · Нейро-чат · Кухня |
| `Ctrl+Enter` в ASCL | Картинка → код |
| `F5` в ASCL | Код → картинка (пересобрать превью) |
| `Ctrl+S` в ASCL | Сохранить `.asc` |
| `Ctrl+Enter` в Нейро-чате | Отправить сообщение |
| ЛКМ / колесо / двойной клик в 3D | Вращать · зум · сбросить камеру |

---

## ASCL-лаборатория (встроенный модуль ASCL)

Модуль перенесён из соседнего проекта **ASCL** без изменения логики и собран в пакет `nephro/ascl`:

* `ascl.py` — компилятор `.asc → PNG/BMP/JPG/GIF/TGA/WebP/ICO/PPM`;
* `ascl_decode.py` — обратный конвертер `картинка → .asc` (сетка auto/cells/fit, 6 стилей цвета, формы `standart` и `custom` с палитрой);
* `ascl_md.py` — рендер Markdown для справки;
* `instruct.md` — полная инструкция по языку;
* `examples/` — 5 примеров: `spec_example`, `heart`, `gem`, `features`, `roblox_noob`.

```python
import nephro.ascl as A
from PIL import Image

img, doc, grid = A.compile_code(A.example_code("heart.asc"))         # .asc → PIL-картинка
code = A.decode_image(img, A.Options(form="custom", max_colors=8))   # картинка → .asc
A.save_code_image(code, "out.png")                                    # сохранить результат
print(A.ASCL_SYSTEM_PROMPT)                                           # промпт для нейросети
```

В окне лаборатории:

* **слева** — превью с шахматкой для прозрачности, зум (− / Вписать / +, колесо мыши);
* **справа сверху** — параметры конвертера (`grid`, `cell`, `cols`, фильтр, порог α, форма, цвет, макс. цветов, `<type>`, формат, качество, имя, лимит исходника, автосборка, шапка);
* **справа снизу** — редактор кода с подсветкой тегов, комментариев и точек, подсветкой строки с ошибкой;
* кнопки: **Открыть картинку**, **Из буфера**, **Открыть .asc**, **Сохранить .asc**, **Сохранить картинку**, **Примеры**, **Промпт для LLM**, **Справка ASCL**, **Картинка → Код**, **Код → Картинка**, **Проверить**.

> Нейросеть рисует картинки кодом: нажмите «Промпт для LLM» → «Отправить в Нейро-чат», попросите «нарисуй домик 16×16», а затем в чате «ASCL из ответа → в лабораторию».

---

## Нейро-чат: подключение

| Пресет | Base URL | Ключ |
|--------|----------|------|
| Ollama (локально) | `http://localhost:11434/v1` | не нужен |
| LM Studio (локально) | `http://localhost:1234/v1` | не нужен |
| OpenAI | `https://api.openai.com/v1` | нужен |
| OpenRouter | `https://openrouter.ai/api/v1` | нужен |
| Groq | `https://api.groq.com/openai/v1` | нужен |
| DeepSeek | `https://api.deepseek.com/v1` | нужен |
| Gemini (OpenAI-совместимость) | `https://generativelanguage.googleapis.com/v1beta/openai` | нужен |
| Свой сервер | любой адрес | по желанию |

1. Выберите пресет (адрес и модель подставятся автоматически).
2. Нажмите **↻ / Проверить связь** — студия запросит список моделей и покажет понятную ошибку, если сервер недоступен.
3. Нажмите **ASCL-промпт**, чтобы модель рисовала картинки кодом ASCL.
4. **Картинка → ASCL** превращает выбранное изображение в компактный ASCL-код (до 44 ячеек по ширине, до 24 цветов) и вставляет его в сообщение — удобно для текстовых моделей без зрения.

Чат работает через стандартную библиотеку `urllib` (без внешних SDK), поддерживает потоковый ответ (SSE) и кнопку «Стоп». При ошибке сообщение пользователя возвращается в поле ввода, чтобы запрос можно было повторить.

---

## Командная строка

```bash
# ---------- ASCL ----------
python main.py ascl compile nephro/ascl/examples/heart.asc -o heart.png
python main.py ascl compile code.asc -o out.webp -f webp --pixel 8px8px --ascii
python main.py ascl decode photo.png -o photo.asc --form custom --max-colors 16 --style ascl
python main.py ascl decode photo.png --grid fit --cols 64 --resample BOX --type 8px8px -o photo.asc
python main.py ascl prompt -o ascl_prompt.txt
python main.py ascl examples

# ---------- Текст ----------
python main.py text mkv corpus.txt -n 90 --order 3 --sentences 3 --seed 42 -o story.txt
python main.py text stats file.txt
python main.py text transform snake file.txt -o out.txt
python main.py text prompt --list
python main.py text prompt --template "Ревью кода" --field context="def f(): pass" -o review.md
python main.py text names -n 12
python main.py text lorem -p 3

# ---------- Картинки ----------
python main.py image ops
python main.py image smooth --demo -o sunset_smooth.png --scale 8 --softness 0.6
python main.py image smooth pixel_art.png -o smooth.png --cell 0 --scale 6 --resample LANCZOS
python main.py image filter photo.png -o out.png --op bilateral --param sigma_color=60 --param d=9
python main.py image filter photo.png -o out.png --op unsharp --param radius=2 --param percent=150
python main.py image resize photo.png -o small.png --scale 0.5
python main.py image ascii photo.png --width 80
python main.py image palette photo.png -k 8

# ---------- 3D ----------
python main.py model list
python main.py model make torus_knot -o knot.gltf --param p=2 --param q=3 --param segs=160
python main.py model make terrain -o terrain.obj --random --seed 42 --render terrain.png
python main.py model make relief -o relief.stl --image photo.png --param resolution=96 --param height=1.2
python main.py model render supershape -o shape.png --size 960x720 --yaw 30 --pitch 20 --wire

# ---------- Утилиты ----------
python main.py tool color "#8b5cf6" --scheme triadic
python main.py tool b64e "Привет, мир"
python main.py tool b64d "0J/RgNC40LLQtdGC"
python main.py tool hash "abc"
python main.py tool json file.json
python main.py tool jsonmin file.json
python main.py tool password -n 5 --length 24
python main.py tool uuid -n 5
python main.py tool number 0xFF
```

Для команд, принимающих текст (`transform`, `b64e`, `b64d`, `urle`, `urld`, `hash`, `json`, `jsonmin`, `stats`), можно передать файл или `-` / ничего — тогда текст читается из stdin. Бинарный вывод в PowerShell лучше направлять в файл (`-o out.png`), а не в `-`.

---

## Структура проекта

```
Nephro/
├─ main.py                   точка входа: GUI без аргументов, CLI с командами
├─ Nephro.bat                запуск двойным кликом в Windows
├─ requirements.txt
├─ README.md
├─ docs/                     сайт для GitHub Pages (https://alexstar500.github.io/nephro/)
│  ├─ index.html             SPA-оболочка
│  ├─ css/style.css          тема «неоновая кора» для веба
│  ├─ img/logo.svg           логотип
│  ├─ js/                    браузерные движки (ascl, imglab, mesh3d, textgen, llm, tools, palette)
│  │  ├─ view_*.js, app.js   разделы сайта, роутер, палитра команд
│  │  └─ data.js             генерируется из Python (корпус, примеры, промпт, шаблоны)
│  └─ api/                   статические GET-эндпоинты для curl (health, catalog, prompt, examples, demo, samples)
├─ tools/test_web.js         тесты браузерных движков под Node
└─ nephro/
   ├─ __init__.py            имя, версия, слоган
   ├─ app.py                 главное окно: сайдбар, шапка, палитра команд, справка
   ├─ theme.py               палитра «неоновая кора», ttk-стили, логотип, ScrollFrame
   ├─ config.py              settings.json в %LOCALAPPDATA%/NephroStudio
   ├─ cli.py                 командная строка
   ├─ server.py              REST API + раздача docs/ (python main.py serve)
   ├─ build_site.py          сборка docs/api и docs/js/data.js для GitHub Pages
   ├─ selfcheck.py           самопроверка (python main.py --self)
   ├─ ascl/                  встроенный модуль ASCL
   │  ├─ ascl.py, ascl_decode.py, ascl_md.py
   │  ├─ instruct.md, prompt.py, examples/
   │  └─ __init__.py         фасад: compile_code, save_code_image, decode_image…
   ├─ engines/
   │  ├─ textgen.py          цепь Маркова, промпты, статистика, операции
   │  ├─ imglab.py           сглаживание пиксель-арта, 20 фильтров, ASCII, демо
   │  ├─ mesh3d.py           10 генераторов, экспорт OBJ/STL/PLY/GLTF, рендер
   │  ├─ palette.py          цветовые пространства, гармонии, контраст, палитра
   │  ├─ tools.py            Base64/URL/хеши/JSON/пароли/UUID/числа/транслит
   │  └─ llm.py              OpenAI-совместимый клиент: чат, SSE-стриминг, модели
   └─ views/
      ├─ base.py             базовый экран, ParamEditor, фоновые задачи
      ├─ home.py             главный экран
      ├─ ascl_view.py        ASCL-лаборатория
      ├─ text_view.py        текст-лаборатория
      ├─ image_view.py       сглаживание и фильтры
      ├─ model_view.py       3D-лаборатория
      ├─ neural_view.py      нейро-чат
      └─ toolbox_view.py     кухня инструментов
```

---

## Как это устроено

* **Интерфейс:** `tkinter` + `ttk` с собственной тёмной темой; логотип рисуется программно (Pillow), внешних ассетов нет. DPI-aware, масштабируется на HiDPI-экранах.
* **Тяжёлые операции** (декодирование ASCL, сглаживание, фильтры, проверка связи с сервером, кодирование картинки в ASCL) выполняются в фоновом потоке; UI не замирает, в статус-баре крутится прогресс.
* **Сглаживание пиксель-арта:** определение размера блока (детектор из ASCL), уменьшение до честной сетки NEAREST, увеличение LANCZOS/BICUBIC, гауссова мягкость и опциональный unsharp.
* **3D-рендер:** программный painter's algorithm на Pillow (сортировка треугольников по глубине, ламбертово освещение, градиентная палитра «фиолетовый → бирюза», SSAA ×2), поэтому не требует OpenGL и работает везде.
* **GLTF:** валидный glTF 2.0 с встроенным base64-буфером, `POSITION` + `indices`, для рельефа/ландшафта добавляется `COLOR_0`. Открывается в браузерах, Three.js, Blender и движках.
* **Цепь Маркова:** обучается на вашем тексте (или встроенном русском корпусе), хранит вероятности переходов n-грамм, умеет детерминированный seed; несколько попыток на предложение, чтобы попасть в заданную длину.
* **Нейро-чат:** `urllib.request` + разбор SSE `data:` строк; таймаут, стриминг, остановка, дружелюбные ошибки (401/404/429/5xx, отказ соединения, DNS, таймаут).

---

## Самопроверка

```bash
python main.py --self
```

Проверяет: сборку всех ASCL-примеров пиксель-в-пиксель, roundtrip картинка → код → картинка, ошибки с номером строки, сохранение PNG/JPG/WebP, промпт; цепь Маркова (порядки 1–5, детерминизм), статистику и операции; все 20 фильтров и сглаживание с авто-детектором сетки; палитру и контраст; утилиты; 10 3D-генераторов, экспорт OBJ/STL/PLY/GLTF и рендер; клиент нейросети (эндпоинты, поиск ASCL-блоков, ошибки); CLI; сборку GUI и базовые действия во всех 7 разделах.

---

## Что нового в 1.0.0 (Cortex)

* **Встроен модуль ASCL** из отдельного проекта: компилятор, декодер, `instruct.md`, 5 примеров, `ascl_md` для справки — собраны в пакет `nephro/ascl` с удобным фасадом (`compile_code`, `save_code_image`, `decode_image`).
* **ASCL-промпт для нейросетей** — готовый системный промпт, по которому любая текстовая LLM рисует картинки кодом ASCL; кнопка «Отправить в Нейро-чат» и автопоиск ASCL-блоков в ответах.
* **Сглаживание пиксель-арта** с авто-определением сетки (детектор блока из ASCL) + 20 фильтров, включая Bilateral с запасным вариантом на Pillow, и процедурная демо-картинка «Закат над морем».
* **3D-лаборатория с нуля:** 10 генераторов, включая торический узел, суперформу Гьелвига–Гранлунда, фрактальный ландшафт и рельеф из картинки; собственный софт-рендер без OpenGL; экспорт OBJ / STL / PLY / GLTF 2.0 с цветами вершин.
* **Нейро-чат на стандартной библиотеке:** OpenAI-совместимые пресеты, SSE-стриминг, остановка генерации, понятные ошибки, вложение картинки как ASCL-кода, сохранение диалога в Markdown.
* **Текст-лаборатория:** цепь Маркова с детерминированным seed и встроенным русским корпусом, 9 шаблонов промптов, 25+ операций и статистика.
* **Кухня инструментов:** цвет и 8 гармоний, контраст WCAG, палитра из картинки, Base64/URL/хеши/JSON, пароли, UUID, имена, системы счисления.
* **Интерфейс:** тёмная тема «неоновая кора», программный логотип, палитра команд `Ctrl+K`, справка `F1` со всеми документами, сайдбар с горячими клавишами, фоновые задачи с прогрессом в статус-баре, DPI-aware.
* **CLI и самопроверка:** команды `ascl`, `text`, `image`, `model`, `tool`; `python main.py --self` — 19 проверок, включая сборку GUI.

---

## Частые вопросы

**Окно не открывается или падает с `No module named tkinter` / `_tkinter`.**
Нужен Python со сборкой Tcl/Tk (официальный установщик с python.org ставит его по умолчанию; в Linux — пакет `python3-tk`). Проверка: `python -c "import tkinter"`.

**Пишет `Pillow is required` или не открываются картинки.**
Установите зависимости: `pip install -r requirements.txt` (минимум — `pillow`).

**3D-лаборатория пишет, что нужен NumPy.**
`pip install numpy`. Без NumPy остальные разделы продолжают работать.

**Фильтр Bilateral работает медленно или выглядит как простое размытие.**
Установите `opencv-python` — студия подхватит его автоматически. Без OpenCV используется запасной вариант на `ImageFilter.SMOOTH_MORE`.

**Нейро-чат: «Не удалось подключиться к http://localhost:11434/v1».**
Сервер не запущен. Для Ollama: `ollama serve` (или просто запущенное приложение Ollama) и `ollama pull llama3.1`, затем «Проверить связь» (↻). Для LM Studio: включите локальный сервер (Local Server → Start) и выберите пресет. Для облачных провайдеров проверьте API-ключ и баланс.

**Где хранятся настройки и API-ключ?**
`%LOCALAPPDATA%\NephroStudio\settings.json` (Windows) или `~/.config/NephroStudio/settings.json`. Ключ хранится локально в открытом виде — не делитесь этим файлом. Кнопка «Открыть папку настроек» есть в палитре команд `Ctrl+K`.

**Почему после «Картинка → Код» превью получилось маленьким, например 64×50?**
В режиме `grid=fit` (для фото и больших картинок) сетка ужимается до `cols` ячеек (по умолчанию 64), а ячейка получается 1×1 px. Укажите поле `<type> ячейки` = `8` (или `10px10px`), чтобы собрать превью 512×400, либо выберите `grid=cells` с нужным блоком. Для пиксель-арта режим `auto` сам находит размер блока и подставляет его в `<type>`.

**Как заставить нейросеть нарисовать картинку?**
В ASCL-лаборатории нажмите «Промпт для LLM» → «Отправить в Нейро-чат» (или в чате кнопку «ASCL-промпт»). Напишите, например: «Нарисуй домик 16×16». Когда ответ придёт, нажмите «ASCL из ответа → в лабораторию» — код скомпилируется в PNG.

**Модель не видит картинки. Как показать ей изображение?**
В Нейро-чате нажмите «Картинка → ASCL» — изображение превратится в компактный ASCL-код (до 44 ячеек, до 24 цветов) и вставится в сообщение.

**Как вставить картинку из буфера обмена в ASCL?**
Скопируйте изображение (например, скриншот) и нажмите «Из буфера» в ASCL-лаборатории — студия сама превратит его в ASCL-код.

**Картинка слишком большая, код не собирается автоматически.**
Лимит исходника — 2048 px по каждой оси (поле «Лимит исходника» или `--max-source`). Код длиннее 200 000 символов не пересобирается сам — нажмите `F5`. Для очень больших файлов используйте CLI: `python main.py ascl compile file.asc -o out.png`.

**Где посмотреть инструкцию по языку ASCL?**
Кнопка «Справка ASCL» в лаборатории, `F1` → «ASCL — инструкция», или файл `nephro/ascl/instruct.md`.

**Почему в PowerShell не работает `-o -`?**
Бинарный вывод в консоль PowerShell может портить байты. Пишите результат в файл: `-o out.png`; для текстовых команд (`ascl decode` без `-o`) вывод в stdout работает.

**Как проверить, что всё работает?**
`python main.py --self` — 19 проверок всех движков и GUI. Для диагностики: `set NEPHRO_SELFCHECK_TRACE=1` перед запуском.

---

## Примечания

* Для нейросети без интернета подойдут Ollama или LM Studio: запустите сервер, выберите пресет и нажмите «Проверить связь».
* API-ключ хранится в открытом виде в локальном `settings.json` — не делитесь этим файлом.
* Большие картинки: в ASCL-лаборатории лимит исходника по умолчанию 2048 px по каждой оси (меняется полем «Лимит исходника» или `--max-source`); код длиннее 200 000 символов не пересобирается автоматически — нажмите `F5`; для очень больших файлов используйте CLI.
* Проект вырос из **ASCL Studio**; логика компилятора и декодера ASCL сохранена, добавлены фасад модуля, промпт для LLM и интеграция во все разделы мастерской.
