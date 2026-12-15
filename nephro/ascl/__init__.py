"""ASCL (A Script Capture Language) — встроенный модуль Nephro Studio.

Компилятор `.asc -> картинка` и обратный конвертер `картинка -> .asc` перенесены
из проекта ASCL без изменения логики и собраны под одним удобным фасадом.

    import nephro.ascl as ascl_mod
    img, doc, grid = ascl_mod.compile_code(code)
    code = ascl_mod.decode_image(Image.open("photo.png"))
"""
from __future__ import annotations

import os
from typing import Dict, List, Optional, Sequence, Tuple

from PIL import Image

from . import ascl, ascl_decode, ascl_md
from .ascl import (
    ALPHA_FORMATS,
    FORMATS,
    AsclError,
    Doc,
    apply_tag,
    ascii_preview,
    build_grid,
    parse,
    parse_color_field,
    render,
    save_image,
)
from .ascl_decode import (
    COLOR_STYLES,
    RESAMPLES,
    Options,
    Prepared,
    detect_cell,
    estimate_bytes,
    image_to_ascl,
    iter_ascl,
    prepare,
)
from .prompt import ASCL_SYSTEM_PROMPT, ASCL_USER_HINT

PKG_DIR = os.path.dirname(os.path.abspath(__file__))
EXAMPLES_DIR = os.path.join(PKG_DIR, "examples")
INSTRUCT_PATH = os.path.join(PKG_DIR, "instruct.md")

RGBA = Tuple[int, int, int, int]

__all__ = [
    "ascl", "ascl_decode", "ascl_md",
    "AsclError", "Doc", "Options", "Prepared",
    "FORMATS", "COLOR_STYLES", "RESAMPLES",
    "parse", "build_grid", "render", "save_image", "ascii_preview",
    "apply_tag", "parse_color_field",
    "image_to_ascl", "prepare", "iter_ascl", "detect_cell", "estimate_bytes",
    "compile_code", "save_code_image", "decode_image", "read_text",
    "list_examples", "example_path", "example_code", "save_uploaded_image",
    "ASCL_SYSTEM_PROMPT", "ASCL_USER_HINT", "EXAMPLES_DIR", "INSTRUCT_PATH",
]

IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".bmp", ".gif", ".webp", ".tga", ".ico", ".ppm")


def read_text(path: str) -> str:
    """Читает текстовый файл: utf-8, затем cp1251, затем latin-1."""
    data = open(path, "rb").read()
    for enc in ("utf-8-sig", "cp1251", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def list_examples() -> List[str]:
    """Имена встроенных .asc-примеров."""
    if not os.path.isdir(EXAMPLES_DIR):
        return []
    return sorted(f for f in os.listdir(EXAMPLES_DIR) if f.lower().endswith(".asc"))


def example_path(name: str) -> str:
    return os.path.join(EXAMPLES_DIR, os.path.basename(name))


def example_code(name: str) -> str:
    return read_text(example_path(name))


def compile_code(
    code: str,
    *,
    scale: Optional[int] = None,
    pixel: Optional[str] = None,
    bg: Optional[str] = None,
    fmt: Optional[str] = None,
    base_palette: Optional[Dict[int, RGBA]] = None,
) -> Tuple[Image.Image, Doc, List[List[RGBA]]]:
    """Компилирует текст ASCL в PIL-картинку, не сохраняя её на диск.

    Возвращает (image, doc, grid). Ошибки синтаксиса — AsclError с номером строки.
    """
    doc = parse(code, base_palette)
    if scale is not None:
        if scale < 1:
            raise AsclError("--scale must be >= 1")
        doc.pixel = (scale, scale)
    if pixel:
        apply_tag(doc, "type", pixel, 0)
    if bg:
        doc.bg = parse_color_field(bg)
    if fmt:
        fmt = fmt.lower().lstrip(".")
        if fmt not in FORMATS:
            raise AsclError(f"формат {fmt!r} не поддерживается ({', '.join(sorted(FORMATS))})")
        doc.out_format = fmt
    grid = build_grid(doc)
    img = render(doc, grid)
    return img, doc, grid


def save_code_image(
    code: str,
    path: Optional[str],
    *,
    fmt: Optional[str] = None,
    scale: Optional[int] = None,
    pixel: Optional[str] = None,
    bg: Optional[str] = None,
) -> Tuple[Optional[str], str, Doc, List[List[RGBA]], Image.Image]:
    """Компилирует код и сохраняет картинку (формат из <convert> или fmt)."""
    img, doc, grid = compile_code(code, scale=scale, pixel=pixel, bg=bg, fmt=fmt)
    out_format = (fmt or doc.out_format or "png").lower().lstrip(".")
    written, pil_fmt = save_image(img, doc, path, out_format)
    return written, pil_fmt, doc, grid, img


def decode_image(img: Image.Image, opts: Optional[Options] = None, source: str = "") -> str:
    """Картинка -> текст ASCL."""
    return image_to_ascl(img, opts or Options(), source=source)


def save_uploaded_image(img: Image.Image, name: str, folder: str) -> str:
    """Кладёт картинку в папку examples (для вложений в ASCL-режиме)."""
    os.makedirs(folder, exist_ok=True)
    base = os.path.basename(name) or "image.png"
    stem, ext = os.path.splitext(base)
    if ext.lower() not in IMAGE_EXTS:
        ext = ".png"
    target = os.path.join(folder, stem + ext)
    img.save(target)
    return target
