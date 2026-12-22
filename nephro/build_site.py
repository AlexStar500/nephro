"""Сборка статического сайта и статических API-файлов для GitHub Pages.

Запуск:
    python main.py build-site          # или python -m nephro.build_site

Что делает:
* docs/js/data.js      — корпус, ASCL-промпт, примеры, шаблоны промптов, инструкция;
* docs/api/*.json|txt  — готовые GET-эндпоинты, которые можно забирать через curl
                         прямо с GitHub Pages (каталог, промпт, примеры, демо, сэмплы 3D);
* docs/.nojekyll       — чтобы GitHub Pages отдавал файлы как есть.
"""
from __future__ import annotations

import json
import os
import shutil
import tempfile
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _write_text(path: str, text: str) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def _write_json(path: str, obj) -> None:
    _write_text(path, json.dumps(obj, ensure_ascii=False, indent=2) + "\n")


def _api_endpoints() -> list:
    """Статические файлы, доступные на сайте по GET."""
    return [
        {"method": "GET", "path": "/api/health.json", "desc": "статус и версия"},
        {"method": "GET", "path": "/api/changelog.json", "desc": "история версий"},
        {"method": "GET", "path": "/api/catalog.json", "desc": "каталог: разделы, фильтры, генераторы, шаблоны, примеры"},
        {"method": "GET", "path": "/api/ascl/prompt.txt", "desc": "ASCL-промпт для нейросети (text/plain; есть prompt.json)"},
        {"method": "GET", "path": "/api/ascl/examples/index.json", "desc": "список встроенных примеров ASCL"},
        {"method": "GET", "path": "/api/ascl/examples/{name}.asc", "desc": "код примера (+ .png рядом)"},
        {"method": "GET", "path": "/api/image/ops.json", "desc": "список фильтров и их параметров"},
        {"method": "GET", "path": "/api/image/demo.png", "desc": "демо-картинка «Закат над морем» 36x28 (demo_x8.png, demo_smooth.png)"},
        {"method": "GET", "path": "/api/model/generators.json", "desc": "3D-генераторы и параметры"},
        {"method": "GET", "path": "/api/model/samples.json", "desc": "список 3D-сэмплов"},
        {"method": "GET", "path": "/api/samples/{file}", "desc": "PNG-рендеры и модели: gltf, obj, stl, ply"},
        {"method": "GET", "path": "/api/text/templates.json", "desc": "шаблоны промптов"},
        {"method": "GET", "path": "/api/text/operations.json", "desc": "текстовые операции"},
        {"method": "GET", "path": "/api/text/sample_generate.json", "desc": "пример ответа генератора текста (seed 42)"},
        {"method": "GET", "path": "/api/README.txt", "desc": "краткая справка по файлам"},
    ]


