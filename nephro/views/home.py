"""Главный экран NEPHRO STUDIO."""
from __future__ import annotations

import importlib.util
import platform
import random
import sys
import tkinter as tk
from tkinter import ttk
from typing import Any, Callable, List, Tuple

from .. import __version__
from ..theme import (
    ACCENT, ACCENT_HI, ACCENT_SOFT, BG, BORDER, BORDER_HI, CARD, CARD2, CARD_HI, CYAN, ERR, FONT_BRAND_SM,
    FONT_H1, FONT_H2, FONT_H3, FONT_HERO, FONT_MONO_SM, FONT_UI, FONT_UI_B, FONT_UI_SM, GOOD,
    MUTED, PINK, TEXT, TEXT_SOFT, WARN, ScrollFrame, card, logo_photo,
)
from .base import BaseView

TIPS = [
    "ASCL: нажми Ctrl+Enter в редакторе кода, чтобы получить картинку из кода, и F5 — чтобы пересобрать её.",
    "Пиксель-арт перед сглаживанием можно не уменьшать вручную: поле «ячейка = 0» само найдёт размер блока.",
    "В Нейро-чате нажми «ASCL-промпт» в системном промпте — и модель начнёт рисовать картинки кодом.",
    "3D: торический узел с p=2, q=3 — классика; попробуй p=3, q=4 для более сложного плетения.",
    "JSON-инструмент показывает строку и колонку ошибки, если документ сломан.",
    "В «Промпт-кузнице» 9 шаблонов: от ревью кода до ASCL-художника и 3D-концепта.",
    "Любую картинку из «Сглаживания» можно отправить в ASCL-лабораторию кнопкой «→ В ASCL».",
    "Рельеф в 3D-лаборатории строится из картинки: яркость пикселя становится высотой.",
    "Ctrl+K открывает палитру команд — быстрый переход куда угодно и полезные действия.",
    "Настройки, включая API-ключ и выбранную модель, хранятся локально в settings.json.",
]


def _has(mod: str) -> bool:
    try:
        return importlib.util.find_spec(mod) is not None
    except (ImportError, ValueError):
        return False


