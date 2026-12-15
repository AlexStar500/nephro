"""Базовый экран, редактор параметров и общие помощники для вьюх."""
from __future__ import annotations

import queue
import threading
import tkinter as tk
from tkinter import messagebox, ttk
from typing import Any, Callable, Dict, List, Optional

from ..theme import (
    BG, CARD, CARD2, MUTED, TEXT, TEXT_SOFT, BORDER, FONT_UI_SM, FONT_UI_SM_B, FONT_UI,
)


class BaseView(ttk.Frame):
    route = ""
    title = ""
    subtitle = ""
    icon = ""
    card_bg = "TFrame"

    def __init__(self, master: tk.Misc, app: Any) -> None:
        super().__init__(master, style="Bg.TFrame")
        self.app = app
        self._built = False
        self._task_busy = False

    # --- жизненный цикл ---------------------------------------------------- #
    def build(self) -> None:  # pragma: no cover - переопределяется
        raise NotImplementedError

    def ensure_built(self) -> None:
        if not self._built:
            self.build()
            self._built = True

    def on_show(self) -> None:
        pass

    def on_hide(self) -> None:
        pass

    def collect_settings(self) -> Dict[str, Any]:
        return {}

    def apply_settings(self, data: Dict[str, Any]) -> None:
        pass

    # --- фоновые задачи ---------------------------------------------------- #
    def run_async(
        self,
        work: Callable[[], Any],
        on_done: Callable[[Any], None],
        on_error: Optional[Callable[[Exception], None]] = None,
        busy_text: str = "Выполняется…",
    ) -> None:
        """Запускает тяжёлую операцию в потоке и возвращает результат в UI-поток."""
        if self._task_busy:
            self.app.set_status("Подожди, предыдущая операция ещё выполняется…", "warn")
            return
        self._task_busy = True
        self.app.set_status(busy_text, "busy")
        self.app.set_progress(True)
        q: "queue.Queue[Any]" = queue.Queue()

        def runner() -> None:
            try:
                q.put(("ok", work()))
            except Exception as exc:  # noqa: BLE001
                q.put(("err", exc))

        threading.Thread(target=runner, daemon=True).start()

        def poll() -> None:
            try:
                kind, payload = q.get_nowait()
            except queue.Empty:
                self.after(25, poll)
                return
            self._task_busy = False
            self.app.set_progress(False)
            if kind == "ok":
                try:
                    on_done(payload)
                except Exception as exc:  # noqa: BLE001
                    self._handle_task_error(exc, on_error)
            else:
                self._handle_task_error(payload, on_error)

        self.after(25, poll)

    def _handle_task_error(self, exc: Exception, on_error: Optional[Callable[[Exception], None]]) -> None:
        if on_error is not None:
            on_error(exc)
            return
        msg = str(exc) or exc.__class__.__name__
        self.app.set_status(f"Ошибка: {msg.splitlines()[0]}", "err")
        messagebox.showerror("NEPHRO STUDIO", msg, parent=self)