def make_catalog(now: str = None) -> dict:
    """Каталог всех возможностей — общий для /api/catalog на сервере и в статике."""
    from . import APP_NAME, __version__
    from . import ascl as A
    from .changelog import VERSIONS
    from .engines import imglab, llm, mesh3d, textgen

    now = now or datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    return {
        "name": APP_NAME, "version": __version__, "time": now,
        "copyright": "(c) R.b.o. 2026", "license": "Apache-2.0",
        "site_languages": ["ru", "en", "pl"],
        "changelog": VERSIONS,
        "modules": [
            {"route": "home", "title": "Главная", "desc": "Поиск как на главной поисковика, плитки разделов и статьи"},
            {"route": "search", "title": "Поиск", "desc": "Поиск по сайту, статьи, DuckDuckGo и Википедия"},
            {"route": "ascl", "title": "ASCL", "desc": "Компилятор и декодер: картинка ⇄ код"},
            {"route": "text", "title": "Текст", "desc": "Цепь Маркова, шаблоны промптов, операции"},
            {"route": "image", "title": "Изображения", "desc": "Сглаживание пиксель-арта, 20 фильтров, ASCII, палитра"},
            {"route": "model", "title": "3D", "desc": "10 генераторов, экспорт OBJ/STL/PLY/GLTF, PNG-рендер"},
            {"route": "neural", "title": "Нейросеть", "desc": "Чат с 16 OpenAI-совместимыми провайдерами и стилем текста"},
            {"route": "articles", "title": "Статьи", "desc": "Встроенные статьи и руководства"},
            {"route": "wikipedia", "title": "Википедия", "desc": "Поиск и чтение статей Википедии"},
            {"route": "passwords", "title": "Пароли", "desc": "Проверка надёжности и утечек, генератор паролей и фраз-паролей"},
            {"route": "gradients", "title": "Градиенты", "desc": "CSS-градиенты, пресеты, экспорт PNG"},
            {"route": "translate", "title": "Перевод", "desc": "Перевод текста на 90+ языков"},
            {"route": "calculator", "title": "Калькулятор", "desc": "Выражения, функции, история вычислений"},
            {"route": "tools", "title": "Утилиты", "desc": "Цвет, палитры, кодировки, JSON, хеши, случайное, даты, единицы, JWT, QR, шифры, таймер, стиль текста, блокнот"},
            {"route": "versions", "title": "История версий", "desc": "Что нового в версиях 1.2.1, 1.2.0, 1.1.0 и 1.0.0"},
        ],
        "ascl": {
            "examples": sorted(A.list_examples()),
            "formats": sorted(A.FORMATS.keys()),
            "styles": list(A.COLOR_STYLES),
            "resamples": list(A.RESAMPLES),
            "prompt_url": "api/ascl/prompt.txt",
        },
        "text": {
            "templates": [{"title": t["title"], "hint": t["hint"]} for t in textgen.PROMPT_TEMPLATES],
            "operations": [op for _g, items in textgen.TEXT_OPS for op, _l in items] +
                          ["wordfreq", "stats", "names", "lorem", "prompt"],
        },
        "image": {
            "ops": [{"key": k, "label": v["label"], "group": v["group"], "params": v["params"]}
                    for k, v in imglab.OPS.items()],
            "demo_url": "api/image/demo.png",
        },
        "model": {
            "generators": [{"key": k, "label": v["label"], "desc": v["desc"], "params": v["params"]}
                           for k, v in mesh3d.GENERATORS.items()],
            "export_formats": ["obj", "stl", "ply", "gltf", "png"],
        },
        "tools": ["search", "color", "harmony", "contrast", "palette", "base64", "url", "hex", "binary", "hash", "json",
                  "password", "password_check", "pwned_check", "passphrase", "uuid", "names", "number",
                  "random_numbers", "dice", "shuffle", "pick", "date", "date_diff", "units", "jwt", "url_parse", "qr",
                  "caesar", "rot13", "morse", "roman", "html_entities", "calculator", "timer", "stopwatch", "text_style", "notes", "versions",
                  "articles", "wikipedia", "duckduckgo"],
        "gradients": {"types": ["linear", "radial", "conic"], "presets": ["Закат", "Океан", "Неон", "Лес", "Лаванда", "Огонь", "Радуга", "Сияние"]},
        "translate": {"languages": 90, "providers": ["Google Translate (gtx)", "MyMemory"]},
        "llm": {
            "presets": ["OpenRouter", "OpenAI", "Groq", "DeepSeek", "Gemini (OpenAI-совместимость)",
                        "Mistral", "Cerebras", "Together", "Fireworks", "xAI", "Perplexity", "Moonshot",
                        "Qwen (DashScope)", "GitHub Models", "SambaNova", "Nebius"],
            "default_provider": "OpenRouter",
            "desktop_default_provider": "Pollinations (без ключа)",
        },
        "endpoints": _api_endpoints(),
    }


