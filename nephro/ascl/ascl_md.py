#!/usr/bin/env python3
"""Мини-рендер Markdown в tkinter-Text для справки ASCL Studio.

Поддерживает то, чем написан instruct.md: заголовки #..###, **жирный**,
*курсив*, `код`, ограждённые блоки ``` , таблицы | a | b |, списки - и 1.,
цитаты > , горизонтальные линии --- и ссылки [текст](адрес).
"""
from __future__ import annotations

import re
import tkinter as tk
import tkinter.font as tkfont
from typing import Dict, List, Sequence, Tuple

Tags = Sequence[str]


def _make_fonts(w: tk.Text) -> Dict[str, tkfont.Font]:
    """Создаёт шрифты под размер текущего виджета."""
    base = w.cget("font")
    try:
        size = tkfont.Font(root=w, font=base).cget("size")
    except tkfont.TclError:
        size = 10

    def mk(size_delta: int = 0, **kw) -> tkfont.Font:
        f = tkfont.Font(root=w, font=base)
        conf = {"family": "Consolas", "size": max(6, int(size) - 1)}
        conf.update(kw)
        f.configure(**conf)
        if size_delta:
            f.configure(size=max(6, int(size) + size_delta))
        return f

    return {
        "mono": mk(),
        "mono_b": mk(weight="bold"),
        "mono_i": mk(slant="italic"),
        "h1": mk(7, weight="bold"),
        "h2": mk(4, weight="bold"),
        "h3": mk(2, weight="bold"),
        "b": mk(0, family="Segoe UI", weight="bold"),
        "i": mk(0, family="Segoe UI", slant="italic"),
        "td": mk(),
    }


def _setup(w: tk.Text) -> None:
    """Настраивает теги оформления (один раз на виджет)."""
    if getattr(w, "_md_ready", False):
        return
    f = _make_fonts(w)
    w._md_fonts = f  # type: ignore[attr-defined]
    w.tag_configure("h1", font=f["h1"], spacing1=16, spacing3=6)
    w.tag_configure("h2", font=f["h2"], spacing1=12, spacing3=4)
    w.tag_configure("h3", font=f["h3"], spacing1=9, spacing3=3)
    w.tag_configure("hr", foreground="#3b4a78", spacing1=4, spacing3=4)
    w.tag_configure("code", font=f["mono"], foreground="#cfe3ff")
    w.tag_configure("codeb", font=f["mono_b"], foreground="#ffffff")
    w.tag_configure("quote", foreground="#9fb0d8", lmargin1=20, font=f["i"])
    w.tag_configure("li", lmargin1=22, lmargin2=-14)
    w.tag_configure("th", font=f["mono_b"], background="#232c4d")
    w.tag_configure("td", font=f["mono"])
    w.tag_configure("link", foreground="#7aa7ff", underline=True)
    w.tag_configure("bold", font=f["b"])
    w.tag_configure("italic", font=f["i"])
    w._md_ready = True  # type: ignore[attr-defined]


INLINE = re.compile(
    r"(?P<code>`[^`\n]+`)"
    r"|(?P<link>\[[^\]\n]+\]\([^)\s]+\))"
    r"|(?P<bold>\*\*.+?\*\*)"
    r"|(?P<em>(?<!\*)\*[^*\n]+?\*(?!\*))"
)


def _inline(w: tk.Text, text: str, tags: Tags = ()) -> None:
    """Вставляет строку, размечая **жирный**, *курсив*, `код` и [ссылку](..)."""
    pos = 0
    for m in INLINE.finditer(text):
        if m.start() > pos:
            w.insert("end", text[pos:m.start()], *tags)
        tok = m.group(0)
        if m.group("code"):
            w.insert("end", tok[1:-1], "code", *tags)
        elif m.group("link"):
            label = tok[1:tok.index("]")]
            url = tok[tok.index("](") + 2:-1]
            w.insert("end", label, "link", *tags)
            if not url.startswith(("http://", "https://")):
                w.insert("end", f"  <{url}>", "code")
        elif m.group("bold"):
            _inline(w, tok[2:-2], tuple(tags) + ("bold",))
        else:
            _inline(w, tok[1:-1], tuple(tags) + ("italic",))
        pos = m.end()
    if pos < len(text):
        w.insert("end", text[pos:], *tags)


def _cells(line: str) -> List[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")]


def _is_sep(row: List[str]) -> bool:
    return bool(row) and all(re.fullmatch(r":?-{2,}:?", c or "-") for c in row)


def _table(w: tk.Text, rows: List[str]) -> None:
    """Таблица `| a | b |` — выравнивание по колонкам, моноширинный шрифт."""
    grid: List[List[str]] = []
    for i, raw in enumerate(rows):
        row = _cells(raw)
        if i and _is_sep(row):
            continue
        grid.append(row)
    if not grid:
        return
    cols = max(len(g) for g in grid)
    grid = [g + [""] * (cols - len(g)) for g in grid]

    mono: tkfont.Font = w._md_fonts["mono"]  # type: ignore[attr-defined]
    widths = [mono.measure(max((g[c] for g in grid), key=len)) + 3 for c in range(cols)]

    for ri, g in enumerate(grid):
        for ci, cell in enumerate(g):
            tag = "th" if ri == 0 else "td"
            w.insert("end", "│ " if ci == 0 else "  ")
            start = "end-1c"
            _inline(w, cell, (tag,))
            pad = max(0, widths[ci] - mono.measure(cell) - 2)
            w.insert("end", " " * pad)
            w.tag_add(tag, start, "end")
        w.insert("end", " │\n")
    w.insert("end", "\n")


def render(w: tk.Text, md: str) -> None:
    """Рисует markdown в виджет Text (виджет должен быть в состоянии normal)."""
    _setup(w)
    lines = md.replace("\r\n", "\n").split("\n")
    i = 0
    in_code = False
    while i < len(lines):
        line = lines[i]
        s = line.strip()

        if s.startswith("```"):
            in_code = not in_code
            i += 1
            continue
        if in_code:
            w.insert("end", line + "\n", "code")
            i += 1
            continue
        if not s:
            i += 1
            continue

        m = re.match(r"^(#{1,6})\s+(.*)$", s)
        if m:
            _inline(w, m.group(2), ("h%d" % min(3, len(m.group(1))),))
            w.insert("end", "\n")
            i += 1
            continue

        if re.fullmatch(r"(-{3,}|\*{3,}|_{3,})", s):
            w.insert("end", "─" * 64 + "\n", "hr")
            i += 1
            continue

        if s.startswith("|"):
            block: List[str] = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                block.append(lines[i].strip())
                i += 1
            _table(w, block)
            continue

        if s.startswith(">"):
            _inline(w, s.lstrip("> ").strip(), ("quote",))
            w.insert("end", "\n")
            i += 1
            continue

        m = re.match(r"^(\s*)([-*+]|\d+\.)\s+(.*)$", line)
        if m:
            bullet = "•" if m.group(2)[0] in "-*+" else m.group(2)
            _inline(w, f"{' ' * (len(m.group(1)) // 2)}{bullet}  {m.group(3)}", ("li",))
            w.insert("end", "\n")
            i += 1
            continue

        _inline(w, line)
        w.insert("end", "\n")
        i += 1
    w.configure(state="disabled")
