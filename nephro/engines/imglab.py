"""Лаборатория изображений: сглаживание пиксель-арта, фильтры, цвет, ASCII.

Работает на Pillow; NumPy и OpenCV используются, если установлены
(для bilateral-фильтра), с мягким откатом на Pillow.
"""
from __future__ import annotations

import math
from collections import OrderedDict
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

from .palette import RGB

RGBA = Tuple[int, int, int, int]


# --------------------------------------------------------------------------- #
#  Resampling
# --------------------------------------------------------------------------- #
def resample_filter(name: str):
    table = {
        "NEAREST": Image.Resampling.NEAREST,
        "BOX": Image.Resampling.BOX,
        "BILINEAR": Image.Resampling.BILINEAR,
        "HAMMING": Image.Resampling.HAMMING,
        "BICUBIC": Image.Resampling.BICUBIC,
        "LANCZOS": Image.Resampling.LANCZOS,
    }
    return table.get((name or "LANCZOS").upper(), Image.Resampling.LANCZOS)


RESAMPLE_NAMES = ["LANCZOS", "BICUBIC", "BILINEAR", "BOX", "HAMMING", "NEAREST"]


def _split_rgb(img: Image.Image) -> Tuple[Image.Image, Optional[Image.Image]]:
    """Возвращает RGB-основу и альфу (если была)."""
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        return rgba.convert("RGB"), rgba.getchannel("A")
    return img.convert("RGB"), None


def _merge(rgb: Image.Image, alpha: Optional[Image.Image]) -> Image.Image:
    if alpha is None:
        return rgb.convert("RGB")
    out = rgb.convert("RGB")
    out.putalpha(alpha)
    return out


def _ensure_alpha(img: Image.Image) -> Image.Image:
    return img.convert("RGBA")


# --------------------------------------------------------------------------- #
#  Сглаживание пиксель-арта (главная фича)
# --------------------------------------------------------------------------- #
def detect_pixel_cell(img: Image.Image) -> int:
    """Ищет размер пиксельного блока (через ASCL-детектор, с запасным вариантом)."""
    try:
        from ..ascl import detect_cell
        c = int(detect_cell(img.convert("RGBA"), 512))
        return max(1, c)
    except Exception:  # noqa: BLE001
        return 1


def smooth_pixel_art(
    img: Image.Image,
    *,
    cell: int = 0,
    scale: int = 8,
    softness: float = 0.6,
    resample: str = "LANCZOS",
    detail: float = 0.0,
) -> Tuple[Image.Image, Dict[str, Any]]:
    """Сглаживает пиксель-арт: находит сетку, уменьшает до честных пикселей,
    затем увеличивает хорошим фильтром и смягчает края.

    Возвращает (картинка, инфо со словарём: cell, grid, out).
    """
    src = img.convert("RGBA")
    w, h = src.size
    c = int(cell or 0)
    if c <= 0:
        c = detect_pixel_cell(src)
    c = max(1, min(c, min(w, h) or 1, 512))
    if c > 1 and w // c >= 1 and h // c >= 1:
        gw, gh = w // c, h // c
        grid = src.resize((gw, gh), Image.Resampling.NEAREST, box=(0, 0, gw * c, gh * c))
    else:
        c = 1
        grid = src
    scale = max(1, min(32, int(round(scale))))
    target = (grid.width * scale, grid.height * scale)
    out = grid.resize(target, resample_filter(resample))
    soft = max(0.0, min(6.0, float(softness or 0.0)))
    if soft > 0.01:
        out = out.filter(ImageFilter.GaussianBlur(radius=soft))
    det = max(0.0, min(3.0, float(detail or 0.0)))
    if det > 0.01:
        out = out.filter(ImageFilter.UnsharpMask(radius=1.6, percent=int(110 * det), threshold=2))
    info = {"cell": c, "grid": (grid.width, grid.height), "out": out.size}
    return out, info


# --------------------------------------------------------------------------- #
#  Операции (фильтры)
# --------------------------------------------------------------------------- #
def op_gaussian(img: Image.Image, radius: float = 2.0) -> Image.Image:
    return img.filter(ImageFilter.GaussianBlur(radius=max(0.1, min(80.0, float(radius)))))


def op_box(img: Image.Image, radius: int = 3) -> Image.Image:
    return img.filter(ImageFilter.BoxBlur(radius=max(1, min(40, int(radius)))))


def op_median(img: Image.Image, size: int = 3) -> Image.Image:
    size = max(3, min(21, int(size)))
    if size % 2 == 0:
        size += 1
    return img.filter(ImageFilter.MedianFilter(size=size))


