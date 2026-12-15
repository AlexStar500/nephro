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
    return [
        {"method": "GET", "path": "/api/health", "static": True, "desc": "статус и версия"},
        {"method": "GET", "path": "/api/catalog", "static": True, "desc": "каталог всех модулей: фильтры, генераторы, шаблоны, пресеты, примеры"},
        {"method": "GET", "path": "/api/ascl/prompt", "static": True, "desc": "ASCL-промпт для нейросети (text/plain)"},
        {"method": "GET", "path": "/api/ascl/examples", "static": True, "desc": "список встроенных примеров"},
        {"method": "GET", "path": "/api/ascl/examples/{name}.asc", "static": True, "desc": "код примера"},
        {"method": "GET", "path": "/api/image/ops", "static": True, "desc": "список фильтров и их параметров"},
        {"method": "GET", "path": "/api/image/demo", "static": True, "desc": "демо-картинка «Закат над морем» (PNG)"},
        {"method": "GET", "path": "/api/model/generators", "static": True, "desc": "3D-генераторы и параметры"},
        {"method": "GET", "path": "/api/text/templates", "static": True, "desc": "шаблоны промптов"},
        {"method": "GET", "path": "/api/samples/", "static": True, "desc": "готовые 3D-сэмплы: PNG-рендеры, GLTF, OBJ"},
        {"method": "POST", "path": "/api/ascl/compile", "static": False, "desc": "ASCL-код → PNG/картинка (raw body или JSON {code})"},
        {"method": "POST", "path": "/api/ascl/decode", "static": False, "desc": "картинка → .asc (raw image body или JSON {image})"},
        {"method": "POST", "path": "/api/ascl/validate", "static": False, "desc": "проверка ASCL-кода"},
        {"method": "POST", "path": "/api/text/generate", "static": False, "desc": "текст цепью Маркова"},
        {"method": "POST", "path": "/api/text/prompt", "static": False, "desc": "сборка промпта из шаблона/полей"},
        {"method": "POST", "path": "/api/text/transform?op=snake", "static": False, "desc": "текстовая операция"},
        {"method": "POST", "path": "/api/text/stats", "static": False, "desc": "статистика текста"},
        {"method": "GET", "path": "/api/text/names", "static": False, "desc": "случайные имена"},
        {"method": "GET", "path": "/api/text/lorem", "static": False, "desc": "lorem ipsum"},
        {"method": "POST", "path": "/api/image/smooth", "static": False, "desc": "сгладить пиксель-арт → PNG"},
        {"method": "POST", "path": "/api/image/filter?op=gaussian&radius=2", "static": False, "desc": "применить фильтр → PNG"},
        {"method": "POST", "path": "/api/image/ascii?width=80", "static": False, "desc": "ASCII-арт"},
        {"method": "POST", "path": "/api/image/palette?colors=8", "static": False, "desc": "палитра из картинки"},
        {"method": "POST", "path": "/api/model/make?generator=torus_knot&format=gltf", "static": False, "desc": "создать 3D-модель (obj/stl/ply/gltf/png)"},
        {"method": "POST", "path": "/api/model/render?generator=terrain&seed=42", "static": False, "desc": "PNG-рендер модели"},
        {"method": "GET", "path": "/api/tool/color?value=%238b5cf6&scheme=triadic", "static": False, "desc": "цвет, гармония, контраст"},
        {"method": "POST", "path": "/api/tool/base64/encode|decode", "static": False, "desc": "Base64"},
        {"method": "POST", "path": "/api/tool/url/encode|decode", "static": False, "desc": "URL-кодирование"},
        {"method": "POST", "path": "/api/tool/hash?algo=sha256", "static": False, "desc": "MD5/SHA1/SHA256/SHA512"},
        {"method": "POST", "path": "/api/tool/json/format|minify|validate", "static": False, "desc": "JSON"},
        {"method": "GET", "path": "/api/tool/password?length=20&count=5", "static": False, "desc": "пароли"},
        {"method": "GET", "path": "/api/tool/uuid?count=5", "static": False, "desc": "UUID v4"},
        {"method": "GET", "path": "/api/tool/names?count=12", "static": False, "desc": "имена"},
        {"method": "GET", "path": "/api/tool/number?value=0xFF", "static": False, "desc": "системы счисления"},
        {"method": "POST", "path": "/api/chat", "static": False, "desc": "запрос к OpenAI-совместимой нейросети (JSON)"},
    ]


