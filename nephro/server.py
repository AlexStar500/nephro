"""NEPHRO STUDIO — локальный / self-hosted REST API и раздача сайта (docs/).

Запуск:
    python main.py serve [--host 127.0.0.1] [--port 8765]

Один сервер отдаёт и сайт (docs/), и API для curl на /api/*.
Зависимости: стандартная библиотека + Pillow (+ NumPy для 3D/палитры).
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import mimetypes
import os
import re
import sys
import traceback
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS_DIR = os.path.join(ROOT, "docs")
MAX_BODY = 64 * 1024 * 1024

MIME_STATIC = {
    ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
    ".gif": "image/gif", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8", ".gltf": "model/gltf+json", ".glb": "model/gltf-binary",
    ".obj": "text/plain; charset=utf-8", ".stl": "model/stl", ".ply": "text/plain; charset=utf-8",
    ".xml": "application/xml", ".map": "application/json",
}
IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".bmp", ".gif", ".webp", ".tga", ".ico", ".ppm")


class ApiError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = int(status)
        self.message = str(message)


# --------------------------------------------------------------------------- #
#  Мелкие помощники разбора
# --------------------------------------------------------------------------- #
def _bool(v: Any, default: bool = False) -> bool:
    if v is None:
        return default
    if isinstance(v, bool):
        return v
    return str(v).strip().lower() in ("1", "true", "yes", "on", "да", "y")


def _int(v: Any, default: int, lo: Optional[int] = None, hi: Optional[int] = None) -> int:
    try:
        n = int(round(float(str(v).replace(",", "."))))
    except (TypeError, ValueError):
        n = default
    if lo is not None:
        n = max(lo, n)
    if hi is not None:
        n = min(hi, n)
    return n


def _float(v: Any, default: float, lo: Optional[float] = None, hi: Optional[float] = None) -> float:
    try:
        n = float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        n = default
    if lo is not None:
        n = max(lo, n)
    if hi is not None:
        n = min(hi, n)
    return n


def _encode_image(img: Any, fmt: str = "png", quality: int = 95, bg: Optional[Tuple[int, int, int, int]] = None) -> Tuple[bytes, str, str]:
    """PIL-картинка → (bytes, mime, ext)."""
    from PIL import Image
    fmt = (fmt or "png").lower().lstrip(".")
    if fmt == "jpeg":
        fmt = "jpg"
    buf = io.BytesIO()
    if fmt == "jpg":
        matte = bg if bg is not None else (255, 255, 255, 255)
        if len(matte) == 3:
            matte = matte + (255,)
        if img.mode == "RGBA":
            img = Image.alpha_composite(Image.new("RGBA", img.size, matte), img).convert("RGB")
        elif img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        img.save(buf, "JPEG", quality=max(1, min(100, int(quality))))
        return buf.getvalue(), "image/jpeg", "jpg"
    if fmt == "webp":
        img.save(buf, "WEBP", quality=max(1, min(100, int(quality))))
        return buf.getvalue(), "image/webp", "webp"
    if fmt in ("bmp", "gif"):
        out = img.convert("RGB") if img.mode == "RGBA" and fmt == "bmp" else img
        if fmt == "gif" and out.mode == "RGBA":
            matte = bg if bg is not None else (255, 255, 255, 255)
            out = Image.alpha_composite(Image.new("RGBA", out.size, matte), out).convert("RGB")
        out.save(buf, "BMP" if fmt == "bmp" else "GIF")
        return buf.getvalue(), "image/bmp" if fmt == "bmp" else "image/gif", fmt
    if fmt not in ("png",):
        # остальные форматы — через ascl-таблицу, если поддержаны PIL
        try:
            pil_fmt = {"tga": "TGA", "ico": "ICO", "ppm": "PPM"}.get(fmt)
            if not pil_fmt:
                raise ValueError(fmt)
            img.save(buf, pil_fmt)
            return buf.getvalue(), mimetypes.guess_type("x." + fmt)[0] or "application/octet-stream", fmt
        except Exception:
            raise ApiError(400, f"формат {fmt!r} не поддерживается (png, jpg, webp, bmp, gif)")
    img.save(buf, "PNG")
    return buf.getvalue(), "image/png", "png"


def _image_from_request(data: bytes, ctype: str) -> Tuple[Any, Optional[Dict[str, Any]]]:
    """Сырые байты тела (картинка или JSON с base64/dataURL) → (PIL RGBA, json-объект или None)."""
    from PIL import Image
    if not data:
        raise ApiError(400, "пустое тело: пришли картинку (binary) или JSON {\"image\": \"base64|dataURL\"}")
    obj = None
    if "json" in (ctype or "").lower() or data.lstrip()[:1] == b"{":
        try:
            parsed = json.loads(data.decode("utf-8-sig"))
            if isinstance(parsed, dict):
                obj = parsed
        except Exception:
            obj = None
    raw_bytes = data
    if obj is not None:
        raw = obj.get("image") or obj.get("image_base64") or obj.get("data") or obj.get("imageBase64")
        if not raw:
            raise ApiError(400, "в JSON нет поля \"image\" (base64 или dataURL)")
        if isinstance(raw, str) and raw.startswith("data:"):
            raw = raw.split(",", 1)[1] if "," in raw else ""
        try:
            b = raw.encode("ascii", errors="ignore") if isinstance(raw, str) else bytes(raw)
            b = re.sub(rb"\s+", b"", b)
            try:
                raw_bytes = base64.b64decode(b + b"=" * (-len(b) % 4), validate=False)
            except Exception:
                raw_bytes = base64.urlsafe_b64decode(b + b"=" * (-len(b) % 4))
        except Exception as exc:
            raise ApiError(400, f"не удалось декодировать base64: {exc}")
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.load()
        img = img.convert("RGBA")
    except Exception as exc:
        raise ApiError(400, f"не удалось прочитать картинку: {exc}")
    return img, obj


def _ascl_options(obj: Optional[Dict[str, Any]], q: Dict[str, str]):
    from . import ascl as A
    obj = obj or {}

    def pick(*names: str, default: Any = None) -> Any:
        for n in names:
            if n in obj and obj[n] not in (None, ""):
                return obj[n]
        for n in names:
            if n in q and q[n] != "":
                return q[n]
        return default

    def bpick(name: str, default: bool = True) -> bool:
        if name in obj and obj[name] is not None:
            return _bool(obj[name], default)
        return _bool(q.get(name), default)

    o = A.Options(
        grid_mode=str(pick("grid", "grid_mode", default="auto")),
        cell=_int(pick("cell", default=1), 1, 1, 4096),
        cols=_int(pick("cols", default=64), 64, 0, 4096),
        resample=str(pick("resample", default="BOX")).upper(),
        alpha_threshold=_int(pick("alpha", "alpha_threshold", default=8), 8, 0, 255),
        form=str(pick("form", default="standart")).lower(),
        color_style=str(pick("style", "color_style", default="ascl")).lower(),
        max_colors=_int(pick("max_colors", "max-colors", default=32), 32, 2, 255),
        out_format=str(pick("format", "out_format", default="png")).lower(),
        quality=_int(pick("quality", default=0), 0, 0, 100),
        out_name=str(pick("name", "out_name", default="") or ""),
        bg=str(pick("bg", default="") or ""),
        max_source=_int(pick("max_source", "max-source", default=2048), 2048, 0, 10**6),
        header=bpick("header", True) and not bpick("no_header", False),
        comments=bpick("comments", True),
    )
    t = pick("type", "pixel", default=None)
    if t:
        nums = re.findall(r"\d+", str(t))
        if nums:
            o.pixel_x = max(1, min(512, int(nums[0])))
            o.pixel_y = max(1, min(512, int(nums[1]))) if len(nums) > 1 else o.pixel_x
    return o.normalized()


# --------------------------------------------------------------------------- #
#  Обработчик
# --------------------------------------------------------------------------- #
class NephroHandler(BaseHTTPRequestHandler):
    server_version = "NephroStudio/1.0"
    protocol_version = "HTTP/1.1"

    # ---------------- служебное ---------------- #
    def log_message(self, fmt: str, *args: Any) -> None:  # noqa: A003
        if getattr(self.server, "verbose", False):
            sys.stderr.write("NEPHRO API: " + (fmt % args) + "\n")

    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization")
        self.send_header("Access-Control-Max-Age", "86400")

    def _send(self, status: int, body: bytes, ctype: str, extra: Optional[Dict[str, str]] = None) -> None:
        try:
            self.send_response(status)
            self._cors()
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def _json(self, obj: Any, status: int = 200) -> None:
        body = json.dumps(obj, ensure_ascii=False, indent=2).encode("utf-8")
        self._send(status, body, "application/json; charset=utf-8")

    def _error(self, status: int, message: str) -> None:
        self._json({"ok": False, "error": message}, status)

    def _text(self, text: str, status: int = 200, ctype: str = "text/plain; charset=utf-8") -> None:
        self._send(status, text.encode("utf-8"), ctype)

    def _q(self, name: str, default: Any = None) -> Any:
        v = self.q.get(name)
        return default if v in (None, "") else v

    def _wants_json(self) -> bool:
        resp = str(self._q("response", "")).lower()
        if resp == "json":
            return True
        if resp in ("text", "raw", "file", "image"):
            return False
        accept = (self.headers.get("Accept") or "").lower()
        return "application/json" in accept

    def _read_body(self) -> bytes:
        if getattr(self, "_body", None) is not None:
            return self._body
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY:
            raise ApiError(413, "тело запроса больше 64 МБ")
        data = self.rfile.read(length) if length > 0 else b""
        self._body = data
        return data

    def _json_body(self, required: bool = False) -> Dict[str, Any]:
        data = self._read_body()
        if not data.strip():
            if required:
                raise ApiError(400, "ожидается JSON-тело запроса")
            return {}
        try:
            obj = json.loads(data.decode("utf-8-sig"))
        except Exception as exc:
            raise ApiError(400, f"не удалось разобрать JSON: {exc}")
        if not isinstance(obj, dict):
            if required:
                raise ApiError(400, "ожидается JSON-объект")
            return {"_value": obj}
        return obj

    def _text_body(self, field: str = "text") -> str:
        data = self._read_body()
        if not data:
            return ""
        ctype = (self.headers.get("Content-Type") or "").lower()
        if "json" in ctype:
            obj = self._json_body()
            for key in (field, "text", "code", "corpus", "value", "content"):
                if key in obj:
                    v = obj[key]
                    return v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)
            raise ApiError(400, f"в JSON нет текстового поля \"{field}\"")
        return data.decode("utf-8-sig", errors="replace")

    def _send_image_result(self, img: Any, extra: Optional[Dict[str, Any]] = None, *, fmt: str = "png",
                           quality: int = 95, filename: Optional[str] = None,
                           bg: Optional[Tuple[int, int, int, int]] = None) -> None:
        data, mime, ext = _encode_image(img, fmt, quality, bg)
        if self._wants_json():
            obj = {"ok": True, "format": ext, "mime": mime, "width": img.width, "height": img.height,
                   "bytes": len(data), "base64": base64.b64encode(data).decode("ascii"),
                   "data_url": f"data:{mime};base64," + base64.b64encode(data).decode("ascii")}
            obj.update(extra or {})
            self._json(obj)
            return
        name = filename or f"nephro.{ext}"
        self._send(200, data, mime, {"Content-Disposition": f'inline; filename="{name}"'})

    # ---------------- HTTP методы ---------------- #
    def do_OPTIONS(self) -> None:  # noqa: N802
        self._send(204, b"", "text/plain")

    def do_HEAD(self) -> None:  # noqa: N802
        self.do_GET()

    def do_GET(self) -> None:  # noqa: N802
        self._body = None
        try:
            u = urlsplit(self.path)
            self.path_only = unquote(u.path)
            self.q = {k: v[0] for k, v in parse_qs(u.query, keep_blank_values=True).items() if v}
            if self.path_only == "/api" or self.path_only.startswith("/api/"):
                self._handle_get_api(self.path_only.rstrip("/") or "/api")
            else:
                self._serve_static(self.path_only)
        except ApiError as exc:
            self._error(exc.status, exc.message)
        except Exception as exc:  # noqa: BLE001
            if getattr(self.server, "verbose", False):
                traceback.print_exc()
            self._error(500, f"внутренняя ошибка: {exc}")

    def do_POST(self) -> None:  # noqa: N802
        self._body = None
        try:
            u = urlsplit(self.path)
            self.path_only = unquote(u.path)
            self.q = {k: v[0] for k, v in parse_qs(u.query, keep_blank_values=True).items() if v}
            if not (self.path_only == "/api" or self.path_only.startswith("/api/")):
                raise ApiError(404, "POST поддерживается только для /api/*")
            self._handle_post_api(self.path_only.rstrip("/") or "/api")
        except ApiError as exc:
            self._error(exc.status, exc.message)
        except Exception as exc:  # noqa: BLE001
            from .ascl import AsclError
            if isinstance(exc, AsclError):
                self._error(400, f"ASCL: {exc}")
                return
            if getattr(self.server, "verbose", False):
                traceback.print_exc()
            self._error(500, f"внутренняя ошибка: {exc}")

    # ---------------- статика (сайт) ---------------- #
    def _serve_static(self, path: str) -> None:
        docs = getattr(self.server, "docs_dir", DOCS_DIR)
        if path in ("", "/"):
            path = "/index.html"
        rel = path.lstrip("/")
        target = os.path.abspath(os.path.join(docs, rel))
        if not (target == os.path.abspath(docs) or target.startswith(os.path.abspath(docs) + os.sep)):
            raise ApiError(403, "доступ запрещён")
        if os.path.isdir(target):
            target = os.path.join(target, "index.html")
        if not os.path.isfile(target):
            if not os.path.isdir(docs):
                self._text("NEPHRO STUDIO API работает. Сайт не найден в docs/ (запусти python main.py build-site).\n"
                           "Попробуй: /api/health\n", 200)
            else:
                self._text("404: файл не найден — " + path + "\nПопробуй сайт: /\n", 404)
            return
        with open(target, "rb") as fh:
            data = fh.read()
        ext = os.path.splitext(target)[1].lower()
        ctype = MIME_STATIC.get(ext) or mimetypes.guess_type(target)[0] or "application/octet-stream"
        self._send(200, data, ctype)

    # ====================================================================== #
    #  GET /api/*
    # ====================================================================== #
    def _handle_get_api(self, path: str) -> None:
        from . import APP_CODENAME, APP_NAME, __version__
        from . import ascl as A
        from .build_site import _api_endpoints, make_catalog

        if path == "/api":
            self._json({"ok": True, "name": APP_NAME, "version": __version__, "codename": APP_CODENAME,
                        "mode": "python-rest-server", "base": "/api",
                        "static": [e for e in _api_endpoints() if e["static"]],
                        "dynamic": [e for e in _api_endpoints() if not e["static"]]})
            return
        if path == "/api/health":
            self._json({"ok": True, "name": APP_NAME, "version": __version__, "codename": APP_CODENAME,
                        "mode": "python-rest-server", "time": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                        "endpoints": len(_api_endpoints()), "python": sys.version.split()[0]})
            return
        if path == "/api/catalog":
            self._json(make_catalog())
            return

        # ---------- ASCL ----------
        if path == "/api/ascl/prompt":
            if self._wants_json():
                self._json({"ok": True, "prompt": A.ASCL_SYSTEM_PROMPT})
            else:
                self._text(A.ASCL_SYSTEM_PROMPT + "\n")
            return
        if path == "/api/ascl/examples":
            names = A.list_examples()
            self._json({"ok": True, "examples": [{"name": n, "form": "custom" if "<form=custom>" in A.example_code(n) else "standart",
                                                    "url": f"/api/ascl/examples/{n}", "code": A.example_code(n)} for n in names]})
            return
        if path.startswith("/api/ascl/examples/"):
            name = path[len("/api/ascl/examples/"):]
            if not name.lower().endswith(".asc") and name + ".asc" in A.list_examples():
                name += ".asc"
            if name not in A.list_examples():
                raise ApiError(404, f"пример не найден: {name} (доступны: {', '.join(A.list_examples())})")
            code = A.example_code(name)
            if self._wants_json():
                self._json({"ok": True, "name": name, "code": code})
            else:
                self._text(code)
            return

        # ---------- Текст ----------
        if path == "/api/text/templates":
            from .engines import textgen
            self._json({"ok": True, "templates": textgen.PROMPT_TEMPLATES})
            return
        if path == "/api/text/operations":
            from .engines import textgen
            self._json({"ok": True, "groups": [{"title": g, "ops": [{"op": op, "label": lbl} for op, lbl in items]} for g, items in textgen.TEXT_OPS],
                        "special": ["wordfreq", "stats", "names", "lorem", "prompt"]})
            return
        if path == "/api/text/prompt":
            from .engines import textgen
            template = self._q("template")
            if not template:
                self._json({"ok": True, "templates": [{"title": t["title"], "hint": t["hint"]} for t in textgen.PROMPT_TEMPLATES],
                            "hint": "добавь ?template=Название шаблона, чтобы получить готовый промпт"})
                return
            found = next((t for t in textgen.PROMPT_TEMPLATES if str(t["title"]).strip().lower() == str(template).strip().lower()), None)
            if found is None:
                raise ApiError(404, f"шаблон не найден: {template}. Доступны: {', '.join(t['title'] for t in textgen.PROMPT_TEMPLATES)}")
            fields = dict(found["fields"])  # type: ignore[arg-type]
            for key in ("role", "task", "context", "constraints", "format", "style", "examples", "field"):
                for k, v in self.q.items():
                    if k.startswith(key + "_") or k == key:
                        fields[key] = v
            # короткие алиасы ?task=...&context=...
            for key in ("role", "task", "context", "constraints", "format", "style", "examples"):
                if key in self.q and self.q[key] != "":
                    fields[key] = self.q[key]
            prompt = textgen.build_prompt(fields)
            if self._wants_json() or True:
                self._json({"ok": True, "title": found["title"], "prompt": prompt, "fields": fields})
            return
        if path == "/api/text/names":
            from .engines import textgen
            names = textgen.random_names(_int(self._q("count", 12), 12, 1, 200), _int(self._q("seed"), None, None) if self._q("seed") is not None else None)
            if self._wants_json():
                self._json({"ok": True, "names": names})
            else:
                self._text("\n".join(names) + "\n")
            return
        if path == "/api/text/lorem":
            from .engines import textgen
            text = textgen.lorem_ipsum(_int(self._q("paragraphs", 3), 3, 1, 20), _int(self._q("sentences", 3), 3, 1, 10),
                                       _int(self._q("seed"), None) if self._q("seed") is not None else None)
            if self._wants_json():
                self._json({"ok": True, "text": text})
            else:
                self._text(text + "\n")
            return

        # ---------- Картинки ----------
        if path == "/api/image/ops":
            from .engines import imglab
            self._json({"ok": True, "ops": [{"key": k, "label": v["label"], "group": v["group"], "params": v["params"]} for k, v in imglab.OPS.items()]})
            return
        if path in ("/api/image/demo", "/api/image/demo.png"):
            from .engines import imglab
            demo = imglab.demo_pixel_art()
            if _bool(self._q("smooth", False)):
                demo, _info = imglab.smooth_pixel_art(demo, cell=_int(self._q("cell", 0), 0, 0, 512), scale=_int(self._q("scale", 8), 8, 2, 16),
                                                      softness=_float(self._q("softness", 0.6), 0.6, 0.0, 4.0))
            fmt = str(self._q("format", "png"))
            self._send_image_result(demo, {"note": "demo pixel art 36x28 (smooth=1 → сглаженная версия)"}, fmt=fmt, filename=f"demo.{fmt}")
            return

        # ---------- 3D ----------
        if path == "/api/model/generators":
            from .engines import mesh3d
            self._json({"ok": True, "generators": [{"key": k, "label": v["label"], "desc": v["desc"], "params": v["params"]} for k, v in mesh3d.GENERATORS.items()]})
            return

        # ---------- Утилиты ----------
        if path in ("/api/tool/color", "/api/tool/harmony"):
            from .engines import palette as pal
            value = self._q("value") or self._q("color")
            if not value:
                raise ApiError(400, "укажи цвет: ?value=%238b5cf6")
            try:
                rgb = pal.parse_color(value)
            except ValueError as exc:
                raise ApiError(400, str(exc))
            hx = pal.rgb_to_hex(rgb)
            scheme = self._q("scheme")
            if path.endswith("harmony") and not scheme:
                scheme = "analogous"
            out: Dict[str, Any] = {
                "ok": True, "hex": hx, "rgb": list(rgb), "hsl": list(pal.rgb_to_hsl(rgb)), "hsv": list(pal.rgb_to_hsv(rgb)),
                "luminance": round(pal.relative_luminance(rgb), 4), "readable_text_color": pal.readable_text_color(rgb),
                "contrast_white": round(pal.contrast_ratio(rgb, (255, 255, 255)), 2),
                "contrast_black": round(pal.contrast_ratio(rgb, (0, 0, 0)), 2),
            }
            if scheme:
                try:
                    out["harmony"] = pal.harmony(hx, str(scheme))
                except Exception as exc:  # noqa: BLE001
                    raise ApiError(400, f"не удалось построить гармонию: {exc}")
                out["scheme"] = scheme
            self._json(out)
            return
        if path == "/api/tool/password":
            from .engines import tools
            n = _int(self._q("count", 5), 5, 1, 200)
            length = _int(self._q("length", 20), 20, 4, 256)
            pws = [tools.generate_password(length, digits=_bool(self._q("digits", "1"), True), symbols=_bool(self._q("symbols", "1"), True),
                                           upper=_bool(self._q("upper", "1"), True)) for _ in range(n)]
            if self._wants_json():
                score, label = tools.password_strength(pws[0])
                self._json({"ok": True, "passwords": pws, "strength": {"score": score, "label": label}})
            else:
                self._text("\n".join(pws) + "\n")
            return
        if path == "/api/tool/uuid":
            from .engines import tools
            n = _int(self._q("count", 5), 5, 1, 500)
            ids = [tools.new_uuid() for _ in range(n)]
            if self._wants_json():
                self._json({"ok": True, "uuids": ids})
            else:
                self._text("\n".join(ids) + "\n")
            return
        if path == "/api/tool/names":
            from .engines import textgen
            names = textgen.random_names(_int(self._q("count", 12), 12, 1, 200), _int(self._q("seed"), None) if self._q("seed") is not None else None)
            if self._wants_json():
                self._json({"ok": True, "names": names})
            else:
                self._text("\n".join(names) + "\n")
            return
        if path == "/api/tool/number":
            from .engines import tools
            value = self._q("value")
            if value is None:
                raise ApiError(400, "укажи число: ?value=255 или ?value=0xFF")
            try:
                n = tools.parse_int_auto(str(value))
            except ValueError as exc:
                raise ApiError(400, str(exc))
            bases = tools.number_bases(n)
            self._json({"ok": True, "value": n, **bases, "bases": bases})
            return

        raise ApiError(404, f"неизвестный GET-эндпоинт: {path}. Список: /api")

    # ====================================================================== #
    #  POST /api/*
    # ====================================================================== #
    def _handle_post_api(self, path: str) -> None:
        from . import ascl as A
        from .ascl import AsclError

        # ================= ASCL =================
        if path == "/api/ascl/compile":
            data = self._read_body()
            if not data.strip():
                raise ApiError(400, "пустое тело: пришли ASCL-код (text/plain) или JSON {\"code\": \"...\"}")
            obj = None
            if "json" in (self.headers.get("Content-Type") or "").lower():
                body = self._json_body()
                code = body.get("code")
                if code is None:
                    raise ApiError(400, "в JSON нет поля \"code\"")
                obj = body
            else:
                code = data.decode("utf-8-sig", errors="replace")
            code = str(code)
            try:
                opts = _ascl_options(obj, self.q)
                img, doc, grid = A.compile_code(code, scale=_int(self._q("scale"), None, 1, 512) if self._q("scale") else None,
                                                pixel=self._q("pixel") or self._q("type"), bg=self._q("bg"))
            except AsclError as exc:
                raise ApiError(400, f"ASCL: {exc}")
            fmt = str(self._q("format") or (obj or {}).get("format") or doc.out_format or "png").lower().lstrip(".")
            quality = _int(self._q("quality") or (obj or {}).get("quality") or doc.quality or 95, 95, 1, 100)
            extra = {"cells": [len(grid[0]), len(grid)], "pixel": list(doc.pixel), "form": doc.form,
                     "out_format": doc.out_format, "warnings": list(doc.warnings)}
            self._send_image_result(img, extra, fmt=fmt, quality=quality, filename=(doc.out_name or f"ascl.{fmt}"), bg=doc.bg)
            return

        if path == "/api/ascl/decode":
            img, obj = _image_from_request(self._read_body(), self.headers.get("Content-Type") or "")
            obj = obj or {}
            opts = _ascl_options(obj, self.q)
            source = str(self._q("source") or obj.get("source") or obj.get("name") or "image")
            try:
                res = A.image_to_ascl(img, opts, source=source)
            except ValueError as exc:
                raise ApiError(400, str(exc))
            except AsclError as exc:
                raise ApiError(400, f"ASCL: {exc}")
            if self._wants_json():
                # подготовим ячейки из первого прогона (prepare кэшируется через повторный parse не нужен)
                doc = A.parse(res)
                grid = A.build_grid(doc)
                self._json({"ok": True, "code": res, "length": len(res), "cells": [len(grid[0]), len(grid)], "pixel": list(doc.pixel),
                            "form": doc.form, "notes": list(opts.notes or [])})
            else:
                self._text(res)
            return

        if path == "/api/ascl/validate":
            data = self._read_body()
            if not data.strip():
                raise ApiError(400, "пустое тело: пришли ASCL-код")
            if "json" in (self.headers.get("Content-Type") or "").lower():
                body = self._json_body()
                code = body.get("code")
                if code is None:
                    raise ApiError(400, "в JSON нет поля \"code\"")
            else:
                code = data.decode("utf-8-sig", errors="replace")
            try:
                doc = A.parse(str(code))
                grid = A.build_grid(doc)
            except AsclError as exc:
                m = re.search(r"line\s+(\d+)", str(exc))
                self._json({"ok": True, "valid": False, "error": str(exc), "line": int(m.group(1)) if m else None})
                return
            self._json({"ok": True, "valid": True, "cells": [len(grid[0]), len(grid)], "pixel": list(doc.pixel), "form": doc.form,
                        "out_format": doc.out_format, "warnings": list(doc.warnings)})
            return

        # ================= Текст =================
        if path == "/api/text/generate":
            from .engines import textgen
            data = self._read_body()
            obj: Dict[str, Any] = {}
            corpus = ""
            if "json" in (self.headers.get("Content-Type") or "").lower() and data.strip():
                obj = self._json_body()
                corpus = str(obj.get("corpus") or obj.get("text") or "")
            else:
                corpus = data.decode("utf-8-sig", errors="replace") if data else ""

            def g(name: str, default: Any) -> Any:
                if name in obj and obj[name] is not None:
                    return obj[name]
                return self._q(name, default)

            seed_raw = g("seed", None)
            seed = _int(seed_raw, None, None) if seed_raw not in (None, "") else None
            include_builtin = _bool(g("include_builtin", True), True)
            text, used_seed = textgen.generate_text(corpus, words=_int(g("words", 80), 80, 8, 2000), order=_int(g("order", 2), 2, 1, 6),
                                                    seed=seed, sentences=_int(g("sentences", 1), 1, 1, 20), include_builtin=include_builtin)
            self._json({"ok": True, "text": text, "seed": used_seed, "stats": textgen.text_stats(text)})
            return

        if path == "/api/text/prompt":
            from .engines import textgen
            obj = self._json_body() if self._read_body().strip() else {}
            template = obj.get("template") or self._q("template")
            fields: Dict[str, str] = {}
            title = None
            if template:
                found = next((t for t in textgen.PROMPT_TEMPLATES if str(t["title"]).strip().lower() == str(template).strip().lower()), None)
                if found is None:
                    raise ApiError(404, f"шаблон не найден: {template}. Доступны: {', '.join(t['title'] for t in textgen.PROMPT_TEMPLATES)}")
                fields = dict(found["fields"])  # type: ignore[arg-type]
                title = str(found["title"])
            extra = obj.get("fields") if isinstance(obj.get("fields"), dict) else {}
            for k, v in extra.items():
                fields[str(k)] = str(v)
            for key in ("role", "task", "context", "constraints", "format", "style", "examples"):
                if key in obj and not extra:
                    fields[key] = str(obj[key])
            if not title and not fields:
                # шаблоны списком
                self._json({"ok": True, "templates": [{"title": t["title"], "hint": t["hint"]} for t in textgen.PROMPT_TEMPLATES]})
                return
            prompt = textgen.build_prompt(fields)
            self._json({"ok": True, "title": title, "prompt": prompt, "fields": fields})
            return

        if path == "/api/text/transform":
            from .engines import textgen
            op = str(self._q("op") or "").strip().lower()
            if not op:
                raise ApiError(400, "укажи операцию: ?op=snake (список: /api/text/operations)")
            text = self._text_body("text")
            if op == "wordfreq":
                top = _int(self._q("top", 15), 15, 1, 200)
                freq = textgen.word_frequency(text, top)
                self._json({"ok": True, "op": op, "words": [[w, c] for w, c in freq]})
                return
            try:
                res = textgen.transform_text(text, op)
            except ValueError as exc:
                raise ApiError(400, str(exc))
            if self._wants_json():
                self._json({"ok": True, "op": op, "result": res})
            else:
                self._text(res)
            return

        if path == "/api/text/stats":
            from .engines import textgen
            text = self._text_body("text")
            st = textgen.text_stats(text)
            top = _int(self._q("top", 12), 12, 0, 100)
            self._json({"ok": True, **st, "top_words": [[w, c] for w, c in textgen.word_frequency(text, top)]})
            return

        # ================= Картинки =================
        if path in ("/api/image/smooth", "/api/image/filter", "/api/image/resize", "/api/image/ascii", "/api/image/palette"):
            from .engines import imglab
            from .engines import palette as pal
            ctype = self.headers.get("Content-Type") or ""
            # если JSON с картинкой — разбираем сами, иначе читаем сырое тело
            img, obj = _image_from_request(self._read_body(), ctype)
            obj = obj or {}
            if path == "/api/image/smooth":
                cell = _int(self._q("cell", obj.get("cell", 0)), 0, 0, 512)
                scale = _int(self._q("scale", obj.get("scale", 8)), 8, 1, 32)
                softness = _float(self._q("softness", obj.get("softness", 0.6)), 0.6, 0.0, 6.0)
                detail = _float(self._q("detail", obj.get("detail", 0.0)), 0.0, 0.0, 3.0)
                resample = str(self._q("resample", obj.get("resample", "LANCZOS"))).upper()
                out, info = imglab.smooth_pixel_art(img, cell=cell, scale=scale, softness=softness, resample=resample, detail=detail)
                fmt = str(self._q("format", obj.get("format", "png")))
                quality = _int(self._q("quality", obj.get("quality", 95)), 95, 1, 100)
                self._send_image_result(out, {"info": {"cell": info["cell"], "grid": list(info["grid"]), "out": list(info["out"])}},
                                        fmt=fmt, quality=quality, filename=f"smooth.{fmt}")
                return
            if path == "/api/image/filter":
                reserved = {"op", "format", "quality", "response", "source", "name", "image", "params"}
                op = str(obj.get("op") or self._q("op") or "").strip().lower()
                if not op:
                    raise ApiError(400, "укажи фильтр: ?op=gaussian (список: /api/image/ops)")
                body_params = obj.get("params") if isinstance(obj.get("params"), dict) else {}
                params: Dict[str, Any] = {k: v for k, v in self.q.items() if k not in reserved}
                params.update(body_params)
                try:
                    out = imglab.apply_op(img, op, params)
                except ValueError as exc:
                    raise ApiError(400, str(exc))
                fmt = str(self._q("format", obj.get("format", "png")))
                quality = _int(self._q("quality", obj.get("quality", 95)), 95, 1, 100)
                self._send_image_result(out, {"op": op, "params": params}, fmt=fmt, quality=quality, filename=f"{op}.{fmt}")
                return
            if path == "/api/image/resize":
                scale = _float(self._q("scale", obj.get("scale", 2.0)), 2.0, 0.05, 16.0)
                resample = str(self._q("resample", obj.get("resample", "LANCZOS"))).upper()
                out = imglab.apply_op(img, "resize_smooth", {"scale": scale, "resample": resample})
                fmt = str(self._q("format", obj.get("format", "png")))
                quality = _int(self._q("quality", obj.get("quality", 95)), 95, 1, 100)
                self._send_image_result(out, {"op": "resize", "scale": scale}, fmt=fmt, quality=quality, filename=f"resized.{fmt}")
                return
            if path == "/api/image/ascii":
                width = _int(self._q("width", obj.get("width", 80)), 80, 16, 240)
                art = imglab.to_ascii(img, width=width, invert=_bool(self._q("invert", obj.get("invert", False))))
                if self._wants_json():
                    self._json({"ok": True, "ascii": art, "width": width})
                else:
                    self._text(art + "\n")
                return
            if path == "/api/image/palette":
                k = _int(self._q("colors", obj.get("colors", 8)), 8, 2, 64)
                colors = pal.extract_palette(img, k)
                self._json({"ok": True, "palette": colors, "colors": colors, "count": len(colors)})
                return

        # ================= 3D =================
        if path in ("/api/model/make", "/api/model/render"):
            from .engines import mesh3d
            from .engines.imglab import demo_pixel_art
            ctype = self.headers.get("Content-Type") or ""
            data = self._read_body()
            obj: Dict[str, Any] = {}
            if data.strip() and ("json" in ctype.lower() or data.lstrip()[:1] == b"{"):
                obj = self._json_body()
            key = str(obj.get("generator") or self._q("generator") or self._q("shape") or self._q("model") or "").strip().lower()
            if not key:
                raise ApiError(400, f"укажи генератор: ?generator=torus_knot. Доступны: {', '.join(mesh3d.GENERATORS)}")
            if key not in mesh3d.GENERATORS:
                raise ApiError(400, f"неизвестный генератор {key!r}. Доступны: {', '.join(mesh3d.GENERATORS)}")
            reserved = {"generator", "shape", "model", "format", "response", "random", "seed", "params", "image", "yaw", "pitch", "zoom",
                        "wireframe", "wire", "size", "supersample", "quality", "filename", "name"}
            params: Dict[str, Any] = {}
            if _bool(obj.get("random") if "random" in obj else self._q("random", False)):
                seed_val = obj.get("seed") if obj.get("seed") is not None else self._q("seed")
                params.update(mesh3d.random_params(key, _int(seed_val, None, None) if seed_val not in (None, "") else None))
            # параметры из query (всё, что не служебное) и из JSON params
            for k, v in self.q.items():
                if k not in reserved:
                    params[k] = v
            if isinstance(obj.get("params"), dict):
                params.update(obj["params"])
            extra: Dict[str, Any] = {}
            if key == "relief":
                raw_img = obj.get("image")
                if raw_img:
                    try:
                        if isinstance(raw_img, str) and raw_img.startswith("data:"):
                            raw_img = raw_img.split(",", 1)[1]
                        blob = base64.b64decode(raw_img.encode("ascii") if isinstance(raw_img, str) else raw_img, validate=False)
                        from PIL import Image as _Im
                        extra["img"] = _Im.open(io.BytesIO(blob)).convert("RGBA")
                    except Exception as exc:
                        raise ApiError(400, f"не удалось прочитать image для рельефа: {exc}")
                else:
                    extra["img"] = demo_pixel_art()
            try:
                mesh = mesh3d.make_mesh(key, params, **extra)
            except Exception as exc:
                raise ApiError(400, f"не удалось построить модель: {exc}")
            st = mesh.stats()
            stats_json = {"vertices": st["vertices"], "faces": st["faces"], "triangles": st["triangles"],
                          "size": [round(float(x), 4) for x in st["size"]], "params": params}
            # рендер-параметры
            def rp(name: str, default: Any) -> Any:
                if name in obj and obj[name] is not None:
                    return obj[name]
                return self._q(name, default)
            size_raw = rp("size", "960x720")
            if isinstance(size_raw, (list, tuple)) and len(size_raw) == 2:
                sw, sh = _int(size_raw[0], 960, 64, 4096), _int(size_raw[1], 720, 64, 4096)
            else:
                m = re.match(r"^\s*(\d+)\s*[xх×]\s*(\d+)\s*$", str(size_raw).lower())
                sw, sh = (_int(m.group(1), 960, 64, 4096), _int(m.group(2), 720, 64, 4096)) if m else (960, 720)
            yaw = _float(rp("yaw", 35.0), 35.0)
            pitch = _float(rp("pitch", 24.0), 24.0)
            zoom = _float(rp("zoom", 1.0), 1.0, 0.05, 20.0)
            wire = _bool(rp("wireframe", rp("wire", False)))
            fmt = str(rp("format", "png")).lower().lstrip(".")
            if path == "/api/model/render" or fmt in ("png", "jpg", "jpeg", "webp"):
                try:
                    img = mesh3d.render_mesh(mesh, (sw, sh), yaw=yaw, pitch=pitch, zoom=zoom, wireframe=wire, supersample=2)
                except Exception as exc:
                    raise ApiError(500, f"ошибка рендера: {exc}")
                quality = _int(rp("quality", 95), 95, 1, 100)
                self._send_image_result(img, {"generator": key, "stats": stats_json, "camera": {"yaw": yaw, "pitch": pitch, "zoom": zoom, "wireframe": wire}},
                                        fmt=fmt if path == "/api/model/make" else fmt, quality=quality, filename=f"{key}.{fmt}")
                return
            # экспорт модели
            fmt = fmt if fmt in ("obj", "stl", "ply", "gltf", "glb") else "obj"
            if fmt == "glb":
                fmt = "gltf"
            if fmt == "obj":
                data_out, mime, ext = mesh3d.to_obj(mesh).encode("utf-8"), "text/plain; charset=utf-8", "obj"
            elif fmt == "ply":
                data_out, mime, ext = mesh3d.to_ply(mesh).encode("utf-8"), "text/plain; charset=utf-8", "ply"
            elif fmt == "gltf":
                data_out, mime, ext = mesh3d.to_gltf(mesh).encode("utf-8"), "model/gltf+json", "gltf"
            else:
                data_out, mime, ext = mesh3d.to_stl_bytes(mesh), "model/stl", "stl"
            if self._wants_json():
                self._json({"ok": True, "generator": key, "format": ext, "mime": mime, "filename": f"{key}.{ext}",
                            "bytes": len(data_out), "stats": stats_json, "base64": base64.b64encode(data_out).decode("ascii")})
            else:
                self._send(200, data_out, mime, {"Content-Disposition": f'inline; filename="{key}.{ext}"'})
            return

        # ================= Утилиты =================
        if path in ("/api/tool/color", "/api/tool/harmony"):
            from .engines import palette as pal
            data = self._read_body()
            value, scheme = None, self._q("scheme")
            if data.strip():
                try:
                    obj = json.loads(data.decode("utf-8-sig"))
                    if isinstance(obj, dict):
                        value = obj.get("value") or obj.get("color") or obj.get("hex")
                        scheme = obj.get("scheme") or scheme
                    elif isinstance(obj, str):
                        value = obj
                except Exception:
                    value = data.decode("utf-8-sig", errors="replace").strip()
            value = value or self._q("value") or self._q("color")
            if not value:
                raise ApiError(400, "укажи цвет: ?value=%238b5cf6 или тело запроса")
            try:
                rgb = pal.parse_color(str(value))
            except ValueError as exc:
                raise ApiError(400, str(exc))
            hx = pal.rgb_to_hex(rgb)
            out: Dict[str, Any] = {"ok": True, "hex": hx, "rgb": list(rgb), "hsl": list(pal.rgb_to_hsl(rgb)), "hsv": list(pal.rgb_to_hsv(rgb)),
                                   "luminance": round(pal.relative_luminance(rgb), 4), "readable_text_color": pal.readable_text_color(rgb),
                                   "contrast_white": round(pal.contrast_ratio(rgb, (255, 255, 255)), 2),
                                   "contrast_black": round(pal.contrast_ratio(rgb, (0, 0, 0)), 2)}
            if scheme:
                out["harmony"] = pal.harmony(hx, str(scheme))
                out["scheme"] = scheme
            self._json(out)
            return

        if path.startswith("/api/tool/base64/") or path.startswith("/api/tool/url/"):
            from .engines import tools
            text = self._text_body("text")
            kind, op = path.split("/")[3], path.split("/")[4]
            try:
                if kind == "base64":
                    res = tools.b64_encode(text) if op == "encode" else tools.b64_decode(text)
                elif kind == "url":
                    res = tools.url_encode(text) if op == "encode" else tools.url_decode(text)
                else:
                    raise ApiError(404, "неизвестная операция")
            except ValueError as exc:
                raise ApiError(400, str(exc))
            if self._wants_json():
                self._json({"ok": True, "result": res})
            else:
                self._text(res)
            return

        if path == "/api/tool/hash":
            from .engines import tools
            text = self._text_body("text")
            algo = str(self._q("algo", "all")).lower()
            if algo not in ("all", "md5", "sha1", "sha256", "sha512"):
                raise ApiError(400, "algo: md5, sha1, sha256, sha512 или all")
            h = tools.hash_text(text)
            if algo == "all" or self._wants_json():
                out = {"ok": True}
                if algo == "all":
                    out.update(h)
                else:
                    out["algo"] = algo
                    out[algo] = h[algo]
                self._json(out)
            else:
                self._text(h[algo])
            return

        if path.startswith("/api/tool/json/"):
            from .engines import tools
            op = path.rsplit("/", 1)[-1]
            raw = self._read_body().decode("utf-8-sig", errors="replace")
            # допускаем обёртку {"text": "..."} только если это не сам JSON-документ
            try:
                if op == "format":
                    res = tools.json_pretty(raw, _int(self._q("indent", 2), 2, 0, 10), _bool(self._q("sort_keys", False)))
                elif op == "minify":
                    res = tools.json_minify(raw)
                elif op == "validate":
                    obj = tools.json_parse(raw)
                    self._json({"ok": True, "valid": True, "type": type(obj).__name__,
                                "items": len(obj) if isinstance(obj, (dict, list)) else None})
                    return
                else:
                    raise ApiError(404, "неизвестная операция: format, minify, validate")
            except ValueError as exc:
                if op == "validate":
                    self._json({"ok": True, "valid": False, "error": str(exc)})
                    return
                raise ApiError(400, str(exc))
            if self._wants_json():
                self._json({"ok": True, "result": res})
            else:
                self._text(res)
            return

        # ================= Чат =================
        if path == "/api/chat":
            from .engines import llm
            obj = self._json_body(required=True)
            messages = obj.get("messages")
            if not isinstance(messages, list) or not messages:
                raise ApiError(400, "нужно поле messages: [{\"role\": \"user\", \"content\": \"...\"}]")
            cfg = llm.LLMConfig(
                provider=str(obj.get("provider") or "API"),
                base_url=str(obj.get("base_url") or obj.get("baseUrl") or self._q("base_url") or self._q("baseUrl") or ""),
                model=str(obj.get("model") or self._q("model") or ""),
                api_key=str(obj.get("api_key") or obj.get("apiKey") or self._q("api_key") or ""),
                system_prompt=str(obj.get("system_prompt") or obj.get("systemPrompt") or ""),
                temperature=_float(obj.get("temperature", 0.7), 0.7, 0.0, 2.0),
                max_tokens=_int(obj.get("max_tokens", 1200), 1200, 16, 32000),
                timeout=_int(obj.get("timeout", 120), 120, 5, 600),
            ).normalized()
            try:
                content, usage = llm.chat(cfg, [{"role": str(m.get("role", "user")), "content": str(m.get("content", ""))} for m in messages if isinstance(m, dict)])
            except llm.LLMError as exc:
                raise ApiError(502, str(exc))
            self._json({"ok": True, "content": content, "usage": usage, "model": cfg.model})
            return

        raise ApiError(404, f"неизвестный POST-эндпоинт: {path}. Список: /api")


class NephroServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, addr: Tuple[str, int], handler: Any = NephroHandler, *, docs_dir: str = DOCS_DIR, verbose: bool = False):
        self.docs_dir = docs_dir
        self.verbose = verbose
        super().__init__(addr, handler)


def run_server(host: str = "127.0.0.1", port: int = 8765, verbose: bool = False, docs_dir: str = DOCS_DIR) -> int:
    from . import APP_CODENAME, APP_NAME, __version__
    try:
        httpd = NephroServer((host, port), docs_dir=docs_dir, verbose=verbose)
    except OSError as exc:
        sys.stderr.write(f"NEPHRO: не удалось занять {host}:{port} — {exc}\n")
        return 1
    actual_port = httpd.server_address[1]
    base = f"http://{host}:{actual_port}"
    print(f"{APP_NAME} {__version__} ({APP_CODENAME}) — REST API сервер")
    print(f"  Сайт:   {base}/")
    print(f"  API:    {base}/api")
    print(f"  Health: {base}/api/health")
    print("  Пример: curl " + base + "/api/health")
    print("  Ctrl+C — остановить")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nNEPHRO: сервер остановлен")
    finally:
        httpd.server_close()
    return 0


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(prog="python main.py serve", description="NEPHRO STUDIO REST API + сайт")
    ap.add_argument("--host", default="127.0.0.1", help="адрес (по умолчанию 127.0.0.1; 0.0.0.0 — для сети)")
    ap.add_argument("--port", type=int, default=8765, help="порт (по умолчанию 8765)")
    ap.add_argument("--verbose", action="store_true", help="логировать запросы")
    ap.add_argument("--docs", default=DOCS_DIR, help="папка со статическим сайтом (docs/)")
    args = ap.parse_args(argv)
    return run_server(args.host, args.port, args.verbose, args.docs)


if __name__ == "__main__":
    raise SystemExit(main())