class HomeView(BaseView):
    route = "home"
    icon = "⌂"
    title = "Главная"
    subtitle = "Обзор мастерской и состояние системы"

    def build(self) -> None:
        self.sf = ScrollFrame(self, bg=BG)
        self.sf.pack(fill="both", expand=True)
        root = self.sf.inner
        root.columnconfigure(0, weight=1)

        pad = tk.Frame(root, bg=BG)
        pad.grid(row=0, column=0, sticky="nsew", padx=30, pady=(24, 26))
        pad.columnconfigure(0, weight=1)

        # ---------------- Hero ---------------- #
        hero = tk.Frame(pad, bg=BG)
        hero.grid(row=0, column=0, sticky="ew")
        hero.columnconfigure(1, weight=1)
        logo = tk.Label(hero, bg=BG, image=logo_photo(92, self))
        logo.image = logo_photo(92, self)  # type: ignore[attr-defined]
        logo.grid(row=0, column=0, rowspan=3, padx=(0, 20), sticky="nw")
        tk.Label(hero, text="NEPHRO STUDIO", bg=BG, fg=TEXT, font=FONT_HERO).grid(row=0, column=1, sticky="w")
        tk.Label(hero, text="Нейро-мастерская: ASCL, текст, сглаженные картинки, 3D-модели и чат с нейросетью — в одном окне.",
                 bg=BG, fg=TEXT_SOFT, font=(FONT_UI[0], 11), anchor="w", justify="left").grid(row=1, column=1, sticky="w", pady=(4, 8))
        chips = tk.Frame(hero, bg=BG)
        chips.grid(row=2, column=1, sticky="w")
        for text, fg, bgc in (
            (f"версия {__version__}", CYAN, "#0c2a3a"),
            ("Cortex edition", ACCENT_HI, "#211a45"),
            ("офлайн-ядро + любой OpenAI-совместимый API", GOOD, "#0e3029"),
        ):
            c = tk.Label(chips, text=text, bg=bgc, fg=fg, font=FONT_UI_SM, padx=10, pady=4)
            c.pack(side="left", padx=(0, 8))

        # ---------------- Карточки модулей ---------------- #
        grid = tk.Frame(pad, bg=BG)
        grid.grid(row=1, column=0, sticky="ew", pady=(24, 18))
        for c in range(3):
            grid.columnconfigure(c, weight=1, uniform="mods")
        cards = [
            ("ascl", "◈", CYAN, "ASCL-лаборатория",
             "Картинка ⇄ код. Компилятор и декодер ASCL, редактор с превью, примеры и промпт для нейросетей.",
             ["PNG / JPG / WebP → .asc и обратно", "5 встроенных примеров, 6 стилей цвета", "Генерация ASCL-промпта для LLM"]),
            ("text", "✦", ACCENT_HI, "Текст-лаборатория",
             "Генератор текста на цепи Маркова, кузница промптов и 20+ операций со статистикой.",
             ["Встроенный русский корпус + свой текст", "9 шаблонов промптов для нейросетей", "Регистры, чистка, частоты, ROT13"]),
            ("image", "◐", PINK, "Сглаживание и фильтры",
             "Пиксель-арт превращается в мягкие картинки: авто-поиск сетки, LANCZOS и 20 фильтров.",
             ["Пиксель-арт → гладкая картинка", "Bilateral, median, unsharp, квантизация", "Палитра, ASCII-арт, экспорт"]),
            ("model", "⬢", CYAN, "3D-лаборатория",
             "Процедурные модели: узел, суперформа, ландшафт, рельеф из картинки. Рендер и экспорт.",
             ["9 генераторов + рельеф из картинки", "OBJ, STL, PLY, GLTF 2.0", "Поворот мышью, зум, каркас"]),
            ("neural", "✹", ACCENT_HI, "Нейро-чат",
             "Любой OpenAI-совместимый сервер: OpenAI, OpenRouter, Ollama, LM Studio, Groq, DeepSeek.",
             ["Потоковый ответ и история диалога", "ASCL-промпт одной кнопкой", "Картинка → ASCL-код в сообщение"]),
            ("toolbox", "⚙", WARN, "Кухня инструментов",
             "Цвет и гармонии, палитра из картинки, Base64 / URL / JSON / хеши, пароли, UUID, имена.",
             ["Цветовой круг и контраст WCAG", "Кодировки и JSON с проверкой", "Пароли, UUID, системы счисления"]),
        ]
        for i, (route, icon, color, title, desc, bullets) in enumerate(cards):
            r, c = divmod(i, 3)
            card_w = self._module_card(grid, route, icon, color, title, desc, bullets)
            card_w.grid(row=r, column=c, sticky="nsew", padx=(0 if c == 0 else 8, 0 if c == 2 else 8),
                        pady=(0 if r == 0 else 8, 8 if r == 0 else 0))

        # ---------------- Статус и быстрый старт ---------------- #
        bottom = tk.Frame(pad, bg=BG)
        bottom.grid(row=2, column=0, sticky="ew")
        bottom.columnconfigure(0, weight=1, uniform="bot")
        bottom.columnconfigure(1, weight=1, uniform="bot")

        status = card(bottom, bg=CARD)
        status.grid(row=0, column=0, sticky="nsew", padx=(0, 8))
        s_in = tk.Frame(status, bg=CARD)
        s_in.pack(fill="both", expand=True, padx=18, pady=16)
        tk.Label(s_in, text="Состояние системы", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        self.status_rows: List[Tuple[tk.Label, str]] = []
        checks: List[Tuple[str, str]] = [
            ("Python", f"{platform.python_version()}  ·  Tk {tk.TkVersion}"),
            ("Pillow", "есть" if _has("PIL") else "НЕТ (нужен: pip install pillow)"),
            ("NumPy (3D, палитры)", "есть" if _has("numpy") else "нет — 3D-лаборатория недоступна"),
            ("OpenCV (bilateral)", "есть" if _has("cv2") else "нет — используется запасной фильтр Pillow"),
            ("ASCL-модуль", "встроен: компилятор, декодер, 5 примеров"),
            ("Нейросеть", self._llm_status()),
        ]
        for name, val in checks:
            row = tk.Frame(s_in, bg=CARD)
            row.pack(fill="x", pady=3)
            tk.Label(row, text=name, bg=CARD, fg=TEXT_SOFT, font=FONT_UI_SM, width=26, anchor="w").pack(side="left")
            ok = not val.startswith("нет") and "НЕТ" not in val and "недоступна" not in val
            lbl = tk.Label(row, text=val, bg=CARD, fg=GOOD if ok else WARN, font=FONT_UI_SM, anchor="w")
            lbl.pack(side="left", fill="x", expand=True)
            self.status_rows.append((lbl, name))

        quick = card(bottom, bg=CARD)
        quick.grid(row=0, column=1, sticky="nsew", padx=(8, 0))
        q_in = tk.Frame(quick, bg=CARD)
        q_in.pack(fill="both", expand=True, padx=18, pady=16)
        tk.Label(q_in, text="Быстрый старт", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        steps = [
            ("1", "Загляни в ASCL-лабораторию: выбери пример и нажми F5."),
            ("2", "В «Сглаживании» нажми «Демо-картинка» и «Сгладить»."),
            ("3", "В 3D выбери форму, покрути мышью и экспортируй в GLTF."),
            ("4", "В Нейро-чате подключи Ollama или вставь API-ключ."),
        ]
        for num, text in steps:
            row = tk.Frame(q_in, bg=CARD)
            row.pack(fill="x", pady=3)
            badge = tk.Label(row, text=num, bg=ACCENT_SOFT, fg=ACCENT_HI, font=FONT_UI_B, width=2)
            badge.pack(side="left", padx=(0, 8))
            tk.Label(row, text=text, bg=CARD, fg=TEXT_SOFT, font=FONT_UI_SM, anchor="w", justify="left",
                     wraplength=420).pack(side="left", fill="x", expand=True)
        tk.Label(q_in, text="Ctrl+K — палитра команд   ·   F1 — справка   ·   Ctrl+1…7 — разделы",
                 bg=CARD, fg=MUTED, font=FONT_MONO_SM).pack(anchor="w", pady=(10, 0))

        # ---------------- Совет ---------------- #
        tip_card = card(pad, bg=CARD2, border=BORDER_HI)
        tip_card.grid(row=3, column=0, sticky="ew", pady=(16, 0))
        t_in = tk.Frame(tip_card, bg=CARD2)
        t_in.pack(fill="x", padx=16, pady=10)
        tk.Label(t_in, text="💡 Совет дня", bg=CARD2, fg=CYAN, font=FONT_UI_B).pack(side="left", padx=(0, 10))
        tk.Label(t_in, text=random.choice(TIPS), bg=CARD2, fg=TEXT_SOFT, font=FONT_UI_SM,
                 anchor="w", justify="left").pack(side="left", fill="x", expand=True)
        self.after(150, self.sf.refresh)

    def _llm_status(self) -> str:
        try:
            cfg = self.app.get_llm_config()
        except Exception:  # noqa: BLE001
            return "не настроена"
        if cfg.base_url:
            key = "с ключом" if cfg.api_key else "без ключа"
            return f"{cfg.provider}: {cfg.model} ({key})"
        return "не настроена"

    def _module_card(self, parent: tk.Misc, route: str, icon: str, color: str, title: str, desc: str,
                     bullets: List[str]) -> tk.Frame:
        f = card(parent, bg=CARD)
        inner = tk.Frame(f, bg=CARD)
        inner.pack(fill="both", expand=True, padx=16, pady=14)
        head = tk.Frame(inner, bg=CARD)
        head.pack(fill="x")
        ic = tk.Label(head, text=icon, bg=CARD, fg=color, font=(FONT_UI[0], 18, "bold"), width=2, anchor="w")
        ic.pack(side="left")
        tk.Label(head, text=title, bg=CARD, fg=TEXT, font=(FONT_UI[0], 12, "bold"), anchor="w").pack(side="left", padx=(4, 0))
        d = tk.Label(inner, text=desc, bg=CARD, fg=TEXT_SOFT, font=FONT_UI_SM, anchor="w", justify="left",
                     wraplength=330)
        d.pack(fill="x", pady=(8, 8))
        blabels: List[tk.Label] = []
        for b in bullets:
            bl = tk.Label(inner, text="›  " + b, bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left",
                          wraplength=330)
            bl.pack(fill="x", pady=1)
            blabels.append(bl)
        open_lbl = tk.Label(inner, text="Открыть  →", bg=CARD, fg=color, font=FONT_UI_B, anchor="w")
        open_lbl.pack(fill="x", pady=(10, 0))
        all_widgets: List[tk.Widget] = [f, inner, head, ic, d, open_lbl] + blabels + list(head.winfo_children()) + list(inner.winfo_children())

        def paint(bg: str, border: str) -> None:
            try:
                f.configure(bg=bg, highlightbackground=border)
                for w in all_widgets:
                    if w is not f:
                        w.configure(bg=bg)
            except tk.TclError:
                pass

        def enter(_e: Any = None) -> None:
            paint(CARD_HI, color)

        def leave(_e: Any = None) -> None:
            paint(CARD, BORDER)

        def click(_e: Any = None) -> None:
            self.app.show(route)

        def bind_all(w: tk.Widget) -> None:
            w.bind("<Enter>", enter, add="+")
            w.bind("<Leave>", leave, add="+")
            w.bind("<Button-1>", click, add="+")
            try:
                w.configure(cursor="hand2")
            except tk.TclError:
                pass
            for ch in w.winfo_children():
                bind_all(ch)

        bind_all(f)
        return f

    def on_show(self) -> None:
        # обновляем строку про нейросеть
        for lbl, name in self.status_rows:
            if name == "Нейросеть":
                try:
                    lbl.configure(text=self._llm_status())
                except tk.TclError:
                    pass
