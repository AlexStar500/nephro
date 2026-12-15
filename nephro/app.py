"""NEPHRO STUDIO — главное окно: сайдбар, шапка, палитра команд, справка, статус-бар."""
from __future__ import annotations

import os
import sys
import time
import tkinter as tk
from tkinter import messagebox, ttk
from typing import Any, Callable, Dict, List, Optional, Tuple

from PIL import Image

from . import APP_CODENAME, APP_NAME, APP_TAGLINE, __version__
from . import ascl as ascl_mod
from . import config
from . import theme
from .engines.llm import LLMConfig
from .theme import (
    ACCENT, ACCENT_HI, BG, BORDER, BORDER_HI, CARD, CARD2, CARD_HI, CODE_BG, CODE_FG, CYAN, DIM, ERR,
    FONT_BRAND, FONT_H1, FONT_H3, FONT_MONO_SM, FONT_UI, FONT_UI_B, FONT_UI_SM, GOOD, MUTED, PANEL, PINK,
    TEXT, TEXT_SOFT, WARN, ScrollFrame, apply_theme, center_window, dpi_awareness, logo_photo, make_text,
)
from .views.base import BaseView
from .views.home import HomeView
from .views.ascl_view import AsclView
from .views.text_view import TextView
from .views.image_view import ImageView
from .views.neural_view import NeuralView
from .views.toolbox_view import ToolboxView

try:
    from .views.model_view import ModelView
    MODEL_IMPORT_ERROR: Optional[str] = None
except Exception as _exc:  # noqa: BLE001 — например, нет NumPy
    ModelView = None  # type: ignore[assignment,misc]
    MODEL_IMPORT_ERROR = str(_exc)


class MissingView(BaseView):
    """Заглушка для 3D-лаборатории, если не установлен NumPy."""
    route = "model"
    icon = "⬢"
    title = "3D-лаборатория"
    subtitle = "Требуется NumPy"

    def build(self) -> None:
        box = tk.Frame(self, bg=CARD, highlightthickness=1, highlightbackground=BORDER)
        box.pack(fill="x", padx=30, pady=30)
        tk.Label(box, text="3D-лаборатория недоступна", bg=CARD, fg=TEXT, font=theme.FONT_H2).pack(
            anchor="w", padx=20, pady=(18, 6))
        tk.Label(box, text="Для генерации 3D-моделей нужен NumPy:\n\n    pip install numpy\n\n"
                           f"Причина: {MODEL_IMPORT_ERROR or 'модуль numpy не найден'}",
                 bg=CARD, fg=TEXT_SOFT, font=FONT_UI, justify="left").pack(anchor="w", padx=20, pady=(0, 18))


import random  # noqa: E402  (для случайного совета/демо в палитре команд)

HOTKEYS_MD = """# Горячие клавиши NEPHRO STUDIO

## Общие

| Клавиши | Действие |
|---------|----------|
| `Ctrl+K` | Палитра команд: быстрый переход и действия |
| `F1` | Эта справка |
| `Ctrl+1` … `Ctrl+7` | Переход к разделу (Главная, ASCL, Текст, Картинки, 3D, Нейро-чат, Кухня) |
| Колесо мыши | Прокрутка панелей и зум в превью ASCL |

## ASCL-лаборатория

| Клавиши | Действие |
|---------|----------|
| `Ctrl+Enter` | Картинка → код (в редакторе) |
| `F5` | Код → картинка (пересобрать превью) |
| `Ctrl+S` | Сохранить .asc |
| `Ctrl+Z` / `Ctrl+Y` | Отменить / повторить в редакторе |
| `Ctrl+колесо` | Масштаб превью (кнопки − / Вписать / +) |

## Текст-лаборатория

| Клавиши | Действие |
|---------|----------|
| `Ctrl+Enter` в промпт-кузнице | — | 
| Enter в поле Seed | — |

## Нейро-чат

| Клавиши | Действие |
|---------|----------|
| `Ctrl+Enter` | Отправить сообщение |
| `Enter` | Новая строка в поле ввода |

## 3D-лаборатория

| Клавиши | Действие |
|---------|----------|
| ЛКМ + движение | Вращать модель |
| Колесо мыши | Приблизить / отдалить |
| Двойной клик | Сбросить камеру |

## Картинки

| Клавиши | Действие |
|---------|----------|
| Кнопка «Демо-картинка» | Загрузить пиксельный пейзаж и сразу сгладить |

> Все настройки хранятся локально: `%LOCALAPPDATA%\\NephroStudio\\settings.json` (Windows)
> или `~/.config/NephroStudio/settings.json` (Linux/macOS).
"""