def op_bilateral(img: Image.Image, d: int = 9, sigma_color: float = 50.0, sigma_space: float = 50.0) -> Image.Image:
    """Edge-preserving сглаживание: OpenCV, если есть; иначе мягкий Pillow-фильтр."""
    try:
        import cv2
        import numpy as np
        rgba = img.convert("RGBA")
        arr = np.asarray(rgba)
        bgra = cv2.cvtColor(arr, cv2.COLOR_RGBA2BGRA)
        out = cv2.bilateralFilter(bgra, int(max(3, d)), float(sigma_color), float(sigma_space))
        return Image.fromarray(cv2.cvtColor(out, cv2.COLOR_BGRA2RGBA), "RGBA")
    except Exception:  # noqa: BLE001
        out = img
        for _ in range(2):
            out = out.filter(ImageFilter.SMOOTH_MORE)
        return out


def op_smooth_more(img: Image.Image, passes: int = 2) -> Image.Image:
    out = img
    for _ in range(max(1, min(6, int(passes)))):
        out = out.filter(ImageFilter.SMOOTH_MORE)
    return out


def op_unsharp(img: Image.Image, radius: float = 2.0, percent: int = 120, threshold: int = 2) -> Image.Image:
    return img.filter(
        ImageFilter.UnsharpMask(
            radius=max(0.2, min(30.0, float(radius))),
            percent=max(0, min(500, int(percent))),
            threshold=max(0, min(40, int(threshold))),
        )
    )


def op_sharpen(img: Image.Image) -> Image.Image:
    return img.filter(ImageFilter.SHARPEN)


def op_detail(img: Image.Image) -> Image.Image:
    return img.filter(ImageFilter.DETAIL)


def op_brightness(img: Image.Image, factor: float = 1.15) -> Image.Image:
    rgb, a = _split_rgb(img)
    return _merge(ImageEnhance.Brightness(rgb).enhance(float(factor)), a)


def op_contrast(img: Image.Image, factor: float = 1.15) -> Image.Image:
    rgb, a = _split_rgb(img)
    return _merge(ImageEnhance.Contrast(rgb).enhance(float(factor)), a)


def op_saturation(img: Image.Image, factor: float = 1.2) -> Image.Image:
    rgb, a = _split_rgb(img)
    return _merge(ImageEnhance.Color(rgb).enhance(float(factor)), a)


def op_sharpness(img: Image.Image, factor: float = 1.3) -> Image.Image:
    rgb, a = _split_rgb(img)
    return _merge(ImageEnhance.Sharpness(rgb).enhance(float(factor)), a)


def op_autocontrast(img: Image.Image, cutoff: int = 1) -> Image.Image:
    rgb, a = _split_rgb(img)
    return _merge(ImageOps.autocontrast(rgb, cutoff=max(0, min(30, int(cutoff)))), a)


def op_auto_enhance(img: Image.Image, strength: float = 1.0) -> Image.Image:
    rgb, a = _split_rgb(img)
    out = ImageOps.autocontrast(rgb, cutoff=1)
    out = ImageEnhance.Color(out).enhance(1.0 + 0.12 * float(strength))
    out = ImageEnhance.Contrast(out).enhance(1.0 + 0.06 * float(strength))
    out = out.filter(ImageFilter.UnsharpMask(radius=1.4, percent=int(70 * max(0.2, float(strength))), threshold=2))
    return _merge(out, a)


def op_grayscale(img: Image.Image) -> Image.Image:
    rgb, a = _split_rgb(img)
    return _merge(ImageOps.grayscale(rgb).convert("RGB"), a)


def op_sepia(img: Image.Image) -> Image.Image:
    rgb, a = _split_rgb(img)
    gray = ImageOps.grayscale(rgb)
    out = ImageOps.colorize(gray, black="#2b1d0e", white="#ffe8c4")
    return _merge(out, a)


def op_invert(img: Image.Image) -> Image.Image:
    rgb, a = _split_rgb(img)
    return _merge(ImageOps.invert(rgb), a)


def op_posterize(img: Image.Image, bits: int = 2) -> Image.Image:
    rgb, a = _split_rgb(img)
    return _merge(ImageOps.posterize(rgb, max(1, min(7, int(bits)))), a)


def op_quantize(img: Image.Image, colors: int = 12, dither: bool = True) -> Image.Image:
    rgb, a = _split_rgb(img)
    colors = max(2, min(256, int(colors)))
    q = rgb.quantize(
        colors=colors,
        method=Image.Quantize.MEDIANCUT,
        dither=Image.Dither.FLOYDSTEINBERG if dither else Image.Dither.NONE,
    ).convert("RGB")
    return _merge(q, a)


