#!/usr/bin/env python3
"""ASCL (A Script Capture Language) compiler: .asc -> .png and other raster formats.

Usage:
    python ascl.py picture.asc
    python ascl.py picture.asc -o out.png --scale 8
    cat picture.asc | python ascl.py - -o out.png
"""
from __future__ import annotations

import argparse
import os
import re
import sys
from typing import Dict, List, Optional, Tuple

try:
    from PIL import Image, ImageColor
except ImportError:
    sys.stderr.write("ASCL: Pillow is required -> pip install pillow\n")
    raise SystemExit(2)

RGBA = Tuple[int, int, int, int]
CLEAR: RGBA = (0, 0, 0, 0)
WHITE: RGBA = (255, 255, 255, 255)
NEAREST = getattr(getattr(Image, "Resampling", Image), "NEAREST")

TAG_RE = re.compile(r"<([^<>]*)>")
ROWSEP_RE = re.compile(r"[;|]+")
SPACE_RE = re.compile(r"\s+")
NAME_RE = re.compile(r"\s*(/?)\s*([A-Za-z_][\w-]*)")
HEX_RE = re.compile(r"^[0-9a-fA-F]+$")
COMMENT_RE = re.compile(r"/\*.*?\*/|//[^\n]*", re.S)
ATTR_RE = re.compile(r"([A-Za-z_][\w-]*)\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s,]+)")
PALETTE_ENTRY_RE = re.compile(r"(\d+)\s*[=:]\s*([^\s;|]+)")

TRANSPARENT_TOKENS = {"-", ".", "_", "x", "none", "null", "nil", "transparent", "trnsp"}
STANDARD_ALIASES = {"standard", "standart", "std", "s", "normal", "hex", "rgb"}
CUSTOM_ALIASES = {"custom", "c", "indexed", "palette", "idx", "p"}

FORMATS: Dict[str, Tuple[str, str]] = {
    "png": ("PNG", ".png"),
    "bmp": ("BMP", ".bmp"),
    "jpg": ("JPEG", ".jpg"),
    "jpeg": ("JPEG", ".jpg"),
    "gif": ("GIF", ".gif"),
    "tga": ("TGA", ".tga"),
    "webp": ("WEBP", ".webp"),
    "ico": ("ICO", ".ico"),
    "ppm": ("PPM", ".ppm"),
}
ALPHA_FORMATS = {"PNG", "TGA", "WEBP", "PPM", "ICO"}
ASCII_RAMP = "@%#*+=-:. "

EPILOG = """\
примеры:
  python ascl.py logo.asc                    -> logo.png
  python ascl.py logo.asc -o logo@8.png -s 8  -> 8-кратное увеличение
  python ascl.py logo.asc -f webp             -> logo.webp
  python ascl.py logo.asc --ascii             -> превью в консоли
  python ascl.py icon.asc -p my_palette.txt   -> внешняя палитра
"""


class AsclError(Exception):
    pass


def line_at(text: str, index: int) -> int:
    return text.count("\n", 0, index) + 1


def is_transparent(token: str) -> bool:
    return token.strip().lower() in TRANSPARENT_TOKENS


def parse_hex_color(token: str) -> Optional[RGBA]:
    s = token.strip()
    if s.startswith("#"):
        s = s[1:]
    if not s or not HEX_RE.match(s):
        return None
    if len(s) in (3, 4):
        r, g, b = int(s[0] * 2, 16), int(s[1] * 2, 16), int(s[2] * 2, 16)
        a = int(s[3] * 2, 16) if len(s) == 4 else 255
    elif len(s) in (6, 8):
        r, g, b = int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)
        a = int(s[6:8], 16) if len(s) == 8 else 255
    else:
        return None
    return (r, g, b, a)


def nibble(token: str) -> Optional[int]:
    s = token.strip()
    if not s or len(s) > 2 or not HEX_RE.match(s):
        return None
    return int(s, 16)


def parse_color(token: str) -> RGBA:
    t = token.strip().strip("\"'")
    if not t:
        raise AsclError("empty color")
    if is_transparent(t):
        return CLEAR
    h = parse_hex_color(t)
    if h is not None and len(t.lstrip("#")) in (3, 4, 6, 8):
        return h
    v = nibble(t)
    if v is not None:
        return (v, v, v, 255)
    try:
        rgb = ImageColor.getrgb(t)
    except ValueError:
        raise AsclError(f"unknown color {t!r}")
    if len(rgb) == 4:
        return (rgb[0], rgb[1], rgb[2], rgb[3])
    return (rgb[0], rgb[1], rgb[2], 255)


