"""Главная страница NEPHRO STUDIO."""
from __future__ import annotations

import importlib.util
import platform
import tkinter as tk
from typing import Tuple

from .. import __version__
from ..theme import BG, CARD, FONT_H3, FONT_UI, FONT_UI_B, FONT_UI_SM, MUTED, TEXT, TEXT_SOFT, ScrollFrame, card, logo_photo, make_button
from .base import BaseView

SECTIONS: Tuple[Tuple[str, str, str], ...] = (
    ("ascl", "ASCL", "Компилятор и декодер ASCL: .asc → PNG/JPG/WebP и обратно, примеры, промпт для LLM."),
    ("text", "Текст", "Генератор на цепи Маркова, шаблоны промптов, операции над текстом и статистика."),
    ("image", "Изображения", "Сглаживание пиксель-арта, 20 фильтров, палитра из картинки, ASCII-арт."),
    ("model", "3D", "Процедурные модели, рельеф из картинки, экспорт OBJ / STL / PLY / GLTF."),
    ("neural", "Нейросеть", "Чат с OpenAI-совместимым API: Ollama, LM Studio, OpenRouter, OpenAI и другие."),
    ("toolbox", "Утилиты", "Цвет, палитры, кодировки, JSON, хеши, пароли, UUID, системы счисления."),
)


def _has(mod: str) -> bool:
    try:
        return importlib.util.find_spec(mod) is not None
    except (ImportError, ValueError):
        return False


class HomeView(BaseView):
    route = "home"
    icon = "⌂"
    title = "Главная"
    subtitle = "ASCL, текст, изображения, 3D и API"

    def build(self) -> None:
        self.sf = ScrollFrame(self, bg=BG)
        self.sf.pack(fill="both", expand=True)
        wrap = tk.Frame(self.sf.inner, bg=BG)
        wrap.pack(fill="both", expand=True, padx=32, pady=(26, 24))
        wrap.columnconfigure(0, weight=1)

        head = tk.Frame(wrap, bg=BG)
        head.grid(row=0, column=0, sticky="w")
        logo = tk.Label(head, bg=BG, image=logo_photo(56, self))
        logo.image = logo_photo(56, self)  # type: ignore[attr-defined]
        logo.grid(row=0, column=0, rowspan=2, padx=(0, 16))
        tk.Label(head, text="NEPHRO STUDIO", bg=BG, fg=TEXT, font=(FONT_UI[0], 18, "bold")).grid(row=0, column=1, sticky="w")
        tk.Label(head, text=f"Версия {__version__}", bg=BG, fg=MUTED, font=FONT_UI_SM).grid(row=1, column=1, sticky="w", pady=(2, 0))

        tk.Label(wrap, text="Набор инструментов для работы с ASCL, текстом, изображениями и 3D. Все вычисления выполняются локально.",
                 bg=BG, fg=TEXT_SOFT, font=(FONT_UI[0], 11), anchor="w", justify="left", wraplength=760).grid(
            row=1, column=0, sticky="w", pady=(18, 18))

        box = card(wrap, bg=CARD)
        box.grid(row=2, column=0, sticky="ew")
        box.columnconfigure(0, weight=1)
        tk.Label(box, text="Разделы", bg=CARD, fg=TEXT, font=FONT_H3).grid(row=0, column=0, sticky="w", padx=18, pady=(14, 6))
        for i, (route, name, desc) in enumerate(SECTIONS, 1):
            row = tk.Frame(box, bg=CARD)
            row.grid(row=i, column=0, sticky="ew", padx=18, pady=(4, 12 if i == len(SECTIONS) else 4))
            row.columnconfigure(1, weight=1)
            tk.Label(row, text=name, bg=CARD, fg="#ffffff", font=FONT_UI_B, width=14, anchor="w").grid(row=0, column=0, sticky="w")
            tk.Label(row, text=desc, bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left", wraplength=540).grid(
                row=0, column=1, sticky="w", padx=(8, 12))
            make_button(row, "Открыть", lambda r=route: self.app.show(r), kind="small").grid(row=0, column=2, sticky="e")

        env = tk.Frame(wrap, bg=BG)
        env.grid(row=3, column=0, sticky="w", pady=(16, 0))
        deps = f"Python {platform.python_version()} · Pillow: {'есть' if _has('PIL') else 'нет'} · NumPy: {'есть' if _has('numpy') else 'нет'} · OpenCV: {'есть' if _has('cv2') else 'нет'}"
        tk.Label(env, text=deps, bg=BG, fg=MUTED, font=FONT_UI_SM, anchor="w").pack(anchor="w")
        tk.Label(env, text="GitHub: github.com/AlexStar500/nephro · Сайт: nephro.rb-o.ru · API: python main.py serve",
                 bg=BG, fg=MUTED, font=FONT_UI_SM, anchor="w").pack(anchor="w", pady=(2, 0))
        self.after(150, self.sf.refresh)