def op_resize_smooth(img: Image.Image, scale: float = 2.0, resample: str = "LANCZOS") -> Image.Image:
    scale = max(0.05, min(16.0, float(scale)))
    w, h = img.size
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    if nw > 12000 or nh > 12000:
        raise ValueError(f"слишком большой результат: {nw}x{nh} (предел 12000)")
    return img.resize((nw, nh), resample_filter(resample))


# --------------------------------------------------------------------------- #
#  Метаданные операций для UI и CLI
# --------------------------------------------------------------------------- #
OPS: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()

OPS["gaussian"] = {
    "label": "Гауссово размытие — мягкое сглаживание", "group": "Сглаживание",
    "func": op_gaussian,
    "params": [{"name": "radius", "label": "Радиус", "type": "float", "default": 2.0, "min": 0.1, "max": 60.0, "step": 0.5}],
}
OPS["bilateral"] = {
    "label": "Bilateral — сглаживание с сохранением краёв", "group": "Сглаживание",
    "func": op_bilateral,
    "params": [
        {"name": "d", "label": "Диаметр окна", "type": "int", "default": 9, "min": 3, "max": 25, "step": 2},
        {"name": "sigma_color", "label": "Сигма цвета", "type": "float", "default": 50.0, "min": 5.0, "max": 150.0, "step": 5.0},
        {"name": "sigma_space", "label": "Сигма пространства", "type": "float", "default": 50.0, "min": 5.0, "max": 150.0, "step": 5.0},
    ],
}
OPS["smooth_more"] = {
    "label": "Smooth more — лёгкое многократное сглаживание", "group": "Сглаживание",
    "func": op_smooth_more,
    "params": [{"name": "passes", "label": "Проходов", "type": "int", "default": 2, "min": 1, "max": 6, "step": 1}],
}
OPS["box"] = {
    "label": "Box blur — блочное размытие", "group": "Сглаживание",
    "func": op_box,
    "params": [{"name": "radius", "label": "Радиус", "type": "int", "default": 3, "min": 1, "max": 40, "step": 1}],
}
OPS["median"] = {
    "label": "Медианный фильтр — убирает шум/пылинки", "group": "Сглаживание",
    "func": op_median,
    "params": [{"name": "size", "label": "Размер окна", "type": "int", "default": 3, "min": 3, "max": 15, "step": 2}],
}
OPS["auto_enhance"] = {
    "label": "Авто-улучшение — контраст + сочность + резкость", "group": "Сглаживание",
    "func": op_auto_enhance,
    "params": [{"name": "strength", "label": "Сила", "type": "float", "default": 1.0, "min": 0.2, "max": 3.0, "step": 0.1}],
}
OPS["unsharp"] = {
    "label": "Unsharp mask — контурная резкость", "group": "Резкость",
    "func": op_unsharp,
    "params": [
        {"name": "radius", "label": "Радиус", "type": "float", "default": 2.0, "min": 0.3, "max": 20.0, "step": 0.5},
        {"name": "percent", "label": "Сила, %", "type": "int", "default": 120, "min": 10, "max": 400, "step": 10},
        {"name": "threshold", "label": "Порог", "type": "int", "default": 2, "min": 0, "max": 30, "step": 1},
    ],
}
OPS["sharpen"] = {"label": "Sharpen — резкость", "group": "Резкость", "func": op_sharpen, "params": []}
OPS["detail"] = {"label": "Detail — подчеркнуть детали", "group": "Резкость", "func": op_detail, "params": []}
OPS["brightness"] = {
    "label": "Яркость", "group": "Цвет", "func": op_brightness,
    "params": [{"name": "factor", "label": "Множитель", "type": "float", "default": 1.15, "min": 0.2, "max": 2.5, "step": 0.05}],
}
OPS["contrast"] = {
    "label": "Контраст", "group": "Цвет", "func": op_contrast,
    "params": [{"name": "factor", "label": "Множитель", "type": "float", "default": 1.15, "min": 0.2, "max": 2.5, "step": 0.05}],
}
OPS["saturation"] = {
    "label": "Насыщенность", "group": "Цвет", "func": op_saturation,
    "params": [{"name": "factor", "label": "Множитель", "type": "float", "default": 1.2, "min": 0.0, "max": 2.5, "step": 0.05}],
}
OPS["sharpness"] = {
    "label": "Sharpness (ImageEnhance)", "group": "Цвет", "func": op_sharpness,
    "params": [{"name": "factor", "label": "Множитель", "type": "float", "default": 1.4, "min": 0.0, "max": 3.0, "step": 0.1}],
}
OPS["autocontrast"] = {
    "label": "Автоконтраст", "group": "Цвет", "func": op_autocontrast,
    "params": [{"name": "cutoff", "label": "Отсечение, %", "type": "int", "default": 1, "min": 0, "max": 20, "step": 1}],
}
OPS["grayscale"] = {"label": "Чёрно-белое", "group": "Цвет", "func": op_grayscale, "params": []}
OPS["sepia"] = {"label": "Сепия", "group": "Цвет", "func": op_sepia, "params": []}
OPS["invert"] = {"label": "Инвертировать цвета", "group": "Цвет", "func": op_invert, "params": []}
OPS["posterize"] = {
    "label": "Постеризация — сократить оттенки", "group": "Стилизация", "func": op_posterize,
    "params": [{"name": "bits", "label": "Биты на канал (1=2 уровня, 2=4…)", "type": "int", "default": 2, "min": 1, "max": 6, "step": 1}],
}
OPS["quantize"] = {
    "label": "Квантование палитры (пиксель-стиль)", "group": "Стилизация", "func": op_quantize,
    "params": [
        {"name": "colors", "label": "Цветов", "type": "int", "default": 12, "min": 2, "max": 128, "step": 1},
        {"name": "dither", "label": "Дизеринг (Floyd–Steinberg)", "type": "bool", "default": True},
    ],
}
OPS["resize_smooth"] = {
    "label": "Масштабировать (ресайз)", "group": "Размер", "func": op_resize_smooth,
    "params": [
        {"name": "scale", "label": "Множитель", "type": "float", "default": 2.0, "min": 0.1, "max": 8.0, "step": 0.25},
        {"name": "resample", "label": "Фильтр", "type": "choice", "default": "LANCZOS", "choices": RESAMPLE_NAMES},
    ],
}


