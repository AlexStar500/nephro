#!/usr/bin/env python3
"""NEPHRO STUDIO — нейро-мастерская: ASCL, текст, сглаженные картинки, 3D и нейросети.

Запуск:
    python main.py                     # графическое окно
    python main.py --help              # все команды CLI
    python main.py --self              # самопроверка всех модулей
    python main.py ascl compile file.asc -o out.png
    python main.py image smooth --demo -o sunset_smooth.png
    python main.py model make torus_knot -o knot.gltf
"""
from __future__ import annotations

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)


def _safe_streams() -> None:
    """UTF-8 в консоли Windows, чтобы русский текст и символы не роняли вывод."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[union-attr]
        except Exception:  # noqa: BLE001
            pass


def main(argv: list | None = None) -> int:
    _safe_streams()
    from nephro import cli
    return cli.main(argv)


if __name__ == "__main__":
    raise SystemExit(main())
