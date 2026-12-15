"""Кухня инструментов: цвет и палитры, кодировки/JSON/хеши, пароли/UUID/имена/числа."""
from __future__ import annotations

import os
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from typing import Any, Dict, List, Optional

from PIL import Image

from ..engines import palette, textgen, tools
from ..theme import (
    ACCENT, ACCENT_HI, BG, BORDER, BORDER_HI, CARD, CARD2, CODE_BG, CYAN, DIM, ERR, FONT_H2, FONT_H3,
    FONT_MONO, FONT_MONO_SM, FONT_UI, FONT_UI_B, FONT_UI_SM, GOOD, MUTED, PINK, TEXT, TEXT_SOFT, WARN,
    ScrollFrame, card, get_text, make_button, make_text, set_text,
)
from .base import BaseView

IMAGE_TYPES = [("Картинки", "*.png *.jpg *.jpeg *.bmp *.gif *.webp"), ("Все файлы", "*.*")]


class ToolboxView(BaseView):
    route = "toolbox"
    icon = "⚙"
    title = "Кухня инструментов"
    subtitle = "Цвет, палитры, кодировки, JSON, хеши, пароли, UUID, имена и системы счисления"

    def build(self) -> None:
        self.nb = ttk.Notebook(self)
        self.nb.pack(fill="both", expand=True, padx=16, pady=(10, 12))
        self.tab_color = ttk.Frame(self.nb, style="Bg.TFrame")
        self.tab_text = ttk.Frame(self.nb, style="Bg.TFrame")
        self.tab_gen = ttk.Frame(self.nb, style="Bg.TFrame")
        self.nb.add(self.tab_color, text="  🎨  Цвет и палитры  ")
        self.nb.add(self.tab_text, text="  🔤  Текст-утилиты  ")
        self.nb.add(self.tab_gen, text="  ⚡  Генератор  ")
        self._build_color()
        self._build_text_tools()
        self._build_generator()

    # ====================================================================== #
    #  Цвет
    # ====================================================================== #
    def _build_color(self) -> None:
        root = self.tab_color
        self._col_guard = False
        self.col_r = tk.IntVar(value=139)
        self.col_g = tk.IntVar(value=92)
        self.col_b = tk.IntVar(value=246)
        self.hex_var = tk.StringVar(value="#8B5CF6")
        self.hex2_var = tk.StringVar(value="#0B0F1A")

        sf = ScrollFrame(root, bg=BG)
        sf.pack(fill="both", expand=True)
        wrap = sf.inner
        wrap.columnconfigure(0, weight=1, uniform="c")
        wrap.columnconfigure(1, weight=1, uniform="c")

        # --- основной цвет --- #
        c1 = card(wrap, bg=CARD)
        c1.grid(row=0, column=0, sticky="nsew", padx=(4, 6), pady=(12, 6))
        i1 = tk.Frame(c1, bg=CARD)
        i1.pack(fill="both", expand=True, padx=16, pady=14)
        tk.Label(i1, text="Цвет", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        top = tk.Frame(i1, bg=CARD)
        top.pack(fill="x")
        self.color_swatch = tk.Label(top, text="", bg="#8B5CF6", width=10, height=4, bd=0,
                                     highlightthickness=1, highlightbackground=BORDER_HI)
        self.color_swatch.pack(side="left", padx=(0, 14))
        top_r = tk.Frame(top, bg=CARD)
        top_r.pack(side="left", fill="x", expand=True)
        tk.Label(top_r, text="HEX", bg=CARD, fg=MUTED, font=FONT_UI_SM).pack(anchor="w")
        hex_row = tk.Frame(top_r, bg=CARD)
        hex_row.pack(fill="x", pady=(2, 8))
        self.hex_entry = ttk.Entry(hex_row, textvariable=self.hex_var, width=10, font=FONT_MONO)
        self.hex_entry.pack(side="left")
        self.hex_entry.bind("<Return>", lambda _e: self._hex_entered())
        self.hex_entry.bind("<FocusOut>", lambda _e: self._hex_entered())
        make_button(hex_row, "OK", self._hex_entered, kind="small").pack(side="left", padx=(6, 0))
        make_button(top_r, "Случайный цвет", self.random_color, kind="small").pack(anchor="w")

        sliders = tk.Frame(i1, bg=CARD)
        sliders.pack(fill="x", pady=(14, 4))
        self.rgb_val_lbls: Dict[str, tk.Label] = {}
        for ch, var, color in (("R", self.col_r, "#ff6b6b"), ("G", self.col_g, "#4ade80"), ("B", self.col_b, "#60a5fa")):
            row = tk.Frame(sliders, bg=CARD)
            row.pack(fill="x", pady=3)
            tk.Label(row, text=ch, bg=CARD, fg=color, font=FONT_UI_B, width=2).pack(side="left")
            sc = tk.Scale(row, from_=0, to=255, orient="horizontal", variable=var, showvalue=False,
                          command=lambda _v: self._rgb_changed(), bg=CARD, fg=TEXT, troughcolor=CODE_BG,
                          activebackground=ACCENT_HI, highlightthickness=0, bd=0, sliderrelief="flat",
                          length=190, width=10, sliderlength=16)
            sc.pack(side="left", fill="x", expand=True, padx=6)
            vl = tk.Label(row, text="0", bg=CARD, fg=TEXT_SOFT, font=FONT_MONO_SM, width=4, anchor="e")
            vl.pack(side="left")
            self.rgb_val_lbls[ch] = vl
        self.color_readout = tk.Label(i1, text="", bg=CARD, fg=TEXT_SOFT, font=FONT_MONO_SM, anchor="w",
                                      justify="left")
        self.color_readout.pack(fill="x", pady=(8, 8))
        crow = tk.Frame(i1, bg=CARD)
        crow.pack(fill="x")
        make_button(crow, "Скопировать HEX", lambda: self._copy_text(self.hex_var.get(), "HEX скопирован"),
                    kind="small").pack(side="left")

        # --- гармония --- #
        c2 = card(wrap, bg=CARD)
        c2.grid(row=0, column=1, sticky="nsew", padx=(6, 4), pady=(12, 6))
        i2 = tk.Frame(c2, bg=CARD)
        i2.pack(fill="both", expand=True, padx=16, pady=14)
        tk.Label(i2, text="Гармония палитры", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        self.scheme_labels = {lbl: key for key, lbl in palette.HARMONY_SCHEMES}
        self.scheme_var = tk.StringVar(value=palette.HARMONY_SCHEMES[1][1])
        sc_combo = ttk.Combobox(i2, textvariable=self.scheme_var, values=[lbl for _, lbl in palette.HARMONY_SCHEMES],
                                state="readonly", width=30)
        sc_combo.pack(fill="x")
        sc_combo.bind("<<ComboboxSelected>>", lambda _e: self._update_harmony())
        self.harmony_row = tk.Frame(i2, bg=CARD)
        self.harmony_row.pack(fill="x", pady=(12, 6))
        tk.Label(i2, text="Клик по цвету копирует HEX в буфер обмена.", bg=CARD, fg=MUTED,
                 font=FONT_UI_SM, anchor="w").pack(fill="x")

        # --- контраст --- #
        c3 = card(wrap, bg=CARD)
        c3.grid(row=1, column=0, sticky="nsew", padx=(4, 6), pady=(6, 12))
        i3 = tk.Frame(c3, bg=CARD)
        i3.pack(fill="both", expand=True, padx=16, pady=14)
        tk.Label(i3, text="Контраст текста (WCAG)", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        krow = tk.Frame(i3, bg=CARD)
        krow.pack(fill="x")
        tk.Label(krow, text="Цвет текста", bg=CARD, fg=MUTED, font=FONT_UI_SM).pack(side="left")
        e2 = ttk.Entry(krow, textvariable=self.hex2_var, width=10, font=FONT_MONO)
        e2.pack(side="left", padx=8)
        e2.bind("<Return>", lambda _e: self._update_contrast())
        e2.bind("<FocusOut>", lambda _e: self._update_contrast())
        make_button(krow, "Поменять местами", self._swap_contrast, kind="small").pack(side="left")
        self.contrast_sample = tk.Label(i3, text="Aa  Пример текста", bg="#8B5CF6", fg="#0B0F1A",
                                        font=FONT_H2, padx=14, pady=10)
        self.contrast_sample.pack(fill="x", pady=(12, 8))
        self.contrast_lbl = tk.Label(i3, text="", bg=CARD, fg=TEXT_SOFT, font=FONT_UI_SM, anchor="w",
                                     justify="left", wraplength=430)
        self.contrast_lbl.pack(fill="x")

        # --- палитра из картинки --- #
        c4 = card(wrap, bg=CARD)
        c4.grid(row=1, column=1, sticky="nsew", padx=(6, 4), pady=(6, 12))
        i4 = tk.Frame(c4, bg=CARD)
        i4.pack(fill="both", expand=True, padx=16, pady=14)
        tk.Label(i4, text="Палитра из картинки", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        p_row = tk.Frame(i4, bg=CARD)
        p_row.pack(fill="x")
        make_button(p_row, "Загрузить картинку…", self.palette_from_image, kind="small").pack(side="left", padx=(0, 8))
        tk.Label(p_row, text="цветов:", bg=CARD, fg=MUTED, font=FONT_UI_SM).pack(side="left")
        self.pal_count = tk.StringVar(value="8")
        ttk.Spinbox(p_row, from_=3, to=16, textvariable=self.pal_count, width=4,
                    command=self._repalette).pack(side="left", padx=(6, 0))
        self.pal_file_lbl = tk.Label(i4, text="Картинка не выбрана", bg=CARD, fg=MUTED, font=FONT_UI_SM,
                                     anchor="w", justify="left", wraplength=420)
        self.pal_file_lbl.pack(fill="x", pady=(8, 6))
        self.pal_row = tk.Frame(i4, bg=CARD)
        self.pal_row.pack(fill="x", pady=(4, 0))
        self._last_pal_img: Optional[Image.Image] = None
        self._pal_hexes: List[str] = []

        self._rgb_changed()
        self.after(120, sf.refresh)

    def _rgb_changed(self) -> None:
        if self._col_guard:
            return
        try:
            r, g, b = self.col_r.get(), self.col_g.get(), self.col_b.get()
        except tk.TclError:
            return
        self._apply_color((r, g, b), from_sliders=True)

    def _apply_color(self, rgb: Any, from_sliders: bool = False) -> None:
        self._col_guard = True
        try:
            r, g, b = (max(0, min(255, int(v))) for v in rgb)
            if not from_sliders:
                self.col_r.set(r)
                self.col_g.set(g)
                self.col_b.set(b)
            hx = palette.rgb_to_hex((r, g, b))
            self.hex_var.set(hx)
            self.color_swatch.configure(bg=hx)
            self.rgb_val_lbls["R"].configure(text=str(r))
            self.rgb_val_lbls["G"].configure(text=str(g))
            self.rgb_val_lbls["B"].configure(text=str(b))
            h, s, l = palette.rgb_to_hsl((r, g, b))
            hv, sv, vv = palette.rgb_to_hsv((r, g, b))
            self.color_readout.configure(
                text=f"RGB   {r}, {g}, {b}\nHSL   {h}°, {s}%, {l}%\nHSV   {hv}°, {sv}%, {vv}%\nHEX   {hx}")
            self._update_harmony()
            self._update_contrast()
        finally:
            self._col_guard = False

    def _hex_entered(self) -> None:
        if self._col_guard:
            return
        try:
            rgb = palette.parse_color(self.hex_var.get())
        except ValueError as exc:
            if self.hex_var.get().strip().upper() != palette.rgb_to_hex((self.col_r.get(), self.col_g.get(), self.col_b.get())):
                self.app.set_status(f"Цвет не распознан: {exc}", "err")
            return
        self._apply_color(rgb)

    def random_color(self) -> None:
        import random
        self._apply_color((random.randrange(256), random.randrange(256), random.randrange(256)))
        self.app.set_status(f"Случайный цвет: {self.hex_var.get()}", "info")

    def _update_harmony(self) -> None:
        for w in self.harmony_row.winfo_children():
            w.destroy()
        scheme = self.scheme_labels.get(self.scheme_var.get(), "analogous")
        try:
            colors = palette.harmony(self.hex_var.get(), scheme)
        except ValueError:
            colors = []
        for hx in colors:
            col = tk.Frame(self.harmony_row, bg=CARD)
            col.pack(side="left", padx=(0, 6))
            sw = tk.Label(col, text="", bg=hx, width=5, height=2, bd=0, highlightthickness=1,
                          highlightbackground=BORDER_HI, cursor="hand2")
            sw.pack()
            sw.bind("<Button-1>", lambda _e, h=hx: self._copy_text(h, f"{h} скопирован"))
            lbl = tk.Label(col, text=hx, bg=CARD, fg=TEXT_SOFT, font=(FONT_MONO_SM[0], 8), cursor="hand2")
            lbl.pack(pady=(3, 0))
            lbl.bind("<Button-1>", lambda _e, h=hx: self._copy_text(h, f"{h} скопирован"))

    def _swap_contrast(self) -> None:
        a = self.hex_var.get()
        b = self.hex2_var.get().strip()
        self.hex2_var.set(a)
        try:
            rgb = palette.parse_color(b)
            self._apply_color(rgb)
        except ValueError:
            self._update_contrast()
            return
        self._update_contrast()

    def _update_contrast(self) -> None:
        try:
            rgb1 = palette.parse_color(self.hex_var.get())
            rgb2 = palette.parse_color(self.hex2_var.get())
        except ValueError:
            self.contrast_lbl.configure(text="Второй цвет не распознан. Пример: #0B0F1A или white.")
            return
        hx2 = palette.rgb_to_hex(rgb2)
        self.hex2_var.set(hx2)
        ratio = palette.contrast_ratio(rgb1, rgb2)
        self.contrast_sample.configure(bg=palette.rgb_to_hex(rgb1), fg=hx2)
        if ratio >= 7:
            verdict, color = "AAA ✓  отлично читается", GOOD
        elif ratio >= 4.5:
            verdict, color = "AA ✓  читается хорошо", GOOD
        elif ratio >= 3:
            verdict, color = "AA для крупного текста ✓, для мелкого мало", WARN
        else:
            verdict, color = "✕ плохо читается — увеличь контраст", ERR
        self.contrast_lbl.configure(
            text=f"Контраст {ratio:.2f} : 1  ·  {verdict}\nПорог WCAG AA — 4.5 : 1, AAA — 7 : 1.")

    def palette_from_image(self) -> None:
        path = filedialog.askopenfilename(title="Палитра из картинки", filetypes=IMAGE_TYPES,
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
        if img.width * img.height > 25_000_000:
            messagebox.showwarning("NEPHRO STUDIO", "Картинка слишком большая для извлечения палитры.", parent=self)
            return
        self.app.remember_dir("images", path)
        self._last_pal_img = img
        self.pal_file_lbl.configure(text=f"{os.path.basename(path)} · {img.width}×{img.height}")
        self._repalette()

    def _repalette(self) -> None:
        if self._last_pal_img is None:
            return
        for w in self.pal_row.winfo_children():
            w.destroy()
        try:
            n = max(3, min(16, int(float(self.pal_count.get()))))
        except (ValueError, tk.TclError):
            n = 8
        try:
            hexes = palette.extract_palette(self._last_pal_img, n)
        except Exception as exc:  # noqa: BLE001
            self.app.set_status(f"Не удалось извлечь палитру: {exc}", "err")
            return
        self._pal_hexes = hexes
        for i, hx in enumerate(hexes):
            r, c = divmod(i, 4)
            cell = tk.Frame(self.pal_row, bg=CARD)
            cell.grid(row=r, column=c, padx=(0, 6), pady=(0, 6), sticky="w")
            sw = tk.Label(cell, text=palette.readable_text_color(palette.parse_color(hx)) == "#FFFFFF" and "Aa" or "Aa",
                          bg=hx, fg=palette.readable_text_color(palette.parse_color(hx)), width=6, height=2,
                          bd=0, highlightthickness=1, highlightbackground=BORDER_HI, cursor="hand2", font=FONT_UI_SM_B)
            sw.pack()
            sw.bind("<Button-1>", lambda _e, h=hx: self._copy_text(h, f"{h} скопирован"))
            lbl = tk.Label(cell, text=hx, bg=CARD, fg=TEXT_SOFT, font=(FONT_MONO_SM[0], 8))
            lbl.pack(pady=(2, 0))
        self.app.set_status(f"Палитра из картинки: {len(hexes)} цветов", "good")

    # ====================================================================== #
    #  Текст-утилиты
    # ====================================================================== #
    def _build_text_tools(self) -> None:
        root = self.tab_text
        bar = tk.Frame(root, bg=BG)
        bar.pack(fill="x", padx=4, pady=(12, 8))
        buttons = [
            ("Base64 →", lambda: self._tool("b64e")), ("← Base64", lambda: self._tool("b64d")),
            ("URL →", lambda: self._tool("urle")), ("← URL", lambda: self._tool("urld")),
            ("Хеши MD5/SHA", lambda: self._tool("hash")),
            ("JSON формат", lambda: self._tool("json_pretty")), ("JSON мин", lambda: self._tool("json_min")),
            ("JSON проверить", lambda: self._tool("json_check")),
        ]
        for text, cmd in buttons:
            make_button(bar, text, cmd, kind="small").pack(side="left", padx=(0, 5))
        make_button(bar, "Очистить", self._clear_text_tools, kind="small").pack(side="right")

        panes = tk.PanedWindow(root, orient="horizontal", bg=BORDER, sashwidth=5, bd=0,
                               relief="flat", sashrelief="flat", opaqueresize=True)
        panes.pack(fill="both", expand=True, padx=4, pady=(0, 4))
        left = tk.Frame(panes, bg=BG)
        panes.add(left, minsize=300, stretch="always")
        tk.Label(left, text="Входные данные", bg=BG, fg=TEXT, font=FONT_H3, anchor="w").pack(fill="x", pady=(0, 4))
        self.tt_in = make_text(left, height=10, wrap="word")
        self.tt_in.pack(fill="both", expand=True)
        right = tk.Frame(panes, bg=BG)
        panes.add(right, minsize=300, stretch="always")
        rhead = tk.Frame(right, bg=BG)
        rhead.pack(fill="x", pady=(0, 4))
        tk.Label(rhead, text="Результат", bg=BG, fg=TEXT, font=FONT_H3).pack(side="left")
        make_button(rhead, "Скопировать", lambda: self._copy_text(get_text(self.tt_out), "Результат скопирован"),
                    kind="small").pack(side="right")
        make_button(rhead, "→ Во вход", self._tt_out_to_in, kind="small").pack(side="right", padx=(0, 6))
        self.tt_out = make_text(right, height=10, wrap="word")
        self.tt_out.pack(fill="both", expand=True)

        self.tt_status = tk.Label(root, text="Base64 и URL работают с UTF-8; JSON проверяется с указанием строки и колонки ошибки.",
                                  bg=BG, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left")
        self.tt_status.pack(fill="x", padx=6, pady=(2, 8))

    def _tool(self, op: str) -> None:
        src = get_text(self.tt_in)
        try:
            if op == "b64e":
                out = tools.b64_encode(src)
                info = f"Base64: {len(src)} → {len(out)} символов"
            elif op == "b64d":
                out = tools.b64_decode(src)
                info = f"Base64 декодирован: {len(out)} символов"
            elif op == "urle":
                out = tools.url_encode(src)
                info = f"URL-кодирование: {len(src)} → {len(out)} символов"
            elif op == "urld":
                out = tools.url_decode(src)
                info = "URL-декодирование выполнено"
            elif op == "hash":
                h = tools.hash_text(src)
                out = "\n".join(f"{k.upper():<7} {v}" for k, v in h.items())
                info = "Хеши посчитаны (UTF-8)"
            elif op == "json_pretty":
                out = tools.json_pretty(src, indent=2)
                info = f"JSON отформатирован: {len(out)} символов"
            elif op == "json_min":
                out = tools.json_minify(src)
                info = f"JSON сжат: {len(out)} символов"
            elif op == "json_check":
                pretty = tools.json_pretty(src, indent=2)
                out = pretty
                info = "JSON корректен ✓ (показан отформатированный вариант)"
            else:
                return
        except ValueError as exc:
            self.tt_status.configure(text=f"⚠ {exc}", fg=ERR)
            self.app.set_status(f"Ошибка: {exc}", "err")
            return
        except Exception as exc:  # noqa: BLE001
            self.tt_status.configure(text=f"⚠ {exc}", fg=ERR)
            self.app.set_status(f"Ошибка: {exc}", "err")
            return
        set_text(self.tt_out, out)
        self.tt_status.configure(text=info, fg=GOOD)
        self.app.set_status(info, "good")

    def _tt_out_to_in(self) -> None:
        out = get_text(self.tt_out)
        if out:
            set_text(self.tt_in, out)

    def _clear_text_tools(self) -> None:
        set_text(self.tt_in, "")
        set_text(self.tt_out, "")
        self.tt_status.configure(text="Поля очищены", fg=MUTED)

    # ====================================================================== #
    #  Генератор
    # ====================================================================== #
    def _build_generator(self) -> None:
        root = self.tab_gen
        sf = ScrollFrame(root, bg=BG)
        sf.pack(fill="both", expand=True)
        wrap = sf.inner
        wrap.columnconfigure(0, weight=1, uniform="g")
        wrap.columnconfigure(1, weight=1, uniform="g")

        # --- пароли --- #
        p = card(wrap, bg=CARD)
        p.grid(row=0, column=0, sticky="nsew", padx=(4, 6), pady=(12, 6))
        p_in = tk.Frame(p, bg=CARD)
        p_in.pack(fill="both", expand=True, padx=16, pady=14)
        tk.Label(p_in, text="Пароли", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        row = tk.Frame(p_in, bg=CARD)
        row.pack(fill="x")
        tk.Label(row, text="Длина", bg=CARD, fg=MUTED, font=FONT_UI_SM).pack(side="left")
        self.pw_len = tk.StringVar(value="20")
        ttk.Spinbox(row, from_=6, to=128, textvariable=self.pw_len, width=6).pack(side="left", padx=(6, 14))
        self.pw_digits = tk.BooleanVar(value=True)
        self.pw_symbols = tk.BooleanVar(value=True)
        self.pw_upper = tk.BooleanVar(value=True)
        ttk.Checkbutton(row, text="Цифры", variable=self.pw_digits, style="Card.TCheckbutton").pack(side="left", padx=(0, 8))
        ttk.Checkbutton(row, text="Символы", variable=self.pw_symbols, style="Card.TCheckbutton").pack(side="left", padx=(0, 8))
        ttk.Checkbutton(row, text="Заглавные", variable=self.pw_upper, style="Card.TCheckbutton").pack(side="left")
        prow = tk.Frame(p_in, bg=CARD)
        prow.pack(fill="x", pady=(12, 8))
        make_button(prow, "Сгенерировать пароли", self.gen_passwords, kind="accent_small").pack(side="left", padx=(0, 8))
        make_button(prow, "Скопировать", lambda: self._copy_text(get_text(self.gen_out), "Скопировано"),
                    kind="small").pack(side="left")
        self.gen_out = make_text(p_in, height=8, wrap="none", font=FONT_MONO)
        self.gen_out.pack(fill="both", expand=True)
        self.pw_strength = tk.Label(p_in, text="", bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w")
        self.pw_strength.pack(fill="x", pady=(6, 0))

        # --- UUID / имена --- #
        u = card(wrap, bg=CARD)
        u.grid(row=0, column=1, sticky="nsew", padx=(6, 4), pady=(12, 6))
        u_in = tk.Frame(u, bg=CARD)
        u_in.pack(fill="both", expand=True, padx=16, pady=14)
        tk.Label(u_in, text="UUID и имена", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        urow = tk.Frame(u_in, bg=CARD)
        urow.pack(fill="x")
        make_button(urow, "5 UUID", self.gen_uuids, kind="small").pack(side="left", padx=(0, 6))
        make_button(urow, "12 имён для моделей", self.gen_names, kind="small").pack(side="left", padx=(0, 6))
        make_button(urow, "Скопировать", lambda: self._copy_text(get_text(self.gen_out), "Скопировано"),
                    kind="small").pack(side="left")
        self.gen_info = tk.Label(u_in, text="UUID v4 — криптостойкий; имена собираются из прилагательных и существительных.",
                                 bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left", wraplength=430)
        self.gen_info.pack(fill="x", pady=(10, 0))

        # --- системы счисления --- #
        n = card(wrap, bg=CARD)
        n.grid(row=1, column=0, columnspan=2, sticky="ew", padx=(4, 4), pady=(6, 12))
        n_in = tk.Frame(n, bg=CARD)
        n_in.pack(fill="both", expand=True, padx=16, pady=14)
        tk.Label(n_in, text="Системы счисления", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w", pady=(0, 10))
        nrow = tk.Frame(n_in, bg=CARD)
        nrow.pack(fill="x")
        tk.Label(nrow, text="Число", bg=CARD, fg=MUTED, font=FONT_UI_SM).pack(side="left", padx=(0, 6))
        self.num_var = tk.StringVar(value="255")
        ne = ttk.Entry(nrow, textvariable=self.num_var, width=22, font=FONT_MONO)
        ne.pack(side="left", padx=(0, 8))
        ne.bind("<Return>", lambda _e: self.convert_number())
        make_button(nrow, "Перевести", self.convert_number, kind="small").pack(side="left", padx=(0, 8))
        make_button(nrow, "Случайное", self.random_number, kind="small").pack(side="left")
        tk.Label(nrow, text="понимает 0x…, 0b…, 0o… и десятичное", bg=CARD, fg=MUTED, font=FONT_UI_SM).pack(side="left", padx=(10, 0))
        self.num_out = tk.Label(n_in, text="", bg=CARD, fg=TEXT, font=FONT_MONO, anchor="w", justify="left")
        self.num_out.pack(fill="x", pady=(12, 0))
        self.convert_number()
        self.gen_passwords()
        self.after(120, sf.refresh)

    def gen_passwords(self) -> None:
        try:
            length = max(4, min(256, int(float(self.pw_len.get()))))
        except (ValueError, tk.TclError):
            length = 20
        pws = [tools.generate_password(length, digits=bool(self.pw_digits.get()),
                                       symbols=bool(self.pw_symbols.get()), upper=bool(self.pw_upper.get()))
               for _ in range(5)]
        set_text(self.gen_out, "\n".join(pws))
        score, label = tools.password_strength(pws[0])
        colors = [ERR, WARN, WARN, GOOD, GOOD]
        alphabet = 26 + (26 if self.pw_upper.get() else 0) + (10 if self.pw_digits.get() else 0) + (25 if self.pw_symbols.get() else 0)
        self.pw_strength.configure(
            text=f"Надёжность: {'●' * (score + 1)}{'○' * (4 - score)}  {label}\n"
                 f"Длина: {length} · алфавит: {alphabet} символов",
            fg=colors[score], justify="left")
        self.app.set_status(f"Сгенерировано 5 паролей по {length} символов ({label})", "good")

    def gen_uuids(self) -> None:
        ids = [tools.new_uuid() for _ in range(5)]
        set_text(self.gen_out, "\n".join(ids))
        self.gen_info.configure(text="UUID v4 сгенерированы. Кликни «Скопировать», чтобы забрать все.")
        self.app.set_status("Сгенерировано 5 UUID v4", "good")

    def gen_names(self) -> None:
        names = textgen.random_names(12)
        set_text(self.gen_out, "\n".join(names))
        self.gen_info.configure(text="12 случайных имён для моделей, проектов или персонажей.")
        self.app.set_status("Сгенерировано 12 имён", "good")

    def convert_number(self) -> None:
        try:
            value = tools.parse_int_auto(self.num_var.get())
        except ValueError as exc:
            self.num_out.configure(text=f"⚠ {exc}", fg=ERR)
            return
        b = tools.number_bases(value)
        self.num_out.configure(
            text=f"DEC  {b['DEC']}\nHEX  {b['HEX']}   (0x{b['HEX']})\nBIN  {b['BIN']}\nOCT  {b['OCT']}   (0o{b['OCT']})",
            fg=TEXT)

    def random_number(self) -> None:
        import random
        self.num_var.set(str(random.randrange(0, 100_000)))
        self.convert_number()

    # ------------------------------------------------------------ помощники
    def _copy_text(self, text: str, msg: str) -> None:
        if not text.strip():
            self.app.set_status("Нечего копировать", "warn")
            return
        self.clipboard_clear()
        self.clipboard_append(text)
        self.app.set_status(msg, "good")
