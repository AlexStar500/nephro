"""ASCL-лаборатория: картинка ⇄ код, редактор с превью и примеры."""
from __future__ import annotations

import os
import re
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from typing import Any, Dict, List, Optional

from PIL import Image, ImageGrab, ImageTk

from .. import ascl as ascl_mod
from ..ascl import AsclError, FORMATS, COLOR_STYLES, RESAMPLES
from ..config import default_dir
from ..engines.imglab import checker
from ..theme import (
    ACCENT, BG, BORDER, BORDER_HI, CARD, CARD2, CODE_BG, CODE_FG, CYAN, ERR, FONT_H3, FONT_MONO,
    FONT_MONO_SM, FONT_UI, FONT_UI_B, FONT_UI_SM, GOOD, MUTED, PANEL, TEXT, TEXT_SOFT, WARN,
    get_text, make_button, make_text, set_text,
)
from .base import BaseView

IMAGE_TYPES = [("Картинки", "*.png *.jpg *.jpeg *.bmp *.gif *.webp *.tga *.ico *.ppm"), ("Все файлы", "*.*")]
ASC_TYPES = [("ASCL код", "*.asc *.txt"), ("Все файлы", "*.*")]
ZOOM_LEVELS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]
MAX_AUTO_COMPILE = 200_000
MAX_EDITOR_COMPILE = 800_000
MAX_CODE_INSERT = 6_000_000
GRID_MODES = ["auto", "cells", "fit"]
FORMS = ["standart", "custom"]
FMT_LIST = list(FORMATS.keys())
STYLE_LIST = list(COLOR_STYLES)


