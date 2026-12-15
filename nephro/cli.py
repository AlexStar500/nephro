"""Командная строка NEPHRO STUDIO: ASCL, текст, картинки, 3D-модели, утилиты."""
from __future__ import annotations

import argparse
import os
import sys
from typing import Any, Dict, List, Optional

from . import APP_CODENAME, APP_NAME, __version__


def _eprint(*args: Any, **kw: Any) -> None:
    print(*args, file=sys.stderr, **kw)


def _read_text(path: Optional[str]) -> str:
    if not path or path == "-":
        return sys.stdin.read()
    with open(path, "r", encoding="utf-8-sig", errors="replace") as fh:
        return fh.read()


def _parse_params(items: Optional[List[str]]) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for item in items or []:
        if "=" not in item:
            raise SystemExit(f"NEPHRO: параметр должен быть в виде key=value, получено: {item!r}")
        k, v = item.split("=", 1)
        k, v = k.strip(), v.strip()
        low = v.lower()
        if low in ("true", "yes", "on", "да"):
            out[k] = True
        elif low in ("false", "no", "off", "нет"):
            out[k] = False
        else:
            try:
                out[k] = int(v)
            except ValueError:
                try:
                    out[k] = float(v.replace(",", "."))
                except ValueError:
                    out[k] = v
    return out


def _save_pil(img: Any, path: str) -> None:
    from PIL import Image
    ext = path.rsplit(".", 1)[-1].lower() if "." in os.path.basename(path) else "png"
    if ext in ("jpg", "jpeg"):
        if img.mode == "RGBA":
            bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
            img = Image.alpha_composite(bg, img).convert("RGB")
        img.save(path, "JPEG", quality=95)
    elif ext == "webp":
        img.save(path, "WEBP", quality=95)
    elif ext == "bmp":
        img.convert("RGB").save(path, "BMP")
    else:
        img.save(path, "PNG", optimize=True)


def _load_image(path: str) -> Any:
    from PIL import Image
    img = Image.open(path)
    img.load()
    return img.convert("RGBA")