def parse_color_field(text: str) -> RGBA:
    parts = [p for p in text.split(",") if p.strip()]
    if len(parts) == 1:
        return parse_color(parts[0])
    if len(parts) in (3, 4):
        vals: List[int] = []
        for p in parts:
            if is_transparent(p):
                vals.append(0)
                continue
            v = nibble(p)
            if v is None and p.strip().isdigit():
                v = min(int(p.strip()), 255)
            if v is None:
                return parse_color(",".join(parts))
            vals.append(v)
        if len(vals) == 3:
            vals.append(255)
        return (vals[0], vals[1], vals[2], vals[3])
    return parse_color(text)


def parse_attrs(text: str) -> Dict[str, str]:
    return {k.lower(): v.strip().strip("\"'") for k, v in ATTR_RE.findall(text)}


def split_line(line: str, ln: int = 0) -> List[List[str]]:
    cells: List[List[str]] = []
    for group in SPACE_RE.split(line.strip()):
        if not group:
            continue
        comps = [c for c in group.split(",") if c.strip() != ""]
        if len(comps) == 1 or len(comps) in (3, 4):
            cells.append(comps)
        elif len(comps) % 3 == 0:
            for i in range(0, len(comps), 3):
                cells.append(comps[i:i + 3])
        elif len(comps) % 4 == 0:
            for i in range(0, len(comps), 4):
                cells.append(comps[i:i + 4])
        else:
            raise AsclError(f"{at(ln)}could not parse pixel {group!r} (expected 1, 3 or 4 values)")
    return cells


class Doc:
    def __init__(self) -> None:
        self.pixel: Tuple[int, int] = (1, 1)
        self.form: str = "standard"
        self.size: Optional[Tuple[int, int]] = None
        self.bg: RGBA = CLEAR
        self.palette: Dict[int, RGBA] = {}
        self.has_palette = False
        self.rows: List[List[RGBA]] = []
        self.out_format: str = "png"
        self.out_name: Optional[str] = None
        self.quality: Optional[int] = None
        self.warnings: List[str] = []


def cell_standard(comps: List[str], ln: int) -> RGBA:
    if len(comps) == 1:
        t = comps[0]
        if is_transparent(t):
            return CLEAR
        h = parse_hex_color(t)
        if h is not None and len(t.lstrip("#")) in (3, 4, 6, 8):
            return h
        v = nibble(t)
        if v is not None:
            return (v, v, v, 255)
        return parse_color(t)
    if len(comps) not in (3, 4):
        raise AsclError(f"line {ln}: a pixel must contain 1, 3 or 4 values, not {len(comps)}")
    vals: List[int] = []
    for t in comps:
        if is_transparent(t):
            vals.append(0)
            continue
        v = nibble(t)
        if v is None:
            raise AsclError(f"line {ln}: {t!r} is not a hex value in 00..FF")
        vals.append(v)
    if len(vals) == 3:
        vals.append(255)
    return (vals[0], vals[1], vals[2], vals[3])


def custom_token(token: str, doc: Doc, ln: int) -> RGBA:
    t = token.strip()
    if is_transparent(t):
        return CLEAR
    if t.isdigit():
        n = int(t)
        if doc.has_palette:
            if n not in doc.palette:
                raise AsclError(f"line {ln}: index {n} is missing from the palette")
            return doc.palette[n]
        return (min(n, 255),) * 3 + (255,)
    return parse_color(t)


def cell_custom(comps: List[str], doc: Doc, ln: int) -> RGBA:
    if len(comps) == 1:
        return custom_token(comps[0], doc, ln)
    if len(comps) not in (3, 4):
        raise AsclError(f"line {ln}: a pixel must contain 1, 3 or 4 values, not {len(comps)}")
    parts = [custom_token(c, doc, ln) for c in comps]
    if any(p[3] == 0 for p in parts):
        return CLEAR
    if len(parts) == 4:
        return (parts[0][0], parts[1][0], parts[2][0], parts[3][3])
    return (
        sum(p[0] for p in parts) // 3,
        sum(p[1] for p in parts) // 3,
        sum(p[2] for p in parts) // 3,
        255,
    )