class AsclView(BaseView):
    route = "ascl"
    icon = "◈"
    title = "ASCL-лаборатория"
    subtitle = "A Script Capture Language: картинка ⇄ код, компилятор и декодер"

    # ------------------------------------------------------------------ build
    def build(self) -> None:
        self.vars: Dict[str, tk.Variable] = {}
        self.source_image: Optional[Image.Image] = None
        self.source_name: str = ""
        self.preview_img: Optional[Image.Image] = None
        self.last_compiled: Optional[Image.Image] = None
        self.doc: Any = None
        self.grid_data: Any = None
        self.zoom_idx = 0
        self._photo: Optional[ImageTk.PhotoImage] = None
        self._redraw_job: Optional[str] = None
        self._compile_job: Optional[str] = None

        self._build_toolbar()

        self.paned = tk.PanedWindow(self, orient="horizontal", bg=BORDER, sashwidth=5, bd=0,
                                    relief="flat", sashrelief="flat", opaqueresize=True)
        self.paned.pack(fill="both", expand=True, padx=16, pady=(0, 12))

        # ---------------- левая панель: превью ---------------- #
        left = tk.Frame(self.paned, bg=PANEL, highlightthickness=1, highlightbackground=BORDER)
        self.paned.add(left, minsize=360, stretch="always")
        self.preview_canvas = tk.Canvas(left, bg=CODE_BG, highlightthickness=0, bd=0)
        self.preview_canvas.pack(fill="both", expand=True)
        self.preview_canvas.bind("<Configure>", self._on_canvas_configure)
        self.preview_canvas.bind("<MouseWheel>", self._on_canvas_wheel)

        zbar = tk.Frame(left, bg=PANEL)
        zbar.pack(fill="x", padx=10, pady=8)
        make_button(zbar, "−", lambda: self.zoom_step(-1), kind="small", width=3).pack(side="left")
        make_button(zbar, "Вписать", self.zoom_fit, kind="small").pack(side="left", padx=4)
        make_button(zbar, "+", lambda: self.zoom_step(1), kind="small", width=3).pack(side="left")
        self.zoom_lbl = tk.Label(zbar, text="Вписать", bg=PANEL, fg=MUTED, font=FONT_MONO_SM)
        self.zoom_lbl.pack(side="left", padx=8)
        self.info_lbl = tk.Label(zbar, text="Картинки пока нет", bg=PANEL, fg=TEXT_SOFT, font=FONT_UI_SM,
                                 anchor="e")
        self.info_lbl.pack(side="right", fill="x", expand=True)

        # ---------------- правая панель ---------------- #
        right = tk.PanedWindow(self.paned, orient="vertical", bg=BORDER, sashwidth=5, bd=0,
                               relief="flat", sashrelief="flat", opaqueresize=True)
        self.right_paned = right
        self.paned.add(right, minsize=420, stretch="always")

        # --- опции --- #
        opts_card = tk.Frame(right, bg=CARD, highlightthickness=1, highlightbackground=BORDER)
        right.add(opts_card, minsize=230, stretch="never")
        o_head = tk.Frame(opts_card, bg=CARD)
        o_head.pack(fill="x", padx=14, pady=(10, 2))
        tk.Label(o_head, text="Параметры конвертера", bg=CARD, fg=TEXT, font=FONT_H3).pack(side="left")
        tk.Label(o_head, text="для «Картинка → Код»", bg=CARD, fg=MUTED,
                 font=FONT_UI_SM).pack(side="left", padx=10)
        grid = tk.Frame(opts_card, bg=CARD)
        grid.pack(fill="x", padx=14, pady=(4, 10))
        for c in (1, 3):
            grid.columnconfigure(c, weight=1)

        def add_field(parent: tk.Misc, r: int, c: int, label: str, widget: tk.Widget, width: int = 14) -> None:
            tk.Label(parent, text=label, bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w").grid(
                row=r, column=c, sticky="w", padx=(0 if c == 0 else 14, 6), pady=(4, 0))
            widget.grid(row=r, column=c + 1, sticky="ew", padx=(0, 0), pady=(4, 0))

        # Row 0
        self.var_grid = tk.StringVar(value="auto")
        add_field(grid, 0, 0, "Сетка", ttk.Combobox(grid, textvariable=self.var_grid, values=GRID_MODES,
                                                    state="readonly", width=10))
        self.var_cell = tk.StringVar(value="1")
        add_field(grid, 0, 2, "Блок px (cells)", ttk.Spinbox(grid, from_=1, to=4096, textvariable=self.var_cell, width=8))
        # Row 1
        self.var_cols = tk.StringVar(value="64")
        add_field(grid, 1, 0, "Ширина (cols, fit)", ttk.Spinbox(grid, from_=0, to=4096, textvariable=self.var_cols, width=10))
        self.var_resample = tk.StringVar(value="BOX")
        add_field(grid, 1, 2, "Фильтр", ttk.Combobox(grid, textvariable=self.var_resample, values=list(RESAMPLES),
                                                     state="readonly", width=10))
        # Row 2
        self.var_alpha = tk.StringVar(value="8")
        add_field(grid, 2, 0, "Порог α (0–255)", ttk.Spinbox(grid, from_=0, to=255, textvariable=self.var_alpha, width=10))
        self.var_form = tk.StringVar(value="standart")
        add_field(grid, 2, 2, "Форма", ttk.Combobox(grid, textvariable=self.var_form, values=FORMS,
                                                    state="readonly", width=10))
        # Row 3
        self.var_style = tk.StringVar(value="ascl")
        add_field(grid, 3, 0, "Цвет", ttk.Combobox(grid, textvariable=self.var_style, values=STYLE_LIST,
                                                   state="readonly", width=10))
        self.var_maxc = tk.StringVar(value="32")
        add_field(grid, 3, 2, "Макс. цветов", ttk.Spinbox(grid, from_=2, to=255, textvariable=self.var_maxc, width=10))
        # Row 4
        self.var_pixel = tk.StringVar(value="")
        add_field(grid, 4, 0, "<type> ячейки", ttk.Entry(grid, textvariable=self.var_pixel, width=12))
        self.var_fmt = tk.StringVar(value="png")
        add_field(grid, 4, 2, "Формат", ttk.Combobox(grid, textvariable=self.var_fmt, values=FMT_LIST,
                                                     state="readonly", width=10))
        # Row 5
        self.var_quality = tk.StringVar(value="90")
        add_field(grid, 5, 0, "Качество (1–100)", ttk.Spinbox(grid, from_=1, to=100, textvariable=self.var_quality, width=10))
        self.var_outname = tk.StringVar(value="")
        add_field(grid, 5, 2, "Имя файла", ttk.Entry(grid, textvariable=self.var_outname, width=14))
        # Row 6
        self.var_maxsrc = tk.StringVar(value=str(ascl_mod.Options.max_source))
        add_field(grid, 6, 0, "Лимит исходника (0=нет)", ttk.Spinbox(grid, from_=0, to=16384, increment=256,
                                                                      textvariable=self.var_maxsrc, width=10))
        checks = tk.Frame(grid, bg=CARD)
        checks.grid(row=7, column=0, columnspan=4, sticky="w", pady=(8, 0))
        self.var_auto = tk.BooleanVar(value=True)
        self.var_header = tk.BooleanVar(value=True)
        ttk.Checkbutton(checks, text="Автосборка превью", variable=self.var_auto, style="Card.TCheckbutton",
                        command=self._on_auto_toggle).pack(side="left")
        ttk.Checkbutton(checks, text="Шапка-комментарий в коде", variable=self.var_header,
                        style="Card.TCheckbutton").pack(side="left", padx=(18, 0))

        # --- редактор --- #
        ed_card = tk.Frame(right, bg=CARD, highlightthickness=1, highlightbackground=BORDER)
        right.add(ed_card, minsize=220, stretch="always")
        e_head = tk.Frame(ed_card, bg=CARD)
        e_head.pack(fill="x", padx=14, pady=(10, 6))
        tk.Label(e_head, text="Код ASCL", bg=CARD, fg=TEXT, font=FONT_H3).pack(side="left")
        self.code_status = tk.Label(e_head, text="", bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w")
        self.code_status.pack(side="left", padx=12, fill="x", expand=True)
        self.char_lbl = tk.Label(e_head, text="0 символов", bg=CARD, fg=MUTED, font=FONT_MONO_SM)
        self.char_lbl.pack(side="right")

        ed_wrap = tk.Frame(ed_card, bg=CARD)
        ed_wrap.pack(fill="both", expand=True, padx=12, pady=(0, 12))
        ed_wrap.rowconfigure(0, weight=1)
        ed_wrap.columnconfigure(0, weight=1)
        self.editor = make_text(ed_wrap, mono=True, wrap="none", undo=True, height=10)
        self.editor.grid(row=0, column=0, sticky="nsew")
        vs = ttk.Scrollbar(ed_wrap, orient="vertical", command=self.editor.yview, style="Card.Vertical.TScrollbar")
        vs.grid(row=0, column=1, sticky="ns")
        hs = ttk.Scrollbar(ed_wrap, orient="horizontal", command=self.editor.xview,
                           style="Card.Horizontal.TScrollbar")
        hs.grid(row=1, column=0, sticky="ew", pady=(2, 0))
        self.editor.configure(yscrollcommand=vs.set, xscrollcommand=hs.set)
        self.editor.tag_configure("errline", background="#3d1b2c")
        self.editor.tag_configure("tag", foreground="#7dd3fc")
        self.editor.tag_configure("comment", foreground="#6c7a9c")
        self.editor.tag_configure("dot", foreground=CYAN)
        self.editor.bind("<KeyRelease>", self._on_editor_key)
        self.editor.bind("<Control-Return>", self._hotkey_decode)
        self.editor.bind("<F5>", self._hotkey_compile)
        self.editor.bind("<Control-s>", self._hotkey_save_code)

        self._build_examples_menu()
        self._redraw_preview()
        self.after(250, self._place_sashes)

    def _place_sashes(self) -> None:
        try:
            if self.paned.winfo_width() > 200:
                self.paned.sash_place(0, 440, 0)
            if self.right_paned.winfo_height() > 200:
                self.right_paned.sash_place(0, 0, 255)
        except tk.TclError:
            pass

    def _build_toolbar(self) -> None:
        bar = tk.Frame(self, bg=BG)
        bar.pack(fill="x", padx=16, pady=(12, 8))
        row1 = tk.Frame(bar, bg=BG)
        row1.pack(fill="x")
        make_button(row1, "Открыть картинку", self.open_image, kind="small").pack(side="left", padx=(0, 6))
        make_button(row1, "Из буфера", self.paste_image, kind="small").pack(side="left", padx=(0, 6))
        make_button(row1, "Открыть .asc", self.open_code, kind="small").pack(side="left", padx=(0, 6))
        make_button(row1, "Сохранить .asc", self.save_code, kind="small").pack(side="left", padx=(0, 6))
        make_button(row1, "Сохранить картинку", self.save_image, kind="small").pack(side="left", padx=(0, 6))
        self.example_btn = make_button(row1, "Примеры ▾", self._show_examples_menu, kind="small")
        self.example_btn.pack(side="left", padx=(0, 6))
        make_button(row1, "Промпт для LLM", self.show_prompt, kind="small").pack(side="left", padx=(0, 6))
        make_button(row1, "Справка ASCL", self.show_help, kind="small").pack(side="left", padx=(0, 6))

        row2 = tk.Frame(bar, bg=BG)
        row2.pack(fill="x", pady=(8, 0))
        make_button(row2, "◈  Картинка → Код   (Ctrl+Enter)", self.decode_image_to_code, kind="accent").pack(
            side="left", padx=(0, 8))
        make_button(row2, "▣  Код → Картинка   (F5)", self.compile_code, kind="accent").pack(side="left", padx=(0, 8))
        make_button(row2, "Проверить код", self.validate_code).pack(side="left", padx=(0, 8))
        make_button(row2, "Очистить", self.clear_code, kind="small").pack(side="left", padx=(0, 8))

    def _build_examples_menu(self) -> None:
        self.examples_menu = tk.Menu(self, tearoff=0, bg=CARD2, fg=TEXT, activebackground=ACCENT,
                                     activeforeground="#ffffff", bd=0, font=FONT_UI)
        for name in ascl_mod.list_examples():
            self.examples_menu.add_command(label=name, command=lambda n=name: self.load_example(n))

    def _show_examples_menu(self) -> None:
        b = self.example_btn
        try:
            self.examples_menu.tk_popup(b.winfo_rootx(), b.winfo_rooty() + b.winfo_height())
        finally:
            try:
                self.examples_menu.grab_release()
            except tk.TclError:
                pass

    # ------------------------------------------------------------- настройки
    def collect_settings(self) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        for name, var in self.vars.items():
            try:
                out[name] = var.get()
            except tk.TclError:
                pass
        return out

    def apply_settings(self, data: Dict[str, Any]) -> None:
        if not self._built or not data:
            return
        for name, val in data.items():
            var = self.vars.get(name)
            if var is None:
                continue
            try:
                if isinstance(var, tk.BooleanVar):
                    var.set(bool(val))
                else:
                    var.set(str(val))
            except (tk.TclError, ValueError):
                pass

    def on_hide(self) -> None:
        self.app.settings["ascl"] = self.collect_settings()
        self.app.save_settings(silent=True)

    # --------------------------------------------------------------- превью
    def _on_canvas_configure(self, _e: Any = None) -> None:
        if self._redraw_job is not None:
            try:
                self.after_cancel(self._redraw_job)
            except tk.TclError:
                pass
        self._redraw_job = self.after(40, self._redraw_preview)

    def _on_canvas_wheel(self, e: Any) -> None:
        step = 1 if getattr(e, "delta", 0) > 0 else -1
        self.zoom_step(step)

    def _fit_scale(self, cw: int, ch: int) -> float:
        if self.preview_img is None:
            return 1.0
        w, h = self.preview_img.size
        return max(0.01, min((cw - 28) / max(1, w), (ch - 28) / max(1, h)))

    def zoom_step(self, direction: int) -> None:
        if self.preview_img is None:
            return
        cw, ch = self.preview_canvas.winfo_width(), self.preview_canvas.winfo_height()
        if cw < 10 or ch < 10:
            return
        if direction > 0:
            if self.zoom_idx == 0:
                fit = self._fit_scale(cw, ch)
                nxt = next((i for i, z in enumerate(ZOOM_LEVELS) if z >= fit * 1.35), len(ZOOM_LEVELS) - 1)
                self.zoom_idx = nxt
            else:
                self.zoom_idx = min(len(ZOOM_LEVELS) - 1, self.zoom_idx + 1)
        else:
            if self.zoom_idx == 0:
                fit = self._fit_scale(cw, ch)
                prev = next((i for i in range(len(ZOOM_LEVELS) - 1, -1, -1) if ZOOM_LEVELS[i] <= fit * 0.75), 0)
                self.zoom_idx = prev
            else:
                self.zoom_idx = max(0, self.zoom_idx - 1)
        # если после шага масштаб почти совпал с «вписать» — вернём авто-режим
        if self.zoom_idx != 0 and abs(ZOOM_LEVELS[self.zoom_idx] - self._fit_scale(cw, ch)) < 0.08:
            self.zoom_idx = 0
        self._redraw_preview()

    def zoom_fit(self) -> None:
        self.zoom_idx = 0
        self._redraw_preview()

    def _redraw_preview(self) -> None:
        self._redraw_job = None
        c = self.preview_canvas
        try:
            cw, ch = c.winfo_width(), c.winfo_height()
        except tk.TclError:
            return
        if cw < 20 or ch < 20:
            return
        c.delete("all")
        img = self.preview_img
        if img is None:
            c.create_text(cw // 2, ch // 2,
                          text="Здесь появится картинка.\n\nОткрой изображение (PNG/JPG/WebP) — и оно\nпревратится в ASCL-код, или загрузи пример\nи нажми F5.",
                          fill=MUTED, font=FONT_UI, justify="center")
            self.zoom_lbl.configure(text="Вписать")
            return
        rgba = img.convert("RGBA")
        w, h = rgba.size
        scale = self._fit_scale(cw, ch) if self.zoom_idx == 0 else ZOOM_LEVELS[self.zoom_idx]
        nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
        # защита от гигантских промежуточных картинок
        if nw > 6000 or nh > 6000:
            k = min(6000 / nw, 6000 / nh)
            nw, nh = max(1, int(nw * k)), max(1, int(nh * k))
        rs = Image.Resampling.NEAREST if (scale >= 2 or (w <= 24 and h <= 24)) else Image.Resampling.LANCZOS
        scaled = rgba.resize((nw, nh), rs)
        step = max(4, int(round(8 * min(scale, 4)))) if scale >= 1 else 6
        bg = checker((nw, nh), step=step, a=(36, 43, 68), b=(26, 32, 52))
        bg.paste(scaled, (0, 0), scaled)
        self._photo = ImageTk.PhotoImage(bg, master=c)
        x0 = max(4, (cw - nw) // 2)
        y0 = max(4, (ch - nh) // 2)
        c.create_image(x0, y0, anchor="nw", image=self._photo)
        c.create_rectangle(x0 - 1, y0 - 1, x0 + nw, y0 + nh, outline=BORDER_HI)
        if self.zoom_idx == 0:
            shown = f"Вписать · {scale:.2g}×" if scale < 1 else f"Вписать · {scale:.1f}×"
            self.zoom_lbl.configure(text=shown)
        else:
            self.zoom_lbl.configure(text=f"×{ZOOM_LEVELS[self.zoom_idx]:g}")

    def set_preview(self, img: Optional[Image.Image], info: str = "", reset_zoom: bool = True) -> None:
        self.preview_img = img
        if reset_zoom:
            self.zoom_idx = 0
        if info:
            self.info_lbl.configure(text=info)
        self._redraw_preview()

    # ---------------------------------------------------------------- код
    def _set_code(self, code: str) -> None:
        self.editor.delete("1.0", "end")
        self.editor.insert("1.0", code)
        self.editor.edit_reset()
        self.editor.see("1.0")
        self.char_lbl.configure(text=f"{len(code)} символов")

    def _on_editor_key(self, _e: Any = None) -> None:
        code_len = len(get_text(self.editor))
        self.char_lbl.configure(text=f"{code_len} символов")
        if self.var_auto.get() and code_len <= MAX_AUTO_COMPILE:
            if self._compile_job is not None:
                try:
                    self.after_cancel(self._compile_job)
                except tk.TclError:
                    pass
            self._compile_job = self.after(600, self._auto_compile)
        elif code_len > MAX_AUTO_COMPILE:
            self.code_status.configure(text="код большой — нажми F5 для сборки", fg=WARN)

    def _auto_compile(self) -> None:
        self._compile_job = None
        if self.var_auto.get():
            self.compile_code(silent=True)

    def _on_auto_toggle(self) -> None:
        if self.var_auto.get():
            self.compile_code(silent=True)

    def _code_error(self, msg: str) -> None:
        short = msg if len(msg) < 110 else msg[:107] + "…"
        self.code_status.configure(text=short, fg=ERR)
        try:
            self.editor.tag_remove("errline", "1.0", "end")
        except tk.TclError:
            return
        m = re.search(r"line\s+(\d+)", msg)
        if m:
            n = int(m.group(1))
            self.editor.tag_add("errline", f"{n}.0", f"{n}.end+1c")
            try:
                self.editor.see(f"{n}.0")
            except tk.TclError:
                pass

    def _code_ok(self, msg: str) -> None:
        self.code_status.configure(text=msg, fg=GOOD)
        try:
            self.editor.tag_remove("errline", "1.0", "end")
        except tk.TclError:
            pass

    def colorize(self) -> None:
        code = get_text(self.editor)
        if len(code) > 500_000:
            return
        for tag in ("tag", "comment", "dot"):
            self.editor.tag_remove(tag, "1.0", "end")
        for m in re.finditer(r"<[^<>\n]*>", code):
            self.editor.tag_add("tag", f"1.0+{m.start()}c", f"1.0+{m.end()}c")
        for m in re.finditer(r"//[^\n]*|/\*.*?\*/", code, re.S):
            self.editor.tag_add("comment", f"1.0+{m.start()}c", f"1.0+{m.end()}c")
        for m in re.finditer(r"(?<=[\s])\.(?=[\s;|]|$)", code, re.M):
            self.editor.tag_add("dot", f"1.0+{m.start()}c", f"1.0+{m.end()}c")

    def _hotkey_decode(self, _e: Any = None) -> str:
        self.decode_image_to_code()
        return "break"

    def _hotkey_compile(self, _e: Any = None) -> str:
        self.compile_code()
        return "break"

    def _hotkey_save_code(self, _e: Any = None) -> str:
        self.save_code()
        return "break"

    def validate_code(self) -> None:
        code = get_text(self.editor)
        if not code.strip():
            self._code_error("Код пуст — вставь ASCL или загрузи пример.")
            return
        try:
            doc = ascl_mod.parse(code)
            grid = ascl_mod.build_grid(doc)
        except AsclError as exc:
            self._code_error(f"Ошибка ASCL: {exc}")
            self.app.set_status(f"ASCL: ошибка — {exc}", "err")
            return
        except Exception as exc:  # noqa: BLE001
            self._code_error(f"Ошибка: {exc}")
            return
        cols, rows = len(grid[0]), len(grid)
        sx, sy = doc.pixel
        msg = f"Код корректен: {cols}×{rows} ячеек → {cols * sx}×{rows * sy} px, форма {doc.form}"
        if doc.warnings:
            msg += " · " + "; ".join(doc.warnings)
        self._code_ok(msg)
        self.app.set_status("ASCL: " + msg, "good")

    def compile_code(self, silent: bool = False, _e: Any = None) -> Optional[Image.Image]:
        code = get_text(self.editor)
        if not code.strip():
            if not silent:
                self._code_error("Код пуст — вставь ASCL или загрузи пример.")
                self.app.set_status("ASCL: код пуст", "warn")
                return
            return None
        try:
            img, doc, grid = ascl_mod.compile_code(code)
        except AsclError as exc:
            self._code_error(f"Ошибка ASCL: {exc}")
            if not silent:
                self.app.set_status(f"ASCL: ошибка — {exc}", "err")
            return None
        except Exception as exc:  # noqa: BLE001
            self._code_error(f"Ошибка: {exc}")
            if not silent:
                self.app.set_status(f"ASCL: ошибка — {exc}", "err")
            return None
        self.doc = doc
        self.grid_data = grid
        self.last_compiled = img
        cols, rows = len(grid[0]), len(grid)
        sx, sy = doc.pixel
        warn = ("  ·  " + "; ".join(doc.warnings)) if doc.warnings else ""
        info = f"{cols}×{rows} → {cols * sx}×{rows * sy} px"
        self.set_preview(img, info + " · " + doc.form + "/" + doc.out_format)
        self.colorize()
        self._code_ok(f"OK · {len(code)} символов{warn}")
        if not silent:
            self.app.set_status(
                f"ASCL: собрано {info}  ·  форма {doc.form}  ·  {doc.out_format}{warn}", "good")
        return img

    # ----------------------------------------------------- картинка -> код
    def _int_var(self, var: tk.Variable, default: int, lo: Optional[int] = None,
                 hi: Optional[int] = None) -> int:
        try:
            v = int(round(float(str(var.get()).replace(",", "."))))
        except (ValueError, tk.TclError):
            v = default
        if lo is not None:
            v = max(lo, v)
        if hi is not None:
            v = min(hi, v)
        return v

    def _build_options(self) -> ascl_mod.Options:
        o = ascl_mod.Options(
            grid_mode=self.var_grid.get(),
            cell=self._int_var(self.var_cell, 1, 1, 4096),
            cols=self._int_var(self.var_cols, 64, 0, 4096),
            resample=self.var_resample.get(),
            alpha_threshold=self._int_var(self.var_alpha, 8, 0, 255),
            form=self.var_form.get(),
            color_style=self.var_style.get(),
            max_colors=self._int_var(self.var_maxc, 32, 2, 255),
            quality=self._int_var(self.var_quality, 90, 0, 100),
            out_name=self.var_outname.get().strip(),
            max_source=self._int_var(self.var_maxsrc, 2048, 0, 1_000_000),
            header=bool(self.var_header.get()),
        )
        o.out_format = self.var_fmt.get() if self.var_fmt.get() in FORMATS else "png"
        pix = re.findall(r"\d+", self.var_pixel.get() or "")
        if pix:
            px = max(1, min(512, int(pix[0])))
            py = max(1, min(512, int(pix[1]))) if len(pix) > 1 else px
            o.pixel_x, o.pixel_y = px, py
        return o.normalized()

    def open_image(self, path: Optional[str] = None) -> None:
        if not path:
            path = filedialog.askopenfilename(title="Открыть картинку", filetypes=IMAGE_TYPES,
                                              initialdir=self.app.last_dir("images"))
        if not path:
            return
        try:
            img = Image.open(path)
            img.load()
            img = img.convert("RGBA")
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось открыть картинку:\n{exc}", parent=self)
            return
        self.app.remember_dir("images", path)
        self.set_source_image(img, os.path.basename(path))
        self.app.set_status(f"ASCL: открыта картинка {os.path.basename(path)} ({img.width}×{img.height})", "info")
        self.after(30, self.decode_image_to_code)

    def set_source_image(self, img: Image.Image, name: str = "image.png") -> None:
        self.source_image = img.convert("RGBA")
        self.source_name = name
        self.doc = None
        self.last_compiled = None
        self.set_preview(self.source_image,
                         f"Исходник: {name}  ·  {img.width}×{img.height} px  ·  нажми «Картинка → Код»")

    def paste_image(self) -> None:
        try:
            data = ImageGrab.grabclipboard()
        except Exception as exc:  # noqa: BLE001
            data = None
            self.app.set_status(f"ASCL: буфер обмена недоступен — {exc}", "warn")
        if isinstance(data, Image.Image):
            self.set_source_image(data.convert("RGBA"), "clipboard.png")
            self.app.set_status("ASCL: картинка взята из буфера обмена", "info")
            self.after(30, self.decode_image_to_code)
        elif isinstance(data, list) and data:
            p = data[0]
            if os.path.isfile(p) and p.lower().endswith(ascl_mod.IMAGE_EXTS):
                self.open_image(p)
            else:
                self.app.set_status("ASCL: в буфере не картинка", "warn")
        elif data is None:
            self.app.set_status("ASCL: в буфере нет картинки (скопируй изображение и повтори)", "warn")

    def decode_image_to_code(self) -> None:
        if self.source_image is None:
            self.app.set_status("ASCL: сначала открой картинку (или возьми из буфера)", "warn")
            return
        try:
            opts = self._build_options()
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Некорректные параметры:\n{exc}", parent=self)
            return
        img = self.source_image
        name = self.source_name

        def work() -> str:
            return ascl_mod.image_to_ascl(img, opts, source=name)

        def done(code: str) -> None:
            notes = "; ".join(opts.notes or [])
            if len(code) > MAX_CODE_INSERT:
                self.app.set_status(
                    f"ASCL: код слишком большой для редактора ({len(code)} символов) — используй CLI", "err")
                return
            self._set_code(code)
            self.colorize()
            msg = f"Картинка → код: {len(code)} символов"
            if notes:
                msg += f"  ·  {notes}"
            self._code_ok(msg if len(msg) < 110 else msg[:107] + "…")
            if len(code) <= MAX_EDITOR_COMPILE:
                self.compile_code(silent=True)
                self.app.set_status(f"ASCL: {msg}", "good")
            else:
                self.set_preview(img, f"Исходник: {name}  ·  {img.width}×{img.height} px")
                self.code_status.configure(text="код большой — нажми F5 для сборки превью", fg=WARN)
                self.app.set_status(f"ASCL: {msg}  ·  код большой, нажми F5 для сборки превью", "warn")

        self.run_async(work, done, busy_text="ASCL: картинка → код…")

    # ----------------------------------------------------------- файлы/меню
    def load_example(self, name: str) -> None:
        try:
            code = ascl_mod.example_code(name)
        except OSError as exc:
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось прочитать пример:\n{exc}", parent=self)
            return
        self._set_code(code)
        self.colorize()
        self.compile_code(silent=True)
        self.app.set_status(f"ASCL: загружен пример {name}", "good")

    def load_code(self, code: str, source: str = "") -> None:
        """Вызывается из других разделов: показать код в лаборатории."""
        self._set_code(code)
        self.colorize()
        self.compile_code(silent=True)
        self.app.set_status(f"ASCL: код загружен{' — ' + source if source else ''}", "good")

    def load_image(self, img: Image.Image, name: str = "image.png") -> None:
        """Вызывается из других разделов: открыть картинку и сразу получить код."""
        self.set_source_image(img.convert("RGBA"), name)
        self.after(60, self.decode_image_to_code)

    def open_code(self, path: Optional[str] = None) -> None:
        if not path:
            path = filedialog.askopenfilename(title="Открыть .asc", filetypes=ASC_TYPES,
                                              initialdir=self.app.last_dir("ascl"))
        if not path:
            return
        try:
            code = ascl_mod.read_text(path)
        except OSError as exc:
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось открыть файл:\n{exc}", parent=self)
            return
        self.app.remember_dir("ascl", path)
        self._set_code(code)
        self.colorize()
        self.compile_code(silent=True)
        self.app.set_status(f"ASCL: открыт файл {os.path.basename(path)} ({len(code)} символов)", "good")

    def save_code(self, path: Optional[str] = None) -> None:
        code = get_text(self.editor)
        if not path:
            path = filedialog.asksaveasfilename(
                title="Сохранить ASCL-код", defaultextension=".asc",
                initialfile="picture.asc", filetypes=ASC_TYPES, initialdir=self.app.last_dir("ascl"))
        if not path:
            return
        try:
            with open(path, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(code)
        except OSError as exc:
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось сохранить:\n{exc}", parent=self)
            return
        self.app.remember_dir("ascl", path)
        self.app.set_status(f"ASCL: код сохранён — {path}", "good")

    def save_image(self, path: Optional[str] = None) -> None:
        if self.last_compiled is None or self.doc is None:
            if self.compile_code(silent=True) is None:
                self.app.set_status("ASCL: нечего сохранять — сначала собери картинку из кода (F5)", "warn")
                return
        fmt = self.var_fmt.get() if self.var_fmt.get() in FORMATS else "png"
        if not path:
            ext = "jpg" if fmt in ("jpg", "jpeg") else fmt
            path = filedialog.asksaveasfilename(
                title="Сохранить картинку", defaultextension=f".{ext}", initialfile=f"picture.{ext}",
                filetypes=[("Картинка", f"*.{ext}"), ("Все файлы", "*.*")],
                initialdir=self.app.last_dir("ascl"))
        if not path:
            return
        ext = path.rsplit(".", 1)[-1].lower() if "." in os.path.basename(path) else fmt
        if ext == "jpeg":
            ext = "jpg"
        if ext not in FORMATS:
            ext = "png"
        try:
            doc = self.doc
            q = self._int_var(self.var_quality, 0, 0, 100)
            doc.quality = q if q > 0 and ext in ("jpg", "webp") else None
            written, pil_fmt = ascl_mod.save_image(self.last_compiled, doc, path, ext)
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось сохранить картинку:\n{exc}", parent=self)
            return
        self.app.remember_dir("ascl", path)
        self.app.set_status(f"ASCL: картинка сохранена — {written} [{pil_fmt}]", "good")

    def clear_code(self) -> None:
        self._set_code("")
        self.code_status.configure(text="", fg=MUTED)
        self.last_compiled = None
        self.doc = None
        self.set_preview(None, "Картинки пока нет")
        self.app.set_status("ASCL: редактор очищен", "info")

    # ------------------------------------------------------- окна-помощники
    def show_prompt(self) -> None:
        win = tk.Toplevel(self)
        win.title("ASCL-промпт для нейросети — NEPHRO STUDIO")
        win.configure(bg=BG)
        win.transient(self.app)
        win.geometry("820x700")
        tk.Label(win, text="ASCL-промпт для нейросети", bg=BG, fg=TEXT, font=FONT_H3).pack(
            anchor="w", padx=16, pady=(14, 2))
        tk.Label(win, text="Вставь это в системный промпт чата (или в промпт своей модели) — и она начнёт рисовать картинки кодом ASCL.",
                 bg=BG, fg=MUTED, font=FONT_UI_SM).pack(anchor="w", padx=16)
        txt = make_text(win, mono=False, wrap="word", height=24)
        txt.pack(fill="both", expand=True, padx=16, pady=12)
        txt.insert("1.0", ascl_mod.ASCL_SYSTEM_PROMPT)

        def copy() -> None:
            self.clipboard_clear()
            self.clipboard_append(ascl_mod.ASCL_SYSTEM_PROMPT)
            self.app.set_status("ASCL-промпт скопирован в буфер", "good")

        bar = tk.Frame(win, bg=BG)
        bar.pack(fill="x", padx=16, pady=(0, 14))
        make_button(bar, "Скопировать", copy, kind="accent").pack(side="left")
        make_button(bar, "Отправить в Нейро-чат", self._send_prompt_to_chat).pack(side="left", padx=8)
        make_button(bar, "Закрыть", win.destroy).pack(side="right")

    def _send_prompt_to_chat(self) -> None:
        try:
            neural = self.app.get_view("neural")
            neural.set_system_prompt(ascl_mod.ASCL_SYSTEM_PROMPT)
            self.app.show("neural")
            self.app.set_status("ASCL-промпт установлен в системный промпт Нейро-чата", "good")
        except Exception as exc:  # noqa: BLE001
            self.app.set_status(f"Не удалось передать промпт: {exc}", "err")

    def show_help(self) -> None:
        self.app.show_help_doc(ascl_mod.INSTRUCT_PATH, "ASCL — инструкция")