def build_site(root: str = ROOT, verbose: bool = True) -> dict:
    from . import APP_NAME, __version__
    from PIL import Image
    from . import ascl as A
    from .changelog import VERSIONS
    from .engines import imglab, llm, mesh3d, palette, textgen, tools

    docs = os.path.join(root, "docs")
    api = os.path.join(docs, "api")
    os.makedirs(docs, exist_ok=True)

    # ---------- data.js для браузерных движков ----------
    examples = {name: A.example_code(name) for name in A.list_examples()}
    try:
        instruct = A.read_text(A.INSTRUCT_PATH)
    except OSError:
        instruct = ""
    data = {
        "version": __version__,
        "corpus": textgen.BUILTIN_CORPUS,
        "asclPrompt": A.ASCL_SYSTEM_PROMPT,
        "examples": examples,
        "templates": textgen.PROMPT_TEMPLATES,
        "instruct": instruct,
        "changelog": VERSIONS,
    }
    js = "(function(root){root.Nephro=root.Nephro||{};root.Nephro.DATA=" + \
         json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";})(typeof window!=='undefined'?window:globalThis);\n"
    _write_text(os.path.join(docs, "js", "data.js"), js)
    _write_text(os.path.join(docs, ".nojekyll"), "")

    # ---------- статические GET-эндпоинты ----------
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    _write_json(os.path.join(api, "health.json"), {
        "ok": True, "name": APP_NAME, "version": __version__,
        "mode": "static-github-pages", "time": now,
        "note": "Статический хостинг GitHub Pages: доступны GET-файлы и браузерное приложение.",
    })

    catalog = make_catalog(now)
    _write_json(os.path.join(api, "catalog.json"), catalog)
    _write_json(os.path.join(api, "changelog.json"), {"versions": VERSIONS})
    _write_json(os.path.join(api, "index.json"), {"ok": True, "files": _api_endpoints(), "site": "https://nephro.rb-o.ru/"})

    # ---------- ASCL ----------
    _write_text(os.path.join(api, "ascl", "prompt.txt"), A.ASCL_SYSTEM_PROMPT + "\n")
    _write_json(os.path.join(api, "ascl", "prompt.json"), {"prompt": A.ASCL_SYSTEM_PROMPT})
    ex_dir = os.path.join(api, "ascl", "examples")
    os.makedirs(ex_dir, exist_ok=True)
    ex_list = []
    for name, code in sorted(examples.items()):
        _write_text(os.path.join(ex_dir, name), code)
        stem = name[:-4] if name.lower().endswith(".asc") else name
        png_src = A.example_path(stem + ".png")
        png_name = stem + ".png"
        if os.path.isfile(png_src):
            shutil.copyfile(png_src, os.path.join(ex_dir, png_name))
        else:
            png_name = ""
        ex_list.append({"name": name, "code_url": f"ascl/examples/{name}", "png_url": f"ascl/examples/{png_name}" if png_name else None,
                        "form": "custom" if "<form=custom>" in code else "standart"})
    _write_json(os.path.join(ex_dir, "index.json"), {"examples": ex_list})

    # ---------- Картинки ----------
    img_dir = os.path.join(api, "image")
    os.makedirs(img_dir, exist_ok=True)
    demo = imglab.demo_pixel_art()
    demo.save(os.path.join(img_dir, "demo.png"), "PNG")
    demo.resize((288, 224), Image.Resampling.NEAREST).save(os.path.join(img_dir, "demo_x8.png"), "PNG")
    smooth, _info = imglab.smooth_pixel_art(demo, scale=8, softness=0.6)
    smooth.save(os.path.join(img_dir, "demo_smooth.png"), "PNG")
    _write_json(os.path.join(img_dir, "ops.json"), [
        {"key": k, "label": v["label"], "group": v["group"], "params": v["params"]} for k, v in imglab.OPS.items()
    ])

    # ---------- 3D ----------
    mdl_dir = os.path.join(api, "model")
    os.makedirs(mdl_dir, exist_ok=True)
    _write_json(os.path.join(mdl_dir, "generators.json"), catalog["model"]["generators"])
    samples_dir = os.path.join(api, "samples")
    os.makedirs(samples_dir, exist_ok=True)
    samples = []
    for key, params in (("torus_knot", {}), ("supershape", {}), ("terrain", {"seed": 7}), ("relief", {"resolution": 64})):
        extra = {"img": demo} if key == "relief" else {}
        mesh = mesh3d.make_mesh(key, params, **extra)
        img = mesh3d.render_mesh(mesh, (800, 600), yaw=35, pitch=24, zoom=1.0, supersample=2)
        png_name = f"{key}.png"
        img.save(os.path.join(samples_dir, png_name), "PNG", optimize=True)
        samples.append({"generator": key, "png": f"samples/{png_name}", "stats": {k: mesh.stats()[k] for k in ("vertices", "faces", "triangles")}})
    knot = mesh3d.make_mesh("torus_knot", {"segs": 120, "sides": 8})
    mesh3d.export_mesh(knot, os.path.join(samples_dir, "torus_knot.gltf"), "gltf")
    mesh3d.export_mesh(knot, os.path.join(samples_dir, "torus_knot.obj"), "obj")
    terrain_mesh = mesh3d.make_mesh("terrain", {"res": 40, "seed": 7})
    mesh3d.export_mesh(terrain_mesh, os.path.join(samples_dir, "terrain.stl"), "stl")
    mesh3d.export_mesh(terrain_mesh, os.path.join(samples_dir, "terrain.ply"), "ply")
    _write_json(os.path.join(mdl_dir, "samples.json"), {"samples": samples,
               "files": [{"name": f, "url": f"samples/{f}", "bytes": os.path.getsize(os.path.join(samples_dir, f))}
                         for f in sorted(os.listdir(samples_dir))]})

    # ---------- Текст ----------
    txt_dir = os.path.join(api, "text")
    os.makedirs(txt_dir, exist_ok=True)
    _write_json(os.path.join(txt_dir, "templates.json"), textgen.PROMPT_TEMPLATES)
    _write_json(os.path.join(txt_dir, "operations.json"), {
        "groups": [{"title": g, "ops": [{"op": op, "label": lbl} for op, lbl in items]} for g, items in textgen.TEXT_OPS],
        "special": ["wordfreq", "stats", "names", "lorem", "prompt"],
    })
    # статический пример генерации (детерминированный seed)
    example_text, used_seed = textgen.generate_text(words=60, order=2, seed=42, sentences=2)
    _write_json(os.path.join(txt_dir, "sample_generate.json"), {
        "request": {"words": 60, "order": 2, "sentences": 2, "seed": 42}, "response": {
            "text": example_text, "seed": used_seed, "stats": textgen.text_stats(example_text)}})

    # ---------- README статического API ----------
    _write_text(os.path.join(api, "README.txt"), (
        "NEPHRO HUB — API\n"
        "====================\n\n"
        "Сайт: https://nephro.rb-o.ru/\n"
        "Базовый адрес файлов: https://nephro.rb-o.ru/api/\n\n"
        "Все ресурсы статические и доступны обычным GET-запросом (CORS: *):\n"
        "  curl https://nephro.rb-o.ru/api/health.json\n"
        "  curl https://nephro.rb-o.ru/api/changelog.json\n"
        "  curl https://nephro.rb-o.ru/api/catalog.json\n"
        "  curl https://nephro.rb-o.ru/api/ascl/prompt.txt\n"
        "  curl https://nephro.rb-o.ru/api/ascl/examples/heart.asc\n"
        "  curl -o demo.png https://nephro.rb-o.ru/api/image/demo.png\n"
        "  curl -o knot.gltf https://nephro.rb-o.ru/api/samples/torus_knot.gltf\n\n"
        "Полный список файлов: /api/index.json и страница /#/api на сайте.\n\n"
        "NEPHRO HUB — (c) R.b.o. 2026 · Apache-2.0\n"
    ))

    summary = {
        "docs": docs, "data_js": os.path.getsize(os.path.join(docs, "js", "data.js")),
        "api_files": sum(len(files) for _r, _d, files in os.walk(api)),
    }
    if verbose:
        print(f"NEPHRO: сайт собран — data.js {summary['data_js']} байт, файлов в docs/api: {summary['api_files']}")
    return summary


if __name__ == "__main__":
    build_site()