def op_labels() -> List[Tuple[str, str]]:
    """[(key, 'Группа: подпись'), ...] для Combobox."""
    return [(k, f"{v['group']}: {v['label']}") for k, v in OPS.items()]


def apply_op(img: Image.Image, op: str, params: Optional[Dict[str, Any]] = None) -> Image.Image:
    """Применяет одну операцию из OPS."""
    if op not in OPS:
        raise ValueError(f"неизвестная операция: {op}")
    spec = OPS[op]
    func = spec["func"]
    merged: Dict[str, Any] = {}
    for p in spec["params"]:
        merged[p["name"]] = p.get("default")
    for k, v in (params or {}).items():
        if k in merged:
            if isinstance(merged[k], bool):
                merged[k] = bool(v) if not isinstance(v, str) else v.strip().lower() in ("1", "true", "yes", "on", "да")
            elif isinstance(merged[k], int):
                merged[k] = int(round(float(v)))
            elif isinstance(merged[k], float):
                merged[k] = float(v)
            elif isinstance(merged[k], str):
                merged[k] = str(v).upper() if k == "resample" else str(v)
    return func(img, **merged)


def apply_pipeline(img: Image.Image, steps: List[Tuple[str, Dict[str, Any]]]) -> Image.Image:
    out = img
    for op, params in steps:
        out = apply_op(out, op, params)
    return out


# --------------------------------------------------------------------------- #
#  ASCII-арт, шахматка, демо-картинка
# --------------------------------------------------------------------------- #
ASCII_RAMP = " .:-=+*#%@"


def to_ascii(img: Image.Image, width: int = 80, invert: bool = False) -> str:
    """Картинка -> ASCII-арт (символы от пробела до @)."""
    width = max(16, min(240, int(width)))
    rgba = img.convert("RGBA")
    bg = Image.new("RGBA", rgba.size, (10, 13, 22, 255))
    rgb = Image.alpha_composite(bg, rgba).convert("L")
    w, h = rgb.size
    height = max(1, int(round(h * width / float(w) * 0.5)))
    small = rgb.resize((width, height), resample_filter("LANCZOS") if width < w else Image.Resampling.BOX)
    px = small.load()
    ramp = ASCII_RAMP[::-1] if invert else ASCII_RAMP
    n = len(ramp) - 1
    lines: List[str] = []
    for y in range(height):
        row = "".join(ramp[min(n, max(0, int(px[x, y] / 255.0 * n + 0.5)))] for x in range(width))
        lines.append(row.rstrip())
    return "\n".join(lines)