class NephroApp(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title(f"{APP_NAME} · {APP_CODENAME}")
        self.configure(bg=BG)
        self.minsize(1180, 740)
        theme.apply_theme(self)
        try:
            self.iconphoto(True, logo_photo(64, self), logo_photo(32, self))
        except tk.TclError:
            pass

        self.settings: Dict[str, Any] = config.load()
        for key in ("ascl", "dirs"):
            if not isinstance(self.settings.get(key), dict):
                self.settings[key] = {}
        self.views: Dict[str, BaseView] = {}
        self.current_route = ""
        self._nav: Dict[str, Dict[str, Any]] = {}
        self._status_kind = "info"
        self._palette_win: Optional[tk.Toplevel] = None
        self._help_win: Optional[tk.Toplevel] = None
        self._wheel_bound = False

        self.model_cls: type = ModelView if ModelView is not None else MissingView
        self.registry: List[Tuple[str, str, str, str, type]] = [
            ("home", "Главная", "⌂", "Ctrl+1", HomeView),
            ("ascl", "ASCL-лаборатория", "◈", "Ctrl+2", AsclView),
            ("text", "Текст-лаборатория", "✦", "Ctrl+3", TextView),
            ("image", "Сглаживание и фильтры", "◐", "Ctrl+4", ImageView),
            ("model", "3D-лаборатория", "⬢", "Ctrl+5", self.model_cls),
            ("neural", "Нейро-чат", "✹", "Ctrl+6", NeuralView),
            ("toolbox", "Кухня инструментов", "⚙", "Ctrl+7", ToolboxView),
        ]
        self._routes = {r[0]: r for r in self.registry}

        self._build_ui()
        self._bind_global()

        sw, sh = self.winfo_screenwidth(), self.winfo_screenheight()
        w, h = min(1760, max(1180, sw - 100)), min(1060, max(740, sh - 100))
        center_window(self, w, h)
        self.show("home")
        self.protocol("WM_DELETE_WINDOW", self.on_close)
        self.after(200, self.refresh_llm_status)

    # ------------------------------------------------------------------ UI
    def _build_ui(self) -> None:
        # ================= сайдбар ================= #
        side = tk.Frame(self, bg=PANEL, width=286)
        side.pack(side="left", fill="y")
        side.pack_propagate(False)
        self.sidebar = side

        brand = tk.Frame(side, bg=PANEL)
        brand.pack(fill="x", padx=16, pady=(18, 16))
        logo = tk.Label(brand, bg=PANEL, image=logo_photo(44, self))
        logo.image = logo_photo(44, self)  # type: ignore[attr-defined]
        logo.pack(side="left", padx=(0, 10))
        b_txt = tk.Frame(brand, bg=PANEL)
        b_txt.pack(side="left", fill="x", expand=True)
        tk.Label(b_txt, text="NEPHRO STUDIO", bg=PANEL, fg=TEXT, font=(FONT_UI[0], 12, "bold")).pack(anchor="w")
        tk.Label(b_txt, text="C O R T E X   E D I T I O N", bg=PANEL, fg=CYAN, font=(FONT_MONO_SM[0], 7)).pack(
            anchor="w", pady=(3, 0))

        tk.Frame(side, bg=BORDER, height=1).pack(fill="x", padx=14, pady=(0, 10))
        tk.Label(side, text="РАЗДЕЛЫ", bg=PANEL, fg=DIM, font=(FONT_UI_SM[0], 8, "bold")).pack(
            anchor="w", padx=22, pady=(0, 6))

        nav_wrap = tk.Frame(side, bg=PANEL)
        nav_wrap.pack(fill="x")
        for route, label, icon, hotkey, _cls in self.registry:
            self._make_nav(nav_wrap, route, icon, label)

        # низ сайдбара
        bottom = tk.Frame(side, bg=PANEL)
        bottom.pack(side="bottom", fill="x", padx=16, pady=(10, 14))
        tk.Frame(bottom, bg=BORDER, height=1).pack(fill="x", pady=(0, 10))
        self.side_llm_lbl = tk.Label(bottom, text="○ нейросеть не настроена", bg=PANEL, fg=MUTED,
                                     font=FONT_UI_SM, anchor="w", justify="left", wraplength=200)
        self.side_llm_lbl.pack(fill="x")
        tk.Label(bottom, text=f"v{__version__} · {APP_CODENAME}", bg=PANEL, fg=DIM, font=FONT_UI_SM).pack(
            anchor="w", pady=(8, 0))
        tk.Label(bottom, text="Ctrl+K — команды · F1 — справка", bg=PANEL, fg=DIM, font=(FONT_UI_SM[0], 8)).pack(
            anchor="w", pady=(2, 0))

        # ================= правая часть ================= #
        main = tk.Frame(self, bg=BG)
        main.pack(side="left", fill="both", expand=True)

        header = tk.Frame(main, bg=BG)
        header.pack(fill="x", padx=22, pady=(14, 6))
        h_left = tk.Frame(header, bg=BG)
        h_left.pack(side="left", fill="x", expand=True)
        self.header_title = tk.Label(h_left, text="", bg=BG, fg=TEXT, font=(FONT_UI[0], 19, "bold"), anchor="w")
        self.header_title.pack(anchor="w")
        self.header_sub = tk.Label(h_left, text="", bg=BG, fg=MUTED, font=FONT_UI_SM, anchor="w")
        self.header_sub.pack(anchor="w", pady=(2, 0))
        h_right = tk.Frame(header, bg=BG)
        h_right.pack(side="right", anchor="n")
        tk.Button(h_right, text="  ⌘  Команды · Ctrl+K  ", command=self.open_command_palette, bg=CARD2,
                  fg=TEXT_SOFT, activebackground=CARD_HI, activeforeground="#ffffff", relief="flat", bd=0,
                  font=FONT_UI_SM, cursor="hand2", padx=8, pady=5, highlightthickness=1,
                  highlightbackground=BORDER_HI).pack(side="left", padx=(0, 8))
        tk.Button(h_right, text="  ?  Справка · F1  ", command=self.open_help, bg=CARD2, fg=TEXT_SOFT,
                  activebackground=CARD_HI, activeforeground="#ffffff", relief="flat", bd=0,
                  font=FONT_UI_SM, cursor="hand2", padx=8, pady=5, highlightthickness=1,
                  highlightbackground=BORDER_HI).pack(side="left")

        # статус-бар внизу (пакуем до контента)
        status = tk.Frame(main, bg=PANEL, height=28)
        status.pack(side="bottom", fill="x")
        status.pack_propagate(False)
        self.status_lbl = tk.Label(status, text="Готово", bg=PANEL, fg=TEXT_SOFT, font=FONT_UI_SM, anchor="w")
        self.status_lbl.pack(side="left", fill="x", expand=True, padx=14)
        self.progress = ttk.Progressbar(status, mode="indeterminate", length=110, style="TProgressbar")
        self.status_right = tk.Label(status, text=f"NEPHRO STUDIO {__version__} · {APP_CODENAME}", bg=PANEL,
                                     fg=DIM, font=FONT_UI_SM)
        self.status_right.pack(side="right", padx=14)

        self.content = tk.Frame(main, bg=BG)
        self.content.pack(fill="both", expand=True)

    def _make_nav(self, parent: tk.Misc, route: str, icon: str, label: str) -> None:
        outer = tk.Frame(parent, bg=PANEL, cursor="hand2")
        outer.pack(fill="x", padx=10, pady=2)
        bar = tk.Frame(outer, bg=PANEL, width=3)
        bar.pack(side="left", fill="y")
        bar.pack_propagate(False)
        inner = tk.Frame(outer, bg=PANEL)
        inner.pack(side="left", fill="x", expand=True)
        ic = tk.Label(inner, text=icon, bg=PANEL, fg=MUTED, font=(FONT_UI[0], 13), width=2)
        ic.pack(side="left", padx=(8, 4), pady=8)
        tx = tk.Label(inner, text=label, bg=PANEL, fg=TEXT_SOFT, font=FONT_UI, anchor="w")
        tx.pack(side="left", fill="x", expand=True)

        def paint(bg: str, bar_bg: str, icon_fg: str, text_fg: str, bold: bool = False) -> None:
            try:
                outer.configure(bg=bg)
                inner.configure(bg=bg)
                ic.configure(bg=bg, fg=icon_fg)
                tx.configure(bg=bg, fg=text_fg, font=FONT_UI_B if bold else FONT_UI)
                bar.configure(bg=bar_bg)
            except tk.TclError:
                pass

        def enter(_e: Any = None) -> None:
            if self.current_route != route:
                paint(CARD, CARD, TEXT, "#ffffff")

        def leave(_e: Any = None) -> None:
            if self.current_route != route:
                paint(PANEL, PANEL, MUTED, TEXT_SOFT)

        def click(_e: Any = None) -> None:
            self.show(route)

        for w in (outer, inner, ic, tx, bar):
            w.bind("<Button-1>", click)
            w.bind("<Enter>", enter)
            w.bind("<Leave>", leave)
        self._nav[route] = {"paint": paint}

    def _highlight_nav(self) -> None:
        for route, info in self._nav.items():
            paint = info["paint"]
            if route == self.current_route:
                icon_color = CYAN if route in ("ascl", "image", "model") else (PINK if route == "text" else ACCENT_HI)
                paint(CARD2, ACCENT, icon_color, "#ffffff", True)
            else:
                paint(PANEL, PANEL, MUTED, TEXT_SOFT, False)

    # ------------------------------------------------------------- маршруты
    def get_view(self, route: str) -> Any:
        if route not in self.views:
            cls = self._routes[route][4]
            view = cls(self.content, self)
            view.ensure_built()
            saved = self.settings.get(route)
            if isinstance(saved, dict):
                try:
                    view.apply_settings(saved)
                except Exception:  # noqa: BLE001
                    pass
            self.views[route] = view
        return self.views[route]

    def show(self, route: str) -> None:
        if route not in self._routes:
            route = "home"
        if route == self.current_route:
            return
        old = self.views.get(self.current_route)
        if old is not None:
            try:
                old.on_hide()
            except Exception:  # noqa: BLE001
                pass
            old.pack_forget()
        view = self.get_view(route)
        view.pack(fill="both", expand=True)
        self.current_route = route
        r = self._routes[route]
        self.header_title.configure(text=r[1])
        self.header_sub.configure(text=view.subtitle)
        self.set_progress(False)
        self._highlight_nav()
        try:
            view.on_show()
        except Exception as exc:  # noqa: BLE001
            self.set_status(f"Ошибка раздела «{r[1]}»: {exc}", "err")
        self.set_status(f"{r[1]} · {r[3]}", "info")
        if route == "neural":
            view._render_transcript() if hasattr(view, "_render_transcript") else None

    # ------------------------------------------------------------ настройки
    def save_settings(self, silent: bool = False) -> bool:
        for route, view in self.views.items():
            try:
                data = view.collect_settings()
                if data:
                    self.settings[route] = data
            except Exception:  # noqa: BLE001
                pass
        ok = config.save(self.settings)
        self.refresh_llm_status()
        if not ok and not silent:
            self.set_status("Не удалось сохранить настройки (нет прав на запись?)", "warn")
        return ok

    def get_llm_config(self) -> LLMConfig:
        return LLMConfig.from_dict(self.settings.get("llm") or {})

    def refresh_llm_status(self) -> None:
        try:
            cfg = self.get_llm_config()
        except Exception:  # noqa: BLE001
            return
        if getattr(self, "side_llm_lbl", None) is None:
            return
        if cfg.base_url:
            key_txt = "с ключом" if cfg.api_key else "без ключа"
            self.side_llm_lbl.configure(text=f"● {cfg.provider}\n{cfg.model} · {key_txt}", fg=GOOD)
        else:
            self.side_llm_lbl.configure(text="○ нейросеть не настроена", fg=MUTED)

    def last_dir(self, kind: str) -> str:
        dirs = self.settings.get("dirs", {})
        path = dirs.get(kind) if isinstance(dirs, dict) else None
        if not path or not os.path.isdir(path):
            path = config.default_dir(kind)
            try:
                os.makedirs(path, exist_ok=True)
            except OSError:
                path = os.getcwd()
        return path

    def remember_dir(self, kind: str, file_path: str) -> None:
        try:
            folder = os.path.dirname(os.path.abspath(file_path))
            if os.path.isdir(folder):
                self.settings.setdefault("dirs", {})[kind] = folder
        except Exception:  # noqa: BLE001
            pass

    # ---------------------------------------------------------- статус-бар
    def set_status(self, text: str, kind: str = "info") -> None:
        colors = {"info": TEXT_SOFT, "good": GOOD, "warn": WARN, "err": ERR, "busy": CYAN}
        try:
            self.status_lbl.configure(text=text, fg=colors.get(kind, TEXT_SOFT))
            self._status_kind = kind
        except tk.TclError:
            pass

    def set_progress(self, active: bool) -> None:
        try:
            if active:
                if not self.progress.winfo_ismapped():
                    self.progress.pack(side="right", padx=10, before=self.status_right)
                self.progress.start(12)
            else:
                self.progress.stop()
                if self.progress.winfo_ismapped():
                    self.progress.pack_forget()
        except tk.TclError:
            pass

    # ---------------------------------------------------------- глобальные
    def _bind_global(self) -> None:
        self.bind_all("<F1>", lambda _e: self._key(self.open_help))
        self.bind_all("<Control-k>", lambda _e: self._key(self.open_command_palette))
        self.bind_all("<Control-K>", lambda _e: self._key(self.open_command_palette))
        for i, (route, *_rest) in enumerate(self.registry, 1):
            self.bind_all(f"<Control-Key-{i}>", lambda _e, r=route: self._key(lambda: self.show(r)))
            try:
                self.bind_all(f"<Control-KP_{i}>", lambda _e, r=route: self._key(lambda: self.show(r)))
            except tk.TclError:
                pass
        self.bind_all("<MouseWheel>", self._on_mousewheel, add="+")
        self.bind_all("<Button-4>", self._on_mousewheel_linux, add="+")
        self.bind_all("<Button-5>", self._on_mousewheel_linux, add="+")

    @staticmethod
    def _key(fn: Callable[[], Any]) -> str:
        try:
            fn()
        except Exception as exc:  # noqa: BLE001
            print("NEPHRO hotkey error:", exc, file=sys.stderr)
        return "break"

    def _on_mousewheel_linux(self, event: Any) -> Any:
        return self._on_mousewheel(event, linux=(4 if event.num == 4 else -1))

    def _on_mousewheel(self, event: Any, linux: Optional[int] = None) -> Any:
        w = event.widget
        if isinstance(w, (tk.Text, tk.Listbox, tk.Scale)):
            return None
        if w is None or isinstance(w, str):
            return None
        cls_name = w.winfo_class() if hasattr(w, "winfo_class") else ""
        if cls_name in ("Treeview", "TSpinbox", "TCombobox", "TEntry"):
            return None
        x: Any = w
        while x is not None:
            if isinstance(x, ScrollFrame):
                try:
                    first, last = x.canvas.yview()
                    if first <= 0.0 and last >= 1.0:
                        return "break"
                    delta = linux if linux is not None else int(getattr(event, "delta", 0))
                    if delta == 0:
                        return None
                    step = -1 if delta > 0 else 1
                    if abs(delta) >= 240:
                        step *= 2
                    x.canvas.yview_scroll(step, "units")
                except tk.TclError:
                    pass
                return "break"
            x = getattr(x, "master", None)
        return None

    # ------------------------------------------------------- палитра команд
    def _palette_commands(self) -> List[Tuple[str, str, Callable[[], Any]]]:
        cmds: List[Tuple[str, str, Callable[[], Any]]] = []
        for route, label, icon, hotkey, _cls in self.registry:
            cmds.append((f"{icon}  Перейти: {label}", hotkey, lambda r=route: self.show(r)))
        cmds += [
            ("◈  ASCL: загрузить пример «сердце»", "heart.asc", lambda: self._act("ascl", "load_example", "heart.asc")),
            ("◈  ASCL: загрузить пример «роблокс»", "roblox_noob.asc", lambda: self._act("ascl", "load_example", "roblox_noob.asc")),
            ("◈  ASCL: промпт для нейросети", "LLM prompt", lambda: self._act("ascl", "show_prompt")),
            ("◈  ASCL: справка-инструкция", "instruct.md", lambda: self._act("ascl", "show_help")),
            ("✦  Текст: сгенерировать текст", "Марков", lambda: self._act("text", "generate")),
            ("✦  Текст: пример со встроенным корпусом", "корпус", lambda: self._act("text", "fill_corpus_builtin")),
            ("◐  Картинки: демо-картинка и сглаживание", "pixel art", lambda: self._act("image", "load_demo")),
            ("◐  Картинки: открыть изображение", "open image", lambda: self._act("image", "open_image")),
            ("⬢  3D: случайная форма", "random mesh", lambda: self._act("model", "randomize")),
            ("⬢  3D: сохранить PNG-рендер", "render", lambda: self._act("model", "save_render")),
            ("✹  Нейро-чат: вставить ASCL-промпт в системный", "ASCL prompt", lambda: self._act("neural", "set_system_prompt", ascl_mod.ASCL_SYSTEM_PROMPT)),
            ("✹  Нейро-чат: проверить связь", "test connection", lambda: self._act("neural", "test_connection")),
            ("✹  Нейро-чат: новый диалог", "chat reset", lambda: self._act("neural", "new_dialog")),
            ("⚙  Кухня: случайный цвет", "color random", lambda: self._act("toolbox", "random_color")),
            ("⚙  Кухня: сгенерировать пароли", "password", lambda: self._act("toolbox", "gen_passwords")),
            ("⚙  Кухня: 12 случайных имён", "names", lambda: self._act("toolbox", "gen_names")),
            ("?  Справка NEPHRO STUDIO", "F1 help", self.open_help),
            ("📁  Открыть папку настроек", "settings folder", self.open_settings_folder),
        ]
        return cmds

    def _act(self, route: str, action: str, *args: Any) -> None:
        self.show(route)
        view = self.get_view(route)

        def run() -> None:
            try:
                fn = getattr(view, action, None)
                if fn is not None:
                    fn(*args)
            except Exception as exc:  # noqa: BLE001
                self.set_status(f"Ошибка действия: {exc}", "err")
                messagebox.showerror("NEPHRO STUDIO", str(exc), parent=self)

        self.after(60, run)

    def open_command_palette(self) -> None:
        if self._palette_win is not None:
            try:
                self._palette_win.destroy()
            except tk.TclError:
                pass
            self._palette_win = None
            return
        all_cmds = self._palette_commands()
        win = tk.Toplevel(self)
        win.withdraw()
        win.overrideredirect(True)
        win.configure(bg=BORDER_HI)
        frame = tk.Frame(win, bg=CARD2)
        frame.pack(padx=1, pady=1)
        tk.Label(frame, text="  ПАЛИТРА КОМАНД", bg=CARD2, fg=MUTED, font=(FONT_UI_SM[0], 8, "bold")).pack(
            anchor="w", padx=10, pady=(8, 2))
        entry = ttk.Entry(frame, width=62, font=(FONT_UI[0], 12))
        entry.pack(fill="x", padx=10, pady=(2, 8))
        lb = tk.Listbox(frame, bg=CODE_BG, fg=TEXT, selectbackground=ACCENT, selectforeground="#ffffff",
                        bd=0, highlightthickness=0, font=FONT_UI, height=12, activestyle="none",
                        relief="flat")
        lb.pack(fill="both", expand=True, padx=10, pady=(0, 4))
        footer = tk.Label(frame, text="↑↓ — выбор · Enter — выполнить · Esc — закрыть", bg=CARD2, fg=DIM,
                          font=FONT_UI_SM)
        footer.pack(anchor="w", padx=10, pady=(0, 8))

        state: Dict[str, Any] = {"items": [], "sel": 0}

        def fill(query: str) -> None:
            q = (query or "").strip().lower()
            tokens = [t for t in q.split() if t]
            items = []
            for title, hint, cb in all_cmds:
                hay = f"{title} {hint}".lower()
                if all(tok in hay for tok in tokens):
                    items.append((title, hint, cb))
            state["items"] = items
            state["sel"] = 0
            lb.delete(0, "end")
            for title, hint, _cb in items:
                lb.insert("end", f"  {title}    {hint}")
            if items:
                lb.selection_set(0)
                lb.activate(0)

        def move(delta: int) -> None:
            items = state["items"]
            if not items:
                return
            state["sel"] = (state["sel"] + delta) % len(items)
            lb.selection_clear(0, "end")
            lb.selection_set(state["sel"])
            lb.activate(state["sel"])
            lb.see(state["sel"])

        def run_selected(_e: Any = None) -> str:
            items = state["items"]
            if not items:
                return "break"
            idx = lb.curselection()[0] if lb.curselection() else state["sel"]
            cb = items[idx][2]
            close()
            self.after(20, lambda: self._run_palette_cb(cb))
            return "break"

        def close(_e: Any = None) -> None:
            try:
                win.destroy()
            except tk.TclError:
                pass
            self._palette_win = None

        def on_key(e: Any) -> str:
            if e.keysym in ("Down", "Up"):
                move(1 if e.keysym == "Down" else -1)
                return "break"
            if e.keysym in ("Return", "KP_Enter"):
                return run_selected()
            if e.keysym == "Escape":
                close()
                return "break"
            return ""

        entry.bind("<KeyRelease>", lambda e: None if e.keysym in ("Up", "Down", "Return", "Escape") else fill(entry.get()))
        entry.bind("<Down>", lambda _e: (move(1), "break")[1])
        entry.bind("<Up>", lambda _e: (move(-1), "break")[1])
        entry.bind("<Return>", run_selected)
        entry.bind("<Escape>", close)
        lb.bind("<ButtonRelease-1>", lambda _e: (state.__setitem__("sel", lb.curselection()[0] if lb.curselection() else 0), lb.focus_set()))
        lb.bind("<Double-Button-1>", run_selected)
        lb.bind("<Return>", run_selected)
        lb.bind("<Escape>", close)
        win.bind("<FocusOut>", lambda _e: self.after(120, lambda: close() if win.focus_get() is None else None))

        fill("")
        win.update_idletasks()
        w, h = 560, 360
        px, py = self.winfo_rootx(), self.winfo_rooty()
        pw, ph = self.winfo_width(), self.winfo_height()
        x = px + max(0, (pw - w) // 2)
        y = py + max(30, int((ph - h) * 0.22))
        win.geometry(f"{w}x{h}+{x}+{y}")
        win.deiconify()
        win.lift()
        win.focus_force()
        entry.focus_set()
        self._palette_win = win

    def _run_palette_cb(self, cb: Callable[[], Any]) -> None:
        try:
            cb()
        except Exception as exc:  # noqa: BLE001
            self.set_status(f"Ошибка команды: {exc}", "err")
            messagebox.showerror("NEPHRO STUDIO", str(exc), parent=self)

    def open_settings_folder(self) -> None:
        path = config.config_dir()
        try:
            os.makedirs(path, exist_ok=True)
            if os.name == "nt":
                os.startfile(path)  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                import subprocess
                subprocess.Popen(["open", path])
            else:
                import subprocess
                subprocess.Popen(["xdg-open", path])
            self.set_status(f"Папка настроек: {path}", "info")
        except Exception as exc:  # noqa: BLE001
            messagebox.showinfo("NEPHRO STUDIO", f"Настройки лежат здесь:\n{path}\n\n({exc})", parent=self)

    # ------------------------------------------------------------- справка
    def open_help(self) -> None:
        if self._help_win is not None:
            try:
                self._help_win.lift()
                self._help_win.focus_force()
                return
            except tk.TclError:
                self._help_win = None
        win = tk.Toplevel(self)
        self._help_win = win
        win.title(f"NEPHRO STUDIO — справка (v{__version__})")
        win.configure(bg=BG)
        win.transient(self)
        win.geometry("1020x760")
        center_window(win, 1020, 760, parent=self)

        head = tk.Frame(win, bg=BG)
        head.pack(fill="x", padx=18, pady=(14, 8))
        tk.Label(head, text="Справка NEPHRO STUDIO", bg=BG, fg=TEXT, font=theme.FONT_H2).pack(side="left")
        tk.Label(head, text=f"{APP_NAME} · {APP_CODENAME} · v{__version__}", bg=BG, fg=MUTED,
                 font=FONT_UI_SM).pack(side="left", padx=12)

        body = tk.Frame(win, bg=BG)
        body.pack(fill="both", expand=True, padx=18, pady=(0, 16))
        side = tk.Frame(body, bg=PANEL, width=220)
        side.pack(side="left", fill="y")
        side.pack_propagate(False)
        right = tk.Frame(body, bg=CARD, highlightthickness=1, highlightbackground=BORDER)
        right.pack(side="left", fill="both", expand=True, padx=(10, 0))
        right.rowconfigure(0, weight=1)
        right.columnconfigure(0, weight=1)
        text = tk.Text(right, bg=CARD, fg=TEXT, bd=0, relief="flat", highlightthickness=0, wrap="word",
                       padx=22, pady=16, font=FONT_UI, insertbackground=CARD)
        text.grid(row=0, column=0, sticky="nsew")
        sb = ttk.Scrollbar(right, orient="vertical", command=text.yview, style="Card.Vertical.TScrollbar")
        sb.grid(row=0, column=1, sticky="ns")
        text.configure(yscrollcommand=sb.set)

        docs = self._help_docs()

        def show_doc(idx: int) -> None:
            for i, btn in enumerate(doc_buttons):
                btn.configure(bg=CARD2 if i == idx else PANEL, fg="#ffffff" if i == idx else TEXT_SOFT,
                              font=FONT_UI_B if i == idx else FONT_UI)
            title, md = docs[idx]
            text.configure(state="normal")
            text.delete("1.0", "end")
            try:
                ascl_mod.ascl_md.render(text, md)
            except Exception:  # noqa: BLE001
                text.insert("1.0", md)
                text.configure(state="disabled")
            text.yview_moveto(0.0)

        doc_buttons: List[tk.Button] = []
        for i, (title, _md) in enumerate(docs):
            b = tk.Button(side, text=title, command=lambda k=i: show_doc(k), bg=PANEL, fg=TEXT_SOFT,
                          activebackground=CARD_HI, activeforeground="#ffffff", relief="flat", bd=0,
                          anchor="w", justify="left", font=FONT_UI, padx=14, pady=10, cursor="hand2")
            b.pack(fill="x", padx=0, pady=0)
            doc_buttons.append(b)

        def on_close() -> None:
            self._help_win = None
            try:
                win.destroy()
            except tk.TclError:
                pass

        win.protocol("WM_DELETE_WINDOW", on_close)
        show_doc(0)

    def _help_docs(self) -> List[Tuple[str, str]]:
        docs: List[Tuple[str, str]] = []
        readme = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "README.md")
        readme_md = ""
        if os.path.isfile(readme):
            try:
                readme_md = open(readme, encoding="utf-8").read()
            except OSError:
                readme_md = ""
        if not readme_md:
            readme_md = "# NEPHRO STUDIO\n\nНейро-мастерская: ASCL, текст, сглаженные картинки, 3D-модели и чат с нейросетью.\n"
        docs.append(("Обзор мастерской", readme_md))
        try:
            instruct = ascl_mod.read_text(ascl_mod.INSTRUCT_PATH)
        except OSError:
            instruct = "# ASCL\n\nИнструкция не найдена."
        docs.append(("ASCL — инструкция", instruct))
        docs.append(("Горячие клавиши", HOTKEYS_MD))
        return docs

    def show_help_doc(self, path: str, title: str = "Справка") -> None:
        """Отдельное окно с одним Markdown-документом (используется ASCL-лабораторией)."""
        if not os.path.isfile(path):
            messagebox.showinfo("NEPHRO STUDIO", f"Документ не найден:\n{path}", parent=self)
            return
        try:
            md = ascl_mod.read_text(path)
        except OSError as exc:
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось прочитать документ:\n{exc}", parent=self)
            return
        win = tk.Toplevel(self)
        win.title(f"{title} — NEPHRO STUDIO")
        win.configure(bg=BG)
        win.transient(self)
        win.geometry("940x740")
        center_window(win, 940, 740, parent=self)
        tk.Label(win, text=title, bg=BG, fg=TEXT, font=theme.FONT_H2).pack(anchor="w", padx=18, pady=(14, 8))
        box = tk.Frame(win, bg=CARD, highlightthickness=1, highlightbackground=BORDER)
        box.pack(fill="both", expand=True, padx=18, pady=(0, 16))
        box.rowconfigure(0, weight=1)
        box.columnconfigure(0, weight=1)
        text = tk.Text(box, bg=CARD, fg=TEXT, bd=0, relief="flat", highlightthickness=0, wrap="word",
                       padx=22, pady=16, font=FONT_UI, insertbackground=CARD)
        text.grid(row=0, column=0, sticky="nsew")
        sb = ttk.Scrollbar(box, orient="vertical", command=text.yview, style="Card.Vertical.TScrollbar")
        sb.grid(row=0, column=1, sticky="ns")
        text.configure(yscrollcommand=sb.set)
        try:
            ascl_mod.ascl_md.render(text, md)
        except Exception:  # noqa: BLE001
            text.insert("1.0", md)
            text.configure(state="disabled")

    # -------------------------------------------------------------- закрытие
    def on_close(self) -> None:
        try:
            for route, view in self.views.items():
                try:
                    view.on_hide()
                except Exception:  # noqa: BLE001
                    pass
            neural = self.views.get("neural")
            if neural is not None and getattr(neural, "streaming", False):
                try:
                    neural.stop_event.set()
                except Exception:  # noqa: BLE001
                    pass
            self.save_settings(silent=True)
        finally:
            self.destroy()


def run_gui() -> int:
    dpi_awareness()
    app = NephroApp()
    app.mainloop()
    return 0