def make_catalog(now: str = None) -> dict:
    """Каталог всех возможностей — общий для /api/catalog на сервере и в статике."""
    from . import APP_CODENAME, APP_NAME, __version__
    from . import ascl as A
    from .engines import imglab, llm, mesh3d, textgen

    now = now or datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    return {
        "name": APP_NAME, "codename": APP_CODENAME, "version": __version__, "time": now,
        "modules": [
            {"route": "ascl", "title": "ASCL-лаборатория", "icon": "◈", "desc": "Картинка ⇄ код: компилятор и декодер ASCL"},
            {"route": "text", "title": "Текст-лаборатория", "icon": "✦", "desc": "Цепь Маркова, промпт-кузница, текстовые операции"},
            {"route": "image", "title": "Сглаживание и фильтры", "icon": "◐", "desc": "Пиксель-арт → гладкая картинка, 20 фильтров, ASCII, палитра"},
            {"route": "model", "title": "3D-лаборатория", "icon": "⬢", "desc": "10 генераторов, экспорт OBJ/STL/PLY/GLTF, PNG-рендер"},
            {"route": "neural", "title": "Нейро-чат", "icon": "✹", "desc": "OpenAI-совместимый чат в браузере"},
            {"route": "tools", "title": "Кухня инструментов", "icon": "⚙", "desc": "Цвет, палитры, кодировки, JSON, хеши, пароли"},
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
        "tools": ["color", "harmony", "contrast", "palette", "base64", "url", "hash", "json", "password", "uuid", "names", "number"],
        "llm": {"presets": list(llm.PRESETS.keys()), "default_provider": llm.DEFAULT_PROVIDER},
        "endpoints": _api_endpoints(),
    }


def build_site(root: str = ROOT, verbose: bool = True) -> dict:
    from . import APP_CODENAME, APP_NAME, __version__
    from PIL import Image
    from . import ascl as A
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
    }
    js = "(function(root){root.Nephro=root.Nephro||{};root.Nephro.DATA=" + \
         json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";})(typeof window!=='undefined'?window:globalThis);\n"
    _write_text(os.path.join(docs, "js", "data.js"), js)
    _write_text(os.path.join(docs, ".nojekyll"), "")

    # ---------- статические GET-эндпоинты ----------
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    _write_json(os.path.join(api, "health.json"), {
        "ok": True, "name": APP_NAME, "codename": APP_CODENAME, "version": __version__,
        "mode": "static-github-pages", "time": now,
        "note": "GitHub Pages — статический хостинг: здесь доступны GET-ресурсы и браузерное приложение. "
                "Для POST-вычислений через curl запустите `python main.py serve`.",
    })

    catalog = make_catalog(now)
    _write_json(os.path.join(api, "catalog.json"), catalog)
    _write_json(os.path.join(api, "index.json"), {"ok": True, "static": [e for e in _api_endpoints() if e["static"]],
                                                  "dynamic": [e for e in _api_endpoints() if not e["static"]],
                                                  "site": "https://alexstar500.github.io/nephro/"})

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
        "NEPHRO STUDIO — API\n"
        "====================\n\n"
        "Сайт (GitHub Pages): https://alexstar500.github.io/nephro/\n"
        "Базовый URL статических GET-ресурсов: https://alexstar500.github.io/nephro/api/\n\n"
        "GitHub Pages — статический хостинг, поэтому здесь доступны только GET-файлы:\n"
        "  curl https://alexstar500.github.io/nephro/api/health.json\n"
        "  curl https://alexstar500.github.io/nephro/api/catalog.json\n"
        "  curl https://alexstar500.github.io/nephro/api/ascl/prompt.txt\n"
        "  curl https://alexstar500.github.io/nephro/api/ascl/examples/heart.asc\n"
        "  curl -o demo.png https://alexstar500.github.io/nephro/api/image/demo.png\n"
        "  curl -o knot.gltf https://alexstar500.github.io/nephro/api/samples/torus_knot.gltf\n\n"
        "Все POST-операции (компиляция ASCL, декодирование картинок, сглаживание, 3D,\n"
        "генерация текста, утилиты, чат) выполняет локальный/свой REST-сервер из этого же репозитория:\n\n"
        "  python main.py serve --port 8765\n"
        "  curl http://localhost:8765/api/health\n"
        "  curl -X POST --data-binary @code.asc 'http://localhost:8765/api/ascl/compile?format=png' -o out.png\n"
        "  curl -X POST --data-binary @photo.png 'http://localhost:8765/api/ascl/decode?form=custom&max_colors=12'\n\n"
        "Полный список эндпоинтов: /api/index.json, /api/catalog.json и страница /#api на сайте.\n"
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
