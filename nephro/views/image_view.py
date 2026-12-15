"""«Сглаживание и фильтры»: пиксель-арт → мягкие картинки, 20 фильтров, палитра, ASCII."""
from __future__ import annotations

import os
import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from typing import Any, Dict, List, Optional

from PIL import Image, ImageTk

from ..engines import imglab
from ..engines.palette import extract_palette, readable_text_color
from ..theme import (
    ACCENT, BG, BORDER, BORDER_HI, CARD, CARD2, CODE_BG, CYAN, ERR, FONT_H3, FONT_MONO,
    FONT_MONO_SM, FONT_UI, FONT_UI_B, FONT_UI_SM, GOOD, MUTED, PINK, TEXT, TEXT_SOFT, WARN,
    ScrollFrame, card, get_text, make_button, make_text, set_text,
)
from .base import BaseView, ParamEditor

IMAGE_TYPES = [("Картинки", "*.png *.jpg *.jpeg *.bmp *.gif *.webp *.tga *.ico *.ppm"), ("Все файлы", "*.*")]
SAVE_TYPES = [("PNG", "*.png"), ("JPEG", "*.jpg"), ("WebP", "*.webp"), ("BMP", "*.bmp"), ("Все файлы", "*.*")]
MAX_PIXELS = 16_000_000

SMOOTH_SPEC = [
    {"name": "cell", "label": "Ячейка, px (0 = авто)", "type": "int", "default": 0, "min": 0, "max": 512, "step": 1},
    {"name": "scale", "label": "Увеличить в ×", "type": "int", "default": 8, "min": 2, "max": 16, "step": 1},
    {"name": "softness", "label": "Мягкость краёв", "type": "float", "default": 0.6, "min": 0.0, "max": 4.0, "step": 0.1},
    {"name": "detail", "label": "Детализация (unsharp)", "type": "float", "default": 0.0, "min": 0.0, "max": 2.0, "step": 0.1},
    {"name": "resample", "label": "Фильтр увеличения", "type": "choice", "default": "LANCZOS",
     "choices": list(imglab.RESAMPLE_NAMES)},
]