def checker(size: Tuple[int, int], step: int = 12, a: RGB = (38, 45, 70), b: RGB = (28, 34, 54)) -> Image.Image:
    w, h = max(1, size[0]), max(1, size[1])
    img = Image.new("RGB", (w, h), b)
    d = ImageDraw.Draw(img)
    for y in range(0, h, step):
        for x in range(0, w, step):
            if ((x // step) + (y // step)) % 2 == 0:
                d.rectangle([x, y, x + step - 1, y + step - 1], fill=a)
    return img


def to_rgb_preview(img: Image.Image, size: Tuple[int, int], *, smooth: bool = True) -> Image.Image:
    """Вписывает картинку в size, прозрачность кладёт на шахматку."""
    tw, th = max(1, size[0]), max(1, size[1])
    rgba = img.convert("RGBA")
    w, h = rgba.size
    k = min(tw / w, th / h)
    nw, nh = max(1, int(round(w * k))), max(1, int(round(h * k)))
    rs = Image.Resampling.LANCZOS if smooth else Image.Resampling.NEAREST
    scaled = rgba.resize((nw, nh), rs)
    bg = checker((nw, nh))
    bg.paste(scaled, (0, 0), scaled)
    # добавляем поле вокруг, чтобы картинка была по центру
    out = Image.new("RGB", (tw, th), (10, 13, 22))
    out.paste(bg, ((tw - nw) // 2, (th - nh) // 2))
    return out


def demo_pixel_art() -> Image.Image:
    """Небольшой процедурный пиксель-арт (закат над морем) для демонстрации сглаживания."""
    W, H = 36, 28
    img = Image.new("RGB", (W, H))
    px = img.load()

    sky_top = (26, 32, 92)
    sky_mid = (108, 62, 148)
    sky_low = (255, 138, 92)
    sky_hor = (255, 214, 120)

    def lerp3(a, b, t):
        return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))

    horizon = 19
    for y in range(horizon):
        t = y / (horizon - 1)
        if t < 0.55:
            c = lerp3(sky_top, sky_mid, t / 0.55)
        else:
            c = lerp3(sky_mid, sky_low, (t - 0.55) / 0.45)
        if y >= horizon - 3:
            c = lerp3(c, sky_hor, (y - (horizon - 4)) / 4.0)
        for x in range(W):
            px[x, y] = c

    # звёзды
    stars = [(3, 2), (8, 4), (14, 1), (20, 3), (27, 2), (32, 5), (11, 6), (24, 6), (30, 1), (5, 7)]
    for x, y in stars:
        px[x, y] = (232, 238, 255)

    # солнце (пиксельный круг)
    cx, cy, r = 25, 13, 4
    for y in range(cy - r, cy + r + 1):
        for x in range(cx - r, cx + r + 1):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 1:
                if 0 <= x < W and 0 <= y < horizon:
                    edge = (x - cx) ** 2 + (y - cy) ** 2 >= r * r - 2
                    px[x, y] = (255, 190, 96) if edge else (255, 236, 150)

    # дальние горы
    far_h = [8, 9, 11, 10, 12, 14, 13, 11, 10, 9, 10, 12, 13, 12, 10, 9, 8, 9, 10, 11, 10, 7, 6, 5, 4, 4, 4, 5, 6, 7, 8, 7, 8, 9, 8, 8]
    for x in range(W):
        top = horizon - far_h[x % len(far_h)]
        for y in range(max(0, top), horizon):
            c = (58, 42, 104)
            if y < top + 2:
                c = (196, 186, 232)   # снежные шапки
            px[x, y] = c

    # ближние горы
    near_h = [4, 5, 6, 7, 6, 5, 4, 5, 6, 5, 4, 3, 4, 5, 6, 7, 6, 5, 4, 3, 4, 5, 5, 4, 3, 4, 5, 4, 3, 4, 5, 4, 3, 4, 5, 4]
    for x in range(W):
        top = horizon - near_h[x % len(near_h)]
        for y in range(max(0, top), horizon):
            px[x, y] = (28, 24, 62)

    # море
    for y in range(horizon, H):
        t = (y - horizon) / max(1, (H - 1 - horizon))
        c = lerp3((64, 72, 146), (14, 20, 54), t)
        for x in range(W):
            px[x, y] = c
    # блик от солнца на воде
    glint = {20: (27, 28), 21: (25, 26), 22: (24, 26), 23: (24, 27), 24: (25, 27), 25: (24, 28), 26: (25, 27), 27: (26, 26)}
    for y, (x0, x1) in glint.items():
        for x in range(x0, x1 + 1):
            px[x, y] = (255, 176, 98) if (x + y) % 2 == 0 else (255, 224, 132)
    # линия горизонта
    for x in range(W):
        if px[x, horizon][0] < 200:
            px[x, horizon] = (255, 206, 128)

    return img.convert("RGBA")