def parse_rows(pieces: List[Tuple[str, int]], doc: Doc) -> List[List[RGBA]]:
    rows: List[List[RGBA]] = []
    for text, start_line in pieces:
        for offset, chunk in enumerate(text.split("\n")):
            ln = start_line + offset
            for part in ROWSEP_RE.split(chunk):
                if not part.strip():
                    continue
                cells = split_line(part, ln)
                if doc.form == "custom":
                    rows.append([cell_custom(c, doc, ln) for c in cells])
                else:
                    rows.append([cell_standard(c, ln) for c in cells])
    return rows


def at(ln: int) -> str:
    return f"line {ln}: " if ln > 0 else ""


def parse_palette(body: str, ln: int) -> Dict[int, RGBA]:
    out: Dict[int, RGBA] = {}
    for m in PALETTE_ENTRY_RE.finditer(body):
        out[int(m.group(1))] = parse_color_field(m.group(2))
    if not out:
        raise AsclError(f"{at(ln)}the palette must contain entries like 1=#FF0000")
    for ch in PALETTE_ENTRY_RE.sub(" ", body):
        if ch not in " \t\r\n;|":
            raise AsclError(f"{at(ln)}cannot read palette entry ({ch!r}), expected 1=#FF0000")
    return out


def parse_number_pair(rest: str, tag: str, ln: int) -> Tuple[int, int]:
    nums = re.findall(r"\d+", rest)
    if len(nums) == 1:
        w = h = int(nums[0])
    elif len(nums) >= 2:
        w, h = int(nums[0]), int(nums[1])
    else:
        raise AsclError(f"line {ln}: <{tag}=...> expects numbers, got {rest!r}")
    if w < 1 or h < 1:
        raise AsclError(f"line {ln}: <{tag}> must be >= 1")
    return w, h


def apply_tag(doc: Doc, name: str, rest: str, ln: int) -> None:
    if name in ("type", "scale", "zoom", "size"):
        if name == "size":
            doc.size = parse_number_pair(rest, name, ln)
            return
        cleaned = rest.replace(" ", "").lower()
        if cleaned in ("auto", "none", "1px1px"):
            doc.pixel = (1, 1)
            return
        w, h = parse_number_pair(rest, name, ln)
        if w > 512 or h > 512:
            raise AsclError(f"line {ln}: pixel size {w}x{h} is too large")
        doc.pixel = (w, h)
        return
    if name == "form":
        v = rest.strip().strip("\"'").lower()
        if v in STANDARD_ALIASES:
            doc.form = "standard"
        elif v in CUSTOM_ALIASES:
            doc.form = "custom"
        else:
            raise AsclError(f"line {ln}: unknown form {rest!r} (standart or custom)")
        return
    if name in ("bg", "background"):
        doc.bg = parse_color_field(rest)
        return
    if name in ("palette", "pal"):
        doc.palette = parse_palette(rest, ln)
        doc.palette.setdefault(0, CLEAR)
        doc.has_palette = True
        return
    if name in ("name", "output", "out"):
        doc.out_name = rest.strip().strip("\"'")
        return
    if name == "convert":
        attrs = parse_attrs(rest)
        fmt = attrs.get("format", attrs.get("to", attrs.get("ext", "")))
        if fmt:
            doc.out_format = fmt.lower().lstrip(".")
            if doc.out_format not in FORMATS:
                raise AsclError(f"line {ln}: format {fmt!r} is not supported ({', '.join(sorted(FORMATS))})")
        for key in ("name", "out", "file", "path"):
            if key in attrs:
                doc.out_name = attrs[key]
        if "quality" in attrs:
            try:
                doc.quality = int(attrs["quality"])
            except ValueError:
                raise AsclError(f"line {ln}: quality must be a number")
        return
    raise AsclError(f"line {ln}: unknown tag <{name}>")