class ImageView(BaseView):
    route = "image"
    icon = "◐"
    title = "Сглаживание и фильтры"
    subtitle = "Пиксель-арт → гладкая картинка, 20 фильтров, палитра и ASCII-арт"

    # ------------------------------------------------------------------ build
    def build(self) -> None:
        self.original: Optional[Image.Image] = None
        self.current: Optional[Image.Image] = None
        self.history: List[Image.Image] = []
        self.doc_name = "picture.png"
        self._photo_before: Optional[ImageTk.PhotoImage] = None
        self._photo_after: Optional[ImageTk.PhotoImage] = None
        self._redraw_job: Optional[str] = None
        self.palette_hexes: List[str] = []

        self.paned = tk.PanedWindow(self, orient="horizontal", bg=BORDER, sashwidth=5, bd=0,
                                    relief="flat", sashrelief="flat", opaqueresize=True)
        self.paned.pack(fill="both", expand=True, padx=16, pady=(10, 12))

        # ---------------- левая панель управления ---------------- #
        self.left_sf = ScrollFrame(self.paned, bg=BG)
        self.left_sf.configure(width=372)
        self.paned.add(self.left_sf, minsize=344, stretch="never")
        L = self.left_sf.inner
        L.configure(width=360)

        # --- исходник --- #
        top = card(L, bg=CARD)
        top.pack(fill="x", padx=(0, 8), pady=(0, 8))
        t_in = tk.Frame(top, bg=CARD)
        t_in.pack(fill="x", padx=14, pady=12)
        tk.Label(t_in, text="Исходник", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w")
        row = tk.Frame(t_in, bg=CARD)
        row.pack(fill="x", pady=(8, 6))
        make_button(row, "Открыть картинку", self.open_image, kind="small").pack(side="left", padx=(0, 6))
        make_button(row, "★ Демо-картинка", self.load_demo, kind="cyan_small").pack(side="left")
        self.file_lbl = tk.Label(t_in, text="Картинка не выбрана. Нажми «Демо-картинка», чтобы увидеть сглаживание.",
                                 bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left", wraplength=310)
        self.file_lbl.pack(fill="x")

        # --- сглаживание --- #
        sm = card(L, bg=CARD)
        sm.pack(fill="x", padx=(0, 8), pady=(0, 8))
        s_in = tk.Frame(sm, bg=CARD)
        s_in.pack(fill="x", padx=14, pady=12)
        tk.Label(s_in, text="✨  Сглаживание пиксель-арта", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w")
        tk.Label(s_in, text="Находит сетку пикселей (или берёт указанную), уменьшает до честных пикселей, "
                            "затем увеличивает фильтром и смягчает края.",
                 bg=CARD, fg=MUTED, font=FONT_UI_SM, anchor="w", justify="left", wraplength=310).pack(fill="x", pady=(3, 8))
        self.smooth_params = ParamEditor(s_in, SMOOTH_SPEC, bg=CARD, check_style="Card.TCheckbutton")
        self.smooth_params.pack(fill="x")
        make_button(s_in, "✨  Сгладить", self.do_smooth, kind="accent").pack(fill="x", pady=(10, 0))
        self.smooth_lbl = tk.Label(s_in, text="", bg=CARD, fg=GOOD, font=FONT_UI_SM, anchor="w",
                                   justify="left", wraplength=310)
        self.smooth_lbl.pack(fill="x", pady=(6, 0))

        # --- фильтр --- #
        fl = card(L, bg=CARD)
        fl.pack(fill="x", padx=(0, 8), pady=(0, 8))
        f_in = tk.Frame(fl, bg=CARD)
        f_in.pack(fill="x", padx=14, pady=12)
        tk.Label(f_in, text="Фильтр", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w")
        self.op_labels = imglab.op_labels()
        self.op_by_label = {label: key for key, label in self.op_labels}
        self.op_var = tk.StringVar(value=self.op_labels[0][1])
        self.op_combo = ttk.Combobox(f_in, textvariable=self.op_var, values=[lbl for _, lbl in self.op_labels],
                                     state="readonly", width=34)
        self.op_combo.pack(fill="x", pady=(8, 6))
        self.op_combo.bind("<<ComboboxSelected>>", self._op_changed)
        self.filter_params = ParamEditor(f_in, [], bg=CARD, check_style="Card.TCheckbutton")
        self.filter_params.pack(fill="x")
        make_button(f_in, "Применить фильтр", self.apply_filter).pack(fill="x", pady=(10, 0))
        self._op_changed()

        # --- история --- #
        hist = tk.Frame(L, bg=BG)
        hist.pack(fill="x", padx=(0, 8), pady=(0, 8))
        make_button(hist, "↶  Отменить", self.undo, kind="small").pack(side="left", padx=(0, 6))
        make_button(hist, "Сброс к исходнику", self.reset_image, kind="small").pack(side="left", padx=(0, 6))
        self.hist_lbl = tk.Label(hist, text="", bg=BG, fg=MUTED, font=FONT_UI_SM)
        self.hist_lbl.pack(side="right")

        # --- экспорт --- #
        ex = card(L, bg=CARD)
        ex.pack(fill="x", padx=(0, 8), pady=(0, 8))
        e_in = tk.Frame(ex, bg=CARD)
        e_in.pack(fill="x", padx=14, pady=12)
        tk.Label(e_in, text="Результат", bg=CARD, fg=TEXT, font=FONT_H3).pack(anchor="w")
        r1 = tk.Frame(e_in, bg=CARD)
        r1.pack(fill="x", pady=(8, 6))
        make_button(r1, "Сохранить…", self.save_result, kind="small").pack(side="left", padx=(0, 6))
        make_button(r1, "→ В ASCL-лабораторию", self.send_to_ascl, kind="cyan_small").pack(side="left")
        r2 = tk.Frame(e_in, bg=CARD)
        r2.pack(fill="x")
        make_button(r2, "Копировать ASCII", self.copy_ascii, kind="small").pack(side="left", padx=(0, 6))
        make_button(r2, "Копировать палитру", self.copy_palette, kind="small").pack(side="left")
        tk.Label(e_in, text="Палитра (клик по цвету — скопировать HEX):", bg=CARD, fg=MUTED,
                 font=FONT_UI_SM, anchor="w").pack(fill="x", pady=(10, 4))
        self.swatch_row = tk.Frame(e_in, bg=CARD)
        self.swatch_row.pack(fill="x")
        self.palette_lbl = tk.Label(e_in, text="—", bg=CARD, fg=TEXT_SOFT, font=FONT_MONO_SM, anchor="w",
                                    justify="left", wraplength=310)
        self.palette_lbl.pack(fill="x", pady=(4, 0))

        # ---------------- правая часть: превью ---------------- #
        right = tk.Frame(self.paned, bg=BG)
        self.paned.add(right, minsize=420, stretch="always")
        right.rowconfigure(0, weight=3)
        right.rowconfigure(1, weight=2, minsize=150)
        right.columnconfigure(0, weight=1, uniform="prev")
        right.columnconfigure(1, weight=1, uniform="prev")

        def make_preview(parent: tk.Misc, title: str, color: str) -> tk.Canvas:
            box = tk.Frame(parent, bg=CARD, highlightthickness=1, highlightbackground=BORDER)
            box.grid(row=0, column=0 if title.startswith("ДО") else 1, sticky="nsew",
                     padx=(0, 5) if title.startswith("ДО") else (5, 0))
            head = tk.Frame(box, bg=CARD)
            head.pack(fill="x", padx=12, pady=(8, 4))
            tk.Label(head, text=title, bg=CARD, fg=color, font=FONT_UI_B).pack(side="left")
            cv = tk.Canvas(box, bg=CODE_BG, highlightthickness=0, bd=0)
            cv.pack(fill="both", expand=True, padx=8, pady=(0, 8))
            cv.bind("<Configure>", self._on_preview_configure)
            return cv

        self.before_canvas = make_preview(right, "ДО — исходник", CYAN)
        self.after_canvas = make_preview(right, "ПОСЛЕ — результат", PINK)

        ascii_card = tk.Frame(right, bg=CARD, highlightthickness=1, highlightbackground=BORDER)
        ascii_card.grid(row=1, column=0, columnspan=2, sticky="nsew", padx=0, pady=(10, 0))
        a_head = tk.Frame(ascii_card, bg=CARD)
        a_head.pack(fill="x", padx=12, pady=(8, 4))
        tk.Label(a_head, text="ASCII-превью", bg=CARD, fg=TEXT, font=FONT_H3).pack(side="left")
        tk.Label(a_head, text="ширина", bg=CARD, fg=MUTED, font=FONT_UI_SM).pack(side="left", padx=(12, 4))
        self.ascii_width = tk.StringVar(value="84")
        sp = ttk.Spinbox(a_head, from_=32, to=180, increment=4, textvariable=self.ascii_width, width=5,
                         command=self._update_ascii)
        sp.pack(side="left")
        sp.bind("<Return>", lambda _e: self._update_ascii())
        sp.bind("<FocusOut>", lambda _e: self._update_ascii())
        self.ascii_info = tk.Label(a_head, text="", bg=CARD, fg=MUTED, font=FONT_UI_SM)
        self.ascii_info.pack(side="right")
        aw = tk.Frame(ascii_card, bg=CARD)
        aw.pack(fill="both", expand=True, padx=10, pady=(0, 8))
        aw.rowconfigure(0, weight=1)
        aw.columnconfigure(0, weight=1)
        self.ascii_text = make_text(aw, mono=True, height=7, wrap="none", font=FONT_MONO_SM, undo=False)
        self.ascii_text.grid(row=0, column=0, sticky="nsew")
        self.ascii_text.configure(state="disabled", insertbackground=CARD)
        sb = ttk.Scrollbar(aw, orient="vertical", command=self.ascii_text.yview, style="Card.Vertical.TScrollbar")
        sb.grid(row=0, column=1, sticky="ns")
        self.ascii_text.configure(yscrollcommand=sb.set)

        self._redraw_previews()
        self.after(120, self.left_sf.refresh)

    def _op_changed(self, _e: Any = None) -> None:
        key = self.op_by_label.get(self.op_var.get(), "gaussian")
        self.filter_params.build(imglab.OPS[key]["params"])

    # ------------------------------------------------------------ картинки
    def _check_size(self, img: Image.Image) -> bool:
        if img.width * img.height > MAX_PIXELS:
            messagebox.showwarning(
                "NEPHRO STUDIO",
                f"Картинка слишком большая: {img.width}×{img.height} ({img.width * img.height / 1_000_000:.1f} Мп).\n"
                f"Предел — {MAX_PIXELS // 1_000_000} Мп. Уменьши её или используй CLI.",
                parent=self)
            return False
        return True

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
        if not self._check_size(img):
            return
        self.app.remember_dir("images", path)
        self._set_original(img, os.path.basename(path), f"{img.width}×{img.height} px · {os.path.basename(path)}")
        self.app.set_status(f"Открыта картинка: {os.path.basename(path)} ({img.width}×{img.height})", "good")

    def load_demo(self) -> None:
        img = imglab.demo_pixel_art()
        self._set_original(img, "demo_sunset.png",
                           f"{img.width}×{img.height} px · демо-пейзаж «Закат над морем» (пиксель-арт)")
        self.app.set_status("Демо-картинка загружена — сглаживаю…", "info")
        self.do_smooth()

    def _set_original(self, img: Image.Image, name: str, description: str) -> None:
        self.original = img
        self.current = img.copy()
        self.history.clear()
        self.doc_name = name
        self.smooth_lbl.configure(text="")
        self.file_lbl.configure(text=description)
        self._refresh_all()

    def _apply_result(self, new_img: Image.Image, msg: str) -> None:
        if self.current is not None:
            self.history.append(self.current)
            if len(self.history) > 12:
                self.history = self.history[-12:]
        self.current = new_img
        self._refresh_all()
        self.app.set_status(msg, "good")

    def _require_image(self) -> bool:
        if self.current is None or self.original is None:
            self.app.set_status("Сначала открой картинку или нажми «Демо-картинка»", "warn")
            return False
        return True

    # ------------------------------------------------------------ операции
    def do_smooth(self) -> None:
        if not self._require_image():
            return
        params = self.smooth_params.values()
        img = self.current
        self.run_async(
            lambda: imglab.smooth_pixel_art(img, **params),
            self._smooth_done,
            busy_text="Сглаживание пиксель-арта…",
        )

    def _smooth_done(self, result: Any) -> None:
        out, info = result
        self._apply_result(out, f"Сглажено: сетка {info['grid'][0]}×{info['grid'][1]} → {info['out'][0]}×{info['out'][1]} px")
        self.smooth_lbl.configure(
            text=f"Сетка: {info['grid'][0]}×{info['grid'][1]} ячеек (блок {info['cell']} px) → {info['out'][0]}×{info['out'][1]} px")

    def apply_filter(self) -> None:
        if not self._require_image():
            return
        key = self.op_by_label.get(self.op_var.get(), "gaussian")
        params = self.filter_params.values()
        img = self.current
        label = imglab.OPS[key]["label"]
        self.run_async(
            lambda: imglab.apply_op(img, key, params),
            lambda out: self._apply_result(out, f"Фильтр применён: {label}"),
            busy_text=f"Фильтр: {label.split(' — ')[0]}…",
        )

    def undo(self) -> None:
        if not self.history:
            self.app.set_status("Отменять нечего — это исходная картинка", "info")
            return
        self.current = self.history.pop()
        self._refresh_all()
        self.app.set_status("Шаг отменён", "info")

    def reset_image(self) -> None:
        if self.original is None:
            return
        self.current = self.original.copy()
        self.history.clear()
        self._refresh_all()
        self.app.set_status("Результат сброшен к исходнику", "info")

    # --------------------------------------------------------------- показ
    def _refresh_all(self) -> None:
        self._update_palette()
        self._update_ascii()
        self._update_hist_label()
        self._redraw_previews()

    def _update_hist_label(self) -> None:
        if self.current is None:
            self.hist_lbl.configure(text="")
            return
        self.hist_lbl.configure(text=f"{self.current.width}×{self.current.height} · шагов: {len(self.history)}")

    def _update_palette(self) -> None:
        for w in self.swatch_row.winfo_children():
            w.destroy()
        self.palette_hexes = []
        if self.current is None:
            self.palette_lbl.configure(text="—")
            return
        try:
            self.palette_hexes = extract_palette(self.current, 6)
        except Exception:  # noqa: BLE001
            self.palette_hexes = []
        for hx in self.palette_hexes:
            sw = tk.Label(self.swatch_row, text="", bg=hx, width=4, height=1, bd=0, cursor="hand2",
                          highlightthickness=1, highlightbackground=BORDER_HI)
            sw.pack(side="left", padx=(0, 5), ipady=4)
            sw.bind("<Button-1>", lambda _e, h=hx: self._copy_text(h, f"{h} скопирован"))

        self.palette_lbl.configure(text="  ".join(self.palette_hexes) if self.palette_hexes else "—")

    def _ascii_width(self) -> int:
        try:
            return max(32, min(180, int(float(self.ascii_width.get()))))
        except (ValueError, tk.TclError):
            return 84

    def _update_ascii(self) -> None:
        if self.current is None:
            set_text(self.ascii_text, "", readonly=True)
            self.ascii_info.configure(text="")
            return
        try:
            art = imglab.to_ascii(self.current, width=self._ascii_width())
        except Exception as exc:  # noqa: BLE001
            art = f"Не удалось построить ASCII: {exc}"
        set_text(self.ascii_text, art, readonly=True)
        self.ascii_info.configure(text=f"{self._ascii_width()}×{len(art.splitlines())} символов")

    def _on_preview_configure(self, _e: Any = None) -> None:
        if self._redraw_job is not None:
            try:
                self.after_cancel(self._redraw_job)
            except tk.TclError:
                pass
        self._redraw_job = self.after(50, self._redraw_previews)

    def _redraw_previews(self) -> None:
        self._redraw_job = None
        self._draw_preview(self.before_canvas, self.original, smooth=False,
                           placeholder="Открой картинку\nили нажми «Демо-картинка»", store="before")
        self._draw_preview(self.after_canvas, self.current, smooth=True,
                           placeholder="Здесь появится результат\nсглаживания или фильтра", store="after")

    def _draw_preview(self, canvas: tk.Canvas, img: Optional[Image.Image], *, smooth: bool,
                      placeholder: str = "", store: str = "after") -> Any:
        try:
            cw, ch = canvas.winfo_width(), canvas.winfo_height()
        except tk.TclError:
            return None
        if cw < 10 or ch < 10:
            return None
        canvas.delete("all")
        if img is None:
            canvas.create_text(cw // 2, ch // 2, text=placeholder, fill=MUTED, font=FONT_UI_SM, justify="center")
            return None
        # маленький пиксель-арт в «ДО» показываем крупными пикселями без размытия
        use_smooth = smooth and not (img.width <= 120 and img.height <= 120)
        if store == "before" and img.width <= 160:
            use_smooth = False
        prev = imglab.to_rgb_preview(img, (max(1, cw - 4), max(1, ch - 4)), smooth=use_smooth)
        ph = ImageTk.PhotoImage(prev, master=canvas)
        canvas.create_image(cw // 2, ch // 2, image=ph, anchor="center")
        if store == "before":
            self._photo_before = ph
        else:
            self._photo_after = ph
        return ph

    # ------------------------------------------------------------- экспорт
    def _result_name(self) -> str:
        stem, _ext = os.path.splitext(self.doc_name or "picture.png")
        return f"{stem}_nephro.png"

    def save_result(self, path: Optional[str] = None) -> None:
        if self.current is None:
            self.app.set_status("Нечего сохранять — сначала загрузи картинку", "warn")
            return
        if not path:
            path = filedialog.asksaveasfilename(title="Сохранить результат", defaultextension=".png",
                                                initialfile=self._result_name(), filetypes=SAVE_TYPES,
                                                initialdir=self.app.last_dir("images"))
        if not path:
            return
        ext = path.rsplit(".", 1)[-1].lower() if "." in os.path.basename(path) else "png"
        try:
            img = self.current
            if ext in ("jpg", "jpeg"):
                if img.mode == "RGBA":
                    bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
                    img = Image.alpha_composite(bg, img).convert("RGB")
                img.save(path, "JPEG", quality=95, optimize=True)
            elif ext == "webp":
                img.save(path, "WEBP", quality=95)
            elif ext == "bmp":
                if img.mode == "RGBA":
                    img = img.convert("RGB")
                img.save(path, "BMP")
            else:
                img.save(path, "PNG", optimize=True)
        except Exception as exc:  # noqa: BLE001
            messagebox.showerror("NEPHRO STUDIO", f"Не удалось сохранить картинку:\n{exc}", parent=self)
            return
        self.app.remember_dir("images", path)
        self.app.set_status(f"Результат сохранён: {path}", "good")

    def send_to_ascl(self) -> None:
        if self.current is None:
            self.app.set_status("Нечего отправлять — сначала загрузи и обработай картинку", "warn")
            return
        name = self._result_name()
        try:
            ascl_view = self.app.get_view("ascl")
            self.app.show("ascl")
            ascl_view.load_image(self.current.copy(), name)
            self.app.set_status(f"Картинка отправлена в ASCL-лабораторию как {name}", "good")
        except Exception as exc:  # noqa: BLE001
            self.app.set_status(f"Не удалось отправить в ASCL: {exc}", "err")

    def _copy_text(self, text: str, msg: str) -> None:
        self.clipboard_clear()
        self.clipboard_append(text)
        self.app.set_status(msg, "good")

    def copy_ascii(self) -> None:
        if self.current is None:
            self.app.set_status("Нечего копировать", "warn")
            return
        art = get_text(self.ascii_text)
        self._copy_text(art, "ASCII-арт скопирован в буфер")

    def copy_palette(self) -> None:
        if not self.palette_hexes:
            self.app.set_status("Палитра пуста — загрузи картинку", "warn")
            return
        self._copy_text(" ".join(self.palette_hexes), "Палитра скопирована: " + " ".join(self.palette_hexes))

    def on_show(self) -> None:
        self.app.set_progress(False)