class ParamEditor(tk.Frame):
    """Динамическая форма параметров по спецификации из движка.

    spec = [{"name", "label", "type": int|float|bool|choice|text, "default", "min", "max", "step", "choices"}]
    """

    def __init__(self, master: tk.Misc, spec: Optional[List[Dict[str, Any]]] = None, *, bg: str = CARD,
                 check_style: str = "Card.TCheckbutton"):
        super().__init__(master, bg=bg)
        self.bg = bg
        self.check_style = check_style
        self.spec: List[Dict[str, Any]] = []
        self.vars: Dict[str, tk.Variable] = {}
        self.widgets: Dict[str, tk.Widget] = {}
        self.build(spec or [])

    def build(self, spec: List[Dict[str, Any]]) -> None:
        for w in self.winfo_children():
            w.destroy()
        self.vars.clear()
        self.widgets.clear()
        self.spec = list(spec or [])
        if not self.spec:
            tk.Label(self, text="Параметров нет — можно применять.", bg=self.bg, fg=MUTED,
                     font=FONT_UI_SM).grid(row=0, column=0, sticky="w", pady=2)
            return
        self.columnconfigure(1, weight=1)
        for r, p in enumerate(self.spec):
            name = p["name"]
            typ = p.get("type", "float")
            label = p.get("label", name)
            tk.Label(self, text=label, bg=self.bg, fg=TEXT_SOFT, font=FONT_UI_SM, anchor="w",
                     justify="left").grid(row=r, column=0, sticky="w", padx=(0, 10), pady=3)
            if typ == "int":
                var: tk.Variable = tk.IntVar(value=int(p.get("default", 0)))
                w: tk.Widget = ttk.Spinbox(
                    self, from_=p.get("min", -10**9), to=p.get("max", 10**9),
                    increment=p.get("step", 1), textvariable=var, width=9,
                )
                w.grid(row=r, column=1, sticky="ew", pady=3)
            elif typ == "float":
                var = tk.StringVar(value=_fmt_num(p.get("default", 0.0)))
                w = ttk.Spinbox(
                    self, from_=p.get("min", -10**9), to=p.get("max", 10**9),
                    increment=p.get("step", 0.1), textvariable=var, width=9,
                )
                w.grid(row=r, column=1, sticky="ew", pady=3)
            elif typ == "bool":
                var = tk.BooleanVar(value=bool(p.get("default", False)))
                w = ttk.Checkbutton(self, variable=var, style=self.check_style, text="вкл")
                w.grid(row=r, column=1, sticky="w", pady=3)
            elif typ == "choice":
                choices = list(p.get("choices") or [""])
                var = tk.StringVar(value=str(p.get("default", choices[0])))
                w = ttk.Combobox(self, textvariable=var, values=choices, state="readonly", width=11)
                w.grid(row=r, column=1, sticky="ew", pady=3)
            else:
                var = tk.StringVar(value=str(p.get("default", "")))
                w = ttk.Entry(self, textvariable=var, width=12)
                w.grid(row=r, column=1, sticky="ew", pady=3)
            self.vars[name] = var
            self.widgets[name] = w

    def values(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        for p in self.spec:
            name = p["name"]
            typ = p.get("type", "float")
            var = self.vars.get(name)
            if var is None:
                continue
            raw = var.get()
            try:
                if typ == "int":
                    v: Any = int(round(float(raw)))
                    if "min" in p:
                        v = max(int(p["min"]), min(int(p["max"]), v))
                elif typ == "float":
                    v = float(str(raw).replace(",", "."))
                    if "min" in p:
                        v = max(float(p["min"]), min(float(p["max"]), v))
                elif typ == "bool":
                    v = bool(raw)
                else:
                    v = str(raw)
            except (ValueError, TypeError):
                v = p.get("default")
            out[name] = v
        return out

    def set_values(self, values: Dict[str, Any]) -> None:
        for name, val in (values or {}).items():
            var = self.vars.get(name)
            if var is None:
                continue
            p = next((x for x in self.spec if x["name"] == name), {})
            typ = p.get("type", "float")
            try:
                if typ == "int":
                    var.set(int(round(float(val))))
                elif typ == "float":
                    var.set(_fmt_num(float(val)))
                elif typ == "bool":
                    var.set(bool(val))
                else:
                    var.set(str(val))
            except (ValueError, TypeError):
                pass


def _fmt_num(v: Any) -> str:
    try:
        f = float(v)
        if f == int(f):
            return str(int(f))
        return str(round(f, 4))
    except (ValueError, TypeError):
        return str(v)


def ghost_label(master: tk.Misc, text: str, *, bg: str = CARD, fg: str = MUTED, size: int = 9) -> tk.Label:
    return tk.Label(master, text=text, bg=bg, fg=fg, font=(FONT_UI_SM[0], size), anchor="w", justify="left")