def parse(text: str, base_palette: Optional[Dict[int, RGBA]] = None) -> Doc:
    text = COMMENT_RE.sub(" ", text.lstrip("\ufeff"))
    doc = Doc()
    if base_palette:
        # Внешняя палитра (-p) обязана попасть в doc ДО разбора строк:
        # parse_rows() резолвит индексы в RGBA на ходу, опираясь на
        # doc.has_palette. Если подставить её позже, индексы молча
        # превратятся в серый (N, N, N) - без единой ошибки.
        doc.palette.update(base_palette)
        doc.palette.setdefault(0, CLEAR)
        doc.has_palette = True
    pending: List[Tuple[str, int]] = []
    container: Optional[str] = None
    container_line = 0
    container_buf: List[Tuple[str, int]] = []
    saw_img = False
    pos = 0

    def flush() -> None:
        if pending:
            doc.rows.extend(parse_rows(pending, doc))
            pending.clear()

    for m in TAG_RE.finditer(text):
        chunk = text[pos:m.start()]
        if chunk.strip():
            piece = (chunk, line_at(text, pos))
            if container is not None:
                container_buf.append(piece)
            elif saw_img:
                pending.append(piece)
            else:
                raise AsclError(f"line {piece[1]}: text outside of tags, expected <img ...>")
        pos = m.end()
        ln = line_at(text, m.start())
        body = m.group(1)
        if not body.strip():
            raise AsclError(f"line {ln}: empty tag <>")
        head = NAME_RE.match(body)
        if not head:
            raise AsclError(f"line {ln}: a tag must start with a name, e.g. <type=4px4px>")
        closing = head.group(1) == "/"
        name = head.group(2).lower()
        off = head.end()
        while off < len(body) and body[off] in " \t":
            off += 1
        if off < len(body) and body[off] == "=":
            off += 1
            while off < len(body) and body[off] in " \t":
                off += 1
        rest = body[off:]
        rest_line = line_at(text, m.start() + off)
        if closing:
            if name == "img":
                flush()
            elif name == (container or ""):
                apply_tag(doc, container, "\n".join(t for t, _ in container_buf), ln)
                container = None
                container_buf = []
            continue
        if name in ("palette", "pal") and not rest.strip():
            if container is not None:
                raise AsclError(f"line {ln}: <{container}> is not closed")
            container = name
            container_line = ln
            container_buf = []
            continue
        if container is not None:
            raise AsclError(f"line {container_line}: <{container}> is not closed by </{container}>")
        if name == "img":
            saw_img = True
            if rest.strip():
                pending.append((rest, rest_line))
            continue
        flush()
        apply_tag(doc, name, rest.strip(), ln)
    if container is not None:
        raise AsclError(f"line {container_line}: tag <{container}> is not closed by </{container}>")
    flush()
    if not doc.rows:
        raise AsclError("the file has no pixels at all (an <img ...> tag is required)")
    return doc


def build_grid(doc: Doc) -> List[List[RGBA]]:
    max_w = max(len(r) for r in doc.rows)
    if doc.size:
        width, height = doc.size
        if max_w > width or len(doc.rows) > height:
            doc.warnings.append(
                f"данные {max_w}x{len(doc.rows)} не помещаются в <size={width}x{height}>, лишнее обрезано"
            )
    else:
        width, height = max_w, len(doc.rows)
    grid: List[List[RGBA]] = [[doc.bg] * width for _ in range(height)]
    for y, row in enumerate(doc.rows[:height]):
        for x in range(min(len(row), width)):
            grid[y][x] = row[x]
    return grid


def render(doc: Doc, grid: List[List[RGBA]]) -> Image.Image:
    height = len(grid)
    width = len(grid[0])
    img = Image.new("RGBA", (width, height))
    px = img.load()
    for y in range(height):
        for x in range(width):
            px[x, y] = grid[y][x]
    sx, sy = doc.pixel
    if sx != 1 or sy != 1:
        img = img.resize((width * sx, height * sy), NEAREST)
    return img


def save_image(img: Image.Image, doc: Doc, path: Optional[str], out_format: str) -> Tuple[Optional[str], str]:
    if out_format not in FORMATS:
        raise AsclError(f"format {out_format!r} is not supported ({', '.join(sorted(FORMATS))})")
    pil_fmt, ext = FORMATS[out_format]
    target = path
    if target is None:
        if doc.out_name:
            target = doc.out_name
            if not os.path.splitext(target)[1]:
                target += ext
        else:
            raise AsclError("no output file given")
    elif target != "-" and not os.path.splitext(target)[1]:
        target += ext
    if pil_fmt in ALPHA_FORMATS:
        if img.mode == "RGBA" and img.getextrema()[3][0] == 255:
            img = img.convert("RGB")
    else:
        matte = doc.bg if doc.bg[3] == 255 else WHITE
        img = Image.alpha_composite(Image.new("RGBA", img.size, matte), img).convert("RGB")
        if pil_fmt == "GIF":
            img = img.convert("P", palette=Image.ADAPTIVE, colors=255)
    folder = os.path.dirname(os.path.abspath(target))
    if folder:
        os.makedirs(folder, exist_ok=True)
    if target == "-":
        img.save(sys.stdout.buffer, pil_fmt, **save_options(pil_fmt, doc))
        return None, pil_fmt
    img.save(target, pil_fmt, **save_options(pil_fmt, doc))
    return target, pil_fmt


