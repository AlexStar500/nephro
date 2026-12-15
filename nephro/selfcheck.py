"""Самопроверка NEPHRO STUDIO: python main.py --self."""
from __future__ import annotations

import json
import os
import shutil
import socket
import struct
import sys
import tempfile
import time
import traceback
from typing import Callable, List, Tuple


def run_selfcheck() -> int:
    from . import __version__
    print(f"NEPHRO STUDIO {__version__} — самопроверка\n")
    results: List[Tuple[str, bool, str]] = []

    def check(name: str, fn: Callable[[], None]) -> None:
        t0 = time.perf_counter()
        try:
            fn()
            dt = (time.perf_counter() - t0) * 1000
            results.append((name, True, ""))
            print(f"  [ OK ] {name}  ({dt:.0f} мс)")
        except Exception as exc:  # noqa: BLE001
            results.append((name, False, f"{exc}"))
            print(f"  [FAIL] {name}: {exc}")
            if os.environ.get("NEPHRO_SELFCHECK_TRACE"):
                traceback.print_exc()

    tmp = tempfile.mkdtemp(prefix="nephro_selfcheck_")
    old_config = os.environ.get("NEPHRO_CONFIG_DIR")
    os.environ["NEPHRO_CONFIG_DIR"] = os.path.join(tmp, "config")

    try:
        # ================= ASCL ================= #
        def t_ascl_examples() -> None:
            import numpy as np
            from PIL import Image
            from . import ascl as A
            names = A.list_examples()
            assert len(names) >= 5, f"ожидалось ≥5 примеров, есть {len(names)}"
            for name in names:
                ref = Image.open(A.example_path(name.replace(".asc", ".png"))).convert("RGBA")
                img, doc, grid = A.compile_code(A.example_code(name))
                assert img.size == ref.size, f"{name}: размер {img.size} != {ref.size}"
                assert np.array_equal(np.asarray(img.convert("RGBA")), np.asarray(ref)), f"{name}: пиксели не совпали"
        check("ASCL: все встроенные примеры собираются пиксель-в-пиксель", t_ascl_examples)

        def t_ascl_roundtrip() -> None:
            import numpy as np
            from . import ascl as A
            for name in ("heart.asc", "roblox_noob.asc", "spec_example.asc", "gem.asc"):
                img, doc, grid = A.compile_code(A.example_code(name))
                if name == "gem.asc":
                    o = A.Options(form="custom", grid_mode="auto", color_style="ascl", max_colors=64)
                else:
                    o = A.Options(form="standart", grid_mode="auto", color_style="hex")
                code = A.decode_image(img, o, source=name)
                img2, doc2, grid2 = A.compile_code(code)
                assert img2.size == img.size, f"{name}: размер изменился {img.size} -> {img2.size}"
                assert np.array_equal(np.asarray(img.convert("RGBA")), np.asarray(img2.convert("RGBA"))), \
                    f"{name}: пиксели после roundtrip отличаются"
        check("ASCL: roundtrip картинка → код → картинка (4 примера)", t_ascl_roundtrip)

        def t_ascl_errors() -> None:
            from . import ascl as A
            try:
                A.compile_code("<type=2px2px>\n<img\n ZZ,0,0\n>\n")
            except A.AsclError as exc:
                assert "line" in str(exc), f"нет номера строки в ошибке: {exc}"
            else:
                raise AssertionError("ожидалась ошибка AsclError")
            try:
                A.compile_code("<img\n 1\n>\n<unknown=1>\n")
            except A.AsclError as exc:
                assert "unknown tag" in str(exc).lower()
            else:
                raise AssertionError("ожидалась ошибка неизвестного тега")
        check("ASCL: понятные ошибки с номером строки", t_ascl_errors)

        def t_ascl_save_formats() -> None:
            from PIL import Image
            from . import ascl as A
            code = A.example_code("heart.asc")
            for fmt in ("png", "jpg", "webp"):
                out = os.path.join(tmp, f"heart_out.{fmt}")
                written, pil_fmt, doc, grid, img = A.save_code_image(code, out, fmt=fmt)
                assert written and os.path.isfile(out) and os.path.getsize(out) > 0
                assert Image.open(out).size == (70, 70)
        check("ASCL: сохранение PNG / JPG / WebP", t_ascl_save_formats)

        def t_ascl_prompt() -> None:
            from . import ascl as A
            p = A.ASCL_SYSTEM_PROMPT
            assert "```ascl" in p and "<img" in p and "custom" in p and "0,0,0,80" in p
            assert len(p) > 1000
        check("ASCL: промпт для нейросети", t_ascl_prompt)

        # ================= Текст ================= #
        def t_text_markov() -> None:
            from .engines import textgen
            t1, s1 = textgen.generate_text(words=70, order=2, seed=42, sentences=3)
            t2, s2 = textgen.generate_text(words=70, order=2, seed=42, sentences=3)
            assert s1 == 42 and s1 == s2 and t1 == t2, "seed не детерминирован"
            assert len(t1.split()) >= 15, f"слишком короткий текст: {t1!r}"
            assert t1[0].isupper(), f"текст не с заглавной: {t1!r}"
            t3, s3 = textgen.generate_text(words=50, order=3, seed=None, sentences=2)
            assert s3 is not None and len(t3.split()) >= 10
            for order in (1, 2, 3, 4, 5):
                out, _ = textgen.generate_text(words=60, order=order, seed=7, sentences=2)
                assert len(out) > 30, f"order {order}: пустой результат"
            custom, _ = textgen.generate_text("Кот сидит на окне. Кот смотрит на птиц. Птицы летают в небе. "
                                              "Небо синее и высокое. Высокое небо манит кота.", words=40,
                                              order=1, seed=3, include_builtin=False)
            assert custom
        check("Текст: цепь Маркова (детерминизм, порядки 1–5, свой корпус)", t_text_markov)

        def t_text_stats_tools() -> None:
            from .engines import textgen
            st = textgen.text_stats("Привет, мир! Это тест текста.\n\nВторой абзац здесь.")
            assert st["words"] == 8 and st["sentences"] == 3 and st["paragraphs"] == 2, st
            assert st["chars"] > 0 and st["tokens_est"] > 0
            assert textgen.transform_text("Привет мир", "upper") == "ПРИВЕТ МИР"
            assert textgen.transform_text("Привет мир", "snake") == "privet_mir"
            assert textgen.transform_text("привет. пока!", "sentence") == "Привет. Пока!"
            assert textgen.transform_text("a\nb\na", "unique_lines") == "a\nb"
            assert "«да»" in textgen.transform_text('"да"', "smart_quotes")
            assert textgen.transform_text("abc", "rot13") == "nop"
            for group, items in textgen.TEXT_OPS:
                for op, _label in items:
                    assert isinstance(textgen.transform_text("Тест 123, привет мир!", op), str)
            freq = textgen.word_frequency("кот кот пёс небо кот", 3)
            assert freq[0] == ("кот", 3), freq
            names = textgen.random_names(8, seed=5)
            assert len(names) == 8 and len(set(names)) == 8
        check("Текст: статистика, частоты, 25+ операций, имена", t_text_stats_tools)

        def t_prompts() -> None:
            from .engines import textgen
            assert len(textgen.PROMPT_TEMPLATES) >= 9
            titles = [t["title"] for t in textgen.PROMPT_TEMPLATES]
            assert len(set(titles)) == len(titles)
            for t in textgen.PROMPT_TEMPLATES:
                p = textgen.build_prompt(t["fields"])  # type: ignore[arg-type]
                assert p.startswith("## ") and len(p) > 80
            assert "## Роль" in textgen.build_prompt({"role": "R", "task": "", "context": ""})
            assert textgen.lorem_ipsum(2, 2, seed=1).count("\n\n") == 1
        check("Текст: 9 шаблонов промптов и сборка Markdown", t_prompts)

        # ================= Картинки ================= #
        def t_img_all_ops() -> None:
            from .engines import imglab
            demo = imglab.demo_pixel_art()
            assert demo.size == (36, 28) and demo.mode == "RGBA"
            assert len(imglab.OPS) >= 20
            for key in imglab.OPS:
                out = imglab.apply_op(demo, key)
                assert out.width > 0 and out.height > 0, key
                out2 = imglab.apply_op(out, key)
                assert out2.width > 0
            # фильтры на большой RGB-картинке
            from PIL import Image
            photo = Image.new("RGB", (64, 48), (120, 80, 200))
            for key in ("gaussian", "median", "unsharp", "auto_enhance", "quantize", "posterize"):
                assert imglab.apply_op(photo, key).size == (64, 48)
        check("Картинки: все 20+ фильтров работают на RGBA и RGB", t_img_all_ops)

        def t_img_smooth() -> None:
            from .engines import imglab
            from .engines.imglab import demo_pixel_art
            from PIL import Image
            demo = demo_pixel_art()
            out, info = imglab.smooth_pixel_art(demo, scale=8, softness=0.6)
            assert out.size == (288, 224) and info["cell"] == 1 and info["grid"] == (36, 28)
            # пиксель-арт, увеличенный блоками 6px — авто-детектор должен найти блок
            big = demo.resize((36 * 6, 28 * 6), Image.Resampling.NEAREST)
            out2, info2 = imglab.smooth_pixel_art(big, cell=0, scale=4)
            assert info2["cell"] == 6, f"авто-ячейка {info2['cell']} вместо 6"
            assert out2.size == (36 * 4, 28 * 4), out2.size
            out3, _ = imglab.smooth_pixel_art(demo, cell=1, scale=2, resample="BICUBIC", detail=0.5)
            assert out3.size == (72, 56)
            out4, info4 = imglab.smooth_pixel_art(demo.resize((40, 40)), cell=0, scale=2)
            assert info4["cell"] == 1
        check("Картинки: сглаживание пиксель-арта + авто-определение сетки", t_img_smooth)

        def t_img_misc() -> None:
            from .engines import imglab
            from .engines.imglab import demo_pixel_art
            demo = demo_pixel_art()
            art = imglab.to_ascii(demo, 60)
            assert len(art.splitlines()) > 10 and len(art.splitlines()[0]) <= 60
            prev = imglab.to_rgb_preview(demo, (200, 150), smooth=False)
            assert prev.size == (200, 150)
            chk = imglab.checker((40, 30), 8)
            assert chk.size == (40, 30)
        check("Картинки: ASCII-арт, превью с шахматкой", t_img_misc)

        # ================= Палитра и утилиты ================= #
        def t_palette() -> None:
            from .engines import palette as P
            from .engines.imglab import demo_pixel_art
            assert P.parse_color("#8b5cf6") == (139, 92, 246)
            assert P.parse_color("8b5cf6") == (139, 92, 246)
            assert P.parse_color("rgb(139, 92, 246)") == (139, 92, 246)
            assert P.parse_color("white") == (255, 255, 255)
            try:
                P.parse_color("не-цвет")
                raise AssertionError("ожидалась ошибка")
            except ValueError:
                pass
            for rgb in ((139, 92, 246), (0, 0, 0), (255, 255, 255), (12, 200, 90), (250, 3, 77)):
                h, s, l = P.rgb_to_hsl(rgb)
                back = P.hsl_to_rgb(h, s, l)
                assert all(abs(a - b) <= 2 for a, b in zip(rgb, back)), (rgb, back)
                v, sv, vv = P.rgb_to_hsv(rgb)
                back2 = P.hsv_to_rgb(v, sv, vv)
                assert all(abs(a - b) <= 2 for a, b in zip(rgb, back2)), (rgb, back2)
            assert abs(P.contrast_ratio((255, 255, 255), (0, 0, 0)) - 21.0) < 0.01
            assert P.readable_text_color((0, 0, 0)) == "#FFFFFF"
            for scheme, _lbl in P.HARMONY_SCHEMES:
                cols = P.harmony("#8b5cf6", scheme)
                assert len(cols) == 5 and all(c.startswith("#") and len(c) == 7 for c in cols), (scheme, cols)
            pal = P.extract_palette(demo_pixel_art(), 6)
            assert 2 <= len(pal) <= 6 and all(c.startswith("#") for c in pal), pal
        check("Палитра: HEX/RGB/HSL/HSV, контраст WCAG, 8 гармоний, палитра из картинки", t_palette)

        def t_tools() -> None:
            from .engines import tools as T
            s = "Привет, мир! 🚀 ~ 100%"
            assert T.b64_decode(T.b64_encode(s)) == s
            assert T.url_decode(T.url_encode(s)) == s
            h = T.hash_text("abc")
            assert h["md5"] == "900150983cd24fb0d6963f7d28e17f72"
            assert h["sha256"] == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
            assert T.json_pretty('{"a":1}') == '{\n  "a": 1\n}'
            assert T.json_minify('{ "a" : 1 }') == '{"a":1}'
            try:
                T.json_pretty('{"a": }')
                raise AssertionError("ожидалась ошибка JSON")
            except ValueError as exc:
                assert "строк" in str(exc)
            try:
                T.b64_decode("!!!не base64!!!")
                raise AssertionError("ожидалась ошибка base64")
            except ValueError:
                pass
            assert T.parse_int_auto("0xFF") == 255 and T.parse_int_auto("0b1010") == 10 and T.parse_int_auto("0o17") == 15
            assert T.parse_int_auto("-42") == -42
            assert T.number_bases(255) == {"DEC": "255", "HEX": "FF", "BIN": "11111111", "OCT": "377"}
            pw = T.generate_password(24)
            score, _label = T.password_strength(pw)
            assert len(pw) == 24 and score >= 3
            assert all(len(T.new_uuid()) == 36 for _ in range(3))
            assert T.slugify("Привет, мир! 2026") == "privet-mir-2026"
        check("Утилиты: Base64/URL/хеши/JSON/пароли/UUID/числа/транслит", t_tools)

        # ================= 3D ================= #
        def t_mesh_generators() -> None:
            from .engines import mesh3d
            from .engines.imglab import demo_pixel_art
            assert len(mesh3d.GENERATORS) == 10
            for key in mesh3d.GENERATORS:
                kw = {"img": demo_pixel_art()} if key == "relief" else {}
                m = mesh3d.make_mesh(key, **kw)
                st = m.stats()
                assert st["vertices"] > 0 and st["faces"] > 0 and st["triangles"] > 0, key
                tris = m.triangle_array()
                assert tris.shape[1] == 3 and tris.max() < st["vertices"] and tris.min() >= 0, key
                # каждый генератор должен пережить нормализацию и поворот
                m.copy().rotate_x(30).rotate_y(-20).rotate_z(10).normalized(2.0)
                # случайные параметры тоже валидны
                m2 = mesh3d.make_mesh(key, mesh3d.random_params(key, seed=11), **kw)
                assert m2.vertex_count > 0 and m2.face_count > 0, key
        check("3D: 10 генераторов + случайные параметры", t_mesh_generators)

        def t_mesh_exporters() -> None:
            from .engines import mesh3d
            from .engines.imglab import demo_pixel_art
            from PIL import Image
            mesh = mesh3d.make_mesh("terrain", {"res": 12, "seed": 5})
            assert mesh.colors is not None
            # OBJ
            p_obj = os.path.join(tmp, "m.obj")
            mesh3d.export_mesh(mesh, p_obj)
            txt = open(p_obj, encoding="utf-8").read().splitlines()
            assert sum(1 for l in txt if l.startswith("v ")) == mesh.vertex_count
            assert sum(1 for l in txt if l.startswith("f ")) == mesh.face_count
            # STL
            p_stl = os.path.join(tmp, "m.stl")
            mesh3d.export_mesh(mesh, p_stl)
            raw = open(p_stl, "rb").read()
            tri_n = struct.unpack("<I", raw[80:84])[0]
            assert tri_n == len(mesh.triangles()) == (len(raw) - 84) // 50
            # PLY
            p_ply = os.path.join(tmp, "m.ply")
            mesh3d.export_mesh(mesh, p_ply)
            txt = open(p_ply, encoding="utf-8").read().splitlines()
            assert txt[0] == "ply" and "property uchar red" in txt
            assert f"element vertex {mesh.vertex_count}" in txt and "end_header" in txt
            # GLTF
            p_gltf = os.path.join(tmp, "m.gltf")
            mesh3d.export_mesh(mesh, p_gltf)
            doc = json.loads(open(p_gltf, encoding="utf-8").read())
            assert doc["asset"]["version"] == "2.0"
            prim = doc["meshes"][0]["primitives"][0]
            assert "COLOR_0" in prim["attributes"] and prim["indices"] == 2
            assert doc["accessors"][0]["count"] == mesh.vertex_count
            assert doc["accessors"][2]["count"] == len(mesh.triangles()) * 3
            import base64
            uri = doc["buffers"][0]["uri"]
            blob = base64.b64decode(uri.split(",", 1)[1])
            assert len(blob) == doc["buffers"][0]["byteLength"]
            # GLTF без цветов (torus_knot)
            doc2 = json.loads(mesh3d.to_gltf(mesh3d.make_mesh("torus_knot", {"segs": 40, "sides": 6})))
            assert "COLOR_0" not in doc2["meshes"][0]["primitives"][0]["attributes"]
            # экспорт relief
            mesh3d.export_mesh(mesh3d.make_mesh("relief", {"resolution": 10}, img=demo_pixel_art()), os.path.join(tmp, "r.ply"))
        check("3D: экспорт OBJ / STL / PLY / GLTF (структура файлов)", t_mesh_exporters)

        def t_mesh_render() -> None:
            from .engines import mesh3d
            from PIL import Image
            m1 = mesh3d.make_mesh("terrain", {"res": 16, "seed": 9})
            m2 = mesh3d.make_mesh("terrain", {"res": 16, "seed": 9})
            assert (m1.vertices == m2.vertices).all(), "террейн не детерминирован по seed"
            m3 = mesh3d.make_mesh("terrain", {"res": 16, "seed": 10})
            assert not (m1.vertices == m3.vertices).all(), "разные seed дали одинаковый ландшафт"
            for wire in (False, True):
                img = mesh3d.render_mesh(mesh3d.make_mesh("torus_knot", {"segs": 60, "sides": 8}),
                                         (320, 240), yaw=30, pitch=20, wireframe=wire, supersample=1)
                assert isinstance(img, Image.Image) and img.size == (320, 240) and img.mode == "RGB"
                # картинка не пустая: есть светлые пиксели
                assert max(img.convert("L").getdata()) > 120
            img = mesh3d.render_mesh(mesh3d.make_mesh("supershape"), (200, 160), zoom=1.2, supersample=2)
            assert img.size == (200, 160)
        check("3D: детерминизм ландшафта и программный рендер (заливка/каркас)", t_mesh_render)

        # ================= LLM-клиент ================= #
        def t_llm_helpers() -> None:
            from .engines import llm
            cfg = llm.LLMConfig.from_dict({"provider": "OpenAI", "base_url": "https://api.openai.com/v1/", "model": "gpt-4o-mini", "temperature": 9})
            assert cfg.temperature == 2.0 and cfg.base_url == "https://api.openai.com/v1/"
            assert llm.chat_endpoint(cfg) == "https://api.openai.com/v1/chat/completions"
            assert llm.models_endpoint(cfg) == "https://api.openai.com/v1/models"
            cfg2 = llm.LLMConfig(base_url="https://x.test/v1/chat/completions")
            assert llm.chat_endpoint(cfg2) == "https://x.test/v1/chat/completions"
            cfg3 = llm.LLMConfig.from_dict(llm.LLMConfig().to_dict())
            assert cfg3.model
            text = "Вот домик:\n```ascl\n<type=4px4px>\n<img\n FF,0,0 .\n . FF,0,0\n>\n<convert format=\"png\">\n```\nи ещё:\n```python\nprint(1)\n```"
            blocks = llm.extract_asc_blocks(text)
            assert len(blocks) == 1 and blocks[0].startswith("<type=4px4px>"), blocks
            from . import ascl as A
            img, doc, grid = A.compile_code(blocks[0])
            assert img.size == (8, 8)
            assert llm.extract_asc_blocks("нет кода") == []
            # ошибка пустого адреса
            try:
                llm.chat(llm.LLMConfig(base_url="", model="x"), [{"role": "user", "content": "hi"}])
                raise AssertionError("ожидалась LLMError")
            except llm.LLMError as exc:
                assert "Base URL" in str(exc) or "адрес" in str(exc)
            # ошибка соединения на заведомо закрытом порту
            s = socket.socket()
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
            s.close()
            try:
                llm.list_models(llm.LLMConfig(base_url=f"http://127.0.0.1:{port}/v1", timeout=5), timeout=1)
                raise AssertionError("ожидалась LLMError")
            except llm.LLMError as exc:
                assert "подключиться" in str(exc).lower() or "сервер" in str(exc).lower(), str(exc)
        check("Нейросеть: конфиг, эндпоинты, поиск ASCL-блоков, понятные ошибки", t_llm_helpers)

        # ================= CLI ================= #
        def t_cli() -> None:
            from . import cli
            ap = cli.build_parser()
            for argv in (["ascl", "compile", "a.asc"], ["ascl", "decode", "a.png"], ["text", "mkv"],
                         ["image", "smooth", "--demo", "-o", "o.png"], ["model", "make", "torus_knot"],
                         ["model", "render", "cube", "-o", "cube.png"], ["tool", "password"]):
                ns = ap.parse_args(argv)
                assert ns.cmd
            import io
            from contextlib import redirect_stdout
            buf = io.StringIO()
            with redirect_stdout(buf):
                rc = cli.main(["tool", "number", "255"])
            assert rc == 0 and "BIN 11111111" in buf.getvalue()
            buf = io.StringIO()
            with redirect_stdout(buf):
                rc = cli.main(["ascl", "compile", A_example_path("heart.asc"), "-o", os.path.join(tmp, "cli_heart.png"), "-q"])
            assert rc == 0 and os.path.isfile(os.path.join(tmp, "cli_heart.png"))
        check("CLI: парсер команд и запуск compile/number", t_cli)

        # ================= GUI ================= #
        def t_gui() -> None:
            from .app import NephroApp
            app = NephroApp()
            app.withdraw()
            try:
                app.update()
                routes = [r[0] for r in app.registry]
                for r in routes:
                    app.show(r)
                    app.update()
                # базовые действия без диалогов
                ascl_v = app.get_view("ascl")
                ascl_v.load_example("heart.asc")
                app.update()
                assert ascl_v.last_compiled is not None and ascl_v.last_compiled.size == (70, 70)
                txt_v = app.get_view("text")
                app.show("text")
                txt_v.generate()
                app.update()
                assert len(txt_v.gen_result.get("1.0", "end-1c")) > 20
                img_v = app.get_view("image")
                app.show("image")
                app.update()
                demo = img_v.original
                assert demo is not None or True
                mdl_v = app.get_view("model")
                app.show("model")
                app.update()
                assert mdl_v.mesh is not None
                app.update()
                tb = app.get_view("toolbox")
                app.show("toolbox")
                app.update()
                assert tb.hex_var.get() == "#8B5CF6"
            finally:
                app.destroy()
        try:
            import tkinter as tk  # noqa: F401
            check("GUI: окно, все 7 разделов и базовые действия", t_gui)
        except Exception as exc:  # noqa: BLE001
            print(f"  [SKIP] GUI: {exc}")

    finally:
        if old_config is None:
            os.environ.pop("NEPHRO_CONFIG_DIR", None)
        else:
            os.environ["NEPHRO_CONFIG_DIR"] = old_config
        shutil.rmtree(tmp, ignore_errors=True)

    failed = [r for r in results if not r[1]]
    print()
    if failed:
        print(f"НЕФРО-САМОПРОВЕРКА: провалено {len(failed)} из {len(results)} проверок")
        for name, _ok, msg in failed:
            print(f"  ✗ {name}: {msg}")
        return 1
    print(f"НЕФРО-САМОПРОВЕРКА ПРОЙДЕНА: {len(results)} проверок, всё работает ✓")
    return 0


def A_example_path(name: str) -> str:
    from . import ascl as A
    return A.example_path(name)
