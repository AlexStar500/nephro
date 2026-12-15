#!/usr/bin/env python3
"""Декодер ASCL: изображение (PNG/BMP/...) -> текст .asc.

Модуль не зависит от tkinter, его можно использовать самому:

    import ascl_decode
    print(ascl_decode.image_to_ascl(Image.open("heart.png")))

Расчёт идёт потоково (iter_ascl), поэтому сетка 4096x4096 не съедает память
на промежуточный список пикселей - строки отдаются по одной.

Перед конвертацией проверяется размер оригинала: не больше MAX_SOURCE (2048)
по каждой оси, иначе ValueError. Проверку можно снять max_source=0, а
исходное число пикселей доступно как Prepared.src_pixels / Prepared.src_text().
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime
from typing import Callable, Dict, Iterator, List, Optional, Sequence, Tuple

from PIL import Image, ImageColor, ImageFilter

RGBA = Tuple[int, int, int, int]
CLEAR: RGBA = (0, 0, 0, 0)

MAX_CELLS = 4096          # максимум ячеек по каждой оси
MAX_BLOCK = 4096          # максимальный блок пикселей в одной ячейке
MAX_TYPE = 512            # предел компилятора для <type=NpxNpx>
MAX_SOURCE = 2048         # предел исходной картинки по каждой оси (0 = без проверки)
COALESCE_LIMIT = 4096     # дальше цвета сливаются перед построением палитры
BIG_CODE = 200_000        # с этого размера код лучше писать в файл, а не в окно


def thousands(n: int) -> str:
    """1234567 -> '1 234 567' (разряды через узкий пробел)."""
    return f"{int(n):,}".replace(",", "\u202f")

COLOR_STYLES = (
    "ascl",       # 1,0,0   - как в ТЗ: каналы через запятую (1 или 2 hex-цифры)
    "hex",        # FFFFFF / FFFFFF80
    "hash",       # #FFFFFF / #FFFFFF80
    "rgb",        # 255,255,255 / 255,255,255,80  (всегда по две цифры)
    "compact",    # A,0,B   (только когда все каналы < 16)
    "named",      # red, white, ... (не больше 24 разных цветов)
)
FORMATS = ("png", "bmp", "jpg", "jpeg", "gif", "tga", "webp", "ico", "ppm")
RESAMPLES = ("NEAREST", "BOX", "MEDIAN", "LANCZOS")

RS = getattr(Image, "Resampling", Image)


@dataclass
class Options:
    """Настройки обратной конвертации."""

    grid_mode: str = "auto"          # auto | cells | fit
    cell: int = 1                   # размер блока-пикселя для cells
    cols: int = 64                  # ширина сетки для fit (0 = без ужимания)
    resample: str = "BOX"           # NEAREST | BOX | MEDIAN | LANCZOS
    alpha_threshold: int = 8        # alpha < порога -> прозрачный пиксель
    form: str = "standart"          # standart | custom
    color_style: str = "ascl"
    max_colors: int = 32            # лимит палитры для custom
    pixel_x: int = 0                # <type> ; 0 = автоматически
    pixel_y: int = 0
    out_format: str = "png"         # <convert format=...>
    quality: int = 0                # <convert quality="90"> ; 0 = не писать
    out_name: str = ""              # <name="...">
    bg: str = ""                    # <bg=...>
    max_source: int = MAX_SOURCE    # предел исходника по каждой оси; 0 = без проверки
    header: bool = True             # комментарий-шапка
    comments: bool = True           # теги <type>/<form>/...
    notes: List[str] = field(default_factory=list)

    def normalized(self) -> "Options":
        o = Options(**{**self.__dict__, "notes": []})
        o.grid_mode = o.grid_mode if o.grid_mode in ("auto", "cells", "fit") else "auto"
        o.form = o.form if o.form in ("standart", "custom") else "standart"
        if o.color_style not in COLOR_STYLES:
            o.color_style = "ascl"
        if o.resample not in RESAMPLES:
            o.resample = "BOX"
        if o.out_format not in FORMATS:
            o.out_format = "png"
        o.cell = max(1, min(MAX_BLOCK, int(o.cell or 1)))
        o.cols = max(0, int(o.cols or 0))
        o.max_colors = max(2, min(255, int(o.max_colors or 2)))
        o.alpha_threshold = max(0, min(255, int(o.alpha_threshold)))
        o.pixel_x = max(0, int(o.pixel_x))
        o.pixel_y = max(0, int(o.pixel_y))
        o.quality = max(0, min(100, int(o.quality or 0)))
        o.max_source = max(0, int(o.max_source or 0))
        return o


@dataclass
class Prepared:
    """Картинка, приведённая к сетке ячеек (1 пиксель = 1 ячейка)."""

    image: Image.Image
    desc: str = ""
    auto_pixel: Tuple[int, int] = (1, 1)
    notes: List[str] = field(default_factory=list)
    src_size: Tuple[int, int] = (0, 0)

    @property
    def width(self) -> int:
        return self.image.width

    @property
    def height(self) -> int:
        return self.image.height

    @property
    def cells(self) -> int:
        return self.image.width * self.image.height

    @property
    def src_pixels(self) -> int:
        return max(0, self.src_size[0]) * max(0, self.src_size[1])

    def src_text(self) -> str:
        """Исходник человеческим текстом: 2048x1536, 3 145 728 пикселей."""
        w, h = self.src_size
        if w < 1 or h < 1:
            return "source is unknown"
        return f"{w}x{h}, {thousands(w * h)} pixels"


# --------------------------------------------------------------------------- #
#  сетка
# --------------------------------------------------------------------------- #
def detect_cell(img: Image.Image, max_block: int = MAX_BLOCK) -> int:
    """Ищет размер квадратного блока, из которого собрана картинка."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def min_run_h(y: int) -> int:
        best = w
        prev = px[0, y]
        n = 0
        for x in range(w):
            c = px[x, y]
            if c == prev:
                n += 1
            else:
                best = min(best, n)
                prev = c
                n = 1
        return min(best, n)

    def min_run_v(x: int) -> int:
        best = h
        prev = px[x, 0]
        n = 0
        for y in range(h):
            c = px[x, y]
            if c == prev:
                n += 1
            else:
                best = min(best, n)
                prev = c
                n = 1
        return min(best, n)

    step = max(1, max(w, h) // 96)
    n = min(min(min_run_h(y) for y in range(0, h, step)),
            min(min_run_v(x) for x in range(0, w, step)))
    if n < 2 or n > max_block or w % n or h % n:
        return 1
    return n


def _shrink(src: Image.Image, size: Tuple[int, int], name: str) -> Image.Image:
    if name == "MEDIAN":
        return src.resize(size, RS.NEAREST).filter(ImageFilter.MedianFilter(3))
    return src.resize(size, getattr(RS, name, RS.BOX))


def check_source(img: Image.Image, opts: Optional[Options] = None) -> Tuple[int, int]:
    """Проверяет размер исходника до конвертации. Возвращает (ширина, высота).

    Лимит — Options.max_source по каждой оси (по умолчанию 2048), 0 = без проверки.
    """
    o = (opts or Options()).normalized()
    w, h = img.size
    if w < 1 or h < 1:
        raise ValueError("empty image")
    if o.max_source and (w > o.max_source or h > o.max_source):
        raise ValueError(
            f"исходник {w}x{h} ({thousands(w * h)} пикселей) больше лимита "
            f"{o.max_source}x{o.max_source} ({thousands(o.max_source ** 2)} пикселей) - "
            f"уменьши картинку заранее или подними лимит "
            f"(max_source={max(w, h)})")
    return w, h


def prepare(img: Image.Image, opts: Optional[Options] = None) -> Prepared:
    """Картинка -> сетка ячеек (PIL Image, 1 пиксель = 1 ячейка)."""
    o = (opts or Options()).normalized()
    notes = o.notes = list(getattr(opts, "notes", []) or [])
    w, h = check_source(img, o)
    rgba = img.convert("RGBA")
    if w < 1 or h < 1:
        raise ValueError("empty image")

    mode, cell = o.grid_mode, o.cell
    if mode == "auto":
        cell = detect_cell(rgba, min(MAX_BLOCK, MAX_TYPE, max(1, min(w, h))))
        mode = "cells" if cell > 1 else "fit"
        notes.append(f"auto: cell {cell}px" if cell > 1 else "auto: cell 1px (image is not upscaled)")

    if mode == "cells":
        gw, gh = w // cell, h // cell
        if gw < 1 or gh < 1:
            notes.append(f"cell {cell}px is larger than the image {w}x{h} - using 1px")
            cell, gw, gh = 1, w, h
        elif w % cell or h % cell:
            notes.append(f"{w}x{h} is not divisible by {cell}x{cell} - right/bottom edge is cut off")
        # первый пиксель каждого блока: для честного пиксель-арта блоки однотонные
        small = rgba.resize((gw, gh), RS.NEAREST, box=(0, 0, gw * cell, gh * cell))
        desc = f"{gw}x{gh} cells, cell {cell}x{cell}px"
        auto_pixel = (cell, cell)
    else:
        if o.cols > 0:
            gw = max(1, min(o.cols, w, MAX_CELLS))
            if o.cols > MAX_CELLS:
                notes.append(f"grid width is capped at {MAX_CELLS} cells")
        else:
            gw = min(w, MAX_CELLS)
        gh = max(1, min(int(round(h * gw / w)), MAX_CELLS))
        if w > MAX_CELLS or h > MAX_CELLS:
            notes.append(f"image {w}x{h} is above {MAX_CELLS}x{MAX_CELLS} - edges are cut off")
        if (gw, gh) == (w, h):
            small = rgba.copy()
        else:
            small = _shrink(rgba.convert("RGBa"), (gw, gh), o.resample).convert("RGBA")
        desc = f"{gw}x{gh} cells, filter {o.resample}"
        auto_pixel = (1, 1)

    if o.alpha_threshold > 0:
        thr = o.alpha_threshold
        small.putalpha(small.getchannel("A").point(lambda v, t=thr: 0 if v < t else v))
    return Prepared(small, desc, auto_pixel, notes, (w, h))


# --------------------------------------------------------------------------- #
#  палитра
# --------------------------------------------------------------------------- #
def _box_range(box: Sequence[Tuple[RGBA, int]]) -> Tuple[int, int, int]:
    r0 = min(c[0][0] for c in box)
    r1 = max(c[0][0] for c in box)
    g0 = min(c[0][1] for c in box)
    g1 = max(c[0][1] for c in box)
    b0 = min(c[0][2] for c in box)
    b1 = max(c[0][2] for c in box)
    return (r1 - r0, g1 - g0, b1 - b0)


def _axis(rng: Tuple[int, int, int]) -> int:
    m = max(rng)
    return 0 if m == rng[0] else (1 if m == rng[1] else 2)


def _split(box: Sequence[Tuple[RGBA, int]], axis: int) -> List[List[Tuple[RGBA, int]]]:
    items = sorted(box, key=lambda ic: ic[0][axis])
    half = sum(ic[1] for ic in items) / 2
    acc = 0
    cut = 1
    for i, (_, n) in enumerate(items):
        acc += n
        if acc >= half:
            cut = max(1, min(i + 1, len(items) - 1))
            break
    return [list(items[:cut]), list(items[cut:])]


def _average(box: Sequence[Tuple[RGBA, int]]) -> RGBA:
    total = sum(n for _, n in box) or 1
    acc = [0, 0, 0, 0]
    for c, n in box:
        for i in range(4):
            acc[i] += c[i] * n
    return (acc[0] // total, acc[1] // total, acc[2] // total, acc[3] // total)


def median_cut(counts: Dict[RGBA, int], k: int) -> List[RGBA]:
    """Медианное разбиение по взвешенным цветам -> <= k цветов."""
    boxes: List[List[Tuple[RGBA, int]]] = [[(c, n) for c, n in counts.items()]]
    while len(boxes) < k:
        boxes.sort(key=lambda b: (-sum(_box_range(b)), -len(b)))
        target = next((b for b in boxes if len(b) > 1 and sum(_box_range(b)) > 0), None)
        if target is None:
            break
        rng = _box_range(target)
        boxes.remove(target)
        boxes.extend(_split(target, _axis(rng)))
    return [_average(b) for b in boxes]


def _coalesce(counts: Dict[RGBA, int], cap: int) -> Dict[RGBA, int]:
    """Сливает редкие цвета, если их слишком много (большие фотографии)."""
    if len(counts) <= cap:
        return counts
    step = 2
    merged: Dict[RGBA, int] = {}
    while True:
        merged = {}
        for c, n in counts.items():
            k = (c[0] // step, c[1] // step, c[2] // step, c[3] // step)
            merged[k] = merged.get(k, 0) + n
        if len(merged) <= cap or step >= 128:
            return merged
        step *= 2


def _dist(a: RGBA, b: RGBA) -> int:
    dr, dg, db = a[0] - b[0], a[1] - b[1], a[2] - b[2]
    da = (a[3] - b[3]) * 3
    return dr * dr * 2 + dg * dg * 4 + db * db * 3 + da * da


def color_counts(img: Image.Image) -> Dict[RGBA, int]:
    """Сколько раз встречается каждый непрозрачный цвет."""
    return {c: n for c, n in Counter(img.getdata()).items() if c[3] != 0}


def distinct_colors(img: Image.Image, limit: int = 24) -> int:
    seen = set()
    for c in img.getdata():
        if c[3] != 0:
            seen.add(c)
            if len(seen) > limit:
                return len(seen)
    return len(seen)


class PaletteLookup(dict):
    """цвет -> индекс палитры.

    Точный поиск идёт для первых COALESCE_LIMIT цветов, остальные ищутся по
    кэшу корзин 16x16x16 - на больших фотографиях это в разы быстрее.
    """

    def __init__(self, palette: Sequence[RGBA], base: Optional[Dict[RGBA, int]] = None) -> None:
        super().__init__(base or {})
        self.palette = list(palette)
        self._buckets: Dict[Tuple[int, int, int, int], int] = {}

    def __missing__(self, key: RGBA) -> int:
        b = (key[0] >> 4, key[1] >> 4, key[2] >> 4, key[3] >> 6)
        idx = self._buckets.get(b)
        if idx is None:
            idx = min(range(len(self.palette)), key=lambda i: _dist(key, self.palette[i])) + 1
            self._buckets[b] = idx
        return idx


def build_palette(
    img: Image.Image,
    max_colors: int,
    notes: Optional[List[str]] = None,
) -> Tuple[List[RGBA], Dict[RGBA, int]]:
    """Палитра (индексы с 1) и отображение цвет -> индекс."""
    counts = color_counts(img)
    if not counts:
        return [], {}
    raw = len(counts)
    counts = _coalesce(counts, COALESCE_LIMIT)
    if raw > COALESCE_LIMIT and notes is not None:
        notes.append(f"{raw} distinct colors - palette was reduced before matching")
    k = max(2, min(255, int(max_colors)))
    colors = median_cut(counts, k) if len(counts) > k else sorted(counts, key=lambda c: (-counts[c], c))
    mapping = {c: min(range(len(colors)), key=lambda i: _dist(c, colors[i])) + 1 for c in counts}
    return colors, PaletteLookup(colors, mapping)


# --------------------------------------------------------------------------- #
#  токены
# --------------------------------------------------------------------------- #
NAMED = sorted(ImageColor.colormap)
NAME_CACHE: Dict[RGBA, str] = {}


def named_color(c: RGBA) -> str:
    hit = NAME_CACHE.get(c)
    if hit is None:
        hit = min(NAMED, key=lambda n: _dist(c, ImageColor.getrgb(n) + (255,)))
        NAME_CACHE[c] = hit
    return hit


def hex_color(c: RGBA, prefix: str = "") -> str:
    r, g, b, a = c
    s = f"{r:02X}{g:02X}{b:02X}" + (f"{a:02X}" if a < 255 else "")
    return prefix + s


def _byte(v: int) -> str:
    """Одна цифра если < 16 (как в ТЗ: 1,0,0), иначе две (12,15,10)."""
    return f"{v:X}" if v < 16 else f"{v:02X}"


def cell_token(c: RGBA, style: str) -> str:
    r, g, b, a = c
    if a == 0:
        return "."
    if style == "ascl":
        parts = [_byte(r), _byte(g), _byte(b)]
        if a < 255:
            parts.append(_byte(a))
        return ",".join(parts)
    if style == "rgb":
        return f"{r:02X},{g:02X},{b:02X}" + (f",{a:02X}" if a < 255 else "")
    if style == "named":
        return named_color((r, g, b, 255)) if a == 255 else hex_color(c)
    if style == "compact" and max(r, g, b, a) < 16:
        return f"{r:X},{g:X},{b:X}" + (f",{a:X}" if a < 255 else "")
    return hex_color(c, "#" if style == "hash" else "")


# --------------------------------------------------------------------------- #
#  сборка .asc
# --------------------------------------------------------------------------- #
def header_lines(
    prep: Prepared,
    opts: Options,
    source: str = "",
    palette: Optional[Sequence[RGBA]] = None,
) -> Iterator[str]:
    o = opts
    px = max(1, min(MAX_TYPE, o.pixel_x or prep.auto_pixel[0]))
    py = max(1, min(MAX_TYPE, o.pixel_y or prep.auto_pixel[1]))
    for name, want, got in (("x", o.pixel_x or prep.auto_pixel[0], px),
                            ("y", o.pixel_y or prep.auto_pixel[1], py)):
        if want > MAX_TYPE:
            prep.notes.append(f"<type> {want}px on {name} is above {MAX_TYPE}px - capped by the compiler")
    yield ""
    if o.header:
        yield f"// ASCL Studio - reverse conversion from {source or 'an image'}"
        yield f"// {prep.desc} | form: {o.form} | {datetime.now():%Y-%m-%d %H:%M}"
        if prep.src_size[0]:
            yield f"// source {prep.src_size[0]}x{prep.src_size[1]} = " \
                   f"{thousands(prep.src_pixels)} pixels"
        for note in prep.notes:
            yield f"// ! {note}"
        yield ""
    if o.comments:
        yield f"<type={max(1, px)}px{max(1, py)}px>"
        yield f"<form={o.form}>"
        bg = o.bg.strip().lstrip("#")
        if bg:
            yield f"<bg={bg}>"
        if palette is not None:
            yield "<palette>"
            for i, c in enumerate(palette, 1):
                yield f"  {i} = {hex_color(c, '#')}"
            yield "</palette>"
    yield "<img"


def footer_lines(opts: Options) -> Iterator[str]:
    """Порядок как в ТЗ: сначала <type>, <form>, картинка, в конце <convert>."""
    yield ">"
    if opts.comments:
        attrs = f'format="{opts.out_format}"'
        if 1 <= opts.quality <= 100:
            attrs += f' quality="{opts.quality}"'
        yield f"<convert {attrs}>"
        if opts.out_name.strip():
            yield f'<name="{opts.out_name.strip()}">'


def iter_ascl(
    prep: Prepared,
    opts: Optional[Options] = None,
    source: str = "",
    progress: Optional[Callable[[int, int], None]] = None,
) -> Iterator[str]:
    """Отдаёт текст .asc построчно - память не растёт от размера сетки."""
    o = (opts or Options()).normalized()
    style = o.color_style
    palette: List[RGBA] = []
    mapping: Optional[Dict[RGBA, int]] = None

    if o.form == "custom":
        palette, mapping = build_palette(prep.image, o.max_colors, prep.notes)
    elif style == "named":
        n = distinct_colors(prep.image, 24)
        if n > 24:
            style = "hex"
            prep.notes.append(f"named colors: {n}+ distinct colors (max 24) - switched to hex")

    yield from header_lines(prep, o, source, palette if o.form == "custom" else None)
    px = prep.image.load()
    for y in range(prep.height):
        cells = []
        for x in range(prep.width):
            c = px[x, y]
            if c[3] == 0:
                cells.append(".")
            elif mapping is not None:
                cells.append(str(mapping[c]))
            else:
                cells.append(cell_token(c, style))
        yield " " + " ".join(cells)
        if progress and (y & 63) == 0:
            progress(y, prep.height)
    if progress:
        progress(prep.height, prep.height)
    yield from footer_lines(o)


def image_to_ascl(
    img: Image.Image,
    opts: Optional[Options] = None,
    source: str = "",
) -> str:
    """Главная функция: PIL-картинка -> текст ASCL."""
    o = (opts or Options()).normalized()
    prep = prepare(img, o)
    return "".join(line + "\n" for line in iter_ascl(prep, o, source))


def estimate_bytes(prep: Prepared, opts: Options) -> int:
    """Грубая оценка размера кода - чтобы предупредить заранее."""
    per_cell = 4 if opts.form == "custom" else (8 if opts.color_style == "ascl" else 7)
    return prep.cells * (per_cell + 1) + 512