def save_options(pil_fmt: str, doc: Doc) -> Dict[str, int]:
    if pil_fmt in ("JPEG", "WEBP"):
        q = doc.quality if doc.quality is not None else 95
        return {"quality": max(1, min(100, q))}
    if pil_fmt == "PNG":
        return {"optimize": True}
    return {}


def ascii_preview(grid: List[List[RGBA]]) -> str:
    lines = []
    for row in grid:
        out = []
        for r, g, b, a in row:
            if a == 0:
                out.append(" ")
                continue
            luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255
            out.append(ASCII_RAMP[min(9, int(luma * 10))])
        lines.append("".join(out).rstrip())
    return "\n".join(lines)


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(
        prog="ascl.py",
        description="ASCL compiler: .asc -> .png (and other formats)",
        epilog=EPILOG,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    ap.add_argument("source", nargs="?", help="an .asc file, or - for stdin")
    ap.add_argument("-o", "--output", help="output file (defaults to <name>.<format>)")
    ap.add_argument("-f", "--format", help="override the format from <convert>")
    ap.add_argument("-s", "--scale", type=int, help="pixel size N (square)")
    ap.add_argument("--pixel", help="pixel size, e.g. 3px3px")
    ap.add_argument("-p", "--palette", action="append", default=[], help="external palette file")
    ap.add_argument("--bg", help="background for empty/transparent pixels")
    ap.add_argument("--ascii", action="store_true", help="print a preview to the console")
    ap.add_argument("-q", "--quiet", action="store_true", help="no messages")
    ap.add_argument("--list-formats", action="store_true", help="list the formats and exit")
    args = ap.parse_args(argv)

    if args.list_formats:
        for key, (pil_fmt, ext) in sorted(FORMATS.items()):
            print(f"{key:<6} -> {pil_fmt:<5} {ext}")
        return 0
    if not args.source:
        ap.error("an .asc file is required (or - for stdin)")

    if args.source == "-":
        text = sys.stdin.read()
        src_name = "stdin.asc"
    else:
        if not os.path.isfile(args.source):
            sys.stderr.write(f"ASCL: file not found: {args.source}\n")
            return 1
        with open(args.source, "r", encoding="utf-8-sig") as f:
            text = f.read()
        src_name = args.source

    try:
        base_palette: Dict[int, RGBA] = {}
        for pal_path in args.palette:
            with open(pal_path, "r", encoding="utf-8-sig") as f:
                base_palette.update(parse_palette(f.read(), 0))
        doc = parse(text, base_palette or None)
        if args.scale is not None:
            if args.scale < 1:
                raise AsclError("--scale must be >= 1")
            doc.pixel = (args.scale, args.scale)
        if args.pixel:
            apply_tag(doc, "type", args.pixel, 0)
        if args.bg:
            doc.bg = parse_color_field(args.bg)
        out_format = (args.format or doc.out_format).lower().lstrip(".")
        grid = build_grid(doc)
        if args.ascii:
            print(ascii_preview(grid))
        img = render(doc, grid)
        out_path = args.output
        if out_path is None and doc.out_name is None:
            out_path = os.path.splitext(src_name)[0]
        written, pil_fmt = save_image(img, doc, out_path, out_format)
    except AsclError as e:
        sys.stderr.write(f"ASCL: error: {e}\n")
        return 1
    except OSError as e:
        sys.stderr.write(f"ASCL: {e}\n")
        return 1

    if not args.quiet:
        cols, rows = len(grid[0]), len(grid)
        sx, sy = doc.pixel
        size = f"{cols}x{rows}" + ("" if (sx, sy) == (1, 1) else f" -> {cols * sx}x{rows * sy}")
        if written is None:
            sys.stderr.write(f"{src_name} -> <stdout>  [{pil_fmt}, {size}]\n")
        else:
            print(f"{src_name} -> {written}  [{pil_fmt}, {size}]")
    for w in doc.warnings:
        sys.stderr.write(f"ASCL: warning: {w}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