# --------------------------------------------------------------------------- #
#  ASCL
# --------------------------------------------------------------------------- #
def _cmd_ascl(args: argparse.Namespace) -> int:
    from . import ascl as ascl_mod
    from .ascl import AsclError

    if args.ascl_cmd == "prompt":
        text = ascl_mod.ASCL_SYSTEM_PROMPT + "\n"
        if args.output:
            with open(args.output, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(text)
            print(f"NEPHRO: ASCL-промпт сохранён: {args.output}")
        else:
            print(ascl_mod.ASCL_SYSTEM_PROMPT)
        return 0
    if args.ascl_cmd == "examples":
        for name in ascl_mod.list_examples():
            print(f"{name:<20} {ascl_mod.example_path(name)}")
        return 0
    if args.ascl_cmd == "decode":
        if not os.path.isfile(args.image):
            _eprint(f"NEPHRO: файл не найден: {args.image}")
            return 1
        try:
            img = _load_image(args.image)
        except Exception as exc:  # noqa: BLE001
            _eprint(f"NEPHRO: не удалось открыть картинку: {exc}")
            return 1
        try:
            o = ascl_mod.Options(
                grid_mode=args.grid, cell=args.cell, cols=args.cols, resample=args.resample,
                alpha_threshold=args.alpha, form=args.form, color_style=args.style,
                max_colors=args.max_colors, out_format=args.format, quality=args.quality,
                out_name=args.name or "", bg=args.bg or "", max_source=args.max_source,
                header=not args.no_header,
            )
            if args.type:
                import re as _re
                nums = _re.findall(r"\d+", args.type)
                if nums:
                    o.pixel_x = min(512, int(nums[0]))
                    o.pixel_y = min(512, int(nums[1])) if len(nums) > 1 else o.pixel_x
            code = ascl_mod.image_to_ascl(img, o, source=os.path.basename(args.image))
        except (ValueError, AsclError) as exc:
            _eprint(f"NEPHRO: ошибка: {exc}")
            return 1
        if args.output and args.output != "-":
            with open(args.output, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(code)
            if not args.quiet:
                _eprint(f"{args.image} -> {args.output}  [{len(code)} символов, {img.width}x{img.height}]")
        else:
            sys.stdout.write(code)
            if not code.endswith("\n"):
                sys.stdout.write("\n")
            if not args.quiet:
                _eprint(f"{args.image} -> <stdout>  [{len(code)} символов]")
        for note in o.notes:
            if not args.quiet:
                _eprint(f"NEPHRO: {note}")
        return 0
    if args.ascl_cmd == "compile":
        src = args.source
        try:
            if src == "-":
                code = sys.stdin.read()
                if not args.output:
                    _eprint("NEPHRO: для stdin укажи -o ФАЙЛ")
                    return 1
                out = args.output
            else:
                if not os.path.isfile(src):
                    _eprint(f"NEPHRO: файл не найден: {src}")
                    return 1
                code = ascl_mod.read_text(src)
                out = args.output if args.output is not None else os.path.splitext(src)[0]
            if args.ascii:
                doc = ascl_mod.parse(code)
                stream = sys.stderr if out == "-" else sys.stdout
                print(ascl_mod.ascii_preview(ascl_mod.build_grid(doc)), file=stream)
            written, pil_fmt, doc, grid, img = ascl_mod.save_code_image(
                code, out, fmt=args.format, scale=args.scale, pixel=args.pixel, bg=args.bg)
        except AsclError as exc:
            _eprint(f"ASCL: ошибка: {exc}")
            return 1
        except OSError as exc:
            _eprint(f"NEPHRO: {exc}")
            return 1
        if not args.quiet:
            cols, rows = len(grid[0]), len(grid)
            sx, sy = doc.pixel
            size = f"{cols}x{rows}" + ("" if (sx, sy) == (1, 1) else f" -> {cols * sx}x{rows * sy}")
            target = "<stdout>" if written is None else written
            _eprint(f"{src} -> {target}  [{pil_fmt}, {size}]")
            for w in doc.warnings:
                _eprint(f"ASCL: предупреждение: {w}")
        return 0
    return 1


# --------------------------------------------------------------------------- #
#  Текст
# --------------------------------------------------------------------------- #
def _cmd_text(args: argparse.Namespace) -> int:
    from .engines import textgen
    sub = args.text_cmd
    if sub == "mkv":
        corpus = ""
        if args.corpus:
            corpus = _read_text(args.corpus)
        result, used = textgen.generate_text(
            corpus, words=args.words, order=args.order, seed=args.seed,
            sentences=args.sentences, include_builtin=not args.no_builtin)
        if args.output:
            with open(args.output, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(result + "\n")
            _eprint(f"seed={used} · {len(result.split())} слов -> {args.output}")
        else:
            print(result)
            _eprint(f"seed={used}")
        return 0
    if sub == "stats":
        text = _read_text(args.file)
        st = textgen.text_stats(text)
        for k, v in st.items():
            print(f"{k:<14} {v:.2f}" if isinstance(v, float) else f"{k:<14} {v}")
        return 0
    if sub == "transform":
        text = _read_text(args.file)
        if args.op == "wordfreq":
            freq = textgen.word_frequency(text, args.top)
            out = "\n".join(f"{w}\t{c}" for w, c in freq)
        else:
            try:
                out = textgen.transform_text(text, args.op)
            except ValueError as exc:
                _eprint(f"NEPHRO: {exc}")
                return 1
        if args.output:
            with open(args.output, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(out)
        else:
            print(out)
        return 0
    if sub == "prompt":
        templates = {str(t["title"]): t for t in textgen.PROMPT_TEMPLATES}
        if args.list:
            for t in textgen.PROMPT_TEMPLATES:
                print(f"{t['title']:<28} {t['hint']}")
            return 0
        t = templates.get(args.template) if args.template else textgen.PROMPT_TEMPLATES[0]
        if t is None:
            _eprint(f"NEPHRO: нет шаблона {args.template!r}. Доступны: {', '.join(templates)}")
            return 1
        fields = dict(t["fields"])  # type: ignore[arg-type]
        for item in args.field or []:
            if "=" in item:
                k, v = item.split("=", 1)
                fields[k.strip()] = v
        prompt = textgen.build_prompt(fields)
        if args.output:
            with open(args.output, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(prompt)
            _eprint(f"Промпт сохранён: {args.output} ({len(prompt)} символов)")
        else:
            print(prompt)
        return 0
    if sub == "names":
        print("\n".join(textgen.random_names(args.count, args.seed)))
        return 0
    if sub == "lorem":
        print(textgen.lorem_ipsum(args.paragraphs, args.sentences, args.seed))
        return 0
    return 1


# --------------------------------------------------------------------------- #
#  Картинки
# --------------------------------------------------------------------------- #
def _cmd_image(args: argparse.Namespace) -> int:
    from .engines import imglab
    from .engines import palette as pal
    sub = args.image_cmd
    if sub == "ops":
        for key, spec in imglab.OPS.items():
            params = ", ".join(f"{p['name']}={p.get('default')}" for p in spec["params"]) or "без параметров"
            print(f"{key:<14} [{spec['group']}] {spec['label']}  ({params})")
        return 0
    if sub == "palette":
        img = _load_image(args.image)
        print(" ".join(pal.extract_palette(img, args.colors)))
        return 0
    if sub == "ascii":
        img = _load_image(args.image)
        art = imglab.to_ascii(img, args.width)
        if args.output:
            with open(args.output, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(art + "\n")
        else:
            print(art)
        return 0
    if sub == "smooth":
        if args.demo:
            img = imglab.demo_pixel_art()
        elif args.source:
            img = _load_image(args.source)
        else:
            _eprint("NEPHRO: укажи картинку или --demo")
            return 1
        out, info = imglab.smooth_pixel_art(
            img, cell=args.cell, scale=args.scale, softness=args.softness,
            resample=args.resample, detail=args.detail)
        _save_pil(out, args.output)
        print(f"Сглажено: ячейка {info['cell']}px, сетка {info['grid'][0]}x{info['grid'][1]} -> {info['out'][0]}x{info['out'][1]} px · {args.output}")
        return 0
    if sub == "resize":
        img = _load_image(args.source)
        out = imglab.apply_op(img, "resize_smooth", {"scale": args.scale, "resample": args.resample})
        _save_pil(out, args.output)
        print(f"Масштаб ×{args.scale} ({args.resample}) -> {out.width}x{out.height} px · {args.output}")
        return 0
    if sub == "filter":
        img = _load_image(args.source)
        params = _parse_params(args.param)
        try:
            out = imglab.apply_op(img, args.op, params)
        except ValueError as exc:
            _eprint(f"NEPHRO: {exc}")
            return 1
        _save_pil(out, args.output)
        print(f"Фильтр {args.op} применён -> {out.width}x{out.height} px · {args.output}")
        return 0
    return 1


# --------------------------------------------------------------------------- #
#  3D
# --------------------------------------------------------------------------- #
def _build_mesh_args(key: str, args: argparse.Namespace) -> Any:
    from .engines import mesh3d
    from .engines.imglab import demo_pixel_art
    params = mesh3d.random_params(key, seed=args.seed) if getattr(args, "random", False) else {}
    params.update(_parse_params(getattr(args, "param", None)))
    extra: Dict[str, Any] = {}
    if key == "relief":
        if getattr(args, "image", None):
            extra["img"] = _load_image(args.image)
        else:
            extra["img"] = demo_pixel_art()
    return mesh3d.make_mesh(key, params, **extra)


def _cmd_model(args: argparse.Namespace) -> int:
    from .engines import mesh3d
    sub = args.model_cmd
    if sub == "list":
        for key, spec in mesh3d.GENERATORS.items():
            params = ", ".join(f"{p['name']}={p.get('default')}" for p in spec["params"])
            print(f"{key:<11} {spec['label']}\n            параметры: {params}")
        return 0
    if sub not in ("make", "render"):
        return 1
    key = args.generator
    if key not in mesh3d.GENERATORS:
        _eprint(f"NEPHRO: неизвестный генератор {key!r}. Доступны: {', '.join(mesh3d.GENERATORS)}")
        return 1
    try:
        mesh = _build_mesh_args(key, args)
    except Exception as exc:  # noqa: BLE001
        _eprint(f"NEPHRO: не удалось построить модель: {exc}")
        return 1
    st = mesh.stats()
    if sub == "make":
        out = args.output or f"{key}.obj"
        try:
            mesh3d.export_mesh(mesh, out)
        except Exception as exc:  # noqa: BLE001
            _eprint(f"NEPHRO: ошибка экспорта: {exc}")
            return 1
        print(f"{key}: {st['vertices']} вершин, {st['faces']} граней ({st['triangles']} треугольников) -> {out}")
        if args.render:
            img = mesh3d.render_mesh(mesh, _parse_size(args.size), yaw=args.yaw, pitch=args.pitch,
                                     zoom=args.zoom, wireframe=args.wire, supersample=2)
            _save_pil(img, args.render)
            print(f"Рендер: {args.render} ({img.width}x{img.height})")
        return 0
    # render
    img = mesh3d.render_mesh(mesh, _parse_size(args.size), yaw=args.yaw, pitch=args.pitch,
                             zoom=args.zoom, wireframe=args.wire, supersample=2)
    _save_pil(img, args.output or f"{key}.png")
    print(f"Рендер {key}: {img.width}x{img.height} -> {args.output or key + '.png'}")
    return 0


def _parse_size(text: str) -> Any:
    parts = text.lower().replace("х", "x").split("x")
    if len(parts) == 2:
        return max(64, int(parts[0])), max(64, int(parts[1]))
    raise SystemExit(f"NEPHRO: размер должен быть ШxВ, получено {text!r}")


# --------------------------------------------------------------------------- #
#  Утилиты
# --------------------------------------------------------------------------- #
def _cmd_tool(args: argparse.Namespace) -> int:
    from .engines import palette as pal, textgen, tools
    sub = args.tool_cmd
    try:
        if sub == "color":
            rgb = pal.parse_color(args.value)
            h, s, l = pal.rgb_to_hsl(rgb)
            hv, sv, vv = pal.rgb_to_hsv(rgb)
            hx = pal.rgb_to_hex(rgb)
            print(f"HEX {hx}\nRGB {rgb[0]}, {rgb[1]}, {rgb[2]}\nHSL {h}°, {s}%, {l}%\nHSV {hv}°, {sv}%, {vv}%")
            if args.scheme:
                colors = pal.harmony(hx, args.scheme)
                print("Гармония:", " ".join(colors))
            return 0
        if sub == "b64e":
            print(tools.b64_encode(_read_text(args.text)))
        elif sub == "b64d":
            print(tools.b64_decode(_read_text(args.text)))
        elif sub == "urle":
            print(tools.url_encode(_read_text(args.text)))
        elif sub == "urld":
            print(tools.url_decode(_read_text(args.text)))
        elif sub == "hash":
            for k, v in tools.hash_text(_read_text(args.text)).items():
                print(f"{k.upper():<7} {v}")
        elif sub == "json":
            print(tools.json_pretty(_read_text(args.text), indent=args.indent))
        elif sub == "jsonmin":
            print(tools.json_minify(_read_text(args.text)))
        elif sub == "password":
            for _ in range(args.count):
                print(tools.generate_password(args.length, digits=not args.no_digits,
                                              symbols=not args.no_symbols, upper=not args.no_upper))
        elif sub == "uuid":
            for _ in range(args.count):
                print(tools.new_uuid())
        elif sub == "names":
            print("\n".join(textgen.random_names(args.count, args.seed)))
        elif sub == "number":
            b = tools.number_bases(tools.parse_int_auto(args.value))
            print(f"DEC {b['DEC']}\nHEX {b['HEX']}\nBIN {b['BIN']}\nOCT {b['OCT']}")
        else:
            return 1
    except ValueError as exc:
        _eprint(f"NEPHRO: {exc}")
        return 1
    return 0


# --------------------------------------------------------------------------- #
#  Парсер
# --------------------------------------------------------------------------- #
def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(
        prog="nephro",
        description=f"{APP_NAME} ({APP_CODENAME}) v{__version__} — нейро-мастерская: ASCL, текст, "
                    "сглаженные картинки, 3D-модели и чат с нейросетью.\n"
                    "Без аргументов открывается графическое окно.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "примеры:\n"
            "  python main.py                                                   открыть окно\n"
            "  python main.py serve --port 8765                                 сайт + REST API для curl\n"
            "  python main.py build-site                                        пересобрать статический API\n"
            "  python main.py ascl compile examples/heart.asc -o heart.png\n"
            "  python main.py ascl decode photo.png -o photo.asc --form custom --max-colors 16\n"
            "  python main.py ascl prompt -o ascl_prompt.txt\n"
            "  python main.py text mkv corpus.txt -n 90 --order 3\n"
            "  python main.py image smooth --demo -o sunset_smooth.png --scale 8\n"
            "  python main.py image filter photo.png -o out.png --op bilateral --param sigma_color=60\n"
            "  python main.py model make torus_knot -o knot.gltf --param p=2 --param q=3\n"
            "  python main.py model render terrain -o terrain.png --seed 42 --param seed=42\n"
            "  python main.py tool password -n 5 --length 24\n"
            "  python main.py --self                                              самопроверка\n"
        ),
    )
    ap.add_argument("--version", action="version", version=f"{APP_NAME} {__version__} ({APP_CODENAME})")
    ap.add_argument("--self", action="store_true", help="самопроверка всех модулей")
    sub = ap.add_subparsers(dest="cmd")

    # ---- gui / сайт / сервер ---- #
    sub.add_parser("gui", help="открыть графическое окно (то же, что без аргументов)")
    p = sub.add_parser("serve", help="запустить REST API + сайт (docs/) для curl и браузера")
    p.add_argument("--host", default="127.0.0.1", help="адрес (127.0.0.1 или 0.0.0.0 для сети)")
    p.add_argument("--port", type=int, default=8765, help="порт (по умолчанию 8765)")
    p.add_argument("--verbose", action="store_true", help="логировать запросы")
    p.add_argument("--docs", default=None, help="папка со статическим сайтом (по умолчанию docs/)")
    sub.add_parser("build-site", help="пересобрать статические API-файлы для GitHub Pages (docs/api, docs/js/data.js)")

    # ---- ascl ---- #
    a = sub.add_parser("ascl", help="ASCL: картинка ⇄ код")
    asub = a.add_subparsers(dest="ascl_cmd", required=True)
    p = asub.add_parser("compile", help=".asc -> картинка")
    p.add_argument("source", help=".asc файл или - (stdin)")
    p.add_argument("-o", "--output", help="куда сохранить (по умолчанию рядом с исходником)")
    p.add_argument("-f", "--format", help="формат: png, bmp, jpg, gif, tga, webp, ico, ppm")
    p.add_argument("-s", "--scale", type=int, help="размер пикселя N×N")
    p.add_argument("--pixel", help="размер ячейки, например 8px8px")
    p.add_argument("--bg", help="цвет фона для прозрачных ячеек")
    p.add_argument("--ascii", action="store_true", help="напечатать ASCII-превью")
    p.add_argument("-q", "--quiet", action="store_true")
    p = asub.add_parser("decode", help="картинка -> .asc")
    p.add_argument("image")
    p.add_argument("-o", "--output", help="куда сохранить .asc (по умолчанию в stdout)")
    p.add_argument("--grid", choices=["auto", "cells", "fit"], default="auto")
    p.add_argument("--cell", type=int, default=1, help="размер блока для --grid cells")
    p.add_argument("--cols", type=int, default=64, help="ширина сетки для --grid fit (0 = без ужимания)")
    p.add_argument("--resample", choices=["NEAREST", "BOX", "MEDIAN", "LANCZOS"], default="BOX")
    p.add_argument("--alpha", type=int, default=8, help="порог прозрачности 0..255")
    p.add_argument("--form", choices=["standart", "custom"], default="standart")
    p.add_argument("--style", choices=["ascl", "hex", "hash", "rgb", "compact", "named"], default="ascl")
    p.add_argument("--max-colors", type=int, default=32)
    p.add_argument("--type", dest="type", help="<type> выходного кода: 8 или 8px8px")
    p.add_argument("--format", default=None, help="<convert format=...> (по умолчанию png)")
    p.add_argument("--quality", type=int, default=0, help="<convert quality=...>")
    p.add_argument("--name", default="", help="<name=\"...\">")
    p.add_argument("--bg", default="", help="<bg=...>")
    p.add_argument("--max-source", type=int, default=2048, help="лимит исходника по каждой оси (0 = нет)")
    p.add_argument("--no-header", action="store_true", help="без шапки-комментария")
    p.add_argument("-q", "--quiet", action="store_true")
    p = asub.add_parser("prompt", help="напечатать ASCL-промпт для нейросети")
    p.add_argument("-o", "--output")
    asub.add_parser("examples", help="список встроенных примеров")

    # ---- text ---- #
    t = sub.add_parser("text", help="текст: генератор, статистика, промпты, имена")
    tsub = t.add_subparsers(dest="text_cmd", required=True)
    p = tsub.add_parser("mkv", help="сгенерировать текст цепью Маркова")
    p.add_argument("corpus", nargs="?", help="файл-корпус (необязательно)")
    p.add_argument("-n", "--words", type=int, default=80)
    p.add_argument("--order", type=int, default=2)
    p.add_argument("--sentences", type=int, default=1)
    p.add_argument("--seed", type=int, default=None)
    p.add_argument("--no-builtin", action="store_true", help="не добавлять встроенный корпус")
    p.add_argument("-o", "--output")
    p = tsub.add_parser("stats", help="статистика текста")
    p.add_argument("file", nargs="?")
    p = tsub.add_parser("transform", help="текстовая операция")
    p.add_argument("op", help="upper, lower, snake, kebab, slug, sort_lines, unique_lines, smart_quotes, wordfreq…")
    p.add_argument("file", nargs="?")
    p.add_argument("--top", type=int, default=15)
    p.add_argument("-o", "--output")
    p = tsub.add_parser("prompt", help="собрать промпт из шаблона")
    p.add_argument("--template")
    p.add_argument("--field", action="append", help="переопределить поле: task=..., context=...")
    p.add_argument("--list", action="store_true", help="список шаблонов")
    p.add_argument("-o", "--output")
    p = tsub.add_parser("names", help="случайные имена")
    p.add_argument("-n", "--count", type=int, default=12)
    p.add_argument("--seed", type=int, default=None)
    p = tsub.add_parser("lorem", help="lorem ipsum")
    p.add_argument("-p", "--paragraphs", type=int, default=3)
    p.add_argument("-s", "--sentences", type=int, default=3)
    p.add_argument("--seed", type=int, default=None)

    # ---- image ---- #
    im = sub.add_parser("image", help="картинки: сглаживание, фильтры, ASCII, палитра")
    isub = im.add_subparsers(dest="image_cmd", required=True)
    isub.add_parser("ops", help="список фильтров и их параметров")
    p = isub.add_parser("smooth", help="сгладить пиксель-арт")
    p.add_argument("source", nargs="?", help="картинка (или используй --demo)")
    p.add_argument("--demo", action="store_true", help="взять встроенную демо-картинку")
    p.add_argument("-o", "--output", required=True)
    p.add_argument("--cell", type=int, default=0, help="размер блока в px (0 = авто)")
    p.add_argument("--scale", type=int, default=8, help="увеличение после сглаживания")
    p.add_argument("--softness", type=float, default=0.6)
    p.add_argument("--detail", type=float, default=0.0)
    p.add_argument("--resample", default="LANCZOS", choices=["LANCZOS", "BICUBIC", "BILINEAR", "BOX", "NEAREST"])
    p = isub.add_parser("resize", help="масштабировать картинку")
    p.add_argument("source")
    p.add_argument("-o", "--output", required=True)
    p.add_argument("--scale", type=float, default=2.0)
    p.add_argument("--resample", default="LANCZOS", choices=["LANCZOS", "BICUBIC", "BILINEAR", "BOX", "NEAREST"])
    p = isub.add_parser("filter", help="применить фильтр")
    p.add_argument("source")
    p.add_argument("-o", "--output", required=True)
    p.add_argument("--op", required=True)
    p.add_argument("--param", action="append", help="параметр: key=value (можно несколько)")
    p = isub.add_parser("ascii", help="ASCII-арт")
    p.add_argument("image")
    p.add_argument("--width", type=int, default=80)
    p.add_argument("-o", "--output")
    p = isub.add_parser("palette", help="палитра из картинки")
    p.add_argument("image")
    p.add_argument("-k", "--colors", type=int, default=8)

    # ---- model ---- #
    m = sub.add_parser("model", help="3D-модели: генерация, рендер, экспорт")
    msub = m.add_subparsers(dest="model_cmd", required=True)
    msub.add_parser("list", help="список генераторов и параметров")
    for name, helptext in (("make", "создать модель и сохранить (формат по расширению)"),
                           ("render", "нарисовать PNG-картинку модели")):
        p = msub.add_parser(name, help=helptext)
        p.add_argument("generator")
        p.add_argument("-o", "--output", required=(name == "render"))
        p.add_argument("--param", action="append", help="параметр генератора: key=value")
        p.add_argument("--random", action="store_true", help="случайные параметры (с учётом --seed)")
        p.add_argument("--seed", type=int, default=None, help="seed для --random")
        p.add_argument("--image", help="картинка для генератора relief")
        p.add_argument("--size", default="960x720")
        p.add_argument("--yaw", type=float, default=35.0)
        p.add_argument("--pitch", type=float, default=24.0)
        p.add_argument("--zoom", type=float, default=1.0)
        p.add_argument("--wire", action="store_true", help="каркасный режим")
        if name == "make":
            p.add_argument("--render", help="заодно сохранить PNG-рендер сюда")

    # ---- tool ---- #
    tl = sub.add_parser("tool", help="утилиты: цвет, кодировки, хеши, JSON, пароли")
    tlsub = tl.add_subparsers(dest="tool_cmd", required=True)
    p = tlsub.add_parser("color", help="информация о цвете и гармония")
    p.add_argument("value")
    p.add_argument("--scheme", default=None, help="complementary, analogous, triadic, split, tetradic, mono, warm, cool")
    for name, hlp in (("b64e", "Base64 закодировать"), ("b64d", "Base64 декодировать"),
                      ("urle", "URL-кодировать"), ("urld", "URL-декодировать"),
                      ("hash", "MD5/SHA1/SHA256/SHA512"), ("json", "форматировать JSON"),
                      ("jsonmin", "сжать JSON")):
        p = tlsub.add_parser(name, help=hlp)
        p.add_argument("text", nargs="?", help="текст или - (stdin)")
        if name == "json":
            p.add_argument("--indent", type=int, default=2)
    p = tlsub.add_parser("password", help="сгенерировать пароли")
    p.add_argument("--length", type=int, default=20)
    p.add_argument("-n", "--count", type=int, default=5)
    p.add_argument("--no-digits", action="store_true")
    p.add_argument("--no-symbols", action="store_true")
    p.add_argument("--no-upper", action="store_true")
    p = tlsub.add_parser("uuid", help="UUID v4")
    p.add_argument("-n", "--count", type=int, default=5)
    p = tlsub.add_parser("names", help="случайные имена")
    p.add_argument("-n", "--count", type=int, default=12)
    p.add_argument("--seed", type=int, default=None)
    p = tlsub.add_parser("number", help="системы счисления")
    p.add_argument("value")
    return ap


def main(argv: Optional[List[str]] = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if not argv:
        from .app import run_gui
        return run_gui()
    ap = build_parser()
    args = ap.parse_args(argv)
    if getattr(args, "self", False):
        from .selfcheck import run_selfcheck
        return run_selfcheck()
    if args.cmd in (None, "gui"):
        from .app import run_gui
        return run_gui()
    if args.cmd == "serve":
        from .server import DOCS_DIR, run_server
        return run_server(args.host, args.port, args.verbose, args.docs or DOCS_DIR)
    if args.cmd == "build-site":
        from .build_site import build_site
        build_site()
        return 0
    try:
        if args.cmd == "ascl":
            return _cmd_ascl(args)
        if args.cmd == "text":
            return _cmd_text(args)
        if args.cmd == "image":
            return _cmd_image(args)
        if args.cmd == "model":
            return _cmd_model(args)
        if args.cmd == "tool":
            return _cmd_tool(args)
    except KeyboardInterrupt:
        _eprint("NEPHRO: прервано пользователем")
        return 130
    except BrokenPipeError:
        return 0
    except FileNotFoundError as exc:
        _eprint(f"NEPHRO: файл не найден: {exc.filename or exc}")
        return 1
    except PermissionError as exc:
        _eprint(f"NEPHRO: нет доступа: {exc}")
        return 1
    ap.print_help()
    return 1
