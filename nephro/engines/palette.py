"""Цвет и палитры: конвертация форматов, гармонии, палитра из картинки, контраст."""
from __future__ import annotations

import colorsys
import re
from typing import List, Sequence, Tuple

from PIL import Image, ImageColor

RGB = Tuple[int, int, int]


def clamp(v: float, lo: int = 0, hi: int = 255) -> int:
    return max(lo, min(hi, int(round(v))))


def parse_color(text: str) -> RGB:
    """'#8b5cf6', '8b5cf6', 'rgb(139, 92, 246)', 'skyblue' -> (r, g, b)."""
    s = (text or "").strip()
    if not s:
        raise ValueError("пустой цвет")
    m = re.fullmatch(r"rgba?\(\s*([^)]*)\)", s, re.I)
    if m:
        parts = [p.strip() for p in m.group(1).replace("/", ",").split(",") if p.strip()]
        if len(parts) >= 3:
            return clamp(float(parts[0])), clamp(float(parts[1])), clamp(float(parts[2]))
    if not s.startswith("#"):
        if re.fullmatch(r"[0-9a-fA-F]{3}|[0-9a-fA-F]{6}", s):
            s = "#" + s
    try:
        rgb = ImageColor.getrgb(s)
    except ValueError:
        raise ValueError(f"не понимаю цвет: {text!r}")
    return rgb[0], rgb[1], rgb[2]


def normalize_hex(text: str) -> str:
    r, g, b = parse_color(text)
    return f"#{r:02X}{g:02X}{b:02X}"


def rgb_to_hex(rgb: Sequence[int], with_hash: bool = True) -> str:
    r, g, b = (clamp(v) for v in rgb[:3])
    return f"{'#' if with_hash else ''}{r:02X}{g:02X}{b:02X}"


def rgb_to_hsl(rgb: Sequence[int]) -> Tuple[int, int, int]:
    r, g, b = (max(0.0, min(1.0, v / 255.0)) for v in rgb[:3])
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    return int(round(h * 360)) % 360, int(round(s * 100)), int(round(l * 100))


def hsl_to_rgb(h: float, s: float, l: float) -> RGB:
    """h 0..360, s/l 0..100."""
    r, g, b = colorsys.hls_to_rgb((h % 360) / 360.0, max(0, min(1, l / 100.0)), max(0, min(1, s / 100.0)))
    return clamp(r * 255), clamp(g * 255), clamp(b * 255)


def rgb_to_hsv(rgb: Sequence[int]) -> Tuple[int, int, int]:
    r, g, b = (max(0.0, min(1.0, v / 255.0)) for v in rgb[:3])
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    return int(round(h * 360)) % 360, int(round(s * 100)), int(round(v * 100))


def hsv_to_rgb(h: float, s: float, v: float) -> RGB:
    r, g, b = colorsys.hsv_to_rgb((h % 360) / 360.0, max(0, min(1, s / 100.0)), max(0, min(1, v / 100.0)))
    return clamp(r * 255), clamp(g * 255), clamp(b * 255)


def relative_luminance(rgb: Sequence[int]) -> float:
    def lin(c: float) -> float:
        c = c / 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb[:3]
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def contrast_ratio(c1: Sequence[int], c2: Sequence[int]) -> float:
    l1, l2 = relative_luminance(c1), relative_luminance(c2)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def readable_text_color(bg: Sequence[int]) -> str:
    """Тёмный или белый текст поверх указанного фона."""
    return "#0B0F1A" if relative_luminance(bg) > 0.36 else "#FFFFFF"


def blend(c1: Sequence[int], c2: Sequence[int], t: float) -> RGB:
    t = max(0.0, min(1.0, t))
    return tuple(clamp(a + (b - a) * t) for a, b in zip(c1[:3], c2[:3]))  # type: ignore[return-value]


def harmony(color: str, scheme: str = "complementary") -> List[str]:
    """Гармоничные палитры из базового цвета. Возвращает список HEX."""
    rgb = parse_color(color)
    h, s, l = rgb_to_hsl(rgb)
    scheme = (scheme or "complementary").lower()
    if scheme in ("complementary", "comp"):
        angles = [(0, 0), (180, 0), (180, -14), (0, 16), (0, -16)]
    elif scheme in ("analogous", "analog"):
        angles = [(-30, 0), (0, 0), (30, 0), (60, 0), (-60, 0)]
    elif scheme in ("triadic", "triad"):
        angles = [(0, 0), (120, 0), (240, 0), (120, 12), (240, -12)]
    elif scheme in ("split", "split-complementary"):
        angles = [(0, 0), (150, 0), (210, 0), (150, 12), (210, -12)]
    elif scheme in ("tetradic", "square"):
        angles = [(0, 0), (90, 0), (180, 0), (270, 0), (0, 18)]
    elif scheme in ("mono", "monochrome"):
        angles = [(0, -24), (0, -12), (0, 0), (0, 12), (0, 24)]
    elif scheme in ("warm", "sunset"):
        angles = [(0, 0), (24, 8), (48, 4), (-20, 10), (-42, 0)]
    elif scheme in ("cool", "ocean"):
        angles = [(0, 0), (180, 8), (205, -4), (225, 10), (250, 0)]
    else:
        angles = [(0, 0), (180, 0)]
    out: List[str] = []
    for dh, dl in angles:
        out.append(rgb_to_hex(hsl_to_rgb(h + dh, s, max(6, min(94, l + dl)))))
    return out


HARMONY_SCHEMES: List[Tuple[str, str]] = [
    ("complementary", "Комплементарная"),
    ("analogous", "Аналоговая"),
    ("triadic", "Триада"),
    ("split", "Раздельно-комплементарная"),
    ("tetradic", "Тетрада / квадрат"),
    ("mono", "Монохромная"),
    ("warm", "Тёплая"),
    ("cool", "Холодная"),
]


def _palette_from_rgb(rgb: Image.Image, colors: int) -> List[str]:
    q = rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    used = sorted(q.getcolors(maxcolors=colors * 4) or [], reverse=True)
    pal = q.getpalette() or []
    out: List[str] = []
    for _count, idx in used:
        r, g, b = pal[idx * 3: idx * 3 + 3]
        hexv = rgb_to_hex((r, g, b))
        if hexv not in out:
            out.append(hexv)
    return out[:colors]


def extract_palette(img: Image.Image, colors: int = 8) -> List[str]:
    """Достаёт доминирующую палитру из картинки (median cut), сортирует по частоте."""
    colors = max(2, min(64, int(colors)))
    rgba = img.convert("RGBA")
    opaque_rgb = None
    if rgba.getextrema()[3][0] < 255:
        # прозрачные пиксели не должны попадать в палитру
        try:
            import numpy as np
            arr = np.asarray(rgba)
            opaque = arr[arr[..., 3] > 16]
            if len(opaque) >= colors:
                flat = opaque[:, :3].reshape(1, -1, 3).astype("uint8")
                opaque_rgb = Image.fromarray(flat, "RGB")
        except Exception:  # noqa: BLE001 — без numpy просто композит на фон
            opaque_rgb = None
    if opaque_rgb is None:
        opaque_rgb = Image.alpha_composite(
            Image.new("RGBA", rgba.size, (18, 20, 30, 255)), rgba
        ).convert("RGB")
    return _palette_from_rgb(opaque_rgb, colors)
